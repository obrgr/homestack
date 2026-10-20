/*
 * Remko Klimaanlage - ioBroker JavaScript
 *
 * Einschalten:
 * - Innen > 27 °C
 * - Außen >= 26.5 °C
 * - Beide Fenster geschlossen
 * - Nach Fensterschließung 60 Sekunden warten
 *
 * Ausschalten:
 * - Innen < 26.5 °C
 * - Außen < 26.5 °C
 * - Mindestens ein Fenster 60 Sekunden offen
 *
 * MQTT RESEND wird als String gesendet.
 * Alle Schaltsequenzen werden serialisiert.
 */


/* =====================================================
 * DATENPUNKTE
 * ===================================================== */

const INDOOR_TEMPERATURE =
    'hm-rpc.0.LEQ0779337.4.ACTUAL_TEMPERATURE';

const OUTDOOR_TEMPERATURE =
    'hm-rpc.0.MEQ0832943.1.TEMPERATURE';

const WINDOW_1 =
    'hm-rpc.0.PEQ0567870.1.STATE';

const WINDOW_2 =
    'hm-rpc.0.MEQ0616042.1.STATE';

const REMKO_POWER =
    'mqtt.0.remko.ac.power';

const REMKO_TEMPERATURE =
    'mqtt.0.remko.ac.temperature';

const REMKO_SWING =
    'mqtt.0.remko.ac.swing';

const REMKO_RESEND =
    'mqtt.0.remko.ac.resend';


/* =====================================================
 * EINSTELLUNGEN
 * ===================================================== */

const START_THRESHOLD = 27;
const STOP_THRESHOLD = 26.5;
const OUTDOOR_STOP_THRESHOLD = 26.5;

const TARGET_TEMPERATURE = 28;

// Verzögerungen in Sekunden
const WINDOW_OPEN_DELAY = 60;
const WINDOW_CLOSE_DELAY = 60;

// Verzögerungen in Millisekunden
const OPEN_DELAY_MS = WINDOW_OPEN_DELAY * 1000;
const CLOSE_DELAY_MS = WINDOW_CLOSE_DELAY * 1000;


/* =====================================================
 * INTERNE VARIABLEN
 * ===================================================== */

let windowOpenTimer = null;
let windowCloseTimer = null;

let windowOpenSince = null;
let windowsClosedSince = null;

// Zeitpunkt, ab dem nach einer Fensterschließung
// wieder eingeschaltet werden darf.
let restartAllowedAt = 0;

// Merker für die Temperatur-Hysterese
let coolingDemand = false;

// Verhindert parallele Schaltsequenzen
let switchingInProgress = false;
let reevaluationRequested = false;

// Verhindert veraltete Timer-Aktionen
let windowGeneration = 0;


/* =====================================================
 * HILFSFUNKTIONEN
 * ===================================================== */

const wait = ms =>
    new Promise(resolve => setTimeout(resolve, ms));


function readTemperature(id) {
    const state = getState(id);

    if (
        !state ||
        state.val === null ||
        state.val === undefined ||
        state.val === ''
    ) {
        return NaN;
    }

    const value = Number(state.val);
    return Number.isFinite(value) ? value : NaN;
}


function getIndoorTemperature() {
    return readTemperature(INDOOR_TEMPERATURE);
}


function getOutdoorTemperature() {
    return readTemperature(OUTDOOR_TEMPERATURE);
}


/*
 * Homematic:
 * true  = offen
 * false = geschlossen
 *
 * Andere Werte gelten als unbekannt.
 */
function getWindowState(id) {
    const value = getState(id)?.val;

    if (value === true) return 'open';
    if (value === false) return 'closed';

    return 'unknown';
}


function areAllWindowsClosed() {
    return (
        getWindowState(WINDOW_1) === 'closed' &&
        getWindowState(WINDOW_2) === 'closed'
    );
}


function isAnyWindowOpen() {
    return (
        getWindowState(WINDOW_1) === 'open' ||
        getWindowState(WINDOW_2) === 'open'
    );
}


function getWindowStatusText() {
    const translate = state => {
        if (state === 'open') return 'offen';
        if (state === 'closed') return 'geschlossen';
        return 'unbekannt';
    };

    return (
        'Fenster 1: ' +
        translate(getWindowState(WINDOW_1)) +
        ', Fenster 2: ' +
        translate(getWindowState(WINDOW_2))
    );
}


/*
 * Unterstützt sowohl Boolean als auch String.
 * Bei unbekanntem Wert wird null zurückgegeben.
 */
function getPowerState() {
    const value = getState(REMKO_POWER)?.val;

    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;

    return null;
}


/*
 * MQTT-Werte passend zum ioBroker-Objekttyp
 * schreiben.
 *
 * resend wird ausdrücklich als String gesendet.
 */
function normalizeMqttValue(id, value) {
    if (id === REMKO_RESEND) {
        return String(value);
    }

    const type = getObject(id)?.common?.type;

    if (type === 'string') return String(value);
    if (type === 'boolean') return value === true;
    if (type === 'number') return Number(value);

    return value;
}


