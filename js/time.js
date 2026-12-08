(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Dates and times. Amber's nemTime is an interval's end in NEM time (UTC+10, no daylight
     * saving); plans' windows are local wall-clock time (or NEM time with clock: 'nem'). Helpers
     * here convert between them (getClockParts, localWallToNemIso), match intervals to time-of-use
     * windows (timeInWindow, windowMatches), and do day arithmetic on YYYY-MM-DD strings.
     */

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    Amber.pad = pad;

    Amber.formatForInput = function (date) {
        const year = date.getFullYear();
        const month = pad(date.getMonth() + 1);
        const day = pad(date.getDate());
        return `${year}-${month}-${day}`;
    };

    /** A YYYY-MM-DD date as people read it: "31 Oct 2026", or "Sat 31 Oct 2026" with weekday. */
    Amber.formatDate = function (iso, weekday) {
        const d = new Date(String(iso).substring(0, 10) + 'T00:00:00');
        if (Number.isNaN(d.getTime())) return String(iso || '');
        const options = { day: 'numeric', month: 'short', year: 'numeric' };
        if (weekday) options.weekday = 'short';
        // en-AU puts a comma after the weekday ("Sat, 31 Oct 2026"); it reads better without.
        return d.toLocaleDateString('en-AU', options).replace(',', '');
    };

    Amber.localYesterday = function () {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - 1);
        return d;
    };

    Amber.inclusiveDayCount = function (startStr, endStr) {
        const start = Date.parse(`${startStr}T00:00:00Z`);
        const end = Date.parse(`${endStr}T00:00:00Z`);
        return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
    };

    Amber.addDays = function (dateStr, days) {
        const d = new Date(Date.parse(`${dateStr}T00:00:00Z`));
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().substring(0, 10);
    };

    /**
     * The calendar months that [from, to] (inclusive YYYY-MM-DD dates) touches, oldest first, each
     * clipped to the range: [{ key: 'YYYY-MM', from, to, days }].
     */
    Amber.monthsInRange = function (from, to) {
        const out = [];
        if (!from || !to || to < from) return out;
        let y = parseInt(from.substring(0, 4), 10);
        let m = parseInt(from.substring(5, 7), 10);
        const endKey = to.substring(0, 7);
        for (;;) {
            const key = `${y}-${pad(m)}`;
            const first = `${key}-01`;
            const last = `${key}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
            const start = from > first ? from : first;
            const end = to < last ? to : last;
            out.push({ key, from: start, to: end, days: Amber.inclusiveDayCount(start, end) });
            if (key >= endKey) break;
            m += 1;
            if (m > 12) { m = 1; y += 1; }
        }
        return out;
    };

    /**
     * NEM timestamps are the END of the interval in UTC+10.
     * Shift back one second so midnight-ending intervals bucket on the usage day.
     */
    Amber.adjustNemTime = function (nemTimeStr) {
        if (!nemTimeStr || nemTimeStr.length < 19) return nemTimeStr;
        const localStr = nemTimeStr.substring(0, 19);
        const d = new Date(localStr + 'Z');
        d.setUTCSeconds(d.getUTCSeconds() - 1);

        const year = d.getUTCFullYear();
        const month = pad(d.getUTCMonth() + 1);
        const day = pad(d.getUTCDate());
        const hours = pad(d.getUTCHours());
        const minutes = pad(d.getUTCMinutes());
        const seconds = pad(d.getUTCSeconds());
        const offset = nemTimeStr.substring(19) || '+10:00';
        return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${offset}`;
    };

    Amber.usageDateStr = function (item) {
        if (item && item.date) return item.date;
        const adjusted = Amber.adjustNemTime(item && item.nemTime);
        return adjusted ? adjusted.substring(0, 10) : '';
    };

    Amber.parseNemParts = function (nemTimeStr) {
        if (!nemTimeStr || nemTimeStr.length < 16) {
            return { year: 0, month: 0, day: 0, hours: 0, minutes: 0, seconds: 0, weekday: 0, dateStr: '', timeValue: 0 };
        }
        const year = parseInt(nemTimeStr.substring(0, 4), 10);
        const month = parseInt(nemTimeStr.substring(5, 7), 10);
        const day = parseInt(nemTimeStr.substring(8, 10), 10);
        const hours = parseInt(nemTimeStr.substring(11, 13), 10);
        const minutes = parseInt(nemTimeStr.substring(14, 16), 10);
        const seconds = parseInt(nemTimeStr.substring(17, 19), 10) || 0;
        const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
        return {
            year, month, day, hours, minutes, seconds, weekday,
            dateStr: nemTimeStr.substring(0, 10),
            timeValue: hours * 100 + minutes
        };
    };

    function weekdayFromName(name) {
        if (!name) return 0;
        const key = name.slice(0, 3);
        return Amber.WEEKDAY_INDEX[key] != null ? Amber.WEEKDAY_INDEX[key] : 0;
    }

    const tzFormatters = Object.create(null);

    function formatterForZone(timeZone) {
        let fmt = tzFormatters[timeZone];
        if (!fmt) {
            fmt = tzFormatters[timeZone] = new Intl.DateTimeFormat('en-AU', {
                timeZone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                weekday: 'short',
                hourCycle: 'h23'
            });
        }
        return fmt;
    }

    function zoneBag(timeZone, instant) {
        const bag = {};
        for (const part of formatterForZone(timeZone).formatToParts(instant)) {
            if (part.type !== 'literal') bag[part.type] = part.value;
        }
        return bag;
    }

    function clockParts(year, month, day, hours, minutes, seconds, weekday) {
        return {
            year, month, day, hours, minutes, seconds, weekday,
            dateStr: `${year}-${pad(month)}-${pad(day)}`,
            timeValue: hours * 100 + minutes
        };
    }

    // Zone UTC offset (ms) at the start of each UTC hour. Intl is slow, and a year of
    // 5-minute data asks for the same hour twelve times per channel.
    const zoneOffsets = Object.create(null);

    function zoneOffsetAtHour(timeZone, hour) {
        const cache = zoneOffsets[timeZone] || (zoneOffsets[timeZone] = Object.create(null));
        let offset = cache[hour];
        if (offset === undefined) {
            const ms = hour * 3600000;
            const b = zoneBag(timeZone, new Date(ms));
            offset = cache[hour] = Date.UTC(+b.year, +b.month - 1, +b.day, +b.hour, +b.minute, +b.second) - ms;
        }
        return offset;
    }

    /**
     * Clock used for TOU / demand windows.
     * - clock 'nem' or 'aest': hours from the NEM string (always UTC+10)
     * - clock 'local' (default for retail plans): convert the instant into the state's timezone (handles DST)
     */
    Amber.getClockParts = function (nemTimeStr, options) {
        const opts = options || {};
        const clock = opts.clock || 'local';
        if (clock === 'nem' || clock === 'aest' || !opts.timeZone) {
            return Amber.parseNemParts(nemTimeStr);
        }

        const instant = new Date(nemTimeStr);
        const ms = instant.getTime();
        if (Number.isNaN(ms)) return Amber.parseNemParts(nemTimeStr);

        // Same offset at both ends of the hour: no DST change inside it, so shift and read UTC.
        const hour = Math.floor(ms / 3600000);
        const offset = zoneOffsetAtHour(opts.timeZone, hour);
        if (offset === zoneOffsetAtHour(opts.timeZone, hour + 1)) {
            const local = new Date(ms + offset);
            return clockParts(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(),
                local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCDay());
        }

        const bag = zoneBag(opts.timeZone, instant);
        return clockParts(parseInt(bag.year, 10), parseInt(bag.month, 10), parseInt(bag.day, 10),
            parseInt(bag.hour, 10), parseInt(bag.minute, 10), parseInt(bag.second, 10) || 0, weekdayFromName(bag.weekday));
    };

    /** NEM (+10:00) ISO string for an instant in ms. */
    Amber.msToNemIso = function (ms) {
        return new Date(ms + 10 * 3600000).toISOString().substring(0, 19) + '+10:00';
    };

    /** Wall-clock time in a timezone (DST aware) -> NEM ISO string. */
    Amber.localWallToNemIso = function (dateStr, hours, minutes, timeZone) {
        const target = Date.UTC(+dateStr.substring(0, 4), +dateStr.substring(5, 7) - 1, +dateStr.substring(8, 10), hours, minutes);
        let ms = target - 10 * 3600000;
        for (let i = 0; i < 2; i++) {
            const p = Amber.getClockParts(Amber.msToNemIso(ms), { clock: 'local', timeZone });
            const offset = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes) - ms;
            ms = target - offset;
        }
        return Amber.msToNemIso(ms);
    };

    /**
     * Local-time slots covered by one usage interval: [{ parts, fraction }] at slotMinutes
     * resolution. A 30-minute reading shown on a 5-minute axis is spread over 6 slots.
     */
    Amber.intervalLocalSlots = function (item, slotMinutes, timeZone) {
        const nem = item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime);
        const endMs = Date.parse(nem) + 1000;
        const duration = parseFloat(item.duration) || 30;
        if (!Number.isFinite(endMs)) return [];
        const pieces = Math.max(1, Math.round(duration / slotMinutes));
        const out = [];
        for (let k = 0; k < pieces; k++) {
            const startMs = endMs - duration * 60000 + k * (duration / pieces) * 60000;
            out.push({ parts: Amber.getClockParts(Amber.msToNemIso(startMs), { clock: 'local', timeZone }), fraction: 1 / pieces });
        }
        return out;
    };

    Amber.clockOptionsForState = function (state, planConfig) {
        const clock = (planConfig && planConfig.clock) || 'local';
        const timeZone = (planConfig && planConfig.timeZone) || Amber.STATE_TIMEZONES[state] || 'Australia/Sydney';
        return { clock, timeZone };
    };

    // "HH:MM" -> HHMM number, cached: window checks run for every interval of every plan.
    const hhmmCache = Object.create(null);
    function hhmmValue(value) {
        const key = String(value);
        let n = hhmmCache[key];
        if (n === undefined) n = hhmmCache[key] = parseInt(key.replace(':', ''), 10);
        return n;
    }

    Amber.timeInWindow = function (parts, startHHMM, endHHMM) {
        if (!startHHMM || !endHHMM) return false;
        const startTime = hhmmValue(startHHMM);
        const rawEnd = hhmmValue(endHHMM);
        const endTime = rawEnd === 2359 ? 2400 : rawEnd;
        const time = parts.timeValue;
        if (startTime > endTime) return time >= startTime || time < endTime;
        return time >= startTime && time < endTime;
    };

    Amber.windowMatches = function (window, parts) {
        if (!window || !window.start || !window.end) return false;
        const days = window.days || [];
        if (days.length && !days.includes(parts.weekday)) return false;
        // Optional seasonal windows, e.g. Ausgrid peak Nov–Mar and Jun–Aug only.
        const months = window.months || [];
        if (months.length && !months.includes(parts.month)) return false;
        return Amber.timeInWindow(parts, window.start, window.end);
    };

    Amber.formatNemForCsv = function (nemTimeStr) {
        if (!nemTimeStr) return '';
        const parts = Amber.parseNemParts(nemTimeStr);
        return `${parts.dateStr} ${pad(parts.hours)}:${pad(parts.minutes)}:${pad(parts.seconds)}`;
    };

    Amber.toNemIso = function (dateStr, hours, minutes, seconds) {
        return `${dateStr}T${pad(hours)}:${pad(minutes)}:${pad(seconds || 0)}+10:00`;
    };

    Amber.thirtyMinBlockKey = function (parts) {
        const blockMin = parts.minutes < 30 ? 0 : 30;
        return `${parts.dateStr}T${pad(parts.hours)}:${pad(blockMin)}`;
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
