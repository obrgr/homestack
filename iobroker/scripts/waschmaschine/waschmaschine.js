const POWER_ID  = 'shelly.0.shellyplugmg3#0892725bac00#1.Relay0.Power';
const ENERGY_ID = 'shelly.0.shellyplugmg3#0892725bac00#1.Relay0.Energy';

// --------------------------------------------------
// Einstellungen
// --------------------------------------------------

const START_POWER_W = 70;        // ab dieser Leistung gilt die Maschine als aktiv
const START_TIME_SEC = 120;      // muss 2 Minuten über der Schwelle bleiben

const FINISH_POWER_W = 40;       // darunter gilt sie als praktisch fertig
const FINISH_TIME_SEC = 180;     // muss 3 Minuten unter der Schwelle bleiben

const CHECK_INTERVAL_SEC = 10;   // alle 10 Sekunden prüfen

const NOTIFY_COOLDOWN_MIN = 60;


// --------------------------------------------------
// Interner Zustand
// --------------------------------------------------

let running = false;

let startCandidateSince = null;
let finishCandidateSince = null;

let washingStartTime = null;
let energyAtStart = null;


// --------------------------------------------------
// Hilfsfunktionen
// --------------------------------------------------

function formatDuration(ms) {
    const totalMinutes = Math.round(ms / 60000);

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0) {
        return `${hours} Std. ${minutes} Min.`;
    }

    return `${minutes} Min.`;
}


function formatEnergy(wh) {
    return `${(wh / 1000).toFixed(2).replace('.', ',')} kWh`;
}


// --------------------------------------------------
// Überwachung
// --------------------------------------------------

setInterval(() => {

    const powerState = getState(POWER_ID);

    if (
        !powerState ||
        powerState.val === null ||
        powerState.val === undefined
    ) {
        return;
    }

    const power = Number(powerState.val);

    if (!Number.isFinite(power)) {
        return;
    }

    const now = Date.now();


    // ==================================================
    // Maschine läuft noch nicht
    // ==================================================

    if (!running) {

        if (power >= START_POWER_W) {

            // Beginn der möglichen Startphase merken
            if (startCandidateSince === null) {
                startCandidateSince = now;
            }

            // Leistung lange genug über Startschwelle?
            if (
                now - startCandidateSince >=
                START_TIME_SEC * 1000
            ) {

                running = true;

                // tatsächlichen Beginn der Startphase als Startzeit verwenden
                washingStartTime = startCandidateSince;

                // Energiezähler beim Start merken
                const energyState = getState(ENERGY_ID);

                if (
                    energyState &&
                    energyState.val !== null &&
                    energyState.val !== undefined &&
                    Number.isFinite(Number(energyState.val))
                ) {
                    energyAtStart = Number(energyState.val);
                } else {
                    energyAtStart = null;
                }

                startCandidateSince = null;
                finishCandidateSince = null;

                log(
                    `Waschmaschine gestartet (${power.toFixed(0)} W)`,
                    'info'
                );

                Notify.once(
                    'waschmaschine_gestartet',
                    NOTIFY_COOLDOWN_MIN,
                    'warn',
                    'Waschmaschine',
                    'Die Waschmaschine wurde gestartet.'
                );
            }

        } else {
            // kurzzeitig wieder unter der Startschwelle
            startCandidateSince = null;
        }

        return;
    }


    // ==================================================
    // Maschine läuft -> auf Programmende warten
    // ==================================================

    if (power < FINISH_POWER_W) {

        // Beginn der möglichen Fertigphase merken
        if (finishCandidateSince === null) {
            finishCandidateSince = now;
        }

        // lange genug unter der Fertigschwelle?
        if (
            now - finishCandidateSince >=
            FINISH_TIME_SEC * 1000
        ) {

            // Tatsächliches Ende = Beginn der Ruhephase
            const washingEndTime = finishCandidateSince;


            // --------------------------------------------------
            // Laufzeit berechnen
            // --------------------------------------------------

            let durationText = 'unbekannt';

            if (washingStartTime !== null) {
                const durationMs =
                    washingEndTime - washingStartTime;

                durationText = formatDuration(durationMs);
            }


            // --------------------------------------------------
            // Energieverbrauch berechnen
            // --------------------------------------------------

            let energyText = 'unbekannt';

            const energyState = getState(ENERGY_ID);

            if (
                energyAtStart !== null &&
                energyState &&
                energyState.val !== null &&
                energyState.val !== undefined &&
                Number.isFinite(Number(energyState.val))
            ) {

                const energyAtEnd = Number(energyState.val);

                const energyUsedWh =
                    energyAtEnd - energyAtStart;

                if (energyUsedWh >= 0) {
                    energyText = formatEnergy(energyUsedWh);
                }
            }


            // --------------------------------------------------
            // Push-Nachricht
            // --------------------------------------------------

            const message =
                `Die Waschmaschine ist fertig.\n` +
                `Laufzeit: ${durationText}\n` +
                `Energieverbrauch: ${energyText}`;

            log(
                `Waschmaschine fertig | ` +
                `Laufzeit: ${durationText} | ` +
                `Energie: ${energyText}`,
                'info'
            );

            Notify.once(
                'waschmaschine_fertig',
                NOTIFY_COOLDOWN_MIN,
                'warn',
                'Waschmaschine',
                message
            );


            // --------------------------------------------------
            // Zustand für nächsten Waschgang zurücksetzen
            // --------------------------------------------------

            running = false;

            startCandidateSince = null;
            finishCandidateSince = null;

            washingStartTime = null;
            energyAtStart = null;
        }

    } else {

        // Maschine ist wieder über 40 W,
        // also war die niedrige Phase noch nicht das Ende
        finishCandidateSince = null;
    }

}, CHECK_INTERVAL_SEC * 1000);