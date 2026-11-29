'use strict';

require('../js/constants.js');
require('../js/time.js');
require('../js/costs.js');
require('../js/api.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) { failed += 1; console.error('FAIL:', message); } else { console.log('ok:', message); }
}
const near = (a, b) => Math.abs(a - b) < 1e-6;

// Two months of demand-window data: one 8 kW spike in July, 2 kW otherwise.
function demandData() {
    const items = [];
    const add = (date, kwh) => items.push({
        nemTime: `${date}T18:00:00+10:00`, date, kwh, perKwh: 30, duration: 30, channelIdentifier: 'E1',
        tariffInformation: { demandWindow: true }
    });
    for (let d = 1; d <= 31; d++) add(`2026-07-${String(d).padStart(2, '0')}`, d === 10 ? 4 : 1);
    for (let d = 1; d <= 31; d++) add(`2026-08-${String(d).padStart(2, '0')}`, 1);
    const ct = { E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }) };
    Amber.processUsageData(items, ct, true);
    return ct;
}

const ct = demandData();
const amber = Amber.calculateDemandTariff(ct, 40);
// July: 8 kW × $0.40 × 31 = 99.20; August: 2 kW × $0.40 × 31 = 24.80
assert(near(amber.cost, 124), `Amber demand is per month (got ${amber.cost.toFixed(2)}, want 124.00)`);
assert(amber.months.length === 2 && near(amber.months[0].maxDemandKwh * 2, 8) && near(amber.months[1].maxDemandKwh * 2, 2), 'each month keeps its own peak');
assert(near(amber.maxDemandKwh * 2, 8) && amber.demandDays === 62, 'overall peak and demand days');

// The bill charges demand for every day of the period (e.g. "Network - Peak Demand 01 Jul - 31 Jul
// 6.67 kW ... $81.59" is 31 days), even when the demand window is weekdays only or readings are missing.
function weekdayWindowData(skip) {
    const items = [];
    ['2026-07', '2026-08'].forEach((m) => {
        for (let d = 1; d <= 31; d++) {
            const date = `${m}-${String(d).padStart(2, '0')}`;
            if (skip && skip(date)) continue;
            const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
            items.push({ nemTime: `${date}T18:00:00+10:00`, date, kwh: 1, perKwh: 30, duration: 30, channelIdentifier: 'E1',
                tariffInformation: { demandWindow: weekday >= 1 && weekday <= 5 } });
        }
    });
    const out = { E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }) };
    Amber.processUsageData(items, out, true);
    return out;
}
const weekdays = Amber.calculateDemandTariff(weekdayWindowData(), 40, { from: '2026-07-01', to: '2026-07-31' });
assert(weekdays.demandDays === 31 && near(weekdays.cost, 2 * 0.4 * 31), `weekday-only window: demand charged for all 31 days of July (got ${weekdays.demandDays})`);
const gaps = weekdayWindowData((date) => date >= '2026-07-20' && date <= '2026-07-25');
const gapDemand = Amber.calculateDemandTariff(gaps, 40, { from: '2026-07-01', to: '2026-07-31' });
assert(gapDemand.demandDays === 31, `missing readings don't shorten the demand charge (got ${gapDemand.demandDays} days)`);
const across = Amber.calculateDemandTariff(weekdayWindowData(), 40, { from: '2026-07-15', to: '2026-08-14' });
assert(across.months.length === 2 && across.months[0].days === 17 && across.months[1].days === 14 && across.demandDays === 31,
    `a range across months charges each month's days in the range (got ${across.months.map((m) => m.days).join(' + ')})`);
const noRange = Amber.calculateDemandTariff(gaps, 40);
assert(noRange.demandDays === 62, `without a range, the readings' first to last day is used (got ${noRange.demandDays})`);

const { monthlyDemandInfo } = Amber.precalculateDailySummaries(ct, { rateType: 'flat', flat: 30 }, { demandCents: 40, connectionCents: 0, subscriptionCents: 0 }, 'NSW');
const calendarSum = Object.values(monthlyDemandInfo).reduce((s, m) => s + m.amber.cost, 0);
assert(near(calendarSum, amber.cost), 'Results table and calendar demand agree');

const plan = { rateType: 'flat', flat: 30, demand: { e: true, r: 50, s: '17:00', f: '20:00', days: [0, 1, 2, 3, 4, 5, 6] } };
const other = Amber.calculateOtherDemandTariff(ct, '2026-07-15', '2026-08-31', plan, 'NSW');
// July clipped to 15–31 Jul (17 days): the 8 kW spike was 10 Jul, so July's peak in range is still from data (data spans the month).
const july = other.months.find((m) => m.month === '2026-07');
const aug = other.months.find((m) => m.month === '2026-08');
assert(july.days === 17 && aug.days === 31, `competitor demand days clipped to range (Jul ${july.days}, Aug ${aug.days})`);
assert(near(other.cost, july.cost + aug.cost) && near(aug.cost, 2 * 0.5 * 31), 'competitor demand summed per month');

