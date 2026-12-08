'use strict';

require('../js/constants.js');
require('../js/time.js');
require('../js/templates.js');
require('../js/costs.js');
require('../js/csv.js');
require('../js/monthly.js');
require('../js/networks.js');
require('../js/estimate.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) { failed += 1; console.error('FAIL:', message); } else { console.log('ok:', message); }
}
const near = (a, b, tol) => Math.abs(a - b) < (tol || 1e-6);

// ---- NEM12 parsing ----
const day = (values) => values.join(',');
const flat = (v, n) => new Array(n || 48).fill(v);
const nightOnly = Array.from({ length: 48 }, (_, i) => (i < 14 || i >= 44 ? 0.5 : 0));
const middayExport = Array.from({ length: 48 }, (_, i) => (i >= 20 && i < 30 ? 1 : 0));
const nem12 = [
    '100,NEM12,202601010000,AUSGRID,RETAILER',
    '200,4102000001,E1E2B1,E1,E1,N1,123,kWh,30,',
    `300,20260115,${day(flat(0.5))},A,,,20260116000000,`,
    `300,20260116,${day(flat(0.4))},A,,,20260117000000,`,
    // A corrected reading for 16 Jan replaces the first.
    `300,20260116,${day(flat(0.6))},A,,,20260118000000,`,
    '400,1,48,A,,',
    '200,4102000001,E1E2B1,E2,E2,N2,123,Wh,30,',
    `300,20260115,${day(nightOnly.map((v) => v * 1000))},A,,,20260116000000,`,
    `300,20260116,${day(nightOnly.map((v) => v * 1000))},A,,,20260116000000,`,
    '200,4102000001,E1E2B1,B1,B1,N3,123,kWh,30,',
    `300,20260115,${day(middayExport)},A,,,20260116000000,`,
    `300,20260116,${day(middayExport)},A,,,20260116000000,`,
    '200,4102000001,E1E2B1,Q1,Q1,N4,123,kVArh,30,',
    `300,20260115,${day(flat(0.1))},A,,,20260116000000,`,
    '900'
].join('\r\n');

const parsed = Amber.parseNem12(nem12);
assert(parsed.ok && parsed.nmi === '4102000001', 'NEM12 parsed, NMI found');
const n = parsed.nmis[parsed.nmi];
assert(Object.keys(n.channels).sort().join() === 'B1,E1,E2', `energy channels only (${Object.keys(n.channels)})`);
assert(near(n.channels.E1.kwh, 48 * 0.5 + 48 * 0.6), 'later 300 row replaces the earlier one for the same day');
assert(near(n.channels.E2.kwh, 2 * 18 * 0.5), 'Wh converted to kWh');
assert(n.days.join() === '2026-01-15,2026-01-16' && n.firstDay === '2026-01-15', 'days');
assert(!Amber.parseNem12('Date,Time,kWh\n2026-01-01,00:30,1').ok, 'rejects files that are not NEM12');

// Some portals export only the data rows (no 100/900), with spaces around fields, 5-minute data
// and a hot-water circuit on its own meter that is off most of the day.
const hotWater = Array.from({ length: 288 }, (_, i) => (i >= 252 && i < 264 ? 0.397 : 0));
const house = Array.from({ length: 288 }, (_, i) => 0.02 + (i >= 204 && i < 240 ? 0.1 : 0));
const bare = [
    '200,4102000099,E1E3Q1,E1,E1,E1,M1,kWh,5, ',
    `300,20250801,${house.map((v) => v.toFixed(7)).join(',')} , ,20250802045850,`,
    '400,1,288,A, , ',
    '200,4102000099,E1E3Q1,E3,E3,E3,M2,kWh,5, ',
    `300,20250801,${hotWater.map((v) => v.toFixed(7)).join(',')} , ,20250802045850,`,
    '200,4102000099,E1E3Q1,Q1,Q1,E1,M1,kVArh,5, ',
    `300,20250801,${house.map(() => '0.0100000').join(',')} , ,20250802045850,`
].join('\n');
const bareParsed = Amber.parseNem12(bare);
const bareNmi = bareParsed.nmis['4102000099'];
assert(bareParsed.ok && Object.keys(bareNmi.channels).sort().join() === 'E1,E3' && bareNmi.channels.E1.intervalLength === 5, 'data rows without a 100 header are read; kVArh left out');
assert(near(bareNmi.channels.E3.kwh, 12 * 0.397) && near(bareNmi.channels.E1.kwh, 288 * 0.02 + 36 * 0.1), 'values read despite spaces');
const bareRoles = Amber.guessNem12Roles(bareNmi);
assert(bareRoles.E1 === 'general' && bareRoles.E3 === 'controlledLoad', `a circuit that is off most of the day is controlled load (${JSON.stringify(bareRoles)})`);
assert(Amber.nem12DaytimeShare(bareNmi.channels.E3) === 0 && Amber.nem12DaytimeShare({ days: { d: Array.from({ length: 48 }, (_, i) => (i === 26 ? 1 : 0)) } }) === 1, 'daytime share of a channel');

