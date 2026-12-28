'use strict';

const fs = require('fs');
const path = require('path');
const {
    MANAGED_STATES,
    REGULATED_STATES,
    markersForState,
    regulatedMarkersForState,
    matchNetworks,
    cleanName,
    normStart,
    normEnd,
    parseFit,
    parsePlan,
    mergeVariants,
    formatPlanEntry,
    replaceStateManagedBlock,
    replaceRegulatedStateBlock,
    stripHtml,
    parseAusDate,
    parseJacanaNtHtml,
    parseSynergyWaHtml,
    parseWaGovDriftHtml,
    validateManagedPlans
} = require('../scripts/update-plans.js');

let failed = 0;
function assert(cond, message) {
    if (!cond) {
        failed += 1;
        console.error('FAIL:', message);
    } else {
        console.log('ok:', message);
    }
}
const near = (a, b, tol) => Math.abs(a - b) < (tol || 1e-6);

// ---- matchNetworks ----
{
    const m = matchNetworks(['Essential Energy', 'Essential Energy Standard', 'Essential Energy Far West', 'Ausgrid', 'Ergon']);
    assert(m.map((n) => n.key).join(',') === 'essential,ausgrid', `matchNetworks deduplicates Essential and skips Far West/Ergon (got ${m.map((n) => n.key).join(',')})`);
    const tas = matchNetworks(['TasNetworks']);
    assert(tas.length === 1 && tas[0].state === 'TAS' && tas[0].clock === 'nem', 'matchNetworks maps TasNetworks to TAS/nem clock');
    const act = matchNetworks(['Evoenergy']);
    assert(act.length === 1 && act[0].state === 'ACT' && act[0].label === 'Evoenergy', 'matchNetworks maps Evoenergy to ACT');
}

// ---- cleanName ----
assert(cleanName('AGL Residential Standing Offer', 'AGL', 'flat', 'Ausgrid') === 'AGL Standing Offer (Ausgrid, Flat)', 'cleanName AGL Standing');
assert(cleanName('AGL Residential Solar Sharer Offer', 'AGL', 'tou', 'Ausgrid') === 'AGL Solar Sharer (Ausgrid, TOU)', 'cleanName AGL Solar Sharer avoids Offer suffix');
assert(cleanName('EnergyAustralia Seniors Offer', 'EnergyAustralia', 'flat', 'Ausgrid') === 'EnergyAustralia NSW Seniors (Ausgrid, Flat)', 'cleanName EnergyAustralia Seniors -> NSW Seniors');
assert(cleanName('EnergyAustralia Seniors Offer', 'EnergyAustralia', 'flat', 'Energex') === 'EnergyAustralia Seniors (Energex, Flat)', 'cleanName EnergyAustralia Seniors omits NSW outside NSW');
assert(cleanName('Red Energy Living Energy', 'Red Energy', 'tou', 'Ausgrid') === 'Red Energy Living Energy Saver (Ausgrid, TOU)', 'cleanName Red Energy Living Energy -> Living Energy Saver');
assert(cleanName('Flipped Energy Anytime Switched On 2.5!', 'Flipped Energy', 'flat', 'Ausgrid') === 'Flipped Energy Anytime (Ausgrid, Flat)', 'cleanName strips Switched On suffix');
assert(cleanName('Freedom Switched On 2.4! Controlled Load', 'Flipped Energy', 'tou', 'Ausgrid') === 'Flipped Energy Freedom (Ausgrid, TOU)', 'cleanName strips Controlled Load before Switched On');
assert(cleanName('Freedom Residential Single + CL 1', 'CovaU', 'flat', 'Ausgrid') === 'CovaU Freedom (Ausgrid, Flat)', 'cleanName strips + CL and Single for CovaU');
assert(cleanName('The One Plan - NOV2026', 'OVO', 'tou', 'CitiPower') === 'OVO The One Plan (CitiPower, TOU)', 'cleanName strips VEC month-year suffix');
assert(cleanName('aurora+ on Time of Use', 'Aurora', 'tou', 'TasNetworks') === 'Aurora Plus on Time of Use (TasNetworks, TOU)', 'cleanName normalizes aurora+ keeping Aurora prefix');
assert(cleanName('Origin Very Long Marketing Promotional Plan Variable Electricity', 'Origin', 'flat', 'Ausgrid') === null, 'cleanName rejects rendered labels > 37 chars');

