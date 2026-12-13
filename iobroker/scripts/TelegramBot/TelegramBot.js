const TELEGRAM_INSTANCE = 'telegram.1';

const ID_TEMPERATUR =
    'hm-rpc.0.MEQ0832943.1.TEMPERATURE';

const ID_WASSERTANK_PROZENT =
    'mqtt.0.waterlevel.level_percent';

const ID_WASSERTANK_LITER =
    'mqtt.0.waterlevel.volume_liters';


function getWeather() {
    const state = getState(ID_TEMPERATUR);

    if (
        !state ||
        state.val === null ||
        state.val === undefined
    ) {
        return '🌤 Wetterdaten sind derzeit nicht verfügbar.';
    }

    const temperature = Number(state.val);

    if (!Number.isFinite(temperature)) {
        return '🌤 Die Wetterstation liefert aktuell keinen gültigen Wert.';
    }

    const formattedTemperature = temperature
        .toFixed(1)
        .replace('.', ',');

    return [
        '🌤 Aktuelles Wetter',
        '',
        `🌡 Außentemperatur: ${formattedTemperature} °C`,
        '',
        `🕒 Stand: ${formatDate(new Date(), 'DD.MM.YYYY hh:mm')}`
    ].join('\n');
}


function getWaterTank() {
    const percentState = getState(ID_WASSERTANK_PROZENT);
    const literState = getState(ID_WASSERTANK_LITER);

    if (
        !percentState ||
        !literState ||
        percentState.val === null ||
        percentState.val === undefined ||
        literState.val === null ||
        literState.val === undefined
    ) {
        return '💧 Wassertank ist derzeit nicht verfügbar.';
    }

    const percent = Number(percentState.val);
    const liters = Number(literState.val);

    if (
        !Number.isFinite(percent) ||
        !Number.isFinite(liters)
    ) {
        return '💧 Wassertank liefert aktuell keine gültigen Werte.';
    }

    const safePercent = Math.max(
        0,
        Math.min(100, percent)
    );

    const bars = Math.round(safePercent / 10);

    const gauge =
        '█'.repeat(bars) +
        '░'.repeat(10 - bars);

    const formattedLiters = liters.toLocaleString('de-DE', {
        maximumFractionDigits: 0
    });

    return [
        '💧 Wassertank',
        '',
        `${gauge} ${safePercent.toFixed(0)} %`,
        '',
        `🚰 ${formattedLiters} Liter`,
        '',
        `🕒 Stand: ${formatDate(new Date(), 'DD.MM.YYYY hh:mm')}`
    ].join('\n');
}


function getStatus() {
    const temperatureState = getState(ID_TEMPERATUR);
    const percentState = getState(ID_WASSERTANK_PROZENT);
    const literState = getState(ID_WASSERTANK_LITER);

    let weatherText = '🌡 Außentemperatur: nicht verfügbar';
    let waterText = '💧 Wassertank: nicht verfügbar';

    if (
        temperatureState &&
        temperatureState.val !== null &&
        temperatureState.val !== undefined
    ) {
        const temperature = Number(temperatureState.val);

        if (Number.isFinite(temperature)) {
            weatherText =
                `🌡 Außentemperatur: ${temperature
                    .toFixed(1)
                    .replace('.', ',')} °C`;
        }
    }

    if (
        percentState &&
        literState &&
        percentState.val !== null &&
        percentState.val !== undefined &&
        literState.val !== null &&
        literState.val !== undefined
    ) {
        const percent = Number(percentState.val);
        const liters = Number(literState.val);

        if (
            Number.isFinite(percent) &&
            Number.isFinite(liters)
        ) {
            const safePercent = Math.max(
                0,
                Math.min(100, percent)
            );

            const formattedLiters = liters.toLocaleString('de-DE', {
                maximumFractionDigits: 0
            });

            waterText =
                `💧 Wassertank: ${safePercent.toFixed(0)} % ` +
                `(${formattedLiters} Liter)`;
        }
    }

    return [
        '📊 Aktuelle Messwerte',
        '',
        weatherText,
        waterText,
        '',
        `🕒 Stand: ${formatDate(new Date(), 'DD.MM.YYYY hh:mm')}`
    ].join('\n');
}


function getHelp() {
    return [
        '👋 Willkommen beim Messwerte-Bot!',
        '',
        'Verfügbare Befehle:',
        '',
        '/wetter – aktuelles Wetter',
        '/wassertank – aktueller Wassertank',
        '/status – alle Messwerte',
        '/start – diese Hilfe'
    ].join('\n');
}


function sendTelegramMessage(user, text) {
    sendTo(TELEGRAM_INSTANCE, 'send', {
        user: user,
        text: text
    });
}


on({
    id: `${TELEGRAM_INSTANCE}.communicate.request`,
    change: 'any'
}, function (obj) {

    const request = String(obj.state.val || '');

    const closingBracket = request.indexOf(']');

    if (
        !request.startsWith('[') ||
        closingBracket === -1
    ) {
        log(
            `Telegram-Nachricht konnte nicht verarbeitet werden: ${request}`,
            'warn'
        );

        return;
    }

    const user = request.substring(
        1,
        closingBracket
    );

    let command = request
        .substring(closingBracket + 1)
        .trim()
        .toLowerCase();

    // Telegram-Gruppen können beispielsweise
    // /status@MeinBot senden.
    command = command.replace(/@\S+$/, '');

    log(`Telegram-Befehl von ${user}: ${command}`);

    switch (command) {

        case '/start':
        case '/help':
            sendTelegramMessage(
                user,
                getHelp()
            );
            break;

        case '/wetter':
            sendTelegramMessage(
                user,
                getWeather()
            );
            break;

        case '/wassertank':
            sendTelegramMessage(
                user,
                getWaterTank()
            );
            break;

        case '/status':
            sendTelegramMessage(
                user,
                getStatus()
            );
            break;

        default:
            sendTelegramMessage(
                user,
                [
                    '🤔 Diesen Befehl kenne ich nicht.',
                    '',
                    'Sende /start für eine Übersicht.'
                ].join('\n')
            );
            break;
    }
});


log('Telegram Messwerte-Bot gestartet.');