'use strict';

require('../js/constants.js');
require('../js/time.js');
require('../js/networks.js');
require('../js/templates.js');
require('../js/costs.js');
require('../js/api.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) {
        failed += 1;
        console.error('FAIL:', message);
    } else {
        console.log('ok:', message);
    }
}

assert(Amber.inclusiveDayCount('2025-01-01', '2025-01-15') === 15, 'inclusive day count 15');
assert(Amber.addDays('2025-01-10', -6) === '2025-01-04', 'addDays backward');

const adjusted = Amber.adjustNemTime('2025-01-02T00:00:00+10:00');
assert(adjusted.startsWith('2025-01-01T23:59:59'), 'midnight NEM interval buckets to previous day');

const itemPeak = { nemTime: '2026-01-07T17:30:00+10:00', processedTime: true };
const touPlan = {
    rateType: 'tou',
    clock: 'nem',
    tou: {
        peak: { rate: 50, windows: [{ start: '17:00', end: '21:00', days: [1, 2, 3, 4, 5] }] },
        offpeak: { rate: 20 }
    }
};
assert(Amber.otherRateForItem(itemPeak, 'general', touPlan, 'NSW') === 50, 'NEM peak window at 17:30 weekday');

const itemOff = { nemTime: '2026-01-07T10:00:00+10:00', processedTime: true };
assert(Amber.otherRateForItem(itemOff, 'general', touPlan, 'NSW') === 20, 'NEM off-peak at 10:00');

const itemWeekend = { nemTime: '2026-01-10T17:30:00+10:00', processedTime: true };
assert(Amber.otherRateForItem(itemWeekend, 'general', touPlan, 'NSW') === 20, 'weekend is off-peak');

const aurora = {
    rateType: 'tou',
    clock: 'nem',
    tou: {
        peak: {
            rate: 36.1878,
            windows: [
                { start: '07:00', end: '10:00', days: [1, 2, 3, 4, 5] },
                { start: '16:00', end: '21:00', days: [1, 2, 3, 4, 5] }
            ]
        },
        offpeak: { rate: 17.02 }
    }
};
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T08:00:00+10:00', processedTime: true }, 'general', aurora, 'TAS') === 36.1878, 'Aurora morning peak');
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T12:00:00+10:00', processedTime: true }, 'general', aurora, 'TAS') === 17.02, 'Aurora midday off-peak');

const vicLocal = {
    rateType: 'tou',
    clock: 'local',
    timeZone: 'Australia/Melbourne',
    tou: {
        peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: [0, 1, 2, 3, 4, 5, 6] }] },
        offpeak: { rate: 22.6 }
    }
};
// 16:00 NEM (+10) in January is 17:00 Melbourne (AEDT) — still inside 16:00-21:00 local peak
assert(Amber.otherRateForItem({ nemTime: '2026-01-15T16:00:00+10:00', processedTime: true }, 'general', vicLocal, 'VIC') === 47.64, 'VIC local DST peak');
// 15:00 NEM (+10) in January is 16:00 Melbourne — start of peak
assert(Amber.otherRateForItem({ nemTime: '2026-01-15T15:00:00+10:00', processedTime: true }, 'general', vicLocal, 'VIC') === 47.64, 'VIC local DST peak at 16:00 local');
// 14:30 NEM (+10) in January is 15:30 Melbourne — off-peak
assert(Amber.otherRateForItem({ nemTime: '2026-01-15T14:30:00+10:00', processedTime: true }, 'general', vicLocal, 'VIC') === 22.6, 'VIC local DST off-peak');