async function writeMqtt(id, value, ack = false) {
    await setStateAsync(
        id,
        normalizeMqttValue(id, value),
        ack
    );
}


/* =====================================================
 * TEMPERATUR-HYSTERESE
 * ===================================================== */

function updateCoolingDemand() {
    const indoor = getIndoorTemperature();

    if (!Number.isFinite(indoor)) {
        return;
    }

    if (indoor > START_THRESHOLD) {
        coolingDemand = true;
    } else if (indoor < STOP_THRESHOLD) {
        coolingDemand = false;
    }
}


/* =====================================================
 * MQTT SCHALTSEQUENZEN
 * ===================================================== */

async function sendResend() {
    // String statt Boolean: behebt die Warning.
    await writeMqtt(REMKO_RESEND, 'true', false);

    await wait(250);

    // Nur lokal zurücksetzen, kein neuer Befehl.
    await writeMqtt(REMKO_RESEND, 'false', true);
}


async function switchOnAirConditioner() {
    log(
        'Remko AC wird eingeschaltet. ' +
        'Solltemperatur: ' +
        TARGET_TEMPERATURE + ' °C.',
        'info'
    );

    await writeMqtt(
        REMKO_TEMPERATURE,
        TARGET_TEMPERATURE
    );

    await wait(250);

    await writeMqtt(REMKO_SWING, true);

    await wait(250);

    // Vor dem tatsächlichen Einschalten
    // alle Bedingungen erneut prüfen.
    if (!maySwitchOn()) {
        log(
            'Einschalten abgebrochen: ' +
            'Bedingungen nicht mehr erfüllt.',
            'info'
        );
        return;
    }

    await writeMqtt(REMKO_POWER, true);

    await wait(500);

    await sendResend();

    log(
        'Remko AC Einschaltsequenz abgeschlossen.',
        'info'
    );
}


async function switchOffAirConditioner(reason) {
    log(
        reason + ' Remko AC wird ausgeschaltet.',
        'info'
    );

    await writeMqtt(REMKO_POWER, false);

    await wait(500);

    await sendResend();

    log(
        'Remko AC Ausschaltsequenz abgeschlossen.',
        'info'
    );
}


/* =====================================================
 * FENSTER- UND STARTFREIGABE
 * ===================================================== */

function maySwitchOn() {
    const outdoor = getOutdoorTemperature();

    return (
        coolingDemand &&
        Number.isFinite(getIndoorTemperature()) &&
        Number.isFinite(outdoor) &&
        outdoor >= OUTDOOR_STOP_THRESHOLD &&
        areAllWindowsClosed() &&
        Date.now() >= restartAllowedAt
    );
}


function windowOffRequired() {
    // Bei unbekanntem Fensterstatus vorsichtshalber
    // kein Einschalten und bei laufender Klima
    // Ausschalten nach der Offen-Verzögerung.
    if (areAllWindowsClosed()) {
        return false;
    }

    return (
        windowOpenSince !== null &&
        Date.now() - windowOpenSince >= OPEN_DELAY_MS
    );
}


/* =====================================================
 * ZENTRALE STEUERUNG
 * ===================================================== */

async function evaluateAirConditioner(reason) {
    if (switchingInProgress) {
        reevaluationRequested = true;
        return;
    }

    switchingInProgress = true;

    try {
        updateCoolingDemand();

        const indoor = getIndoorTemperature();
        const outdoor = getOutdoorTemperature();
        const power = getPowerState();

        if (
            !Number.isFinite(indoor) ||
            !Number.isFinite(outdoor)
        ) {
            log(
                'Ungültige Temperaturwerte. ' +
                'Automatisches Einschalten gesperrt.',
                'warn'
            );
            return;
        }

        if (power === null) {
            log(
                'Unbekannter Klima-Power-Status. ' +
                'Keine Schaltung ausgeführt.',
                'warn'
            );
            return;
        }

        /*
         * Ausschalten hat Vorrang.
         */
        if (power === true) {
            if (indoor < STOP_THRESHOLD) {
                await switchOffAirConditioner(
                    'Innentemperatur: ' + indoor + ' °C.'
                );
                return;
            }

            if (outdoor < OUTDOOR_STOP_THRESHOLD) {
                await switchOffAirConditioner(
                    'Außentemperatur: ' + outdoor + ' °C.'
                );
                return;
            }

            if (windowOffRequired()) {
                await switchOffAirConditioner(
                    'Fenster länger als ' +
                    WINDOW_OPEN_DELAY +
                    ' Sekunden offen. ' +
                    getWindowStatusText() + '.'
                );
                return;
            }
        }

        /*
         * Einschalten nur bei vollständiger Freigabe.
         */
        if (power === false && maySwitchOn()) {
            await switchOnAirConditioner();
        }

    } catch (error) {
        log(
            'Remko Steuerungsfehler: ' +
            (error.stack || error),
            'error'
        );

    } finally {
        switchingInProgress = false;

        if (reevaluationRequested) {
            reevaluationRequested = false;

            setTimeout(() => {
                evaluateAirConditioner(
                    'Nachprüfung nach Schaltsequenz'
                );
            }, 100);
        }
    }
}


