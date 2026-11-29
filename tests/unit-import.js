'use strict';

require('../js/constants.js');
require('../js/time.js');
require('../js/costs.js');
require('../js/monthly.js');
require('../js/storage.js');
require('../js/api.js');
require('../js/import.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) { failed += 1; console.error('FAIL:', message); } else { console.log('ok:', message); }
}
const near = (a, b) => Math.abs(a - b) < 1e-9;
const pad = (n) => String(n).padStart(2, '0');

// One NEM day of 5-minute rows for three channels, in Amber's export format.
// localOffsetHours: local time minus NEM time (1 in AEDT, 0 in AEST).
function exportDay(nemDay, localOffsetHours, opts) {
    const o = opts || {};
    const lines = [];
    const base = Date.parse(`${nemDay}T00:00:00Z`);
    const fmt = (ms) => new Date(ms).toISOString().substring(0, 19).replace('T', ' ');
    for (let i = 0; i < 288; i++) {
        const nemEnd = base + (i + 1) * 300000;
        const localStart = base + i * 300000 + localOffsetHours * 3600000 + 1000;
        const localEnd = nemEnd + localOffsetHours * 3600000;
        const cols = (type, id, price, usage) => [fmt(localStart), fmt(localEnd), fmt(nemEnd), nemDay, type, id, price, usage, (price * usage).toFixed(6)].join(',');
        lines.push(cols('general', 'E5', 20, o.general != null ? o.general : 0.1));
        lines.push(cols('controlled', 'E1', 15, 0));
        lines.push(cols('feedIn', 'B5', -8, 0.05));
    }
    return lines;
}
const HEADER = 'Start Time,End Time,NEM Time,NEM Day,Channel Type,Channel Identifier,Price,Usage,Cost';
const csv = [HEADER].concat(exportDay('2026-01-15', 1), exportDay('2026-01-16', 1), exportDay('2026-04-20', 0)).join('\r\n') + '\r\n';

const parsed = Amber.parseAmberUsageCsv('﻿' + csv);
assert(parsed.ok && parsed.rows === 3 * 288 * 3, `parsed all rows (${parsed.rows})`);
assert(parsed.intervalMinutes === 5, '5-minute intervals');
assert(parsed.days.join() === '2026-01-15,2026-01-16,2026-04-20', 'days by NEM day');
assert(parsed.channels.E1.type === 'controlledLoad' && parsed.channels.B5.type === 'feedIn' && parsed.channels.E5.type === 'general', 'channel types mapped');
const first = parsed.byDate['2026-01-15'][0];
assert(first.nemTime === '2026-01-15T00:05:00+10:00' && first.date === '2026-01-15', 'NEM time is the interval end, +10:00');
assert(first.localTime === 100 && first.localMonth === 1, 'local start time from Start Time (AEDT)');
const fi = parsed.byDate['2026-01-15'].find((r) => r.channelType === 'feedIn');
assert(fi.perKwh === -8 && near(fi.cost, -0.4), 'feed-in keeps Amber\'s sign (negative = earned), cost in cents');

assert(!Amber.parseAmberUsageCsv('a,b,c\n1,2,3').ok, 'rejects files without the export columns');
const quoted = Amber.parseAmberUsageCsv(HEADER + '\n"2026-01-15 00:00:01","2026-01-15 00:05:00","2026-01-14 23:05:00","2026-01-14","general","E5","20.5","0.1","2.05"\n');
assert(quoted.ok && quoted.rows === 1 && quoted.byDate['2026-01-14'][0].perKwh === 20.5, 'quoted fields');
const dup = Amber.parseAmberUsageCsv([HEADER].concat(exportDay('2026-01-15', 1).slice(0, 3), exportDay('2026-01-15', 1).slice(0, 3)).join('\n'));
assert(dup.rows === 3 && dup.duplicates === 3, 'duplicate intervals dropped');

// Channel mapping
const siteSame = { id: 's1', network: 'Ausgrid', channels: [
    { identifier: 'E1', type: 'controlledLoad', tariff: 'EA030' },
    { identifier: 'E5', type: 'general', tariff: 'EA116' },
    { identifier: 'B5', type: 'feedIn', tariff: 'EA029' }] };
const siteOther = { id: 's2', network: 'Ausgrid', channels: [
    { identifier: 'E1', type: 'general', tariff: 'EA116' },
    { identifier: 'B1', type: 'feedIn', tariff: 'EA029' }] };
const mapped = Amber.mapImportChannels(parsed.channels, siteOther.channels);
assert(mapped.map.E5 === 'E1' && mapped.map.B5 === 'B1' && mapped.map.E1 === null, 'maps by type when identifiers differ');
assert(mapped.notes.some((n) => /E5 \(general\) imported as E1/.test(n)), 'mapping is explained');

