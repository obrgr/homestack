/*
 * Fenster-Empfehlung nach Innen-/Außentemperatur
 * Voraussetzung: globaler Notify-Service ist vorhanden
 */

const OUTSIDE_TEMP = 'hm-rpc.0.MEQ0832943.1.TEMPERATURE';

const CHECK_AFTER_MINUTES = 20;
const MIN_DELTA = 0.3;          // Hysterese gegen Flattern
const NOTIFY_COOLDOWN_MIN = 60;

const MIN_OUTSIDE_TEMP_FOR_NOTIFY = 25;

const rooms = [
    {
        name: 'Wohnzimmer',
        temp: 'hm-rpc.0.LEQ0596155.1.TEMPERATURE',
        window: 'hm-rpc.0.OEQ0440222.1.STATE'
    },
    {
        name: 'Arbeitszimmer',
        temp: 'hm-rpc.0.LEQ0779337.4.ACTUAL_TEMPERATURE',
        window: 'hm-rpc.0.MEQ0616042.1.STATE'
    },
    {
        name: 'Schlafzimmer',
        temp: 'hm-rpc.0.LEQ0783128.4.ACTUAL_TEMPERATURE',
        window: 'hm-rpc.0.MEQ0811888.1.STATE'
    },
    {
        name: 'Kinderzimmer',
        temp: 'hm-rpc.0.OEQ1883181.4.ACTUAL_TEMPERATURE',
        window: 'hm-rpc.0.OEQ0924328.1.STATE'
    },
    {
        name: 'Badezimmer',
        temp: 'hm-rpc.0.LEQ0782273.4.ACTUAL_TEMPERATURE',
        window: 'hm-rpc.0.PEQ0567748.1.STATE'
    }
];

const timers = {};

function getVal(id) {
    const state = getState(id);
    return state ? state.val : null;
}

function roundTemp(value) {
    return Number(value).toFixed(1);
}

function getRecommendation(room) {
    const outside = Number(getVal(OUTSIDE_TEMP));
    const inside = Number(getVal(room.temp));
    const windowOpen = !!getVal(room.window);

    if (isNaN(outside) || isNaN(inside)) {
        return null;
    }

    if (outside < MIN_OUTSIDE_TEMP_FOR_NOTIFY) {
        return null;
    }

    const diff = outside - inside;

    if (diff >= MIN_DELTA && windowOpen) {
        return {
            action: 'close',
            title: `Fenster schließen: ${room.name}`,
            message:
                `Draußen ist es wärmer als drinnen.\n\n` +
                `Außen: ${roundTemp(outside)} °C\n` +
                `${room.name}: ${roundTemp(inside)} °C\n\n` +
                `Fenster schließen.`,
            logText:
                `${room.name}: Fenster schließen empfohlen. Außen ${roundTemp(outside)} °C, innen ${roundTemp(inside)} °C.`
        };
    }

    if (diff <= -MIN_DELTA && !windowOpen) {
        return {
            action: 'open',
            title: `Fenster öffnen: ${room.name}`,
            message:
                `Draußen ist es kühler als drinnen.\n\n` +
                `Außen: ${roundTemp(outside)} °C\n` +
                `${room.name}: ${roundTemp(inside)} °C\n\n` +
                `Fenster öffnen.`,
            logText:
                `${room.name}: Fenster öffnen empfohlen. Außen ${roundTemp(outside)} °C, innen ${roundTemp(inside)} °C.`
        };
    }

    return null;
}

function clearRoomTimer(roomName) {
    if (timers[roomName]) {
        clearTimeout(timers[roomName].timer);
        delete timers[roomName];
    }
}

function evaluateRoom(room) {
    const recommendation = getRecommendation(room);

    if (!recommendation) {
        clearRoomTimer(room.name);
        return;
    }

    const existing = timers[room.name];

    if (existing && existing.action === recommendation.action) {
        return;
    }

    clearRoomTimer(room.name);

    log(
        `[Fenster] ${room.name}: Bedingung für "${recommendation.action}" erkannt. Prüfung in ${CHECK_AFTER_MINUTES} Minuten.`,
        'info'
    );

    timers[room.name] = {
        action: recommendation.action,
        timer: setTimeout(() => {
            const stillValid = getRecommendation(room);

            if (!stillValid || stillValid.action !== recommendation.action) {
                log(`[Fenster] ${room.name}: Bedingung nicht mehr erfüllt, keine Notification.`, 'info');
                clearRoomTimer(room.name);
                return;
            }

            log(`[Fenster] ${stillValid.logText}`, 'info');

            Notify.once(
                `fenster_${room.name}_${stillValid.action}`,
                NOTIFY_COOLDOWN_MIN,
                'warn',
                stillValid.title,
                stillValid.message
            );

            clearRoomTimer(room.name);
        }, CHECK_AFTER_MINUTES * 60 * 1000)
    };
}

function evaluateAllRooms() {
    rooms.forEach(evaluateRoom);
}

const watchedIds = [OUTSIDE_TEMP];

rooms.forEach(room => {
    watchedIds.push(room.temp);
    watchedIds.push(room.window);
});

on({ id: watchedIds, change: 'ne' }, evaluateAllRooms);

// Initialprüfung beim Scriptstart
evaluateAllRooms();