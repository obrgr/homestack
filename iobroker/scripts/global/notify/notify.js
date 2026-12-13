/*
 * common.notify
 */

const Notify = {

    config: {
        adapter: 'pushover.0',
        quietHours: {
            enabled: true,
            from: '00:00',
            to: '07:00'
        },
        defaultDevice: '', // optional: z.B. 'iPhone'
        log: true
    },

    send(level, title, message, options = {}) {
        const cfg = this.levels[level] || this.levels.info;

        if (this.isQuietTime() && !options.ignoreQuietHours && level !== 'alarm') {
            log(`[Notify] Ruhezeit, nicht gesendet: ${title}`, 'info');
            return;
        }

        const data = Object.assign({
            title,
            message,
            priority: cfg.priority,
            sound: cfg.sound,
            device: this.config.defaultDevice
        }, options);

        if (this.config.log) {
            log(`[Notify/${level}] ${title}: ${message}`, 'info');
        }

        sendTo(this.config.adapter, data);
    },

    info(title, message, options = {}) {
        this.send('info', title, message, options);
    },

    warn(title, message, options = {}) {
        this.send('warn', title, message, options);
    },

    error(title, message, options = {}) {
        this.send('error', title, message, options);
    },

    alarm(title, message, options = {}) {
        this.send('alarm', title, message, Object.assign({
            priority: 2,
            retry: 60,
            expire: 3600,
            sound: 'siren',
            ignoreQuietHours: true
        }, options));
    },

    once(key, minutes, level, title, message, options = {}) {
        const stateId = `0_userdata.0.notifications.once.${key}`;
        const now = Date.now();

        if (!existsState(stateId)) {
            createState(stateId, 0, { type: 'number', read: true, write: true });
        }

        const last = Number(getState(stateId).val || 0);
        if (now - last < minutes * 60 * 1000) return;

        setState(stateId, now, true);
        this.send(level, title, message, options);
    },

    isQuietTime() {
        if (!this.config.quietHours.enabled) return false;

        const now = new Date();
        const current = now.getHours() * 60 + now.getMinutes();

        const [fh, fm] = this.config.quietHours.from.split(':').map(Number);
        const [th, tm] = this.config.quietHours.to.split(':').map(Number);

        const from = fh * 60 + fm;
        const to = th * 60 + tm;

        if (from < to) {
            return current >= from && current < to;
        }

        return current >= from || current < to;
    },

    levels: {
        info: {
            priority: 0,
            sound: 'pushover'
        },
        warn: {
            priority: 0,
            sound: 'bike'
        },
        error: {
            priority: 1,
            sound: 'persistent'
        },
        alarm: {
            priority: 2,
            sound: 'siren'
        }
    }
};