const roles = Amber.guessNem12Roles(n);
assert(roles.E1 === 'general' && roles.E2 === 'controlledLoad' && roles.B1 === 'feedIn', `roles guessed (${JSON.stringify(roles)})`);
assert(Amber.networkForNmi('4102000001') === 'ausgrid' && Amber.networkForNmi('6203123456') === 'powercor' && Amber.networkForNmi('9999') === null, 'network from NMI');

// ---- Wholesale price lookup ----
// January 2026 and February 2026 at flat prices; the interval ending 1 Feb 00:00 belongs to January's file.
const prices = { '2026-01': new Array(31 * 288).fill(100), '2026-02': new Array(28 * 288).fill(200) };
const feb1 = Date.parse('2026-02-01T00:00:00Z');
assert(Amber.rrpForInterval(prices, feb1, 30) === 100, 'interval ending at midnight on the 1st uses the previous month');
assert(Amber.rrpForInterval(prices, feb1 + 900000, 30) === (3 * 100 + 3 * 200) / 6, '30-minute price averages six 5-minute prices across months');
assert(Amber.rrpForInterval(prices, Date.parse('2026-03-01T00:05:00Z'), 5) === null, 'missing month gives null');

// ---- Amber price rebuild (Ausgrid EA116 + EA029 + EA030) ----
const est = Amber.estimateAmberUsage(n, { networkKey: 'ausgrid', tariffCode: 'EA116', exportCode: 'EA029', clCode: 'EA030', roles, prices });
assert(Object.keys(est.days).length === 2 && !est.missingPrice.length, 'both days priced');
const items = est.days['2026-01-15'];
const gen = items.filter((i) => i.channelType === 'general');
const expectGeneral = (1.048 * 10 + 2.81 + 1.01 + 0.96 + 1.00) * 1.1;
assert(gen.length === 48 && near(gen[0].perKwh, expectGeneral), `general price = (LF × wholesale + EA116 + charges) + GST (${gen[0].perKwh.toFixed(4)})`);
const cl = items.find((i) => i.channelType === 'controlledLoad');
assert(near(cl.perKwh, (1.048 * 10 + 2.97 + 2.97) * 1.1), 'controlled load at EA030');
// January is daylight saving: NEM 11:00–11:30 is local 12:00–12:30 (export charge); NEM 15:30–16:00 is local 16:30 (reward).
const fiAt = (nemEnd) => items.find((i) => i.channelType === 'feedIn' && i.nemTime === `2026-01-15T${nemEnd}:00+10:00`);
assert(near(fiAt('11:30').perKwh, -10.48 + 1.232), 'midday export carries the EA029 charge (settled on the bill)');
assert(near(fiAt('16:00').perKwh, -10.48 - 3.86), 'evening export gets the EA029 reward');
assert(near(fiAt('03:00').perKwh, -10.48), 'other exports at the wholesale price');
const flagged = gen.filter((i) => i.tariffInformation && i.tariffInformation.demandWindow);
assert(flagged.length === 12 && flagged[0].nemTime === '2026-01-15T14:30:00+10:00', `demand window 3–9pm local (${flagged.length}, first ${flagged[0] && flagged[0].nemTime})`);

