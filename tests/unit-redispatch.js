'use strict';

require('../js/constants.js');
require('../js/time.js');
require('../js/templates.js');
require('../js/costs.js');
require('../js/monthly.js');
require('../js/redispatch.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) { failed += 1; console.error('FAIL:', message); } else { console.log('ok:', message); }
}
const near = (a, b, tol) => Math.abs(a - b) < (tol || 1e-6);
const pad = (n) => String(n).padStart(2, '0');

// One day of 30-minute data in NEM time (October 2026: Sydney is UTC+11, NEM +10).
// genAt/expAt: map "HH:MM" (local interval start) -> kWh.
function dayData(dateStr, genAt, expAt) {
    const items = [];
    for (let i = 0; i < 48; i++) {
        // Local start time h:m; NEM end time = local start + 30 min - 1 h (DST).
        const startMin = i * 30;
        const local = `${pad(Math.floor(startMin / 60))}:${pad(startMin % 60)}`;
        const nemEndMs = Date.parse(`${dateStr}T00:00:00+11:00`) + (startMin + 30) * 60000;
        const nemTime = Amber.msToNemIso(nemEndMs);
        items.push({ nemTime, kwh: (genAt && genAt[local]) || 0, perKwh: 20, channelIdentifier: 'E1', duration: 30 });
        items.push({ nemTime, kwh: (expAt && expAt[local]) || 0, perKwh: -10, channelIdentifier: 'B1', duration: 30 });
    }
    return items;
}

function channels(items) {
    const ct = {
        E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }),
        B1: Amber.emptyChannel({ identifier: 'B1', type: 'feedIn' })
    };
    Amber.processUsageData(items, ct, true);
    return ct;
}