const single = Amber.calculateDemandTariff({ E1: { type: 'general', usageData: ct.E1.usageData.filter((i) => i.date < '2026-08-01') } }, 40);
assert(near(single.cost, 8 * 0.4 * 31) && !single.months, 'single month unchanged');

// Local-time helpers
const TZ = 'Australia/Sydney';
assert(Amber.localWallToNemIso('2026-01-15', 18, 0, TZ) === '2026-01-15T17:00:00+10:00', '18:00 AEDT is 17:00 NEM');
assert(Amber.localWallToNemIso('2026-07-15', 18, 0, TZ) === '2026-07-15T18:00:00+10:00', '18:00 AEST is 18:00 NEM');
const halfHour = { nemTime: '2026-01-15T17:29:59+10:00', processedTime: true, duration: 30, kwh: 0.5 };
const slots = Amber.intervalLocalSlots(halfHour, 5, TZ);
assert(slots.length === 6 && near(slots.reduce((s, x) => s + x.fraction, 0), 1), '30-min reading spread over six 5-min slots');
assert(slots[0].parts.hours === 18 && slots[0].parts.minutes === 0 && slots[5].parts.minutes === 25, 'NEM 17:00–17:30 is 18:00–18:30 local in summer');

// Fetch chunks across the April DST change stay 7 days
const dates = [];
for (let d = 0; d < 14; d++) dates.push(Amber.addDays('2026-04-01', d));
const ranges = Amber.buildFetchRanges(dates, 7);
assert(ranges.length === 2 && ranges[0].end === '2026-04-07', `DST-safe 7-day chunks (got ${JSON.stringify(ranges)})`);
// Two general meters (E1 + E2): demand is the site's combined 30-minute peak.
const two = { E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }), E2: Amber.emptyChannel({ identifier: 'E2', type: 'general' }) };
const dw = { demandWindow: true };
Amber.processUsageData([
    { nemTime: '2026-07-10T18:00:00+10:00', date: '2026-07-10', kwh: 2, perKwh: 30, duration: 30, channelIdentifier: 'E1', tariffInformation: dw },
    { nemTime: '2026-07-10T18:00:00+10:00', date: '2026-07-10', kwh: 1.5, perKwh: 30, duration: 30, channelIdentifier: 'E2', tariffInformation: dw },
    { nemTime: '2026-07-11T19:00:00+10:00', date: '2026-07-11', kwh: 3, perKwh: 30, duration: 30, channelIdentifier: 'E2', tariffInformation: dw }
], two, true);
const both = Amber.calculateDemandTariff(two, 40);
assert(near(both.maxDemandKwh, 3.5) && both.demandDays === 2, `demand adds every general channel (peak ${both.maxDemandKwh} kWh)`);
const otherBoth = Amber.calculateOtherDemandTariff(two, '2026-07-10', '2026-07-11', plan, 'NSW');
assert(near(otherBoth.maxDemandKwh, 3.5), 'competitor demand adds every general channel too');
const merged = Amber.mergedChannelOfType(two, 'general');
assert(merged.usageData.length === 3 && near(merged.totalKWh, 6.5) && Amber.mergedChannelOfType(two, 'feedIn') === null, 'merged channel of a type');
assert(Amber.mergedChannelOfType(ct, 'general') === ct.E1, 'one channel is returned as it is');

// Ausgrid EA029: evening reward kWh are measured but not credited (already in Amber's feed-in price)
const fi = { B1: Object.assign(Amber.emptyChannel({ identifier: 'B1', type: 'feedIn', tariff: 'EA029' })) };
Amber.processUsageData([
    { nemTime: '2026-08-10T12:00:00+10:00', date: '2026-08-10', kwh: 1, perKwh: -10, duration: 30, channelIdentifier: 'B1' },
    { nemTime: '2026-08-10T17:00:00+10:00', date: '2026-08-10', kwh: 2, perKwh: -20, duration: 30, channelIdentifier: 'B1' },
    { nemTime: '2026-08-10T21:30:00+10:00', date: '2026-08-10', kwh: 1, perKwh: -5, duration: 30, channelIdentifier: 'B1' }
], fi, true);
const settled = Amber.settleAmberFeedIn(fi.B1, { network: 'Ausgrid' }, 1);
assert(near(settled.rewardKwh, 2), `reward kWh counts 4-9 pm exports only (${settled.rewardKwh})`);
assert(near(settled.cost, settled.intervalCost - settled.addBack), 'reward is not credited a second time');
assert(near(settled.addBack, 1 * 1.232 / 100), 'add-back is the ex-GST charge on all midday kWh');