const clockItem = { nemTime: '2026-01-15T16:00:00+10:00', processedTime: true };
const clockA = Amber.clockPartsForItem(clockItem, vicLocal, 'VIC');
const clockB = Amber.clockPartsForItem(clockItem, vicLocal, 'VIC');
assert(clockA === clockB, 'clock parts are cached on the usage item');
assert(clockA.hours === 17, 'cached Melbourne DST hour is 17');
assert(Amber.APP_VERSION === '1.85', 'app version is 1.85');
{
    // The yearly price update (each 1 July: templates.js, networks.js, Amber's charges in constants.js,
    // see REVIEW.md "Yearly maintenance") is due. This fails once the prices are 13 months old.
    const monthsOld = (iso) => {
        const d = new Date(iso + 'T00:00:00');
        const now = new Date();
        return (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    };
    assert(monthsOld(Amber.TEMPLATES_AS_AT) <= 13, `plan prices (TEMPLATES_AS_AT ${Amber.TEMPLATES_AS_AT}) are under 13 months old; if not, it's time for the 1 July price update`);
    assert(monthsOld(Amber.AMBER_RATES_CHANGE_DATE) <= 13, `Amber's charges (AMBER_RATES_CHANGE_DATE ${Amber.AMBER_RATES_CHANGE_DATE}) are under 13 months old; if not, update them for 1 July`);
}
{
    // The service worker's cache follows the app version through its URL; sw.js holds no version to forget.
    const fs = require('fs');
    const path = require('path');
    const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
    assert(!/\d+\.\d+/.test(sw.replace(/\/\/.*$/gm, '')), 'sw.js has no hard-coded version');
    assert(appJs.includes('register(`sw.js?v=${encodeURIComponent(Amber.APP_VERSION)}`)'), 'the service worker is registered with the app version');
    // rickusinggithub.github.io serves several apps from one origin, sharing one Cache Storage.
    assert(/k\.startsWith\('amber-compare-'\) && k !== CACHE_NAME/.test(sw), "the service worker removes only Amber's own old caches");
}
assert(Amber.DEFAULT_AMBER_CONNECTION_CENTS === 125.367 && Amber.PREVIOUS_AMBER_CONNECTION_CENTS === 116.787, 'Amber daily connection defaults (2026-27 and 2025-26)');
assert(Amber.DEFAULT_AMBER_SUBSCRIPTION_CENTS === 82.181, 'Amber subscription default');
assert(Amber.DEFAULT_AMBER_DEMAND_CENTS === 43.431 && Amber.PREVIOUS_AMBER_DEMAND_CENTS === 42.345, 'Amber demand defaults (2026-27 and 2025-26)');
// Dated Amber charges: days before 1 July 2026 use last year's.
const dated = { connectionCents: 120, subscriptionCents: 80, demandCents: 40, earlier: { until: '2026-07-01', connectionCents: 100, subscriptionCents: null, demandCents: 30 } };
assert(Amber.amberRatesOn(dated, '2026-06-30').connectionCents === 100 && Amber.amberRatesOn(dated, '2026-06-30').subscriptionCents === 80 && Amber.amberRatesOn(dated, '2026-07-01').connectionCents === 120, 'rates by date (blank falls back)');
const fixed = Amber.amberFixedForPeriod(dated, '2026-06-29', '2026-07-02');
assert(Math.abs(fixed.connection - (2 * 100 + 2 * 120) / 100) < 1e-9 && Math.abs(fixed.subscription - 4 * 0.8) < 1e-9 && fixed.days === 4, 'fixed charges split at 1 July');
assert(Math.abs(Amber.amberFixedForPeriod(dated, '2026-08-01', '2026-08-31').connection - 31 * 1.2) < 1e-9 && Math.abs(Amber.amberFixedForPeriod(dated, '2026-05-01', '2026-05-31').connection - 31) < 1e-9, 'whole periods on one side');
assert(Amber.demandCentsFor(dated, '2026-06') === 30 && Amber.demandCentsFor(dated, '2026-07') === 40 && Amber.demandCentsFor(25, '2026-06') === 25, 'demand rate by month');
assert(Math.abs(Amber.amberFixedDaily(dated, '2026-06-01') - 1.8) < 1e-9 && Math.abs(Amber.amberFixedDaily(dated) - 2) < 1e-9, 'daily fixed by date');
assert(Amber.intervalEndInWindow({ timeValue: 1200 }, '10:00', '15:00') === true, 'noon is midday export window');
assert(Amber.intervalEndInWindow({ timeValue: 1000 }, '10:00', '15:00') === false, '10:00 end is before midday window');
assert(Amber.intervalEndInWindow({ timeValue: 1500 }, '10:00', '15:00') === true, '15:00 end is last midday interval');
assert(Amber.intervalEndInWindow({ timeValue: 1605 }, '10:00', '15:00') === false, '16:05 is not midday');

const fitChannel = {
    type: 'feedIn',
    tariff: 'EA029',
    usageData: [{
        nemTime: '2026-08-20T12:00:00+10:00',
        processedTime: true,
        kwh: 233.12,
        perKwh: -1.643
    }]
};
const fitSite = { network: 'Ausgrid', channels: [{ type: 'feedIn', tariff: 'EA029' }] };
const settled = Amber.settleAmberFeedIn(fitChannel, fitSite, 31);
assert(settled && Math.abs(settled.middayKwh - 233.12) < 1e-6, 'midday kWh from interval end');
assert(Math.abs(settled.freeKwh - 6.83 * 31) < 1e-6, 'BEL is 6.83 kWh times 31 days');
assert(settled.cost < settled.intervalCost, 'free midday allowance increases the solar credit');
assert(Math.abs(settled.cost - (settled.intervalCost - settled.addBack)) < 1e-9, 'settled cost is interval minus add-back');
assert(Math.abs(settled.addBack - 233.12 * 1.232 / 100) < 1e-9, 'add-back removes the ex-GST charge embedded in every midday kWh');
assert(Math.abs(settled.chargedKwh - (233.12 - 6.83 * 31)) < 1e-6, 'export charge kWh is midday above BEL');
assert(Math.abs(settled.charge - settled.chargedKwh * 1.3552 / 100) < 1e-9, 'export charge uses EA029 GST-inc rate');
const totals = {
    E1: { type: 'general', totalAmberCost: 85.56, amberExportCharge: 0 },
    B1: fitChannel
};
fitChannel.totalAmberCost = 0;
Amber.applyAmberFeedInSettlement(totals, fitSite, 31);
assert(Math.abs(totals.E1.amberExportCharge - settled.charge) < 1e-9, 'export charge is added to general usage');
assert(Math.abs(totals.E1.totalAmberCost - (85.56 + settled.charge)) < 1e-9, 'general Amber total includes export charge');
const noTariff = Amber.settleAmberFeedIn({
    type: 'feedIn',
    usageData: [{ nemTime: '2026-08-20T12:00:00+10:00', processedTime: true, kwh: 1, perKwh: -10 }]
}, { network: 'Unknown' }, 31);
assert(noTariff == null, 'no two-way tariff leaves interval FIT unchanged');
assert(Amber.formatCentsPerKwh(60.2) === '60.2 c/kWh', 'format peak rate');
assert(Amber.formatCentsPerKwh(28) === '28 c/kWh', 'format whole-cent rate');
assert(Amber.money(1018.64) === '$1,018.64' && Amber.money(-258.92) === '\u2212$258.92' && Amber.money(-0.004) === '$0.00'
    && Amber.money(1161.4, 0) === '$1,161' && Amber.money(-0.4, 0) === '$0', 'money: thousands separated, a proper minus, never minus zero');
assert(Amber.formatDate('2026-10-31') === '31 Oct 2026' && Amber.formatDate('2026-10-31', true) === 'Sat 31 Oct 2026', 'dates as people read them');
assert(Amber.canonicalNetwork('Ausgrid') === 'ausgrid', 'canonical Ausgrid');
assert(Amber.canonicalNetwork('Endeavour Energy') === 'endeavour', 'canonical Endeavour');
assert(Amber.planMatchesNetwork('Red Energy Living Energy Saver (Ausgrid, Flat)', {}, 'Ausgrid') === true, 'Ausgrid plan matches Ausgrid site');
assert(Amber.planMatchesNetwork('Red Energy Living Energy Saver (Endeavour, Flat)', {}, 'Ausgrid') === false, 'Endeavour plan hidden on Ausgrid');
assert(Amber.planMatchesNetwork('Aurora Single Rate (Tariff 32, Flat)', {}, 'Ausgrid') === true, 'statewide plan still shown');
assert(Amber.hintPlanForNetwork('Ausgrid') === '2026-27 DMO (Ausgrid, Flat)', 'hint DMO for Ausgrid');
assert(Amber.planListLabel('Red Energy Living Energy Saver (Ausgrid, Flat)', 'Ausgrid') === 'Red Energy Living Energy Saver (Flat)', 'dropdown hides known network');
assert(Amber.planListLabel('Red Energy Living Energy Saver (Ausgrid, TOU)', 'Ausgrid') === 'Red Energy Living Energy Saver (TOU)', 'TOU label without network');

const touItem = { nemTime: '2026-08-12T17:30:00+10:00', processedTime: true, kwh: 2, perKwh: 20 };
const dmoTou = Amber.supplierTemplates.NSW['2026-27 DMO (Ausgrid, TOU)'];
assert(Amber.getTouPeriod(Amber.clockPartsForItem(touItem, dmoTou, 'NSW'), dmoTou.tou, 0).period === 'peak', '17:30 is DMO Ausgrid peak');
const offItem = { nemTime: '2026-08-12T10:00:00+10:00', processedTime: true, kwh: 1, perKwh: 10 };
assert(Amber.getTouPeriod(Amber.clockPartsForItem(offItem, dmoTou, 'NSW'), dmoTou.tou, 0).period === 'offpeak', '10:00 is DMO Ausgrid off-peak');
const ch = {
    type: 'general',
    usageData: [
        { nemTime: '2026-08-12T17:30:00+10:00', processedTime: true, kwh: 2, perKwh: 20 },
        { nemTime: '2026-08-12T10:00:00+10:00', processedTime: true, kwh: 1, perKwh: 10 }
    ]
};
const broken = Amber.channelPeriodBreakdown(ch, dmoTou, 'NSW');
assert(broken.length === 2, 'TOU breakdown has peak and off-peak rows');
const peakRow = broken.find((r) => r.period === 'peak');
assert(peakRow && peakRow.kwh === 2 && Math.abs(peakRow.otherCost - (2 * 60.20) / 100) < 1e-9, 'peak kWh and Red-style TOU cost');
assert(peakRow.rate === 60.2, 'peak row carries the TOU rate');
const essential = Amber.supplierTemplates.NSW['2026-27 DMO (Essential Energy, Flat)'];
assert(essential && essential.daily === 272 && essential.flat === 35.01, 'DMO Essential 2026-27 tariff cap');
const aglEv = Amber.supplierTemplates.NSW['AGL Night Saver EV (Ausgrid, TOU)'];
assert(aglEv && aglEv.tou.superOffpeak.rate === 8 && aglEv.tou.peak.rate === 58.97, 'AGL Night Saver EV Ausgrid TOU rates');
const aglBatt = Amber.supplierTemplates.NSW['AGL Battery Rewards Plan (Ausgrid, TOU)'];
assert(aglBatt && aglBatt.feedInWindows[0].rate === 28 && aglBatt.daily === 167.44, 'AGL Battery Rewards Plan Ausgrid TOU evening FiT');
// Multi-state Australian catalog invariants (CDR-managed NEM + regulated WA/NT refresh monthly).
{
    const allStates = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
    allStates.forEach((st) => {
        const obj = Amber.supplierTemplates[st];
        const names = Object.keys(obj || {});
        const minPlans = (st === 'NT' || st === 'WA') ? 2 : 3;
        assert(names.length >= minPlans, `${st} catalog has >= ${minPlans} plans (got ${names.length})`);
        const badPlans = [];
        names.forEach((n) => {
            const p = obj[n];
            if (!p || !(p.daily >= 0) || !(p.feedIn >= 0) || !(p.cl >= 0) || !p.demand || !/^\d{4}-\d{2}-\d{2}$/.test(p.asAt || '')) badPlans.push(n);
            if (p.rateType === 'flat' && !(p.flat > 0)) badPlans.push(n + ':flat');
            if (p.rateType === 'tou' && (!p.tou || !p.tou.offpeak || !(p.tou.offpeak.rate > 0))) badPlans.push(n + ':tou');
        });
        assert(badPlans.length === 0, `all ${st} plans have valid rates, demand, and asAt (${badPlans.join(', ')})`);
        if (st === 'NT' || st === 'WA') {
            const collisions = [];
            for (let i = 0; i < names.length; i++) {
                for (let j = i + 1; j < names.length; j++) {
                    if (names[i] === names[j] || names[i].includes(names[j]) || names[j].includes(names[i])) {
                        collisions.push(`"${names[i]}" vs "${names[j]}"`);
                    }
                }
            }
            assert(collisions.length === 0, `no ${st} plan name substring collisions (${collisions.join(', ')})`);
        }
    });

    Object.keys(Amber.NETWORKS).forEach((netKey) => {
        const net = Amber.NETWORKS[netKey];
        const obj = Amber.supplierTemplates[net.state] || {};
        const netPlans = Object.keys(obj).filter((n) => Amber.planMatchesNetwork(n, obj[n], net.name));
        assert(netPlans.length >= 2, `${net.state}/${net.name} has >= 2 plans (got ${netPlans.length})`);
        const labels = netPlans.map((n) => Amber.planListLabel(n, net.name));
        const collisions = [];
        for (let i = 0; i < labels.length; i++) {
            for (let j = i + 1; j < labels.length; j++) {
                if (labels[i] === labels[j] || labels[i].includes(labels[j]) || labels[j].includes(labels[i])) {
                    collisions.push(`"${labels[i]}" vs "${labels[j]}"`);
                }
            }
        }
        assert(collisions.length === 0, `no ${net.state}/${net.name} planListLabel substring collisions (${collisions.join(', ')})`);
    });

    const nsw = Amber.supplierTemplates.NSW;
    const ausgridNames = Object.keys(nsw).filter((n) => /ausgrid/i.test(n));
    assert(ausgridNames.length >= 20, `NSW Ausgrid catalog has >= 20 plans (got ${ausgridNames.length})`);
    const aglAusgrid = ausgridNames.filter((n) => Amber.planCompany(n) === 'AGL');
    assert(aglAusgrid.length >= 5, `AGL Ausgrid catalog has >= 5 plans (got ${aglAusgrid.length})`);
    assert(aglAusgrid.some((n) => nsw[n].rateType === 'flat'), 'AGL Ausgrid includes a flat plan');
    assert(aglAusgrid.some((n) => nsw[n].rateType === 'tou'), 'AGL Ausgrid includes a TOU plan');
    assert(aglAusgrid.some((n) => nsw[n].tou && nsw[n].tou.free), 'AGL Ausgrid includes a free-window plan');
    assert(aglAusgrid.includes('AGL Night Saver EV (Ausgrid, TOU)'), 'AGL Ausgrid includes manual Night Saver EV plan');
    assert(aglAusgrid.includes('AGL Battery Rewards Plan (Ausgrid, TOU)'), 'AGL Ausgrid includes manual Battery Rewards Plan');
    const tooLong = ausgridNames.filter((n) => n.length > 46);
    assert(tooLong.length === 0, `all Ausgrid plan names <= 46 chars (${tooLong.join(', ')})`);
    assert(Object.values(Amber.supplierTemplates.QLD).some((p) => p.rateType === 'tou'), 'QLD catalog includes a TOU plan');
}
assert(Amber.planCompany('AGL Smart Saver (Ausgrid, Flat)') === 'AGL'
    && Amber.planCompany('Engie Everyday Elec (Ausgrid, Flat)') === 'Engie'
    && Amber.planCompany('Sumo Summer Saver (Ausgrid, Flat)') === 'Sumo'
    && Amber.planCompany('Flipped Energy Anytime (Ausgrid, Flat)') === 'Flipped Energy'
    && Amber.planCompany('GEE Energy Flat (Ausgrid, Flat)') === 'GEE Energy'
    && Amber.planCompany('Powershop Solar Sharer (Ausgrid, TOU)') === 'Powershop'
    && Amber.planCompany('Kogan Solar Sharer (Ausgrid, TOU)') === 'Kogan', 'Ausgrid retailers grouped by company');
const weekendShift = {
    rateType: 'tou', daily: 158.73, feedIn: 3.0, cl: 17.22, clock: 'local',
    tou: {
        peak: { rate: 33.22, windows: [{ start: '00:00', end: '23:59', days: [1, 2, 3, 4, 5] }] },
        offpeak: { rate: 16.61 }
    },
    demand: { e: false }
};
assert(Amber.otherRateForItem({ nemTime: '2026-12-09T12:00:00+10:00', processedTime: true }, 'general', weekendShift, 'NSW') === 33.22
    && Amber.otherRateForItem({ nemTime: '2026-12-12T12:00:00+10:00', processedTime: true }, 'general', weekendShift, 'NSW') === 16.61, 'weekday vs weekend TOU rates');
const nightShift = {
    rateType: 'tou', daily: 158.73, feedIn: 3.0, cl: 17.42, clock: 'local',
    tou: {
        superOffpeak: { rate: 8.0, windows: [{ start: '00:00', end: '06:00', days: [1, 2, 3, 4, 5, 6, 0] }] },
        offpeak: { rate: 33.11 }
    },
    demand: { e: false }
};
assert(Amber.otherRateForItem({ nemTime: '2026-12-09T01:00:00+10:00', processedTime: true }, 'general', nightShift, 'NSW') === 8
    && Amber.otherRateForItem({ nemTime: '2026-12-09T13:00:00+10:00', processedTime: true }, 'general', nightShift, 'NSW') === 33.11, '12am–6am local AEDT superOffpeak vs daytime');

const flatCl = { rateType: 'flat', flat: 36, cl: 18, feedIn: 5 };
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T12:00:00+10:00', processedTime: true }, 'controlledLoad', flatCl, 'NSW') === 18, 'flat plan uses dedicated CL rate');
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T12:00:00+10:00', processedTime: true }, 'general', flatCl, 'NSW') === 36, 'flat general rate');

const waFit = {
    rateType: 'flat',
    flat: 33,
    feedIn: 2,
    feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: [0, 1, 2, 3, 4, 5, 6] }],
    clock: 'nem'
};
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T16:00:00+10:00', processedTime: true }, 'feedIn', waFit, 'WA') === 10, 'WA peak FIT');
assert(Amber.otherRateForItem({ nemTime: '2026-01-07T11:00:00+10:00', processedTime: true }, 'feedIn', waFit, 'WA') === 2, 'WA off-peak FIT');