// Quarterly wholesale cap: at $300/MWh the wholesale part (34.6c) is credited down to 14.98c.
const dear = { '2026-01': new Array(31 * 288).fill(300) };
const capped = Amber.estimateAmberUsage(n, { networkKey: 'ausgrid', tariffCode: 'EA116', exportCode: 'EA029', clCode: 'EA030', roles, prices: dear });
const g = capped.days['2026-01-15'].find((i) => i.channelType === 'general');
assert(near(g.perKwh, 14.98 + (2.81 + 2.97) * 1.1, 1e-6) && capped.summary.quarters['2026-Q1'].capped && capped.summary.capCreditCents > 0, `price cap applied (${g.perKwh.toFixed(3)})`);

// Two-way import tariff with its own export part and daily free level (Jemena A10E: 1 kWh/day free, 3c charge 11am–4pm).
const jem = Amber.estimateAmberUsage(n, { networkKey: 'jemena', tariffCode: 'A10E', roles, prices });
const jemFi = jem.days['2026-01-15'].filter((i) => i.channelType === 'feedIn' && i.kwh > 0);
const lf = Amber.NETWORKS.jemena.lossFactor;
// NEM 10:00–10:30 is local 11:00–11:30: the first 1 kWh is free of the charge.
assert(near(jemFi[0].perKwh, -lf * 10), 'first kWh of the day is under the free export level');
assert(near(jemFi[1].perKwh, -lf * 10 + 3.00), 'then the export charge applies');

// ---- Meter changes and gaps ----
// A meter that switches from 30-minute kWh to 5-minute Wh part way through the file.
const switchedNmi = Amber.parseNem12([
    '100,NEM12,202601010000,AUSGRID,RETAILER',
    '200,4102000002,E1,E1,E1,N1,M1,kWh,30,',
    `300,20260114,${day(flat(0.5))},A,,,20260115000000,`,
    '200,4102000002,E1,E1,E1,N1,M1,Wh,5,',
    `300,20260115,${day(flat(1000, 288))},A,,,20260116000000,`,
    '900'
].join('\n')).nmis['4102000002'];
const switched = switchedNmi.channels.E1;
assert(switched.days['2026-01-15'].length === 288 && near(switched.kwh, 24 + 288), `each section keeps its own interval length and unit (${switched.kwh} kWh)`);
const switchedEst = Amber.estimateAmberUsage(switchedNmi, { networkKey: 'ausgrid', tariffCode: 'EA025', roles: { E1: 'general' }, prices });
const fiveMin = switchedEst.days['2026-01-15'];
assert(fiveMin.length === 288 && fiveMin.every((i) => i.duration === 5) && fiveMin[287].nemTime === '2026-01-16T00:00:00+10:00'
    && switchedEst.days['2026-01-14'].length === 48, 'after the switch, days are priced as 5-minute intervals');

// Rows missing readings are left out and listed, not filled with zeros; a later full row for the day replaces a bad one.
const gappy = Amber.parseNem12([
    '100,NEM12,202601010000,AUSGRID,RETAILER',
    '200,4102000003,E1,E1,E1,N1,M1,kWh,30,',
    `300,20260114,${day(flat(0.5))},A,,,20260115000000,`,
    '300,20260115,0.5,0.5,A,,,20260116000000,',
    `300,20260116,${day(flat(0.5).map((v, i) => (i === 7 ? '' : v)))},A,,,20260117000000,`,
    `300,20260116,${day(flat(0.5))},A,,,20260118000000,`,
    `300,20260117,${day(flat(0.5).map((v, i) => (i === 7 ? '' : v)))},A,,,20260118000000,`,
    '900'
].join('\n')).nmis['4102000003'];
assert(gappy.days.join() === '2026-01-14,2026-01-16' && gappy.incompleteDays.join() === '2026-01-15,2026-01-17',
    `rows with missing readings left out and listed (days ${gappy.days}; left out ${gappy.incompleteDays})`);

