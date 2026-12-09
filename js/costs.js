(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Pricing a period of meter data. processUsageData turns API-shaped usage items into
     * per-channel totals (with each interval kept for re-pricing); from those:
     *   - Amber: interval prices, the Ausgrid EA029 export settlement (applyAmberFeedInSettlement),
     *     demand per calendar month (calculateDemandTariff), daily connection and subscription
     *     for the year each day falls in (amberRatesOn);
     *   - another plan (calculateOtherSupplierCosts, computePlanTotals): flat or time-of-use rates,
     *     free windows with daily caps, controlled load, flat, windowed and capped feed-in (caps
     *     shared across channels: householdCappedSplits), demand (calculateOtherDemandTariff);
     *   - daily rows for the calendar and CSV (precalculateDailySummaries).
     * Compare, month by month (monthly.js), Bill Check and Free? all price through here; the
     * planner's half-hourly costing is checked against computePlanTotals (tests/unit-planner.js).
     */

    Amber.absKwh = function (value) {
        const n = parseFloat(value);
        if (!Number.isFinite(n)) return 0;
        return Math.abs(n);
    };

    Amber.isEstimatedQuality = function (quality) {
        if (!quality) return false;
        const q = String(quality).toLowerCase();
        return q === 'estimated' || q === 'estimate';
    };

    /**
     * TOU period for a clock time. A free window (tou.free) wins over everything, then
     * super off-peak (e.g. an EV overnight rate), then peak, shoulder and off-peak.
     * skipFree prices a free-window interval at the rate that would otherwise apply
     * (used for usage over the free window's daily cap).
     */
    Amber.getTouPeriod = function (parts, touConfig, fallbackRate, skipFree) {
        const fallback = parseFloat(fallbackRate) || 0;
        if (!touConfig) return { period: 'anytime', rate: fallback };
        const checkPeriod = (period) => {
            if (!period) return false;
            if (period.windows && period.windows.length > 0) {
                return period.windows.some((window) => Amber.windowMatches(window, parts));
            }
            return Amber.windowMatches(period, parts);
        };
        if (!skipFree && checkPeriod(touConfig.free)) {
            return { period: 'free', rate: parseFloat(touConfig.free.rate) || 0 };
        }
        if (checkPeriod(touConfig.superOffpeak)) {
            return { period: 'superOffpeak', rate: parseFloat(touConfig.superOffpeak.rate) || 0 };
        }
        if (checkPeriod(touConfig.peak)) {
            return { period: 'peak', rate: parseFloat(touConfig.peak.rate) || 0 };
        }
        if (checkPeriod(touConfig.shoulder)) {
            return { period: 'shoulder', rate: parseFloat(touConfig.shoulder.rate) || 0 };
        }
        if (touConfig.offpeak && touConfig.offpeak.rate != null && touConfig.offpeak.rate !== '') {
            return { period: 'offpeak', rate: parseFloat(touConfig.offpeak.rate) || 0 };
        }
        return { period: 'offpeak', rate: fallback };
    };

    Amber.getTouRate = function (parts, touConfig, fallbackRate) {
        return Amber.getTouPeriod(parts, touConfig, fallbackRate).rate;
    };

    Amber.PERIOD_LABELS = {
        free: 'Free window',
        freeOverCap: 'Free window (over daily cap)',
        superOffpeak: 'Super off-peak',
        peak: 'Peak',
        shoulder: 'Shoulder',
        offpeak: 'Off-peak',
        anytime: 'Anytime',
        controlledLoad: 'Controlled load',
        feedIn: 'Feed-in',
        feedInOverCap: 'Feed-in (over daily cap)'
    };

    Amber.classifyUsagePeriod = function (item, channelType, planConfig, state) {
        if (channelType === 'feedIn') {
            return {
                period: 'feedIn',
                label: Amber.PERIOD_LABELS.feedIn,
                rate: Amber.otherRateForItem(item, 'feedIn', planConfig, state)
            };
        }
        if (channelType === 'controlledLoad') {
            return {
                period: 'controlledLoad',
                label: Amber.PERIOD_LABELS.controlledLoad,
                rate: Amber.otherRateForItem(item, 'controlledLoad', planConfig, state)
            };
        }
        if (!planConfig || planConfig.rateType === 'flat') {
            return {
                period: 'anytime',
                label: Amber.PERIOD_LABELS.anytime,
                rate: parseFloat(planConfig && planConfig.flat) || 0
            };
        }
        const parts = Amber.clockPartsForItem(item, planConfig, state);
        const found = Amber.getTouPeriod(parts, planConfig.tou, parseFloat(planConfig.flat) || 0);
        return {
            period: found.period,
            label: Amber.PERIOD_LABELS[found.period] || found.period,
            rate: found.rate
        };
    };

    Amber.channelPeriodBreakdown = function (channel, planConfig, state, channelTotals) {
        const buckets = Object.create(null);
        const order = ['free', 'freeOverCap', 'superOffpeak', 'peak', 'shoulder', 'offpeak', 'anytime', 'controlledLoad', 'feedIn', 'feedInOverCap'];
        const capped = channelTotals ? Amber.householdCappedSplits(channelTotals, planConfig, state)[channel.type] : Amber.cappedSplits(channel, planConfig, state);
        const add = (period, label, kwh, rate, amberCost) => {
            if (!buckets[period]) {
                buckets[period] = { period, label, kwh: 0, amberCost: 0, otherCost: 0, rate };
            } else if (buckets[period].rate !== rate) {
                buckets[period].rate = null;
            }
            buckets[period].kwh += kwh;
            buckets[period].amberCost += amberCost;
            const other = (kwh * rate) / 100;
            buckets[period].otherCost += channel.type === 'feedIn' ? -other : other;
        };
        (channel.usageData || []).forEach((item) => {
            const kwh = Amber.absKwh(item.kwh);
            const splits = capped && capped.get(item);
            if (splits) {
                splits.forEach((s) => {
                    const share = kwh > 0 ? s.kwh / kwh : 0;
                    add(s.period, s.label, s.kwh, s.rate, Amber.settledFeedInItemCost(channel, item) * share);
                });
                return;
            }
            const cls = Amber.classifyUsagePeriod(item, channel.type, planConfig, state);
            add(cls.period, cls.label, kwh, cls.rate, Amber.settledFeedInItemCost(channel, item));
        });
        const rows = order.filter((key) => buckets[key] && buckets[key].kwh > 0).map((key) => buckets[key]);
        if (channel.type === 'feedIn' && rows.length === 1 && Number.isFinite(channel.totalAmberCost)) {
            rows[0].amberCost = channel.totalAmberCost;
        }
        return rows;
    };

    /**
     * Dollars as text, the same everywhere: "$1,234.56", or "−$6.45" with a proper minus sign before
     * the dollar sign. dp: decimal places (2, or 0 for whole dollars).
     */
    Amber.money = function (value, dp) {
        const n = Number(value) || 0;
        const digits = dp == null ? 2 : dp;
        const text = Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
        // Nothing that rounds to zero is shown as negative.
        return `${n < 0 && Number(Math.abs(n).toFixed(digits)) > 0 ? '−' : ''}$${text}`;
    };

    Amber.formatCentsPerKwh = function (rate) {
        const n = parseFloat(rate);
        if (!Number.isFinite(n)) return '';
        return `${String(Number(n.toFixed(4)))} c/kWh`;
    };

    Amber.getFeedInRate = function (parts, planConfig) {
        const defaultRate = parseFloat(planConfig && planConfig.feedIn) || 0;
        const windows = planConfig && planConfig.feedInWindows;
        if (!windows || !windows.length) return defaultRate;
        for (let i = 0; i < windows.length; i++) {
            const window = windows[i];
            if (Amber.windowMatches(window, parts)) return parseFloat(window.rate) || 0;
        }
        return defaultRate;
    };

    function freeCapKwh(planConfig) {
        const free = planConfig && planConfig.rateType === 'tou' && planConfig.tou && planConfig.tou.free;
        if (!free || !(free.windows || []).length) return 0;
        const cap = parseFloat(free.capKwh);
        return Number.isFinite(cap) && cap > 0 ? cap : 0;
    }

    function feedInHasCaps(planConfig) {
        return ((planConfig && planConfig.feedInWindows) || []).some((w) => parseFloat(w.capKwh) > 0);
    }

    /** True when some rate depends on how much was already used that day (daily kWh caps). */
    Amber.planHasCaps = function (planConfig) {
        return freeCapKwh(planConfig) > 0 || feedInHasCaps(planConfig);
    };

    function sortedByTime(data) {
        const key = (item) => (item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime)) || '';
        return data.slice().sort((a, b) => {
            const ka = key(a);
            const kb = key(b);
            return ka < kb ? -1 : (ka > kb ? 1 : 0);
        });
    }

    const capCache = typeof WeakMap === 'function' ? new WeakMap() : null;

    /**
     * Per-interval pricing splits for plans with daily kWh caps, as a Map item -> [{ period,
     * label, kwh, rate }]. Usage in a capped free window is free until the day's cap is used,
     * then priced at the rate that would otherwise apply; a capped feed-in window pays its rate
     * until the cap, then overRate (or the plan's default feed-in). Days follow the plan's clock.
     * Returns null when the channel's pricing has no caps.
     */
    Amber.cappedSplits = function (channel, planConfig, state) {
        if (!channel || !planConfig) return null;
        const type = channel.type;
        const general = type === 'general' && freeCapKwh(planConfig) > 0;
        const feedIn = type === 'feedIn' && feedInHasCaps(planConfig);
        if (!general && !feedIn) return null;
        const data = channel.usageData || [];
        const sig = JSON.stringify([state, planConfig.clock || '', planConfig.timeZone || '', type,
            general ? [planConfig.tou, planConfig.flat] : [planConfig.feedIn, planConfig.feedInWindows]]);
        const hit = capCache && capCache.get(data);
        if (hit && hit.sig === sig && hit.len === data.length && hit.totalKwh === channel.totalKWh) return hit.map;

        const map = new Map();
        const used = Object.create(null);
        if (general) {
            const cap = freeCapKwh(planConfig);
            const fallback = parseFloat(planConfig.flat) || 0;
            sortedByTime(data).forEach((item) => {
                const kwh = Amber.absKwh(item.kwh);
                const parts = Amber.clockPartsForItem(item, planConfig, state);
                const cls = Amber.getTouPeriod(parts, planConfig.tou, fallback);
                if (cls.period !== 'free') {
                    map.set(item, [{ period: cls.period, label: Amber.PERIOD_LABELS[cls.period] || cls.period, kwh, rate: cls.rate }]);
                    return;
                }
                const sofar = used[parts.dateStr] || 0;
                const within = Math.max(0, Math.min(kwh, cap - sofar));
                const over = kwh - within;
                used[parts.dateStr] = sofar + kwh;
                const splits = [{ period: 'free', label: Amber.PERIOD_LABELS.free, kwh: within, rate: cls.rate }];
                if (over > 0) {
                    const alt = Amber.getTouPeriod(parts, planConfig.tou, fallback, true);
                    splits.push({ period: 'freeOverCap', label: Amber.PERIOD_LABELS.freeOverCap, kwh: over, rate: alt.rate });
                }
                map.set(item, splits);
            });
        } else {
            const windows = planConfig.feedInWindows || [];
            const defaultRate = parseFloat(planConfig.feedIn) || 0;
            sortedByTime(data).forEach((item) => {
                const kwh = Amber.absKwh(item.kwh);
                const parts = Amber.clockPartsForItem(item, planConfig, state);
                let index = -1;
                for (let i = 0; i < windows.length; i++) {
                    if (Amber.windowMatches(windows[i], parts)) { index = i; break; }
                }
                if (index < 0) {
                    map.set(item, [{ period: 'feedIn', label: Amber.PERIOD_LABELS.feedIn, kwh, rate: defaultRate }]);
                    return;
                }
                const win = windows[index];
                const rate = parseFloat(win.rate) || 0;
                const cap = parseFloat(win.capKwh);
                if (!(cap > 0)) {
                    map.set(item, [{ period: 'feedIn', label: Amber.PERIOD_LABELS.feedIn, kwh, rate }]);
                    return;
                }
                const key = parts.dateStr + '#' + index;
                const sofar = used[key] || 0;
                const within = Math.max(0, Math.min(kwh, cap - sofar));
                const over = kwh - within;
                used[key] = sofar + kwh;
                const overRate = Number.isFinite(parseFloat(win.overRate)) ? parseFloat(win.overRate) : defaultRate;
                const splits = [{ period: 'feedIn', label: Amber.PERIOD_LABELS.feedIn, kwh: within, rate }];
                if (over > 0) splits.push({ period: 'feedInOverCap', label: Amber.PERIOD_LABELS.feedInOverCap, kwh: over, rate: overRate });
                map.set(item, splits);
            });
        }
        if (capCache) capCache.set(data, { sig, len: data.length, totalKwh: channel.totalKWh, map });
        return map;
    };

    /** Competitor cost of one interval in cents (unsigned), honouring daily caps when given splits. */
    Amber.otherItemCostCents = function (item, channelType, planConfig, state, capped) {
        const splits = capped && capped.get(item);
        if (splits) return splits.reduce((sum, s) => sum + s.kwh * s.rate, 0);
        return Amber.absKwh(item.kwh) * Amber.otherRateForItem(item, channelType, planConfig, state);
    };

    /** Clock parts for an interval, cached on the item per clock and timezone. */
    Amber.itemClockParts = function (item, opts) {
        const key = (opts.clock || 'local') + '|' + (opts.timeZone || '');
        if (!item._clockParts) item._clockParts = Object.create(null);
        if (item._clockParts[key]) return item._clockParts[key];
        const nem = item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime);
        const parts = Amber.getClockParts(nem, opts);
        item._clockParts[key] = parts;
        return parts;
    };

    Amber.clockPartsForItem = function (item, planConfig, state) {
        return Amber.itemClockParts(item, Amber.clockOptionsForState(state, planConfig));
    };

    Amber.otherRateForItem = function (item, channelType, planConfig, state) {
        if (channelType === 'feedIn') {
            const windows = planConfig && planConfig.feedInWindows;
            if (!windows || !windows.length) return parseFloat(planConfig && planConfig.feedIn) || 0;
            return Amber.getFeedInRate(Amber.clockPartsForItem(item, planConfig, state), planConfig);
        }
        if (planConfig.rateType === 'flat') {
            if (channelType === 'controlledLoad') {
                const cl = parseFloat(planConfig.cl);
                if (Number.isFinite(cl) && cl > 0) return cl;
            }
            return parseFloat(planConfig.flat) || 0;
        }
        if (channelType === 'controlledLoad') {
            const cl = parseFloat(planConfig.cl);
            if (Number.isFinite(cl) && cl > 0) return cl;
            return parseFloat(planConfig.tou && planConfig.tou.offpeak && planConfig.tou.offpeak.rate)
                || parseFloat(planConfig.flat) || 0;
        }
        const fallback = parseFloat(planConfig.flat) || 0;
        return Amber.getTouRate(Amber.clockPartsForItem(item, planConfig, state), planConfig.tou, fallback);
    };

    // Daily allowances belong to the household, not to each meter register.
    Amber.householdCappedSplits = function (channels, plan, state) {
        const maps = {};
        ['general', 'feedIn'].forEach((type) => {
            maps[type] = Amber.cappedSplits(Amber.mergedChannelOfType(channels, type), plan, state);
        });
        return maps;
    };

    Amber.calculateOtherSupplierCosts = function (channelTotals, planConfig, state) {
        const caps = Amber.householdCappedSplits(channelTotals, planConfig, state);
        Object.values(channelTotals).forEach((channel) => {
            const sign = channel.type === 'feedIn' ? -1 : 1;
            const capped = caps[channel.type];
            channel.totalOtherCost = (channel.usageData || []).reduce((total, item) =>
                total + sign * Amber.otherItemCostCents(item, channel.type, planConfig, state, capped) / 100, 0);
        });
    };

    /** Split channel data into calendar months (by usage date). */
    Amber.splitChannelsByMonth = function (channelTotals) {
        const months = {};
        Object.keys(channelTotals || {}).forEach((id) => {
            const c = channelTotals[id];
            (c.usageData || []).forEach((item) => {
                const key = Amber.usageDateStr(item).substring(0, 7);
                if (!key) return;
                const month = months[key] || (months[key] = {});
                if (!month[id]) month[id] = { identifier: c.identifier, type: c.type, usageData: [] };
                month[id].usageData.push(item);
            });
        });
        return months;
    };

    function combineMonthly(results, daysKey) {
        const used = results.filter((r) => r.info && r.info.cost > 0);
        if (!used.length) return null;
        const peak = used.reduce((a, b) => (b.info.maxDemandKwh > a.info.maxDemandKwh ? b : a));
        const combined = Object.assign({}, peak.info, {
            cost: used.reduce((s, r) => s + r.info.cost, 0),
            months: used.map((r) => ({ month: r.month, cost: r.info.cost, maxDemandKwh: r.info.maxDemandKwh, maxDemandTime: r.info.maxDemandTime, days: r.info[daysKey] }))
        });
        combined[daysKey] = used.reduce((s, r) => s + (r.info[daysKey] || 0), 0);
        return combined;
    }

    /**
     * Amber (network) demand charge. Demand is billed per calendar month: each month's
     * own peak × that month's days in the period, summed across the range.
     */
    Amber.calculateDemandTariff = function (channelTotals, amberDemandCents, range) {
        // amberDemandCents: c/kW/day, or the amberRates object (each month at its own rate).
        // range { from, to } (YYYY-MM-DD): the period being priced. The bill charges demand for
        // every day of it, readings or not (like the fixed charges), so each month's days are its
        // calendar days inside the range. Without a range, the readings' first to last day is used.
        const span = range && range.from && range.to ? range : readingsSpan(channelTotals);
        const months = Amber.splitChannelsByMonth(channelTotals);
        const keys = Object.keys(months).sort();
        const daysIn = (k) => (span ? calendarDaysInMonth(k, span.from, span.to) : null);
        if (keys.length > 1) {
            const combined = combineMonthly(keys.map((k) => ({
                month: k, info: Amber.calculateMonthDemandTariff(months[k], demandCentsFor(amberDemandCents, k), daysIn(k))
            })), 'demandDays');
            return combined || { cost: 0, maxDemandKwh: 0, demandDays: 0, maxDemandTime: null };
        }
        return Amber.calculateMonthDemandTariff(channelTotals, demandCentsFor(amberDemandCents, keys[0]), keys[0] ? daysIn(keys[0]) : null);
    };

    /** First and last usage day across all channels, or null when there are no readings. */
    function readingsSpan(channelTotals) {
        let from = null;
        let to = null;
        Object.values(channelTotals || {}).forEach((c) => (c && c.usageData || []).forEach((item) => {
            const d = Amber.usageDateStr(item);
            if (!d) return;
            if (!from || d < from) from = d;
            if (!to || d > to) to = d;
        }));
        return from ? { from, to } : null;
    }

    /** Days of month monthKey (YYYY-MM) that fall within from..to (inclusive). */
    function calendarDaysInMonth(monthKey, from, to) {
        const m = Amber.monthsInRange(from, to).find((x) => x.key === monthKey);
        return m ? m.days : 0;
    }

    /**
     * All channels of one type as one channel (sites can have several general meters, e.g. E1
     * and E2). Returns the channel itself when there is only one, or null when there are none.
     */
    Amber.mergedChannelOfType = function (channelTotals, type) {
        const list = Object.values(channelTotals || {}).filter((c) => c && c.type === type);
        if (list.length <= 1) return list[0] || null;
        return {
            identifier: list.map((c) => c.identifier).join('+'),
            type,
            merged: true,
            usageData: [].concat(...list.map((c) => c.usageData || [])),
            totalKWh: list.reduce((s, c) => s + (c.totalKWh || 0), 0),
            totalAmberCost: list.reduce((s, c) => s + (c.totalAmberCost || 0), 0)
        };
    };

    /**
     * One month of Amber demand: the month's highest 30-minute demand-window peak × 2 (kW) × rate ×
     * billedDays. billedDays is the month's calendar days in the period (see calculateDemandTariff);
     * when it isn't given, the days with demand-window readings are counted.
     */
    Amber.calculateMonthDemandTariff = function (channelTotals, amberDemandCents, billedDays) {
        const generalChannel = Amber.mergedChannelOfType(channelTotals, 'general');
        const empty = { cost: 0, maxDemandKwh: 0, demandDays: 0, maxDemandTime: null };
        if (!generalChannel || !generalChannel.usageData || generalChannel.usageData.length === 0) {
            return empty;
        }

        const demandWindowUsage = generalChannel.usageData.filter((item) =>
            item.tariffInformation && item.tariffInformation.demandWindow === true
        );
        if (demandWindowUsage.length === 0) return empty;

        const thirtyMinChunks = {};
        demandWindowUsage.forEach((item) => {
            const nem = item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime);
            const parts = Amber.parseNemParts(nem);
            const key = Amber.thirtyMinBlockKey(parts);
            thirtyMinChunks[key] = (thirtyMinChunks[key] || 0) + Amber.absKwh(item.kwh);
        });

        let maxDemandKwh = 0;
        let maxDemandTime = null;
        Object.keys(thirtyMinChunks).forEach((startTime) => {
            if (thirtyMinChunks[startTime] > maxDemandKwh) {
                maxDemandKwh = thirtyMinChunks[startTime];
                maxDemandTime = startTime;
            }
        });
        if (maxDemandKwh === 0) return empty;

        const numberOfDemandDays = billedDays != null
            ? billedDays
            : new Set(demandWindowUsage.map((item) => Amber.usageDateStr(item))).size;
        const rate = amberDemandCents != null ? amberDemandCents : Amber.DEFAULT_AMBER_DEMAND_CENTS;
        const demandTariffCost = maxDemandKwh * 2 * (rate / 100) * numberOfDemandDays;

        return {
            cost: demandTariffCost,
            maxDemandKwh,
            demandDays: numberOfDemandDays,
            maxDemandTime
        };
    };

    /** Competitor demand charge, also per calendar month (clipped to the selected range). */
    Amber.calculateOtherDemandTariff = function (channelTotals, startDateStr, endDateStr, planConfig, state) {
        const months = Amber.splitChannelsByMonth(channelTotals);
        const keys = Object.keys(months).sort();
        const clipRange = (k) => {
            const y = parseInt(k.substring(0, 4), 10);
            const m = parseInt(k.substring(5, 7), 10);
            const monthStart = `${k}-01`;
            const monthEnd = `${k}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
            return {
                from: startDateStr && startDateStr > monthStart ? startDateStr : monthStart,
                to: endDateStr && endDateStr < monthEnd ? endDateStr : monthEnd
            };
        };
        if (keys.length > 1) {
            const combined = combineMonthly(keys.map((k) => {
                const { from, to } = clipRange(k);
                return { month: k, info: Amber.calculateMonthOtherDemandTariff(months[k], from, to, planConfig, state) };
            }), 'applicableDaysCount');
            return combined || { cost: 0, maxDemandKwh: 0, maxDemandTime: null, dailyCharge: 0, applicableDaysCount: 0 };
        }
        if (keys.length === 1) {
            const { from, to } = clipRange(keys[0]);
            if (from > to) return { cost: 0, maxDemandKwh: 0, maxDemandTime: null, dailyCharge: 0, applicableDaysCount: 0 };
            return Amber.calculateMonthOtherDemandTariff(months[keys[0]], from, to, planConfig, state);
        }
        return Amber.calculateMonthOtherDemandTariff(channelTotals, startDateStr, endDateStr, planConfig, state);
    };

    Amber.calculateMonthOtherDemandTariff = function (channelTotals, startDateStr, endDateStr, planConfig, state) {
        const empty = { cost: 0, maxDemandKwh: 0, maxDemandTime: null, dailyCharge: 0, applicableDaysCount: 0 };
        const demand = planConfig && planConfig.demand;
        if (!demand || !demand.e) return empty;
        const demandDays = demand.days || [];
        if (!demandDays.length) return empty;

        const generalChannel = Amber.mergedChannelOfType(channelTotals, 'general');
        if (!generalChannel || !generalChannel.usageData || generalChannel.usageData.length === 0) {
            return empty;
        }

        const demandRate = parseFloat(demand.r) || 0;
        const demandWindowUsage = generalChannel.usageData.filter((item) => {
            const parts = Amber.clockPartsForItem(item, planConfig, state);
            if (!demandDays.includes(parts.weekday)) return false;
            return Amber.timeInWindow(parts, demand.s, demand.f);
        });
        if (demandWindowUsage.length === 0) return empty;

        const thirtyMinChunks = {};
        const chunkDisplayTime = {};
        demandWindowUsage.forEach((item) => {
            const nem = item.processedTime ? item.nemTime : Amber.adjustNemTime(item.nemTime);
            const nemKey = Amber.thirtyMinBlockKey(Amber.parseNemParts(nem));
            const parts = Amber.clockPartsForItem(item, planConfig, state);
            thirtyMinChunks[nemKey] = (thirtyMinChunks[nemKey] || 0) + Amber.absKwh(item.kwh);
            if (!chunkDisplayTime[nemKey]) chunkDisplayTime[nemKey] = Amber.thirtyMinBlockKey(parts);
        });

        let maxDemandKwh = 0;
        let maxDemandTime = null;
        Object.keys(thirtyMinChunks).forEach((nemKey) => {
            if (thirtyMinChunks[nemKey] > maxDemandKwh) {
                maxDemandKwh = thirtyMinChunks[nemKey];
                maxDemandTime = chunkDisplayTime[nemKey];
            }
        });
        if (maxDemandKwh === 0) return empty;

        let applicableDaysCount = 0;
        const currentDate = new Date(startDateStr + 'T00:00:00');
        const endDate = new Date(endDateStr + 'T00:00:00');
        while (currentDate <= endDate) {
            if (demandDays.includes(currentDate.getDay())) applicableDaysCount++;
            currentDate.setDate(currentDate.getDate() + 1);
        }

        const dailyCharge = (maxDemandKwh * 2) * (demandRate / 100);
        return {
            cost: dailyCharge * applicableDaysCount,
            maxDemandKwh,
            maxDemandTime,
            dailyCharge,
            applicableDaysCount
        };
    };

    Amber.adjustForGst = function (cost, gstInclusive, isFeedIn) {
        if (!gstInclusive && !isFeedIn) return cost / 1.1;
        return cost;
    };

    Amber.shallowChannelCopy = function (channelTotals) {
        const copy = {};
        Object.keys(channelTotals).forEach((id) => {
            copy[id] = Object.assign({}, channelTotals[id]);
        });
        return copy;
    };

    /**
     * Amber's fixed rates on a date. Network charges change each 1 July, so rates.earlier
     * ({ until, connectionCents, subscriptionCents, demandCents }) applies to dates before
     * rates.earlier.until; any of its rates left blank fall back to the current ones.
     */
    Amber.amberRatesOn = function (rates, dateStr) {
        const r = rates || {};
        const e = r.earlier;
        if (!e || !e.until || !dateStr || dateStr >= e.until) return r;
        const pick = (k) => (e[k] != null && Number.isFinite(e[k]) ? e[k] : r[k]);
        return { connectionCents: pick('connectionCents'), subscriptionCents: pick('subscriptionCents'), demandCents: pick('demandCents') };
    };

    Amber.amberFixedDaily = function (amberRates, dateStr) {
        const r = Amber.amberRatesOn(amberRates, dateStr);
        return ((r.connectionCents || 0) + (r.subscriptionCents || 0)) / 100;
    };

    /** Connection and subscription ($) for every day from..to (inclusive), each day at its own rates. */
    Amber.amberFixedForPeriod = function (amberRates, from, to) {
        const r = amberRates || {};
        const days = Amber.inclusiveDayCount(from, to);
        const e = r.earlier;
        let before = 0;
        if (e && e.until && from && from < e.until) {
            before = to < e.until ? days : Amber.inclusiveDayCount(from, Amber.addDays(e.until, -1));
        }
        const old = Amber.amberRatesOn(r, from);
        const after = days - before;
        return {
            days,
            connection: ((old.connectionCents || 0) * before + (r.connectionCents || 0) * after) / 100,
            subscription: ((old.subscriptionCents || 0) * before + (r.subscriptionCents || 0) * after) / 100
        };
    };

    // Demand rate (c/kW/day) for a month: a number, or an amberRates object (dated rates).
    function demandCentsFor(ratesOrCents, monthKey) {
        if (ratesOrCents && typeof ratesOrCents === 'object') {
            const r = Amber.amberRatesOn(ratesOrCents, monthKey ? `${monthKey}-01` : null);
            // Fixed monthly demand fee (e.g. BLND1AR, Energex 3900): divide by the month's exact calendar days (incl. leap Feb).
            if (r === ratesOrCents && r.demandMonthly > 0 && monthKey && monthKey.length >= 7) {
                const y = parseInt(monthKey.substring(0, 4), 10);
                const mo = parseInt(monthKey.substring(5, 7), 10);
                const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
                if (days > 0) return r.demandMonthly / days;
            }
            // Seasonal demand rates (e.g. Endeavour summer/winter) for the current year's charges.
            const byMonth = r === ratesOrCents && r.demandByMonth;
            const m = monthKey ? parseInt(monthKey.substring(5, 7), 10) : null;
            if (byMonth && m && byMonth[m] != null) return byMonth[m];
            return r.demandCents;
        }
        return ratesOrCents;
    }
    Amber.demandCentsFor = demandCentsFor;

    Amber.computePlanTotals = function (channelTotals, planConfig, options) {
        const opts = options || {};
        const startDateStr = opts.startDateStr;
        const endDateStr = opts.endDateStr;
        const numDays = opts.numDays;
        const state = opts.state;
        const gstInclusive = opts.gstInclusive !== false;

        const temp = Amber.shallowChannelCopy(channelTotals);
        Amber.calculateOtherSupplierCosts(temp, planConfig, state);
        const otherDemand = Amber.calculateOtherDemandTariff(temp, startDateStr, endDateStr, planConfig, state);

        let otherEnergy = 0;
        Object.values(temp).forEach((c) => {
            otherEnergy += Amber.adjustForGst(c.totalOtherCost || 0, gstInclusive, c.type === 'feedIn');
        });
        const otherConnection = Amber.adjustForGst(((parseFloat(planConfig.daily) || 0) * numDays) / 100, gstInclusive, false);
        const otherDemandCost = Amber.adjustForGst(otherDemand.cost || 0, gstInclusive, false);
        const otherTotal = otherEnergy + otherConnection + otherDemandCost;

        return {
            otherTotal,
            otherEnergy,
            otherConnection,
            otherDemand,
            channels: temp
        };
    };

    Amber.precalculateDailySummaries = function (channelData, planConfig, amberRates, state) {
        const caps = Amber.householdCappedSplits(channelData, planConfig, state);
        const summaries = {};
        const monthlyDemandInfo = {};
        const allDatesWithData = new Set();

        Object.values(channelData).forEach((channel) => {
            channel.usageData.forEach((item) => {
                allDatesWithData.add(Amber.usageDateStr(item));
            });
        });

        const sortedDates = [...allDatesWithData].sort();
        sortedDates.forEach((dateStr) => {
            summaries[dateStr] = {
                totalInKwh: 0, totalOutKwh: 0,
                amberCost: 0, otherCost: 0,
                amberDemandCost: 0, otherDemandCost: 0,
                estimatedCount: 0, billableCount: 0,
                renewableWeighted: 0, renewableKwh: 0, channels: {}
            };
        });

        Object.values(channelData).forEach((channel) => {
            const capped = caps[channel.type];
            channel.usageData.forEach((item) => {
                const dateStr = Amber.usageDateStr(item);
                if (!summaries[dateStr]) return;

                const kwh = Amber.absKwh(item.kwh);
                const amberItemCost = Amber.settledFeedInItemCost(channel, item);
                const otherItemCost = Amber.otherItemCostCents(item, channel.type, planConfig, state, capped) / 100;

                if (!summaries[dateStr].channels[channel.identifier]) {
                    summaries[dateStr].channels[channel.identifier] = {
                        type: channel.type, kwh: 0, amberCost: 0, otherCost: 0
                    };
                }

                summaries[dateStr].channels[channel.identifier].kwh += kwh;
                summaries[dateStr].channels[channel.identifier].amberCost += amberItemCost;
                summaries[dateStr].amberCost += amberItemCost;

                if (Amber.isEstimatedQuality(item.quality)) summaries[dateStr].estimatedCount += 1;
                else summaries[dateStr].billableCount += 1;

                if (item.renewables != null && kwh) {
                    summaries[dateStr].renewableWeighted += (parseFloat(item.renewables) || 0) * kwh;
                    summaries[dateStr].renewableKwh += kwh;
                }

                if (channel.type === 'feedIn') {
                    summaries[dateStr].totalOutKwh += kwh;
                    summaries[dateStr].otherCost -= otherItemCost;
                    summaries[dateStr].channels[channel.identifier].otherCost -= otherItemCost;
                } else {
                    summaries[dateStr].totalInKwh += kwh;
                    summaries[dateStr].otherCost += otherItemCost;
                    summaries[dateStr].channels[channel.identifier].otherCost += otherItemCost;
                }
            });
        });

        // Allocate each settlement's export charge (each calendar month's, in Compare) in proportion
        // to its midday exports. Keep it on general usage, just as the comparison and bill do.
        const general = Object.values(channelData).find((c) => c.type === 'general');
        if (general) Object.values(channelData).forEach((channel) => {
            const settled = channel.amberFeedInSettlement;
            if (!settled || !settled.charge) return;
            channel.usageData.forEach((item) => {
                const charge = Amber.exportChargeForItem(channel, item);
                const day = summaries[Amber.usageDateStr(item)];
                if (!charge || !day) return;
                const line = day.channels[general.identifier] || (day.channels[general.identifier] = {
                    type: 'general', kwh: 0, amberCost: 0, otherCost: 0
                });
                day.amberCost += charge;
                line.amberCost += charge;
            });
        });

        const monthlyData = {};
        Object.keys(channelData).forEach((channelId) => {
            channelData[channelId].usageData.forEach((item) => {
                const monthKey = Amber.usageDateStr(item).substring(0, 7);
                if (!monthlyData[monthKey]) monthlyData[monthKey] = {};
                if (!monthlyData[monthKey][channelId]) {
                    monthlyData[monthKey][channelId] = {
                        identifier: channelData[channelId].identifier,
                        type: channelData[channelId].type,
                        usageData: []
                    };
                }
                monthlyData[monthKey][channelId].usageData.push(item);
            });
        });

        const demandDays = (planConfig.demand && planConfig.demand.days) || [];

        Object.keys(monthlyData).forEach((monthKey) => {
            const monthChannelData = monthlyData[monthKey];
            const year = parseInt(monthKey.substring(0, 4), 10);
            const month = parseInt(monthKey.substring(5, 7), 10) - 1;
            const monthStartDate = new Date(year, month, 1);
            const monthEndDate = new Date(year, month + 1, 0);
            const monthStartDateStr = Amber.formatForInput(monthStartDate);
            const monthEndDateStr = Amber.formatForInput(monthEndDate);

            const amberDemandInfoMonth = Amber.calculateDemandTariff(
                monthChannelData, amberRates, { from: monthStartDateStr, to: monthEndDateStr }
            );
            const otherDemandInfoMonth = Amber.calculateOtherDemandTariff(
                monthChannelData, monthStartDateStr, monthEndDateStr, planConfig, state
            );

            monthlyDemandInfo[monthKey] = { amber: amberDemandInfoMonth, other: otherDemandInfoMonth };

            const amberDailyDemandCost = (amberDemandInfoMonth && amberDemandInfoMonth.demandDays > 0)
                ? (amberDemandInfoMonth.cost / amberDemandInfoMonth.demandDays) : 0;
            const otherDailyDemandCharge = otherDemandInfoMonth ? otherDemandInfoMonth.dailyCharge : 0;

            // Amber's demand is charged on every day (see calculateDemandTariff), so each day shows its share.
            const loopDate = new Date(monthStartDate);
            while (loopDate <= monthEndDate) {
                const dateStr = Amber.formatForInput(loopDate);
                if (summaries[dateStr]) {
                    summaries[dateStr].amberDemandCost = amberDailyDemandCost;
                    if (demandDays.includes(loopDate.getDay())) {
                        summaries[dateStr].otherDemandCost = otherDailyDemandCharge;
                    }
                }
                loopDate.setDate(loopDate.getDate() + 1);
            }
        });

        return { summaries, monthlyDemandInfo };
    };

    Amber.EXPORT_TARIFFS = {
        EA029: {
            clock: 'local',
            timeZone: 'Australia/Sydney',
            middayStart: '10:00',
            middayEnd: '15:00',
            // Export charge 1.23 c/kWh ex GST (bill "Export Charge Energy" 0.0123 $/kWh).
            chargeIncGst: 1.3552,
            chargeExGst: 1.232,
            belKwhPerDay: 6.83,
            // Evening export reward window. Amber's feed-in prices already include the reward,
            // so it is only measured (for Bill Check), never credited again.
            rewardStart: '16:00',
            rewardEnd: '21:00'
        }
    };

    Amber.intervalEndInWindow = function (parts, startHHMM, endHHMM) {
        if (!parts || !startHHMM || !endHHMM) return false;
        const t = parts.timeValue;
        const start = parseInt(String(startHHMM).replace(':', ''), 10);
        const end = parseInt(String(endHHMM).replace(':', ''), 10);
        if (start < end) return t > start && t <= end;
        return t > start || t <= end;
    };

    Amber.resolveExportTariff = function (site, channel) {
        const code = (channel && channel.tariff) || '';
        if (Amber.EXPORT_TARIFFS[code]) return Amber.EXPORT_TARIFFS[code];
        const channels = (site && site.channels) || [];
        for (let i = 0; i < channels.length; i++) {
            const t = channels[i] && channels[i].tariff;
            if (t && Amber.EXPORT_TARIFFS[t] && (channels[i].type === 'feedIn' || !channel)) {
                return Amber.EXPORT_TARIFFS[t];
            }
        }
        if (site && !(site.local && site.estimate && !site.estimate.exportCode)
            && Amber.canonicalNetwork(site.network) === 'ausgrid' && channel && channel.type === 'feedIn') {
            return Amber.EXPORT_TARIFFS.EA029;
        }
        return null;
    };

    /**
     * Settle a feed-in channel's export tariff the way the bill does. With range ({ from, to },
     * inclusive dates) each calendar month is settled on its own, as Amber bills it: that month's
     * midday exports against the free allowance for its days in the range (months: { 'YYYY-MM':
     * { days, middayKwh, chargedKwh, charge } }). Without a range the whole period is one
     * settlement over numDays (one bill, or one month).
     */
    Amber.settleAmberFeedIn = function (channel, site, numDays, range) {
        if (!channel || channel.type !== 'feedIn') return null;
        const tariff = Amber.resolveExportTariff(site, channel);
        if (!tariff) return null;
        const days = Number(numDays) || 0;
        const opts = { clock: tariff.clock || 'local', timeZone: tariff.timeZone || 'Australia/Sydney' };
        const byMonth = range && range.from && range.to ? Object.create(null) : null;
        let intervalCost = 0;
        let middayKwh = 0;
        let rewardKwh = 0;
        (channel.usageData || []).forEach((item) => {
            const kwh = Amber.absKwh(item.kwh);
            const perKwh = parseFloat(item.perKwh) || 0;
            intervalCost += (perKwh / 100) * kwh;
            const parts = Amber.itemClockParts(item, opts);
            if (Amber.intervalEndInWindow(parts, tariff.middayStart, tariff.middayEnd)) {
                middayKwh += kwh;
                if (byMonth) {
                    const key = Amber.usageDateStr(item).substring(0, 7);
                    byMonth[key] = (byMonth[key] || 0) + kwh;
                }
            }
            if (tariff.rewardStart && Amber.intervalEndInWindow(parts, tariff.rewardStart, tariff.rewardEnd)) {
                rewardKwh += kwh;
            }
        });
        /*
         * Amber's feed-in prices already net the network export charge off every midday kWh
         * (ex GST; feed-in carries no GST) and add the evening reward. The bill instead charges
         * only midday exports above the basic export level (BEL), as usage with GST. So: add the
         * embedded charge back onto the credit for all midday kWh, and charge the kWh above BEL
         * on usage. Checked against an Amber bill: credit $6.70, export charge $0.26 ex GST.
         */
        const belPerDay = tariff.belKwhPerDay || 0;
        const exRate = tariff.chargeExGst != null ? tariff.chargeExGst : (tariff.chargeIncGst || 0) / 1.1;
        const rate = tariff.chargeIncGst != null ? tariff.chargeIncGst : exRate * 1.1;
        let chargedKwh;
        let months = null;
        if (byMonth) {
            months = {};
            chargedKwh = 0;
            const add = (key, monthDays) => {
                const kwh = byMonth[key] || 0;
                const over = Math.max(0, kwh - belPerDay * monthDays);
                months[key] = { days: monthDays, middayKwh: kwh, chargedKwh: over, charge: over * rate / 100 };
                chargedKwh += over;
            };
            Amber.monthsInRange(range.from, range.to).forEach((m) => add(m.key, m.days));
            // Readings outside the range (there shouldn't be any) get no allowance.
            Object.keys(byMonth).forEach((key) => { if (!months[key]) add(key, 0); });
        } else {
            chargedKwh = Math.max(0, middayKwh - belPerDay * days);
        }
        const freeKwh = middayKwh - chargedKwh;
        const addBack = middayKwh * exRate / 100;
        const charge = chargedKwh * rate / 100;
        return {
            tariff,
            cost: intervalCost - addBack,
            intervalCost,
            rewardKwh,
            middayKwh,
            freeKwh,
            chargedKwh,
            charge,
            addBack,
            chargeRate: rate,
            months
        };
    };

    Amber.exportSettlementShare = function (channel, item) {
        const s = channel.amberFeedInSettlement;
        if (!s || !s.middayKwh) return 0;
        const t = s.tariff;
        const parts = Amber.itemClockParts(item, { clock: t.clock || 'local', timeZone: t.timeZone || 'Australia/Sydney' });
        return Amber.intervalEndInWindow(parts, t.middayStart, t.middayEnd) ? Amber.absKwh(item.kwh) / s.middayKwh : 0;
    };

    /** The export charge ($) that falls on one interval: its share of its settlement's midday exports. */
    Amber.exportChargeForItem = function (channel, item) {
        const s = channel.amberFeedInSettlement;
        if (!s || !s.charge) return 0;
        if (!s.months) return s.charge * Amber.exportSettlementShare(channel, item);
        const month = s.months[Amber.usageDateStr(item).substring(0, 7)];
        if (!month || !month.charge || !month.middayKwh) return 0;
        // exportSettlementShare is the interval's share of every midday kWh; rescale to its month.
        return month.charge * Amber.exportSettlementShare(channel, item) * s.middayKwh / month.middayKwh;
    };

    Amber.settledFeedInItemCost = function (channel, item) {
        const raw = Amber.absKwh(item.kwh) * (parseFloat(item.perKwh) || 0) / 100;
        const s = channel.type === 'feedIn' && channel.amberFeedInSettlement;
        return s ? raw - s.addBack * Amber.exportSettlementShare(channel, item) : raw;
    };

    /**
     * Settle every feed-in channel (see settleAmberFeedIn) and book any export charge on general
     * usage. range ({ from, to }): settle each calendar month in it on its own, as Compare, month
     * by month and the planner do; leave it out to settle numDays as one period (a bill).
     */
    Amber.applyAmberFeedInSettlement = function (channelTotals, site, numDays, range) {
        Object.keys(channelTotals || {}).forEach((id) => {
            const channel = channelTotals[id];
            if (channel.amberFeedInSettlement) {
                channel.totalAmberCost += channel.amberFeedInSettlement.addBack || 0;
                delete channel.amberFeedInSettlement;
            }
            if (channel.amberExportCharge) {
                channel.totalAmberCost -= channel.amberExportCharge;
                channel.amberExportCharge = 0;
                channel.amberExportChargeKwh = 0;
                channel.amberExportChargeRate = 0;
            }
        });
        Object.keys(channelTotals || {}).forEach((id) => {
            const channel = channelTotals[id];
            const settled = Amber.settleAmberFeedIn(channel, site, numDays, range);
            if (!settled) return;
            channel.totalAmberCost = settled.cost;
            channel.amberFeedInSettlement = settled;
            if (settled.charge > 0) {
                const general = Object.keys(channelTotals).map((key) => channelTotals[key])
                    .find((c) => c.type === 'general');
                if (general) {
                    general.totalAmberCost += settled.charge;
                    general.amberExportCharge = (general.amberExportCharge || 0) + settled.charge;
                    general.amberExportChargeKwh = (general.amberExportChargeKwh || 0) + settled.chargedKwh;
                    general.amberExportChargeRate = settled.chargeRate;
                }
            }
        });
    };

    Amber.processUsageData = function (usageArray, channelTotalsObject, shouldCalculateTotals) {
        usageArray.forEach((item) => {
            if (!item.processedTime) {
                item.nemTime = Amber.adjustNemTime(item.nemTime);
                item.processedTime = true;
            }
            const channelId = item.channelIdentifier;
            if (!channelTotalsObject[channelId]) return;
            const channelData = channelTotalsObject[channelId];
            const kwh = Amber.absKwh(item.kwh);
            const perKwh = parseFloat(item.perKwh) || 0;
            if (shouldCalculateTotals) {
                channelData.totalKWh += kwh;
                channelData.totalAmberCost += (perKwh / 100) * kwh;
            }
            channelData.usageData.push(item);
        });
    };

    Amber.emptyChannel = function (channel) {
        return {
            identifier: channel.identifier,
            type: channel.type,
            tariff: channel.tariff,
            totalKWh: 0,
            totalAmberCost: 0,
            totalOtherCost: 0,
            usageData: []
        };
    };

    const WHAT_IF_WINDOWS = {
        overnight: [0, 6],
        solar: [10, 15],
        evening: [18, 22]
    };

    /**
     * Layer optional "What-If" future appliance usage (electric car, heat-pump hot water) onto
     * processed channelTotals for Compare / Free?. Keeps `baseKwh` on every interval so toggling
     * What-If settings re-runs cleanly without re-fetching.
     */
    Amber.applyWhatIfLoads = function (channelTotals, opts, state) {
        if (!channelTotals) return { addedKwh: 0 };
        const o = opts || {};
        const evKm = parseFloat(o.evKm) || 0;
        const hwMode = o.hotWater || '';
        const general = Object.values(channelTotals).find((c) => c.type === 'general');
        if (!general || !Array.isArray(general.usageData) || !general.usageData.length) return { addedKwh: 0 };

        // Restore base kWh first on every channel, clearing stale cap/settlement state.
        Object.values(channelTotals).forEach((ch) => {
            if (capCache && ch.usageData) capCache.delete(ch.usageData);
            delete ch.amberFeedInSettlement;
            ch.amberExportCharge = 0;
            ch.amberExportChargeKwh = 0;
            ch.amberExportChargeRate = 0;
            let sumKwh = 0;
            let sumAmber = 0;
            (ch.usageData || []).forEach((item) => {
                if (item.baseKwh == null) item.baseKwh = Amber.absKwh(item.kwh);
                item.kwh = item.baseKwh;
                const k = item.baseKwh;
                sumKwh += k;
                sumAmber += ((parseFloat(item.perKwh) || 0) / 100) * k;
            });
            ch.totalKWh = sumKwh;
            ch.totalAmberCost = sumAmber;
        });

        if (!(evKm > 0) && !hwMode) return { addedKwh: 0 };

        const tz = Amber.STATE_TIMEZONES[state] || 'Australia/Sydney';
        const clockOpts = { clock: 'local', timeZone: tz };
        const byDay = Object.create(null);
        general.usageData.forEach((item) => {
            const parts = Amber.itemClockParts(item, clockOpts);
            const d = Amber.usageDateStr(item) || parts.dateStr;
            if (!byDay[d]) byDay[d] = [];
            byDay[d].push({ item, parts });
        });
        const feedInChannels = Object.values(channelTotals).filter((ch) => ch && ch.type === 'feedIn');
        const feedInByTime = Object.create(null);
        feedInChannels.forEach((ch) => {
            (ch.usageData || []).forEach((item) => {
                if (!item.nemTime) return;
                if (!feedInByTime[item.nemTime]) feedInByTime[item.nemTime] = [];
                feedInByTime[item.nemTime].push(item);
            });
        });
        const addLoadToSlot = (genItem, amount) => {
            let rem = amount;
            const slotExports = genItem.nemTime && feedInByTime[genItem.nemTime];
            if (slotExports) {
                for (let i = 0; i < slotExports.length && rem > 1e-12; i++) {
                    const take = Math.min(slotExports[i].kwh, rem);
                    if (take > 0) {
                        slotExports[i].kwh -= take;
                        rem -= take;
                    }
                }
            }
            if (rem > 0) genItem.kwh += rem;
        };

        const evDaily = evKm > 0 ? (evKm / 365) * 0.17 * 1.1 : 0;
        const evWin = WHAT_IF_WINDOWS[o.evCharge] || WHAT_IF_WINDOWS.overnight;
        const hwDaily = hwMode === 'heatpump' ? ((parseFloat(o.people) || 3) * 3.5) / 3.5 : 0;
        const hwWin = WHAT_IF_WINDOWS[o.hotWaterRun] || WHAT_IF_WINDOWS.solar;

        let addedKwh = 0;
        Object.keys(byDay).forEach((d) => {
            const list = byDay[d];
            const inWindow = (win) => list.filter(({ parts }) => {
                const h = parts.hours + parts.minutes / 60;
                return win[0] < win[1] ? (h >= win[0] && h < win[1]) : (h >= win[0] || h < win[1]);
            });
            if (evDaily > 0) {
                const slots = inWindow(evWin);
                if (slots.length) {
                    const add = evDaily / slots.length;
                    slots.forEach(({ item }) => { addLoadToSlot(item, add); addedKwh += add; });
                }
            }
            if (hwDaily > 0) {
                const slots = inWindow(hwWin);
                if (slots.length) {
                    const add = hwDaily / slots.length;
                    slots.forEach(({ item }) => { addLoadToSlot(item, add); addedKwh += add; });
                }
            }
        });

        [general, ...feedInChannels].forEach((ch) => {
            let sumKwh = 0;
            let sumAmber = 0;
            (ch.usageData || []).forEach((item) => {
                const k = Amber.absKwh(item.kwh);
                sumKwh += k;
                sumAmber += ((parseFloat(item.perKwh) || 0) / 100) * k;
            });
            ch.totalKWh = sumKwh;
            ch.totalAmberCost = sumAmber;
        });
        return { addedKwh };
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
