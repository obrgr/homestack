const weihnachtsbeleuchtungSwitch = 'shelly.0.shellyplugsg3#8cbfeaa12270#1.Relay0.Switch';
const restartIntervalMs = 4 * 60 * 60 * 1000;
const powerOffDurationMs = 15 * 1000;

let restartInterval;
let powerOnTimeout;

function stopRestartCycle() {
    if (restartInterval !== undefined) {
        clearInterval(restartInterval);
        restartInterval = undefined;
    }
    if (powerOnTimeout !== undefined) {
        clearTimeout(powerOnTimeout);
        powerOnTimeout = undefined;
    }
}

schedule({ astro: 'sunset' }, () => {
    stopRestartCycle();
    setState(weihnachtsbeleuchtungSwitch, true, false);

    restartInterval = setInterval(() => {
        setState(weihnachtsbeleuchtungSwitch, false, false);
        powerOnTimeout = setTimeout(() => {
            powerOnTimeout = undefined;
            setState(weihnachtsbeleuchtungSwitch, true, false);
        }, powerOffDurationMs);
    }, restartIntervalMs);
});

schedule('0 1 * * *', () => {
    stopRestartCycle();
    setState(weihnachtsbeleuchtungSwitch, false, false);
});