// Plan: zero channel left out, demand window flagged in local time, recent days left for the API.
const plan = Amber.planUsageImport(parsed, siteSame, {}, { recentCutoff: '2026-04-20' });
assert(plan.write.length === 2 && plan.recent === 1, 'recent days are not imported');
assert(plan.channelMap.E1 === null, 'all-zero controlled load left out');
const day = plan.write[0].data;
assert(day.every((i) => i.channelIdentifier !== 'E1') && day.length === 288 * 2, 'two channels written');
assert(plan.write[0].id === 's1_2026-01-15' && day.every((i) => i.quality === 'billable' && i.source === 'csv'), 'cache ids and quality');
const flagged = day.filter((i) => i.tariffInformation && i.tariffInformation.demandWindow);
assert(flagged.length === 72 && flagged.every((i) => i.channelType === 'general'), 'six hours of general intervals in the demand window');
// January is AEDT: 3 pm local is 2 pm NEM, so the first flagged interval ends 14:05 NEM.
assert(flagged[0].nemTime === '2026-01-15T14:05:00+10:00' && flagged[71].nemTime === '2026-01-15T20:00:00+10:00', 'window follows local time in daylight saving');
assert(plan.demandRule && plan.demandRule.tariff === 'EA116', 'demand rule from the site tariff');

const april = Amber.planUsageImport(parsed, siteSame, {}, {}).write.find((e) => e.date === '2026-04-20').data;
assert(!april.some((i) => i.tariffInformation), 'no demand window in April');

const apiDay = [{ channelIdentifier: 'E5', duration: 1440, quality: 'billable', kwh: 1 }];
const kept = Amber.planUsageImport(parsed, siteSame, { '2026-01-16': apiDay }, {});
assert(kept.kept === 1 && kept.write.length === 2 && !kept.write.some((e) => e.date === '2026-01-16'), 'days already cached from the API are kept');
const replaced = Amber.planUsageImport(parsed, siteSame, { '2026-01-16': apiDay }, { replace: true });
assert(replaced.write.length === 3, 'replace overwrites cached days');
const reimport = Amber.planUsageImport(parsed, siteSame, { '2026-01-16': plan.write[1].data }, {});
assert(reimport.write.length === 3, 're-importing replaces earlier imports');

const partial = Amber.parseAmberUsageCsv([HEADER].concat(exportDay('2026-01-15', 1).slice(0, 300)).join('\n'));
const partialPlan = Amber.planUsageImport(partial, siteSame, {}, {});
assert(partialPlan.partial === 1 && partialPlan.write.length === 0, 'part days are skipped');

// Imported items price the same as the export's cost.
const ct = {};
siteSame.channels.forEach((c) => { ct[c.identifier] = Amber.emptyChannel(c); });
Amber.processUsageData(plan.write[0].data, ct, true);
assert(near(ct.E5.totalAmberCost, 288 * 0.1 * 20 / 100) && near(ct.B5.totalAmberCost, -288 * 0.05 * 8 / 100), 'Amber costs match the export');
const demand = Amber.calculateDemandTariff(ct, 40);
assert(near(demand.maxDemandKwh * 2, 0.1 * 6 * 2) && demand.demandDays === 1, 'demand from flagged intervals (30-min blocks)');

// Other networks: Endeavour N73 is 4pm–8pm on weekdays only (2026-01-15 is a Thursday, 01-17 a Saturday).
const endeavour = { id: 's3', network: 'Endeavour Energy', channels: [
    { identifier: 'E5', type: 'general', tariff: 'N73' }, { identifier: 'B5', type: 'feedIn', tariff: 'N87' }] };
const weekCsv = [HEADER].concat(exportDay('2026-01-15', 1), exportDay('2026-01-17', 1)).join('\n');
const weekPlan = Amber.planUsageImport(Amber.parseAmberUsageCsv(weekCsv), endeavour, {}, { timeZone: 'Australia/Sydney' });
const flags = (e) => e.data.filter((i) => i.tariffInformation).length;
assert(flags(weekPlan.write[0]) === 48 && flags(weekPlan.write[1]) === 0, 'Endeavour: 4 hours on a Thursday, none on Saturday');
assert(Amber.describeDemandWindow(weekPlan.demandRule) === '16:00–20:00 local time, weekdays, all year', 'window described');

// No Start Time column: local time comes from NEM time and the site's time zone.
const nemOnly = ['NEM Time,NEM Day,Channel Type,Channel Identifier,Price,Usage']
    .concat(exportDay('2026-01-15', 1).map((l) => l.split(',').slice(2, 8).join(','))).join('\n');
