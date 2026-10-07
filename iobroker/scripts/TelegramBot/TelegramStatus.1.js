const TELEGRAM_INSTANCE = 'telegram.1';
const GROUP_CHAT_ID = '-1004295380726';

const ID_TEMPERATUR =
    'hm-rpc.0.MEQ0832943.1.TEMPERATURE';

const ID_WASSERTANK_PROZENT =
    'mqtt.0.waterlevel.level_percent';

const ID_WASSERTANK_LITER =
    'mqtt.0.waterlevel.volume_liters';


// --------------------------------------------------
// Konfiguration
// --------------------------------------------------

const WATER_FILTER_SIZE = 5;

/*
 * Den Tankwert nur in diesem Abstand auswerten.
 * Häufigere MQTT-Updates des Ultraschallsensors werden ignoriert.
 */
const WATER_SAMPLE_INTERVAL_MINUTES = 3;

/*
 * Änderungen unter diesem Wert werden ignoriert.
 */
const WATER_MIN_CHANGE_LITERS = 5;

/*
 * Maximal erlaubte Änderung zwischen zwei
 * ausgewerteten Messwerten.
 *
 * Beispiel:
 * 500 Liter bedeutet:
 * Ein Sprung von 3800 auf 0 wird verworfen.
 *
 * Diesen Wert später an deine Messfrequenz anpassen.
 */
const WATER_MAX_CHANGE_LITERS = 500;


// --------------------------------------------------
// Statistik-Datenpunkte
// --------------------------------------------------

const ID_MIN_TEMP =
    '0_userdata.0.telegram.tagesstatistik.min_temp';

const ID_MAX_TEMP =
    '0_userdata.0.telegram.tagesstatistik.max_temp';

const ID_WATER_COLLECTED =
    '0_userdata.0.telegram.tagesstatistik.water_collected';

const ID_WATER_USED =
    '0_userdata.0.telegram.tagesstatistik.water_used';

const ID_WATER_BALANCE =
    '0_userdata.0.telegram.tagesstatistik.water_balance';

const ID_LAST_VOLUME =
    '0_userdata.0.telegram.tagesstatistik.last_volume';

const ID_STATISTICS_DATE =
    '0_userdata.0.telegram.tagesstatistik.date';


// --------------------------------------------------
// Interner Messwert-Puffer
// --------------------------------------------------

let waterValues = [];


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