// ---- normStart / normEnd ----
assert(normStart('9:00') === '09:00' && normStart('15:30:00') === '15:30', 'normStart normalizes valid half-hours');
assert(normStart('15:15') === null && normStart('24:00') === null, 'normStart rejects non-half-hours');
assert(normEnd('23:59', '00:00') === '23:59', 'normEnd keeps 23:59 when start is 00:00');
assert(normEnd('23:59', '15:00') === '00:00', 'normEnd maps 23:59 to 00:00 when start is not 00:00');
assert(normEnd('24:00', '16:00') === '00:00', 'normEnd maps 24:00 to 00:00 and never emits 24:00');
assert(normEnd('14:59', '11:00') === '15:00' && normEnd('14:29', '11:00') === '14:30', 'normEnd rounds :59 and :29 to half-hour boundaries');
assert(normEnd('14:15', '11:00') === null, 'normEnd rejects non-half-hour end');

// ---- parseFit ----
// Standard singleTariff preferred over EA029 two-way timeVaryingTariffs.
const ea029Fit = parseFit({
    solarFeedInTariff: [
        { payerType: 'RETAILER', displayName: 'Standard FiT', singleTariff: { rates: [{ unitPrice: '0.025' }] } },
        { payerType: 'RETAILER', displayName: 'EA029 Two-Way Export Tariff', timeVaryingTariffs: [{ rates: [{ unitPrice: '0.10' }], timeVariations: [{ days: ['ALL'], startTime: '16:00', endTime: '21:00' }] }] }
    ]
});
assert(ea029Fit && near(ea029Fit.feedIn, 2.5) && !ea029Fit.feedInWindows, 'parseFit prefers standard singleTariff over EA029 two-way');

// Multi-entry singleTariff FiT (AGL Solar Savers / Origin Solar Partner Plus style).
const multiSingleFit = parseFit({
    solarFeedInTariff: [
        { payerType: 'RETAILER', displayName: 'First 8 kWh', singleTariff: { rates: [{ volume: 8, unitPrice: '0.12' }] } },
        { payerType: 'RETAILER', displayName: 'After 8 kWh', singleTariff: { rates: [{ unitPrice: '0.03' }] } }
    ]
});
assert(multiSingleFit && near(multiSingleFit.feedIn, 3) && multiSingleFit.feedInWindows.length === 1
    && near(multiSingleFit.feedInWindows[0].rate, 12) && multiSingleFit.feedInWindows[0].capKwh === 8
    && near(multiSingleFit.feedInWindows[0].overRate, 3), 'parseFit combines multi-entry singleTariff FiT tiers');

// 2-tier singleTariff sorted with capped tier first even if API sends uncapped first.
const tieredFit = parseFit({
    solarFeedInTariff: [
        { payerType: 'RETAILER', singleTariff: { rates: [{ unitPrice: '0.03' }, { unitPrice: '0.08', volume: 8 }] } }
    ]
});
assert(tieredFit && near(tieredFit.feedIn, 3) && tieredFit.feedInWindows.length === 1
    && near(tieredFit.feedInWindows[0].rate, 8) && tieredFit.feedInWindows[0].capKwh === 8
    && near(tieredFit.feedInWindows[0].overRate, 3), 'parseFit sorts capped FiT tier before overRate');

// 3-tier singleTariff rejected.
assert(parseFit({
    solarFeedInTariff: [
        { payerType: 'RETAILER', singleTariff: { rates: [{ unitPrice: '0.10', volume: 5 }, { unitPrice: '0.05', volume: 10 }, { unitPrice: '0.02' }] } }
    ]
}) === null, 'parseFit rejects 3+ tier single FiT');