const nsw = Amber.supplierTemplates.NSW;
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const sso = nsw['Solar Sharer Offer (Ausgrid, TOU)'];
// Pinned fixtures so monthly CDR market offer updates do not break exact arithmetic checks.
const solarMax = {
    rateType: 'tou', daily: 152.00, feedIn: 5.0, cl: 28.02, clock: 'local',
    tou: {
        free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
        superOffpeak: { rate: 16.50, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
        peak: { rate: 61.39, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
        offpeak: { rate: 28.02 }
    },
    feedInWindows: [{ rate: 15.0, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5.0 }],
    demand: { e: false }
};
const four = {
    rateType: 'tou', daily: 198.00, feedIn: 0, cl: 28.60, clock: 'local',
    tou: {
        free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
        peak: { rate: 56.10, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
        shoulder: {
            rate: 37.40,
            windows: [
                { start: '15:00', end: '16:00', days: ALL_DAYS },
                { start: '23:00', end: '11:00', days: ALL_DAYS }
            ]
        },
        offpeak: { rate: 22.00 }
    },
    feedInWindows: [{ rate: 8.0, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 5.0 }],
    demand: { e: false }
};
const ovo = {
    rateType: 'tou', daily: 206.29, feedIn: 1.0, cl: 19.30, clock: 'local',
    tou: {
        free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
        peak: { rate: 63.21, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: [11, 12, 1, 2, 3, 6, 7, 8] }] },
        offpeak: { rate: 25.23 }
    },
    demand: { e: false }
};
const liveFreeAusgrid = Object.keys(nsw).filter((n) => /ausgrid/i.test(n) && n !== 'Solar Sharer Offer (Ausgrid, TOU)' && Amber.planHasFreeWindow(nsw[n]));
assert(liveFreeAusgrid.length >= 2, `>= 2 live non-SSO Ausgrid free-window templates (got ${liveFreeAusgrid.length})`);
{
    const probe = channels(dayData('2026-10-14', { '12:00': 4, '19:00': 6 }, { '19:00': 2, '22:00': 3 }));
    liveFreeAusgrid.forEach((name) => {
        const cfg = nsw[name];
        Amber.calculateOtherSupplierCosts(probe, cfg, 'NSW');
        assert(Number.isFinite(probe.E1.totalOtherCost) && Number.isFinite(probe.B1.totalOtherCost), `live free plan finite totals: ${name}`);
        const reLive = Amber.redispatchForPlan(probe, cfg, 'NSW', { budgetKwh: 10, rte: 90, windowKw: 10, exportKw: 5 });
        assert(reLive && Number.isFinite(reLive.channels.E1.totalKWh) && Number.isFinite(reLive.channels.B1.totalKWh), `live free plan redispatches: ${name}`);
    });
}

// ---- Period lookup ----
const at = (local, dateStr) => ({
    nemTime: Amber.msToNemIso(Date.parse(`${dateStr || '2026-10-14'}T${local}:00+11:00`) + 60000),
    processedTime: true
});
assert(Amber.otherRateForItem(at('12:00'), 'general', solarMax, 'NSW') === 0, 'SolarMax 12:00 is free');
assert(Amber.otherRateForItem(at('02:00'), 'general', solarMax, 'NSW') === 16.5, 'SolarMax 02:00 is the EV rate');
assert(Amber.otherRateForItem(at('17:00'), 'general', solarMax, 'NSW') === 61.39, 'SolarMax 17:00 is peak');
assert(Amber.otherRateForItem(at('08:00'), 'general', solarMax, 'NSW') === 28.02, 'SolarMax 08:00 is off-peak');
assert(Amber.otherRateForItem(at('19:00'), 'feedIn', solarMax, 'NSW') === 15, 'SolarMax 7pm FIT 15c');
assert(Amber.otherRateForItem(at('13:00'), 'feedIn', solarMax, 'NSW') === 5, 'SolarMax midday FIT 5c');
assert(Amber.otherRateForItem(at('17:00'), 'general', sso, 'NSW') === 27.56, 'Solar Sharer has no peak in October');
assert(Amber.otherRateForItem(at('17:00', '2026-12-14'), 'general', sso, 'NSW') === 63.72, 'Solar Sharer peak in December');
assert(Amber.otherRateForItem(at('14:30'), 'general', four, 'NSW') === 0, 'Four4Free 2:30pm is free');
assert(Amber.otherRateForItem(at('14:30'), 'general', solarMax, 'NSW') === 28.02, 'SolarMax 2:30pm is not free');

// ---- Daily caps ----
// 8 kWh in each of six free-window half hours (11:00–14:00) = 48 kWh; SSO cap is 24 kWh.
const midday = {};
['11:00', '11:30', '12:00', '12:30', '13:00', '13:30'].forEach((t) => { midday[t] = 8; });
const capCt = channels(dayData('2026-10-14', midday, { '19:00': 20, '19:30': 20 }));
Amber.calculateOtherSupplierCosts(capCt, sso, 'NSW');
assert(near(capCt.E1.totalOtherCost, 24 * 27.56 / 100), `SSO: 24 kWh free then off-peak (got ${capCt.E1.totalOtherCost.toFixed(4)})`);
Amber.calculateOtherSupplierCosts(capCt, solarMax, 'NSW');
assert(near(capCt.E1.totalOtherCost, 0), 'SolarMax: 48 kWh is under its 50 kWh cap');
assert(near(capCt.B1.totalOtherCost, -(30 * 15 + 10 * 5) / 100), 'SolarMax FIT: 30 kWh at 15c then 5c');
Amber.calculateOtherSupplierCosts(capCt, ovo, 'NSW');
assert(near(capCt.E1.totalOtherCost, 0), 'OVO Free 4 has no cap');

const breakdown = Amber.channelPeriodBreakdown(capCt.E1, sso, 'NSW');
const freeRow = breakdown.find((r) => r.period === 'free');
const overRow = breakdown.find((r) => r.period === 'freeOverCap');
assert(freeRow && near(freeRow.kwh, 24) && overRow && near(overRow.kwh, 24) && overRow.rate === 27.56, 'breakdown splits free and over-cap kWh');
const fitRows = Amber.channelPeriodBreakdown(capCt.B1, solarMax, 'NSW');
assert(fitRows.some((r) => r.period === 'feedInOverCap' && near(r.kwh, 10)), 'breakdown shows feed-in over cap');

const endeavourSso = nsw['Solar Sharer Offer (Endeavour, TOU)'];
Amber.calculateOtherSupplierCosts(capCt, endeavourSso, 'NSW');
assert(near(capCt.E1.totalOtherCost, 24 * 14.19 / 100), 'Endeavour Solar Sharer: over the cap at the solar soak rate');
assert(Amber.otherRateForItem(at('17:00'), 'general', endeavourSso, 'NSW') === 48.75 && Amber.otherRateForItem(at('10:30'), 'general', endeavourSso, 'NSW') === 14.19, 'Endeavour Solar Sharer bands');
const essentialSso = nsw['Solar Sharer Offer (Essential Energy, TOU)'];
Amber.calculateOtherSupplierCosts(capCt, essentialSso, 'NSW');
assert(near(capCt.E1.totalOtherCost, 24 * 27.6 / 100), 'Essential Solar Sharer: over the cap at off-peak');
['QLD', 'SA'].forEach((st) => assert(Object.keys(Amber.supplierTemplates[st]).some((n) => /^Solar Sharer Offer/.test(n) && Amber.planHasFreeWindow(Amber.supplierTemplates[st][n])), `${st} has a Solar Sharer template`));

const daily = Amber.precalculateDailySummaries(capCt, sso, { demandCents: 0, connectionCents: 0, subscriptionCents: 0 }, 'NSW');
const dayOther = Object.values(daily.summaries).reduce((s, d) => s + d.otherCost, 0);
assert(near(dayOther, 24 * 27.56 / 100), 'calendar costs honour the cap too');

// A second day resets the cap.
const twoDays = channels(dayData('2026-10-14', midday).concat(dayData('2026-10-15', midday)));
Amber.calculateOtherSupplierCosts(twoDays, sso, 'NSW');
assert(near(twoDays.E1.totalOtherCost, 2 * 24 * 27.56 / 100), 'cap is per day');

// ---- Re-dispatch ----
// 10 kWh at 7pm (peak), 0.1 kWh in each free half hour, 5 kWh battery export at 10pm.
const smallMidday = {};
['11:00', '11:30', '12:00', '12:30', '13:00', '13:30'].forEach((t) => { smallMidday[t] = 0.1; });
const evening = Object.assign({ '19:00': 10 }, smallMidday);
const base = channels(dayData('2026-10-14', evening, { '22:00': 5 }));
const before = JSON.stringify(base);
const re = Amber.redispatchForPlan(base, solarMax, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 13, exportKw: 5 });
assert(JSON.stringify(base) === before, 're-dispatch leaves the original data alone');
const s = re.summary;
assert(near(s.shiftedKwh, 10), `peak use shifted into the free window (${s.shiftedKwh})`);
assert(near(s.retimedKwh, 5), 'battery export moved into 6–9pm');
assert(near(s.extraExportKwh, 10), `extra export uses the rest of the budget (${s.extraExportKwh})`);
const gen = re.channels.E1.usageData;
const genKwh = (local) => gen.find((item) => Amber.getClockParts(item.nemTime, { clock: 'local', timeZone: 'Australia/Sydney' }).hours === parseInt(local, 10)).kwh;
assert(near(genKwh('19'), 0), 'no grid use left at 7pm');
assert(near(re.channels.E1.totalKWh, 0.6 + 10 / 0.9 + 10 / 0.9), 'window import includes round-trip losses');
assert(near(re.channels.B1.totalKWh, 15), 'exports: 5 moved + 10 extra');
const priced = (ct) => Amber.computePlanTotals(ct, solarMax, { startDateStr: '2026-10-14', endDateStr: '2026-10-14', numDays: 1, state: 'NSW' }).otherTotal;
assert(priced(re.channels) < priced(base), 're-timed day costs less');
// SolarMax: supply 1.52, no usage cost, -15 kWh × 15c.
assert(near(priced(re.channels), 1.52 - 15 * 0.15), `re-timed day priced as expected (${priced(re.channels).toFixed(4)})`);