const channels = {
    E1: {
        identifier: 'E1',
        type: 'general',
        usageData: [
            { nemTime: '2026-01-07T17:05:00+10:00', processedTime: true, kwh: 1, perKwh: 20 }
        ]
    }
};
Amber.calculateOtherSupplierCosts(channels, touPlan, 'NSW');
assert(Math.abs(channels.E1.totalOtherCost - 0.5) < 1e-9, 'TOU cost 1 kWh at 50c = $0.50');

assert(Amber.RATES_ARE_GST_INCLUSIVE === true, 'all rates are GST-inclusive');
assert(Math.abs(Amber.adjustForGst(110, true, false) - 110) < 1e-9, 'inc GST leaves cost unchanged');
assert(Math.abs(Amber.adjustForGst(110, false, false) - 100) < 1e-9, 'ex GST display divides by 1.1');
assert(Math.abs(Amber.adjustForGst(110, false, true) - 110) < 1e-9, 'FIT skips GST strip');

const dmo = Amber.supplierTemplates.NSW['2026-27 DMO (Ausgrid, Flat)'];
assert(dmo && dmo.daily === 166 && dmo.flat === 33.14, 'DMO Ausgrid GST-inc published rates');
const vdo = Amber.supplierTemplates.VIC['2026-27 VDO (CitiPower, Flat)'];
assert(vdo && vdo.daily === 121.14 && vdo.flat === 25.96, 'VDO CitiPower GST-inc published rates');

