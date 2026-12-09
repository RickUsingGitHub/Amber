(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Re-scheduling estimate for free-window plans.
     *
     * The comparison tables price the meter data exactly as it happened on Amber. With a home
     * battery or flexible loads (EV, pool pump, hot water) that is pessimistic for free-window
     * plans: they would run in the plan's free window, and a battery would export in its best
     * feed-in window. This re-times the real interval data day by day:
     *
     *   1. Shift out-of-window grid use into the free window (most expensive first), limited by
     *      a daily shift budget, the window's daily cap and an import power limit. The part of
     *      the budget the battery can hold costs 1/round-trip in the window; anything beyond
     *      the battery is load that moves itself (EV, pool, hot water) and costs no losses.
     *   2. With a battery: use its exports (evening/overnight) to cover remaining grid use
     *      priced above the plan's best feed-in rate instead of exporting.
     *   3. With a battery: move its remaining exports into the plan's best feed-in window, up
     *      to its daily cap and an export power limit.
     *   4. With a battery: spend any battery budget and window room left on extra exports into
     *      that window, charged for free in the free window.
     *
     * Battery size: params.batteryKwh (0 = no battery, so only load is moved and nothing is
     * exported from a battery; null = big enough for the budget).
     *
     * It needs no battery telemetry, so it is an estimate: midday solar exports stay put, and
     * a day's budget is assumed available whatever happened the day before.
     */
    Amber.REDISPATCH_DEFAULTS = {
        budgets: [10, 20, 30],
        rte: 90,
        windowKw: 13,
        exportKw: 5,
        batteryExportStart: '17:00',
        batteryExportEnd: '08:00',
        batteryKwh: null
    };

    /*
     * Signs of a home battery in meter data: exports when solar can't be running. Dark means
     * 9pm–5am local in any month, or after 6:30pm in May–August (sunset in every NEM region is
     * before then in winter), or a 2 kW+ export after 7:30pm. Solar-only homes never export then.
     */
    function darkExport(parts, item) {
        const t = parts.timeValue;
        if (t >= 2100 || t < 500) return true;
        if (parts.month >= 5 && parts.month <= 8 && t >= 1830) return true;
        const hours = (parseFloat(item.duration) || 30) / 60;
        return t >= 1930 && Amber.absKwh(item.kwh) / hours >= 2;
    }

    /** { days, darkDays, likely, maxDarkKwh } from the feed-in channels' intervals. */
    Amber.detectBattery = function (channelTotals, state) {
        const all = Object.create(null);
        const dark = Object.create(null);
        Object.keys(channelTotals || {}).forEach((id) => {
            const c = channelTotals[id];
            if (!c || c.type !== 'feedIn') return;
            (c.usageData || []).forEach((item) => {
                // "After dark" goes by the local clock, but days are counted as everywhere else in
                // the app (the reading's own date), so a year is 365 days here too: with daylight
                // saving, local dates would add a day at the end.
                const parts = Amber.clockPartsForItem(item, null, state);
                const date = Amber.usageDateStr(item);
                all[date] = true;
                const kwh = Amber.absKwh(item.kwh);
                if (kwh > 0 && darkExport(parts, item)) dark[date] = (dark[date] || 0) + kwh;
            });
        });
        const days = Object.keys(all).length;
        const darkDates = Object.keys(dark).filter((d) => dark[d] >= 0.3);
        const maxDarkKwh = darkDates.reduce((m, d) => Math.max(m, dark[d]), 0);
        return { days, darkDays: darkDates.length, likely: darkDates.length >= 3 && darkDates.length >= days * 0.02, maxDarkKwh };
    };

    function minutes(hhmm) {
        const s = String(hhmm || '00:00');
        return parseInt(s.substring(0, 2), 10) * 60 + parseInt(s.substring(3, 5), 10);
    }

    /** Hours of the given windows that apply on a weekday/month (overlapping windows merged; overnight wraps). */
    Amber.windowHoursOn = function (windows, weekday, month) {
        const spans = [];
        (windows || []).forEach((w) => {
            const days = w.days || [];
            if (days.length && !days.includes(weekday)) return;
            const months = w.months || [];
            if (months.length && !months.includes(month)) return;
            const s = minutes(w.start);
            const rawF = minutes(w.end);
            const f = rawF === 1439 ? 1440 : rawF;
            if (s === f) return;
            if (f > s) {
                spans.push([s, f]);
            } else {
                spans.push([s, 1440]);
                if (f > 0) spans.push([0, f]);
            }
        });
        if (!spans.length) return 0;
        spans.sort((a, b) => a[0] - b[0]);
        let total = 0;
        let curS = spans[0][0];
        let curE = spans[0][1];
        for (let i = 1; i < spans.length; i++) {
            if (spans[i][0] <= curE) {
                if (spans[i][1] > curE) curE = spans[i][1];
            } else {
                total += curE - curS;
                curS = spans[i][0];
                curE = spans[i][1];
            }
        }
        total += curE - curS;
        return total / 60;
    };

    function premiumFeedInWindows(planConfig) {
        const base = parseFloat(planConfig && planConfig.feedIn) || 0;
        let maxRate = base;
        ((planConfig && planConfig.feedInWindows) || []).forEach((w) => {
            const rate = parseFloat(w.rate) || 0;
            if (rate > maxRate) maxRate = rate;
        });
        if (!(maxRate > base)) return [];
        return ((planConfig && planConfig.feedInWindows) || []).filter((w) => (parseFloat(w.rate) || 0) === maxRate);
    }

    /** The plan's best time-varying feed-in window (rate above its default feed-in), or null. */
    Amber.premiumFeedInWindow = function (planConfig) {
        return premiumFeedInWindows(planConfig)[0] || null;
    };

    Amber.planHasFreeWindow = function (planConfig) {
        const free = planConfig && planConfig.rateType === 'tou' && planConfig.tou && planConfig.tou.free;
        return !!(free && (free.windows || []).length);
    };

    function cloneChannel(channel) {
        return Object.assign({}, channel, {
            usageData: (channel.usageData || []).map((item) => Object.assign({}, item, { kwh: Amber.absKwh(item.kwh) }))
        });
    }

    function scaleItems(items, factor) {
        if (factor >= 1) return;
        items.forEach((item) => { item.kwh *= Math.max(0, factor); });
    }

    /**
     * Allocate kWh across slots without exceeding limitKw per interval. When feedInByTime is passed
     * (free-window import), slots with no opposing solar export are filled first, and any remaining
     * import in a solar-export slot absorbs that export first so a slot never both imports and exports.
     */
    function feedInKwh(feedInByTime, nemTime) {
        const list = feedInByTime && feedInByTime[nemTime];
        if (!list) return 0;
        let total = 0;
        for (let i = 0; i < list.length; i++) total += list[i].kwh;
        return total;
    }

    function absorbFeedIn(feedInByTime, nemTime, amount) {
        const list = feedInByTime && feedInByTime[nemTime];
        if (!list || amount <= 0) return 0;
        let left = amount;
        for (let i = 0; i < list.length && left > 1e-12; i++) {
            const take = Math.min(list[i].kwh, left);
            list[i].kwh -= take;
            left -= take;
        }
        return amount - left;
    }

    function spreadCapped(items, kwh, limitKw, feedInByTime, maxGridKwh) {
        if (!items.length || kwh <= 0) return;
        let left = kwh;
        let gridLeft = maxGridKwh != null ? Math.max(0, maxGridKwh) : Infinity;
        const slotItem = (entry) => (entry.primary ? entry.primary : entry);
        const slotExisting = (entry) => (entry.items ? entry.items.reduce((s, it) => s + it.kwh, 0) : entry.kwh);
        const gridCapOf = (entry) => {
            const item = slotItem(entry);
            return limitKw != null && limitKw >= 0 ? limitKw * ((parseFloat(item.duration) || 30) / 60) : Infinity;
        };
        const slotRoom = (entry, mode) => {
            const item = slotItem(entry);
            if (mode === 'solar') return feedInKwh(feedInByTime, item.nemTime);
            return Math.max(0, gridCapOf(entry) - slotExisting(entry));
        };
        const addToSlot = (entry, delta, mode) => {
            const item = slotItem(entry);
            if (mode === 'solar') return absorbFeedIn(feedInByTime, item.nemTime, delta);
            const addGrid = Math.min(delta, gridLeft);
            item.kwh += addGrid;
            gridLeft -= addGrid;
            return addGrid;
        };
        const passes = feedInByTime
            ? [
                { list: items.filter((it) => feedInKwh(feedInByTime, slotItem(it).nemTime) <= 1e-9), mode: 'grid' },
                { list: items.filter((it) => feedInKwh(feedInByTime, slotItem(it).nemTime) > 1e-9), mode: 'solar' },
                { list: items, mode: 'grid' }
            ]
            : [{ list: items, mode: 'grid' }];
        for (let p = 0; p < passes.length && left > 1e-12; p++) {
            const { list, mode } = passes[p];
            if (!list.length) continue;
            for (let iter = 0; iter < 12 && left > 1e-12; iter++) {
                const cap = mode === 'grid' ? Math.min(left, gridLeft) : left;
                if (cap <= 1e-12) break;
                const rooms = list.map((it) => slotRoom(it, mode));
                let active = 0;
                for (let i = 0; i < rooms.length; i++) if (rooms[i] > 1e-12) active++;
                if (!active) break;
                const share = cap / active;
                let used = 0;
                for (let i = 0; i < list.length; i++) {
                    if (rooms[i] <= 1e-12) continue;
                    const want = Math.min(rooms[i], share);
                    used += addToSlot(list[i], want, mode);
                }
                left -= used;
                if (used <= 1e-12) break;
            }
        }
    }

    /**
     * Re-timed copy of channelTotals for a free-window plan, or null if the plan has no free
     * window. params: { budgetKwh, rte (%), windowKw, exportKw, batteryExportStart/End }.
     * The originals are not modified.
     */
    Amber.redispatchForPlan = function (channelTotals, planConfig, state, params) {
        if (!Amber.planHasFreeWindow(planConfig)) return null;
        const p = Object.assign({}, Amber.REDISPATCH_DEFAULTS, params || {});
        const rte = Math.min(1, Math.max(0.5, (parseFloat(p.rte) || 90) / 100));
        const budgetPerDay = Math.max(0, parseFloat(p.budgetKwh) || 0);
        const windowKw = Math.max(0, parseFloat(p.windowKw) || 0);
        const exportKw = Math.max(0, parseFloat(p.exportKw) || 0);
        const batteryCap = p.batteryKwh == null || p.batteryKwh === '' ? Infinity : Math.max(0, parseFloat(p.batteryKwh) || 0);
        const hasBattery = batteryCap > 0;
        const tou = planConfig.tou;
        const fallback = parseFloat(planConfig.flat) || 0;
        const freeRate = parseFloat(tou.free.rate) || 0;
        const freeCap = parseFloat(tou.free.capKwh) > 0 ? parseFloat(tou.free.capKwh) : Infinity;
        const premiums = premiumFeedInWindows(planConfig);
        const premium = premiums[0] || null;
        const premiumRate = premium ? parseFloat(premium.rate) || 0 : null;
        const premiumCap = premium && parseFloat(premium.capKwh) > 0 ? parseFloat(premium.capKwh) : Infinity;
        const defaultFit = parseFloat(planConfig.feedIn) || 0;

        const out = {};
        const days = Object.create(null);
        const feedInByTime = Object.create(null);
        const day = (dateStr, parts) => days[dateStr] || (days[dateStr] = {
            parts, free: [], freeByTime: Object.create(null), freeSlots: [], loads: Object.create(null),
            premium: [], premiumByTime: Object.create(null), premiumSlots: [], premiumBattery: [], battery: []
        });

        Object.keys(channelTotals || {}).forEach((id) => {
            const src = channelTotals[id];
            if (src.type !== 'general' && src.type !== 'feedIn') { out[id] = src; return; }
            const copy = out[id] = cloneChannel(src);
            copy.usageData.forEach((item) => {
                const parts = Amber.clockPartsForItem(item, planConfig, state);
                const d = day(parts.dateStr, parts);
                if (copy.type === 'general') {
                    const cls = Amber.getTouPeriod(parts, tou, fallback);
                    if (cls.period === 'free') {
                        d.free.push(item);
                        let slot = d.freeByTime[item.nemTime];
                        if (!slot) {
                            slot = { primary: item, items: [] };
                            d.freeByTime[item.nemTime] = slot;
                            d.freeSlots.push(slot);
                        }
                        slot.items.push(item);
                        return;
                    }
                    const key = String(cls.rate);
                    const bucket = d.loads[key] || (d.loads[key] = { rate: cls.rate, items: [], kwh: 0 });
                    bucket.items.push(item);
                    bucket.kwh += item.kwh;
                } else {
                    (feedInByTime[item.nemTime] || (feedInByTime[item.nemTime] = [])).push(item);
                    const inBattWin = Amber.timeInWindow(parts, p.batteryExportStart, p.batteryExportEnd);
                    if (premiums.some((w) => Amber.windowMatches(w, parts))) {
                        d.premium.push(item);
                        let pSlot = d.premiumByTime[item.nemTime];
                        if (!pSlot) {
                            pSlot = { primary: item, items: [] };
                            d.premiumByTime[item.nemTime] = pSlot;
                            d.premiumSlots.push(pSlot);
                        }
                        pSlot.items.push(item);
                        if (inBattWin) d.premiumBattery.push(item);
                    } else if (inBattWin) {
                        d.battery.push(item);
                    }
                }
            });
        });

        const summary = { days: 0, shiftedKwh: 0, loadShiftedKwh: 0, redirectedKwh: 0, retimedKwh: 0, extraExportKwh: 0, addedWindowImportKwh: 0 };
        const sum = (items) => items.reduce((s, item) => s + item.kwh, 0);

        Object.keys(days).forEach((dateStr) => {
            const d = days[dateStr];
            summary.days += 1;
            const solarInFree = d.freeSlots.reduce((s, slot) => s + feedInKwh(feedInByTime, slot.primary.nemTime), 0);
            const freeHeadroom = d.freeSlots.reduce((s, slot) => {
                const slotCap = windowKw * ((parseFloat(slot.primary.duration) || 30) / 60);
                const existing = slot.items.reduce((a, it) => a + it.kwh, 0);
                const exp = feedInKwh(feedInByTime, slot.primary.nemTime);
                return s + Math.max(0, slotCap - existing) + exp;
            }, 0);
            const gridCapRoom = freeCap === Infinity ? Infinity : Math.max(0, freeCap - sum(d.free));
            const capRoom = gridCapRoom === Infinity ? Infinity : gridCapRoom + solarInFree;
            let room = d.freeSlots.length ? Math.max(0, Math.min(capRoom, freeHeadroom)) : 0;
            // The battery holds what it can of the budget; the rest is load that moves itself.
            let budget = Math.min(budgetPerDay, batteryCap);
            let loadBudget = budgetPerDay - budget;
            let battUsed = 0;
            let windowImport = 0;
            const loads = Object.keys(d.loads).map((k) => d.loads[k]).sort((a, b) => b.rate - a.rate);
            loads.forEach((b) => { b.left = b.kwh; });

            const shift = (bucket) => {
                if (bucket.rate > freeRate) {
                    const direct = Math.min(bucket.left, loadBudget, room);
                    if (direct > 0) {
                        bucket.left -= direct;
                        loadBudget -= direct;
                        room -= direct;
                        windowImport += direct;
                        summary.shiftedKwh += direct;
                        summary.loadShiftedKwh += direct;
                    }
                }
                if (bucket.rate > freeRate / rte) {
                    const m = Math.min(bucket.left, budget, room * rte, Math.max(0, batteryCap - battUsed));
                    if (m <= 0) return;
                    bucket.left -= m;
                    budget -= m;
                    battUsed += m;
                    room -= m / rte;
                    windowImport += m / rte;
                    summary.shiftedKwh += m;
                }
            };

            const hasPremiumToday = d.premium.length > 0 && premiumRate != null;
            const dayExportValue = hasPremiumToday ? premiumRate : defaultFit;

            // 1. Shift grid use worth more than an export into the free window.
            loads.filter((b) => b.rate > freeRate && (!hasPremiumToday || b.rate > premiumRate)).forEach(shift);

            // 2. Battery exports cover remaining grid use priced above the day's export value.
            // Without a battery, evening exports are solar and stay where they are; afternoon solar
            // inside a wide premium window (outside batteryExportStart..End) is also left alone.
            const batteryKwh = hasBattery ? sum(d.battery) : 0;
            const premiumBattKwh = hasBattery ? sum(d.premiumBattery) : 0;
            const premiumNonBattKwh = sum(d.premium) - premiumBattKwh;
            let batteryLeft = batteryKwh;
            let premiumBattLeft = premiumBattKwh;
            if (hasBattery) loads.filter((b) => b.rate > dayExportValue).forEach((b) => {
                let capLeft = Math.max(0, batteryCap - battUsed);
                const fromBattery = Math.min(b.left, batteryLeft, capLeft);
                b.left -= fromBattery;
                batteryLeft -= fromBattery;
                battUsed += fromBattery;
                capLeft -= fromBattery;
                const fromPremium = Math.min(b.left, premiumBattLeft, capLeft);
                b.left -= fromPremium;
                premiumBattLeft -= fromPremium;
                battUsed += fromPremium;
                summary.redirectedKwh += fromBattery + fromPremium;
            });

            // 3. Move remaining battery exports into the best feed-in window (respecting per-slot exportKw & cap).
            const premiumLeft = premiumNonBattKwh + premiumBattLeft;
            const premHeadroom = d.premiumSlots.reduce((s, slot) => {
                const slotCap = exportKw * ((parseFloat(slot.primary.duration) || 30) / 60);
                // Account for any reduction on premiumBattery items scaled back in Step 2.
                const cur = slot.items.reduce((a, it) => a + ((premiumBattKwh > 0 && d.premiumBattery.includes(it))
                    ? it.kwh * (premiumBattLeft / premiumBattKwh) : it.kwh), 0);
                return s + Math.max(0, slotCap - cur);
            }, 0);
            let exportRoom = hasBattery && hasPremiumToday
                ? Math.max(0, Math.min(premiumCap - premiumLeft, premHeadroom))
                : 0;
            const retimed = Math.min(batteryLeft, exportRoom, Math.max(0, batteryCap - battUsed));
            batteryLeft -= retimed;
            battUsed += retimed;
            exportRoom -= retimed;
            summary.retimedKwh += retimed;

            // Any leftover battery export that couldn't fit in the premium window can still offset load > defaultFit.
            if (hasBattery && batteryLeft > 1e-9 && dayExportValue > defaultFit) {
                loads.filter((b) => b.rate > defaultFit && b.left > 0).forEach((b) => {
                    const fromLeftover = Math.min(b.left, batteryLeft, Math.max(0, batteryCap - battUsed));
                    if (fromLeftover <= 0) return;
                    b.left -= fromLeftover;
                    batteryLeft -= fromLeftover;
                    battUsed += fromLeftover;
                    summary.redirectedKwh += fromLeftover;
                });
            }

            // 4. Spend what is left: extra exports where the window pays more than free-window charging costs.
            let extraExport = 0;
            if (hasBattery && hasPremiumToday && premiumRate > freeRate / rte) {
                const x = Math.min(exportRoom, budget, room * rte, Math.max(0, batteryCap - battUsed));
                if (x > 0) {
                    extraExport = x;
                    // eslint-disable-next-line no-useless-assignment -- keeps the tally right for any step added after this one
                    exportRoom -= x;
                    budget -= x;
                    battUsed += x;
                    room -= x / rte;
                    windowImport += x / rte;
                    summary.extraExportKwh += x;
                }
            }
            loads.filter((b) => b.rate > freeRate && b.left > 0).forEach(shift);

            // Write the day back onto the copied intervals.
            loads.forEach((b) => { if (b.kwh > 0) scaleItems(b.items, b.left / b.kwh); });
            spreadCapped(d.freeSlots, windowImport, windowKw, feedInByTime, gridCapRoom);
            summary.addedWindowImportKwh += windowImport;
            if (batteryKwh > 0) scaleItems(d.battery, batteryLeft / batteryKwh);
            if (premiumBattKwh > 0) scaleItems(d.premiumBattery, premiumBattLeft / premiumBattKwh);
            spreadCapped(d.premiumSlots, retimed + extraExport, exportKw, null);
        });

        Object.keys(out).forEach((id) => {
            const c = out[id];
            if (c.type !== 'general' && c.type !== 'feedIn') return;
            c.totalKWh = c.usageData.reduce((s, item) => s + item.kwh, 0);
        });
        return { channels: out, summary };
    };

    /**
     * Plan totals over whole months: as metered and re-timed at each shift budget.
     * opts: { state, gstInclusive, amberRates, site, budgets, params }
     * Returns { months, amber: { total, demand, byMonth }, plans: [{ name, metered, shifted[], byMonth }] }.
     */
    Amber.batteryShiftTable = function (channelTotals, months, plans, opts) {
        const job = shiftJob(channelTotals, months, opts);
        return job.finish(plans.map(job.planRow));
    };

    /** Same as batteryShiftTable, yielding to the browser after each budget/month (a year of 5-minute data takes seconds). */
    Amber.batteryShiftTableAsync = async function (channelTotals, months, plans, opts, isCancelled) {
        const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
        const job = shiftJob(channelTotals, months, opts);
        const rows = [];
        for (let i = 0; i < plans.length; i++) {
            const prepared = await job.preparePlanAsync(plans[i], pause, isCancelled);
            if (!prepared) return null;
            const row = job.newRow(plans[i]);
            for (let j = 0; j < job.months.length; j++) {
                await pause();
                if (isCancelled && isCancelled()) return null;
                job.addMonth(row, plans[i], job.months[j], prepared);
            }
            rows.push(row);
        }
        return job.finish(rows);
    };

    function splitByMonth(channels, months) {
        const byMonth = {};
        months.forEach((m) => { byMonth[m] = {}; });
        Object.keys(channels || {}).forEach((id) => {
            const src = channels[id];
            months.forEach((m) => { byMonth[m][id] = Amber.emptyChannel(src); });
            (src.usageData || []).forEach((item) => {
                const bucket = byMonth[Amber.usageDateStr(item).substring(0, 7)];
                if (bucket) bucket[id].usageData.push(item);
            });
        });
        return byMonth;
    }

    function shiftJob(channelTotals, months, opts) {
        const o = opts || {};
        const budgets = o.budgets || Amber.REDISPATCH_DEFAULTS.budgets;
        const gst = o.gstInclusive !== false;
        const monthSet = new Set(months);
        const inSpan = {};
        Object.keys(channelTotals || {}).forEach((id) => {
            const src = channelTotals[id];
            inSpan[id] = Object.assign(Amber.emptyChannel(src), {
                usageData: (src.usageData || []).filter((item) => monthSet.has(Amber.usageDateStr(item).substring(0, 7)))
            });
        });
        const byMonth = splitByMonth(inSpan, months);
        const monthEnd = (m) => {
            const last = new Date(parseInt(m.substring(0, 4), 10), parseInt(m.substring(5, 7), 10), 0).getDate();
            return `${m}-${String(last).padStart(2, '0')}`;
        };
        const adj = (v) => Amber.adjustForGst(v || 0, gst, false);

        const amber = { total: 0, demand: 0, byMonth: {} };
        months.forEach((m) => {
            const t = Amber.periodTotals(byMonth[m], `${m}-01`, monthEnd(m), {
                site: o.site, state: o.state, amberRates: o.amberRates
            });
            const total = adj(t.amberUsage) + (t.amberFeedIn || 0) + adj(t.amberDemand) + adj(t.amberConnection + t.amberSubscription);
            amber.byMonth[m] = { total, demand: adj(t.amberDemand) };
            amber.total += total;
            amber.demand += adj(t.amberDemand);
        });

        // Re-dispatch across the contiguous multi-month span first so DST month boundaries don't
        // strand the last NEM hour (23:00–24:00 = 00:00–01:00 next month local) in an empty day.
        const preparePlan = (plan) => budgets.map((b) => {
            const re = Amber.redispatchForPlan(inSpan, plan.config, o.state, Object.assign({}, o.params, { budgetKwh: b }));
            return re ? splitByMonth(re.channels, months) : null;
        });
        const preparePlanAsync = async (plan, pause, isCancelled) => {
            const out = [];
            for (let i = 0; i < budgets.length; i++) {
                await pause();
                if (isCancelled && isCancelled()) return null;
                const re = Amber.redispatchForPlan(inSpan, plan.config, o.state, Object.assign({}, o.params, { budgetKwh: budgets[i] }));
                out.push(re ? splitByMonth(re.channels, months) : null);
            }
            return out;
        };

        const newRow = (plan) => ({ name: plan.name, metered: 0, shifted: budgets.map(() => 0), byMonth: {} });
        const addMonth = (row, plan, m, prepared) => {
            const from = `${m}-01`;
            const to = monthEnd(m);
            const days = Amber.inclusiveDayCount(from, to);
            const options = { startDateStr: from, endDateStr: to, numDays: days, state: o.state, gstInclusive: gst, amberRates: o.amberRates };
            const metered = Amber.computePlanTotals(byMonth[m], plan.config, options).otherTotal;
            const shifted = budgets.map((b, i) => {
                const reMonth = prepared && prepared[i] && prepared[i][m];
                const v = reMonth ? Amber.computePlanTotals(reMonth, plan.config, options).otherTotal : metered;
                row.shifted[i] += v;
                return v;
            });
            row.metered += metered;
            row.byMonth[m] = { metered, shifted };
        };
        const planRow = (plan) => {
            const prepared = preparePlan(plan);
            const row = newRow(plan);
            months.forEach((m) => addMonth(row, plan, m, prepared));
            return row;
        };
        return { months, newRow, preparePlanAsync, addMonth, planRow, finish: (rows) => ({ months, budgets, amber, plans: rows }) };
    }

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
