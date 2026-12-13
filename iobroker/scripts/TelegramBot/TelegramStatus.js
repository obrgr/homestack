const TELEGRAM_INSTANCE = 'telegram.1';
const GROUP_CHAT_ID = '-1004295380726';

const ID_TEMPERATUR =
    'hm-rpc.0.MEQ0832943.1.TEMPERATURE';

const ID_WASSERTANK_PROZENT =
    'mqtt.0.waterlevel.level_percent';

const ID_WASSERTANK_LITER =
    'mqtt.0.waterlevel.volume_liters';

// Ab diesem Alter einen Hinweis in der Tagesübersicht anzeigen.
const SENSOR_STALE_AFTER_MINUTES = 60;


// --------------------------------------------------
// Statistik-Datenpunkte
// --------------------------------------------------

const ID_MIN_TEMP =
    '0_userdata.0.telegram.tagesstatistik.min_temp';

const ID_MAX_TEMP =
    '0_userdata.0.telegram.tagesstatistik.max_temp';

// Eigene Datenpunkte: Der bisherige Filterwert ist kein Vortagesstand.
const ID_DAILY_VOLUME =
    '0_userdata.0.telegram.tagesstatistik.daily_volume';

const ID_DAILY_VOLUME_DATE =
    '0_userdata.0.telegram.tagesstatistik.daily_volume_date';

const ID_STATISTICS_DATE =
    '0_userdata.0.telegram.tagesstatistik.date';


// --------------------------------------------------
// Hilfsfunktionen
// --------------------------------------------------

function getNumber(id) {
    const state = getState(id);

    if (
        !state ||
        state.val === null ||
        state.val === undefined
    ) {
        return null;
    }

    const value = Number(state.val);

    return Number.isFinite(value)
        ? value
        : null;
}


function formatTemperature(value) {
    return value
        .toFixed(1)
        .replace('.', ',');
}


function formatLiters(value) {
    return value.toLocaleString('de-DE', {
        maximumFractionDigits: 0
    });
}


function getLocalDateKey() {
    return formatDate(
        new Date(),
        'YYYY-MM-DD'
    );
}


function getPreviousDateKey() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return formatDate(yesterday, 'YYYY-MM-DD');
}


function getTankVolume() {
    const liters = getNumber(ID_WASSERTANK_LITER);
    return liters !== null && liters >= 0 ? liters : null;
}


function formatTankBar(percent) {
    const filled = Math.round(Math.max(0, Math.min(100, percent)) / 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled);
}


function getSensorWarning(id, label) {
    const state = getState(id);
    // ts ist die letzte Aktualisierung, lc nur die letzte Wertänderung.
    if (!state || !Number.isFinite(state.ts) || state.ts <= 0) {
        return `⚠️ ${label}: Zeitpunkt der letzten Messung unbekannt`;
    }

    const ageMinutes = Math.floor((Date.now() - state.ts) / 60000);
    if (ageMinutes < SENSOR_STALE_AFTER_MINUTES) {
        return null;
    }

    const age = ageMinutes < 120
        ? `${ageMinutes} Minuten`
        : `${Math.floor(ageMinutes / 60)} Stunden`;
    return `⚠️ ${label}: letzte Aktualisierung vor ${age}`;
}


// --------------------------------------------------
// Datenpunkte erstellen
// --------------------------------------------------

createState(
    ID_MIN_TEMP,
    null,
    {
        type: 'number',
        name: 'Tagesminimum Temperatur',
        unit: '°C',
        read: true,
        write: true
    }
);


createState(
    ID_MAX_TEMP,
    null,
    {
        type: 'number',
        name: 'Tagesmaximum Temperatur',
        unit: '°C',
        read: true,
        write: true
    }
);


createState(
    ID_DAILY_VOLUME,
    null,
    {
        type: 'number',
        name: 'Tankinhalt bei der letzten Tagesübersicht',
        unit: 'l',
        read: true,
        write: true
    }
);


createState(
    ID_DAILY_VOLUME_DATE,
    '',
    {
        type: 'string',
        name: 'Datum des gespeicherten Tages-Tankstands',
        read: true,
        write: true
    }
);


createState(
    ID_STATISTICS_DATE,
    '',
    {
        type: 'string',
        name: 'Datum der Tagesstatistik',
        read: true,
        write: true
    }
);


// --------------------------------------------------
// Temperatur Minimum / Maximum
// --------------------------------------------------

on({
    id: ID_TEMPERATUR,
    change: 'ne'
}, function (obj) {

    ensureCurrentDay();

    const temperature = Number(
        obj.state.val
    );

    if (!Number.isFinite(temperature)) {
        return;
    }

    /*
     * Grobe Plausibilitätsprüfung Wetterstation.
     */
    if (
        temperature < -50 ||
        temperature > 60
    ) {

        log(
            `Unplausible Temperatur verworfen: ${temperature} °C`,
            'warn'
        );

        return;
    }

    const currentMin =
        getNumber(ID_MIN_TEMP);

    const currentMax =
        getNumber(ID_MAX_TEMP);


    if (
        currentMin === null ||
        temperature < currentMin
    ) {

        setState(
            ID_MIN_TEMP,
            temperature,
            true
        );

        log(
            `Neues Temperaturminimum: ${temperature} °C`
        );
    }


    if (
        currentMax === null ||
        temperature > currentMax
    ) {

        setState(
            ID_MAX_TEMP,
            temperature,
            true
        );

        log(
            `Neues Temperaturmaximum: ${temperature} °C`
        );
    }
});