// ---- Site and Amber charges ----
const site = Amber.estimateSite(n, { networkKey: 'ausgrid', tariffCode: 'EA116', exportCode: 'EA029', clCode: 'EA030', roles });
assert(site.local && site.id === 'nem12-4102000001' && site.network === 'Ausgrid', 'local site');
assert(site.channels.find((c) => c.type === 'feedIn').tariff === 'EA029', 'feed-in channel carries EA029, so the bill settlement applies');
assert(near(site.amberRates.connectionCents, (67.01 + 42.95 + 4.04) * 1.1, 1e-3) && near(site.amberRates.demandCents, 39.49 * 1.1, 1e-3), 'Amber charges from the tariff');
const endeavour = Amber.estimatedAmberRates('endeavour', 'N72', 'N50', false);
assert(near(Amber.demandCentsFor(endeavour, '2026-01'), 18.18 * 1.1, 1e-3) && near(Amber.demandCentsFor(endeavour, '2026-06'), 9.27 * 1.1, 1e-3), 'seasonal demand rate by month');

// Every network's default tariff prices a day.
Object.keys(Amber.NETWORKS).forEach((key) => {
    const net = Amber.NETWORKS[key];
    const r = Amber.estimateAmberUsage(n, { networkKey: key, tariffCode: net.defaultTariff, exportCode: net.defaultExport || '', clCode: net.defaultControlled, roles, prices });
    const ok = Object.keys(r.days).length === 2 && r.days['2026-01-15'].every((i) => Number.isFinite(i.perKwh));
    assert(ok, `${net.name} ${net.defaultTariff} prices every interval`);
});

// ---- Tasmania (TasNetworks / TAS1), Multi-NMI NEM12, CDR Plan Importer, What-If & Share Summary ----
assert(Amber.networkForNmi('8000123456') === 'tasnetworks' && Amber.NETWORKS.tasnetworks.region === 'TAS1', 'TasNetworks guessed from 8000 NMI prefix and uses TAS1');
const multiNmi = Amber.parseNem12([
    '100,NEM12,202601010000,TASNETWORKS,RETAILER',
    '200,8000111111,E1,E1,E1,N1,M1,kWh,30,',
    `300,20260115,${day(flat(0.5))},A,,,20260116000000,`,
    '200,8000222222,E1,E1,E1,N1,M2,kWh,30,',
    `300,20260115,${day(flat(0.25))},A,,,20260116000000,`,
    '900'
].join('\n'));
assert(Object.keys(multiNmi.nmis).length === 2 && near(multiNmi.nmis['8000111111'].channels.E1.kwh, 24) && near(multiNmi.nmis['8000222222'].channels.E1.kwh, 12),
    'Multi-NMI NEM12 keeps both NMIs distinct');

const cdrParsed = Amber.parseCdrPlan({
    planData: {
        displayName: 'Test CDR Plan',
        brandName: 'Origin',
        geography: { distributors: ['Ausgrid'] },
        electricityContract: {
            pricingModel: 'TIME_OF_USE',
            tariffPeriod: [{
                dailySupplyCharges: '1.10',
                rateBlockUType: 'timeOfUseRates',
                timeOfUseRates: [
                    { type: 'PEAK', rates: [{ unitPrice: '0.40' }], timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], startTime: '15:00', endTime: '21:00' }] },
                    { type: 'OFF_PEAK', rates: [{ unitPrice: '0.20' }], timeVariations: [] }
                ]
            }],
            solarFeedInTariff: [{ payerType: 'RETAILER', tariffUType: 'singleTariff', singleTariff: { rates: [{ unitPrice: '0.05' }] } }]
        }
    }
});
assert(cdrParsed && cdrParsed.ok && cdrParsed.name === 'Origin Test CDR Plan (Ausgrid, TOU)' && cdrParsed.plan.rateType === 'tou'
    && near(cdrParsed.plan.daily, 121) && near(cdrParsed.plan.tou.peak.rate, 44)
    && near(cdrParsed.plan.tou.offpeak.rate, 22) && near(cdrParsed.plan.feedIn, 5),
    'AER CDR plan importer converts ex-GST dollar rates to GST-inclusive cents and maps TOU windows');

