const deviceState = 'tradfri.0.P-65574.plug.state'; // Dein Geräte-State Kaffeemaschine
//const deviceState = 'tradfri.0.L-65577.lightbulb.state'; //schreibtischlampe
const delayInMinutes = 60;
let timer = null;

on({ id: deviceState, change: "ne" }, function (obj) {
    if (obj.state.val === true) {
        // Steckdose wurde eingeschaltet
        log(`TRÅDFRI-Steckdose eingeschaltet – schalte in ${delayInMinutes} Minuten aus.`);
        if (timer) clearTimeout(timer); // alten Timer löschen
        timer = setTimeout(() => {
            setState(deviceState, false);
            log("TRÅDFRI-Steckdose automatisch ausgeschaltet.");
        }, delayInMinutes * 60 * 1000);
    } else {
        // Steckdose wurde ausgeschaltet → Timer abbrechen
        if (timer) {
            clearTimeout(timer);
            timer = null;
            log("Timer abgebrochen – Steckdose manuell ausgeschaltet.");
        }
    }
});