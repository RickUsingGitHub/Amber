'use strict';

const fs = require('fs');
const path = require('path');
const {
    BEGIN_MARKER,
    END_MARKER,
    cleanName,
    normStart,
    normEnd,
    parseFit,
    parsePlan,
    mergeVariants,
    formatPlanEntry,
    replaceManagedBlock,
    validateAusgridPlans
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

// ---- cleanName ----
assert(cleanName('AGL Residential Standing Offer', 'AGL', 'flat') === 'AGL Standing Offer (Ausgrid, Flat)', 'cleanName AGL Standing');
assert(cleanName('AGL Residential Solar Sharer Offer', 'AGL', 'tou') === 'AGL Solar Sharer (Ausgrid, TOU)', 'cleanName AGL Solar Sharer avoids Offer suffix');
assert(cleanName('EnergyAustralia Seniors Offer', 'EnergyAustralia', 'flat') === 'EnergyAustralia NSW Seniors (Ausgrid, Flat)', 'cleanName EnergyAustralia Seniors -> NSW Seniors');
assert(cleanName('Red Energy Living Energy', 'Red Energy', 'tou') === 'Red Energy Living Energy Saver (Ausgrid, TOU)', 'cleanName Red Energy Living Energy -> Living Energy Saver');
assert(cleanName('Flipped Energy Anytime Switched On 2.5!', 'Flipped Energy', 'flat') === 'Flipped Energy Anytime (Ausgrid, Flat)', 'cleanName strips Switched On suffix');
assert(cleanName('Origin Very Long Marketing Promotional Plan Variable Electricity', 'Origin', 'flat') === null, 'cleanName rejects names > 46 chars');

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

// Description export limit fallback (Origin Battery Charge style).
const descCapFit = parseFit({
    solarFeedInTariff: [
        {
            payerType: 'RETAILER',
            timeVaryingTariffs: [
                { rates: [{ unitPrice: '0.03' }], timeVariations: [] },
                {
                    description: '11c/kWh between 6pm and 9pm with a daily export limit of 10 kWh.',
                    rates: [{ unitPrice: '0.11' }],
                    timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], startTime: '18:00', endTime: '21:00' }]
                }
            ]
        }
    ]
});
assert(descCapFit && near(descCapFit.feedIn, 3) && descCapFit.feedInWindows.length === 1
    && descCapFit.feedInWindows[0].capKwh === 10 && near(descCapFit.feedInWindows[0].overRate, 3), 'parseFit parses daily export limit from description');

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

// Seasonal collapse & free cap & Origin-style shoulder.
const seasonalTou = parsePlan({
    displayName: 'Solar Free Plan',
    type: 'MARKET',
    effectiveFrom: '2026-11-01',
    geography: { distributors: ['Ausgrid'] },
    electricityContract: {
        tariffPeriod: [
            {
                startDate: '11-01', endDate: '03-31',
                dailySupplyCharges: '1.50',
                rateBlockUType: 'timeOfUseRates',
                timeOfUseRates: [
                    { type: 'FREE', rates: [{ unitPrice: '0', volume: 24 }], timeVariations: [{ days: ['ALL'], startTime: '11:00', endTime: '14:00' }] },
                    { type: 'PEAK', rates: [{ unitPrice: '0.50' }], timeVariations: [{ days: ['ALL'], startTime: '15:00', endTime: '21:00' }] },
                    { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }], timeVariations: [] }
                ]
            },
            {
                startDate: '04-01', endDate: '10-31',
                dailySupplyCharges: '1.50',
                rateBlockUType: 'timeOfUseRates',
                timeOfUseRates: [
                    { type: 'FREE', rates: [{ unitPrice: '0', volume: 24 }], timeVariations: [{ days: ['ALL'], startTime: '11:00', endTime: '14:00' }] },
                    { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }], timeVariations: [] }
                ]
            }
        ]
    }
}, retailer);
assert(seasonalTou.ok && seasonalTou.plan.tou.free.capKwh === 24
    && !seasonalTou.plan.tou.free.windows[0].months
    && JSON.stringify(seasonalTou.plan.tou.peak.windows[0].months) === '[1,2,3,11,12]',
    'parsePlan collapses 12-month free window months and keeps seasonal peak months');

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
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.08', volume: 10 }], timeVariations: [{ days: ['ALL'], startTime: '00:00', endTime: '06:00' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }], timeVariations: [] }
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
                { type: 'PEAK', rates: [{ unitPrice: '0.30' }], timeVariations: [{ days: ['ALL'], startTime: '15:00', endTime: '21:00' }] },
                { type: 'OFF_PEAK', rates: [{ unitPrice: '0.30' }], timeVariations: [] }
            ]
        }]
    }
}, retailer).ok, 'parsePlan rejects fake-TOU single rate');

// ---- mergeVariants: CL1 selection & dedup ----
const merged = mergeVariants([
    {
        ok: true, company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: true, clRates: [20.93],
        plan: { rateType: 'flat', daily: 155, flat: 29.82, feedIn: 3, cl: 20.93, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: true, clRates: [17.37],
        plan: { rateType: 'flat', daily: 152, flat: 29.82, feedIn: 3, cl: 17.37, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, company: 'AGL', name: 'AGL Smart Saver (Ausgrid, Flat)', hasCl: false, clRates: [],
        plan: { rateType: 'flat', daily: 149.57, flat: 29.82, feedIn: 3, cl: 0, demand: { e: false }, asAt: '2026-12-09' }
    },
    {
        ok: true, company: 'AGL', name: 'AGL Smart Saver Promo (Ausgrid, Flat)', hasCl: false, clRates: [17.37],
        plan: { rateType: 'flat', daily: 149.57, flat: 29.82, feedIn: 3, cl: 17.37, demand: { e: false }, asAt: '2026-11-01' }
    }
]);
assert(merged.length === 1 && near(merged[0].plan.daily, 149.57) && near(merged[0].plan.cl, 17.37)
    && merged[0].name === 'AGL Smart Saver (Ausgrid, Flat)',
    'mergeVariants picks non-CL daily, minimum positive CL1 rate, and deduplicates rate-identical shorter name');

// ---- replaceManagedBlock & formatPlanEntry ----
const sample = `{\n            'Manual (Ausgrid, Flat)': { rateType: 'flat' },\n            ${BEGIN_MARKER}\n            'Old (Ausgrid, Flat)': { rateType: 'flat' }\n            ${END_MARKER}\n}`;
const formatted = formatPlanEntry('TestCo Plan (Ausgrid, Flat)', {
    rateType: 'flat', daily: 100, flat: 30, feedIn: 2, cl: 15, demand: { e: false }, asAt: '2026-12-01'
});
const replaced = replaceManagedBlock(sample, formatted);
assert(replaced.includes("'Manual (Ausgrid, Flat)'") && !replaced.includes("'Old (Ausgrid, Flat)'") && replaced.includes("'TestCo Plan (Ausgrid, Flat)'"),
    'replaceManagedBlock preserves manual plans and replaces only managed section');

// ---- Validate live js/templates.js ----
const templatesSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'templates.js'), 'utf8');
const constantsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'constants.js'), 'utf8');
const val = validateAusgridPlans(templatesSrc, constantsSrc);
assert(val.ok, `validateAusgridPlans passes on js/templates.js (${val.count} Ausgrid plans${val.errors.length ? ': ' + val.errors.join('; ') : ''})`);

if (failed) {
    console.error(`\n${failed} assertion(s) failed`);
    process.exit(1);
}
console.log('\nAll plan updater unit tests passed');