const whatIfTotals = { E1: { type: 'general', usageData: [{ nemTime: '2026-01-15T01:00:00+10:00', kwh: 0.5, perKwh: 20 }] } };
Amber.applyWhatIfLoads(whatIfTotals, { evKm: 10000, evCharge: 'overnight', hotWater: 'heatpump', hotWaterRun: 'overnight' }, 'NSW');
assert(whatIfTotals.E1.usageData[0].kwh > 0.5, 'applyWhatIfLoads adds EV and heat-pump load to matching intervals');
Amber.applyWhatIfLoads(whatIfTotals, { evKm: 0, hotWater: '' }, 'NSW');
assert(near(whatIfTotals.E1.usageData[0].kwh, 0.5), 'applyWhatIfLoads restores baseline kWh when cleared');

const summaryTxt = Amber.formatShareSummaryText({
    startDate: '2026-01-01', endDate: '2026-01-31', numDays: 31, planName: 'Flat Plan',
    amberTotal: 80, otherTotal: 100, importKwh: 300, exportKwh: 120
});
assert(summaryTxt.includes('1 Jan 2026 to 31 Jan 2026')
    && summaryTxt.includes('Amber was $20.00 (20.0%) cheaper than Flat Plan')
    && !summaryTxt.includes('4102000001'),
'formatShareSummaryText produces privacy-safe plain-English summary');

const provisionalTxt = Amber.formatShareSummaryText({
    startDate: '2026-01-01', endDate: '2026-01-31', numDays: 31, missingDays: 5, dataDays: 26,
    gstInclusive: false, planName: 'Flat Plan', amberTotal: 80, otherTotal: 100, importKwh: 260, exportKwh: 100
});
assert(provisionalTxt.includes('26 of 31 days with readings')
    && provisionalTxt.includes('(ex GST)')
    && provisionalTxt.includes('Incomplete comparison (5 days missing) — savings are provisional.'),
'formatShareSummaryText flags incomplete comparisons and ex-GST totals');

// ---- Estimated and substituted readings in a NEM12 file ----
assert(items.every((i) => i.quality === 'billable'), 'actual (A) readings stay billable');
const flaggedFile = [
    '100,NEM12,202601010000,AUSGRID,RETAILER',
    '200,4102000001,E1,E1,E1,N1,123,kWh,30,',
    // 15 Jan substituted by the network (S14) for the whole day.
    `300,20260115,${day(flat(0.5))},S14,,,20260116000000,`,
    // 16 Jan variable (V): only intervals 11–12 were estimated.
    `300,20260116,${day(flat(0.5))},V,,,20260117000000,`,
    '400,1,10,A,,',
    '400,11,12,E52,,',
    '400,13,48,A,,',
    '900'
].join('\n');
const flaggedNmi = Amber.parseNem12(flaggedFile).nmis['4102000001'];
const marks = flaggedNmi.channels.E1.estimated;
assert(marks['2026-01-15'].every(Boolean) && marks['2026-01-16'].filter(Boolean).length === 2 && marks['2026-01-16'][10] && marks['2026-01-16'][11],
    'S14 marks a whole day; V takes each interval from its 400 rows');
const flaggedEst = Amber.estimateAmberUsage(flaggedNmi, { networkKey: 'ausgrid', tariffCode: 'EA116', roles: { E1: 'general' }, prices });
const estimatedOn = (d) => flaggedEst.days[d].filter((i) => Amber.isEstimatedQuality(i.quality)).length;
assert(estimatedOn('2026-01-15') === 48 && estimatedOn('2026-01-16') === 2, `substituted readings are marked estimated, like Amber's (${estimatedOn('2026-01-15')}, ${estimatedOn('2026-01-16')})`);
const corrected = Amber.parseNem12(flaggedFile.replace('900', `200,4102000001,E1,E1,E1,N1,123,kWh,30,\n300,20260115,${day(flat(0.5))},A,,,20260120000000,\n900`)).nmis['4102000001'];
assert(!corrected.channels.E1.estimated['2026-01-15'], 'a later actual reading for the day clears the estimate');