const zero = Amber.redispatchForPlan(base, solarMax, 'NSW', { budgetKwh: 0, rte: 90, windowKw: 13, exportKw: 5 });
assert(near(zero.summary.shiftedKwh, 0) && near(zero.summary.redirectedKwh, 5), 'zero budget: battery export covers peak use instead');
assert(near(zero.channels.E1.totalKWh, 0.6 + 5), 'zero budget leaves 5 kWh at peak');

// Window import limited by the daily cap and the import power limit.
const big = Object.assign({ '19:00': 80 }, smallMidday);
const capped = Amber.redispatchForPlan(channels(dayData('2026-10-14', big)), sso, 'NSW', { budgetKwh: 200, rte: 100, windowKw: 13, exportKw: 5 });
assert(near(capped.summary.addedWindowImportKwh, 24 - 0.6), `SSO window filled only to its 24 kWh cap (${capped.summary.addedWindowImportKwh})`);
const limited = Amber.redispatchForPlan(channels(dayData('2026-10-14', big)), ovo, 'NSW', { budgetKwh: 200, rte: 100, windowKw: 5, exportKw: 5 });
assert(near(limited.summary.addedWindowImportKwh, 5 * 4 - 0.6), 'OVO window limited by import power');

// ---- Battery size ----
// No battery: the 7pm use moves (load you can move, no losses), but the 10pm export is solar-like
// data with nothing to re-time and no battery to export from.
const noBatt = Amber.redispatchForPlan(base, solarMax, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 13, exportKw: 5, batteryKwh: 0 });
assert(near(noBatt.summary.shiftedKwh, 10) && near(noBatt.summary.loadShiftedKwh, 10), 'no battery: load still shifts');
assert(near(noBatt.summary.retimedKwh, 0) && near(noBatt.summary.extraExportKwh, 0) && near(noBatt.summary.redirectedKwh, 0), 'no battery: no battery exports invented');
assert(near(noBatt.channels.E1.totalKWh, 0.6 + 10), 'no battery: moved load has no round-trip loss');
assert(near(noBatt.channels.B1.totalKWh, 5), 'no battery: exports unchanged');
// A 6 kWh battery: 5 kWh already retimed into 6–9pm leaves 1 kWh of evening capacity for extra export (total 6 kWh);
// without existing evening exports, the full 6 kWh battery is available for extra export.
const small = Amber.redispatchForPlan(base, solarMax, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 13, exportKw: 5, batteryKwh: 6 });
assert(near(small.summary.loadShiftedKwh, 10) && near(small.summary.retimedKwh, 5) && near(small.summary.extraExportKwh, 1),
    `6 kWh battery caps total evening discharge (retimed + extra <= 6 kWh: ${JSON.stringify(small.summary)})`);