function getMedian(values) {

    if (values.length === 0) {
        return null;
    }

    const sorted = [...values].sort(
        (a, b) => a - b
    );

    const middle = Math.floor(
        sorted.length / 2
    );

    if (sorted.length % 2 === 0) {

        return (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
    }

    return sorted[middle];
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
    ID_WATER_COLLECTED,
    0,
    {
        type: 'number',
        name: 'Aufgefangenes Wasser',
        unit: 'l',
        read: true,
        write: true
    }
);


createState(
    ID_WATER_USED,
    0,
    {
        type: 'number',
        name: 'Entnommenes Wasser',
        unit: 'l',
        read: true,
        write: true
    }
);


createState(
    ID_WATER_BALANCE,
    0,
    {
        type: 'number',
        name: 'Absolute Wasseränderung des Tages',
        unit: 'l',
        read: true,
        write: true
    }
);


createState(
    ID_LAST_VOLUME,
    null,
    {
        type: 'number',
        name: 'Letzter geglätteter Tankinhalt',
        unit: 'l',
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
// Tankmessung glätten und auswerten
// --------------------------------------------------

function evaluateWaterLevel() {

    ensureCurrentDay();

    const rawVolume =
        getNumber(ID_WASSERTANK_LITER);

    if (rawVolume === null) {
        return;
    }


    /*
     * Negative Werte sind unmöglich.
     */
    if (rawVolume < 0) {

        log(
            `Negativer Tankwert verworfen: ${rawVolume} Liter`,
            'warn'
        );

        return;
    }


    // Messwert in Median-Puffer aufnehmen

    waterValues.push(rawVolume);


    // Puffergröße begrenzen

    while (
        waterValues.length > WATER_FILTER_SIZE
    ) {
        waterValues.shift();
    }


    /*
     * Erst auswerten, wenn genügend
     * Messwerte vorhanden sind.
     */
    if (
        waterValues.length < WATER_FILTER_SIZE
    ) {

        log(
            `Tankfilter wird gefüllt: ${waterValues.length}/${WATER_FILTER_SIZE}`
        );

        return;
    }


    const filteredVolume =
        getMedian(waterValues);


    if (filteredVolume === null) {
        return;
    }


    const lastVolume =
        getNumber(ID_LAST_VOLUME);


    /*
     * Erster gültiger Messwert
     */
    if (lastVolume === null) {

        setState(
            ID_LAST_VOLUME,
            filteredVolume,
            true
        );

        log(
            `Tank Referenzwert gesetzt: ${filteredVolume.toFixed(0)} Liter`
        );

        return;
    }


    const difference =
        filteredVolume - lastVolume;


    /*
     * Kleine Schwankungen ignorieren
     */
    if (
        Math.abs(difference) <
        WATER_MIN_CHANGE_LITERS
    ) {
        return;
    }


    /*
     * Großen Sprung als Sensorfehler behandeln.
     *
     * WICHTIG:
     * Der Referenzwert wird hier NICHT verändert.
     */
    if (
        Math.abs(difference) >
        WATER_MAX_CHANGE_LITERS
    ) {

        log(
            [
                'Unplausibler Tanksprung verworfen:',
                `${lastVolume.toFixed(0)} →`,
                `${filteredVolume.toFixed(0)} Liter`,
                `(${difference.toFixed(0)} Liter)`
            ].join(' '),
            'warn'
        );

        return;
    }


    // Wasser hinzugekommen

    if (difference > 0) {

        const collected =
            getNumber(ID_WATER_COLLECTED) || 0;

        setState(
            ID_WATER_COLLECTED,
            collected + difference,
            true
        );

        const balance =
            getNumber(ID_WATER_BALANCE) || 0;

        setState(
            ID_WATER_BALANCE,
            balance + difference,
            true
        );

        log(
            `Wasser aufgefangen: +${difference.toFixed(0)} Liter`
        );
    }


    // Wasser entnommen

    if (difference < 0) {

        const used =
            getNumber(ID_WATER_USED) || 0;

        setState(
            ID_WATER_USED,
            used + Math.abs(difference),
            true
        );

        const balance =
            getNumber(ID_WATER_BALANCE) || 0;

        setState(
            ID_WATER_BALANCE,
            balance + difference,
            true
        );

        log(
            `Wasser entnommen: ${Math.abs(difference).toFixed(0)} Liter`
        );
    }


    /*
     * Nur plausible Änderungen werden
     * als neuer Referenzwert gespeichert.
     */
    setState(
        ID_LAST_VOLUME,
        filteredVolume,
        true
    );
}


/*
 * Der Sensor darf beliebig oft neue Werte liefern. Für die Statistik wird
 * lediglich alle drei Minuten eine Stichprobe in den Medianfilter aufgenommen.
 */
schedule(
    `*/${WATER_SAMPLE_INTERVAL_MINUTES} * * * *`,
    evaluateWaterLevel
);


// --------------------------------------------------
// Tagesübersicht
// --------------------------------------------------

function getDailyStatus() {

    ensureCurrentDay();

    const minTemp =
        getNumber(ID_MIN_TEMP);

    const maxTemp =
        getNumber(ID_MAX_TEMP);

    const collected =
        getNumber(ID_WATER_COLLECTED) || 0;

    const used =
        getNumber(ID_WATER_USED) || 0;

    const balance =
        getNumber(ID_WATER_BALANCE) || 0;

    const percent =
        getNumber(ID_WASSERTANK_PROZENT);

    const liters =
        getNumber(ID_WASSERTANK_LITER);


    const lines = [
        '📊 Tagesübersicht',
        '',
        '🌡 Wetter'
    ];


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

    lines.push('');
    lines.push('💧 Wasser');


    lines.push(
        `🌧 Aufgefangen: ${formatLiters(collected)} Liter`
    );


    lines.push(
        `🚰 Entnommen: ${formatLiters(used)} Liter`
    );


    lines.push(
        `➕/➖ Änderung: ${balance >= 0 ? '+' : ''}${formatLiters(balance)} Liter`
    );

    if (
        percent !== null &&
        liters !== null
    ) {

        lines.push('');

        lines.push(
            `💧 Tankstand: ${percent.toFixed(0)} %`
        );

        lines.push(
            `🚰 ${formatLiters(liters)} Liter`
        );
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

    const currentVolume =
        getNumber(ID_WASSERTANK_LITER);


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
        ID_WATER_COLLECTED,
        0,
        true
    );


    setState(
        ID_WATER_USED,
        0,
        true
    );


    setState(
        ID_WATER_BALANCE,
        0,
        true
    );


    setState(
        ID_LAST_VOLUME,
        currentVolume,
        true
    );


    setState(
        ID_STATISTICS_DATE,
        getLocalDateKey(),
        true
    );


    /*
     * Medianfilter neu beginnen.
     */
    waterValues = [];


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

    const message =
        getDailyStatus();


    sendTo(
        TELEGRAM_INSTANCE,
        'send',
        {
            chatId: GROUP_CHAT_ID,
            text: message
        }
    );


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
    'Telegram Tagesstatistik mit Tankfilter gestartet.'
);