/* =====================================================
 * TIMER VERWALTUNG
 * ===================================================== */

function cancelOpenTimer() {
    if (windowOpenTimer !== null) {
        clearTimeout(windowOpenTimer);
        windowOpenTimer = null;
    }
}


function cancelCloseTimer() {
    if (windowCloseTimer !== null) {
        clearTimeout(windowCloseTimer);
        windowCloseTimer = null;
    }
}


function handleWindowChange(reason) {
    const generation = ++windowGeneration;

    if (areAllWindowsClosed()) {
        cancelOpenTimer();
        windowOpenSince = null;

        // Nur beim Übergang von nicht vollständig
        // geschlossen zu vollständig geschlossen
        // eine neue Wartezeit beginnen.
        if (windowsClosedSince === null) {
            windowsClosedSince = Date.now();

            restartAllowedAt =
                windowsClosedSince + CLOSE_DELAY_MS;

            log(
                'Beide Fenster geschlossen. ' +
                'Wiedereinschalten frühestens in ' +
                WINDOW_CLOSE_DELAY + ' Sekunden.',
                'info'
            );
        }

        cancelCloseTimer();

        const remaining = Math.max(
            0,
            restartAllowedAt - Date.now()
        );

        if (remaining > 0) {
            windowCloseTimer = setTimeout(() => {
                windowCloseTimer = null;

                if (generation !== windowGeneration) return;
                if (!areAllWindowsClosed()) return;

                evaluateAirConditioner(
                    'Fenster-Schließverzögerung abgelaufen'
                );
            }, remaining);
        }

        evaluateAirConditioner(reason);
        return;
    }

    /*
     * Mindestens ein Fenster ist offen
     * oder der Zustand ist unbekannt.
     */
    cancelCloseTimer();
    windowsClosedSince = null;
    restartAllowedAt = Infinity;

    if (windowOpenSince === null) {
        windowOpenSince = Date.now();

        log(
            'Fenster nicht vollständig geschlossen. ' +
            'Ausschaltverzögerung: ' +
            WINDOW_OPEN_DELAY + ' Sekunden. ' +
            getWindowStatusText(),
            'info'
        );
    }

    cancelOpenTimer();

    const remaining = Math.max(
        0,
        OPEN_DELAY_MS -
        (Date.now() - windowOpenSince)
    );

    windowOpenTimer = setTimeout(() => {
        windowOpenTimer = null;

        if (generation !== windowGeneration) return;
        if (areAllWindowsClosed()) return;

        evaluateAirConditioner(
            'Fenster-Offenverzögerung abgelaufen'
        );
    }, remaining);

    evaluateAirConditioner(reason);
}


/* =====================================================
 * TEMPERATUR-EREIGNISSE
 * ===================================================== */

on({
    id: INDOOR_TEMPERATURE,
    change: 'ne'
}, () => {
    evaluateAirConditioner(
        'Innentemperatur geändert'
    );
});


on({
    id: OUTDOOR_TEMPERATURE,
    change: 'ne'
}, () => {
    evaluateAirConditioner(
        'Außentemperatur geändert'
    );
});


/* =====================================================
 * FENSTER-EREIGNISSE
 * ===================================================== */

on({
    id: [WINDOW_1, WINDOW_2],
    change: 'ne'
}, () => {
    handleWindowChange(
        'Fensterzustand geändert'
    );
});


/* =====================================================
 * SCRIPTSTART
 * ===================================================== */

log(
    'Remko Klimaautomatik gestartet. ' +
    'EIN über ' + START_THRESHOLD + ' °C, ' +
    'AUS unter ' + STOP_THRESHOLD + ' °C. ' +
    'Außengrenze: ' + OUTDOOR_STOP_THRESHOLD + ' °C. ' +
    'Fenster AUF: ' + WINDOW_OPEN_DELAY + ' s, ' +
    'Fenster ZU: ' + WINDOW_CLOSE_DELAY + ' s.',
    'info'
);

// Initiale Temperatur-Hysterese bestimmen.
// Im Zwischenbereich den aktuellen Power-Zustand
// als Ausgangspunkt verwenden.
const initialIndoor = getIndoorTemperature();

if (Number.isFinite(initialIndoor)) {
    if (initialIndoor > START_THRESHOLD) {
        coolingDemand = true;
    } else if (initialIndoor < STOP_THRESHOLD) {
        coolingDemand = false;
    } else {
        coolingDemand = getPowerState() === true;
    }
}

// Aktuellen Fensterstatus beim Start berücksichtigen.
setTimeout(() => {
    handleWindowChange('Initialprüfung nach Scriptstart');
}, 2000);
