/*
 * ioBroker Remko AC automation
 *
 * Einschalten:
 * - Innen > START_THRESHOLD
 * - Außen >= OUTDOOR_STOP_THRESHOLD
 * - beide Fenster geschlossen
 * - beide Fenster mindestens WINDOW_CLOSE_DELAY geschlossen
 *
 * Ausschalten:
 * - Innen < STOP_THRESHOLD
 * - Außen < OUTDOOR_STOP_THRESHOLD
 * - mindestens ein Fenster länger als WINDOW_OPEN_DELAY offen
 *
 * Alle Ereignisse laufen über eine zentrale Steuerfunktion.
 */


/* ============================================================
 * DATA POINTS
 * ============================================================ */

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


/* ============================================================
 * SETTINGS
 * ============================================================ */

// AC einschalten oberhalb dieser Innentemperatur.
const START_THRESHOLD = 27;

// AC ausschalten unterhalb dieser Innentemperatur.
const STOP_THRESHOLD = 26.5;

// Unterhalb dieser Außentemperatur AC ausschalten.
const OUTDOOR_STOP_THRESHOLD = 26.5;

// Solltemperatur der Klimaanlage.
const TARGET_TEMPERATURE = 28;


/*
 * Fenster-Verzögerungen
 *
 * Beispiele:
 *
 * 30 * 1000        = 30 Sekunden
 * 60 * 1000        = 1 Minute
 * 2 * 60 * 1000    = 2 Minuten
 * 5 * 60 * 1000    = 5 Minuten
 */

// Fenster muss so lange offen sein,
// bevor die Klima ausgeschaltet wird.
const WINDOW_OPEN_DELAY = 60 * 1000;

// Beide Fenster müssen so lange geschlossen sein,
// bevor die Klima wieder eingeschaltet werden darf.
const WINDOW_CLOSE_DELAY = 60 * 1000;


/* ============================================================
 * INTERNAL STATE
 * ============================================================ */

let windowOpenTimer = null;
let windowCloseTimer = null;

// Verhindert parallele MQTT-Schaltsequenzen.
let switchingInProgress = false;

// Falls während einer Schaltsequenz ein neues Ereignis kommt,
// wird danach nochmals geprüft.
let reevaluationRequested = false;


/* ============================================================
 * HELPER FUNCTIONS
 * ============================================================ */

const wait = milliseconds =>
    new Promise(resolve => setTimeout(resolve, milliseconds));


function getIndoorTemperature() {
    return Number(
        getState(INDOOR_TEMPERATURE)?.val
    );
}


function getOutdoorTemperature() {
    return Number(
        getState(OUTDOOR_TEMPERATURE)?.val
    );
}


function isWindow1Open() {
    return getState(WINDOW_1)?.val === true;
}


function isWindow2Open() {
    return getState(WINDOW_2)?.val === true;
}


function areAllWindowsClosed() {
    return !isWindow1Open() && !isWindow2Open();
}


function getWindowStatusText() {
    return (
        `Fenster 1: ${isWindow1Open() ? 'offen' : 'geschlossen'}, ` +
        `Fenster 2: ${isWindow2Open() ? 'offen' : 'geschlossen'}`
    );
}


function isAirConditionerOn() {
    return getState(REMKO_POWER)?.val === true;
}


/* ============================================================
 * AC SWITCHING
 * ============================================================ */

async function switchOnAirConditioner() {

    if (switchingInProgress) {
        reevaluationRequested = true;
        return;
    }

    if (isAirConditionerOn()) {
        return;
    }

    switchingInProgress = true;

    try {

        const indoorTemperature = getIndoorTemperature();

        log(
            `Remko AC wird eingeschaltet. ` +
            `Innen: ${indoorTemperature} °C, ` +
            `Solltemperatur: ${TARGET_TEMPERATURE} °C.`,
            'info'
        );


        /*
         * Zuerst kompletten Zielzustand setzen.
         */
        await setStateAsync(
            REMKO_TEMPERATURE,
            TARGET_TEMPERATURE,
            false
        );

        await wait(250);


        await setStateAsync(
            REMKO_SWING,
            true,
            false
        );

        await wait(250);


        /*
         * Danach einschalten.
         */
        await setStateAsync(
            REMKO_POWER,
            true,
            false
        );

        await wait(500);


        /*
         * Kompletten Zustand nochmals senden.
         */
        await setStateAsync(
            REMKO_RESEND,
            true,
            false
        );

        await wait(250);


        /*
         * Virtuellen Button lokal zurücksetzen.
         */
        await setStateAsync(
            REMKO_RESEND,
            false,
            true
        );


        log(
            'Remko AC Einschaltsequenz abgeschlossen.',
            'info'
        );

    } catch (error) {

        log(
            `Fehler beim Einschalten der Remko AC: ` +
            `${error.stack || error}`,
            'error'
        );

    } finally {

        switchingInProgress = false;

        /*
         * Falls während der Schaltsequenz etwas passiert ist,
         * nochmals den aktuellen Zustand prüfen.
         */
        if (reevaluationRequested) {

            reevaluationRequested = false;

            setTimeout(() => {
                evaluateAirConditioner(
                    'Erneute Prüfung nach Schaltvorgang.'
                );
            }, 100);
        }
    }
}