const nemPlan = Amber.planUsageImport(Amber.parseAmberUsageCsv(nemOnly), siteSame, {}, { timeZone: 'Australia/Sydney' });
const nemFlagged = nemPlan.write[0].data.filter((i) => i.tariffInformation);
assert(nemFlagged.length === 72 && nemFlagged[0].nemTime === '2026-01-15T14:05:00+10:00', 'demand window from NEM time when Start Time is missing');

// Unknown tariff: learn the window from days cached from the API.
const apiItems = (date) => {
    const out = [];
    for (let i = 0; i < 48; i++) {
        const ms = Date.parse(`${date}T00:00:00+11:00`) + (i + 1) * 1800000;
        const localStartMin = i * 30;
        out.push({ nemTime: Amber.msToNemIso(ms), date, kwh: 1, duration: 30, channelIdentifier: 'E1', channelType: 'general',
            tariffInformation: localStartMin >= 17 * 60 && localStartMin < 20 * 60 ? { demandWindow: true } : undefined });
    }
    return out;
};
const learned = Amber.learnDemandWindow({ '2026-01-14': apiItems('2026-01-14'), '2026-01-17': apiItems('2026-01-17').map((i) => Object.assign({}, i, { tariffInformation: undefined })) }, 'Australia/Sydney');
assert(learned && learned.start === '17:00' && learned.end === '20:00' && learned.days.join() === '3', `learned window (${JSON.stringify(learned)})`);
const mystery = { id: 's4', network: 'Mystery', channels: [{ identifier: 'E5', type: 'general', tariff: 'X99' }] };
const learnedPlan = Amber.planUsageImport(parsed, mystery, {}, { learnFrom: { '2026-01-14': apiItems('2026-01-14') }, timeZone: 'Australia/Sydney' });
assert(learnedPlan.demandRule && learnedPlan.demandRule.learned && learnedPlan.demandRule.tariff === 'X99', 'learned rule used for an unknown tariff');
assert(Amber.planUsageImport(parsed, mystery, {}, {}).demandRule === null, 'no rule without a table entry or API days');

// Whole months
const span =Amber.wholeMonthSpan(Array.from({ length: 31 }, (_, i) => `2025-10-${pad(i + 1)}`).concat(['2025-11-01']));
assert(span && span.start === '2025-10-01' && span.end === '2025-10-31', 'whole month span');
assert(Amber.wholeMonthSpan(['2025-10-02']) === null, 'no whole months');

// A day is whole only when every channel with readings covers 24 hours.
const halfHours = (ch, count) => Array.from({ length: count }, () => ({ channelIdentifier: ch, duration: 30, quality: 'billable', kwh: 0.1 }));
assert(Amber.isCompleteDay(halfHours('E1', 48)), 'a full day on the only channel is complete');
assert(Amber.isCompleteDay(halfHours('E1', 48).concat(halfHours('B1', 48))), 'full general and solar days are complete');
assert(!Amber.isCompleteDay(halfHours('E1', 48).concat(halfHours('B1', 1))), 'a full general day with one solar reading is not complete (so not cached)');
assert(!Amber.coversWholeDay(halfHours('E1', 48).concat(halfHours('B1', 47))), 'nor is it a whole day for Month by month');

// (storage.js) Text is escaped for use inside an element and inside a quoted attribute.
assert(Amber.escapeHTML('My "special" <b>plan</b> & Tom\'s') === 'My &quot;special&quot; &lt;b&gt;plan&lt;/b&gt; &amp; Tom&#39;s'
    && Amber.escapeHTML(null) === '' && Amber.escapeHTML(12) === '12', 'escapeHTML escapes quotes as well as tags');

