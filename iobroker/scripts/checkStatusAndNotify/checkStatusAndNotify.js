/*
 * Generic ioBroker state-change notification monitor.
 *
 * Requirements:
 * - The global Notify script must be enabled.
 * - Run this script permanently in the ioBroker JavaScript adapter.
 *
 * Add more entries to MONITORS to watch additional states. The initial value
 * of every state is stored silently, so restarting this script does not create
 * notifications.
 */

function toBoolean(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;

    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (normalized === 'true' || normalized === 'on' || normalized === '1') {
            return true;
        }
        if (normalized === 'false' || normalized === 'off' || normalized === '0') {
            return false;
        }
    }

    return null;
}

function readValue(id, fallback = null) {
    if (!existsState(id)) return fallback;
    const state = getState(id);
    return state ? state.val : fallback;
}

// ==================================================
// MONITOR CONFIGURATION
// ==================================================

const MONITORS = [
    {
        id: 'mqtt.0.remko.ac.power',
        name: 'Remko AC power',

        // Ignore ioBroker commands (ack=false) and notify only after a confirmed
        // MQTT update from the ESP32.
        onlyAcknowledged: true,

        normalize: toBoolean,
        level: 'info',

        title: ({ value }) =>
            value ? 'Klimaanlage eingeschaltet' : 'Klimaanlage ausgeschaltet',

        message: ({ value }) => {
            if (!value) {
                return 'Die Remko-Klimaanlage wurde ausgeschaltet.';
            }

            const temperature = readValue('mqtt.0.remko.ac.temperature', '?');
            const swing = toBoolean(readValue('mqtt.0.remko.ac.swing', false));

            return `Die Remko-Klimaanlage wurde eingeschaltet. ` +
                `Solltemperatur: ${temperature} °C, Swing: ${swing ? 'an' : 'aus'}.`;
        },
    },

    /*
     * Example for another boolean state:
     *
     * {
     *   id: 'some.adapter.0.device.power',
     *   name: 'Garden pump',
     *   onlyAcknowledged: true,
     *   normalize: toBoolean,
     *   level: 'info',
     *   title: ({ value }) => value ? 'Pumpe eingeschaltet' : 'Pumpe ausgeschaltet',
     *   message: ({ value }) => `Die Gartenpumpe ist jetzt ${value ? 'an' : 'aus'}.`,
     * },
     */

    /*
     * Example for a number or string state:
     *
     * {
     *   id: 'some.adapter.0.device.status',
     *   name: 'Device status',
     *   onlyAcknowledged: false,
     *   normalize: value => value,
     *   level: 'warn',
     *   title: 'Gerätestatus geändert',
     *   message: ({ oldValue, value }) => `Status: ${oldValue} → ${value}`,
     * },
     */
];

// ==================================================
// GENERIC MONITOR ENGINE
// ==================================================

function resolveText(textOrFunction, context) {
    return typeof textOrFunction === 'function'
        ? textOrFunction(context)
        : textOrFunction;
}

function valuesEqual(first, second) {
    return Object.is(first, second);
}

if (typeof Notify === 'undefined') {
    log(
        '[State Monitor] Global Notify object is unavailable. ' +
        'Enable the global Notify script and restart this script.',
        'error'
    );
}

for (const monitor of MONITORS) {
    const normalize = monitor.normalize || (value => value);
    let lastValue;
    let initialized = false;

    if (existsState(monitor.id)) {
        const initialState = getState(monitor.id);
        const initialValue = initialState ? normalize(initialState.val) : null;

        if (initialValue !== null && initialValue !== undefined) {
            lastValue = initialValue;
            initialized = true;
        }
    } else {
        log(`[State Monitor] State does not exist yet: ${monitor.id}`, 'warn');
    }

    on(
        {
            id: monitor.id,
            change: 'any',
        },
        event => {
            if (monitor.onlyAcknowledged && !event.state.ack) return;

            const value = normalize(event.state.val);

            if (value === null || value === undefined) {
                log(
                    `[State Monitor] ${monitor.name || monitor.id}: ` +
                    `ignored invalid value ${event.state.val}`,
                    'warn'
                );
                return;
            }

            // The first usable value is initialization only.
            if (!initialized) {
                lastValue = value;
                initialized = true;
                return;
            }

            if (valuesEqual(value, lastValue)) return;

            const oldValue = lastValue;
            lastValue = value;

            const context = {
                id: monitor.id,
                name: monitor.name || monitor.id,
                value,
                oldValue,
                state: event.state,
                oldState: event.oldState,
            };

            if (monitor.condition && !monitor.condition(context)) return;
            if (typeof Notify === 'undefined') return;

            const title = resolveText(monitor.title, context);
            const message = resolveText(monitor.message, context);
            const level = monitor.level || 'info';
            const options = monitor.options || {};

            if (!title || !message) {
                log(
                    `[State Monitor] ${context.name}: empty notification ignored`,
                    'warn'
                );
                return;
            }

            Notify.send(level, title, message, options);
        }
    );

    log(
        `[State Monitor] Watching ${monitor.name || monitor.id}; ` +
        `initial value: ${initialized ? lastValue : 'unknown'}.`,
        'info'
    );
}