// Regression tests: BLND1AR exact monthly demand (no +42.6% overcharge), pre-solar & meter-swap NEM12 days,
// spaced quoted fields in parseNem12, and TasNetworks TAS87 morning + evening AEST demand windows.
{
    const blnd = Amber.estimatedAmberRates('essential', 'BLND1AR', '', false);
    // $5.1925/kW/month ex-GST = 519.25 c/kW/month -> 571.175 c/kW/month inc-GST for EVERY month (28/30/31 days)
    const febMonthly = Amber.demandCentsFor(blnd, '2026-02') * 28;
    const leapFebMonthly = Amber.demandCentsFor(blnd, '2028-02') * 29;
    const julMonthly = Amber.demandCentsFor(blnd, '2026-07') * 31;
    assert(near(febMonthly, 519.25 * 1.1, 0.02) && near(leapFebMonthly, 519.25 * 1.1, 0.02) && near(julMonthly, 519.25 * 1.1, 0.02),
        `BLND1AR exact monthly demand across 28/29/31-day months (Feb=${febMonthly.toFixed(2)}c, LeapFeb=${leapFebMonthly.toFixed(2)}c, Jul=${julMonthly.toFixed(2)}c)`);

    // Pre-solar day (2026-01-14 has only E1; 2026-01-15 has E1 + B1) must be preserved, not dropped.
    const preSolarFile = [
        ' "100" , "NEM12" , "202601010000" , "AUSGRID" , "RETAILER" ',
        ' "200" , "4102000055" , "E1B1" , "E1" , "E1" , "N1" , "M1" , "kWh" , "30" , ',
        `300,20260114,${day(flat(0.5))},A,,,20260115000000,`,
        `300,20260115,${day(flat(0.5))},A,,,20260116000000,`,
        '200,4102000055,E1B1,B1,B1,N2,M1,kWh,30,',
        `300,20260115,${day(middayExport)},A,,,20260116000000,`,
        '900'
    ].join('\n');
    const preParsed = Amber.parseNem12(preSolarFile);
    assert(preParsed.ok && preParsed.nmi === '4102000055', 'spaced quoted NEM12 fields parsed');
    const preNmi = preParsed.nmis['4102000055'];
    const preEst = Amber.estimateAmberUsage(preNmi, { networkKey: 'ausgrid', tariffCode: 'EA025', roles: { E1: 'general', B1: 'feedIn' }, prices });
    assert(Object.keys(preEst.days).sort().join() === '2026-01-14,2026-01-15',
        `pre-solar day 2026-01-14 preserved (${Object.keys(preEst.days).sort().join()})`);

    // TasNetworks TAS87 demand window uses AEST (clock: 'nem') for both 07:00-10:00 and 16:00-21:00.
    const tasEst = Amber.estimateAmberUsage(n, { networkKey: 'tasnetworks', tariffCode: 'TAS87', roles, prices });
    const tasDemand = tasEst.days['2026-01-15'].filter((i) => i.channelType === 'general' && i.tariffInformation && i.tariffInformation.demandWindow);
    // 3h morning (6 half-hours) + 5h evening (10 half-hours) = 16 half-hours in AEST
    assert(tasDemand.length === 16 && tasDemand[0].nemTime === '2026-01-15T07:30:00+10:00' && tasDemand[tasDemand.length - 1].nemTime === '2026-01-15T21:00:00+10:00',
        `TAS87 estimate flags both morning & evening AEST windows (got ${tasDemand.length})`);
}

if (failed) {
    console.error(`${failed} estimate test(s) failed`);
    process.exit(1);
}
console.log('estimate tests passed');