// Single-month competitor demand clips days to the chosen date range.
{
    const singleCt = { E1: { type: 'general', usageData: ct.E1.usageData.filter((i) => i.date < '2026-08-01') } };
    const clipped = Amber.calculateOtherDemandTariff(singleCt, '2026-07-15', '2026-07-24', plan, 'NSW');
    assert(clipped.applicableDaysCount === 10 && near(clipped.cost, 8 * 0.5 * 10),
        `single-month competitor demand clips to range (got ${clipped.applicableDaysCount} days, $${clipped.cost.toFixed(2)})`);
}

// DST fall-back night (2026-04-05 Sydney): 02:00 AEDT (01:00+10:00) and 02:00 AEST (02:00+10:00)
// are two distinct 30-min blocks and must not combine into a 2x peak.
{
    const dstCt = { E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }) };
    Amber.processUsageData([
        { nemTime: '2026-04-05T01:30:00+10:00', date: '2026-04-05', kwh: 2, perKwh: 20, duration: 30, channelIdentifier: 'E1' },
        { nemTime: '2026-04-05T02:30:00+10:00', date: '2026-04-05', kwh: 2, perKwh: 20, duration: 30, channelIdentifier: 'E1' }
    ], dstCt, true);
    const overnightDemand = { rateType: 'flat', flat: 30, clock: 'local', timeZone: 'Australia/Sydney', demand: { e: true, r: 50, s: '01:00', f: '04:00', days: [0, 1, 2, 3, 4, 5, 6] } };
    const dstRes = Amber.calculateOtherDemandTariff(dstCt, '2026-04-05', '2026-04-05', overnightDemand, 'NSW');
    assert(near(dstRes.maxDemandKwh, 2), `DST fall-back repeated 02:00 blocks stay separate (got ${dstRes.maxDemandKwh} kWh, want 2)`);
}

// What-If overlay: invalidates daily capCache, restores EA029 export charge cleanly, and buckets DST day without splitting.
{
    const capPlan = { rateType: 'tou', clock: 'nem', flat: 30, daily: 0, feedIn: 0, tou: { free: { rate: 0, capKwh: 2, windows: [{ start: '00:00', end: '06:00' }] }, offpeak: { rate: 30 } } };
    const wiCt = { E1: Amber.emptyChannel({ identifier: 'E1', type: 'general' }) };
    Amber.processUsageData([
        { nemTime: '2026-10-04T01:00:00+10:00', date: '2026-10-04', kwh: 1, perKwh: 20, duration: 30, channelIdentifier: 'E1' },
        { nemTime: '2026-10-04T23:30:00+10:00', date: '2026-10-04', kwh: 1, perKwh: 20, duration: 30, channelIdentifier: 'E1' }
    ], wiCt, true);
    Amber.calculateOtherSupplierCosts(wiCt, capPlan, 'NSW');
    assert(near(wiCt.E1.totalOtherCost, 0.30), 'baseline cap cost before What-If ($0.30 for 1 kWh outside free window)');
    const wi = Amber.applyWhatIfLoads(wiCt, { evKm: 10000, evCharge: 'overnight' }, 'NSW');
    assert(wi.addedKwh > 0 && near(wi.addedKwh, (10000 / 365) * 0.17 * 1.1), `DST day adds exactly 1 day of EV load (${wi.addedKwh.toFixed(4)} kWh)`);
    Amber.calculateOtherSupplierCosts(wiCt, capPlan, 'NSW');
    const expectedOver = (1 + wi.addedKwh - 2) * 0.30 + 0.30;
    assert(Math.abs(wiCt.E1.totalOtherCost - expectedOver) < 1e-4, `capCache invalidated after What-If ($${wiCt.E1.totalOtherCost.toFixed(4)} vs $${expectedOver.toFixed(4)})`);
    wiCt.E1.amberExportCharge = 5;
    wiCt.E1.amberFeedInSettlement = { charge: 5 };
    Amber.applyWhatIfLoads(wiCt, { evKm: 0, hotWater: '' }, 'NSW');
    assert(wiCt.E1.amberExportCharge === 0 && !wiCt.E1.amberFeedInSettlement, 'clearing What-If resets stale amberExportCharge/settlement fields');
}

if (failed) { console.error(`${failed} demand/time test(s) failed`); process.exit(1); }
console.log('demand/time tests passed');
