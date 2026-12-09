'use strict';
const assert = require('node:assert/strict');
for (const name of ['constants', 'time', 'templates', 'costs', 'storage', 'monthly', 'csv', 'import', 'stats']) require('../js/' + name + '.js');
const A = global.Amber;
const item = (id, date, kwh, price = 0) => ({ channelIdentifier: id, date, nemTime: date + 'T12:30:00+10:00', duration: 30, kwh, perKwh: price });
const channel = (id, type, items) => ({ identifier: id, type, usageData: items, totalAmberCost: items.reduce((s, i) => s + i.kwh * i.perKwh / 100, 0) });
const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const rates = { connectionCents: 0, subscriptionCents: 0, demandCents: 0 };
const plan = { rateType: 'tou', clock: 'nem', flat: 30, daily: 0, feedIn: 2, tou: { free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00' }] }, offpeak: { rate: 30 } }, feedInWindows: [{ start: '11:00', end: '14:00', rate: 10, capKwh: 24, overRate: 2 }] };
for (const type of ['general', 'feedIn']) {
    const ct = { A: channel('A', type, [item('A', '2026-06-01', 20)]), B: channel('B', type, [item('B', '2026-06-01', 20)]) };
    const expected = type === 'general' ? 4.8 : -2.72;
    A.calculateOtherSupplierCosts(ct, plan, 'NSW');
    near(Object.values(ct).reduce((s, c) => s + c.totalOtherCost, 0), expected);
    near(Object.values(ct).flatMap((c) => A.channelPeriodBreakdown(c, plan, 'NSW', ct)).reduce((s, r) => s + r.otherCost, 0), expected);
    near(A.precalculateDailySummaries(ct, plan, rates, 'NSW').summaries['2026-06-01'].otherCost, expected);
    // A new date has its own allowance; changing plans must not reuse old splits.
    ct.A.usageData.push(item('A', '2026-06-02', 20));
    A.calculateOtherSupplierCosts(ct, { ...plan, feedInWindows: [], tou: { ...plan.tou, free: { ...plan.tou.free, capKwh: 10 } } }, 'NSW');
    near(Object.values(ct).reduce((s, c) => s + c.totalOtherCost, 0), type === 'general' ? 12 : -1.2);
}
console.log('ok: household caps reconcile across channels, breakdowns and daily summaries');

const ct = { E1: channel('E1', 'general', [item('E1', '2026-06-01', 0), item('E1', '2026-06-02', 0)]), B1: channel('B1', 'feedIn', [item('B1', '2026-06-01', 10, 1.232), item('B1', '2026-06-02', 20, 1.232)]) };
ct.B1.tariff = 'EA029';
for (let repeat = 0; repeat < 2; repeat++) {
    A.applyAmberFeedInSettlement(ct, { network: 'Ausgrid' }, 2);
    const totals = Object.values(ct).reduce((s, c) => s + c.totalAmberCost, 0);
    near(totals, (30 - 2 * 6.83) * 1.3552 / 100);
    const daily = A.precalculateDailySummaries(ct, plan, rates, 'NSW').summaries;
    near(Object.values(daily).reduce((s, d) => s + d.amberCost, 0), totals);
    near(daily['2026-06-02'].amberCost, daily['2026-06-01'].amberCost * 2);
    near(A.channelPeriodBreakdown(ct.B1, plan, 'NSW', ct).reduce((s, r) => s + r.amberCost, 0), ct.B1.totalAmberCost);
    let csv;
    A.downloadCSV = (value) => { csv = value; };
    A.generateDailySummariesCsv(daily, { amberRates: rates, otherDailyCents: 0 });
    const exportedTotal = csv.trim().split('\n').slice(1).reduce((s, line) => s + Number(line.split(',')[6]), 0);
    assert(Math.abs(exportedTotal - totals) < 0.00011);
}
console.log('ok: export settlement reconciles with daily CSV and capped feed-in rows, including recalculation');

const gap = { E1: channel('E1', 'general', [item('E1', '2026-06-01', 1, 30), item('E1', '2026-06-03', 0, 30)]) };
const days = A.precalculateDailySummaries(gap, plan, rates, 'NSW').summaries;
assert.equal(days['2026-06-02'], undefined);
assert.equal(days['2026-06-03'].totalInKwh, 0);
console.log('ok: missing dates are distinct from genuine zero-usage dates');

for (const minutes of [5, 30]) {
    const date = '2026-10-04'; // DST transition; timestamps remain NEM time.
    const raw = [];
    for (const [id, type] of [['E1', 'general'], ['B1', 'feedIn'], ['CL1', 'controlledLoad']]) {
        for (let i = 1; i <= 1440 / minutes; i++) {
            raw.push({ type: 'Usage', date, channelIdentifier: id, channelType: type,
                nemTime: new Date(Date.parse(date + 'T00:00:00Z') + i * minutes * 60000).toISOString().substring(0, 19) + '+10:00',
                duration: minutes, kwh: id === 'CL1' ? 0 : 0.2, perKwh: id === 'B1' ? -5 : 30, quality: i === 1 ? 'estimated' : 'billable',
                renewables: i % 100, tariffInformation: { demandWindow: i % 2 === 0 } });
        }
    }
    const channels = Object.fromEntries(['E1', 'B1', 'CL1'].map((id, i) => [id, A.emptyChannel({ identifier: id, type: ['general', 'feedIn', 'controlledLoad'][i] })]));
    A.processUsageData(structuredClone(raw), channels, true);
    const parsed = A.parseAmberUsageCsv(A.fullIntervalCsv(channels));
    assert(parsed.ok && parsed.backup);
    const site = { id: 'site1', channels: Object.values(channels) };
    const restore = A.planUsageImport(parsed, site, {}, { recentCutoff: '2026-01-01' });
    assert.equal(restore.write.length, 1);
    const restored = restore.write[0].data;
    assert.equal(restored.length, raw.length);
    restored.forEach((r, i) => {
        for (const k of ['nemTime', 'date', 'duration', 'kwh', 'perKwh', 'quality', 'renewables', 'channelIdentifier', 'channelType']) assert.equal(r[k], raw[i][k], k);
        assert.equal(!!(r.tariffInformation && r.tariffInformation.demandWindow), raw[i].tariffInformation.demandWindow);
    });
    const second = Object.fromEntries(site.channels.map((c) => [c.identifier, A.emptyChannel(c)]));
    A.processUsageData(restored, second, true);
    assert.equal(A.fullIntervalCsv(second), A.fullIntervalCsv(channels));
}
console.log('ok: CSV restores 5/30-minute timestamps, midnight, DST, quality, renewables, demand and zero channels without drift');

// Regression tests: fullIntervalCsv exports baseKwh (not What-If overlay), generateDailySummariesCsv honours gstInclusive,
// and generateResultsTableCsv neutralizes spreadsheet formula prefixes.
{
    const wiChannels = { E1: A.emptyChannel({ identifier: 'E1', type: 'general' }) };
    A.processUsageData([{
        type: 'Usage', date: '2026-06-01', channelIdentifier: 'E1', channelType: 'general',
        nemTime: '2026-06-01T01:00:00+10:00', duration: 30, kwh: 0.5, perKwh: 20, quality: 'billable'
    }], wiChannels, true);
    A.applyWhatIfLoads(wiChannels, { evKm: 10000, evCharge: 'overnight' }, 'NSW');
    assert(wiChannels.E1.usageData[0].kwh > 0.5, 'What-If mutated live kwh');
    const exported = A.parseAmberUsageCsv(A.fullIntervalCsv(wiChannels));
    near(exported.byDate['2026-06-01'][0].kwh, 0.5);

    const dailyMap = {
        '2026-06-01': {
            totalInKwh: 10, totalOutKwh: 2, amberCost: 1.7, otherCost: 3.1,
            channels: {
                E1: { type: 'general', kwh: 10, amberCost: 2.2, otherCost: 3.3 },
                B1: { type: 'feedIn', kwh: 2, amberCost: -0.5, otherCost: -0.2 }
            }
        }
    };
    let csvInc = '';
    let csvEx = '';
    A.downloadCSV = (v) => { csvInc = v; };
    A.generateDailySummariesCsv(dailyMap, { amberRates: { connectionCents: 110, subscriptionCents: 110, demandCents: 0 }, otherDailyCents: 110, gstInclusive: true });
    A.downloadCSV = (v) => { csvEx = v; };
    A.generateDailySummariesCsv(dailyMap, { amberRates: { connectionCents: 110, subscriptionCents: 110, demandCents: 0 }, otherDailyCents: 110, gstInclusive: false });
    const rowInc = csvInc.trim().split('\n')[1].split(',').map(Number);
    const rowEx = csvEx.trim().split('\n')[1].split(',').map(Number);
    // Amber total inc GST = 2.2 - 0.5 + 1.1 + 1.1 = 3.9; ex GST = 2.2/1.1 - 0.5 + 1.0 + 1.0 = 3.5 (feed-in stays -0.5)
    near(rowInc[6], 3.9);
    near(rowEx[6], 3.5);
    // Other total inc GST = 3.3 - 0.2 + 1.1 = 4.2; ex GST = 3.3/1.1 - 0.2 + 1.0 = 3.8
    near(rowInc[10], 4.2);
    near(rowEx[10], 3.8);

    let tblCsv = '';
    A.downloadCSV = (v) => { tblCsv = v; };
    const fakeCell = (t) => ({ cloneNode: () => ({ textContent: t, querySelectorAll: () => [] }) });
    const fakeRow = (cells) => ({ querySelectorAll: () => cells.map(fakeCell) });
    const fakeTable = { querySelectorAll: () => [fakeRow(['Channel', 'Plan']), fakeRow(['=CMD()', '+HYPERLINK("x")']), fakeRow(['-12.50', '@bad'])] };
    A.generateResultsTableCsv(fakeTable, '2026-06-01', '2026-06-01');
    const lines = tblCsv.trim().split('\n');
    assert(lines[1].includes('"\'=CMD()"') && lines[1].includes('"\'+HYPERLINK'), `formula prefixes neutralized (${lines[1]})`);
    assert(lines[2].includes('"\'@bad"'), `@ prefix neutralized (${lines[2]})`);
}
console.log('ok: CSV baseKwh, ex-GST daily summaries and formula-injection neutralization');

// 6. Evoenergy plan hint, idempotent EA029 settlement clearing, and safe storage helpers
assert.strictEqual(A.hintPlanForNetwork('Evoenergy'), 'ActewAGL Home (Flat)');
{
    const ch = {
        E1: { type: 'general', identifier: 'E1', totalKWh: 10, totalAmberCost: 3.0, usageData: [] },
        B1: {
            type: 'feedIn', identifier: 'B1', totalKWh: 10, totalAmberCost: -1.0,
            usageData: [{ nemTime: '2026-07-15T12:00:00+10:00', kwh: 10, perKwh: -10, duration: 30, date: '2026-07-15' }]
        }
    };
    const ausSite = { network: 'Ausgrid', channels: [{ identifier: 'B1', type: 'feedIn', tariff: 'EA029' }] };
    A.applyAmberFeedInSettlement(ch, ausSite, 1);
    assert(ch.B1.amberFeedInSettlement && ch.B1.totalAmberCost < -1.0, 'EA029 settlement applied');
    A.applyAmberFeedInSettlement(ch, { network: 'Energex', channels: [] }, 1);
    assert(!ch.B1.amberFeedInSettlement && Math.abs(ch.B1.totalAmberCost - (-1.0)) < 1e-9, 'clearing EA029 settlement restores feedIn totalAmberCost');
}
assert.strictEqual(A.storageGet('nonexistent_test_key'), null);
console.log('ok: Evoenergy hint, idempotent settlement clearing, and safe storage helpers');

// 7. What-If midday load absorbs same-slot solar exports before importing, while More Stats & CSV backup keep baseKwh.
{
    const wiSol = {
        E1: A.emptyChannel({ identifier: 'E1', type: 'general' }),
        B1: A.emptyChannel({ identifier: 'B1', type: 'feedIn', tariff: 'EA029' })
    };
    const wiItems = [];
    for (let i = 0; i < 10; i++) {
        const nemTime = `2026-07-01T${String(10 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:00+10:00`;
        wiItems.push({ type: 'Usage', date: '2026-07-01', channelIdentifier: 'E1', channelType: 'general', nemTime, duration: 30, kwh: 0, perKwh: 30, quality: 'billable' });
        wiItems.push({ type: 'Usage', date: '2026-07-01', channelIdentifier: 'B1', channelType: 'feedIn', nemTime, duration: 30, kwh: 0.5, perKwh: -2, quality: 'billable' });
    }
    A.processUsageData(wiItems, wiSol, true);
    A.applyWhatIfLoads(wiSol, { evKm: 0, hotWater: 'heatpump', hotWaterRun: 'solar', people: 3 }, 'NSW');
    // 3 kWh heat pump during 10:00-15:00 (0.3 kWh per slot) absorbs from 0.5 kWh/slot solar: E1 stays 0, B1 drops 5.0 -> 2.0 kWh.
    near(wiSol.E1.totalKWh, 0);
    near(wiSol.B1.totalKWh, 2.0);
    A.applyAmberFeedInSettlement(wiSol, { network: 'Ausgrid', channels: [{ identifier: 'B1', type: 'feedIn', tariff: 'EA029' }] }, 1);
    const msWi = A.moreStats(wiSol, { timeZone: 'Australia/Sydney' });
    near(msWi.importKwh, 0);
    near(msWi.exportKwh, 5.0);
    assert(msWi.avgExportCents > 2.5 && msWi.avgExportCents < 4.0,
        `moreStats keeps EA029 real-meter earnings on baseKwh (${msWi.avgExportCents.toFixed(2)} c/kWh)`);
    const backupParsed = A.parseAmberUsageCsv(A.fullIntervalCsv(wiSol));
    near(backupParsed.channels.B1.kwh, 5.0);
}
console.log('ok: What-If midday load absorbs solar exports first while More Stats and CSV keep real meter readings');