// Regression tests: Excel HH:MM without seconds, negative feed-in Usage, uppercase TRUE demandWindow,
// TAS87 morning + evening AEST demand windows, channel collision guard, storage UTF-8 & dedup, api guards.
{
    const excelCsv = [
        'Start Time,End Time,NEM Time,NEM Day,Channel Type,Channel Identifier,Price,Usage,Cost,Duration,Quality,Renewables,Demand Window,Amber Compare CSV Version',
        ' 2026-01-15 00:00 , 2026-01-15 00:30 , 2026-01-15 00:30 , 2026-01-15 , general , E1 , 20 , 0.5 , 10 , 30 , billable , 50 , TRUE , 1 ',
        ' 2026-01-15 12:00 , 2026-01-15 12:30 , 2026-01-15 12:30 , 2026-01-15 , feedIn , B1 , -8 , -0.25 , -2 , 30 , billable , 80 , FALSE , 1 '
    ].join('\n');
    const ep = Amber.parseAmberUsageCsv(excelCsv);
    assert(ep.ok && ep.rows === 2, `Excel HH:MM + trimmed fields + negative feed-in parsed (rows=${ep.rows})`);
    const genRow = ep.byDate['2026-01-15'].find((r) => r.channelType === 'general');
    const fiRow = ep.byDate['2026-01-15'].find((r) => r.channelType === 'feedIn');
    assert(genRow && genRow.nemTime === '2026-01-15T00:30:00+10:00' && genRow.demandWindow === true, 'HH:MM normalized to :00 and uppercase TRUE parsed');
    assert(fiRow && near(fiRow.kwh, 0.25), `negative feed-in usage normalized to positive kWh (${fiRow && fiRow.kwh})`);

    // TAS87 has both 07:00-10:00 and 16:00-21:00 in AEST (clock: 'nem').
    // On a January Thursday (AEDT = NEM+1), 07:00-10:00 NEM (3h = 36 slots) + 16:00-21:00 NEM (5h = 60 slots) = 96 5-min slots.
    const tasSite = { id: 'tas1', network: 'TasNetworks', channels: [{ identifier: 'E5', type: 'general', tariff: 'TAS87' }] };
    const tasPlan = Amber.planUsageImport(Amber.parseAmberUsageCsv([HEADER].concat(exportDay('2026-01-15', 1)).join('\n')), tasSite, {}, { timeZone: 'Australia/Hobart' });
    const tasFlags = tasPlan.write[0].data.filter((i) => i.tariffInformation && i.tariffInformation.demandWindow);
    assert(tasFlags.length === 96 && tasFlags[0].nemTime === '2026-01-15T07:05:00+10:00' && tasFlags[tasFlags.length - 1].nemTime === '2026-01-15T21:00:00+10:00',
        `TAS87 flags both morning (07-10) and evening (16-21) AEST windows (got ${tasFlags.length} slots)`);

    // Channel mapping must not collide two active general channels onto the same single site general channel.
    const twoGen = {
        E1: { type: 'general', kwh: 50, rows: 10 },
        E2: { type: 'general', kwh: 30, rows: 10 }
    };
    const oneGenSite = [{ identifier: 'E9', type: 'general' }];
    const mappedTwo = Amber.mapImportChannels(twoGen, oneGenSite);
    assert(mappedTwo.map.E1 === 'E9' && mappedTwo.map.E2 === null,
        `two active general channels do not collide onto E9 (${JSON.stringify(mappedTwo.map)})`);

    // Storage UTF-8 obfuscate/deobfuscate, coversWholeDay dedup, cachedDayUsable keeping old whole estimated days.
    const utf8Secret = 'psk_test_key_—_✓';
    assert(Amber.deobfuscate(Amber.obfuscate(utf8Secret)) === utf8Secret, 'obfuscate/deobfuscate handles non-Latin-1 UTF-8');
    const dupHalfHours = Array.from({ length: 48 }, () => ({ channelIdentifier: 'E1', nemTime: '2026-01-15T00:30:00+10:00', duration: 30, quality: 'billable', kwh: 0.1 }));
    assert(!Amber.coversWholeDay(dupHalfHours), 'coversWholeDay rejects 48 duplicate copies of the same timestamp');
    const oldEstDay = Array.from({ length: 48 }, (_, i) => ({
        channelIdentifier: 'E1',
        nemTime: `2025-01-15T${pad(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}:00+10:00`,
        duration: 30, quality: i === 0 ? 'estimated' : 'billable', kwh: 0.1
    }));
    assert(Amber.cachedDayUsable(oldEstDay, '2025-01-15', '2026-01-01') === true, 'cachedDayUsable keeps older whole days even with an estimated interval');
    assert(Amber.cachedDayUsable(oldEstDay, '2026-01-10', '2026-01-01') === false, 'cachedDayUsable still refetches recent estimated days');

    // API guards: isNetworkError rejects non-network TypeError; mapPool stops launching after error.
    assert(Amber.isNetworkError(new TypeError('Failed to fetch')) === true, 'isNetworkError matches Failed to fetch');
    assert(Amber.isNetworkError(new TypeError('Cannot read properties of undefined')) === false, 'isNetworkError ignores ordinary TypeError');
}

(async () => {
    let started = 0;
    let threw = false;
    try {
        await Amber.mapPool([1, 2, 3, 4, 5, 6], 1, async (x) => {
            started += 1;
            if (x === 2) throw new Error('boom');
            return x;
        });
    } catch (e) {
        threw = e.message === 'boom';
    }
    assert(threw && started === 2, `mapPool stops launching remaining items after rejection (started=${started})`);

    if (failed) {
        console.error(`${failed} import test(s) failed`);
        process.exit(1);
    }
    console.log('import tests passed');
})();
