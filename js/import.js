(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Import of Amber's usage export (CSV), so periods older than the API's ~3 months can be
     * compared. Columns (per Amber): Start Time and End Time are local time; NEM Time is the
     * interval end in NEM time (UTC+10, as the API's nemTime); NEM Day is the NEM date; Price is
     * c/kWh inc GST (feed-in multiplied by -1, the same sign as the API's perKwh); Usage is kWh;
     * Cost is ¢ inc GST.
     *
     * Rows become API-shaped usage items and are stored in the same per-day cache the API fills,
     * so every part of the app (Compare, Monthly, Bill Check, free-window plans) can use them.
     */

    const CHANNEL_TYPES = {
        general: 'general',
        controlled: 'controlledLoad',
        controlledload: 'controlledLoad',
        feedin: 'feedIn',
        'feed in': 'feedIn',
        export: 'feedIn'
    };

    /**
     * Network demand windows by tariff code (2026-27), for flagging imported intervals the way
     * the API's tariffInformation.demandWindow does. Local (wall clock) times; optional
     * weekdays (0 = Sunday) and months. Public holidays are not modelled.
     * A site on a tariff not listed here gets its window learned from days cached from the API.
     */
    const WEEKDAYS = [1, 2, 3, 4, 5];
    const AUSGRID_DEMAND = { start: '15:00', end: '21:00', months: [11, 12, 1, 2, 3, 6, 7, 8] };
    const ENDEAVOUR_DEMAND = { start: '16:00', end: '20:00', days: WEEKDAYS };
    Amber.DEMAND_WINDOWS = {
        // Ausgrid residential demand: 3pm–9pm every day, Nov–Mar and Jun–Aug.
        EA111: AUSGRID_DEMAND,
        EA116: AUSGRID_DEMAND,
        // Endeavour residential demand: 4pm–8pm working weekdays, all year.
        N72: ENDEAVOUR_DEMAND,
        N73: ENDEAVOUR_DEMAND,
        // Energex residential demand: 4pm–9pm every day.
        3900: { start: '16:00', end: '21:00' },
        // Essential Energy residential demand: 5pm–8pm working weekdays.
        BLND1AR: { start: '17:00', end: '20:00', days: WEEKDAYS },
        // Evoenergy residential demand (peak window).
        '023': { start: '17:00', end: '21:00' },
        '024': { start: '17:00', end: '21:00' },
        '025': { start: '17:00', end: '20:00' },
        '026': { start: '17:00', end: '20:00' },
        // TasNetworks residential demand (Tariff 87): 7am–10am and 4pm–9pm weekdays, AEST year-round.
        TAS87: {
            clock: 'nem',
            windows: [
                { start: '07:00', end: '10:00', days: WEEKDAYS },
                { start: '16:00', end: '21:00', days: WEEKDAYS }
            ]
        }
    };

    function demandWindowFor(tariff) {
        if (tariff == null) return null;
        const t = String(tariff).trim().toUpperCase();
        return Amber.DEMAND_WINDOWS[t] || Amber.DEMAND_WINDOWS[t.replace(/^T/, '')] || null;
    }

    function splitCsvLine(line) {
        if (line.indexOf('"') === -1) return line.split(',');
        const out = [];
        let cur = '';
        let quoted = false;
        for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (quoted) {
                if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c;
            } else if (c === '"') quoted = true;
            else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
        }
        out.push(cur);
        return out;
    }

    function wallMinutes(str) {
        // "YYYY-MM-DD HH:MM:SS" (or with T) -> minutes since epoch of that wall-clock time (as UTC).
        const t = Date.parse(String(str).replace(' ', 'T') + 'Z');
        return Number.isFinite(t) ? t / 60000 : NaN;
    }

    /**
     * Parse an Amber usage export. Returns { ok, error, rows, channels, byDate, days, firstDay,
     * lastDay, intervalMinutes }. byDate: NEM date -> rows [{ nemTime, date, duration, kwh,
     * perKwh, cost, channelIdentifier, channelType, localMonth, localTime }].
     */
    Amber.parseAmberUsageCsv = function (text) {
        const out = { ok: false, error: null, rows: 0, channels: {}, byDate: {}, days: [], firstDay: null, lastDay: null, intervalMinutes: null };
        const src = String(text || '').replace(/^\uFEFF/, '');
        const pos = src.indexOf('\n');
        const headerLine = (pos === -1 ? src : src.substring(0, pos)).replace(/\r$/, '');
        const header = splitCsvLine(headerLine).map((h) => h.trim().toLowerCase());
        const col = (name) => header.indexOf(name);
        const iNem = col('nem time');
        const iDay = col('nem day');
        const iType = col('channel type');
        const iId = col('channel identifier');
        const iPrice = col('price');
        const iUsage = col('usage');
        const iCost = col('cost');
        const iStart = col('start time');
        const iEnd = col('end time');
        const iVersion = col('amber compare csv version');
        out.backup = iVersion >= 0;
        const iDuration = col('duration');
        const iQuality = col('quality');
        const iRenewables = col('renewables');
        const iDemand = col('demand window');
        if ([iNem, iDay, iType, iId, iPrice, iUsage].some((i) => i < 0)) {
            out.error = 'This doesn\'t look like an Amber usage export. Expected columns: NEM Time, NEM Day, Channel Type, Channel Identifier, Price, Usage.';
            return out;
        }
        const durations = {};
        const seen = new Set();
        let skipped = 0;
        let duplicates = 0;
        let start = pos === -1 ? src.length : pos + 1;
        while (start < src.length) {
            let end = src.indexOf('\n', start);
            if (end === -1) end = src.length;
            let line = src.substring(start, end);
            start = end + 1;
            if (line.charCodeAt(line.length - 1) === 13) line = line.substring(0, line.length - 1);
            if (!line) continue;
            const f = splitCsvLine(line);
            const nemRaw = String(f[iNem] || '').trim();
            const nemMatch = nemRaw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
            const date = String(f[iDay] || '').trim();
            const id = String(f[iId] || '').trim();
            const type = CHANNEL_TYPES[String(f[iType] || '').trim().toLowerCase()];
            const rawKwh = parseFloat(f[iUsage]);
            const perKwh = parseFloat(f[iPrice]);
            if (!nemMatch || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !id || !type || !Number.isFinite(rawKwh) || !Number.isFinite(perKwh)) {
                skipped += 1;
                continue;
            }
            const kwh = Math.abs(rawKwh);
            const nemIso = `${nemMatch[1]}T${nemMatch[2]}:${nemMatch[3] || '00'}+10:00`;
            const key = id + '|' + nemIso;
            if (seen.has(key)) { duplicates += 1; continue; }
            seen.add(key);
            let duration = out.backup ? Number(f[iDuration]) : null;
            if (out.backup && (![5, 15, 30, 60].includes(duration) || String(f[iVersion] || '').trim() !== '1')) { skipped += 1; continue; }
            let localMonth = null;
            let localTime = null;
            let localDay = null;
            if (iStart >= 0 && f[iStart]) {
                const s = String(f[iStart]).trim();
                const sm = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
                if (sm) {
                    localMonth = parseInt(sm[2], 10);
                    localTime = parseInt(sm[4], 10) * 100 + parseInt(sm[5], 10);
                    localDay = new Date(Date.UTC(parseInt(sm[1], 10), localMonth - 1, parseInt(sm[3], 10))).getUTCDay();
                    if (iEnd >= 0 && f[iEnd]) {
                        // Start is 1 s after the previous end; DST changes make some local spans odd.
                        const d = Math.round(wallMinutes(String(f[iEnd]).trim()) - wallMinutes(s) + 1 / 60);
                        if ([5, 15, 30, 60].includes(d)) duration = d;
                    }
                }
            }
            if (duration) durations[duration] = (durations[duration] || 0) + 1;
            const channel = out.channels[id] || (out.channels[id] = { identifier: id, type, rows: 0, kwh: 0 });
            channel.rows += 1;
            channel.kwh += kwh;
            const parsedCost = iCost >= 0 ? parseFloat(f[iCost]) : NaN;
            const renewStr = iRenewables >= 0 ? String(f[iRenewables] || '').trim() : '';
            const row = {
                nemTime: nemIso,
                date,
                duration,
                kwh,
                perKwh,
                cost: Number.isFinite(parsedCost) ? parsedCost : kwh * perKwh,
                channelIdentifier: id,
                channelType: type,
                backup: out.backup,
                quality: out.backup ? (String(f[iQuality] || '').trim() || 'billable') : 'billable',
                renewables: out.backup && renewStr !== '' && Number.isFinite(Number(renewStr)) ? Number(renewStr) : null,
                demandWindow: out.backup ? String(f[iDemand] || '').trim().toLowerCase() === 'true' : null,
                localMonth,
                localTime,
                localDay
            };
            (out.byDate[date] || (out.byDate[date] = [])).push(row);
            out.rows += 1;
        }
        let mode = null;
        Object.keys(durations).forEach((d) => { if (mode == null || durations[d] > durations[mode]) mode = d; });
        out.intervalMinutes = mode != null ? parseInt(mode, 10) : 30;
        Object.keys(out.byDate).forEach((date) => {
            out.byDate[date].forEach((row) => { if (!row.duration) row.duration = out.intervalMinutes; });
        });
        out.days = Object.keys(out.byDate).sort();
        out.firstDay = out.days[0] || null;
        out.lastDay = out.days[out.days.length - 1] || null;
        out.skipped = skipped;
        out.duplicates = duplicates;
        if (!out.rows) {
            out.error = 'No usage rows were found in that file.';
            return out;
        }
        out.ok = true;
        return out;
    };

    /**
     * Map export channel identifiers onto the site's channels: same identifier and type first,
     * otherwise the site's only channel of that type. Returns { map: csvId -> siteId|null, notes }.
     */
    Amber.mapImportChannels = function (csvChannels, siteChannels) {
        const map = {};
        const notes = [];
        const site = siteChannels || [];
        const claimed = new Set();
        // Exact identifier + type matches first so fallback mapping can't collide onto an active channel.
        Object.keys(csvChannels).forEach((id) => {
            const c = csvChannels[id];
            const exact = site.find((s) => s.identifier === id && s.type === c.type);
            if (exact) {
                map[id] = exact.identifier;
                if (c.kwh > 0) claimed.add(exact.identifier);
            }
        });
        Object.keys(csvChannels).forEach((id) => {
            if (map[id] !== undefined) return;
            const c = csvChannels[id];
            const sameType = site.filter((s) => s.type === c.type && !claimed.has(s.identifier));
            if (sameType.length === 1) {
                map[id] = sameType[0].identifier;
                if (c.kwh > 0) claimed.add(sameType[0].identifier);
                notes.push(`${id} (${c.type}) imported as ${sameType[0].identifier}.`);
                return;
            }
            map[id] = null;
            if (c.kwh > 0) notes.push(`${id} (${c.type}) has no matching channel on this site, so it was left out.`);
        });
        return { map, notes };
    };

    /** Demand-window rule for the site's general channel tariff, or null. */
    Amber.demandWindowForSite = function (site) {
        const channels = (site && site.channels) || [];
        const general = channels.find((c) => c.type === 'general' && demandWindowFor(c.tariff));
        return general ? Object.assign({ tariff: general.tariff }, demandWindowFor(general.tariff)) : null;
    };

    const hhmm = (n) => `${String(Math.floor(n / 100)).padStart(2, '0')}:${String(n % 100).padStart(2, '0')}`;

    /**
     * Learn the demand window from days cached from the API (which flags it): local start/end
     * (to the half hour), weekdays and months seen. Months with general data but no flagged
     * interval are left out; months not cached are assumed in. Returns a rule or null.
     */
    Amber.learnDemandWindow = function (cachedByDate, timeZone) {
        let first = Infinity;
        let last = -Infinity;
        const days = new Set();
        const flaggedMonths = new Set();
        const seenMonths = new Set();
        Object.keys(cachedByDate || {}).forEach((date) => {
            (cachedByDate[date] || []).forEach((item) => {
                if (item.source === 'csv' || item.channelType !== 'general') return;
                const parts = Amber.clockPartsForItem(item, { timeZone: timeZone || 'Australia/Sydney' }, null);
                seenMonths.add(parts.month);
                if (!(item.tariffInformation && item.tariffInformation.demandWindow === true)) return;
                const mins = parts.hours * 60 + parts.minutes;
                first = Math.min(first, mins);
                last = Math.max(last, mins);
                days.add(parts.weekday);
                flaggedMonths.add(parts.month);
            });
        });
        if (!flaggedMonths.size) return null;
        const start = Math.floor(first / 30) * 30;
        const end = Math.min(1440, Math.ceil((last + 1) / 30) * 30);
        const rule = { start: hhmm(Math.floor(start / 60) * 100 + start % 60), end: hhmm(Math.floor(end / 60) * 100 + end % 60), learned: true };
        if (days.size < 7) rule.days = Array.from(days).sort();
        const excluded = Array.from(seenMonths).filter((m) => !flaggedMonths.has(m));
        if (excluded.length) rule.months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((m) => excluded.indexOf(m) === -1);
        return rule;
    };

    /** "3pm–9pm every day in Nov–Mar, Jun–Aug" style description of a rule. */
    Amber.describeDemandWindow = function (rule) {
        if (!rule) return '';
        const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const wins = rule.windows && rule.windows.length ? rule.windows : [rule];
        const first = wins[0];
        const rangeText = wins.map((w) => `${w.start}–${w.end}`).join(' & ');
        const clockText = rule.clock === 'nem' ? 'AEST' : 'local time';
        const dList = first.days || rule.days;
        const mList = first.months || rule.months;
        const days = !dList || dList.length === 7 ? 'every day'
            : (dList.join() === '1,2,3,4,5' ? 'weekdays' : dList.map((d) => DAY[d]).join(', '));
        const months = mList && mList.length < 12
            ? ` in ${mList.slice().sort((a, b) => a - b).map((m) => MON[m - 1]).join(', ')}` : ', all year';
        return `${rangeText} ${clockText}, ${days}${months}`;
    };

    const DEMAND_FLAG = Object.freeze({ demandWindow: true });

    /** Local (or NEM) month, HHMM and weekday of a row's interval (from Start Time, else from NEM time). */
    function rowLocal(row, timeZone, clock) {
        if (clock === 'nem') {
            if (!row._nemLocal) {
                const parts = Amber.clockPartsForItem({ nemTime: row.nemTime, duration: row.duration }, { clock: 'nem' }, null);
                const mins = parts.hours * 60 + parts.minutes;
                const start = Math.floor(mins / (row.duration || 30)) * (row.duration || 30);
                row._nemLocal = { localMonth: parts.month, localTime: Math.floor(start / 60) * 100 + start % 60, localDay: parts.weekday };
            }
            return row._nemLocal;
        }
        if (Number.isFinite(row.localTime) && Number.isFinite(row.localDay) && Number.isFinite(row.localMonth)) return row;
        if (!row._local) {
            const parts = Amber.clockPartsForItem({ nemTime: row.nemTime, duration: row.duration }, { timeZone: timeZone || 'Australia/Sydney' }, null);
            // NEM time is the interval end; parts are 1 s before it, so round down to the interval start.
            const mins = parts.hours * 60 + parts.minutes;
            const start = Math.floor(mins / (row.duration || 30)) * (row.duration || 30);
            row._local = { localMonth: parts.month, localTime: Math.floor(start / 60) * 100 + start % 60, localDay: parts.weekday };
        }
        return Number.isFinite(row.localTime) && Number.isFinite(row.localMonth)
            ? Object.assign({}, row._local, { localTime: row.localTime, localMonth: row.localMonth })
            : row._local;
    }

    function inDemandWindow(rule, row) {
        if (!rule || row.channelType !== 'general') return false;
        const local = rowLocal(row, rule.timeZone, rule.clock);
        const wins = rule.windows && rule.windows.length ? rule.windows : [rule];
        return wins.some((w) => {
            const months = w.months || rule.months;
            const days = w.days || rule.days;
            if (months && months.indexOf(local.localMonth) === -1) return false;
            if (days && days.indexOf(local.localDay) === -1) return false;
            const s = parseInt(w.start.replace(':', ''), 10);
            const rawE = parseInt(w.end.replace(':', ''), 10);
            const e = rawE === 2359 ? 2400 : rawE;
            return s > e ? (local.localTime >= s || local.localTime < e) : (local.localTime >= s && local.localTime < e);
        });
    }

    /**
     * API-shaped items for one imported day, or null when the day isn't a whole day of data.
     * opts: { channelMap, demandRule }.
     */
    Amber.importDayItems = function (rows, opts) {
        const o = opts || {};
        const items = [];
        rows.forEach((row) => {
            const id = o.channelMap ? o.channelMap[row.channelIdentifier] : row.channelIdentifier;
            if (!id) return;
            const item = {
                type: 'Usage',
                source: 'csv',
                date: row.date,
                nemTime: row.nemTime,
                duration: row.duration,
                kwh: row.kwh,
                perKwh: row.perKwh,
                cost: row.cost,
                channelIdentifier: id,
                channelType: row.channelType,
                quality: row.quality || 'billable'
            };
            if (row.renewables != null) item.renewables = row.renewables;
            if (row.backup ? row.demandWindow : inDemandWindow(o.demandRule, row)) item.tariffInformation = DEMAND_FLAG;
            items.push(item);
        });
        return (rows.every((r) => r.backup) ? Amber.coversWholeDay(items) : Amber.isCompleteDay(items)) ? items : null;
    };

    /**
     * Plan which days to write: whole days, older than recentDays (left for the API, which may
     * still revise them), and not already cached from the API unless replace is set.
     * cachedByDate: date -> cached items. Returns { write: [{ id, data }], kept, recent, partial, mapped }.
     */
    Amber.planUsageImport = function (parsed, site, cachedByDate, opts) {
        const o = opts || {};
        const recentCutoff = o.recentCutoff || null;
        const { map, notes } = Amber.mapImportChannels(parsed.channels, site.channels);
        // Leave out channels with no usage at all (e.g. an unused controlled load).
        Object.keys(parsed.channels).forEach((id) => { if (!parsed.backup && !(parsed.channels[id].kwh > 0)) map[id] = null; });
        let demandRule = Amber.demandWindowForSite(site);
        if (!demandRule && o.learnFrom) {
            const learned = Amber.learnDemandWindow(o.learnFrom, o.timeZone);
            const general = (site.channels || []).find((c) => c.type === 'general');
            if (learned) demandRule = Object.assign({ tariff: (general && general.tariff) || 'this tariff' }, learned);
        }
        if (demandRule) demandRule = Object.assign({ timeZone: o.timeZone }, demandRule);
        const result = { write: [], kept: 0, recent: 0, partial: 0, notes, demandRule, channelMap: map };
        parsed.days.forEach((date) => {
            if (!parsed.backup && recentCutoff && date >= recentCutoff) { result.recent += 1; return; }
            const cached = cachedByDate && cachedByDate[date];
            if (!o.replace && cached && cached.length && Amber.isCompleteDay(cached) && !cached.some((i) => i.source === 'csv')) {
                result.kept += 1;
                return;
            }
            const items = Amber.importDayItems(parsed.byDate[date], { channelMap: map, demandRule });
            if (!items) { result.partial += 1; return; }
            result.write.push({ id: `${site.id}_${date}`, data: items, date });
        });
        return result;
    };

    /** Write planned days in batches, reporting progress (0..1). */
    Amber.writeUsageImport = async function (db, entries, onProgress) {
        const BATCH = 31;
        for (let i = 0; i < entries.length; i += BATCH) {
            await Amber.setUsageDataMany(db, entries.slice(i, i + BATCH));
            if (onProgress) onProgress(Math.min(1, (i + BATCH) / entries.length));
        }
    };

    /** First and last day of the whole calendar months in a sorted list of dates. */
    Amber.wholeMonthSpan = function (dates) {
        const months = Amber.fullMonths(dates);
        if (!months.length) return null;
        const last = months[months.length - 1];
        const y = parseInt(last.substring(0, 4), 10);
        const m = parseInt(last.substring(5, 7), 10);
        return { start: `${months[0]}-01`, end: `${last}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`, months };
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