const smallNoExp = Amber.redispatchForPlan(channels(dayData('2026-10-14', evening)), solarMax, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 13, exportKw: 5, batteryKwh: 6 });
assert(near(smallNoExp.summary.loadShiftedKwh, 10) && near(smallNoExp.summary.extraExportKwh, 6),
    `6 kWh battery with no prior exports: load first, full 6 kWh for extra export (${JSON.stringify(smallNoExp.summary)})`);
const bigBatt = Amber.redispatchForPlan(base, solarMax, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 13, exportKw: 5, batteryKwh: 27 });
assert(JSON.stringify(bigBatt.summary) === JSON.stringify(Object.assign({}, re.summary)), 'battery bigger than the budget: same as no limit');

// Battery detection: exports after dark.
assert(Amber.detectBattery(base, 'NSW').darkDays === 1, '10pm export counts as after dark');
const solarOnly = channels(dayData('2026-10-14', evening, { '12:00': 3, '18:30': 0.4 }));
assert(Amber.detectBattery(solarOnly, 'NSW').darkDays === 0, 'October 6:30pm export is not after dark');
// dayData assumes daylight saving, so '19:30' is 6:30pm in June.
const winter = channels(dayData('2026-06-14', evening, { '19:30': 0.4 }));
assert(Amber.detectBattery(winter, 'NSW').darkDays === 1, 'June 6:30pm export is after dark');
// Days are the readings' own dates: in daylight saving the last hour of a day is already tomorrow
// on the local clock, which used to make a year "366 days".
{
    const items = [];
    for (let i = 1; i <= 48; i++) {
        const h = Math.floor(i / 2);
        const nemTime = i === 48 ? '2026-01-11T00:00:00+10:00' : `2026-01-10T${pad(h)}:${i % 2 ? '30' : '00'}:00+10:00`;
        items.push({ nemTime, date: '2026-01-10', kwh: 0.5, duration: 30, channelIdentifier: 'B1' });
    }
    const found = Amber.detectBattery({ B1: { type: 'feedIn', usageData: items } }, 'NSW');
    assert(found.days === 1 && found.darkDays === 1, `one day of summer readings counts as one day (${found.darkDays} of ${found.days})`);
}