const sevenDates = [];
for (let i = 1; i <= 7; i++) sevenDates.push(`2026-07-${String(i).padStart(2, '0')}`);
const sevenRanges = Amber.buildFetchRanges(sevenDates);
assert(sevenRanges.length === 1 && sevenRanges[0].start === '2026-07-01' && sevenRanges[0].end === '2026-07-07', '7-day usage chunk');
const eightDates = sevenDates.concat(['2026-07-08']);
const splitRanges = Amber.buildFetchRanges(eightDates);
assert(splitRanges.length === 2 && splitRanges[0].end === '2026-07-07' && splitRanges[1].start === '2026-07-08', '8 days split into two 7-day max chunks');

assert(Amber.FETCH_SITES_TIMEOUT_MS > 0 && Amber.FETCH_SITES_TIMEOUT_MS <= Amber.FETCH_TIMEOUT_MS, 'sites timeout is finite and not longer than usage');

// Local clock (cached hourly offsets) matches Intl every 5 minutes across DST changes,
// including Adelaide's half-hour offset and Lord Howe's half-hour DST shift.
const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function intlClock(nem, timeZone) {
    const fmt = new Intl.DateTimeFormat('en-AU', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' });
    const b = {};
    fmt.formatToParts(new Date(nem)).forEach((p) => { b[p.type] = p.value; });
    return [+b.year, +b.month, +b.day, +b.hour, +b.minute, +b.second, weekdays[b.weekday.slice(0, 3)]].join(',');
}
let clockMismatches = 0;
let clockChecks = 0;
['Australia/Sydney', 'Australia/Adelaide', 'Australia/Brisbane', 'Australia/Lord_Howe'].forEach((timeZone) => {
    ['2026-04-04', '2026-10-03'].forEach((day) => {
        const start = Date.parse(`${day}T00:00:00+10:00`);
        for (let ms = start; ms < start + 2 * 86400000; ms += 5 * 60000) {
            const nem = Amber.msToNemIso(ms);
            const p = Amber.getClockParts(nem, { clock: 'local', timeZone });
            const got = [p.year, p.month, p.day, p.hours, p.minutes, p.seconds, p.weekday].join(',');
            clockChecks += 1;
            if (got !== intlClock(nem, timeZone) || p.timeValue !== p.hours * 100 + p.minutes || p.dateStr !== `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`) clockMismatches += 1;
        }
    });
});
assert(clockMismatches === 0, `local clock matches Intl across DST changes (${clockMismatches}/${clockChecks} mismatches)`);

// Regression tests: 23:59 midnight coverage, SA/QLD TOU templates, CDR parser, TOU CL fallback, local NEM12 export tariff.
assert(Amber.timeInWindow({ timeValue: 2330 }, '16:00', '23:59') === true && Amber.timeInWindow({ timeValue: 2355 }, '16:00', '23:59') === true && Amber.timeInWindow({ timeValue: 0 }, '16:00', '23:59') === false,
    'timeInWindow treats 23:59 end as midnight (24:00)');
{
    const bad2400 = [];
    Object.keys(Amber.supplierTemplates).forEach((st) => {
        Object.keys(Amber.supplierTemplates[st]).forEach((name) => {
            const p = Amber.supplierTemplates[st][name];
            if (!p || !p.tou) return;
            Object.keys(p.tou).forEach((band) => {
                (p.tou[band].windows || []).forEach((w) => {
                    if (w.end === '24:00') bad2400.push(`${st}/${name}/${band}`);
                });
            });
        });
    });
    assert(bad2400.length === 0, `no built-in TOU template uses 24:00 (${bad2400.join(', ')})`);
    const saTou = Amber.supplierTemplates.SA['2026-27 DMO (SA Power Networks, TOU)'];
    assert(Amber.otherRateForItem({ nemTime: '2026-07-07T23:45:00+10:00', processedTime: true }, 'general', saTou, 'SA') === saTou.tou.peak.rate,
        'SA TOU peak covers 23:15 ACST (up to midnight)');
    const qldWrap = {
        rateType: 'tou', clock: 'local',
        tou: {
            peak: { rate: 46.34, windows: [{ start: '16:00', end: '21:00', days: [1, 2, 3, 4, 5, 6, 0] }] },
            shoulder: { rate: 24.53, windows: [{ start: '21:00', end: '11:00', days: [1, 2, 3, 4, 5, 6, 0] }] },
            offpeak: { rate: 6.76 }
        }
    };
    assert(Amber.otherRateForItem({ nemTime: '2026-07-07T23:30:00+10:00', processedTime: true }, 'general', qldWrap, 'QLD') === qldWrap.tou.shoulder.rate
        && Amber.otherRateForItem({ nemTime: '2026-07-07T02:00:00+10:00', processedTime: true }, 'general', qldWrap, 'QLD') === qldWrap.tou.shoulder.rate,
        'QLD TOU shoulder wraps cleanly across midnight (21:00–11:00)');
}
{
    const cdr = Amber.parseCdrPlan({
        planData: {
            displayName: 'CDR Edge Cases',
            brandName: 'TestCo',
            geography: { distributors: ['Ausgrid'] },
            electricityContract: {
                pricingModel: 'TIME_OF_USE',
                tariffPeriod: [{
                    dailySupplyCharges: '1.00',
                    rateBlockUType: 'timeOfUseRates',
                    timeOfUseRates: [
                        { type: 'OFF_PEAK', rates: [{ unitPrice: '0.08' }], timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], startTime: '00:00', endTime: '06:00' }] },
                        { type: 'OFF_PEAK', rates: [{ unitPrice: '0.25' }], timeVariations: [] },
                        { type: 'PEAK', rates: [{ unitPrice: '0.50' }], timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], startTime: '16:00', endTime: '23:59' }] }
                    ],
                    demandCharges: [{ amount: '12.50', chargePeriod: 'MONTH', days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], startTime: '15:00', endTime: '21:00' }]
                }],
                solarFeedInTariff: [
                    { payerType: 'GOVERNMENT', tariffUType: 'singleTariff', singleTariff: { rates: [{ unitPrice: '0.44' }] } },
                    { payerType: 'RETAILER', tariffUType: 'timeVaryingTariffs', timeVaryingTariffs: [
                        { rates: [{ unitPrice: '0.04' }], timeVariations: [] },
                        { rates: [{ unitPrice: '0.12' }], timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], startTime: '16:00', endTime: '21:00' }] }
                    ] }
                ]
            }
        }
    });
    assert(cdr && cdr.ok, 'CDR edge-case plan parsed');
    assert(Math.abs(cdr.plan.demand.r - (12.50 * 110 / 30.4375)) < 0.02, `CDR monthly demand $12.50/kW/month converts to ~45.17 c/kW/day (got ${cdr.plan.demand.r})`);
    assert(Math.abs(cdr.plan.tou.offpeak.rate - 27.5) < 0.02 && Math.abs(cdr.plan.tou.superOffpeak.rate - 8.8) < 0.02,
        `CDR OFF_PEAK order-independent: base ${cdr.plan.tou.offpeak.rate}c, super ${cdr.plan.tou.superOffpeak.rate}c`);
    assert(Math.abs(cdr.plan.feedIn - 4) < 0.02 && cdr.plan.feedInWindows.length === 1 && Math.abs(cdr.plan.feedInWindows[0].rate - 12) < 0.02,
        'CDR solarFeedInTariff prefers RETAILER over GOVERNMENT and parses array timeVaryingTariffs');
    assert(cdr.plan.tou.peak.windows[0].end === '23:59', 'CDR 23:59 end time preserved as 23:59 for <input type="time">');
}
{
    const touNoCl = { rateType: 'tou', clock: 'nem', flat: 33, cl: 0, tou: { peak: { rate: 50, windows: [] }, offpeak: { rate: 22 } } };
    assert(Amber.otherRateForItem({ nemTime: '2026-07-07T02:00:00+10:00', processedTime: true }, 'controlledLoad', touNoCl, 'NSW') === 22,
        'TOU plan with cl=0 falls back to offpeak rate instead of $0');
    const localNoExport = { local: true, network: 'Ausgrid', estimate: { exportCode: '' }, channels: [{ type: 'feedIn' }] };
    assert(Amber.resolveExportTariff(localNoExport, { type: 'feedIn' }) === null,
        'local NEM12 Ausgrid site with exportCode="" does not force EA029');
}
{
    const multiCdr = Amber.parseCdrPlan({
        displayName: 'Seasonal CDR Plan',
        brandName: 'TestCo',
        geography: { distributors: ['Ausgrid'] },
        electricityContract: {
            tariffPeriod: [
                {
                    startDate: '04-01', endDate: '05-31',
                    dailySupplyCharges: '5.20',
                    rateBlockUType: 'singleRate',
                    singleRate: { rates: [{ unitPrice: '0.25' }] }
                },
                {
                    startDate: '11-01', endDate: '03-31',
                    dailySupplyCharges: '5.20',
                    rateBlockUType: 'timeOfUseRates',
                    timeOfUseRates: [
                        { type: 'FREE', rates: [{ unitPrice: '0', volume: 24 }], timeVariations: [{ days: ['ALL'], startTime: '11:00', endTime: '14:00' }] },
                        { type: 'PEAK', rates: [{ unitPrice: '0.50' }], timeVariations: [{ days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], startTime: '15:00', endTime: '21:00' }] },
                        { type: 'SHOULDER', rates: [{ unitPrice: '0.30' }], timeVariations: [{ days: ['PUBLIC_HOLIDAYS'], startTime: '00:00', endTime: '23:59' }] },
                        { type: 'OFF_PEAK', rates: [{ unitPrice: '0.20' }] }
                    ]
                }
            ],
            solarFeedInTariff: [{ payerType: 'RETAILER', singleTariff: { rates: [{ unitPrice: '0.08', volume: 8 }, { unitPrice: '0.03' }] } }]
        }
    });
    assert(multiCdr && multiCdr.ok && Math.abs(multiCdr.plan.daily - 572) < 0.02,
        `CDR $5.20/day supply charge parsed as 572 c/day inc GST (got ${multiCdr && multiCdr.plan && multiCdr.plan.daily})`);
    assert(multiCdr.plan.rateType === 'tou' && multiCdr.plan.tou.peak.windows.length === 1
        && JSON.stringify(multiCdr.plan.tou.peak.windows[0].months) === '[11,12,1,2,3]',
    'CDR multi-period tariffPeriod preserves seasonal peak window and months');
    assert(!multiCdr.plan.tou.shoulder || multiCdr.plan.tou.shoulder.windows.length === 0,
        'CDR PUBLIC_HOLIDAYS-only timeVariation is skipped rather than converted to every day');
    assert(multiCdr.plan.tou.free && multiCdr.plan.tou.free.capKwh === 24,
        'CDR free window volume parsed as capKwh');
    assert(Math.abs(multiCdr.plan.feedIn - 3) < 0.02 && multiCdr.plan.feedInWindows.length === 1
        && multiCdr.plan.feedInWindows[0].capKwh === 8 && Math.abs(multiCdr.plan.feedInWindows[0].rate - 8) < 0.02,
    'CDR tiered FiT preserves capKwh=8 and overRate=3c');
}

if (failed) {
    console.error(`\n${failed} assertion(s) failed`);
    process.exit(1);
}
console.log('\nAll unit tests passed');