async function switchOffAirConditioner(reason) {

    if (switchingInProgress) {
        reevaluationRequested = true;
        return;
    }

    if (!isAirConditionerOn()) {
        return;
    }

    switchingInProgress = true;

    try {

        log(
            `${reason} Remko AC wird ausgeschaltet.`,
            'info'
        );


        await setStateAsync(
            REMKO_POWER,
            false,
            false
        );

        await wait(500);


        await setStateAsync(
            REMKO_RESEND,
            true,
            false
        );

        await wait(250);


        await setStateAsync(
            REMKO_RESEND,
            false,
            true
        );


        log(
            'Remko AC Ausschaltsequenz abgeschlossen.',
            'info'
        );

    } catch (error) {

        log(
            `Fehler beim Ausschalten der Remko AC: ` +
            `${error.stack || error}`,
            'error'
        );

    } finally {

        switchingInProgress = false;


        if (reevaluationRequested) {

            reevaluationRequested = false;

            setTimeout(() => {
                evaluateAirConditioner(
                    'Erneute Prüfung nach Schaltvorgang.'
                );
            }, 100);
        }
    }
}


/* ============================================================
 * CENTRAL CONTROL
 * ============================================================ */

async function evaluateAirConditioner(reason) {

    /*
     * Läuft gerade eine MQTT-Schaltsequenz,
     * erst danach erneut prüfen.
     */
    if (switchingInProgress) {

        reevaluationRequested = true;
        return;
    }


    const indoorTemperature =
        getIndoorTemperature();

    const outdoorTemperature =
        getOutdoorTemperature();

    const windowsClosed =
        areAllWindowsClosed();

    const acIsOn =
        isAirConditionerOn();


    /*
     * Temperaturwerte prüfen.
     */
    if (!Number.isFinite(indoorTemperature)) {

        log(
            `Klima-Prüfung abgebrochen: ` +
            `ungültige Innentemperatur.`,
            'warn'
        );

        return;
    }


    if (!Number.isFinite(outdoorTemperature)) {

        log(
            `Klima-Prüfung abgebrochen: ` +
            `ungültige Außentemperatur.`,
            'warn'
        );

        return;
    }


    /*
     * ========================================================
     * AC IST EINGESCHALTET
     * ========================================================
     */

    if (acIsOn) {

        /*
         * Innentemperatur zu niedrig.
         *
         * Dieser Zustand hat Vorrang und braucht
         * keine Fenster-Verzögerung.
         */
        if (indoorTemperature < STOP_THRESHOLD) {

            await switchOffAirConditioner(
                `Innentemperatur beträgt ` +
                `${indoorTemperature} °C.`
            );

            return;
        }


        /*
         * Außentemperatur zu niedrig.
         */
        if (
            outdoorTemperature <
            OUTDOOR_STOP_THRESHOLD
        ) {

            await switchOffAirConditioner(
                `Außentemperatur beträgt ` +
                `${outdoorTemperature} °C.`
            );

            return;
        }


        /*
         * Fenster offen.
         *
         * Nicht sofort ausschalten:
         * Fenster-Timer kümmert sich darum.
         */
        if (!windowsClosed) {

            log(
                `${reason} Klima bleibt vorerst an. ` +
                `Mindestens ein Fenster ist offen. ` +
                getWindowStatusText(),
                'info'
            );

            return;
        }


        /*
         * Alle Bedingungen weiterhin erfüllt.
         */
        return;
    }


    /*
     * ========================================================
     * AC IST AUSGESCHALTET
     * ========================================================
     */


    /*
     * Innen nicht warm genug.
     */
    if (
        indoorTemperature <=
        START_THRESHOLD
    ) {

        return;
    }


    /*
     * Außen zu kalt.
     */
    if (
        outdoorTemperature <
        OUTDOOR_STOP_THRESHOLD
    ) {

        return;
    }


    /*
     * Fenster offen.
     */
    if (!windowsClosed) {

        return;
    }


    /*
     * Alle Bedingungen erfüllt.
     *
     * Normalerweise wird diese Funktion nach Ablauf
     * des Fenster-Schließen-Timers aufgerufen.
     */
    await switchOnAirConditioner();
}