// timeVaryingTariffs OFF_PEAK sets baseFeedIn without emitting an off-peak feedInWindow.
const tvOffpeakFit = parseFit({
    solarFeedInTariff: [
        {
            payerType: 'RETAILER',
            timeVaryingTariffs: [
                {
                    type: 'PEAK',
                    description: '11c/kWh between 6pm and 9pm with a daily export limit of 10 kWh.',
                    rates: [{ unitPrice: '0.11' }],
                    timeVariations: [{ days: ['ALL'], startTime: '18:00', endTime: '21:00' }]
                }
            ]
        },
        {
            payerType: 'RETAILER',
            timeVaryingTariffs: [
                {
                    type: 'OFF_PEAK',
                    rates: [{ unitPrice: '0.03' }],
                    timeVariations: [{ days: ['ALL'], startTime: '21:00', endTime: '17:59' }]
                }
            ]
        }
    ]
});
assert(tvOffpeakFit && near(tvOffpeakFit.feedIn, 3) && tvOffpeakFit.feedInWindows.length === 1
    && near(tvOffpeakFit.feedInWindows[0].rate, 11) && tvOffpeakFit.feedInWindows[0].capKwh === 10
    && near(tvOffpeakFit.feedInWindows[0].overRate, 3), 'parseFit sets baseFeedIn from OFF_PEAK timeVaryingTariff and parses description cap');

// ---- parsePlan ----
const retailer = { slug: 'test', company: 'TestCo' };

// Guaranteed discounts: percentOfBill applies to daily + usage + CL; percentOfUse applies to usage + CL; conditional ignored.
const discPlan = parsePlan({
    displayName: 'Flexi Plan',
    type: 'MARKET',
    effectiveFrom: '2026-12-01',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        discounts: [
            { type: 'GUARANTEED', percentOfBill: { rate: '0.10' } },
            { type: 'GUARANTEED', percentOfUse: { rate: '0.05' } },
            { type: 'CONDITIONAL', percentOfBill: { rate: '0.50' } }
        ],
        controlledLoad: [{ singleRate: { rates: [{ unitPrice: '0.20' }] } }],
        tariffPeriod: [{
            dailySupplyCharges: '1.00',
            rateBlockUType: 'singleRate',
            singleRate: { rates: [{ unitPrice: '0.30' }] }
        }],
        solarFeedInTariff: [{ payerType: 'RETAILER', singleTariff: { rates: [{ unitPrice: '0.04' }] } }]
    }
}, retailer);
assert(discPlan.ok && near(discPlan.plan.daily, 99) && near(discPlan.plan.flat, 28.22) && near(discPlan.plan.cl, 18.81) && near(discPlan.plan.feedIn, 4),
    'parsePlan applies GUARANTEED bill/use discounts, ignores CONDITIONAL, leaves FiT ex-GST');

// GloBird Four4Free style: free band with 2nd tier over-cap rate sets offpeak.rate.
const four4Free = parsePlan({
    displayName: 'FOUR4FREE Residential',
    type: 'MARKET',
    effectiveFrom: '2026-11-30',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '1.80',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'PEAK', rates: [{ unitPrice: '0.51' }], timeOfUse: [{ days: ['ALL'], startTime: '16:00', endTime: '22:59' }] },
                { type: 'OFF_PEAK', rates: [{ volume: 30, unitPrice: '0.00' }, { unitPrice: '0.20' }], timeOfUse: [{ days: ['ALL'], startTime: '11:00', endTime: '14:59' }] },
                { type: 'SHOULDER', rates: [{ unitPrice: '0.34' }], timeOfUse: [{ days: ['ALL'], startTime: '15:00', endTime: '15:59' }] }
            ]
        }]
    }
}, { slug: 'globird', company: 'GloBird' });
assert(four4Free.ok && four4Free.plan.tou.free.capKwh === 30 && near(four4Free.plan.tou.offpeak.rate, 22)
    && near(four4Free.plan.tou.shoulder.rate, 37.4) && near(four4Free.plan.tou.peak.rate, 56.1),
    'parsePlan uses 2nd tier rate of free band as offpeak over-cap rate');

// Overnight EV SHOULDER <= 20c promoted to superOffpeak; daytime/high SHOULDER kept as shoulder; SHOULDER === offpeak omitted.
const evPlan = parsePlan({
    displayName: 'The EV Plan',
    type: 'MARKET',
    effectiveFrom: '2026-10-01',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '1.60',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'PEAK', rates: [{ unitPrice: '0.5472' }], timeOfUse: [{ days: ['ALL'], startTime: '15:00', endTime: '20:59' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.2185' }], timeOfUse: [{ days: ['ALL'], startTime: '06:00', endTime: '14:59' }] },
                { type: 'SHOULDER', rates: [{ unitPrice: '0.0409091' }], timeOfUse: [{ days: ['ALL'], startTime: '00:00', endTime: '05:59' }] }
            ]
        }]
    }
}, { slug: 'ovo-energy', company: 'OVO' });
assert(evPlan.ok && evPlan.plan.tou.superOffpeak && near(evPlan.plan.tou.superOffpeak.rate, 4.5) && !evPlan.plan.tou.shoulder,
    'parsePlan promotes overnight SHOULDER <= 20c to superOffpeak');