assert(Amber.redispatchForPlan(base, nsw['2026-27 DMO (Ausgrid, TOU)'], 'NSW', { budgetKwh: 10 }) === null, 'plans without a free window are skipped');
assert(Amber.windowHoursOn([{ start: '22:00', end: '02:00', days: [] }], 1, 1) === 4, 'overnight window hours wrap');

// ---- Whole-month table ----
let month = [];
for (let d = 1; d <= 30; d++) month = month.concat(dayData(`2026-11-${pad(d)}`, evening, { '22:00': 5 }));
const monthCt = channels(month);
const table = Amber.batteryShiftTable(monthCt, ['2026-11'], [{ name: 'SolarMax', config: solarMax }], {
    state: 'NSW', gstInclusive: true, budgets: [0, 20], params: { rte: 90, windowKw: 13, exportKw: 5 }
});
const row = table.plans[0];
assert(table.amber.total > 0 && table.months.length === 1, 'Amber total for the month');
assert(row.shifted[1] < row.shifted[0] && row.shifted[0] <= row.metered + 1e-9, 'more budget never costs more');
assert(near(row.shifted[1], 30 * (1.52 - 15 * 0.15)), `month total at 20 kWh/day (${row.shifted[1].toFixed(2)})`);

(async () => {
    const asyncTable = await Amber.batteryShiftTableAsync(monthCt, ['2026-11'], [{ name: 'SolarMax', config: solarMax }], {
        state: 'NSW', gstInclusive: true, budgets: [0, 20], params: { rte: 90, windowKw: 13, exportKw: 5 }
    });
    assert(near(asyncTable.plans[0].shifted[1], row.shifted[1]) && near(asyncTable.amber.total, table.amber.total), 'async table matches the sync one');
    const cancelled = await Amber.batteryShiftTableAsync(monthCt, ['2026-11'], [{ name: 'SolarMax', config: solarMax }], { state: 'NSW' }, () => true);
    assert(cancelled === null, 'async table can be cancelled');

    // Regression tests: non-zero free.rate profitability guard, afternoon solar in premium window not redirected,
    // per-slot windowKw cap, simultaneous free-window import + midday solar export netting, multi-month DST continuity.
    {
        const paidWindowPlan = {
            rateType: 'tou', clock: 'local', timeZone: 'Australia/Sydney', daily: 100, feedIn: 5,
            tou: {
                free: { rate: 10, windows: [{ start: '11:00', end: '14:00', days: [0, 1, 2, 3, 4, 5, 6] }] },
                peak: { rate: 50, windows: [{ start: '16:00', end: '21:00', days: [0, 1, 2, 3, 4, 5, 6] }] },
                offpeak: { rate: 8 }
            },
            feedInWindows: [{ start: '18:00', end: '21:00', rate: 10, days: [0, 1, 2, 3, 4, 5, 6] }]
        };
        // 08:00 off-peak (8c) is cheaper than 10c window; 10c / 0.9 = 11.11c > 10c premium FIT so extra export would lose money.
        const testCt = channels(dayData('2026-10-14', { '08:00': 5, '19:00': 4 }, {}));
        const resPaid = Amber.redispatchForPlan(testCt, paidWindowPlan, 'NSW', { budgetKwh: 20, rte: 90, windowKw: 10, exportKw: 5 });
        assert(near(resPaid.summary.shiftedKwh, 4) && near(resPaid.summary.extraExportKwh, 0),
            `non-zero freeRate (10c): shifts 50c peak (4 kWh) only, skips 8c offpeak & unprofitable 10c export (shifted=${resPaid.summary.shiftedKwh}, extra=${resPaid.summary.extraExportKwh})`);

        // Afternoon solar at 16:00 inside a 15:00-21:00 premium window is NOT dark/battery export and must not be redirected.
        const earlyPremPlan = Object.assign({}, solarMax, {
            feedInWindows: [{ start: '15:00', end: '21:00', rate: 15, days: [0, 1, 2, 3, 4, 5, 6] }]
        });
        const afternoonSolar = channels(dayData('2026-10-14', { '19:00': 6 }, { '16:00': 4 }));
        const resSolar = Amber.redispatchForPlan(afternoonSolar, earlyPremPlan, 'NSW', { budgetKwh: 0, rte: 90, windowKw: 10, exportKw: 5, batteryKwh: 10 });
        assert(near(resSolar.summary.redirectedKwh, 0),
            `afternoon solar at 16:00 inside premium window is not treated as battery energy (redirected=${resSolar.summary.redirectedKwh})`);

        // Simultaneous free-window grid import + midday solar export in the same slot must be netted (never both > 0).
        const middayBoth = channels(dayData('2026-10-14', { '19:00': 6 }, { '12:00': 2, '12:30': 2 }));
        const resNet = Amber.redispatchForPlan(middayBoth, solarMax, 'NSW', { budgetKwh: 10, rte: 100, windowKw: 10, exportKw: 5 });
        const byNem = {};
        resNet.channels.E1.usageData.forEach((it) => { byNem[it.nemTime] = { imp: it.kwh, exp: 0 }; });
        resNet.channels.B1.usageData.forEach((it) => { (byNem[it.nemTime] = byNem[it.nemTime] || { imp: 0, exp: 0 }).exp = it.kwh; });
        const simultaneous = Object.values(byNem).filter((slot) => slot.imp > 1e-6 && slot.exp > 1e-6);
        assert(simultaneous.length === 0, `no interval has simultaneous grid import and solar export (found ${simultaneous.length})`);

        // Per-interval windowKw cap: 5 kW over 30-min slot = 2.5 kWh max per slot (even if only 1 free slot exists).
        const oneSlotPlan = {
            rateType: 'tou', clock: 'local', timeZone: 'Australia/Sydney', daily: 100, feedIn: 0,
            tou: { free: { rate: 0, windows: [{ start: '12:00', end: '12:30', days: [0, 1, 2, 3, 4, 5, 6] }] }, offpeak: { rate: 30 } }
        };
        const resCap = Amber.redispatchForPlan(channels(dayData('2026-10-14', { '12:00': 1, '19:00': 10 })), oneSlotPlan, 'NSW', { budgetKwh: 20, rte: 100, windowKw: 5, exportKw: 5 });
        const slot12 = resCap.channels.E1.usageData.find((it) => Amber.timeInWindow(Amber.getClockParts(it.nemTime, oneSlotPlan), '12:00', '12:30'));
        assert(slot12 && near(slot12.kwh, 2.5), `per-slot import capped at windowKw (got ${slot12 && slot12.kwh} kWh, want 2.5)`);

        // Capped free window with solar exports: non-exporting slots never push grid import over freeCap.
        const capPlan = {
            rateType: 'tou', clock: 'local', timeZone: 'Australia/Sydney', daily: 100, feedIn: 0,
            tou: {
                free: { rate: 0, capKwh: 10, windows: [{ start: '11:00', end: '14:00', days: [0, 1, 2, 3, 4, 5, 6] }] },
                offpeak: { rate: 30 }
            }
        };
        const dayWithSolar = dayData('2026-10-14', { '19:00': 14 }, { '12:00': 4 });
        const resFreeCap = Amber.redispatchForPlan(channels(dayWithSolar), capPlan, 'NSW', { budgetKwh: 14, rte: 100, windowKw: 10, exportKw: 5 });
        const freeGridImport = resFreeCap.channels.E1.usageData
            .filter((it) => Amber.timeInWindow(Amber.getClockParts(it.nemTime, capPlan), '11:00', '14:00'))
            .reduce((acc, it) => acc + it.kwh, 0);
        const remSolar12 = resFreeCap.channels.B1.usageData
            .filter((it) => Amber.timeInWindow(Amber.getClockParts(it.nemTime, capPlan), '11:00', '14:00'))
            .reduce((acc, it) => acc + it.kwh, 0);
        assert(freeGridImport <= 10 + 1e-6 && remSolar12 < 0.01,
            `capped free window absorbs solar instead of exceeding freeCap (grid=${freeGridImport.toFixed(2)} <= 10, remSolar=${remSolar12.toFixed(2)})`);

        // windowKw = 0 absorbs solar exports only and adds zero grid import.
        const resZeroKw = Amber.redispatchForPlan(channels(dayWithSolar), capPlan, 'NSW', { budgetKwh: 10, rte: 100, windowKw: 0, exportKw: 5 });
        const zeroKwGrid = resZeroKw.channels.E1.usageData
            .filter((it) => Amber.timeInWindow(Amber.getClockParts(it.nemTime, capPlan), '11:00', '14:00'))
            .reduce((acc, it) => acc + it.kwh, 0);
        assert(near(zeroKwGrid, 0, 1e-6), `windowKw=0 adds zero grid import (got ${zeroKwGrid.toFixed(2)})`);

        // 3-pass spreadCapped shares remaining gridCapRoom evenly across two exporting slots after absorbing solar.
        const twoSlotPlan = {
            rateType: 'tou', clock: 'local', timeZone: 'Australia/Sydney', daily: 100, feedIn: 0,
            tou: {
                free: {
                    rate: 0, capKwh: 8,
                    windows: [{ start: '12:00', end: '13:00', days: [0, 1, 2, 3, 4, 5, 6] }]
                },
                offpeak: { rate: 30 }
            }
        };
        const twoSolarDay = dayData('2026-10-14', { '19:00': 10 }, { '12:00': 1, '12:30': 1 });
        const resEven = Amber.redispatchForPlan(channels(twoSolarDay), twoSlotPlan, 'NSW', { budgetKwh: 10, rte: 100, windowKw: 10, exportKw: 5 });
        const freeItems = resEven.channels.E1.usageData.filter((it) => Amber.timeInWindow(Amber.getClockParts(it.nemTime, twoSlotPlan), '12:00', '13:00'));
        assert(freeItems.length === 2 && near(freeItems[0].kwh, 4) && near(freeItems[1].kwh, 4),
            `spreadCapped shares remaining gridCapRoom evenly across exporting slots (${freeItems.map((it) => it.kwh.toFixed(2)).join(', ')})`);

        // Multi-register feedIn (B1 + B2) in d.premiumSlots enforces a single exportKw cap per nemTime slot.
        const multiB = channels(dayData('2026-10-14', { '09:00': 1 }, { '22:00': 4 }));
        const premOnlyPlan = Object.assign({}, solarMax, {
            feedInWindows: [{ start: '18:00', end: '18:30', days: [0, 1, 2, 3, 4, 5, 6], rate: 15 }]
        });
        const premB1 = multiB.B1.usageData.find((it) => Amber.timeInWindow(Amber.clockPartsForItem(it, premOnlyPlan, 'NSW'), '18:00', '18:30'));
        multiB.B2 = Amber.emptyChannel({ identifier: 'B2', type: 'feedIn' });
        multiB.B2.usageData.push(Object.assign({}, premB1, { channelIdentifier: 'B2', kwh: 0 }));
        const resMultiB = Amber.redispatchForPlan(multiB, premOnlyPlan, 'NSW', { budgetKwh: 0, rte: 90, windowKw: 10, exportKw: 5, batteryKwh: 10 });
        const outB1 = resMultiB.channels.B1.usageData.find((it) => it.nemTime === premB1.nemTime).kwh;
        const outB2 = resMultiB.channels.B2.usageData[0].kwh;
        assert(outB1 + outB2 <= 2.5 + 1e-6 && near(outB1 + outB2, 2.5, 1e-6),
            `multi-register feedIn premiumSlots caps combined export at exportKw*0.5h (got ${(outB1 + outB2).toFixed(2)} <= 2.5)`);
    }

    if (failed) {
        console.error(`${failed} re-dispatch test(s) failed`);
        process.exit(1);
    }
    console.log('re-dispatch tests passed');
})();