/* ============================================================
 * WINDOW TIMER MANAGEMENT
 * ============================================================ */

function startWindowOpenTimer() {

    /*
     * Sobald ein Fenster geöffnet wird,
     * darf kein Einschalt-Timer mehr laufen.
     */
    if (windowCloseTimer !== null) {

        clearTimeout(windowCloseTimer);
        windowCloseTimer = null;

        log(
            'Fenster wurde geöffnet. ' +
            'Wiedereinschalt-Timer abgebrochen.',
            'info'
        );
    }


    /*
     * Nur einen Ausschalt-Timer starten.
     */
    if (windowOpenTimer !== null) {
        return;
    }


    log(
        `Mindestens ein Fenster ist offen. ` +
        `Klima wird nach ${WINDOW_OPEN_DELAY / 1000} Sekunden ` +
        `ausgeschaltet, falls weiterhin ein Fenster offen ist. ` +
        getWindowStatusText(),
        'info'
    );


    windowOpenTimer = setTimeout(
        async () => {

            windowOpenTimer = null;


            try {

                /*
                 * Nach Ablauf nochmals den echten
                 * Fensterzustand prüfen.
                 */
                if (!areAllWindowsClosed()) {

                    await switchOffAirConditioner(
                        `Mindestens ein Fenster ist seit ` +
                        `${WINDOW_OPEN_DELAY / 1000} Sekunden offen. ` +
                        getWindowStatusText() + '.'
                    );

                } else {

                    log(
                        `Beide Fenster wurden rechtzeitig geschlossen. ` +
                        `Klima bleibt an.`,
                        'info'
                    );
                }

            } catch (error) {

                log(
                    `Fehler im Fenster-Offen-Timer: ` +
                    `${error.stack || error}`,
                    'error'
                );
            }

        },
        WINDOW_OPEN_DELAY
    );
}


function startWindowCloseTimer() {

    /*
     * Beide Fenster geschlossen:
     * eventuell laufenden Ausschalt-Timer abbrechen.
     */
    if (windowOpenTimer !== null) {

        clearTimeout(windowOpenTimer);
        windowOpenTimer = null;

        log(
            'Beide Fenster geschlossen. ' +
            'Ausschalt-Timer abgebrochen.',
            'info'
        );
    }


    /*
     * Klima läuft bereits.
     *
     * Dann brauchen wir keinen Einschalt-Timer.
     */
    if (isAirConditionerOn()) {
        return;
    }


    /*
     * Nur einen Einschalt-Timer starten.
     */
    if (windowCloseTimer !== null) {
        return;
    }


    log(
        `Beide Fenster sind geschlossen. ` +
        `Bedingungen werden nach ` +
        `${WINDOW_CLOSE_DELAY / 1000} Sekunden geprüft.`,
        'info'
    );


    windowCloseTimer = setTimeout(
        async () => {

            windowCloseTimer = null;


            try {

                /*
                 * Fenster müssen während der ganzen
                 * Verzögerung geschlossen geblieben sein.
                 */
                if (!areAllWindowsClosed()) {

                    log(
                        `Wiedereinschalten abgebrochen. ` +
                        `Mindestens ein Fenster ist wieder offen.`,
                        'info'
                    );

                    return;
                }


                await evaluateAirConditioner(
                    `Beide Fenster sind seit ` +
                    `${WINDOW_CLOSE_DELAY / 1000} Sekunden geschlossen.`
                );

            } catch (error) {

                log(
                    `Fehler im Fenster-Geschlossen-Timer: ` +
                    `${error.stack || error}`,
                    'error'
                );
            }

        },
        WINDOW_CLOSE_DELAY
    );
}


/* ============================================================
 * INDOOR TEMPERATURE
 * ============================================================ */