const sameShoulder = parsePlan({
    displayName: 'Power House',
    type: 'MARKET',
    effectiveFrom: '2026-10-01',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '1.00',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'PEAK', rates: [{ unitPrice: '0.50' }], timeOfUse: [{ days: ['ALL'], startTime: '15:00', endTime: '21:00' }] },
                { type: 'SHOULDER', rates: [{ unitPrice: '0.25' }], timeOfUse: [{ days: ['ALL'], startTime: '07:00', endTime: '15:00' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }] }
            ]
        }]
    }
}, retailer);
assert(sameShoulder.ok && !sameShoulder.plan.tou.shoulder, 'parsePlan omits redundant shoulder equal to offpeak');

// Endeavour seasonal peak (<= 5% spread) collapses cleanly.
const endSeasonal = parsePlan({
    displayName: 'Smart Saver',
    type: 'MARKET',
    effectiveFrom: '2026-10-01',
    geography: { distributors: ['Endeavour'] },
    electricityContract: {
        tariffPeriod: [
            {
                startDate: '11-01', endDate: '03-31',
                dailySupplyCharges: '1.50',
                rateBlockUType: 'timeOfUseRates',
                timeOfUseRates: [
                    { type: 'PEAK', rates: [{ unitPrice: '0.381' }], timeOfUse: [{ days: ['WEEKDAYS'], startTime: '16:00', endTime: '19:59' }] },
                    { type: 'OFF_PEAK', rates: [{ unitPrice: '0.292' }] }
                ]
            },
            {
                startDate: '04-01', endDate: '10-31',
                dailySupplyCharges: '1.50',
                rateBlockUType: 'timeOfUseRates',
                timeOfUseRates: [
                    { type: 'PEAK', rates: [{ unitPrice: '0.3856' }], timeOfUse: [{ days: ['WEEKDAYS'], startTime: '16:00', endTime: '19:59' }] },
                    { type: 'OFF_PEAK', rates: [{ unitPrice: '0.292' }] }
                ]
            }
        ]
    }
}, { slug: 'agl', company: 'AGL', allPlans: true });
assert(endSeasonal.ok && near(endSeasonal.plan.tou.peak.rate, 41.91) && !endSeasonal.plan.tou.peak.windows[0].months,
    'parsePlan collapses Endeavour seasonal peak within 5% spread');

// VEC all-SHOULDER 3-band TOU reclassification.
const vecTou = parsePlan({
    displayName: 'The One Plan - NOV2026',
    type: 'MARKET',
    effectiveFrom: '2026-10-29',
    geography: { distributors: ['Citipower'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '0.8589',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'SHOULDER', rates: [{ unitPrice: '0.2716' }], timeOfUse: [{ days: ['ALL'], startTime: '16:00', endTime: '21:00' }] },
                { type: 'SHOULDER', rates: [{ unitPrice: '0.1501' }], timeOfUse: [{ days: ['ALL'], startTime: '21:00', endTime: '00:00' }, { days: ['ALL'], startTime: '00:00', endTime: '11:00' }] },
                { type: 'SHOULDER', rates: [{ unitPrice: '0.09' }], timeOfUse: [{ days: ['ALL'], startTime: '11:00', endTime: '16:00' }] }
            ]
        }]
    }
}, { slug: 'ovo-energy', company: 'OVO' });
assert(vecTou.ok && vecTou.name === 'OVO The One Plan (CitiPower, TOU)'
    && near(vecTou.plan.tou.peak.rate, 29.88) && near(vecTou.plan.tou.offpeak.rate, 16.51)
    && vecTou.plan.tou.shoulder && near(vecTou.plan.tou.shoulder.rate, 9.9),
    'parsePlan reclassifies VEC all-SHOULDER 3-band TOU into peak/offpeak/shoulder');