// --------------------------------------------------
// Tagesübersicht
// --------------------------------------------------

function getDailyStatus(liters = getTankVolume()) {

    ensureCurrentDay();

    const currentTemp = getNumber(ID_TEMPERATUR);

    const minTemp =
        getNumber(ID_MIN_TEMP);

    const maxTemp =
        getNumber(ID_MAX_TEMP);

    const percent =
        getNumber(ID_WASSERTANK_PROZENT);

    const previousVolume = getNumber(ID_DAILY_VOLUME);
    const previousDate = getState(ID_DAILY_VOLUME_DATE);
    const hasPreviousVolume = previousVolume !== null &&
        previousVolume >= 0 && previousDate &&
        previousDate.val === getPreviousDateKey();


    const lines = [
        '📊 Tagesübersicht',
        '',
        '🌡 Wetter'
    ];


    if (currentTemp !== null && currentTemp >= -50 && currentTemp <= 60) {
        lines.push(`🌡 Aktuell: ${formatTemperature(currentTemp)} °C`);
    } else {
        lines.push('Aktuelle Temperatur nicht verfügbar');
    }

    if (
        minTemp !== null &&
        maxTemp !== null
    ) {

        lines.push(
            `⬇️ Tiefstwert: ${formatTemperature(minTemp)} °C`
        );

        lines.push(
            `⬆️ Höchstwert: ${formatTemperature(maxTemp)} °C`
        );

    } else {

        lines.push(
            'Temperaturdaten nicht verfügbar'
        );
    }

    const temperatureWarning = getSensorWarning(ID_TEMPERATUR, 'Temperatursensor');
    if (temperatureWarning) {
        lines.push(temperatureWarning);
    }

    lines.push('');
    lines.push('💧 Wasser');


    if (liters !== null) {
        if (percent !== null && percent >= 0 && percent <= 100) {
            lines.push(`💧 Tankstand: ${percent.toFixed(0)} %`);
            lines.push(formatTankBar(percent));
        }
        lines.push(`🚰 ${formatLiters(liters)} Liter`);

        if (hasPreviousVolume) {
            const difference = Math.round(liters) - Math.round(previousVolume);
            lines.push(
                `➕/➖ Differenz zum Vortag: ${difference >= 0 ? '+' : ''}${formatLiters(difference)} Liter`
            );
        } else {
            lines.push('➕/➖ Differenz zum Vortag: noch kein Vergleichswert');
        }
    } else {
        lines.push('Tankdaten nicht verfügbar');
    }


    const tankWarning = getSensorWarning(ID_WASSERTANK_LITER, 'Tankinhalt');
    const percentWarning = getSensorWarning(ID_WASSERTANK_PROZENT, 'Tankfüllstand');
    if (tankWarning) {
        lines.push(tankWarning);
    }
    if (percentWarning) {
        lines.push(percentWarning);
    }

    lines.push('');


    lines.push(
        `🕒 Stand: ${formatDate(
            new Date(),
            'DD.MM.YYYY hh:mm'
        )}`
    );


    return lines.join('\n');
}


// --------------------------------------------------
// Statistik zurücksetzen
// --------------------------------------------------

function resetDailyStatistics() {

    const currentTemperature =
        getNumber(ID_TEMPERATUR);

    setState(
        ID_MIN_TEMP,
        currentTemperature,
        true
    );


    setState(
        ID_MAX_TEMP,
        currentTemperature,
        true
    );


    setState(
        ID_STATISTICS_DATE,
        getLocalDateKey(),
        true
    );


    log(
        'Telegram Tagesstatistik zurückgesetzt.'
    );
}


/*
 * Falls das Script um Mitternacht nicht lief, wird der Tageswechsel
 * beim Start beziehungsweise beim nächsten Messwert nachgeholt.
 */
function ensureCurrentDay() {

    const dateState = getState(ID_STATISTICS_DATE);

    const statisticsDate =
        dateState && typeof dateState.val === 'string'
            ? dateState.val
            : '';

    if (statisticsDate !== getLocalDateKey()) {
        resetDailyStatistics();
    }
}


// --------------------------------------------------
// Tagesübersicht senden
// --------------------------------------------------

function sendDailyStatus() {

    // Genau den Tankstand speichern, der auch in der Nachricht steht.
    const liters = getTankVolume();
    const message = getDailyStatus(liters);


    sendTo(
        TELEGRAM_INSTANCE,
        'send',
        {
            chatId: GROUP_CHAT_ID,
            text: message
        }
    );


    // Nur gültige Werte als Vergleich für die morgige Übersicht speichern.
    if (liters !== null) {
        setState(ID_DAILY_VOLUME, liters, true);
        setState(ID_DAILY_VOLUME_DATE, getLocalDateKey(), true);
    }


    log(
        'Telegram Tagesübersicht gesendet.'
    );


}

//sendDailyStatus();
// --------------------------------------------------
// Jeden Abend um 21:00 Uhr
// --------------------------------------------------

schedule('0 21 * * *', () => {
    sendDailyStatus();
});


// Tageswerte unabhängig vom Versand um Mitternacht zurücksetzen.
schedule('0 0 * * *', () => {
    resetDailyStatistics();
});


// createState beim Scriptstart kurz Zeit zur Initialisierung geben.
setTimeout(() => {
    ensureCurrentDay();
}, 2000);


log(
    'Telegram Tagesstatistik mit Tankvergleich zum Vortag gestartet.'
);