on(
    {
        id: INDOOR_TEMPERATURE,
        change: 'ne'
    },

    async event => {

        const currentTemperature =
            Number(event.state.val);

        const previousTemperature =
            Number(event.oldState?.val);


        if (
            !Number.isFinite(currentTemperature) ||
            !Number.isFinite(previousTemperature)
        ) {
            return;
        }


        try {

            /*
             * Einschalt-Schwelle überschritten.
             */
            if (
                currentTemperature > START_THRESHOLD &&
                previousTemperature <= START_THRESHOLD
            ) {

                /*
                 * Wenn beide Fenster geschlossen sind,
                 * kann direkt geprüft werden.
                 *
                 * Die Fenster-Verzögerung ist insbesondere
                 * für das Wieder-Schließen gedacht.
                 */
                await evaluateAirConditioner(
                    `Innentemperatur ist auf ` +
                    `${currentTemperature} °C gestiegen.`
                );
            }


            /*
             * Ausschalt-Schwelle unterschritten.
             */
            else if (
                currentTemperature < STOP_THRESHOLD &&
                previousTemperature >= STOP_THRESHOLD
            ) {

                await evaluateAirConditioner(
                    `Innentemperatur ist auf ` +
                    `${currentTemperature} °C gefallen.`
                );
            }


        } catch (error) {

            log(
                `Fehler bei Innentemperatur-Ereignis: ` +
                `${error.stack || error}`,
                'error'
            );
        }
    }
);


/* ============================================================
 * OUTDOOR TEMPERATURE
 * ============================================================ */

on(
    {
        id: OUTDOOR_TEMPERATURE,
        change: 'ne'
    },

    async event => {

        const currentTemperature =
            Number(event.state.val);

        const previousTemperature =
            Number(event.oldState?.val);


        if (
            !Number.isFinite(currentTemperature) ||
            !Number.isFinite(previousTemperature)
        ) {
            return;
        }


        try {

            /*
             * Außentemperatur fällt unter Grenzwert.
             */
            if (
                currentTemperature < OUTDOOR_STOP_THRESHOLD &&
                previousTemperature >= OUTDOOR_STOP_THRESHOLD
            ) {

                await evaluateAirConditioner(
                    `Außentemperatur ist auf ` +
                    `${currentTemperature} °C gefallen.`
                );
            }


            /*
             * Außentemperatur steigt wieder über Grenzwert.
             */
            else if (
                currentTemperature >= OUTDOOR_STOP_THRESHOLD &&
                previousTemperature < OUTDOOR_STOP_THRESHOLD
            ) {

                await evaluateAirConditioner(
                    `Außentemperatur ist auf ` +
                    `${currentTemperature} °C gestiegen.`
                );
            }


        } catch (error) {

            log(
                `Fehler bei Außentemperatur-Ereignis: ` +
                `${error.stack || error}`,
                'error'
            );
        }
    }
);


/* ============================================================
 * WINDOWS
 * ============================================================ */

on(
    {
        id: [
            WINDOW_1,
            WINDOW_2
        ],
        change: 'ne'
    },

    event => {

        try {

            /*
             * Mindestens ein Fenster offen.
             */
            if (!areAllWindowsClosed()) {

                startWindowOpenTimer();

                return;
            }


            /*
             * Beide Fenster geschlossen.
             */
            startWindowCloseTimer();


        } catch (error) {

            log(
                `Fehler bei Fenster-Ereignis: ` +
                `${error.stack || error}`,
                'error'
            );
        }
    }
);


/* ============================================================
 * SCRIPT START
 * ============================================================ */

log(
    `Remko Klimaautomatik gestartet. ` +
    `EIN: innen > ${START_THRESHOLD} °C, ` +
    `außen >= ${OUTDOOR_STOP_THRESHOLD} °C, ` +
    `beide Fenster geschlossen. ` +
    `AUS: innen < ${STOP_THRESHOLD} °C, ` +
    `außen < ${OUTDOOR_STOP_THRESHOLD} °C ` +
    `oder Fenster länger als ` +
    `${WINDOW_OPEN_DELAY / 1000} Sekunden offen. ` +
    `Wiedereinschalten nach ` +
    `${WINDOW_CLOSE_DELAY / 1000} Sekunden ` +
    `mit geschlossenen Fenstern.`,
    'info'
);


/*
 * Beim Scriptstart einmal den aktuellen Zustand prüfen.
 *
 * Bei offenen Fenstern wird gegebenenfalls bereits
 * der Ausschalt-Timer gestartet.
 */
setTimeout(() => {

    if (areAllWindowsClosed()) {

        evaluateAirConditioner(
            'Initiale Prüfung nach Scriptstart.'
        );

    } else {

        startWindowOpenTimer();
    }

}, 2000);