// Rejections.
assert(!parsePlan({
    displayName: 'Demand Plan',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{ dailySupplyCharges: '1.00', demandCharges: [{ amount: '10' }], rateBlockUType: 'singleRate', singleRate: { rates: [{ unitPrice: '0.30' }] } }]
    }
}, retailer).ok, 'parsePlan rejects demand charges');

assert(!parsePlan({
    displayName: 'Stepped Flat',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{ dailySupplyCharges: '1.00', rateBlockUType: 'singleRate', singleRate: { rates: [{ unitPrice: '0.30', volume: 10 }, { unitPrice: '0.25' }] } }]
    }
}, retailer).ok, 'parsePlan rejects stepped flat blocks');

assert(!parsePlan({
    displayName: 'Capped EV',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '1.00',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.08', volume: 10 }], timeOfUse: [{ days: ['ALL'], startTime: '00:00', endTime: '06:00' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }] }
            ]
        }]
    }
}, retailer).ok, 'parsePlan rejects capped non-zero TOU band');

assert(!parsePlan({
    displayName: 'Fake TOU',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [{
            dailySupplyCharges: '1.00',
            rateBlockUType: 'timeOfUseRates',
            timeOfUseRates: [
                { type: 'PEAK', rates: [{ unitPrice: '0.30' }], timeOfUse: [{ days: ['ALL'], startTime: '15:00', endTime: '21:00' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.30' }] }
            ]
        }]
    }
}, retailer).ok, 'parsePlan rejects fake-TOU single rate');

// ---- mergeVariants: CL1 selection, promo/wildlife dedup ----
const merged = mergeVariants([
    {
        ok: true, state: 'NSW', networkKey: 'ausgrid', company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: true, clRates: [20.93],
        plan: { rateType: 'flat', daily: 155, flat: 29.82, feedIn: 3, cl: 20.93, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, state: 'NSW', networkKey: 'ausgrid', company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: true, clRates: [17.37],
        plan: { rateType: 'flat', daily: 152, flat: 29.82, feedIn: 3, cl: 17.37, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, state: 'NSW', networkKey: 'ausgrid', company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: false, clRates: [],
        plan: { rateType: 'flat', daily: 149.57, flat: 29.82, feedIn: 3, cl: 0, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, state: 'NSW', networkKey: 'ausgrid', company: 'Red Energy', name: 'Red Energy Wildlife (Ausgrid, Flat)', hasCl: false, clRates: [17.33],
        plan: { rateType: 'flat', daily: 134.75, flat: 28.12, feedIn: 2.5, cl: 17.33, demand: { e: false }, asAt: '2026-12-15' }
    },
    {
        ok: true, state: 'NSW', networkKey: 'ausgrid', company: 'Red Energy', name: 'Red Energy Living Energy Saver (Ausgrid, Flat)', hasCl: false, clRates: [17.33],
        plan: { rateType: 'flat', daily: 134.75, flat: 28.12, feedIn: 2.5, cl: 17.33, demand: { e: false }, asAt: '2026-10-14' }
    }
]);
const aglMerged = merged.filter((m) => m.company === 'AGL');
const redMerged = merged.filter((m) => m.company === 'Red Energy');
assert(aglMerged.length === 1 && near(aglMerged[0].plan.daily, 149.57) && near(aglMerged[0].plan.cl, 17.37),
    'mergeVariants picks non-CL daily and minimum positive CL1 rate');
assert(redMerged.length === 1 && redMerged[0].name === 'Red Energy Living Energy Saver (Ausgrid, Flat)',
    'mergeVariants keeps Living Energy Saver over Wildlife when rates match');

// ---- replaceStateManagedBlock & formatPlanEntry ----
const { begin, end } = markersForState('NSW');
const sample = `{\n            'Manual (Ausgrid, Flat)': { rateType: 'flat' },\n            ${begin}\n            'Old (Ausgrid, Flat)': { rateType: 'flat' }\n            ${end}\n}`;
const formatted = formatPlanEntry('TestCo Plan (Ausgrid, Flat)', {
    rateType: 'flat', daily: 100, flat: 30, feedIn: 2, cl: 15, demand: { e: false }, asAt: '2026-12-01'
});
const replaced = replaceStateManagedBlock(sample, 'NSW', formatted);
assert(replaced.includes("'Manual (Ausgrid, Flat)'") && !replaced.includes("'Old (Ausgrid, Flat)'") && replaced.includes("'TestCo Plan (Ausgrid, Flat)'"),
    'replaceStateManagedBlock preserves manual plans and replaces only managed section');

// ---- NT & WA regulated HTML helpers ----
assert(stripHtml('<style>.a{}</style><p>Hello&nbsp;&amp;&nbsp;World</p><script>x()</script>') === 'Hello & World',
    'stripHtml strips script/style/tags and decodes entities');
assert(parseAusDate('effective at 1 July 2026') === '2026-07-01' && parseAusDate('no date here') === null,
    'parseAusDate converts Australian dates to ISO');

const ntSampleHtml = `
  <h2>Electricity tariffs – Residential</h2><p>Valid from 1 July 2026 to 30 June 2027.</p>
  <h3>Standard Residential</h3>
  <table><tr><td>Unit price (per kilowatt hour)</td><td>28.7989 cents</td><td>31.6788 cents</td></tr>
  <tr><td>Fixed daily charge</td><td>56.77272 cents</td><td>62.45 cents</td></tr></table>
  <h3>Time of Use</h3>
  <table><tr><td>Unit price (per kilowatt hour) – 9am-3pm daily</td><td>23.48127 cents</td><td>25.8294 cents</td></tr>
  <tr><td>Unit price (per kilowatt hour) – all other times</td><td>30.19681 cents</td><td>33.2165 cents</td></tr>
  <tr><td>Fixed daily charge</td><td>56.77272 cents</td><td>62.45 cents</td></tr></table>
  <h3>Solar feed-in tariffs</h3>
  <table><tr><td>Anytime FiT The standard FiT for customers with rooftop solar.</td><td>9.33</td></tr>
  <tr><td>Super FiT Applied automatically from 3pm to 9pm daily.</td><td>18.66</td></tr></table>
`;
const ntParsed = parseJacanaNtHtml(ntSampleHtml);
assert(ntParsed.ok && ntParsed.entries.length === 2
    && ntParsed.entries[0].plan.daily === 62.45 && ntParsed.entries[0].plan.flat === 31.6788 && ntParsed.entries[0].plan.feedIn === 9.33
    && ntParsed.entries[1].plan.tou.shoulder.rate === 25.8294 && ntParsed.entries[1].plan.tou.offpeak.rate === 33.2165
    && ntParsed.entries[1].plan.feedInWindows[0].rate === 18.66 && ntParsed.entries[1].plan.asAt === '2026-07-01',
    'parseJacanaNtHtml parses inc-GST NT rates, anytime FiT, and Super FiT');
assert(!parseJacanaNtHtml('<html><body>Redesigned page</body></html>').ok,
    'parseJacanaNtHtml rejects missing sections');
assert(!parseJacanaNtHtml(ntSampleHtml.replace('31.6788 cents', '999.99 cents')).ok,
    'parseJacanaNtHtml rejects out-of-bounds usage rate');

const waA1Html = '<p>Supply charge 119.2419 cents per day</p><p>Electricity charge 33.2621 cents per unit</p><p>correct as at 1 July 2026</p>';
const waMiddayHtml = '<p>effective at 1 July 2026</p><p>Supply charge 132.7806 cents per day</p><p>Everyday Super Off Peak electricity charge 8.8520 cents per unit</p><p>Peak electricity charge 55.3253 cents per unit</p><p>Everyday Off-peak electricity charge 24.3431 cents per unit</p>';
const waEvHtml = '<p>effective at 1 July 2026</p><p>Supply charge 132.7806 cents per day</p><p>Standard home electricity charge 55.3253 cents per unit</p><p>Super Off Peak electricity charge 8.8520 cents per unit</p><p>Overnight electricity charge 19.9172 cents per unit</p><p>Everyday EV off peak electricity charge 24.3431 cents per unit</p>';
const waDebsHtml = '<p>between 3pm and 9pm: 10 cents^ per unit before 3pm or after 9pm: 2 cents^ per unit</p>';
const waParsed = parseSynergyWaHtml({ a1Html: waA1Html, middayHtml: waMiddayHtml, evHtml: waEvHtml, debsHtml: waDebsHtml });
assert(waParsed.ok && !waParsed.evWarning && waParsed.entries.length === 3
    && waParsed.entries[0].plan.flat === 33.2621 && waParsed.entries[0].plan.feedIn === 2 && waParsed.entries[0].plan.feedInWindows[0].rate === 10
    && waParsed.entries[1].plan.tou.shoulder.rate === 8.852 && waParsed.entries[1].plan.tou.peak.rate === 55.3253
    && waParsed.entries[2].name === 'Synergy EV Add On (TOU)' && waParsed.entries[2].plan.tou.shoulder.rate === 19.9172,
    'parseSynergyWaHtml parses A1, Midday Saver, EV Add On, and DEBS');
assert(!parseSynergyWaHtml({ a1Html: waA1Html, middayHtml: waMiddayHtml.replace('8.8520', '90.0000'), evHtml: null, debsHtml: waDebsHtml }).ok,
    'parseSynergyWaHtml rejects Midday Saver when superOffpeak >= offpeak');

const waGovPricingHtml = `
  <p>All prices below are current as of 1 July 2026.</p>
  <h4>Residential electricity tariff: A1 and A2</h4>
  <table>
    <tr><td>Supply charge - per day</td><td>$1.1605</td><td>$1.1924</td></tr>
    <tr><td>Electricity charge - cents per unit</td><td>32.3719</td><td>33.2621</td></tr>
  </table>
  <h4>Residential hot water heading tariff (existing customers only): B1</h4>
`;
const waGovDebsHtml = `
  <p>DEBS rates for Synergy customers as of 1 July 2024:
  Peak-rates: Electricity exported between 3pm to 9pm earns 10 cents per kilowatt-hour (kWh);
  Off-peak rates: Electricity exported between 9pm and 3pm earns 2 cents per kilowatt-hour (kWh).
  DEBS rates for most Horizon Power customers as of 1 July 2024: Peak-rates: 10 cents</p>
`;
const waGovParsed = parseWaGovDriftHtml({ pricingHtml: waGovPricingHtml, debsHtml: waGovDebsHtml });
assert(waGovParsed.ok && waGovParsed.asAt === '2026-07-01'
    && near(waGovParsed.daily, 119.24) && near(waGovParsed.flat, 33.2621)
    && near(waGovParsed.debsPeak, 10) && near(waGovParsed.debsOff, 2),
    'parseWaGovDriftHtml parses Energy Policy WA A1 and Synergy DEBS rates');
assert(!parseWaGovDriftHtml({ pricingHtml: '<p>Changed layout</p>', debsHtml: waGovDebsHtml }).ok,
    'parseWaGovDriftHtml rejects missing A1/A2 section');
assert(!parseWaGovDriftHtml({ pricingHtml: waGovPricingHtml.replace('33.2621', '999.99'), debsHtml: waGovDebsHtml }).ok,
    'parseWaGovDriftHtml rejects out-of-bounds A1 usage rate');

const regMarkers = regulatedMarkersForState('NT');
const regSample = `NT: {\n            ${regMarkers.begin}\n            'Old NT': { rateType: 'flat' }\n            ${regMarkers.end}\n        }`;
const regReplaced = replaceRegulatedStateBlock(regSample, 'NT', formatted);
assert(!regReplaced.includes("'Old NT'") && regReplaced.includes("'TestCo Plan (Ausgrid, Flat)'"),
    'replaceRegulatedStateBlock replaces only regulated marker region');

// ---- Validate live js/templates.js across all 8 states ----
const templatesSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'templates.js'), 'utf8');
const constantsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'constants.js'), 'utf8');
const val = validateManagedPlans(templatesSrc, constantsSrc);
const allEight = MANAGED_STATES.concat(REGULATED_STATES);
assert(val.ok && allEight.every((s) => val.counts[s] > 0),
    `validateManagedPlans passes across all 8 states (${JSON.stringify(val.counts)}${val.errors.length ? ': ' + val.errors.join('; ') : ''})`);

if (failed) {
    console.error(`\n${failed} assertion(s) failed`);
    process.exit(1);
}
console.log('\nAll plan updater unit tests passed');
