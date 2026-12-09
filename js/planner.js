(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Solar & battery planner.
     *
     * "Next year" is the household's last 12 months of meter data (Amber's API or an imported
     * NEM12 file), with any new solar, battery and future loads (EV, heat pump...) layered on,
     * priced at today's plan rates (Amber: the last 12 months of its own prices).
     *
     * Everything runs on half-hour slots: 365 days × 48. Every plan's rate windows start and end
     * on the hour or half hour, so half-hourly pricing equals pricing the 5-minute readings; the
     * planner's cost of the unchanged year matches the Compare tab exactly (see unit-planner.js).
     */

    const SLOTS = 48;
    const DAYS = 365;
    // Middle of the day for the feed-in check: 10am to 3pm NEM time (slots 20 to 29).
    const DAY_FROM = 20;
    const DAY_TO = 30;
    Amber.PLANNER_DAYS = DAYS;

    // ---------- The year of meter data ----------

    function slotOf(item) {
        const nem = item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime);
        if (!nem || nem.length < 16) return -1;
        const h = parseInt(nem.substring(11, 13), 10);
        const m = parseInt(nem.substring(14, 16), 10);
        return h * 2 + (m >= 30 ? 1 : 0);
    }

    /** NEM time (+10:00) string of a slot's last second, the same instant an interval ending then is priced at. */
    function slotNemString(dateStr, slot) {
        const minute = slot * 30 + 29;
        return `${dateStr}T${Amber.pad(Math.floor(minute / 60))}:${Amber.pad(minute % 60)}:59+10:00`;
    }
    Amber.plannerSlotNem = slotNemString;

    function weekdayOf(dateStr) {
        return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    }

    /**
     * Half-hourly arrays for the 365 days ending opts.lastDay (default: the latest whole day),
     * from cached usage items by NEM date. Days missing in that window (at most opts.maxFill,
     * default 31) are filled from the nearest whole day on the same weekday.
     * Returns { ok, reason, ... } with:
     *   dates[365], imp/exp/cl (kWh per slot), amberImp/amberCl/amberExp (c/kWh; amberExp is
     *   NaN where the data has no feed-in reading, negative = credit), demandFlag (Amber network
     *   demand window), filled (dates that were filled), first, last.
     */
    Amber.planYear = function (byDate, opts) {
        const o = opts || {};
        const types = o.channelTypes || {};
        const whole = (d) => byDate[d] && byDate[d].length && Amber.coversWholeDay(byDate[d]);
        const days = Object.keys(byDate || {}).filter(whole).sort();
        if (!days.length) return { ok: false, reason: 'none', have: 0, need: DAYS };
        const last = o.lastDay || days[days.length - 1];
        const first = Amber.addDays(last, -(DAYS - 1));
        const have = new Set(days);
        const dates = [];
        for (let d = first; dates.length < DAYS; d = Amber.addDays(d, 1)) dates.push(d);
        const inWindow = dates.filter((d) => have.has(d)).length;
        const maxFill = o.maxFill != null ? o.maxFill : 31;
        if (DAYS - inWindow > maxFill) return { ok: false, reason: 'short', have: inWindow, need: DAYS, first, last };

        const n = DAYS * SLOTS;
        const y = {
            ok: true, first, last, dates, days: DAYS, n, filled: [],
            imp: new Float64Array(n), exp: new Float64Array(n), cl: new Float64Array(n),
            amberImp: new Float64Array(n), amberCl: new Float64Array(n), amberExp: new Float64Array(n).fill(NaN),
            demandFlag: new Uint8Array(n), hasFeedIn: false, hasCl: false, parts: Object.create(null)
        };
        const weighted = { imp: new Float64Array(n), cl: new Float64Array(n), exp: new Float64Array(n) };
        const plain = { imp: new Float64Array(n), cl: new Float64Array(n), exp: new Float64Array(n) };
        const count = { imp: new Uint16Array(n), cl: new Uint16Array(n), exp: new Uint16Array(n) };
        const key = { general: 'imp', controlledLoad: 'cl', feedIn: 'exp' };

        dates.forEach((date, d) => {
            let src = date;
            if (!have.has(date)) {
                src = null;
                for (let k = 1; k <= 8 && !src; k++) {
                    if (have.has(Amber.addDays(date, -7 * k))) src = Amber.addDays(date, -7 * k);
                    else if (have.has(Amber.addDays(date, 7 * k))) src = Amber.addDays(date, 7 * k);
                }
                if (!src) return;
                y.filled.push(date);
            }
            byDate[src].forEach((item) => {
                const type = types[item.channelIdentifier] || item.channelType;
                const k = key[type];
                const s = slotOf(item);
                if (!k || s < 0) return;
                const i = d * SLOTS + s;
                const kwh = Amber.absKwh(item.kwh);
                const price = parseFloat(item.perKwh);
                y[k][i] += kwh;
                if (Number.isFinite(price)) {
                    weighted[k][i] += price * kwh;
                    plain[k][i] += price;
                    count[k][i] += 1;
                }
                if (k === 'exp') y.hasFeedIn = true;
                if (k === 'cl') y.hasCl = true;
                if (k === 'imp' && item.tariffInformation && item.tariffInformation.demandWindow === true) y.demandFlag[i] = 1;
            });
        });
        const price = (k, i) => {
            if (!count[k][i]) return NaN;
            return y[k][i] > 0 ? weighted[k][i] / y[k][i] : plain[k][i] / count[k][i];
        };
        for (let i = 0; i < n; i++) {
            y.amberImp[i] = price('imp', i);
            y.amberCl[i] = price('cl', i);
            y.amberExp[i] = price('exp', i);
        }
        // A slot with no general reading at all (rare): carry the previous slot's import price.
        for (let i = 0; i < n; i++) {
            if (!Number.isFinite(y.amberImp[i])) y.amberImp[i] = i > 0 ? y.amberImp[i - 1] : 0;
            if (!Number.isFinite(y.amberCl[i])) y.amberCl[i] = i > 0 && Number.isFinite(y.amberCl[i - 1]) ? y.amberCl[i - 1] : y.amberImp[i];
        }
        return y;
    };

    /** Clock parts of every slot for a clock ({ clock, timeZone }), cached on the year. */
    function slotParts(year, clockOpts) {
        const k = `${clockOpts.clock || 'local'}|${clockOpts.timeZone || ''}`;
        if (year.parts[k]) return year.parts[k];
        const out = new Array(year.n);
        for (let d = 0; d < year.days; d++) {
            for (let s = 0; s < SLOTS; s++) {
                out[d * SLOTS + s] = Amber.getClockParts(slotNemString(year.dates[d], s), clockOpts);
            }
        }
        year.parts[k] = out;
        return out;
    }
    Amber.plannerSlotParts = slotParts;

    /**
     * Fill Amber feed-in prices for slots the data has none for (no solar today): −(loss factor ×
     * wholesale) + the network's export band, as Amber prices a NEM12 household (estimate.js).
     * prices: { 'YYYY-MM': [5-min RRP $/MWh] } for the region. Returns how many slots stayed unpriced
     * (left at 0 c/kWh).
     */
    Amber.fillPlannerExportPrices = function (year, opts) {
        const o = opts || {};
        const net = o.net || null;
        const spec = net && o.exportCode && net.exportTariffs ? net.exportTariffs[o.exportCode] : (o.exportSpec || null);
        const lf = o.lossFactor || (net && net.lossFactor) || 1.05;
        const tz = (net && Amber.STATE_TIMEZONES[net.state]) || o.timeZone || 'Australia/Sydney';
        const parts = slotParts(year, { clock: 'local', timeZone: tz });
        const hasDailyFree = !!(spec && spec.freeKwhPerDay > 0 && !spec.settledOnBill);
        const chargeBand = hasDailyFree ? new Float64Array(year.n) : null;
        let anyChargeBand = false;
        let unpriced = 0;
        for (let i = 0; i < year.n; i++) {
            if (Number.isFinite(year.amberExp[i])) continue;
            const d = Math.floor(i / SLOTS);
            const s = i % SLOTS;
            const endMs = Date.parse(`${year.dates[d]}T00:00:00Z`) + (s + 1) * 1800000;
            const rrp = o.prices ? Amber.rrpForInterval(o.prices, endMs, 30) : null;
            if (rrp == null) { year.amberExp[i] = 0; unpriced += 1; continue; }
            let band = 0;
            if (spec) {
                const bands = spec.bands || [];
                band = spec.rate || 0;
                for (let b = 0; b < bands.length; b++) {
                    if ((bands[b].windows || []).some((w) => Amber.windowMatches(w, parts[i]))) { band = bands[b].rate; break; }
                }
            }
            if (chargeBand && band > 0) {
                chargeBand[i] = band;
                anyChargeBand = true;
            }
            year.amberExp[i] = -lf * rrp / 10 + band;
        }
        if (o.exportCode && spec && spec.settledOnBill) year.exportTariffCode = o.exportCode;
        if (anyChargeBand) year.dailyExportFree = { freeKwhPerDay: spec.freeKwhPerDay, band: chargeBand };
        else delete year.dailyExportFree;
        year.exportUnpriced = unpriced;
        return unpriced;
    };

    // ---------- A plan's half-hourly rates ----------

    function weekdaysInRange(from, to, weekdays) {
        let count = 0;
        for (let d = from; d <= to; d = Amber.addDays(d, 1)) if (weekdays.includes(weekdayOf(d))) count += 1;
        return count;
    }

    /**
     * Half-hourly rates of a retail plan (c/kWh, inc GST) for a year, in the plan's own clock.
     * Free windows with a daily cap carry the rate that applies over the cap (alt); capped
     * feed-in windows carry their window index, cap and over-cap rate.
     */
    Amber.planRateCard = function (year, planConfig, state) {
        const plan = planConfig || {};
        const parts = slotParts(year, Amber.clockOptionsForState(state, plan));
        const n = year.n;
        const card = { plan, imp: new Float64Array(n), exp: new Float64Array(n), daily: parseFloat(plan.daily) || 0 };
        const flat = parseFloat(plan.flat) || 0;
        if (plan.rateType === 'flat') {
            card.imp.fill(flat);
            const cl = parseFloat(plan.cl);
            card.clRate = Number.isFinite(cl) && cl > 0 ? cl : flat;
        } else {
            const cl = parseFloat(plan.cl);
            card.clRate = Number.isFinite(cl) && cl > 0
                ? cl
                : (parseFloat(plan.tou && plan.tou.offpeak && plan.tou.offpeak.rate) || flat || 0);
            const free = plan.tou && plan.tou.free;
            const cap = free && (free.windows || []).length ? parseFloat(free.capKwh) : NaN;
            const capped = Number.isFinite(cap) && cap > 0;
            if (capped) {
                card.freeCap = cap;
                card.free = new Uint8Array(n);
                card.alt = new Float64Array(n);
            }
            for (let i = 0; i < n; i++) {
                const p = Amber.getTouPeriod(parts[i], plan.tou, flat);
                card.imp[i] = p.rate;
                if (capped && p.period === 'free') {
                    card.free[i] = 1;
                    card.alt[i] = Amber.getTouPeriod(parts[i], plan.tou, flat, true).rate;
                }
            }
        }
        const windows = plan.feedInWindows || [];
        const defaultFeedIn = parseFloat(plan.feedIn) || 0;
        if (!windows.length) {
            card.exp.fill(defaultFeedIn);
        } else {
            const cappedWin = windows.some((w) => parseFloat(w.capKwh) > 0);
            if (cappedWin) card.expWin = new Int8Array(n).fill(-1);
            card.expWindows = windows.map((w) => ({
                rate: parseFloat(w.rate) || 0,
                cap: parseFloat(w.capKwh) > 0 ? parseFloat(w.capKwh) : 0,
                over: Number.isFinite(parseFloat(w.overRate)) ? parseFloat(w.overRate) : defaultFeedIn
            }));
            for (let i = 0; i < n; i++) {
                let idx = -1;
                for (let w = 0; w < windows.length; w++) if (Amber.windowMatches(windows[w], parts[i])) { idx = w; break; }
                card.exp[i] = idx >= 0 ? card.expWindows[idx].rate : defaultFeedIn;
                if (card.expWin && idx >= 0 && card.expWindows[idx].cap > 0) card.expWin[i] = idx;
            }
        }
        // Days in the plan's clock (daily caps reset at its midnight).
        if (card.free || card.expWin) {
            card.day = new Int32Array(n);
            const index = Object.create(null);
            let next = 0;
            for (let i = 0; i < n; i++) {
                const k = parts[i].dateStr;
                if (index[k] == null) index[k] = next++;
                card.day[i] = index[k];
            }
        }
        const demand = plan.demand;
        if (demand && demand.e && (demand.days || []).length) {
            card.demandRate = parseFloat(demand.r) || 0;
            card.demandSlot = new Uint8Array(n);
            for (let i = 0; i < n; i++) {
                if (demand.days.includes(parts[i].weekday) && Amber.timeInWindow(parts[i], demand.s, demand.f)) {
                    card.demandSlot[i] = 1;
                }
            }
            // Applicable days per NEM month, clipped to the year.
            card.demandDays = Object.create(null);
            monthsOf(year).forEach((m) => {
                card.demandDays[m.key] = weekdaysInRange(m.from, m.to, demand.days);
            });
        }
        return card;
    };

    function monthsOf(year) {
        if (year.months) return year.months;
        const out = [];
        year.dates.forEach((date, d) => {
            const key = date.substring(0, 7);
            const last = out[out.length - 1];
            if (last && last.key === key) { last.to = date; last.endDay = d; } else out.push({ key, from: date, to: date, startDay: d, endDay: d });
        });
        year.months = out;
        return out;
    }
    Amber.plannerMonths = monthsOf;

    // Whole days [from, to] of the year (default: all of it).
    function rangeOf(year, range) {
        return range ? { from: Math.max(0, range.from), to: Math.min(year.days - 1, range.to) } : { from: 0, to: year.days - 1 };
    }

    /**
     * A plan's cost ($, inc GST) for half-hourly import/export/controlled-load kWh, for the year or
     * whole days range { from, to } (day indexes; demand counts whole months it touches). Matches
     * Amber.computePlanTotals on the same readings (one general and one feed-in channel).
     * Returns { total, usage, controlled, feedIn, daily, demand }.
     */
    Amber.planCardCost = function (year, card, imp, exp, cl, range) {
        const r = rangeOf(year, range);
        const lo = r.from * SLOTS;
        const hi = (r.to + 1) * SLOTS;
        let usage = 0;
        if (!card.free) {
            for (let i = lo; i < hi; i++) usage += imp[i] * card.imp[i];
        } else {
            let day = -1;
            let used = 0;
            for (let i = lo; i < hi; i++) {
                if (!card.free[i]) { usage += imp[i] * card.imp[i]; continue; }
                if (card.day[i] !== day) { day = card.day[i]; used = 0; }
                const within = Math.max(0, Math.min(imp[i], card.freeCap - used));
                usage += within * card.imp[i] + (imp[i] - within) * card.alt[i];
                used += imp[i];
            }
        }
        let feedIn = 0;
        if (!card.expWin) {
            for (let i = lo; i < hi; i++) feedIn += exp[i] * card.exp[i];
        } else {
            const used = Object.create(null);
            for (let i = lo; i < hi; i++) {
                const w = card.expWin[i];
                if (w < 0) { feedIn += exp[i] * card.exp[i]; continue; }
                const win = card.expWindows[w];
                const k = card.day[i] * 8 + w;
                const sofar = used[k] || 0;
                const within = Math.max(0, Math.min(exp[i], win.cap - sofar));
                const slot = i % SLOTS;
                const inDay = card.dayMask ? card.dayMask[i] : (slot >= DAY_FROM && slot < DAY_TO);
                const scale = card.dayFeedInScale != null && inDay ? card.dayFeedInScale : 1;
                const rate = win.rate > 0 ? win.rate * scale : win.rate;
                const over = win.over > 0 ? win.over * scale : win.over;
                feedIn += within * rate + (exp[i] - within) * over;
                used[k] = sofar + exp[i];
            }
        }
        let controlled = 0;
        if (cl) for (let i = lo; i < hi; i++) controlled += cl[i] * card.clRate;
        let demand = 0;
        if (card.demandSlot) {
            monthsOf(year).filter((m) => m.endDay >= r.from && m.startDay <= r.to).forEach((m) => {
                let peak = 0;
                for (let i = m.startDay * SLOTS; i < (m.endDay + 1) * SLOTS; i++) {
                    if (!card.demandSlot[i]) continue;
                    if (imp[i] > peak) peak = imp[i];
                }
                if (peak > 0) demand += peak * 2 * (card.demandRate / 100) * (card.demandDays[m.key] || 0);
            });
        }
        const daily = card.daily * (r.to - r.from + 1) / 100;
        const out = { usage: usage / 100, controlled: controlled / 100, feedIn: -feedIn / 100, daily, demand };
        out.total = out.usage + out.controlled + out.feedIn + out.daily + out.demand;
        return out;
    };

    // ---------- Amber ----------

    /**
     * Amber's setup for a year: rates ({ connectionCents, subscriptionCents, demandCents,
     * demandByMonth, earlier }) and the export tariff settled on the bill (Ausgrid EA029), as
     * Amber.resolveExportTariff finds it for the site's feed-in channel.
     */
    Amber.amberPlannerModel = function (year, site, rates) {
        const feedIn = ((site && site.channels) || []).find((c) => c.type === 'feedIn')
            || { type: 'feedIn', tariff: (year && year.exportTariffCode) || '' };
        let tariff = Amber.resolveExportTariff(site, feedIn);
        if (!tariff && year && year.exportTariffCode && Amber.EXPORT_TARIFFS && Amber.EXPORT_TARIFFS[year.exportTariffCode]) {
            tariff = Amber.EXPORT_TARIFFS[year.exportTariffCode];
        }
        const model = { rates: rates || {}, tariff };
        if (tariff) {
            const parts = slotParts(year, { clock: tariff.clock || 'local', timeZone: tariff.timeZone || 'Australia/Sydney' });
            model.midday = new Uint8Array(year.n);
            for (let i = 0; i < year.n; i++) if (Amber.intervalEndInWindow(parts[i], tariff.middayStart, tariff.middayEnd)) model.midday[i] = 1;
        }
        return model;
    };

    /**
     * Amber's cost ($, inc GST) for half-hourly kWh: interval prices, the export settlement,
     * monthly network demand and the daily charges. Matches Amber.periodTotals on the same readings
     * (the export allowance and demand are both settled per calendar month).
     * Returns { total, usage, controlled, feedIn, exportCharge, demand, connection, subscription }.
     */
    Amber.amberCardCost = function (year, model, imp, exp, cl, range) {
        const r = rangeOf(year, range);
        let usage = 0;
        let controlled = 0;
        let feedIn = 0;
        for (let i = r.from * SLOTS; i < (r.to + 1) * SLOTS; i++) {
            usage += imp[i] * year.amberImp[i];
            if (cl) controlled += cl[i] * year.amberCl[i];
            feedIn += exp[i] * year.amberExp[i];
        }
        usage /= 100;
        controlled /= 100;
        feedIn /= 100;
        const months = monthsOf(year).filter((m) => m.endDay >= r.from && m.startDay <= r.to);
        let exportCharge = 0;
        if (model.tariff) {
            // Each calendar month is settled on its own (as Amber bills it): its midday exports
            // against the free allowance for its days in the range.
            const t = model.tariff;
            const exRate = t.chargeExGst != null ? t.chargeExGst : (t.chargeIncGst || 0) / 1.1;
            const rate = t.chargeIncGst != null ? t.chargeIncGst : exRate * 1.1;
            months.forEach((m) => {
                const from = Math.max(m.startDay, r.from);
                const to = Math.min(m.endDay, r.to);
                let midday = 0;
                for (let i = from * SLOTS; i < (to + 1) * SLOTS; i++) if (model.midday[i]) midday += exp[i];
                feedIn -= midday * exRate / 100;
                exportCharge += Math.max(0, midday - (t.belKwhPerDay || 0) * (to - from + 1)) * rate / 100;
            });
        } else if (year.dailyExportFree) {
            const df = year.dailyExportFree;
            for (let d = r.from; d <= r.to; d++) {
                let freeLeft = df.freeKwhPerDay;
                for (let i = d * SLOTS; i < (d + 1) * SLOTS && freeLeft > 0; i++) {
                    const bRate = df.band[i];
                    if (bRate > 0 && exp[i] > 0) {
                        const free = Math.min(freeLeft, exp[i]);
                        freeLeft -= free;
                        feedIn -= (free * bRate) / 100;
                    }
                }
            }
        }
        // Demand: each month's demand-window peak, charged for every day of the month in the
        // period (as the bill does, and as Amber.calculateDemandTariff does for Compare).
        let demand = 0;
        months.forEach((m) => {
            const from = Math.max(m.startDay, r.from);
            const to = Math.min(m.endDay, r.to);
            let peak = 0;
            for (let i = from * SLOTS; i < (to + 1) * SLOTS; i++) {
                if (year.demandFlag[i] && imp[i] > peak) peak = imp[i];
            }
            if (peak > 0) {
                const rate = Amber.demandCentsFor(model.rates, m.key);
                const c = rate != null ? rate : Amber.DEFAULT_AMBER_DEMAND_CENTS;
                demand += peak * 2 * (c / 100) * (to - from + 1);
            }
        });
        const fixed = Amber.amberFixedForPeriod(model.rates, year.dates[r.from], year.dates[r.to]);
        const out = { usage: usage + exportCharge, controlled, feedIn, exportCharge, demand, connection: fixed.connection, subscription: fixed.subscription };
        out.total = out.usage + out.controlled + out.feedIn + out.demand + out.connection + out.subscription;
        return out;
    };

    // ---------- A scenario's meter flows ----------

    /**
     * The year's import/export/controlled-load after new solar and extra loads, before any battery.
     * opts: { solar: kWh per slot (AC), extra: kWh per slot added to general use (EV, heat pump...),
     * clScale: multiplier on controlled load (0 = hot water moved off it), exportLimitKw }.
     * Solar first covers the slot's own use; the rest is exported, up to the export limit (exports
     * the data already has above the limit are kept: that's the existing system).
     */
    Amber.plannerFlows = function (year, opts) {
        const o = opts || {};
        const n = year.n;
        const imp = Float64Array.from(year.imp);
        const exp = Float64Array.from(year.exp);
        const cl = Float64Array.from(year.cl);
        if (o.clScale != null && o.clScale !== 1) for (let i = 0; i < n; i++) cl[i] *= o.clScale;
        if (o.extra) for (let i = 0; i < n; i++) imp[i] += o.extra[i];
        let solarKwh = 0;
        let solarSelf = 0;
        if (o.solar) {
            for (let i = 0; i < n; i++) {
                const g = o.solar[i];
                if (!(g > 0)) continue;
                const self = Math.min(imp[i], g);
                imp[i] -= self;
                exp[i] += g - self;
                solarKwh += g;
                solarSelf += self;
            }
        }
        let expCap = null;
        let curtailed = 0;
        let expRaw = exp;
        if (o.exportLimitKw != null && o.exportLimitKw >= 0) {
            expCap = new Float64Array(n);
            const limit = o.exportLimitKw * 0.5;
            const meter = year.meterExp || year.exp;
            expRaw = Float64Array.from(exp);
            for (let i = 0; i < n; i++) {
                // What the meter already sent out keeps its room (the existing system did it within its
                // own limit); anything new only uses what's left under the limit. With a battery taken
                // out of the readings, year.exp also holds the solar that battery soaked up, which never
                // reached the meter: the limit is measured against the meter (meterExp), not that.
                expCap[i] = Math.max(limit, meter[i]);
                if (exp[i] > expCap[i]) { curtailed += exp[i] - expCap[i]; exp[i] = expCap[i]; }
            }
        }
        // exp: what reaches the grid with no battery (capped); expRaw: the spare power before the
        // cap, which a battery can soak up before the limit throws the rest away.
        return { imp, exp, expRaw, cl, expCap, solarKwh, solarSelf, curtailed };
    };

    // ---------- What the household already has: solar and a battery ----------

    // kWh in a half hour that counts as "next to nothing bought" (a battery holding the home near 0).
    const COVERED = 0.05;

    /**
     * Signs of existing panels and a battery in the readings. cosZ: the sun's cos(zenith) for each
     * slot (Amber.solarCosZenithSlots). A battery shows as power sent out after dark, or as hours
     * of the night with next to nothing bought (a home on its own uses more than that).
     * Returns { exportDays, darkDays, quietNights, battery, reason ('dark' | 'quiet' | ''), solarKw }.
     */
    Amber.plannerDetectExisting = function (year, cosZ) {
        let exportDays = 0;
        let darkDays = 0;
        let quietNights = 0;
        const peaks = [];
        for (let d = 0; d < year.days; d++) {
            let dayExp = 0;
            let darkExp = 0;
            let run = 0;
            let longest = 0;
            for (let s = 0; s < SLOTS; s++) {
                const i = d * SLOTS + s;
                if (cosZ[i] < -0.05) {
                    darkExp += year.exp[i];
                    run = year.imp[i] < 0.03 ? run + 1 : 0;
                    longest = Math.max(longest, run);
                } else {
                    run = 0;
                    if (cosZ[i] > 0.05) {
                        dayExp += year.exp[i];
                        if (year.exp[i] > COVERED) peaks.push(year.exp[i]);
                    }
                }
            }
            if (dayExp > 0.5) exportDays += 1;
            if (darkExp > 0.1) darkDays += 1;
            if (longest >= 6) quietNights += 1;
        }
        const dark = darkDays >= 3 && darkDays >= year.days * 0.02;
        const quiet = quietNights >= year.days * 0.15;
        let solarKw = 0;
        if (exportDays >= year.days * 0.1 && peaks.length) {
            // The busiest half hours of sending out, plus what the home was using then: a rough size.
            peaks.sort((a, b) => a - b);
            const p98 = peaks[Math.min(peaks.length - 1, Math.floor(peaks.length * 0.98))];
            solarKw = Math.max(1.5, Math.round((p98 * 2 / 0.8) * 2) / 2);
        }
        return { exportDays, darkDays, quietNights, battery: dark || quiet, reason: dark ? 'dark' : quiet ? 'quiet' : '', solarKw };
    };

    // Spread `need` over the slots in idx in proportion to weight, none above its room; returns what's left.
    function spread(need, idx, weight, room, out) {
        let active = idx.filter((i) => room[i] - out[i] > 1e-12 && weight[i] > 0);
        for (let pass = 0; pass < 30 && need > 1e-9 && active.length; pass++) {
            let total = 0;
            active.forEach((i) => { total += weight[i]; });
            let used = 0;
            const next = [];
            active.forEach((i) => {
                const take = Math.min(need * weight[i] / total, room[i] - out[i]);
                out[i] += take;
                used += take;
                if (room[i] - out[i] > 1e-12) next.push(i);
            });
            need -= used;
            active = next;
        }
        return Math.max(0, need);
    }

    /**
     * The readings as they'd have been without the household's existing battery, so the planner
     * can run that battery (and any new one) afresh on every plan. The meter only shows what the
     * battery left over, so this is an estimate, worked out a day at a time (09:00 to 09:00 NEM,
     * so an evening and the night after it go with the day's charging):
     *  - power sent out after dark, or more than the panels could make, was the battery selling;
     *  - half hours with next to nothing bought, when the panels couldn't have covered the home,
     *    were the battery covering the home's usual use then (learned from the half hours that
     *    did buy power, the same month and time of day);
     *  - what it gave out it first took in (÷ round trip): from solar that would otherwise have
     *    been sent out, in daylight half hours that bought nothing, then from the grid in half
     *    hours that bought more than usual, cheapest first; what neither could supply wasn't
     *    given out either, so the estimate of what it covered is scaled back to match.
     * o: { kwh, kw, rte, solarKw (existing panels), pv (their kWh per slot in a typical year, may
     *      be null), cosZ (the sun's cos(zenith) per slot) }.
     * Returns { year (a copy with imp/exp rebuilt), stats: { toHome, toGrid, fromSolar, fromGrid, scaledDays, cycles } }.
     */
    Amber.plannerUnwindBattery = function (year, o) {
        const n = year.n;
        const B = o.kwh;
        const P = Math.max(0.1, o.kw || B * 0.4) * 0.5;
        const rte = o.rte || 0.9;
        const eta = Math.sqrt(rte);
        const kw = o.solarKw > 0 && o.pv ? o.solarKw : 0;
        const imp = year.imp;
        const exp = year.exp;
        const cosZ = o.cosZ;
        const monthOf = new Uint8Array(year.days);
        for (let d = 0; d < year.days; d++) monthOf[d] = parseInt(year.dates[d].substring(5, 7), 10) - 1;
        const pvMax = new Float64Array(n);
        const pvClear = new Float64Array(n);
        if (kw > 0) {
            // Clear-sky envelope from the monthly peak per half-hour slot, so cloudy days in the
            // typical weather year don't misclassify real sunny solar exports as battery sales.
            const slotMax = new Float64Array(12 * SLOTS);
            for (let i = 0; i < n; i++) {
                const idx = monthOf[Math.floor(i / SLOTS)] * SLOTS + (i % SLOTS);
                if (o.pv[i] > slotMax[idx]) slotMax[idx] = o.pv[i];
            }
            for (let i = 0; i < n; i++) {
                const clear = slotMax[monthOf[Math.floor(i / SLOTS)] * SLOTS + (i % SLOTS)];
                pvClear[i] = clear;
                pvMax[i] = cosZ[i] > 0 ? Math.min(kw * 0.5, 1.6 * clear + 0.05) : 0;
            }
        }
        // Panels making under a tenth of their size even on a clear day can't cover the home: the battery may be.
        const dimLevel = Math.max(0.05, kw * 0.05);
        const dim = (i) => pvClear[i] < dimLevel;

        // Detect demand-shaving ceilings: either 3+ consecutive dark/dim slots holding the exact
        // same non-zero import level, or a monthly demand-window ceiling hit 4+ times in that month.
        const shaved = new Uint8Array(n);
        for (let i = 0; i < n; ) {
            if (!dim(i) || imp[i] < COVERED || exp[i] >= COVERED) { i += 1; continue; }
            let j = i + 1;
            while (j < n && dim(j) && imp[j] >= COVERED && exp[j] < COVERED && Math.abs(imp[j] - imp[i]) < 0.005) j += 1;
            if (j - i >= 3) {
                for (let t = i; t < j; t++) shaved[t] = 1;
            }
            i = j;
        }
        if (year.demandFlag) {
            monthsOf(year).forEach((m) => {
                const lo = m.startDay * SLOTS;
                const hi = (m.endDay + 1) * SLOTS;
                let ceil = 0;
                for (let i = lo; i < hi; i++) {
                    if (year.demandFlag[i] && imp[i] > ceil) ceil = imp[i];
                }
                if (ceil < COVERED) return;
                let hits = 0;
                for (let i = lo; i < hi; i++) {
                    if (year.demandFlag[i] && Math.abs(imp[i] - ceil) < 0.005) hits += 1;
                }
                if (hits >= 4) {
                    for (let i = lo; i < hi; i++) {
                        if (year.demandFlag[i] && imp[i] >= COVERED && imp[i] <= ceil + 0.005) shaved[i] = 1;
                    }
                }
            });
        }

        // The home's usual use for each month and half hour, from the half hours that bought power.
        const samples = Array.from({ length: 12 * SLOTS }, () => []);
        const all = [];
        for (let i = 0; i < n; i++) {
            if (imp[i] >= COVERED && exp[i] < COVERED && !shaved[i]) {
                samples[monthOf[Math.floor(i / SLOTS)] * SLOTS + (i % SLOTS)].push(imp[i]);
                all.push(imp[i]);
            }
        }
        const median = (arr) => {
            if (!arr.length) return NaN;
            const s = arr.slice().sort((a, b) => a - b);
            return s[Math.floor(s.length / 2)];
        };
        const fallback = Number.isFinite(median(all)) ? median(all) : 0.3;
        const bySlot = Array.from({ length: SLOTS }, (_, s) => median([].concat(...Array.from({ length: 12 }, (__, m) => samples[m * SLOTS + s]))));
        // When a slot is battery-covered all year (no uncovered samples at all), extrapolating from
        // sleeping overnight baseload understates morning/evening peaks. Apply a mild residential
        // diurnal prior ONLY to slots with zero uncovered observations across the whole year,
        // using local wall-clock hours so DST and SA offsets align with real evening peaks.
        const localParts = slotParts(year, { clock: 'local', timeZone: o.timeZone || 'Australia/Sydney' });
        const monthMidDay = new Int32Array(12).fill(-1);
        for (let d = 0; d < year.days; d++) {
            const mo = monthOf[d];
            if (monthMidDay[mo] < 0 || parseInt(year.dates[d].substring(8, 10), 10) === 15) monthMidDay[mo] = d;
        }
        const diurnalPrior = (m, s) => {
            const d = monthMidDay[m];
            const h = d >= 0 ? localParts[d * SLOTS + s].hours : Math.floor(s / 2);
            return h >= 17 && h < 21 ? 3.2 : (h >= 7 && h < 9 ? 1.8 : 1);
        };
        const usualTable = new Float64Array(12 * SLOTS);
        for (let m = 0; m < 12; m++) {
            for (let s = 0; s < SLOTS; s++) {
                let v = median(samples[m * SLOTS + s]);
                if (!Number.isFinite(v) && Number.isFinite(bySlot[s])) v = bySlot[s];
                for (let k = 1; k <= 6 && !Number.isFinite(v); k++) {
                    const sa = (s + k) % SLOTS;
                    const sb = (s - k + SLOTS) % SLOTS;
                    const a = median(samples[m * SLOTS + sa]);
                    const b = median(samples[m * SLOTS + sb]);
                    const ps = diurnalPrior(m, s);
                    const ra = Number.isFinite(a) ? a * ps / diurnalPrior(m, sa) : NaN;
                    const rb = Number.isFinite(b) ? b * ps / diurnalPrior(m, sb) : NaN;
                    if (Number.isFinite(ra) && Number.isFinite(rb)) v = (ra + rb) / 2;
                    else if (Number.isFinite(ra)) v = ra;
                    else if (Number.isFinite(rb)) v = rb;
                }
                if (!Number.isFinite(v)) v = fallback * diurnalPrior(m, s);
                usualTable[m * SLOTS + s] = v;
            }
        }
        const usual = (i) => usualTable[monthOf[Math.floor(i / SLOTS)] * SLOTS + (i % SLOTS)];

        // What it gave out: sold to the grid (certain), and covered at home (hidden: the meter shows
        // next to nothing while it does).
        const toGrid = new Float64Array(n);
        const covered = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            toGrid[i] = Math.min(P, Math.max(0, exp[i] - pvMax[i]));
            if (dim(i) && (imp[i] < COVERED || shaved[i]) && toGrid[i] < P) covered[i] = 1;
        }
        // A day at a time, 09:00 to 09:00 NEM: an evening and the night after go with the day's charging.
        const chargePrice = o.buyPrices || year.amberImp;
        const spikeMin = Math.min(P * 0.45, 0.75);
        const starts = [0];
        for (let d = 0; d < year.days; d++) if (d * SLOTS + 18 > 0 && d * SLOTS + 18 < n) starts.push(d * SLOTS + 18);
        starts.push(n);
        const days = [];
        for (let k = 0; k + 1 < starts.length; k++) {
            const a = starts[k];
            const b = starts[k + 1];
            let grid = 0;
            let usualSum = 0;
            let spilled = false;
            let firstCovered = -1;
            let ranOut = false;
            const dayPrices = [];
            for (let i = a; i < b; i++) dayPrices.push(chargePrice[i]);
            const dayMedPrice = median(dayPrices);
            let gridChg = 0;
            for (let i = a; i < b; i++) {
                const isGridSpike = !toGrid[i] && !covered[i] && imp[i] - usual(i) >= spikeMin && chargePrice[i] <= dayMedPrice;
                if (isGridSpike) gridChg += Math.min(P, imp[i] - usual(i));
                grid += toGrid[i];
                if (covered[i]) {
                    usualSum += Math.min(P - toGrid[i], usual(i));
                    if (firstCovered < 0) firstCovered = i;
                } else if (firstCovered >= 0 && dim(i) && imp[i] >= COVERED && cosZ[i] < 0 && !isGridSpike) {
                    ranOut = true;
                }
                if (kw > 0 && cosZ[i] > 0.05 && exp[i] - toGrid[i] > COVERED) spilled = true;
            }
            days.push({ a, b, grid, gridChg, dayMedPrice, usualSum, full: kw > 0 ? spilled : true, ranOut, month: monthOf[Math.min(year.days - 1, Math.floor(a / SLOTS))] });
        }
        // On days it filled up (solar spilling to the grid) and then ran flat (buying again at night),
        // it gave out a whole battery: those days say how far the usual use understates the evenings
        // it covers, month by month.
        const ratios = Array.from({ length: 12 }, () => []);
        const allRatios = [];
        days.forEach((day) => {
            if (day.full && day.ranOut && day.usualSum > 0.5) {
                const capDayOut = Math.min(1.5 * B * eta, B * eta + day.gridChg * rte);
                const r = Math.max(0, capDayOut - day.grid) / day.usualSum;
                ratios[day.month].push(r);
                allRatios.push(r);
            }
        });
        const yearRatio = Number.isFinite(median(allRatios)) ? median(allRatios) : 1;
        const clampRatio = (r) => Math.min(4, Math.max(0.5, r));
        const toHome = new Float64Array(n);
        const homeRoom = new Float64Array(n);
        const homeWeight = new Float64Array(n);
        days.forEach((day) => {
            const capDayOut = Math.min(1.5 * B * eta, B * eta + day.gridChg * rte);
            const room = Math.max(0, capDayOut - day.grid);
            const ratio = clampRatio(Number.isFinite(median(ratios[day.month])) ? median(ratios[day.month]) : yearRatio);
            day.home = day.full && day.ranOut ? room : Math.min(room, ratio * day.usualSum);
            const idx = [];
            for (let i = day.a; i < day.b; i++) {
                if (covered[i]) {
                    homeRoom[i] = P - toGrid[i];
                    homeWeight[i] = Math.max(0.01, usual(i));
                    idx.push(i);
                }
            }
            spread(day.home, idx, homeWeight, homeRoom, toHome);
        });

        const fromSolar = new Float64Array(n);
        const fromGrid = new Float64Array(n);
        const solarRoom = new Float64Array(n);
        const gridRoom = new Float64Array(n);
        const stats = { toHome: 0, toGrid: 0, fromSolar: 0, fromGrid: 0, scaledDays: 0, cycles: 0 };
        for (let k = 0; k < days.length; k++) {
            const a = days[k].a;
            const b = days[k].b;
            let home = 0;
            let grid = 0;
            for (let i = a; i < b; i++) { home += toHome[i]; grid += toGrid[i]; }
            // Never more than about one and a half fills in a day.
            const most = 1.5 * B * eta;
            if (home + grid > most) {
                const keepGrid = Math.min(grid, most);
                const kHome = home > 0 ? Math.max(0, most - keepGrid) / home : 0;
                const kGrid = grid > 0 ? keepGrid / grid : 0;
                for (let i = a; i < b; i++) { toHome[i] *= kHome; toGrid[i] *= kGrid; }
                home *= kHome;
                grid *= kGrid;
            }
            let need = (home + grid) / rte;
            if (need <= 1e-9) continue;
            // First, strip unmistakable cheap grid-charging spikes (e.g. free windows or cheap
            // Amber slots) before blaming all charging on solar.
            const dayMedPrice = days[k].dayMedPrice;
            const gridSpike = [];
            for (let i = a; i < b; i++) {
                if (!toGrid[i] && !toHome[i] && imp[i] - usual(i) >= spikeMin && chargePrice[i] <= dayMedPrice) {
                    gridRoom[i] = Math.min(P, imp[i] - usual(i));
                    gridSpike.push(i);
                }
            }
            gridSpike.sort((x, y) => (chargePrice[x] - chargePrice[y]) || (x - y));
            for (let j = 0; j < gridSpike.length && need > 1e-9; j++) {
                const take = Math.min(need, gridRoom[gridSpike[j]]);
                fromGrid[gridSpike[j]] += take;
                need -= take;
            }
            // Solar that would otherwise have gone to the grid: daylight, nothing bought, not selling.
            // Prefer the cheapest / negative-priced solar slots first when feed-in prices vary
            // through the day (an Amber battery soaks up cheap/negative midday solar first).
            const sellPrice = o.sellPrices;
            const slotSell = (i) => (sellPrice ? sellPrice[i] : (Number.isFinite(year.amberExp[i]) ? -year.amberExp[i] : 0));
            const sunny = [];
            let minSolP = Infinity;
            let maxSolP = -Infinity;
            for (let i = a; i < b; i++) {
                if (kw > 0 && pvClear[i] > 0 && imp[i] < COVERED && !toGrid[i] && !toHome[i]) {
                    solarRoom[i] = Math.min(P, Math.max(0, pvMax[i] - exp[i]));
                    if (solarRoom[i] > 1e-9) {
                        sunny.push(i);
                        const sp = slotSell(i);
                        if (sp < minSolP) minSolP = sp;
                        if (sp > maxSolP) maxSolP = sp;
                    }
                }
            }
            if (maxSolP - minSolP > 1e-6) {
                sunny.sort((x, y) => (slotSell(x) - slotSell(y)) || (x - y));
                for (let j = 0; j < sunny.length && need > 1e-9; j++) {
                    const idxS = sunny[j];
                    const take = Math.min(need, solarRoom[idxS]);
                    fromSolar[idxS] += take;
                    need -= take;
                }
            } else {
                need = spread(need, sunny, pvClear, solarRoom, fromSolar);
            }
            // Then any remaining grid charging: half hours that bought more than usual, cheapest first.
            if (need > 1e-9) {
                const extra = [];
                for (let i = a; i < b; i++) {
                    if (!toGrid[i] && !toHome[i] && imp[i] > usual(i) + COVERED) {
                        gridRoom[i] = Math.min(P - fromSolar[i] - fromGrid[i], imp[i] - usual(i) - fromGrid[i]);
                        if (gridRoom[i] > 1e-9) extra.push(i);
                    }
                }
                extra.sort((x, y) => (chargePrice[x] - chargePrice[y]) || (x - y));
                for (let j = 0; j < extra.length && need > 1e-9; j++) {
                    const take = Math.min(need, gridRoom[extra[j]]);
                    fromGrid[extra[j]] += take;
                    need -= take;
                }
            }
            // What couldn't have been charged wasn't given out: scale back, home first.
            if (need > 1e-9) {
                stats.scaledDays += 1;
                let cut = need * rte;
                const cutHome = Math.min(cut, home);
                if (home > 0) for (let i = a; i < b; i++) toHome[i] *= (home - cutHome) / home;
                cut -= cutHome;
                if (cut > 1e-9 && grid > 0) for (let i = a; i < b; i++) toGrid[i] *= Math.max(0, grid - cut) / grid;
            }
        }

        const imp0 = new Float64Array(n);
        const exp0 = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            imp0[i] = imp[i] + toHome[i] - fromGrid[i];
            exp0[i] = exp[i] - toGrid[i] + fromSolar[i];
            stats.toHome += toHome[i];
            stats.toGrid += toGrid[i];
            stats.fromSolar += fromSolar[i];
            stats.fromGrid += fromGrid[i];
        }
        stats.cycles = B > 0 ? (stats.toHome + stats.toGrid) / (B * eta) : 0;
        return { year: Object.assign({}, year, { imp: imp0, exp: exp0, meterExp: year.meterExp || exp, unwound: true }), stats };
    };

    /**
     * The planner's version of the existing battery against the real readings, on one plan, for
     * the year as recorded (no new panels, no planned changes). prep is built on the unwound year
     * with ctx.existing; original is the year as read.
     * Returns { readings, modelled, without }, each { bill, importKwh, exportKwh }, and the run.
     */
    Amber.plannerExistingCheck = function (prep, planName, original) {
        const plan = prep.byName[planName];
        if (!plan) return null;
        const flows = Amber.plannerFlows(prep.year, { exportLimitKw: prep.ctx.exportLimitKw });
        const sim = Amber.simulateBattery(prep.year, flows, prep.pricesOf(plan), prep.batteryOf(0));
        const pack = (imp, exp, cl) => ({ bill: prep.costOf(plan, imp, exp, cl).total, importKwh: sum(imp) + sum(cl), exportKwh: sum(exp) });
        return { readings: pack(original.imp, original.exp, original.cl), modelled: pack(sim.imp, sim.exp, flows.cl), without: pack(flows.imp, prep.exportsFor(plan, flows.exp).exp, flows.cl), sim };
    };

    // ---------- Future changes: EV, heat-pump hot water, gas to electric ----------

    // Local-time windows the new loads run in: [startHour, endHour) (end may pass midnight).
    const LOAD_WINDOWS = {
        overnight: [0, 6],
        solar: [10, 15],
        evening: [18, 22]
    };

    // Share of a year's gas heating in each month (southern winter).
    const HEATING_MONTHS = { 1: 0, 2: 0, 3: 0, 4: 0.3, 5: 0.7, 6: 1, 7: 1, 8: 1, 9: 0.7, 10: 0.3, 11: 0, 12: 0 };

    /**
     * Extra half-hourly use from changes you're planning (applied to every option, including doing
     * nothing, so they change which setup is best rather than counting as savings).
     * opts: {
     *   ev: { kmPerYear, kwhPer100km = 17, chargeAt: 'overnight' | 'solar' | 'evening', chargerKw = 7 },
     *   hotWater: { from: 'controlled' | 'gas', people = 3, cop = 3.5, runAt: 'solar' | 'overnight' },
     *   gas: { heatingMJ (per year), cooking (bool), cookingMJ = 1500, centsPerMJ = 4.5, supplyCentsPerDay = 80,
     *          allGone (bool: no gas left, so the supply charge goes too), hotWaterMJ (if from gas) }
     * }
     * Returns { extra, clScale, kwh: { ev, hotWater, heating, cooking }, gasSaving ($/yr) }.
     */
    Amber.plannerExtraLoads = function (year, opts, timeZone) {
        const o = opts || {};
        const n = year.n;
        const extra = new Float64Array(n);
        const parts = slotParts(year, { clock: 'local', timeZone: timeZone || 'Australia/Sydney' });
        const kwh = { ev: 0, hotWater: 0, heating: 0, cooking: 0 };
        let clScale = 1;
        let gasSaving = 0;

        // Slots of day d whose local hour is in [from, to), ordered from `from` forward in local
        // time so DST midnight wrap-around (slots 46-47 in AEDT) starts at local 00:00, not 01:00.
        const daySlots = (d, from, to) => {
            const out = [];
            for (let i = d * SLOTS; i < (d + 1) * SLOTS; i++) {
                const h = parts[i].hours + parts[i].minutes / 60;
                if (from < to ? h >= from && h < to : h >= from || h < to) out.push(i);
            }
            const rel = (i) => ((parts[i].hours + parts[i].minutes / 60) - from + 24) % 24;
            out.sort((a, b) => rel(a) - rel(b));
            return out;
        };
        // Spread energy over slots evenly, or at full power from the window's start.
        const place = (slots, energy, maxPerSlot) => {
            if (!slots.length || !(energy > 0)) return 0;
            if (!maxPerSlot) {
                slots.forEach((i) => { extra[i] += energy / slots.length; });
                return energy;
            }
            let left = energy;
            for (let k = 0; k < slots.length && left > 1e-9; k++) {
                const e = Math.min(left, maxPerSlot);
                extra[slots[k]] += e;
                left -= e;
            }
            return energy - left;
        };

        let evShortfall = 0;
        const ev = o.ev;
        if (ev && ev.kmPerYear > 0) {
            const daily = (ev.kmPerYear / 365) * ((ev.kwhPer100km || 17) / 100) * 1.1; // + charging losses
            const win = LOAD_WINDOWS[ev.chargeAt] || LOAD_WINDOWS.overnight;
            const fast = ev.chargeAt === 'solar' ? 0 : (ev.chargerKw || 7) * 0.5;
            for (let d = 0; d < year.days; d++) {
                const placed = place(daySlots(d, win[0], win[1]), daily, fast);
                kwh.ev += placed;
                evShortfall += Math.max(0, daily - placed);
            }
        }

        let hwSkippedNoCl = false;
        const hw = o.hotWater;
        if (hw && hw.from) {
            const cop = hw.cop || 3.5;
            const win = LOAD_WINDOWS[hw.runAt] || LOAD_WINDOWS.solar;
            if (hw.from === 'controlled') {
                if (year.hasCl) {
                    // The old resistive heater's own use, day by day, now made by a heat pump.
                    clScale = 0;
                    for (let d = 0; d < year.days; d++) {
                        let old = 0;
                        for (let i = d * SLOTS; i < (d + 1) * SLOTS; i++) old += year.cl[i];
                        kwh.hotWater += place(daySlots(d, win[0], win[1]), old / cop, 0);
                    }
                } else {
                    hwSkippedNoCl = true;
                }
            } else if (hw.from === 'gas') {
                // About 3.5 kWh of hot water heat per person a day, more in winter.
                const people = hw.people || 3;
                for (let d = 0; d < year.days; d++) {
                    const month = parseInt(year.dates[d].substring(5, 7), 10);
                    const season = 1 + 0.25 * Math.cos((month - 7) * Math.PI / 6);
                    kwh.hotWater += place(daySlots(d, win[0], win[1]), (people * 3.5 * season) / cop, 0);
                }
                const gas = o.gas || {};
                const mj = gas.hotWaterMJ != null ? gas.hotWaterMJ : people * 3.5 * 365 * 3.6 / 0.75;
                const gasRate = gas.centsPerMJ != null && Number.isFinite(gas.centsPerMJ) ? Math.max(0, gas.centsPerMJ) : 4.5;
                gasSaving += mj * gasRate / 100;
            }
        }

        const gas = o.gas || {};
        const gasRate = gas.centsPerMJ != null && Number.isFinite(gas.centsPerMJ) ? Math.max(0, gas.centsPerMJ) : 4.5;
        if (gas.heatingMJ > 0) {
            // Gas heater ~75 % efficient; reverse-cycle air conditioning COP ~4. Mornings and evenings.
            const total = gas.heatingMJ * 0.75 / 3.6 / 4;
            const weights = year.dates.map((date) => HEATING_MONTHS[parseInt(date.substring(5, 7), 10)]);
            const sumW = weights.reduce((s, x) => s + x, 0) || 1;
            for (let d = 0; d < year.days; d++) {
                const day = total * weights[d] / sumW;
                if (!(day > 0)) continue;
                kwh.heating += place(daySlots(d, 6, 9), day * 0.4, 0) + place(daySlots(d, 17, 23), day * 0.6, 0);
            }
            gasSaving += gas.heatingMJ * gasRate / 100;
        }
        if (gas.cooking) {
            const mj = gas.cookingMJ || 1500;
            const daily = mj * 0.4 / 3.6 / 0.85 / 365; // gas hob ~40 %, induction ~85 %
            for (let d = 0; d < year.days; d++) kwh.cooking += place(daySlots(d, 17, 19), daily, 0);
            gasSaving += mj * gasRate / 100;
        }
        if (gas.allGone) gasSaving += (gas.supplyCentsPerDay != null ? gas.supplyCentsPerDay : 80) * 365 / 100;
        return { extra, clScale, kwh, gasSaving, evShortfall, hwSkippedNoCl };
    };

    // ---------- Battery ----------

    /**
     * Prices a battery sees under a plan: buy and sell (c/kWh, sell = what an export earns), the
     * daily caps of free and feed-in windows, and the monthly demand window (with its true
     * marginal c/kWh cost of raising the month's peak). The battery never charges from the grid
     * inside a demand window.
     */
    Amber.plannerBatteryPrices = function (year, plan, card, model) {
        const n = year.n;
        const p = {
            buy: new Float64Array(n), sell: new Float64Array(n), shadow: new Float64Array(n),
            noGrid: new Uint8Array(n), demandSlot: new Uint8Array(n), demandMarginal: new Float64Array(n),
            monthOf: new Int16Array(year.days), monthDays: null
        };
        const months = monthsOf(year);
        p.monthDays = Int16Array.from(months.map((m) => m.endDay - m.startDay + 1));
        months.forEach((m, mi) => {
            for (let d = m.startDay; d <= m.endDay; d++) p.monthOf[d] = mi;
        });
        if (plan.amber) {
            const t = model && model.tariff ? model.tariff : null;
            const exRate = t ? (t.chargeExGst != null ? t.chargeExGst : (t.chargeIncGst || 0) / 1.1) : 0;
            const chargeRate = t ? (t.chargeIncGst != null ? t.chargeIncGst : exRate * 1.1) : 0;
            const midday = t && model.midday ? model.midday : null;
            const df = !t && year.dailyExportFree ? year.dailyExportFree : null;
            for (let i = 0; i < n; i++) {
                p.buy[i] = year.amberImp[i];
                // True underlying wholesale credit before the monthly BEL settlement (Ausgrid EA029
                // embeds exRate in amberExp during midday, then refunds it on the bill up to BEL).
                p.sell[i] = -year.amberExp[i] + (midday && midday[i] ? exRate : 0) + (df ? df.band[i] : 0);
            }
            if (midday && chargeRate > 0) {
                p.exportTariff = { midday, belKwhPerDay: t.belKwhPerDay || 0, chargeRate };
            } else if (df) {
                p.dailyExportFree = df;
            }
            p.curtailNegative = true;
            p.wholesale = true;
            months.forEach((m) => {
                const rate = Amber.demandCentsFor(model.rates, m.key);
                const c = rate != null ? rate : Amber.DEFAULT_AMBER_DEMAND_CENTS;
                const marginal = c * 2 * (m.endDay - m.startDay + 1);
                for (let i = m.startDay * SLOTS; i < (m.endDay + 1) * SLOTS; i++) {
                    if (year.demandFlag[i]) {
                        p.demandSlot[i] = 1;
                        p.demandMarginal[i] = marginal;
                        p.noGrid[i] = 1;
                    }
                }
            });
            return p;
        }
        p.buy.set(card.imp);
        p.sell.set(card.exp);
        p.flatTariff = card.plan.rateType === 'flat' && !(card.plan.feedInWindows || []).length && !card.demandSlot;
        if (card.day) p.day = card.day;
        if (card.dayFeedInScale != null) p.dayFeedInScale = card.dayFeedInScale;
        if (card.dayMask) p.dayMask = card.dayMask;
        if (card.free) { p.free = card.free; p.alt = card.alt; p.freeCap = card.freeCap; }
        if (card.expWin) { p.expWin = card.expWin; p.expWindows = card.expWindows; }
        if (card.demandSlot) {
            months.forEach((m) => {
                const marginal = card.demandRate * 2 * (card.demandDays[m.key] || 0);
                for (let i = m.startDay * SLOTS; i < (m.endDay + 1) * SLOTS; i++) {
                    if (card.demandSlot[i]) {
                        p.demandSlot[i] = 1;
                        p.demandMarginal[i] = marginal;
                        p.noGrid[i] = 1;
                    }
                }
            });
        }
        return p;
    };

    function pickValues(values, max) {
        const sorted = Array.from(new Set(values.filter((v) => Number.isFinite(v)))).sort((a, b) => a - b);
        if (sorted.length <= max) return sorted;
        const out = [];
        for (let q = 0; q < max; q++) out.push(sorted[Math.round((q * (sorted.length - 1)) / (max - 1))]);
        return Array.from(new Set(out));
    }

    /**
     * Run a battery through the year under one plan's prices, half hour by half hour.
     * battery: { kwh (usable), kw (charge/discharge power), rte (round trip, 0–1), wear (c/kWh discharged),
     *   foresight ('realistic' | 'optimal' | 'tou', default 'realistic') }.
     *
     * In 'optimal' and 'realistic' modes, each day solves an exact continuous 1D convex slope-tracking
     * dynamic program (with intra-slot solar->load pairing for partly-cloudy half hours, monthly
     * water-filled demand peak-shaving across independent split windows, and BEL-aware two-way export
     * curtailment). Plans with daily free/feed-in caps try the exact DP first and fall back to the
     * cap-aware threshold search only on days where a daily cap actually binds. 'realistic' uses a
     * 6-hour rolling lookahead, light 90-minute smoothing on volatile wholesale prices, spike dampening
     * above 60 c/kWh, 85% spike export power, and an 8% forecast-error SoC margin.
     */
    Amber.simulateBattery = function (year, flows, prices, battery) {
        const B = battery && battery.kwh > 0 ? battery.kwh : 0;
        const imp = Float64Array.from(flows.imp);
        const exp = Float64Array.from(flows.exp);
        const out = { imp, exp, charged: 0, gridCharged: 0, discharged: 0, exported: 0, curtailed: 0, limited: 0, cycles: 0 };
        const spare = flows.expRaw || flows.exp;
        if (!B) return out;
        const rte = battery.rte || 0.9;
        const eta = Math.sqrt(rte);
        const P = Math.max(0.1, battery.kw || B * 0.4) * 0.5;
        const wear = battery.wear != null ? battery.wear : 2;
        const foresight = battery.foresight || 'realistic';
        const cap = flows.expCap;
        const buy = prices.buy;
        const sell = prices.sell;
        const shadow = prices.shadow;
        const expTariff = prices.exportTariff || null;
        const dailyFree = !expTariff && prices.dailyExportFree ? prices.dailyExportFree : null;
        // Pure flat tariffs (constant buy/sell, no demand/caps/two-way export) are causally
        // optimal under greedy solar self-consumption — no price forecast error margin needed
        // (and dayFeedInScale must not falsely turn a flat plan into a time-varying one).
        let isFlat;
        if (prices.flatTariff != null) {
            isFlat = !!prices.flatTariff;
        } else {
            isFlat = !prices.free && !prices.expWin && !expTariff && !dailyFree;
            if (isFlat && foresight === 'realistic') {
                const unscaleSell = (idx) => (prices.dayFeedInScale && prices.dayMask && prices.dayMask[idx] && sell[idx] > 0
                    ? sell[idx] / prices.dayFeedInScale : sell[idx]);
                const b0 = buy[0];
                const s0 = unscaleSell(0);
                for (let i = 0; i < year.n; i++) {
                    if (Math.abs(buy[i] - b0) > 1e-6 || Math.abs(unscaleSell(i) - s0) > 1e-6 || (prices.demandSlot && prices.demandSlot[i])) {
                        isFlat = false;
                        break;
                    }
                }
            }
        }
        const reserve = foresight === 'realistic' && !isFlat ? B * 0.08 : 0;
        const bCapAll = Math.max(0, B - reserve);
        let E = 0;
        let capDay = -1;
        let capFreeUsed = 0;
        const capWinUsed = [0, 0, 0, 0, 0, 0, 0, 0];
        let curMonth = -1;
        let monthPeak = 0;
        let monthMiddayExp = 0;
        let monthBel = Infinity;
        let monthOverBelExpected = false;

        // In 'realistic' mode, lightly smooth volatile wholesale forecasts (90-min bilateral
        // moving average blended 30% with ±15 c/kWh neighbour clamp) while keeping fixed/TOU exact.
        let isWholesale = !!prices.wholesale;
        if (!isWholesale && foresight === 'realistic') {
            const seen = new Set();
            for (let i = 0; i < Math.min(year.n, SLOTS * 3) && seen.size <= 6; i++) {
                seen.add(Math.round(buy[i] * 100));
            }
            isWholesale = seen.size > 6;
        }
        let fcBuy = null;
        let fcSell = null;
        if (foresight === 'realistic' && isWholesale) {
            const n = year.n;
            fcBuy = new Float64Array(n);
            fcSell = new Float64Array(n);
            const clampNb = (v, ref) => Math.max(ref - 15, Math.min(ref + 15, v));
            for (let i = 0; i < n; i++) {
                const lo = i > 0 ? i - 1 : 0;
                const hi = i + 1 < n ? i + 1 : n - 1;
                const bAvg = (clampNb(buy[lo], buy[i]) + buy[i] + clampNb(buy[hi], buy[i])) / 3;
                const sAvg = (clampNb(sell[lo], sell[i]) + sell[i] + clampNb(sell[hi], sell[i])) / 3;
                fcBuy[i] = 0.7 * buy[i] + 0.3 * bAvg;
                fcSell[i] = 0.7 * sell[i] + 0.3 * sAvg;
            }
        }

        function percBuy(v) {
            return foresight === 'realistic' && v > 60 ? 60 + (v - 60) * 0.75 : v;
        }
        function percSell(v) {
            if (foresight === 'tou') return -Infinity;
            return foresight === 'realistic' && v > 60 ? 60 + (v - 60) * 0.65 : v;
        }
        function percSellOpp(v) {
            if (prices.curtailNegative && v < 0) return 0;
            return foresight === 'realistic' && v > 60 ? 60 + (v - 60) * 0.65 : v;
        }
        function evalSell(v) {
            return foresight === 'realistic' && v > 60 ? 60 + (v - 60) * 0.65 : v;
        }

        function terminalValue(d) {
            const day = d + 1 < year.days ? d + 1 : d;
            let refill = Infinity;
            let best = 0;
            for (let i = day * SLOTS; i < (day + 1) * SLOTS; i++) {
                const bSrc = fcBuy ? fcBuy[i] : buy[i];
                const sSrc = fcSell ? fcSell[i] : sell[i];
                const bVal = percBuy(bSrc + shadow[i]);
                if (!prices.noGrid[i]) refill = Math.min(refill, percBuy(bSrc) / eta);
                if (spare[i] > 0) {
                    if (cap && spare[i] > cap[i]) refill = Math.min(refill, 0);
                    else refill = Math.min(refill, percSellOpp(sSrc) / eta);
                }
                best = Math.max(best, (bVal - wear) * eta);
                if (foresight !== 'tou') best = Math.max(best, (evalSell(sSrc) - wear) * eta);
            }
            if (!Number.isFinite(refill)) refill = best;
            return Math.min(refill, best);
        }

        // Lowest flat demand-window peak >= floorPeak achievable today with the battery's usable
        // energy. Contiguous demand runs separated by >= 2 hours (4 slots) are water-filled
        // independently so split morning/evening demand tariffs don't pool into one battery budget.
        function waterFillPeak(d, floorPeak) {
            let maxMarginal = 0;
            const runs = [];
            let cur = null;
            let gap = 0;
            for (let i = d * SLOTS; i < (d + 1) * SLOTS; i++) {
                if (prices.demandSlot && prices.demandSlot[i]) {
                    const dm = prices.demandMarginal ? prices.demandMarginal[i] : 0;
                    if (dm > maxMarginal) maxMarginal = dm;
                    if (!cur || gap >= 4) { cur = []; runs.push(cur); }
                    gap = 0;
                    if (flows.imp[i] > floorPeak) cur.push(i);
                } else if (cur) {
                    gap += 1;
                }
            }
            if (!(maxMarginal > 0)) return { targetPeak: Infinity, demandWeight: 0 };
            const availCap = Math.max(0, B - reserve) * eta;
            let bestTarget = floorPeak;
            let anyAbove = false;
            for (let r = 0; r < runs.length; r++) {
                const dSlots = runs[r];
                if (!dSlots.length) continue;
                anyAbove = true;
                let maxImp = floorPeak;
                let minPoss = floorPeak;
                for (let j = 0; j < dSlots.length; j++) {
                    const v = flows.imp[dSlots[j]];
                    if (v > maxImp) maxImp = v;
                    if (v - P > minPoss) minPoss = v - P;
                }
                let lo = minPoss;
                let hi = maxImp;
                if (lo < hi) {
                    for (let step = 0; step < 16; step++) {
                        const mid = (lo + hi) / 2;
                        let needE = 0;
                        for (let j = 0; j < dSlots.length; j++) {
                            const diff = flows.imp[dSlots[j]] - mid;
                            if (diff > 0) needE += diff;
                        }
                        if (needE <= availCap) hi = mid; else lo = mid;
                    }
                }
                if (hi > bestTarget) bestTarget = hi;
            }
            return anyAbove ? { targetPeak: bestTarget, demandWeight: maxMarginal } : { targetPeak: Infinity, demandWeight: 0 };
        }

        // One day under thresholds (θ, φ). commit = write flows and advance cap/month state.
        // Uses the same [0, bCapAll] usable SoC coordinate as runDayDp so capped-plan fallback is exact.
        function runDay(d, E0, theta, phi, vEnd, commit, targetPeak, floorPeak, demandWeight) {
            let e = Math.min(E0, bCapAll);
            let cost = 0;
            let curDay = capDay;
            let freeUsed = capFreeUsed;
            const winUsed = capWinUsed.slice();
            let dayPeak = floorPeak;
            let midExp = monthMiddayExp;
            let dayFreeExp = 0;
            const dayStart = d * SLOTS;
            let dayOverFreeExpected = false;
            if (dailyFree) {
                let dayFreeSolar = 0;
                for (let i = dayStart; i < dayStart + SLOTS; i++) {
                    if (dailyFree.band[i] > 0 && spare[i] > 0 && sell[i] >= dailyFree.band[i]) dayFreeSolar += cap ? Math.min(spare[i], cap[i]) : spare[i];
                }
                dayOverFreeExpected = Math.max(0, dayFreeSolar - bCapAll / eta) > dailyFree.freeKwhPerDay + 1e-6;
            }
            for (let i = dayStart; i < dayStart + SLOTS; i++) {
                const slot = i - dayStart;
                if (prices.day) {
                    if (prices.day[i] !== curDay) {
                        curDay = prices.day[i];
                        freeUsed = 0;
                        winUsed.fill(0);
                    }
                } else if (slot === 0) {
                    freeUsed = 0;
                    winUsed.fill(0);
                }
                let im = flows.imp[i];
                let ex = spare[i];
                const hasFree = !!(prices.free && prices.free[i]);
                const freeLeft = hasFree ? Math.max(0, prices.freeCap - freeUsed) : 0;
                const bBase = buy[i] + shadow[i];
                const bAlt = hasFree ? prices.alt[i] + shadow[i] : bBase;
                let w = -1;
                const isMiddayTariff = !!(expTariff && expTariff.midday[i]);
                const isDailyFreeSlot = !!(dailyFree && dailyFree.band[i] > 0);
                let middayFee = 0;
                if (isMiddayTariff && (monthOverBelExpected || midExp >= monthBel)) middayFee = expTariff.chargeRate;
                else if (isDailyFreeSlot && (dayOverFreeExpected || dayFreeExp >= dailyFree.freeKwhPerDay)) middayFee = dailyFree.band[i];
                let sIn = sell[i] - middayFee;
                let sOver = sIn;
                let winLeft = Infinity;
                if (prices.expWin && prices.expWin[i] >= 0) {
                    w = prices.expWin[i];
                    const win = prices.expWindows[w];
                    const inDay = prices.dayMask ? prices.dayMask[i] : (slot >= DAY_FROM && slot < DAY_TO);
                    const scale = prices.dayFeedInScale != null && inDay ? prices.dayFeedInScale : 1;
                    sIn = win.rate > 0 ? win.rate * scale : win.rate;
                    sOver = win.over > 0 ? win.over * scale : win.over;
                    winLeft = Math.max(0, win.cap - winUsed[w]);
                }
                const bBaseP = percBuy((fcBuy ? fcBuy[i] : buy[i]) + shadow[i]);
                const bAltP = percBuy(bAlt);
                const sInFc = w >= 0 ? sIn : (fcSell ? fcSell[i] : sell[i]) - middayFee;
                const sInP = percSell(sInFc);
                const sOverP = percSell(w >= 0 ? sOver : sInFc);
                const sInOpp = percSellOpp(sInFc);
                const sOverOpp = percSellOpp(w >= 0 ? sOver : sInFc);

                // Charging and discharging share the power limit (a half hour can hold both).
                let power = P;
                let toLoad = 0;
                let toGrid = 0;
                let chg = 0;
                let grid = 0;
                let curtail = 0;

                // 1a. Demand peak-shaving priority above the water-filled target peak.
                if (demandWeight > 0 && prices.demandSlot && prices.demandSlot[i] && im > targetPeak) {
                    const bDem = (hasFree && im > freeLeft ? bAltP : bBaseP) + demandWeight;
                    if (bDem >= theta && e > 0 && power > 0) {
                        const d1 = Math.min(im - targetPeak, e * eta, power);
                        toLoad += d1;
                        im -= d1;
                        power -= d1;
                        e -= d1 / eta;
                    }
                }
                // 1b. Cover over-cap load in a free window if its over-cap rate exceeds θ.
                if (hasFree && im > freeLeft && bAltP >= theta && power > 0 && e > 0) {
                    const d2 = Math.min(im - freeLeft, e * eta, power);
                    toLoad += d2;
                    im -= d2;
                    power -= d2;
                    e -= d2 / eta;
                }
                // 1c. Cover remaining load if buy price >= θ.
                if (im > 0 && bBaseP >= theta && power > 0 && e > 0) {
                    const d3 = Math.min(im, e * eta, power);
                    toLoad += d3;
                    im -= d3;
                    power -= d3;
                    e -= d3 / eta;
                }
                // 2. Export to grid when sell >= θ (respecting export cap, FiT cap, and net-metering:
                //    never simultaneously import and export in the same half hour).
                if (power > 0 && e > 0) {
                    const maxP = foresight === 'realistic' && Math.max(sIn, sOver) > 60 ? power * 0.85 : power;
                    const capRoom = cap ? Math.max(0, cap[i] - ex) : Infinity;
                    const winForGrid = w >= 0 ? Math.max(0, winLeft - ex) : Infinity;
                    const wantGrid = sOverP >= theta
                        ? Math.min(maxP, capRoom)
                        : (sInP >= theta ? Math.min(maxP, capRoom, winForGrid) : 0);
                    if (wantGrid > 0) {
                        if (im <= 1e-9) {
                            toGrid = Math.min(e * eta, wantGrid);
                            ex += toGrid;
                            power -= toGrid;
                            e -= toGrid / eta;
                        } else if (e * eta > im && maxP > im) {
                            const extraG = Math.min(e * eta - im, maxP - im, wantGrid);
                            const sellRef = sOverP >= theta ? sOverP : sInP;
                            if (extraG > 1e-9 && (bBaseP * im + sellRef * extraG) / (im + extraG) >= theta) {
                                toLoad += im;
                                power -= im;
                                e -= im / eta;
                                im = 0;
                                toGrid = extraG;
                                ex += toGrid;
                                power -= toGrid;
                                e -= toGrid / eta;
                            }
                        }
                    }
                }
                // 3. When both buy and sell are negative (and curtailment is available), curtail
                //    solar so grid charging can earn money instead of storing 0-value solar.
                if (prices.curtailNegative && sIn < 0 && sOver < 0 && ex > 0 && !toLoad && !toGrid && !prices.noGrid[i] && bBaseP < 0 && bBaseP <= phi) {
                    curtail += ex;
                    ex = 0;
                }
                // 4a. Power over the export limit would be thrown away: store it whatever the price.
                if (cap && ex > cap[i] && !toLoad && !toGrid && power > 0) {
                    const freeS = Math.min(ex - cap[i], power, (bCapAll - e) / eta);
                    chg += freeS;
                    ex -= freeS;
                    power -= freeS;
                    e += freeS * eta;
                }
                // 4b. Store solar above a feed-in window's cap if its over-cap rate < θ·RTE.
                if (w >= 0 && ex > winLeft && !toGrid && sOverOpp < theta * rte && power > 0) {
                    const overS = Math.min(ex - winLeft, power, (bCapAll - e) / eta);
                    chg += overS;
                    ex -= overS;
                    power -= overS;
                    e += overS * eta;
                }
                // 4c. Store remaining solar if its export value < θ·RTE.
                if (ex > 0 && !toGrid && sInOpp < theta * rte && power > 0) {
                    const more = Math.min(ex, power, (bCapAll - e) / eta);
                    chg += more;
                    ex -= more;
                    power -= more;
                    e += more * eta;
                }
                let limited = 0;
                if (cap && ex > cap[i]) { limited = ex - cap[i]; ex = cap[i]; }
                // 5. Charge from the grid when buy <= φ (never while exporting, and clamped to
                //    remaining free-window headroom if the over-cap rate exceeds φ).
                if (ex <= 1e-9 && !toLoad && !toGrid && !prices.noGrid[i] && power > 0) {
                    const roomE = Math.min(power, (bCapAll - e) / eta);
                    if (hasFree) {
                        const freeForGrid = Math.max(0, freeLeft - im);
                        if (bAltP <= phi) grid = roomE;
                        else if (bBaseP <= phi) grid = Math.min(roomE, freeForGrid);
                    } else if (bBaseP <= phi) {
                        grid = roomE;
                    }
                    if (grid > 0) {
                        im += grid;
                        e += grid * eta;
                    }
                }
                const dis = toLoad + toGrid;
                // 6. Curtail remaining negative-priced exports when allowed (respecting EA029 BEL).
                if (prices.curtailNegative && ex > 0) {
                    if (w >= 0) {
                        const withinW = Math.min(ex, winLeft);
                        const overW = ex - withinW;
                        if (sOver < 0 && overW > 0) { curtail += overW; ex -= overW; }
                        if (sIn < 0 && withinW > 0) { curtail += withinW; ex -= withinW; }
                    } else if (sell[i] < 0) {
                        curtail += ex;
                        ex = 0;
                    } else if (isMiddayTariff && sell[i] < expTariff.chargeRate && (monthOverBelExpected || midExp + ex > monthBel)) {
                        const keepBel = monthOverBelExpected ? 0 : Math.max(0, monthBel - midExp);
                        curtail += ex - keepBel;
                        ex = keepBel;
                    } else if (isDailyFreeSlot && sell[i] < dailyFree.band[i] && (dayOverFreeExpected || dayFreeExp + ex > dailyFree.freeKwhPerDay)) {
                        const keepFree = dayOverFreeExpected ? 0 : Math.max(0, dailyFree.freeKwhPerDay - dayFreeExp);
                        curtail += ex - keepFree;
                        ex = keepFree;
                    }
                }
                if (isMiddayTariff) midExp += ex;
                if (isDailyFreeSlot) dayFreeExp += ex;
                if (demandWeight > 0 && prices.demandSlot && prices.demandSlot[i] && im > dayPeak) dayPeak = im;
                // Objective cost: in 'realistic' mode, threshold search scores against dampened
                // forecast prices rather than peeking at exact realized spikes.
                const bBaseC = commit ? bBase : bBaseP;
                const bAltC = commit ? bAlt : bAltP;
                const sInC = commit ? sIn : evalSell(sInFc);
                const sOverC = commit ? sOver : evalSell(w >= 0 ? sOver : sInFc);
                let impCost;
                if (hasFree) {
                    const withinF = Math.max(0, Math.min(im, freeLeft));
                    impCost = withinF * bBaseC + (im - withinF) * bAltC;
                    freeUsed += im;
                } else {
                    impCost = im * bBaseC;
                }
                let expRev;
                if (w >= 0) {
                    const withinW = Math.max(0, Math.min(ex, winLeft));
                    expRev = withinW * sInC + (ex - withinW) * sOverC;
                    winUsed[w] += ex;
                } else {
                    expRev = ex * sInC;
                }
                cost += impCost - expRev + wear * dis;
                if (commit) {
                    imp[i] = im;
                    exp[i] = ex;
                    out.charged += chg + grid;
                    out.gridCharged += grid;
                    out.discharged += dis;
                    out.exported += toGrid;
                    out.curtailed += curtail;
                    out.limited += limited;
                }
            }
            if (commit) {
                capDay = curDay;
                capFreeUsed = freeUsed;
                for (let j = 0; j < 8; j++) capWinUsed[j] = winUsed[j];
                monthPeak = dayPeak;
                monthMiddayExp = midExp;
                return e;
            }
            if (demandWeight > 0 && dayPeak > floorPeak) cost += (dayPeak - floorPeak) * demandWeight;
            return cost - vEnd * e;
        }

        // Exact continuous 1D convex dynamic program (slope-tracking) for 'optimal' and 'realistic'
        // foresight modes. Zero SoC quantization error, handles multi-tier TOU/EV, capped free/FiT
        // windows (when caps don't bind), and volatile wholesale prices identically, and pairs
        // sunny/cloudy sub-intervals when a single 30-min meter slot has both import and export.
        // Build convex marginal-cost segments for slot i:
        //   pairSol/pairDis: zero-SoC intra-slot solar->load pairing for partly-cloudy slots
        //   disSegs: ordered from u=0 leftward (highest discharge value first, total <= pRem/eta)
        //   chgSegs: ordered from u=0 rightward (cheapest charge cost first, total <= pRem*eta)
        //   curtailForGrid: true when negative solar should be curtailed to charge from negative grid
        function slotSegments(i, dem, targetPeak, demandWeight, isRealistic, middayFee, bCap) {
            let im0 = flows.imp[i];
            let ex0 = spare[i];
            const bRaw = buy[i] + shadow[i];
            const sRaw = sell[i] - middayFee;
            const bFc = (fcBuy ? fcBuy[i] : buy[i]) + shadow[i];
            const sFc = (fcSell ? fcSell[i] : sell[i]) - middayFee;
            const b = isRealistic ? percBuy(bFc) : bRaw;
            const s = isRealistic ? evalSell(sFc) : sRaw;
            const noG = prices.noGrid[i];
            const lim = cap ? cap[i] : Infinity;

            // Partly-cloudy 30-min meter slots can contain both import (cloudy mins) and export
            // (sunny mins). Pair them via the battery first (zero net SoC change) when profitable
            // so load discharge and solar charging don't conflict in the convex envelope.
            let pairSol = 0;
            let pairDis = 0;
            let pRem = P;
            if (im0 > 1e-9 && ex0 > 1e-9) {
                const bPairVal = (dem && im0 > targetPeak ? b + demandWeight : b) - wear;
                const clipped0 = ex0 > lim ? ex0 - lim : 0;
                const sUncut = prices.curtailNegative && sRaw < 0 ? 0 : s;
                const pairPool = bPairVal * rte > sUncut + 1e-9 ? ex0
                    : (clipped0 > 1e-9 && bPairVal * rte > 1e-9 ? clipped0 : 0);
                if (pairPool > 1e-9) {
                    pairSol = Math.min(pairPool, im0 / rte, pRem / (1 + rte), bCap / eta);
                    pairDis = pairSol * rte;
                    ex0 -= pairSol;
                    im0 -= pairDis;
                    pRem = Math.max(0, pRem - pairSol - pairDis);
                }
            }

            const disSegs = [];
            let disLeft = pRem / eta;
            let blendedDis = false;
            let unblendedDis = null;
            let blendDisS = 0;

            // Discharge segments (u < 0): demand excess -> load -> grid export.
            const disB = (b - wear) * eta;
            const disS = (s - wear) * eta;
            const excess = dem && im0 > targetPeak ? im0 - targetPeak : 0;
            if (excess > 1e-9 && disLeft > 1e-9) {
                const w1 = Math.min(disLeft, excess / eta);
                disSegs.push({ s: (b + demandWeight - wear) * eta, w: w1 });
                disLeft -= w1;
            }
            const restLoad = im0 - excess;
            if (restLoad > 1e-9 && disLeft > 1e-9) {
                const w2 = Math.min(disLeft, restLoad / eta);
                disSegs.push({ s: disB, w: w2 });
                disLeft -= w2;
            }
            const expMaxP = isRealistic && sRaw > 60 ? pRem * 0.85 : pRem;
            const disGridLeft = Math.min(disLeft, Math.max(0, expMaxP - (excess + restLoad)) / eta);
            const expRoom = Math.max(0, lim - ex0);
            if (expRoom > 1e-9 && disGridLeft > 1e-9) {
                const w3 = Math.min(disGridLeft, expRoom / eta);
                if (disSegs.length && disS > disSegs[disSegs.length - 1].s) {
                    // Rare sell > buy with existing load: blend into convex envelope (net-meter rule)
                    // and keep unblended load segments to guard partial discharge below continuation value.
                    blendedDis = true;
                    unblendedDis = disSegs.map((seg) => ({ s: seg.s, w: seg.w }));
                    blendDisS = disS;
                    let totW = w3;
                    let totVal = disS * w3;
                    while (disSegs.length && totVal / totW > disSegs[disSegs.length - 1].s) {
                        const prev = disSegs.pop();
                        totW += prev.w;
                        totVal += prev.s * prev.w;
                    }
                    disSegs.push({ s: totVal / totW, w: totW });
                } else {
                    disSegs.push({ s: disS, w: w3 });
                }
            }

            // Charge segments (u > 0): clipped/curtailed solar -> exportable solar -> grid.
            const chgSegs = [];
            const rawChg = [];
            let chgLeft = pRem * eta;
            let blendedChg = false;
            let unblendedChg = null;
            let blendChgS = 0;
            const pushChgSeg = (slope, w) => {
                if (w <= 1e-9) return;
                if (chgSegs.length && slope < chgSegs[chgSegs.length - 1].s) {
                    if (!blendedChg) {
                        blendedChg = true;
                        unblendedChg = rawChg.map((seg) => ({ s: seg.s, w: seg.w }));
                    }
                    blendChgS = slope;
                    let totW = w;
                    let totVal = slope * w;
                    while (chgSegs.length && totVal / totW < chgSegs[chgSegs.length - 1].s) {
                        const prev = chgSegs.pop();
                        totW += prev.w;
                        totVal += prev.s * prev.w;
                    }
                    chgSegs.push({ s: totVal / totW, w: totW });
                } else {
                    chgSegs.push({ s: slope, w });
                }
                rawChg.push({ s: slope, w });
            };
            const curtailForGrid = !!(prices.curtailNegative && sRaw < 0 && bRaw < 0 && !noG && ex0 > 0);
            if (curtailForGrid && chgLeft > 1e-9) {
                pushChgSeg(b / eta, chgLeft);
            } else {
                const clipped = ex0 > lim ? ex0 - lim : 0;
                const expSolar = ex0 - clipped;
                if (clipped > 1e-9 && chgLeft > 1e-9) {
                    const w1 = Math.min(chgLeft, clipped * eta);
                    pushChgSeg(0, w1);
                    chgLeft -= w1;
                }
                if (expSolar > 1e-9 && chgLeft > 1e-9) {
                    const solSlope = prices.curtailNegative && sRaw < 0 ? 0 : s / eta;
                    const w2 = Math.min(chgLeft, expSolar * eta);
                    pushChgSeg(solSlope, w2);
                    chgLeft -= w2;
                }
                if (!noG && chgLeft > 1e-9) {
                    pushChgSeg(b / eta, chgLeft);
                }
            }
            // Ensure discharge slope <= charge slope at u=0 (convexity).
            if (disSegs.length && chgSegs.length && disSegs[0].s > chgSegs[0].s) {
                const capS = chgSegs[0].s;
                for (let k = 0; k < disSegs.length; k++) if (disSegs[k].s > capS) disSegs[k].s = capS;
            }
            return { disSegs, chgSegs, curtailForGrid, pairSol, pairDis, blendedDis, unblendedDis, blendDisS, blendedChg, unblendedChg, rawChg: blendedChg ? rawChg : null, blendChgS };
        }

        // Merge two ascending-slope segment lists and clip to [skipLeft, skipLeft + bCap].
        function convolveAndClip(vSegs, tSegs, skipLeft, bCap) {
            const outSegs = [];
            let a = 0;
            let c = 0;
            let pos = 0;
            const endPos = skipLeft + bCap;
            while ((a < vSegs.length || c < tSegs.length) && pos < endPos - 1e-12) {
                let seg;
                if (c >= tSegs.length || (a < vSegs.length && vSegs[a].s <= tSegs[c].s)) {
                    seg = vSegs[a++];
                } else {
                    seg = tSegs[c++];
                }
                const nextPos = pos + seg.w;
                if (nextPos > skipLeft + 1e-12) {
                    const lo = Math.max(pos, skipLeft);
                    const hi = Math.min(nextPos, endPos);
                    const w = hi - lo;
                    if (w > 1e-12) {
                        const last = outSegs[outSegs.length - 1];
                        if (last && Math.abs(last.s - seg.s) < 1e-9) last.w += w;
                        else outSegs.push({ s: seg.s, w });
                    }
                }
                pos = nextPos;
            }
            return outSegs;
        }

        // Optimal continuous energy change u at state e0 given V'_{t+1} (vSegs on [0, bCap]).
        function optimalDeltaE(e0, vSegs, disSegs, chgSegs, bCap) {
            let idx = 0;
            let acc = 0;
            while (idx + 1 < vSegs.length && acc + vSegs[idx].w <= e0 + 1e-12) {
                acc += vSegs[idx].w;
                idx += 1;
            }
            // Try charging (walking rightward in vSegs from e0).
            let pos = e0;
            let vi = idx;
            let vEndPos = acc + (vSegs[vi] ? vSegs[vi].w : 0);
            let u = 0;
            for (let k = 0; k < chgSegs.length && vi < vSegs.length; k++) {
                let rem = chgSegs[k].w;
                const costS = chgSegs[k].s;
                while (rem > 1e-12 && vi < vSegs.length) {
                    const vLeft = vEndPos - pos;
                    if (vLeft <= 1e-12) {
                        vi += 1;
                        if (vi < vSegs.length) vEndPos += vSegs[vi].w;
                        continue;
                    }
                    if (costS >= -vSegs[vi].s - 1e-9) break;
                    const take = Math.min(rem, vLeft);
                    u += take;
                    pos += take;
                    rem -= take;
                }
                if (vi < vSegs.length && costS >= -vSegs[vi].s - 1e-9) break;
            }
            if (u > 1e-12) return Math.min(u, bCap - e0);

            // Try discharging (walking leftward in vSegs from e0).
            pos = e0;
            vi = idx;
            let vStartPos = acc;
            if (pos - vStartPos <= 1e-12 && vi > 0) {
                vi -= 1;
                vStartPos -= vSegs[vi].w;
            }
            for (let k = 0; k < disSegs.length && vi >= 0; k++) {
                let rem = disSegs[k].w;
                const earnS = disSegs[k].s;
                while (rem > 1e-12 && vi >= 0) {
                    const vLeft = pos - vStartPos;
                    if (vLeft <= 1e-12) {
                        vi -= 1;
                        if (vi >= 0) vStartPos -= vSegs[vi].w;
                        continue;
                    }
                    if (earnS <= -vSegs[vi].s + 1e-9) break;
                    const take = Math.min(rem, vLeft);
                    u -= take;
                    pos -= take;
                    rem -= take;
                }
                if (vi >= 0 && earnS <= -vSegs[vi].s + 1e-9) break;
            }
            return Math.max(u, -e0);
        }

        // Integral of -V'_{t+1}(x) over [lo, hi] (continuation value of energy between lo and hi).
        function vValueRange(vSegs, lo, hi) {
            if (hi <= lo + 1e-12) return 0;
            let pos = 0;
            let sumV = 0;
            for (let k = 0; k < vSegs.length && pos < hi - 1e-12; k++) {
                const nextPos = pos + vSegs[k].w;
                if (nextPos > lo + 1e-12) {
                    const a = Math.max(pos, lo);
                    const b = Math.min(nextPos, hi);
                    if (b > a) sumV += (b - a) * (-vSegs[k].s);
                }
                pos = nextPos;
            }
            return sumV;
        }

        // Exact piecewise payoff/cost of traversing `amt >= 0` across `segsList`, then `tailS`.
        function segIntegral(segsList, amt, tailS) {
            let rem = amt;
            let total = 0;
            for (let k = 0; k < segsList.length && rem > 1e-12; k++) {
                const take = Math.min(rem, segsList[k].w);
                total += take * segsList[k].s;
                rem -= take;
            }
            if (rem > 1e-12) total += rem * tailS;
            return total;
        }

        function runDayDp(d, E0, vEnd, targetPeak, floorPeak, demandWeight, isRealistic, checkCaps) {
            const bCap = bCapAll;
            const lookahead = isRealistic ? 12 : 28;
            const dayStart = d * SLOTS;
            const horizon = Math.min(year.n - dayStart, SLOTS + lookahead);
            const endV = dayStart + horizon >= year.n ? 0 : vEnd;
            let vSegs = [{ s: -endV, w: bCap }];
            const savedV = new Array(SLOTS);
            const savedSegs = new Array(SLOTS);
            const overBelNow = monthOverBelExpected || monthMiddayExp >= monthBel;
            const dailyFreeExpected = (dayIdx) => {
                if (!dailyFree || dayIdx >= year.days) return false;
                let dayFreeSolar = 0;
                const lo = dayIdx * SLOTS;
                for (let idxS = lo; idxS < lo + SLOTS; idxS++) {
                    if (dailyFree.band[idxS] > 0 && spare[idxS] > 0 && sell[idxS] >= dailyFree.band[idxS]) dayFreeSolar += cap ? Math.min(spare[idxS], cap[idxS]) : spare[idxS];
                }
                return Math.max(0, dayFreeSolar - bCap / eta) > dailyFree.freeKwhPerDay + 1e-6;
            };
            const dayOverFreeExpected = dailyFreeExpected(d);
            const nextOverFreeExpected = dailyFreeExpected(d + 1);
            for (let slot = horizon - 1; slot >= 0; slot--) {
                const i = dayStart + slot;
                const dem = slot < SLOTS && demandWeight > 0 && prices.demandSlot && prices.demandSlot[i];
                let middayFee = 0;
                if (expTariff && expTariff.midday[i] && overBelNow) middayFee = expTariff.chargeRate;
                else if (dailyFree && dailyFree.band[i] > 0 && (slot < SLOTS ? dayOverFreeExpected : nextOverFreeExpected)) middayFee = dailyFree.band[i];
                const segs = slotSegments(i, dem, targetPeak, demandWeight, isRealistic, middayFee, bCap);
                if (slot < SLOTS) {
                    savedV[slot] = vSegs;
                    savedSegs[slot] = segs;
                }
                // Build tSegs for g(-v) in ascending slope order:
                //   chgSegs reversed with negated slopes (most negative first), then disSegs with negated slopes.
                const tSegs = [];
                let uMax = 0;
                for (let k = segs.chgSegs.length - 1; k >= 0; k--) {
                    tSegs.push({ s: -segs.chgSegs[k].s, w: segs.chgSegs[k].w });
                    uMax += segs.chgSegs[k].w;
                }
                for (let k = 0; k < segs.disSegs.length; k++) {
                    tSegs.push({ s: -segs.disSegs[k].s, w: segs.disSegs[k].w });
                }
                vSegs = convolveAndClip(vSegs, tSegs, uMax, bCap);
            }

            let e = Math.min(E0, bCap);
            let dayPeak = floorPeak;
            let midExp = monthMiddayExp;
            let dayFreeExp = 0;
            let curDay = capDay;
            let freeUsed = capFreeUsed;
            const winUsed = checkCaps ? capWinUsed.slice() : null;
            const dayIm = checkCaps ? new Float64Array(SLOTS) : null;
            const dayEx = checkCaps ? new Float64Array(SLOTS) : null;
            let dChg = 0;
            let dGrid = 0;
            let dDis = 0;
            let dToGrid = 0;
            let dCurtail = 0;
            let dLimited = 0;
            for (let slot = 0; slot < SLOTS; slot++) {
                const i = dayStart + slot;
                if (checkCaps) {
                    if (prices.day) {
                        if (prices.day[i] !== curDay) {
                            curDay = prices.day[i];
                            freeUsed = 0;
                            winUsed.fill(0);
                        }
                    } else if (slot === 0) {
                        freeUsed = 0;
                        winUsed.fill(0);
                    }
                }
                const segs = savedSegs[slot];
                const eBefore = e;
                let u = optimalDeltaE(e, savedV[slot], segs.disSegs, segs.chgSegs, bCap);
                // Guard rare non-convex blended segments (sell > buy with load, or buy < sell with
                // solar): compare exact realized net gain of u vs unblended-only u0 so partial
                // blends (including ones that barely clear load/solar) never execute at a net loss.
                if (segs.blendedDis && u < -1e-12) {
                    const u0 = optimalDeltaE(eBefore, savedV[slot], segs.unblendedDis, [], bCap);
                    const gainU = segIntegral(segs.unblendedDis, -u, segs.blendDisS) - vValueRange(savedV[slot], eBefore + u, eBefore);
                    const gain0 = segIntegral(segs.unblendedDis, -u0, segs.blendDisS) - vValueRange(savedV[slot], eBefore + u0, eBefore);
                    if (gainU < gain0 - 1e-9) u = u0;
                } else if (segs.blendedChg && u > 1e-12) {
                    const u0 = optimalDeltaE(eBefore, savedV[slot], [], segs.unblendedChg, bCap);
                    const costSegs = segs.rawChg || segs.unblendedChg;
                    const gainU = vValueRange(savedV[slot], eBefore, eBefore + u) - segIntegral(costSegs, u, segs.blendChgS);
                    const gain0 = vValueRange(savedV[slot], eBefore, eBefore + u0) - segIntegral(costSegs, u0, segs.blendChgS);
                    if (gainU < gain0 - 1e-9) u = u0;
                }
                e = Math.max(0, Math.min(bCap, e + u));
                let im = flows.imp[i] - segs.pairDis;
                let ex = spare[i] - segs.pairSol;
                const isMiddayTariff = !!(expTariff && expTariff.midday[i]);
                const isDailyFreeSlot = !!(dailyFree && dailyFree.band[i] > 0);
                const s = sell[i];
                const lim = cap ? cap[i] : Infinity;
                let chg = segs.pairSol;
                let grid = 0;
                let dis = segs.pairDis;
                let toGrid = 0;
                let curtail = 0;
                if (u > 1e-12) {
                    const draw = u / eta;
                    if (segs.curtailForGrid) {
                        curtail += ex;
                        ex = 0;
                        grid = draw;
                        im += grid;
                    } else {
                        const fromSol = Math.min(ex, draw);
                        chg += fromSol;
                        ex -= fromSol;
                        grid = draw - fromSol;
                        if (grid < 1e-12) {
                            grid = 0;
                            e = Math.max(0, Math.min(bCap, eBefore + fromSol * eta));
                        }
                        im += grid;
                    }
                } else if (u < -1e-12) {
                    const disU = -u * eta;
                    const toL = Math.min(im, disU);
                    im -= toL;
                    toGrid = disU - toL;
                    if (toGrid < 1e-12) {
                        toGrid = 0;
                        dis += toL;
                        e = Math.max(0, Math.min(bCap, eBefore - toL / eta));
                    } else {
                        dis += disU;
                        ex += toGrid;
                    }
                }
                let limited = 0;
                if (ex > lim) { limited = ex - lim; ex = lim; }
                if (prices.curtailNegative && ex > 0) {
                    if (s < 0) {
                        curtail += ex;
                        ex = 0;
                    } else if (isMiddayTariff && s < expTariff.chargeRate && (monthOverBelExpected || midExp + ex > monthBel)) {
                        const keepBel = monthOverBelExpected ? 0 : Math.max(0, monthBel - midExp);
                        curtail += ex - keepBel;
                        ex = keepBel;
                    } else if (isDailyFreeSlot && s < dailyFree.band[i] && (dayOverFreeExpected || dayFreeExp + ex > dailyFree.freeKwhPerDay)) {
                        const keepFree = dayOverFreeExpected ? 0 : Math.max(0, dailyFree.freeKwhPerDay - dayFreeExp);
                        curtail += ex - keepFree;
                        ex = keepFree;
                    }
                }
                if (isMiddayTariff) midExp += ex;
                if (isDailyFreeSlot) dayFreeExp += ex;
                if (demandWeight > 0 && prices.demandSlot && prices.demandSlot[i] && im > dayPeak) dayPeak = im;
                if (checkCaps) {
                    if (prices.free && prices.free[i]) {
                        freeUsed += im;
                        if (freeUsed > prices.freeCap + 1e-9) return null;
                    }
                    if (prices.expWin && prices.expWin[i] >= 0) {
                        const wIdx = prices.expWin[i];
                        winUsed[wIdx] += ex;
                        if (winUsed[wIdx] > prices.expWindows[wIdx].cap + 1e-9) return null;
                    }
                    dayIm[slot] = im;
                    dayEx[slot] = ex;
                    dChg += chg + grid;
                    dGrid += grid;
                    dDis += dis;
                    dToGrid += toGrid;
                    dCurtail += curtail;
                    dLimited += limited;
                } else {
                    imp[i] = im;
                    exp[i] = ex;
                    out.charged += chg + grid;
                    out.gridCharged += grid;
                    out.discharged += dis;
                    out.exported += toGrid;
                    out.curtailed += curtail;
                    out.limited += limited;
                }
            }
            if (checkCaps) {
                for (let slot = 0; slot < SLOTS; slot++) {
                    imp[dayStart + slot] = dayIm[slot];
                    exp[dayStart + slot] = dayEx[slot];
                }
                out.charged += dChg;
                out.gridCharged += dGrid;
                out.discharged += dDis;
                out.exported += dToGrid;
                out.curtailed += dCurtail;
                out.limited += dLimited;
                capDay = curDay;
                capFreeUsed = freeUsed;
                for (let j = 0; j < 8; j++) capWinUsed[j] = winUsed[j];
            }
            monthPeak = dayPeak;
            monthMiddayExp = midExp;
            return e;
        }

        const hasCaps = !!(prices.free || prices.expWin);
        for (let d = 0; d < year.days; d++) {
            const m = prices.monthOf ? prices.monthOf[d] : 0;
            if (m !== curMonth) {
                curMonth = m;
                monthPeak = 0;
                monthMiddayExp = 0;
                monthBel = expTariff && prices.monthDays ? expTariff.belKwhPerDay * prices.monthDays[m] : Infinity;
                monthOverBelExpected = false;
                if (expTariff && prices.monthDays) {
                    const mEnd = Math.min(year.days, d + prices.monthDays[m]);
                    const maxDayChg = bCapAll / eta;
                    let guarMidday = 0;
                    for (let md = d; md < mEnd; md++) {
                        let dayHigh = 0;
                        for (let i = md * SLOTS; i < (md + 1) * SLOTS; i++) {
                            if (expTariff.midday[i] && spare[i] > 0 && sell[i] >= expTariff.chargeRate) {
                                dayHigh += cap ? Math.min(spare[i], cap[i]) : spare[i];
                            }
                        }
                        if (dayHigh > maxDayChg) guarMidday += dayHigh - maxDayChg;
                    }
                    monthOverBelExpected = guarMidday >= monthBel;
                }
            }
            const { targetPeak, demandWeight } = waterFillPeak(d, monthPeak);
            const vEnd = terminalValue(d);
            // All plans in 'optimal' and 'realistic' modes try the exact continuous DP first;
            // capped free/FiT plans fall back to cap-aware runDay only on days where a cap binds.
            if ((foresight === 'optimal' || foresight === 'realistic') && bCapAll > 1e-6) {
                const nextE = runDayDp(d, E, vEnd, targetPeak, monthPeak, demandWeight, foresight === 'realistic', hasCaps);
                if (nextE !== null) {
                    E = nextE;
                    continue;
                }
            }
            const values = [];
            const buys = [];
            let maxDemBuy = -Infinity;
            for (let i = d * SLOTS; i < (d + 1) * SLOTS; i++) {
                const bP = percBuy(buy[i] + shadow[i]);
                const sP = percSell(sell[i]);
                values.push(bP);
                if (Number.isFinite(sP)) values.push(sP);
                if (prices.free && prices.free[i]) values.push(percBuy(prices.alt[i] + shadow[i]));
                if (!prices.noGrid[i]) buys.push(percBuy(buy[i]));
                if (demandWeight > 0 && prices.demandSlot && prices.demandSlot[i] && flows.imp[i] > targetPeak) {
                    if (bP > maxDemBuy) maxDemBuy = bP;
                }
            }
            if (demandWeight > 0 && Number.isFinite(maxDemBuy)) values.push(maxDemBuy + demandWeight);
            const thetas = foresight === 'tou' ? [22, 30, 40] : pickValues(values, 10).concat([Infinity]);
            const phis = foresight === 'tou' ? [-Infinity, 0, 8, 15] : [-Infinity].concat(pickValues(buys, 5));
            let best = null;
            for (let a = 0; a < thetas.length; a++) {
                for (let c = 0; c < phis.length; c++) {
                    if (phis[c] > -Infinity && !(phis[c] < thetas[a] * rte - wear) && !(demandWeight > 0)) continue;
                    const obj = runDay(d, E, thetas[a], phis[c], vEnd, false, targetPeak, monthPeak, demandWeight);
                    if (!best || obj < best.obj - 1e-9) {
                        best = { obj, theta: thetas[a], phi: phis[c] };
                    }
                }
            }
            E = runDay(d, E, best.theta, best.phi, vEnd, true, targetPeak, monthPeak, demandWeight);
        }
        out.cycles = out.discharged / eta / B;
        return out;
    };

    // ---------- Search ----------

    const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

    /**
     * Everything a search and a single option share: each plan's rates and battery prices, the
     * flows for each solar size (cached) and the battery for each size.
     * ctx: { year, plans: [{ name, config } | { name: 'Amber', amber: true }], state, amberModel,
     *   solarPerKw (kWh per slot for 1 kW of panels, or null), battery: { kwPerKwh, rte, wear },
     *   exportLimitKw, extra, clScale }.
     */
    // Mask of slots falling in 10am–3pm local wall-clock time for the state.
    function localDayMask(year, state) {
        const tz = (state && Amber.STATE_TIMEZONES && Amber.STATE_TIMEZONES[state]) || 'Australia/Sydney';
        const parts = slotParts(year, { clock: 'local', timeZone: tz });
        const mask = new Uint8Array(year.n);
        for (let i = 0; i < year.n; i++) {
            if (parts[i].hours >= 10 && parts[i].hours < 15) mask[i] = 1;
        }
        return mask;
    }

    // The year with Amber's feed-in credits from 10am to 3pm local time scaled by k (negative
    // wholesale prices stay as they are; on two-way tariffs like Ausgrid EA029, scale the true
    // underlying wholesale credit before the embedded ex-GST export fee).
    function scaleDayFeedIn(year, k, model, dayMask) {
        const amberExp = Float64Array.from(year.amberExp);
        const t = model && model.tariff ? model.tariff : null;
        const exRate = t ? (t.chargeExGst != null ? t.chargeExGst : (t.chargeIncGst || 0) / 1.1) : 0;
        const midday = t && model.midday ? model.midday : null;
        const df = !t && year.dailyExportFree ? year.dailyExportFree : null;
        for (let i = 0; i < year.n; i++) {
            const inDay = dayMask ? dayMask[i] : ((i % SLOTS) >= DAY_FROM && (i % SLOTS) < DAY_TO);
            if (!inDay) continue;
            if (midday && midday[i]) {
                const credit = exRate - amberExp[i];
                if (credit > 0) amberExp[i] = exRate - credit * k;
            } else if (df && df.band[i] > 0) {
                const credit = df.band[i] - amberExp[i];
                if (credit > 0) amberExp[i] = df.band[i] - credit * k;
            } else if (amberExp[i] < 0) {
                amberExp[i] *= k;
            }
        }
        return Object.assign({}, year, { amberExp });
    }

    /**
     * Everything the search needs about one household, once. ctx options besides the year and plans:
     * switchOffNegative (default true): the panels stop sending power out whenever the feed-in price
     * is negative (Amber can switch off inverters it controls), so nothing is paid to export;
     * dayFeedInScale: a what-if where feed-in credits from 10am to 3pm local time are multiplied by it.
     */
    Amber.plannerPrepare = function (ctx) {
        const scaleDay = ctx.dayFeedInScale != null && ctx.dayFeedInScale !== 1 ? ctx.dayFeedInScale : null;
        const dayMask = scaleDay != null ? localDayMask(ctx.year, ctx.state) : null;
        const year = scaleDay != null ? scaleDayFeedIn(ctx.year, scaleDay, ctx.amberModel, dayMask) : ctx.year;
        const switchOff = ctx.switchOffNegative !== false;
        const plans = ctx.plans.map((p) => {
            const card = p.amber ? null : Amber.planRateCard(year, p.config, ctx.state);
            if (card && scaleDay != null) {
                card.exp = Float64Array.from(card.exp);
                card.dayFeedInScale = scaleDay;
                card.dayMask = dayMask;
                for (let i = 0; i < year.n; i++) {
                    if (dayMask[i] && card.exp[i] > 0) card.exp[i] *= scaleDay;
                }
            }
            return Object.assign({}, p, { card, prices: null });
        });
        const byName = Object.create(null);
        plans.forEach((p) => { byName[p.name] = p; });
        const flowsCache = new Map();
        const existing = !!(ctx.existing && ctx.existing.kwh > 0);
        const prep = {
            ctx, year, plans, byName,
            costOf(plan, imp, exp, cl, range) {
                return plan.amber ? Amber.amberCardCost(year, ctx.amberModel, imp, exp, cl, range) : Amber.planCardCost(year, plan.card, imp, exp, cl, range);
            },
            switchOff,
            pricesOf(plan) {
                if (!plan.prices) {
                    plan.prices = Amber.plannerBatteryPrices(year, plan, plan.card, ctx.amberModel);
                    plan.prices.curtailNegative = switchOff;
                }
                return plan.prices;
            },
            // Power sent out with no battery to soak it up: if the panels can switch off, none goes
            // out while exporting would lose money (respecting monthly free BEL on two-way tariffs).
            exportsFor(plan, exp) {
                if (!switchOff) return { exp, off: 0 };
                const pr = this.pricesOf(plan);
                const sell = pr.sell;
                const et = pr.exportTariff;
                const df = !et ? pr.dailyExportFree : null;
                let out = null;
                let off = 0;
                if (!et && !df) {
                    for (let i = 0; i < exp.length; i++) {
                        if (exp[i] > 0 && sell[i] < 0) {
                            if (!out) out = Float64Array.from(exp);
                            off += exp[i];
                            out[i] = 0;
                        }
                    }
                    return { exp: out || exp, off };
                }
                if (df) {
                    for (let d = 0; d < year.days; d++) {
                        const lo = d * SLOTS;
                        const hi = lo + SLOTS;
                        let bandPos = 0;
                        const marginal = [];
                        for (let i = lo; i < hi; i++) {
                            if (!(exp[i] > 0)) continue;
                            if (sell[i] < 0) {
                                if (!out) out = Float64Array.from(exp);
                                off += exp[i];
                                out[i] = 0;
                            } else if (df.band[i] > 0) {
                                bandPos += exp[i];
                                if (sell[i] < df.band[i]) marginal.push(i);
                            }
                        }
                        let excess = bandPos - df.freeKwhPerDay;
                        if (excess > 1e-9 && marginal.length) {
                            marginal.sort((a, b) => (sell[a] - df.band[a]) - (sell[b] - df.band[b]));
                            for (let j = 0; j < marginal.length && excess > 1e-9; j++) {
                                const idxM = marginal[j];
                                if (!out) out = Float64Array.from(exp);
                                const cut = Math.min(out[idxM], excess);
                                out[idxM] -= cut;
                                off += cut;
                                excess -= cut;
                            }
                        }
                    }
                    return { exp: out || exp, off };
                }
                monthsOf(year).forEach((m) => {
                    const lo = m.startDay * SLOTS;
                    const hi = (m.endDay + 1) * SLOTS;
                    const bel = et.belKwhPerDay * (m.endDay - m.startDay + 1);
                    let middayPos = 0;
                    const marginal = [];
                    for (let i = lo; i < hi; i++) {
                        if (!(exp[i] > 0)) continue;
                        if (sell[i] < 0) {
                            if (!out) out = Float64Array.from(exp);
                            off += exp[i];
                            out[i] = 0;
                        } else if (et.midday[i]) {
                            middayPos += exp[i];
                            if (sell[i] < et.chargeRate) marginal.push(i);
                        }
                    }
                    let excess = middayPos - bel;
                    if (excess > 1e-9 && marginal.length) {
                        marginal.sort((a, b) => sell[a] - sell[b]);
                        for (let j = 0; j < marginal.length && excess > 1e-9; j++) {
                            const idxM = marginal[j];
                            if (!out) out = Float64Array.from(exp);
                            const cut = Math.min(out[idxM], excess);
                            out[idxM] -= cut;
                            off += cut;
                            excess -= cut;
                        }
                    }
                });
                return { exp: out || exp, off };
            },
            flowsFor(kw) {
                const key = ctx.solarPerKw ? kw : 0;
                if (!flowsCache.has(key)) {
                    let solar = null;
                    if (key > 0) {
                        solar = new Float64Array(year.n);
                        for (let i = 0; i < year.n; i++) solar[i] = ctx.solarPerKw[i] * key;
                    }
                    flowsCache.set(key, Amber.plannerFlows(year, { solar, extra: ctx.extra, clScale: ctx.clScale, exportLimitKw: ctx.exportLimitKw }));
                }
                return flowsCache.get(key);
            },
            // A new battery of kwh, plus the one the home already has (ctx.existing: { kwh, kw }).
            batteryOf(kwh) {
                const b = ctx.battery || {};
                const ex = existing ? ctx.existing : { kwh: 0, kw: 0 };
                const kw = kwh > 0 ? Math.min(15, Math.max(2.5, kwh * (b.kwPerKwh || 0.4))) : 0;
                return { kwh: kwh + ex.kwh, kw: kw + ex.kw, rte: b.rte || 0.9, wear: b.wear != null ? b.wear : 2, foresight: b.foresight || ctx.foresight || 'realistic' };
            },
            hasBattery(kwh) {
                return kwh > 0 || existing;
            }
        };
        return prep;
    };

    /**
     * One option in full: its flows, battery run, half-hourly import/export, the year's cost and
     * each month's. Returns null for an unknown plan.
     */
    Amber.plannerEvaluate = function (prep, planName, solarKw, batteryKwh) {
        const plan = prep.byName[planName];
        if (!plan) return null;
        const flows = prep.flowsFor(solarKw);
        const sim = prep.hasBattery(batteryKwh) ? Amber.simulateBattery(prep.year, flows, prep.pricesOf(plan), prep.batteryOf(batteryKwh)) : null;
        const sent = sim ? null : prep.exportsFor(plan, flows.exp);
        const imp = sim ? sim.imp : flows.imp;
        const exp = sim ? sim.exp : sent.exp;
        const months = monthsOf(prep.year).map((m) => {
            const cost = prep.costOf(plan, imp, exp, flows.cl, { from: m.startDay, to: m.endDay });
            let importKwh = 0;
            let exportKwh = 0;
            let solarKwh = 0;
            for (let i = m.startDay * SLOTS; i < (m.endDay + 1) * SLOTS; i++) {
                importKwh += imp[i] + flows.cl[i];
                exportKwh += exp[i];
                if (prep.ctx.solarPerKw && solarKw > 0) solarKwh += prep.ctx.solarPerKw[i] * solarKw;
            }
            return { key: m.key, days: m.endDay - m.startDay + 1, bill: cost.total, cost, importKwh, exportKwh, solarKwh };
        });
        return { plan, flows, sim, imp, exp, cl: flows.cl, cost: prep.costOf(plan, imp, exp, flows.cl), months, switchedOff: sim ? sim.curtailed : sent.off };
    };

    /** Just the year's bill for one option (as plannerEvaluate, without the months). */
    Amber.plannerBill = function (prep, planName, solarKw, batteryKwh) {
        const plan = prep.byName[planName];
        if (!plan) return NaN;
        const flows = prep.flowsFor(solarKw);
        if (prep.hasBattery(batteryKwh)) {
            const sim = Amber.simulateBattery(prep.year, flows, prep.pricesOf(plan), prep.batteryOf(batteryKwh));
            return prep.costOf(plan, sim.imp, sim.exp, flows.cl).total;
        }
        return prep.costOf(plan, flows.imp, prep.exportsFor(plan, flows.exp).exp, flows.cl).total;
    };

    /**
     * Try every combination of solar size, battery size and plan and price next year for each.
     * ctx (as plannerPrepare) plus: solarSizes, batterySizes, keepPlans (how many plans get the full
     * battery search, default 6: a probe battery ranks them), mustPlans (names always searched),
     * batteryPlans (names: search only these with a battery, no probe), allowPlans (names of the
     * plans the household would use: only these get batteries; null = all), alsoPlans (names that
     * need their nothing-new row even when not allowed, such as the plan to compare against).
     * Returns { rows: [{ solarKw, batteryKwh, plan, bill, cost, flow and battery stats }], prep, searchedPlans }.
     */
    Amber.plannerSearch = async function (ctx, onProgress) {
        const prep = Amber.plannerPrepare(ctx);
        const year = prep.year;
        const plans = prep.plans;
        const solarSizes = ctx.solarPerKw ? ctx.solarSizes : [0];
        const rows = [];
        const add = (kw, plan, kwh, sim) => {
            const f = prep.flowsFor(kw);
            const sent = sim ? null : prep.exportsFor(plan, f.exp);
            const imp = sim ? sim.imp : f.imp;
            const exp = sim ? sim.exp : sent.exp;
            const cost = prep.costOf(plan, imp, exp, f.cl);
            rows.push({
                solarKw: kw, batteryKwh: kwh, plan: plan.name, bill: cost.total, cost,
                importKwh: sum(imp), exportKwh: sum(exp), controlledKwh: sum(f.cl),
                solarKwh: f.solarKwh, solarSelf: f.solarSelf, curtailed: sim ? sim.curtailed + sim.limited : f.curtailed + sent.off,
                battery: sim ? { charged: sim.charged, gridCharged: sim.gridCharged, discharged: sim.discharged, exported: sim.exported, cycles: sim.cycles } : null
            });
        };

        const pool = ctx.allowPlans ? plans.filter((p) => ctx.allowPlans.includes(p.name)) : plans;
        // No new battery: every solar size on every plan (fast unless the home already has one,
        // which then runs afresh on each plan the household would use, and the one to compare against).
        if (prep.hasBattery(0)) {
            const base = plans.filter((p) => pool.includes(p) || (ctx.alsoPlans || []).includes(p.name));
            const total = solarSizes.length * base.length;
            let done = 0;
            let last = Date.now();
            for (let si = 0; si < solarSizes.length; si++) {
                for (let p = 0; p < base.length; p++) {
                    add(solarSizes[si], base[p], 0, Amber.simulateBattery(year, prep.flowsFor(solarSizes[si]), prep.pricesOf(base[p]), prep.batteryOf(0)));
                    done += 1;
                    if (Date.now() - last > 40) {
                        if (onProgress) onProgress({ phase: 'existing', done, total });
                        await pause();
                        last = Date.now();
                    }
                }
            }
        } else {
            solarSizes.forEach((kw) => plans.forEach((plan) => add(kw, plan, 0, null)));
        }
        const batteries = (ctx.batterySizes || []).filter((b) => b > 0);
        if (!batteries.length) return { rows, prep, searchedPlans: [] };

        let searched = pool;
        const keep = ctx.keepPlans || 6;
        if (ctx.batteryPlans) {
            searched = plans.filter((p) => ctx.batteryPlans.includes(p.name));
        } else if (pool.length > keep) {
            // Probe plans with a mid-size battery on a middle solar size — and also with no new
            // solar when 0 kW is in the search, so free-window/battery-only plans aren't pruned out.
            const kw = solarSizes[Math.floor((solarSizes.length - 1) / 2)];
            const probe = prep.batteryOf(batteries[Math.floor((batteries.length - 1) / 2)]);
            const twoCorner = kw > 0 && solarSizes.includes(0) && keep >= 2;
            const probeTotal = twoCorner ? pool.length * 2 : pool.length;
            let probeDone = 0;
            const probedMid = [];
            const probedZero = [];
            for (let p = 0; p < pool.length; p++) {
                const simMid = Amber.simulateBattery(year, prep.flowsFor(kw), prep.pricesOf(pool[p]), probe);
                probedMid.push({ plan: pool[p], bill: prep.costOf(pool[p], simMid.imp, simMid.exp, prep.flowsFor(kw).cl).total });
                probeDone += 1;
                if (onProgress) onProgress({ phase: 'probe', done: probeDone, total: probeTotal });
                await pause();
                if (twoCorner) {
                    const simZero = Amber.simulateBattery(year, prep.flowsFor(0), prep.pricesOf(pool[p]), probe);
                    probedZero.push({ plan: pool[p], bill: prep.costOf(pool[p], simZero.imp, simZero.exp, prep.flowsFor(0).cl).total });
                    probeDone += 1;
                    if (onProgress) onProgress({ phase: 'probe', done: probeDone, total: probeTotal });
                    await pause();
                }
            }
            probedMid.sort((a, b) => a.bill - b.bill);
            const names = new Set();
            if (twoCorner) {
                probedZero.sort((a, b) => a.bill - b.bill);
                const midQuota = Math.ceil((keep * 2) / 3);
                probedMid.slice(0, midQuota).forEach((x) => names.add(x.plan.name));
                for (let j = 0; j < probedZero.length && names.size < keep; j++) names.add(probedZero[j].plan.name);
                for (let j = 0; j < probedMid.length && names.size < keep; j++) names.add(probedMid[j].plan.name);
            } else {
                probedMid.slice(0, keep).forEach((x) => names.add(x.plan.name));
            }
            (ctx.mustPlans || []).forEach((name) => { if (pool.some((p) => p.name === name)) names.add(name); });
            searched = pool.filter((p) => names.has(p.name));
        }
        const total = solarSizes.length * batteries.length * searched.length;
        let done = 0;
        let last = Date.now();
        for (let si = 0; si < solarSizes.length; si++) {
            for (let bi = 0; bi < batteries.length; bi++) {
                for (let p = 0; p < searched.length; p++) {
                    const sim = Amber.simulateBattery(year, prep.flowsFor(solarSizes[si]), prep.pricesOf(searched[p]), prep.batteryOf(batteries[bi]));
                    add(solarSizes[si], searched[p], batteries[bi], sim);
                    done += 1;
                    if (Date.now() - last > 40) {
                        if (onProgress) onProgress({ phase: 'search', done, total });
                        await pause();
                        last = Date.now();
                    }
                }
            }
        }
        if (onProgress) onProgress({ phase: 'search', done: total, total });
        return { rows, prep, searchedPlans: searched.map((p) => p.name) };
    };

    /**
     * Run `Amber.plannerSearch` in a background Web Worker when available so the browser stays
     * responsive during large multi-size searches, falling back cleanly to the main thread.
     */
    Amber.plannerSearchAsync = async function (ctx, onProgress) {
        if (typeof Worker === 'function' && typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol)) {
            try {
                const res = await new Promise((resolve, reject) => {
                    // The version keeps the worker's code in step with the page's after a release.
                    const worker = new Worker(`js/planner.js?v=${encodeURIComponent(Amber.APP_VERSION || '')}`);
                    const cleanup = () => { try { worker.terminate(); } catch (e) { /* ignore */ } };
                    worker.onmessage = (e) => {
                        const msg = e.data || {};
                        if (msg.type === 'progress') {
                            if (onProgress) onProgress(msg.progress);
                        } else if (msg.type === 'done') {
                            cleanup();
                            const prep = Amber.plannerPrepare(ctx);
                            resolve({ rows: msg.rows, prep, searchedPlans: msg.searchedPlans });
                        } else if (msg.type === 'error') {
                            cleanup();
                            reject(new Error(msg.message || 'Worker error'));
                        }
                    };
                    worker.onerror = (err) => {
                        cleanup();
                        reject(err || new Error('Worker failed'));
                    };
                    const workerCtx = ctx && ctx.year && ctx.year.parts
                        ? Object.assign({}, ctx, { year: Object.assign({}, ctx.year, { parts: Object.create(null) }) })
                        : ctx;
                    worker.postMessage({ type: 'search', ctx: workerCtx });
                });
                return res;
            } catch (e) {
                // Fall back to searching on the page (slower to respond while it runs) if the worker fails.
                if (typeof console !== 'undefined') console.warn('Solar+? search: the background worker failed, so it runs on the page instead.', e);
            }
        }
        return Amber.plannerSearch(ctx, onProgress);
    };

    if (root && typeof root.WorkerGlobalScope === 'function' && root instanceof root.WorkerGlobalScope && typeof root.importScripts === 'function') {
        try {
            // The same ?v= the page loaded this worker with, so every file is from the same release.
            const v = (root.location && root.location.search) || '';
            root.importScripts(...['constants.js', 'time.js', 'templates.js', 'costs.js', 'import.js', 'networks.js', 'estimate.js', 'solar.js'].map((f) => f + v));
            root.onmessage = function (e) {
                const msg = e.data || {};
                if (msg.type !== 'search' || !msg.ctx) return;
                Amber.plannerSearch(msg.ctx, (p) => {
                    root.postMessage({ type: 'progress', progress: p });
                }).then((res) => {
                    root.postMessage({ type: 'done', rows: res.rows, searchedPlans: res.searchedPlans });
                }).catch((err) => {
                    root.postMessage({ type: 'error', message: err && err.message ? err.message : String(err) });
                });
            };
        } catch (e) { /* ignore worker bootstrap error */ }
    }

    function sum(arr) {
        let s = 0;
        for (let i = 0; i < arr.length; i++) s += arr[i];
        return s;
    }

    // ---------- Money over the years ----------

    // batteryRebatePerKwh: the federal Cheaper Home Batteries rebate on the first 14 kWh. From
    // 1 May 2026 it is 6.8 certificates per usable kWh (8.4 before, which was about $330), at
    // about $37.50 a certificate after fees. It steps down again each January and July.
    Amber.PLANNER_FINANCE_DEFAULTS = {
        solarPerKw: 1150, solarFixed: 1500, stcPerKw: 280,
        batteryPerKwh: 900, batteryFixed: 1500, batteryRebatePerKwh: 255,
        rebateStepDown: 20, hardwareDecline: 4,
        escalation: 3, discount: 5, years: 20,
        solarDegradation: 0.5, batteryFade: 2, batteryLife: 12,
        inverterLife: 12, inverterCost: 2000
    };

    // Since 1 May 2026 the battery rebate is tiered by usable size: the full rate on the first
    // 14 kWh, 60 % of it from 14 to 28 kWh, 15 % from 28 to 50 kWh and nothing above that.
    Amber.BATTERY_REBATE_TIERS = [{ upTo: 14, share: 1 }, { upTo: 28, share: 0.6 }, { upTo: 50, share: 0.15 }];

    /** The kWh of a new battery that earn the full per-kWh rebate, after the size tiers. */
    Amber.batteryRebateKwh = function (batteryKwh) {
        let from = 0;
        let counted = 0;
        Amber.BATTERY_REBATE_TIERS.forEach((tier) => {
            if (batteryKwh > from) counted += (Math.min(batteryKwh, tier.upTo) - from) * tier.share;
            from = tier.upTo;
        });
        return counted;
    };

    /**
     * Up-front cost of a system after rebates: { solar, battery, total, rebates, gross,
     * solarRebate, batteryRebate }. The battery rebate follows the size tiers above.
     */
    Amber.plannerCapex = function (solarKw, batteryKwh, f) {
        const solarGross = solarKw > 0 ? f.solarFixed + f.solarPerKw * solarKw : 0;
        const solarRebate = solarKw > 0 ? f.stcPerKw * solarKw : 0;
        const batteryGross = batteryKwh > 0 ? f.batteryFixed + f.batteryPerKwh * batteryKwh : 0;
        const batteryRebate = batteryKwh > 0 ? f.batteryRebatePerKwh * Amber.batteryRebateKwh(batteryKwh) : 0;
        return {
            solar: solarGross - solarRebate, battery: batteryGross - batteryRebate,
            solarRebate, batteryRebate,
            gross: solarGross + batteryGross, rebates: solarRebate + batteryRebate,
            total: solarGross + batteryGross - solarRebate - batteryRebate
        };
    };

    /**
     * Cash flows of one option over f.years. Year-1 bills come from the search:
     *   today: current plan, nothing new; free: cheapest plan with nothing new (switching is free);
     *   planOnly: this option's plan with nothing new; solarOnly: + its solar, no battery;
     *   batteryBills: [{ kwh, bill }] for its solar and plan (battery 0 included), so a worn
     *   battery's savings are read off smaller sizes.
     * Hardware savings (vs the free switch) fade with panel degradation and battery capacity; the
     * battery is replaced at the end of its life and the inverter at its. Prices rise f.escalation.
     * A replacement still part-way through its life when the years run out is credited with what's
     * left of it (straight line), in the npv and irr; the cash flows and payback leave it out.
     * Returns yearly flows, payback (years, fractional, to being ahead for good; null = not within
     * f.years), firstPayback (first time back to $0, which a replacement can undo), npv, irr,
     * residual { battery, inverter, total } (in the last year's dollars) and net totals.
     */
    Amber.plannerFinance = function (opt, f) {
        const capex = Amber.plannerCapex(opt.solarKw, opt.batteryKwh, f);
        const bb = (opt.batteryBills || []).slice().sort((a, b) => a.kwh - b.kwh);
        const billAt = (kwh) => {
            if (!bb.length) return opt.solarOnly;
            if (kwh <= bb[0].kwh) return bb[0].bill;
            for (let i = 1; i < bb.length; i++) {
                if (kwh <= bb[i].kwh) {
                    const t = (kwh - bb[i - 1].kwh) / (bb[i].kwh - bb[i - 1].kwh);
                    return bb[i - 1].bill + t * (bb[i].bill - bb[i - 1].bill);
                }
            }
            return bb[bb.length - 1].bill;
        };
        const flows = [];
        let cum = -capex.total;
        let payback = capex.total <= 0 ? 0 : null;
        let firstPayback = payback;
        let npv = -capex.total;
        let batteryBought = null;
        let inverterBought = null;
        const r = f.discount / 100;
        const switchSaving = opt.free - opt.planOnly;
        for (let k = 1; k <= f.years; k++) {
            const esc = Math.pow(1 + f.escalation / 100, k - 1);
            const panels = Math.pow(1 - f.solarDegradation / 100, k - 1);
            const age = opt.batteryKwh > 0 ? (k - 1) % f.batteryLife : 0;
            const capacity = Math.max(0, 1 - (f.batteryFade / 100) * age);
            const solarSaving = (opt.planOnly - opt.solarOnly) * panels;
            const batterySaving = opt.batteryKwh > 0 ? opt.solarOnly - billAt(opt.batteryKwh * capacity) : 0;
            const saving = (switchSaving + solarSaving + batterySaving) * esc;
            let spend = 0;
            const decline = f.batteryCostDecline != null ? f.batteryCostDecline : (f.hardwareDecline || 0);
            if (opt.batteryKwh > 0 && k > 1 && (k - 1) % f.batteryLife === 0) {
                const cost = f.batteryPerKwh * opt.batteryKwh * Math.pow(1 - decline / 100, k - 1);
                spend += cost;
                batteryBought = { year: k, cost };
            }
            if (opt.solarKw > 0 && k > 1 && (k - 1) % f.inverterLife === 0) {
                spend += f.inverterCost;
                inverterBought = { year: k, cost: f.inverterCost };
            }
            const net = saving - spend;
            const before = cum;
            cum += net;
            if (before < 0 && cum >= 0 && net > 0) {
                const at = k - 1 + (-before) / net;
                if (firstPayback == null) firstPayback = at;
                payback = at;
            } else if (cum < 0) {
                payback = null;
            }
            npv += net / Math.pow(1 + r, k);
            flows.push({ year: k, saving, spend, net, cumulative: cum, capacity, panels });
        }
        // What's left of a replacement when the years run out.
        const left = (bought, life) => (bought ? bought.cost * Math.max(0, life - (f.years - bought.year + 1)) / life : 0);
        const residual = { battery: left(batteryBought, f.batteryLife), inverter: left(inverterBought, f.inverterLife) };
        residual.total = residual.battery + residual.inverter;
        if (residual.total > 0) npv += residual.total / Math.pow(1 + r, f.years);
        const nets = flows.map((x) => x.net);
        if (nets.length) nets[nets.length - 1] += residual.total;
        const irr = irrOf(-capex.total, nets);
        const net10 = flows.slice(0, 10).reduce((s, x) => s + x.net, 0) - capex.total;
        return { capex, flows, payback, firstPayback, npv, irr, residual, batteryBought, inverterBought, net10, netAll: cum, firstYearSaving: flows.length ? flows[0].saving : 0 };
    };

    /**
     * How keen to be on an option, 0–4 (Not worth it, Marginal, Modest, Good, Strong), from its
     * value in today's money per $1 up front, whether it still pays with power prices 20 % lower
     * (lowNpv) and if feed-in from 10am to 3pm halves (dayNpv, when there are panels to check), and
     * how soon it pays back for good. o: { npv, capex, payback, lowNpv, dayNpv }.
     */
    Amber.plannerKeenLevel = function (o) {
        if (!(o.capex > 0)) return null;
        const back = 1 + o.npv / o.capex;
        if (o.npv <= 0) return 0;
        if (back < 1.15) return 1;
        if (back < 1.4 || !(o.lowNpv > 0) || (o.dayNpv != null && !(o.dayNpv > 0))) return 2;
        if (back >= 1.75 && o.payback != null && o.payback <= 8) return 4;
        return 3;
    };

    function irrOf(c0, nets) {
        const npvAt = (rate) => nets.reduce((s, x, i) => s + x / Math.pow(1 + rate, i + 1), c0);
        if (c0 >= 0 || npvAt(-0.99) < 0) return null;
        let lo = -0.99;
        let hi = 1;
        while (npvAt(hi) > 0 && hi < 1000) hi *= 2;
        if (npvAt(hi) > 0) return null;
        for (let i = 0; i < 80; i++) {
            const mid = (lo + hi) / 2;
            if (npvAt(mid) > 0) lo = mid; else hi = mid;
        }
        return (lo + hi) / 2;
    }

    /**
     * Install now, or wait a year? Both are compared over the same f.years calendar horizon
     * (installing now runs Years 1..f.years; waiting runs Years 2..f.years). Next year the
     * hardware is f.hardwareDecline % cheaper, the rebates are f.rebateStepDown % smaller,
     * electricity prices have risen by f.escalation %, and Year 1's savings are missed.
     * Returns the change in NPV from waiting (positive = waiting is better) and next year's
     * up-front cost.
     */
    Amber.plannerWaitAYear = function (opt, f) {
        const now = Amber.plannerFinance(opt, f);
        const esc1 = 1 + (f.escalation || 0) / 100;
        const optLater = Object.assign({}, opt, {
            today: opt.today * esc1,
            free: opt.free * esc1,
            planOnly: opt.planOnly * esc1,
            solarOnly: opt.solarOnly * esc1,
            batteryBills: (opt.batteryBills || []).map((b) => ({ kwh: b.kwh, bill: b.bill * esc1 }))
        });
        const later = Object.assign({}, f, {
            years: Math.max(0, f.years - 1),
            solarPerKw: f.solarPerKw * (1 - f.hardwareDecline / 100),
            batteryPerKwh: f.batteryPerKwh * (1 - f.hardwareDecline / 100),
            stcPerKw: f.stcPerKw * (1 - f.rebateStepDown / 100),
            batteryRebatePerKwh: f.batteryRebatePerKwh * (1 - f.rebateStepDown / 100)
        });
        const waited = Amber.plannerFinance(optLater, later);
        return { change: waited.npv / (1 + f.discount / 100) - now.npv, capexNow: now.capex.total, capexLater: waited.capex.total };
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
