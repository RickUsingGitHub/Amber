'use strict';

/*
 * Refreshes the CDR-managed NEM electricity plans (ACT, NSW, QLD, SA, TAS, VIC across all
 * 12 networks in js/networks.js) inside js/templates.js from the AER Energy Made Easy
 * Consumer Data Right (CDR) API, and runs non-fatal best-effort checks against the official
 * regulated tariff pages for NT (Jacana Energy) and WA (Synergy). Leaves manual plans (DMO/VDO,
 * generic Solar Sharer Offer benchmarks, non-CDR AGL plans, and ActewAGL/Aurora baselines)
 * untouched outside each state's BEGIN/END markers.
 *
 * Usage:
 *   node scripts/update-plans.js [--dry-run] [--summary-file <path>] [--warnings-file <path>]
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const TEMPLATES_PATH = path.join(ROOT, 'js', 'templates.js');
const CONSTANTS_PATH = path.join(ROOT, 'js', 'constants.js');

const CDR_BASE = 'https://cdr.energymadeeasy.gov.au';
const FETCH_TIMEOUT_MS = 25000;
const DETAIL_CONCURRENCY = 16;
const MAX_RETRIES = 3;
const MAX_LABEL_LEN = 37;
const MAX_AUSGRID_NAME_LEN = 46;

const MANAGED_STATES = ['ACT', 'NSW', 'QLD', 'SA', 'TAS', 'VIC'];
const REGULATED_STATES = ['NT', 'WA'];

const NT_PRICING_URL = 'https://www.jacanaenergy.com.au/residential/pricing';
const WA_URLS = {
    a1: 'https://www.synergy.net.au/Your-home/Energy-plans/Home-Plan-A1',
    midday: 'https://www.synergy.net.au/Your-home/Energy-plans/Midday-Saver',
    ev: 'https://www.synergy.net.au/Your-home/Energy-plans/Electric-Vehicle-Add-On',
    debs: 'https://www.synergy.net.au/Your-home/Help-and-advice/DEBS'
};
const WA_GOV_URLS = {
    pricing: 'https://www.wa.gov.au/organisation/energy-policy-wa/household-electricity-pricing',
    debs: 'https://www.wa.gov.au/organisation/energy-policy-wa/energy-buyback-schemes'
};

const MONTH_INDEX = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
};

const NETWORK_MAP = [
    { key: 'ausgrid', re: /ausgrid/i, state: 'NSW', label: 'Ausgrid', clock: 'local' },
    { key: 'endeavour', re: /endeavour/i, state: 'NSW', label: 'Endeavour', clock: 'local' },
    { key: 'essential', re: /^essential energy(?:\s+standard)?$/i, state: 'NSW', label: 'Essential Energy', clock: 'local' },
    { key: 'energex', re: /energex/i, state: 'QLD', label: 'Energex', clock: 'local' },
    { key: 'sapn', re: /sa power|sapn/i, state: 'SA', label: 'SA Power Networks', clock: 'local' },
    { key: 'tasnetworks', re: /tasnetworks|tas networks/i, state: 'TAS', label: 'TasNetworks', clock: 'nem' },
    { key: 'evoenergy', re: /evoenergy/i, state: 'ACT', label: 'Evoenergy', clock: 'local' },
    { key: 'ausnet', re: /ausnet/i, state: 'VIC', label: 'AusNet Services', clock: 'local' },
    { key: 'citipower', re: /citipower/i, state: 'VIC', label: 'CitiPower', clock: 'local' },
    { key: 'jemena', re: /jemena/i, state: 'VIC', label: 'Jemena', clock: 'local' },
    { key: 'powercor', re: /powercor/i, state: 'VIC', label: 'Powercor', clock: 'local' },
    { key: 'united energy', re: /united energy/i, state: 'VIC', label: 'United Energy', clock: 'local' }
];

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKENDS = [6, 0];
const AUSGRID_SEASONS = [11, 12, 1, 2, 3, 6, 7, 8];

const RETAILERS = [
    { slug: 'agl', company: 'AGL', includeStanding: true, allPlans: true },
    { slug: 'origin', company: 'Origin' },
    { slug: 'energyaustralia', company: 'EnergyAustralia' },
    { slug: 'red-energy', company: 'Red Energy' },
    { slug: 'ovo-energy', company: 'OVO' },
    { slug: 'covau', company: 'CovaU' },
    { slug: 'globird', company: 'GloBird' },
    { slug: 'engie', company: 'Engie' },
    { slug: 'sumo-power', company: 'Sumo' },
    { slug: 'powershop', company: 'Powershop' },
    { slug: 'kogan', company: 'Kogan' },
    { slug: 'flipped', company: 'Flipped Energy' },
    { slug: 'gee-energy', company: 'GEE Energy' },
    { slug: 'actewagl', company: 'ActewAGL', includeStanding: true },
    { slug: 'aurora', company: 'Aurora', includeStanding: true, includeRegulated: true },
    { slug: '1st-energy', company: '1st Energy', includeStandingInTas: true },
    { slug: 'energy-locals', company: 'Energy Locals' }
];

const EXCLUDE_NAME = /aff var|-obs-|affinity|3rd party|bp fuel|velocity|westpac|wholesale|wholesave|ezi market|set and forget|transitional|vpp|demand|evmax|easyev|move cust|retention|winback|staff|employee|friend|referral|new to |exclusive|special|campaign|qantas|bcna|movie perks|nrma|perks plus/i;
const AGL_EXCLUDE_NAME = /3rd party|bp fuel|velocity|westpac|new to agl|value saver/i;
const PROMO_DEDUP_RE = /bcna|qantas|nrma|perks|movie|partner|rewards|movers|solar boost|wildlife|rotary|taronga/i;

const GLOBIRD_NAME_MAP = {
    FOUR4FREE: 'Four4Free',
    FREELUNCH: 'FreeLunch',
    SOLARPLUS: 'SolarPlus',
    FULLHOUSE: 'FullHouse',
    GLOHOME: 'GloHome',
    ULTRAEASY: 'UltraEasy',
    BOOST: 'Boost',
    GLOGREEN: 'GloGreen'
};

const DAY_MAP = {
    SUN: 0, SUNDAY: 0,
    MON: 1, MONDAY: 1,
    TUE: 2, TUESDAY: 2,
    WED: 3, WEDNESDAY: 3,
    THU: 4, THURSDAY: 4,
    FRI: 5, FRIDAY: 5,
    SAT: 6, SATURDAY: 6
};

const STATE_MIN_PLANS = {
    ACT: 3,
    NSW: 40,
    QLD: 10,
    SA: 5,
    TAS: 2,
    VIC: 20
};

function markersForState(state) {
    return {
        begin: `// BEGIN CDR-MANAGED ${state} PLANS (updated monthly by scripts/update-plans.js)`,
        end: `// END CDR-MANAGED ${state} PLANS`
    };
}

function matchNetworks(distributors) {
    const arr = Array.isArray(distributors) ? distributors : [];
    const seen = new Set();
    const out = [];
    for (const raw of arr) {
        const s = String(raw || '').trim();
        for (const net of NETWORK_MAP) {
            if (net.re.test(s) && !seen.has(net.key)) {
                seen.add(net.key);
                out.push(net);
                break;
            }
        }
    }
    return out;
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

function round4(n) {
    return Math.round(n * 10000) / 10000;
}

function isHalfHour(hhmm) {
    return /^([01]\d|2[0-3]):(00|30)$/.test(hhmm);
}

function hhmmToMin(hhmm) {
    if (hhmm === '23:59') return 24 * 60;
    const m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function normStart(t) {
    const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    if (hh < 0 || hh > 23 || (mm !== 0 && mm !== 30)) return null;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function normEnd(t, start) {
    const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    let hh = parseInt(m[1], 10);
    let mm = parseInt(m[2], 10);
    if ((hh === 23 && mm === 59) || (hh === 24 && mm === 0)) {
        return start === '00:00' ? '23:59' : '00:00';
    }
    if (mm === 59) {
        hh += 1;
        mm = 0;
        if (hh === 24) return start === '00:00' ? '23:59' : '00:00';
    } else if (mm === 29) {
        mm = 30;
    }
    if (hh < 0 || hh > 23 || (mm !== 0 && mm !== 30)) return null;
    const out = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    return isHalfHour(out) ? out : null;
}

function normDays(daysArr) {
    if (!Array.isArray(daysArr) || !daysArr.length) return ALL_DAYS.slice();
    const set = new Set();
    let sawPublicHolidayOnly = false;
    for (const raw of daysArr) {
        const d = String(raw || '').trim().toUpperCase();
        if (d === 'PUBLIC_HOLIDAYS' || d === 'PUBLIC_HOLIDAY') {
            sawPublicHolidayOnly = true;
            continue;
        }
        if (d === 'ALL') ALL_DAYS.forEach((n) => set.add(n));
        else if (d === 'WEEKDAYS' || d === 'BUSINESS_DAYS') WEEKDAYS.forEach((n) => set.add(n));
        else if (d === 'WEEKENDS') WEEKENDS.forEach((n) => set.add(n));
        else if (DAY_MAP[d] != null) set.add(DAY_MAP[d]);
    }
    if (!set.size) return sawPublicHolidayOnly ? [] : ALL_DAYS.slice();
    return ALL_DAYS.filter((n) => set.has(n));
}

function sameNums(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const sa = a.slice().sort((x, y) => x - y);
    const sb = b.slice().sort((x, y) => x - y);
    return sa.every((v, i) => v === sb[i]);
}

function periodMonths(startDate, endDate) {
    if (!startDate || !endDate) return null;
    const smMatch = String(startDate).match(/(?:\d{4}-)?(\d{1,2})-\d{1,2}/);
    const emMatch = String(endDate).match(/(?:\d{4}-)?(\d{1,2})-\d{1,2}/);
    if (!smMatch || !emMatch) return null;
    const sm = parseInt(smMatch[1], 10);
    const em = parseInt(emMatch[1], 10);
    if (!(sm >= 1 && sm <= 12 && em >= 1 && em <= 12)) return null;
    const out = [];
    let cur = sm;
    for (let guard = 0; guard < 12; guard++) {
        out.push(cur);
        if (cur === em) break;
        cur = cur === 12 ? 1 : cur + 1;
    }
    return out.length && out.length < 12 ? out : null;
}

function weeklyHours(windows) {
    const slots = new Set();
    for (const w of windows) {
        const s = hhmmToMin(w.start);
        const e = w.end === '00:00' ? 24 * 60 : hhmmToMin(w.end);
        if (s == null || e == null) continue;
        const ranges = e > s ? [[s, e]] : [[s, 24 * 60], [0, e]];
        const days = Array.isArray(w.days) && w.days.length ? w.days : ALL_DAYS;
        for (const d of days) {
            for (const [rs, re] of ranges) {
                for (let m = rs; m < re; m += 30) {
                    slots.add(d * 48 + Math.floor(m / 30));
                }
            }
        }
    }
    return slots.size / 2;
}

function isOvernightWindow(w) {
    const s = hhmmToMin(w.start);
    const e = hhmmToMin(w.end);
    if (s == null || e == null) return false;
    const startsOvernight = s >= 22 * 60 || s < 6 * 60;
    const endsEarly = e > 0 && e <= 7 * 60;
    return startsOvernight && endsEarly;
}

function cleanName(rawName, company, rateType, networkLabel) {
    const netLabel = networkLabel || 'Ausgrid';
    let s = String(rawName || '').trim();

    // Strip controlled-load suffixes BEFORE stripping Switched On / trailing modifiers so CL variants merge.
    s = s.replace(/\s*\+\s*CL\s*[12]?\b.*$/i, '');
    s = s.replace(/\s*[-–,]?\s*\bControlled\s+Load(?:\s*[12])?\b.*$/i, '');
    s = s.replace(/\s*\(\s*CL\s*[12]?\s*\)\s*$/i, '');

    // Remove leading state/punctuation and repeated company/brand prefixes.
    s = s.replace(/^\s*(?:NSW|QLD|SA|TAS|ACT|VIC)\s*[-–]?\s*/i, '');
    s = s.replace(/^[-–]+\s*/, '');
    if (company === 'Aurora') {
        s = s.replace(/^aurora\+\s*/i, 'Plus ');
        s = s.replace(/^Aurora(?:\s+Energy)?\s*[-–]?\s*/i, '');
    } else if (company === 'EnergyAustralia') {
        s = s.replace(/^Energy\s*Australia\s*[-–]?\s*/i, '');
    } else if (company === 'Engie') {
        s = s.replace(/^(?:(?:NSW|QLD|SA|TAS|ACT|VIC)\s*[-–]?\s*)?ENGIE\s*[-–]?\s*/i, '');
    } else if (company === 'GEE Energy') {
        s = s.replace(/^GEE(?:\s+Energy)?\s*[-–]?\s*/i, '');
    } else if (company === 'Red Energy') {
        s = s.replace(/^Red(?:\s+Energy)?\s*[-–]?\s*/i, '');
    } else if (company === 'Kogan') {
        s = s.replace(/^Kogan(?:\s+Energy)?\s*[-–]?\s*/i, '');
    } else if (company === 'ActewAGL') {
        s = s.replace(/^ActewAGL\s*[-–]?\s*/i, '');
    } else if (company === '1st Energy') {
        s = s.replace(/^1st\s*Energy\s*[-–]?\s*/i, '');
    } else if (company === 'Energy Locals') {
        s = s.replace(/^Energy\s*Locals\s*[-–]?\s*/i, '');
    } else {
        const escCompany = company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        s = s.replace(new RegExp(`^${escCompany}\\s*[-–]?\\s*`, 'i'), '');
    }
    s = s.replace(/^[-–]+\s*/, '');

    // Strip parenthetical tariff/network annotations and trailing network/channel tags.
    s = s.replace(/\s*\((?:Ausgrid|Endeavour|Essential|Energex|SAPN|SA Power|Evoenergy|TasNetworks|CitiPower|Powercor|Jemena|United|AusNet|Residential|Resi|Market|Standing|Elec|Electricity|Flexible Rate[^)]*|Two Rate[^)]*|Single Rate[^)]*|Bundled|CL\d?|CTL|smart meters?)[^)]*\)/gi, '');
    s = s.replace(/\s*[-–]\s*(?:Ausgrid|Endeavour|Essential|Energex|SAPN|SA Power|Evoenergy|TasNetworks|CitiPower|Powercor|Jemena|United|AusNet|NSW|QLD|SA|TAS|ACT|VIC|Residential|Resi|Online|Direct|Market|CL\d?|Controlled Load).*$/i, '');
    s = s.replace(/\s+(?:NSW|QLD|SA|TAS|ACT|VIC)\s+(?:Ausgrid|Endeavour|Essential|Energex|SAPN|Evoenergy|TasNetworks|CitiPower|Powercor|Jemena|United|AusNet)(?:\s+Residential)?(?:\s+TOU)?\s*$/i, '');
    s = s.replace(/\s*\b(?:NSW|QLD|SA|TAS|ACT|VIC)\b\s*$/i, '');
    // Strip VEC month-year tags such as "- NOV2026", "NOV 2026", or "- Oct'26".
    s = s.replace(/\s*[-–]?\s*\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*['’]?\s*(?:20)?\d{2}\b/gi, '');
    s = s.replace(/\s+Switched On\s+\d+(?:\.\d+)?!?$/i, '');
    s = s.replace(/\s*\b(?:Residential|Resi)\b\s*/gi, ' ');
    s = s.replace(/\s+\b(?:Ongoing|Direct|Online|TOU|with)\b$/i, '');
    s = s.replace(/\s*\bCL[12]?\b$/i, '');
    s = s.replace(/\s*[-–+,]+\s*$/, '');
    s = s.replace(/\s+/g, ' ').trim();

    if (company === 'AGL') {
        if (/^Standing(?:\s+Offer)?$/i.test(s)) s = 'Standing Offer';
        else if (/^Solar Sharer(?:\s+Offer)?$/i.test(s)) s = 'Solar Sharer';
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'EnergyAustralia') {
        if (/^Seniors(?:\s+Offer)?$/i.test(s)) s = `${netLabel === 'Ausgrid' || netLabel === 'Endeavour' || netLabel === 'Essential Energy' ? 'NSW ' : ''}Seniors`;
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'Red Energy') {
        if (/^Living Energy(?:\s+Saver)?$/i.test(s)) s = 'Living Energy Saver';
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'CovaU') {
        s = s.replace(/\s+\b(?:Single|TOU)\b$/i, '').replace(/\s+Offer$/i, '');
    } else if (company === 'GloBird') {
        const upper = s.toUpperCase();
        const mapped = Object.keys(GLOBIRD_NAME_MAP).find((k) => upper === k || upper.startsWith(k + ' '));
        if (mapped) s = GLOBIRD_NAME_MAP[mapped] + s.slice(mapped.length);
        s = s.replace(/\s+Offer$/i, '');
    } else {
        s = s.replace(/\s+Offer$/i, '');
    }

    s = s.replace(/\s*,\s*[-–]\s*/g, ' - ');
    s = s.replace(/\s*[-–+,]+\s*$/, '').replace(/^[-–]+\s*/, '').replace(/\s+/g, ' ').trim();
    // Drop unmatched opening paren left when a trailing descriptor was stripped.
    if ((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) {
        s = s.replace(/\(\s*$/, '').replace(/\s*\(/g, ' ');
    }
    s = s.replace(/\s+/g, ' ').trim();
    if (!s) return null;

    const kind = rateType === 'tou' ? 'TOU' : 'Flat';
    const buildLabel = (mid) => `${company} ${mid} (${kind})`;
    const buildFull = (mid) => `${company} ${mid} (${netLabel}, ${kind})`;

    if (buildLabel(s).length > MAX_LABEL_LEN || (netLabel === 'Ausgrid' && buildFull(s).length > MAX_AUSGRID_NAME_LEN)) {
        const trimmed = s.replace(/\s+(?:Variable|Plan|Electricity|Elec|Rate)$/i, '').trim();
        if (trimmed) s = trimmed;
    }
    const label = buildLabel(s);
    const full = buildFull(s);
    if (label.length > MAX_LABEL_LEN) return null;
    if (netLabel === 'Ausgrid' && full.length > MAX_AUSGRID_NAME_LEN) return null;
    return full;
}

function getGuaranteedMultipliers(ec) {
    let billMult = 1;
    let useMult = 1;
    const discounts = Array.isArray(ec.discounts) ? ec.discounts : [];
    for (const d of discounts) {
        if (!d || String(d.type || '').toUpperCase() !== 'GUARANTEED') continue;
        if (d.percentOfBill && d.percentOfBill.rate != null) {
            const pct = parseFloat(d.percentOfBill.rate);
            if (Number.isFinite(pct) && pct > 0 && pct < 1) billMult *= (1 - pct);
        }
        if (d.percentOfUse && d.percentOfUse.rate != null) {
            const pct = parseFloat(d.percentOfUse.rate);
            if (Number.isFinite(pct) && pct > 0 && pct < 1) useMult *= (1 - pct);
        }
    }
    return { dailyMult: billMult, useMult: billMult * useMult };
}

function toIncGstCents(dollarsExGst, mult) {
    const v = parseFloat(dollarsExGst);
    if (!Number.isFinite(v)) return null;
    return round2(v * mult * 110);
}

function toFitCents(dollarsExGst) {
    const v = parseFloat(dollarsExGst);
    if (!Number.isFinite(v)) return null;
    return round2(v * 100);
}

function parseDescCap(text) {
    const m = String(text || '').match(/daily export limit of (\d+(?:\.\d+)?)\s*kWh/i);
    if (!m) return null;
    const cap = parseFloat(m[1]);
    return Number.isFinite(cap) && cap > 0 ? cap : null;
}

function sortFitTiers(rates) {
    const clean = rates
        .filter((r) => r && r.unitPrice != null && Number.isFinite(parseFloat(r.unitPrice)))
        .map((r) => ({
            rate: toFitCents(r.unitPrice),
            vol: r.volume != null && Number(r.volume) > 0 ? Number(r.volume) : null
        }));
    clean.sort((a, b) => {
        const aCap = a.vol != null ? 0 : 1;
        const bCap = b.vol != null ? 0 : 1;
        return aCap - bCap;
    });
    return clean;
}

function dedupFitTiers(tiers) {
    const uniq = [];
    for (const t of tiers) {
        if (!uniq.some((u) => u.rate === t.rate && u.vol === t.vol)) uniq.push(t);
    }
    uniq.sort((a, b) => {
        const aCap = a.vol != null ? 0 : 1;
        const bCap = b.vol != null ? 0 : 1;
        return aCap - bCap;
    });
    return uniq;
}

function parseFit(ec) {
    const fitArr = Array.isArray(ec.solarFeedInTariff) ? ec.solarFeedInTariff : [];
    const retailerFits = fitArr.filter((f) => f && String(f.payerType || '').toUpperCase() === 'RETAILER');
    if (!retailerFits.length) return { feedIn: 0, feedInWindows: null };

    // Red Energy EA029 two-way FiT: prefer standard singleTariff entries when timeVaryingTariffs is EA029/two-way/surplus.
    const standardSingle = retailerFits.filter((f) => f.singleTariff && (Array.isArray(f.singleTariff.rates) || f.singleTariff.amount != null));
    const nonEa029Varying = retailerFits.filter((f) => {
        if (!f.timeVaryingTariffs) return false;
        const meta = `${f.displayName || ''} ${f.description || ''}`;
        return !/EA029|two[- ]way|surplus/i.test(meta);
    });
    const hasEa029 = retailerFits.some((f) => f.timeVaryingTariffs && /EA029|two[- ]way|surplus/i.test(`${f.displayName || ''} ${f.description || ''}`));

    let activeFits;
    if (standardSingle.length && (hasEa029 || !nonEa029Varying.length)) {
        activeFits = standardSingle;
    } else if (nonEa029Varying.length) {
        activeFits = nonEa029Varying;
    } else {
        activeFits = retailerFits;
    }

    let baseFeedIn = null;
    const singleRawTiers = [];
    const winGroups = new Map();

    for (const fit of activeFits) {
        const fitDesc = `${fit.displayName || ''} ${fit.description || ''}`;
        if (fit.singleTariff && (Array.isArray(fit.singleTariff.rates) || fit.singleTariff.amount != null)) {
            const st = fit.singleTariff;
            const rawRates = Array.isArray(st.rates) ? st.rates : [{ unitPrice: st.amount }];
            singleRawTiers.push(...sortFitTiers(rawRates));
            continue;
        }

        const tvList = Array.isArray(fit.timeVaryingTariffs)
            ? fit.timeVaryingTariffs
            : (fit.timeVaryingTariffs ? [fit.timeVaryingTariffs] : []);
        for (const band of tvList) {
            if (!band || typeof band !== 'object') continue;
            const bandDesc = `${band.displayName || ''} ${band.description || ''} ${fitDesc}`;
            const rawRates = Array.isArray(band.rates) ? band.rates : (band.amount != null ? [{ unitPrice: band.amount }] : []);
            const tiers = sortFitTiers(rawRates);
            if (!tiers.length) continue;

            const bandType = String(band.type || '').toUpperCase();
            if ((bandType === 'OFF_PEAK' || bandType === 'OFFPEAK') && tiers.length === 1 && tiers[0].vol == null) {
                baseFeedIn = tiers[0].rate;
                continue;
            }

            const tvs = Array.isArray(band.timeVariations) ? band.timeVariations : [];
            if (!tvs.length) {
                if (tiers.length >= 3) return null;
                if (tiers.length === 1) {
                    baseFeedIn = tiers[0].rate;
                } else {
                    if (tiers[0].vol == null) return null;
                    baseFeedIn = tiers[1].rate;
                    const key = `00:00|23:59|${ALL_DAYS.join(',')}`;
                    if (!winGroups.has(key)) {
                        winGroups.set(key, {
                            start: '00:00', end: '23:59', days: ALL_DAYS.slice(),
                            tiers: [], descCap: null
                        });
                    }
                    winGroups.get(key).tiers.push(...tiers);
                }
                continue;
            }
            for (const tv of tvs) {
                if (!tv || !tv.startTime || !tv.endTime) {
                    if (tiers.length === 1) baseFeedIn = tiers[0].rate;
                    continue;
                }
                const days = normDays(tv.days);
                if (!days.length) continue;
                const start = normStart(tv.startTime);
                const end = normEnd(tv.endTime, start);
                if (!start || !end) return null;
                const key = `${start}|${end}|${days.join(',')}`;
                if (!winGroups.has(key)) {
                    winGroups.set(key, { start, end, days, tiers: [], descCap: null });
                }
                const grp = winGroups.get(key);
                grp.tiers.push(...tiers);
                const dc = parseDescCap(bandDesc);
                if (dc != null && grp.descCap == null) grp.descCap = dc;
            }
        }
    }

    const feedInWindows = [];

    if (singleRawTiers.length) {
        const singleTiers = dedupFitTiers(singleRawTiers);
        if (singleTiers.length >= 3) return null;
        if (singleTiers.length === 2) {
            if (singleTiers[0].vol == null || singleTiers[1].vol != null) return null;
            baseFeedIn = singleTiers[1].rate;
            feedInWindows.push({
                rate: singleTiers[0].rate,
                start: '00:00',
                end: '23:59',
                days: ALL_DAYS.slice(),
                capKwh: singleTiers[0].vol,
                overRate: singleTiers[1].rate
            });
        } else if (singleTiers.length === 1) {
            if (singleTiers[0].vol != null) {
                baseFeedIn = 0;
                feedInWindows.push({
                    rate: singleTiers[0].rate,
                    start: '00:00',
                    end: '23:59',
                    days: ALL_DAYS.slice(),
                    capKwh: singleTiers[0].vol,
                    overRate: 0
                });
            } else {
                baseFeedIn = singleTiers[0].rate;
            }
        }
    }

    const feedIn = baseFeedIn != null ? baseFeedIn : 0;

    for (const grp of winGroups.values()) {
        const uniq = dedupFitTiers(grp.tiers);
        if (uniq.length >= 3) return null;
        if (uniq.length === 2) {
            if (uniq[0].vol == null) return null;
            feedInWindows.push({
                rate: uniq[0].rate,
                start: grp.start,
                end: grp.end,
                days: grp.days,
                capKwh: uniq[0].vol,
                overRate: uniq[1].rate
            });
        } else if (uniq.length === 1) {
            const t = uniq[0];
            if (t.vol != null) {
                feedInWindows.push({
                    rate: t.rate,
                    start: grp.start,
                    end: grp.end,
                    days: grp.days,
                    capKwh: t.vol,
                    overRate: feedIn
                });
            } else if (grp.descCap != null) {
                feedInWindows.push({
                    rate: t.rate,
                    start: grp.start,
                    end: grp.end,
                    days: grp.days,
                    capKwh: grp.descCap,
                    overRate: feedIn
                });
            } else if (t.rate !== feedIn) {
                feedInWindows.push({
                    rate: t.rate,
                    start: grp.start,
                    end: grp.end,
                    days: grp.days
                });
            }
        }
    }

    return { feedIn, feedInWindows: feedInWindows.length ? feedInWindows : null };
}

function collapseSeasonalWindows(windows) {
    const bySig = new Map();
    for (const w of windows) {
        const dKey = w.days.join(',');
        const sig = `${w.start}|${w.end}|${dKey}`;
        if (!bySig.has(sig)) {
            bySig.set(sig, { start: w.start, end: w.end, days: w.days, hasUnbounded: false, months: new Set() });
        }
        const entry = bySig.get(sig);
        if (!Array.isArray(w.months) || !w.months.length) {
            entry.hasUnbounded = true;
        } else {
            w.months.forEach((m) => entry.months.add(m));
        }
    }
    const out = [];
    for (const entry of bySig.values()) {
        const win = { start: entry.start, end: entry.end, days: entry.days };
        if (!entry.hasUnbounded && entry.months.size > 0 && entry.months.size < 12) {
            const arr = Array.from(entry.months);
            if (sameNums(arr, AUSGRID_SEASONS)) {
                win.months = AUSGRID_SEASONS.slice();
            } else {
                arr.sort((a, b) => a - b);
                win.months = arr;
            }
        }
        out.push(win);
    }
    return out;
}

function extractControlledLoad(ec, useMult) {
    const clArr = Array.isArray(ec.controlledLoad) ? ec.controlledLoad : [];
    const rates = [];
    for (const clItem of clArr) {
        if (!clItem) continue;
        if (clItem.singleRate && Array.isArray(clItem.singleRate.rates)) {
            for (const r of clItem.singleRate.rates) {
                const c = toIncGstCents(r && r.unitPrice, useMult);
                if (c != null && c > 0) rates.push(c);
            }
        }
        if (Array.isArray(clItem.timeOfUseRates)) {
            for (const tr of clItem.timeOfUseRates) {
                if (!tr || !Array.isArray(tr.rates)) continue;
                for (const r of tr.rates) {
                    const c = toIncGstCents(r && r.unitPrice, useMult);
                    if (c != null && c > 0) rates.push(c);
                }
            }
        }
    }
    return rates;
}

function allowPlanType(detailType, retailer, network) {
    const t = String(detailType || '').toUpperCase();
    if (t === 'MARKET' || !t) return true;
    if (t === 'STANDING') {
        return Boolean(retailer.includeStanding || (retailer.includeStandingInTas && network.state === 'TAS'));
    }
    if (t === 'REGULATED') {
        return Boolean(retailer.includeRegulated);
    }
    return false;
}

function parsePlan(detail, retailer, rawNameOverride, targetNetwork) {
    if (!detail || typeof detail !== 'object') return { ok: false, reason: 'empty detail' };
    const ec = detail.electricityContract;
    if (!ec || typeof ec !== 'object') return { ok: false, reason: 'no electricityContract' };

    const cust = String(detail.customerType || 'RESIDENTIAL').toUpperCase();
    if (cust !== 'RESIDENTIAL') return { ok: false, reason: 'non-residential' };

    const rawName = rawNameOverride || detail.displayName || '';
    if (/\bbusiness\b/i.test(rawName)) return { ok: false, reason: 'business plan' };

    const dists = (detail.geography && Array.isArray(detail.geography.distributors)) ? detail.geography.distributors : [];
    const network = targetNetwork || matchNetworks(dists)[0];
    if (!network) return { ok: false, reason: 'unmanaged distributor' };

    if (!allowPlanType(detail.type, retailer, network)) return { ok: false, reason: `plan type ${detail.type}` };

    if (retailer.allPlans) {
        if (AGL_EXCLUDE_NAME.test(rawName)) return { ok: false, reason: 'excluded AGL variant' };
    } else if (EXCLUDE_NAME.test(rawName)) {
        return { ok: false, reason: 'excluded name' };
    }

    const periods = Array.isArray(ec.tariffPeriod) ? ec.tariffPeriod : [];
    if (!periods.length) return { ok: false, reason: 'no tariffPeriod' };

    if (Array.isArray(ec.demandCharges) && ec.demandCharges.length) return { ok: false, reason: 'demand charge' };
    if (periods.some((p) => Array.isArray(p.demandCharges) && p.demandCharges.length)) return { ok: false, reason: 'demand charge' };

    const { dailyMult, useMult } = getGuaranteedMultipliers(ec);
    const dailyPeriod = periods.find((p) => p.dailySupplyCharges != null || p.dailySupplyCharge != null);
    if (!dailyPeriod) return { ok: false, reason: 'no daily supply charge' };
    const dailyRaw = dailyPeriod.dailySupplyCharge != null
        ? dailyPeriod.dailySupplyCharge
        : (Array.isArray(dailyPeriod.dailySupplyCharges) ? dailyPeriod.dailySupplyCharges[0] : dailyPeriod.dailySupplyCharges);
    const daily = toIncGstCents(dailyRaw, dailyMult);
    if (daily == null || daily < 0) return { ok: false, reason: 'invalid daily supply charge' };

    const clRates = extractControlledLoad(ec, useMult);
    const cl = clRates.length ? Math.min(...clRates) : 0;
    const hasCl = clRates.length > 0;

    const fit = parseFit(ec);
    if (!fit) return { ok: false, reason: 'unsupported FiT structure' };

    const asAtSrc = detail.effectiveFrom || detail.lastUpdated || '';
    const asAtMatch = String(asAtSrc).match(/^(\d{4}-\d{2}-\d{2})/);
    const asAt = asAtMatch ? asAtMatch[1] : new Date().toISOString().slice(0, 10);

    const isTou = periods.some((p) => String(p.rateBlockUType || '').toLowerCase() === 'timeofuserates'
        || (Array.isArray(p.timeOfUseRates) && p.timeOfUseRates.length > 0));

    if (!isTou) {
        const sr = periods[0].singleRate;
        if (!sr || !Array.isArray(sr.rates) || !sr.rates.length) return { ok: false, reason: 'no singleRate' };
        const distinctRates = new Set(sr.rates.map((r) => toIncGstCents(r && r.unitPrice, useMult)).filter((x) => x != null));
        if (sr.rates.length > 1 && distinctRates.size > 1) return { ok: false, reason: 'stepped flat block' };
        const flat = toIncGstCents(sr.rates[0] && sr.rates[0].unitPrice, useMult);
        if (flat == null || flat <= 0) return { ok: false, reason: 'non-positive flat rate' };

        const name = cleanName(rawName, retailer.company, 'flat', network.label);
        if (!name) return { ok: false, reason: `name too long: ${rawName}` };

        const plan = {
            rateType: 'flat',
            daily,
            flat,
            feedIn: fit.feedIn,
            cl
        };
        if (fit.feedInWindows) {
            plan.clock = network.clock;
            plan.feedInWindows = fit.feedInWindows;
        }
        plan.demand = { e: false };
        plan.asAt = asAt;
        return { ok: true, state: network.state, networkKey: network.key, networkLabel: network.label, company: retailer.company, name, hasCl, clRates, plan };
    }

    // Parse TOU bands across periods.
    const freeBands = [];
    const peakBands = [];
    const shoulderBands = [];
    const offpeakBands = [];

    for (const p of periods) {
        const pMonths = periods.length > 1 ? periodMonths(p.startDate, p.endDate) : null;
        const touRates = Array.isArray(p.timeOfUseRates) ? p.timeOfUseRates : [];
        if (!touRates.length) {
            const sr = p.singleRate;
            if (sr && Array.isArray(sr.rates) && sr.rates[0]) {
                const flatR = toIncGstCents(sr.rates[0].unitPrice, useMult);
                if (flatR != null && flatR > 0) offpeakBands.push({ rate: flatR, wins: [] });
            }
            continue;
        }
        const periodOffpeakRates = new Set();
        for (const tr of touRates) {
            const bt = String(tr.type || '').toUpperCase();
            if ((bt === 'OFF_PEAK' || bt === 'OFFPEAK') && Array.isArray(tr.rates) && tr.rates[0]) {
                const rr = toIncGstCents(tr.rates[0].unitPrice, useMult);
                if (rr != null && rr > 0) periodOffpeakRates.add(rr);
            }
        }
        for (const tr of touRates) {
            const rawRates = Array.isArray(tr.rates) ? tr.rates : [];
            if (!rawRates.length) return { ok: false, reason: 'empty TOU rates' };
            if (rawRates.length > 2) return { ok: false, reason: 'TOU band with >2 tiers' };
            const r0 = toIncGstCents(rawRates[0].unitPrice, useMult);
            if (r0 == null || r0 < 0) return { ok: false, reason: 'invalid TOU rate' };
            const vol0 = rawRates[0].volume != null && Number(rawRates[0].volume) > 0 ? Number(rawRates[0].volume) : null;

            const tvList = Array.isArray(tr.timeVariations) ? tr.timeVariations : (Array.isArray(tr.timeOfUse) ? tr.timeOfUse : []);
            const wins = [];
            for (const tv of tvList) {
                if (!tv || !tv.startTime || !tv.endTime) continue;
                const days = normDays(tv.days);
                if (!days.length) continue;
                const start = normStart(tv.startTime);
                const end = normEnd(tv.endTime, start);
                if (!start || !end) return { ok: false, reason: `invalid half-hour boundary: ${tv.startTime}-${tv.endTime}` };
                const w = { start, end, days };
                if (pMonths) w.months = pMonths.slice();
                wins.push(w);
            }

            if (r0 === 0) {
                if (!wins.length) return { ok: false, reason: 'unwindowed zero rate' };
                freeBands.push({ rate: 0, capKwh: vol0, wins });
                if (rawRates.length === 2) {
                    const r1 = toIncGstCents(rawRates[1].unitPrice, useMult);
                    if (r1 != null && r1 > 0) offpeakBands.push({ rate: r1, wins: [] });
                }
                continue;
            }
            if (vol0 != null) {
                return { ok: false, reason: 'capped non-zero TOU band' };
            }
            if (rawRates.length === 2) {
                const r1 = toIncGstCents(rawRates[1].unitPrice, useMult);
                if (r1 !== r0) return { ok: false, reason: 'stepped non-zero TOU band' };
            }

            const bandType = String(tr.type || '').toUpperCase();
            if ((bandType === 'PEAK' || bandType === 'SHOULDER') && periodOffpeakRates.has(r0)) {
                continue;
            }
            if (bandType === 'PEAK') {
                peakBands.push({ rate: r0, wins });
            } else if (bandType === 'SHOULDER') {
                shoulderBands.push({ rate: r0, wins });
            } else if (bandType === 'OFF_PEAK' || bandType === 'OFFPEAK') {
                offpeakBands.push({ rate: r0, wins });
            } else if (wins.length) {
                shoulderBands.push({ rate: r0, wins });
            } else {
                offpeakBands.push({ rate: r0, wins });
            }
        }
    }

    // VEC all-SHOULDER 2- and 3-band TOU reclassification.
    if (!peakBands.length && !offpeakBands.length && shoulderBands.length >= 2) {
        const byRate = new Map();
        for (const b of shoulderBands) {
            if (!byRate.has(b.rate)) byRate.set(b.rate, []);
            byRate.get(b.rate).push(...b.wins);
        }
        const ratesDesc = Array.from(byRate.keys()).sort((a, b) => b - a);
        if (ratesDesc.length >= 4) return { ok: false, reason: 'VEC TOU with >=4 shoulder rates' };
        if (ratesDesc.length >= 2) {
            shoulderBands.length = 0;
            peakBands.push({ rate: ratesDesc[0], wins: byRate.get(ratesDesc[0]) });
            if (ratesDesc.length === 2) {
                offpeakBands.push({ rate: ratesDesc[1], wins: byRate.get(ratesDesc[1]) });
            } else {
                const rA = ratesDesc[1];
                const rB = ratesDesc[2];
                const wA = byRate.get(rA);
                const wB = byRate.get(rB);
                if (weeklyHours(wB) > weeklyHours(wA)) {
                    offpeakBands.push({ rate: rB, wins: wB });
                    shoulderBands.push({ rate: rA, wins: wA });
                } else {
                    offpeakBands.push({ rate: rA, wins: wA });
                    shoulderBands.push({ rate: rB, wins: wB });
                }
            }
        }
    }

    const positiveRates = new Set();
    for (const b of peakBands.concat(shoulderBands, offpeakBands)) {
        if (b.rate > 0) positiveRates.add(b.rate);
    }
    if (!positiveRates.size) return { ok: false, reason: 'all-zero TOU rates' };
    if (positiveRates.size === 1 && !freeBands.length) return { ok: false, reason: 'fake-TOU single rate' };

    const tou = {};

    if (freeBands.length) {
        const cap = freeBands.find((b) => b.capKwh != null);
        const freeObj = { rate: 0 };
        if (cap) freeObj.capKwh = cap.capKwh;
        freeObj.windows = collapseSeasonalWindows(freeBands.flatMap((b) => b.wins));
        tou.free = freeObj;
    }

    let baseOffpeak = null;
    if (offpeakBands.length) {
        baseOffpeak = offpeakBands.find((b) => !b.wins.length)
            || offpeakBands.reduce((a, b) => (b.rate > a.rate ? b : a));
        const cheaper = offpeakBands
            .filter((b) => b !== baseOffpeak && b.wins.length && b.rate < baseOffpeak.rate)
            .sort((a, b) => a.rate - b.rate);
        if (cheaper.length) {
            const cheapestRate = cheaper[0].rate;
            const superWins = cheaper.filter((b) => b.rate === cheapestRate).flatMap((b) => b.wins);
            tou.superOffpeak = {
                rate: cheapestRate,
                windows: collapseSeasonalWindows(superWins)
            };
        }
    }

    // Endeavour-style seasonal peak collapse when distinct peak rates are within <= 5%.
    const activePeakRates = Array.from(new Set(peakBands.map((b) => b.rate))).sort((a, b) => a - b);
    if (activePeakRates.length > 1) {
        const minPeak = activePeakRates[0];
        const maxPeak = activePeakRates[activePeakRates.length - 1];
        if ((maxPeak - minPeak) / minPeak > 0.05) {
            return { ok: false, reason: 'multiple distinct peak rates' };
        }
    }

    const activeShoulderRates = new Set(shoulderBands.map((b) => b.rate));
    if (activeShoulderRates.size > 1) return { ok: false, reason: 'multiple distinct shoulder rates' };

    if (peakBands.length) {
        const peakWins = collapseSeasonalWindows(peakBands.flatMap((b) => b.wins));
        if (peakWins.length) {
            tou.peak = { rate: activePeakRates[0], windows: peakWins };
        } else if (!baseOffpeak) {
            baseOffpeak = peakBands[0];
        }
    }

    if (shoulderBands.length) {
        const sRate = shoulderBands[0].rate;
        const sWins = collapseSeasonalWindows(shoulderBands.flatMap((b) => b.wins));
        if (sWins.length && (!baseOffpeak || sRate !== baseOffpeak.rate)) {
            const isOvernightEv = !tou.superOffpeak && baseOffpeak && sRate < baseOffpeak.rate && sRate <= 20
                && sWins.every(isOvernightWindow);
            if (isOvernightEv) {
                tou.superOffpeak = { rate: sRate, windows: sWins };
            } else {
                tou.shoulder = { rate: sRate, windows: sWins };
            }
        }
    }

    // 2-band short-window inversion (e.g. Origin Night Shift 42h/wk, Weekday Shift 40h/wk; keeps Weekend Shift 48h/wk).
    if (peakBands.length && offpeakBands.length && !freeBands.length && !shoulderBands.length && !tou.superOffpeak
        && baseOffpeak && baseOffpeak.wins.length > 0 && baseOffpeak.rate <= 20 && baseOffpeak.rate < activePeakRates[0]) {
        const offHours = weeklyHours(baseOffpeak.wins);
        if (offHours > 0 && offHours < 45) {
            tou.superOffpeak = { rate: baseOffpeak.rate, windows: collapseSeasonalWindows(baseOffpeak.wins) };
            tou.offpeak = { rate: activePeakRates[0] };
            delete tou.peak;
        }
    }

    if (!tou.offpeak) {
        if (!baseOffpeak) {
            const fallback = tou.shoulder || tou.peak;
            if (!fallback) return { ok: false, reason: 'no offpeak rate' };
            baseOffpeak = { rate: fallback.rate };
        }
        tou.offpeak = { rate: baseOffpeak.rate };
    }

    if (!tou.free && !tou.superOffpeak && !tou.peak && !tou.shoulder) {
        return { ok: false, reason: 'no TOU windows' };
    }

    const name = cleanName(rawName, retailer.company, 'tou', network.label);
    if (!name) return { ok: false, reason: `name too long: ${rawName}` };

    const plan = {
        rateType: 'tou',
        daily,
        feedIn: fit.feedIn,
        cl,
        clock: network.clock,
        tou
    };
    if (fit.feedInWindows) plan.feedInWindows = fit.feedInWindows;
    plan.demand = { e: false };
    plan.asAt = asAt;
    return { ok: true, state: network.state, networkKey: network.key, networkLabel: network.label, company: retailer.company, name, hasCl, clRates, plan };
}

function canonicalize(obj) {
    if (Array.isArray(obj)) return obj.map(canonicalize);
    if (!obj || typeof obj !== 'object') return obj;
    const out = {};
    Object.keys(obj).sort().forEach((k) => {
        if (k !== 'asAt' && obj[k] !== undefined) out[k] = canonicalize(obj[k]);
    });
    return out;
}

function signatureWithoutAsAt(plan) {
    return JSON.stringify(canonicalize(plan));
}

function mergeVariants(parsedPlans) {
    const groups = new Map();
    for (const item of parsedPlans) {
        if (!item || !item.ok) continue;
        const st = item.state || 'NSW';
        const nk = item.networkKey || 'ausgrid';
        const key = `${st}|${nk}|${item.company}|${item.name}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    }

    const merged = [];
    for (const group of groups.values()) {
        const latestDate = group.reduce((max, x) => (x.plan.asAt > max ? x.plan.asAt : max), '');
        const latest = group.filter((x) => x.plan.asAt === latestDate);

        const nonCl = latest.filter((x) => !x.hasCl);
        const dailySource = (nonCl.length ? nonCl : latest).slice().sort((a, b) => {
            if (a.plan.daily !== b.plan.daily) return a.plan.daily - b.plan.daily;
            const ar = a.plan.flat != null ? a.plan.flat : ((a.plan.tou && a.plan.tou.offpeak && a.plan.tou.offpeak.rate) || 0);
            const br = b.plan.flat != null ? b.plan.flat : ((b.plan.tou && b.plan.tou.offpeak && b.plan.tou.offpeak.rate) || 0);
            if (ar !== br) return ar - br;
            if (a.plan.feedIn !== b.plan.feedIn) return b.plan.feedIn - a.plan.feedIn;
            return signatureWithoutAsAt(a.plan).localeCompare(signatureWithoutAsAt(b.plan));
        });
        const daily = dailySource[0].plan.daily;

        const latestPosCl = latest.flatMap((x) => (Array.isArray(x.clRates) ? x.clRates : (x.plan.cl > 0 ? [x.plan.cl] : []))).filter((r) => r > 0);
        const allPosCl = group.flatMap((x) => (Array.isArray(x.clRates) ? x.clRates : (x.plan.cl > 0 ? [x.plan.cl] : []))).filter((r) => r > 0);
        const cl = latestPosCl.length ? Math.min(...latestPosCl) : (allPosCl.length ? Math.min(...allPosCl) : 0);

        const base = JSON.parse(JSON.stringify(dailySource[0].plan));
        base.daily = daily;
        base.cl = cl;
        merged.push({
            state: dailySource[0].state || 'NSW',
            networkKey: dailySource[0].networkKey || 'ausgrid',
            company: dailySource[0].company,
            name: dailySource[0].name,
            plan: base
        });
    }

    // Deduplicate rate-identical plans within the same (state, network, company).
    const byKeySig = new Map();
    for (const item of merged) {
        const sig = `${item.state}|${item.networkKey}|${item.company}|${signatureWithoutAsAt(item.plan)}`;
        const prev = byKeySig.get(sig);
        if (!prev) {
            byKeySig.set(sig, item);
            continue;
        }
        const itemPromo = PROMO_DEDUP_RE.test(item.name) ? 1 : 0;
        const prevPromo = PROMO_DEDUP_RE.test(prev.name) ? 1 : 0;
        if (itemPromo < prevPromo
            || (itemPromo === prevPromo && item.name.length < prev.name.length)
            || (itemPromo === prevPromo && item.name.length === prev.name.length && item.name.localeCompare(prev.name) < 0)) {
            byKeySig.set(sig, item);
        }
    }

    return Array.from(byKeySig.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function fmtNum(n) {
    if (Number.isInteger(n)) return String(n);
    return String(round4(n));
}

function fmtDays(days) {
    if (sameNums(days, ALL_DAYS)) return 'ALL_DAYS';
    if (sameNums(days, WEEKDAYS)) return 'WEEKDAYS';
    if (sameNums(days, WEEKENDS)) return 'WEEKENDS';
    return `[${days.join(', ')}]`;
}

function fmtMonths(months) {
    if (sameNums(months, AUSGRID_SEASONS)) return 'AUSGRID_SEASONS';
    return `[${months.join(', ')}]`;
}

function fmtWindow(w) {
    const parts = [`start: '${w.start}'`, `end: '${w.end}'`, `days: ${fmtDays(w.days)}`];
    if (Array.isArray(w.months) && w.months.length) parts.push(`months: ${fmtMonths(w.months)}`);
    return `{ ${parts.join(', ')} }`;
}

function fmtFitWindow(w) {
    const parts = [`rate: ${fmtNum(w.rate)}`, `start: '${w.start}'`, `end: '${w.end}'`, `days: ${fmtDays(w.days)}`];
    if (w.capKwh != null) parts.push(`capKwh: ${fmtNum(w.capKwh)}`);
    if (w.overRate != null) parts.push(`overRate: ${fmtNum(w.overRate)}`);
    return `{ ${parts.join(', ')} }`;
}

function fmtWindowsField(wins, indent) {
    if (wins.length === 1) return `[${fmtWindow(wins[0])}]`;
    const inner = wins.map((w) => `${indent}    ${fmtWindow(w)}`).join(',\n');
    return `[\n${inner}\n${indent}]`;
}

function fmtQuotedKey(str) {
    return `'${String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function formatPlanEntry(name, plan) {
    const lines = [];
    lines.push(`            ${fmtQuotedKey(name)}: {`);

    if (plan.rateType === 'flat') {
        const row = [`rateType: 'flat'`, `daily: ${fmtNum(plan.daily)}`, `flat: ${fmtNum(plan.flat)}`, `feedIn: ${fmtNum(plan.feedIn)}`, `cl: ${fmtNum(plan.cl)}`];
        if (plan.feedInWindows && plan.feedInWindows.length) row.push(`clock: '${plan.clock || 'local'}'`);
        lines.push(`                ${row.join(', ')},`);
    } else {
        lines.push(`                rateType: 'tou', daily: ${fmtNum(plan.daily)}, feedIn: ${fmtNum(plan.feedIn)}, cl: ${fmtNum(plan.cl)}, clock: '${plan.clock || 'local'}',`);
        lines.push(`                tou: {`);
        const bands = ['free', 'superOffpeak', 'peak', 'shoulder', 'offpeak'].filter((k) => plan.tou && plan.tou[k]);
        bands.forEach((band, idx) => {
            const b = plan.tou[band];
            const comma = idx < bands.length - 1 ? ',' : '';
            if (band === 'offpeak') {
                lines.push(`                    offpeak: { rate: ${fmtNum(b.rate)} }${comma}`);
            } else {
                const props = [`rate: ${fmtNum(b.rate)}`];
                if (b.capKwh != null) props.push(`capKwh: ${fmtNum(b.capKwh)}`);
                props.push(`windows: ${fmtWindowsField(b.windows, '                    ')}`);
                lines.push(`                    ${band}: { ${props.join(', ')} }${comma}`);
            }
        });
        lines.push(`                },`);
    }

    if (plan.feedInWindows && plan.feedInWindows.length) {
        if (plan.feedInWindows.length === 1) {
            lines.push(`                feedInWindows: [${fmtFitWindow(plan.feedInWindows[0])}],`);
        } else {
            lines.push(`                feedInWindows: [`);
            plan.feedInWindows.forEach((w, idx) => {
                lines.push(`                    ${fmtFitWindow(w)}${idx < plan.feedInWindows.length - 1 ? ',' : ''}`);
            });
            lines.push(`                ],`);
        }
    }

    lines.push(`                demand: { e: false }, asAt: '${plan.asAt}'`);
    lines.push(`            }`);
    return lines.join('\n');
}

function formatPlansBlock(entries) {
    return entries.map((e) => formatPlanEntry(e.name, e.plan)).join(',\n');
}

function replaceManagedRegion(content, begin, end, blockText, label) {
    const eol = content.includes('\r\n') ? '\r\n' : '\n';
    const beginIdx = content.indexOf(begin);
    const endIdx = content.indexOf(end);
    if (beginIdx === -1 || endIdx === -1 || endIdx <= beginIdx) {
        throw new Error(`Could not locate BEGIN/END markers for ${label} in js/templates.js`);
    }
    const afterBegin = content.indexOf('\n', beginIdx);
    const beforeEndLine = content.lastIndexOf('\n', endIdx);
    if (afterBegin === -1 || beforeEndLine === -1 || beforeEndLine < afterBegin) {
        throw new Error(`Malformed BEGIN/END markers for ${label} in js/templates.js`);
    }
    const normalizedBlock = blockText ? blockText.replace(/\r?\n/g, eol) + eol : '';
    return content.slice(0, afterBegin + 1) + normalizedBlock + content.slice(beforeEndLine + 1);
}

function replaceStateManagedBlock(content, state, blockText) {
    const { begin, end } = markersForState(state);
    return replaceManagedRegion(content, begin, end, blockText, state);
}

function regulatedMarkersForState(state) {
    return {
        begin: `// BEGIN REGULATED ${state} PLANS (updated monthly by scripts/update-plans.js)`,
        end: `// END REGULATED ${state} PLANS`
    };
}

function replaceRegulatedStateBlock(content, state, blockText) {
    const { begin, end } = regulatedMarkersForState(state);
    return replaceManagedRegion(content, begin, end, blockText, `regulated ${state}`);
}

function stripHtml(html) {
    return String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&ndash;|&#8211;/gi, '–')
        .replace(/&mdash;|&#8212;/gi, '—')
        .replace(/\s+/g, ' ')
        .trim();
}

function parseAusDate(text) {
    const m = String(text || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(20\d\d)/);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const month = MONTH_INDEX[m[2].toLowerCase()];
    const year = parseInt(m[3], 10);
    if (!month || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function extractNum(text, regex) {
    const m = String(text || '').match(regex);
    if (!m) return null;
    const val = parseFloat(m[1]);
    return Number.isFinite(val) ? round4(val) : null;
}

function inRange(val, min, max) {
    return val != null && Number.isFinite(val) && val >= min && val <= max;
}

function parseJacanaNtHtml(html) {
    const plain = stripHtml(html);
    const dateMatch = plain.match(/Valid from\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)/i);
    const asAt = (dateMatch && parseAusDate(dateMatch[1])) || '2026-07-01';

    const stdIdx = plain.search(/Standard Residential/i);
    const touIdx = plain.search(/Time of Use/i);
    const fitIdx = plain.search(/Solar feed-in tariffs/i);
    if (stdIdx === -1 || touIdx === -1 || fitIdx === -1 || !(stdIdx < touIdx && touIdx < fitIdx)) {
        return { ok: false, reason: 'missing Standard Residential / Time of Use / Solar feed-in tariffs sections' };
    }

    const stdSec = plain.slice(stdIdx, touIdx);
    const touSec = plain.slice(touIdx, fitIdx);
    const fitSec = plain.slice(fitIdx);

    const flat = extractNum(stdSec, /Unit price\s*\(per kilowatt hour\)\s+\d+(?:\.\d+)?\s*cents\s+(\d+(?:\.\d+)?)\s*cents/i);
    const flatDaily = extractNum(stdSec, /Fixed daily charge\s+\d+(?:\.\d+)?\s*cents\s+(\d+(?:\.\d+)?)\s*cents/i);
    const shoulder = extractNum(touSec, /Unit price\s*\(per kilowatt hour\)\s*[-–—]\s*9am\s*[-–—]\s*3pm daily\s+\d+(?:\.\d+)?\s*cents\s+(\d+(?:\.\d+)?)\s*cents/i);
    const offpeak = extractNum(touSec, /Unit price\s*\(per kilowatt hour\)\s*[-–—]\s*all other times\s+\d+(?:\.\d+)?\s*cents\s+(\d+(?:\.\d+)?)\s*cents/i);
    const touDaily = extractNum(touSec, /Fixed daily charge\s+\d+(?:\.\d+)?\s*cents\s+(\d+(?:\.\d+)?)\s*cents/i);
    const anytimeFit = extractNum(fitSec, /Anytime FiT[\s\S]{0,120}?(\d+(?:\.\d+)?)\b/i);
    const superFit = extractNum(fitSec, /Super FiT[\s\S]{0,160}?3pm to 9pm daily\.?\s*(\d+(?:\.\d+)?)\b/i);

    if (!inRange(flatDaily, 20, 400) || !inRange(touDaily, 20, 400)) {
        return { ok: false, reason: `NT daily charge out of bounds (flat=${flatDaily}, tou=${touDaily})` };
    }
    if (!inRange(flat, 5, 120) || !inRange(shoulder, 5, 120) || !inRange(offpeak, 5, 120) || !(shoulder < offpeak)) {
        return { ok: false, reason: `NT usage rates out of bounds (flat=${flat}, shoulder=${shoulder}, offpeak=${offpeak})` };
    }
    if (!inRange(anytimeFit, 0, 40) || !inRange(superFit, anytimeFit, 50)) {
        return { ok: false, reason: `NT FiT out of bounds (anytime=${anytimeFit}, super=${superFit})` };
    }

    const entries = [
        {
            state: 'NT',
            name: 'Jacana Energy (Flat)',
            plan: {
                rateType: 'flat',
                daily: flatDaily,
                flat,
                feedIn: anytimeFit,
                cl: 18.9,
                demand: { e: false },
                asAt
            }
        },
        {
            state: 'NT',
            name: 'Jacana Energy (TOU)',
            plan: {
                rateType: 'tou',
                daily: touDaily,
                feedIn: anytimeFit,
                cl: 18.9,
                clock: 'local',
                tou: {
                    shoulder: { rate: shoulder, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS.slice() }] },
                    offpeak: { rate: offpeak }
                },
                feedInWindows: [{ rate: superFit, start: '15:00', end: '21:00', days: ALL_DAYS.slice() }],
                demand: { e: false },
                asAt
            }
        }
    ];
    return { ok: true, entries };
}

function parseSynergyWaHtml(pages) {
    if (!pages || !pages.a1Html || !pages.middayHtml || !pages.debsHtml) {
        return { ok: false, reason: 'missing required Synergy HTML pages (a1/midday/debs)' };
    }
    const a1Text = stripHtml(pages.a1Html);
    const middayText = stripHtml(pages.middayHtml);
    const debsText = stripHtml(pages.debsHtml);

    const a1Daily = extractNum(a1Text, /Supply charge\s+(\d+(?:\.\d+)?)\s*cents per day/i);
    const a1Flat = extractNum(a1Text, /Electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
    const a1DateM = a1Text.match(/correct as at\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)|Effective\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)/i);
    const a1AsAt = (a1DateM && parseAusDate(a1DateM[1] || a1DateM[2])) || '2026-07-01';

    const mdDaily = extractNum(middayText, /Supply charge\s+(\d+(?:\.\d+)?)\s*cents per day/i);
    const mdSuper = extractNum(middayText, /Super Off Peak electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
    const mdPeak = extractNum(middayText, /(?<!Off[- ]?)Peak electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
    const mdOff = extractNum(middayText, /Off-?peak electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
    const mdDateM = middayText.match(/effective at\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)/i);
    const mdAsAt = (mdDateM && parseAusDate(mdDateM[1])) || a1AsAt;

    const debsPeak = extractNum(debsText, /between 3pm and 9pm:\s*(\d+(?:\.\d+)?)\s*cents/i);
    const debsOff = extractNum(debsText, /before 3pm or after 9pm:\s*(\d+(?:\.\d+)?)\s*cents/i);

    if (!inRange(a1Daily, 40, 400) || !inRange(a1Flat, 3, 150)) {
        return { ok: false, reason: `WA A1 rates out of bounds (daily=${a1Daily}, flat=${a1Flat})` };
    }
    if (!inRange(mdDaily, 40, 400) || !inRange(mdSuper, 3, 150) || !inRange(mdOff, 3, 150) || !inRange(mdPeak, 3, 150)
        || !(mdSuper < mdOff && mdOff < mdPeak)) {
        return { ok: false, reason: `WA Midday Saver rates out of bounds (daily=${mdDaily}, super=${mdSuper}, off=${mdOff}, peak=${mdPeak})` };
    }
    if (!inRange(debsOff, 0, 40) || !inRange(debsPeak, debsOff, 40)) {
        return { ok: false, reason: `WA DEBS rates out of bounds (off=${debsOff}, peak=${debsPeak})` };
    }

    const fitWin = [{ rate: debsPeak, start: '15:00', end: '21:00', days: ALL_DAYS.slice() }];
    const entries = [
        {
            state: 'WA',
            name: 'Synergy Home Plan A1 (Flat)',
            plan: {
                rateType: 'flat',
                daily: a1Daily,
                flat: a1Flat,
                feedIn: debsOff,
                cl: 0,
                clock: 'local',
                feedInWindows: fitWin.map((w) => Object.assign({}, w)),
                demand: { e: false },
                asAt: a1AsAt
            }
        },
        {
            state: 'WA',
            name: 'Synergy Midday Saver (TOU)',
            plan: {
                rateType: 'tou',
                daily: mdDaily,
                feedIn: debsOff,
                cl: 0,
                clock: 'local',
                tou: {
                    peak: { rate: mdPeak, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS.slice() }] },
                    shoulder: { rate: mdSuper, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS.slice() }] },
                    offpeak: { rate: mdOff }
                },
                feedInWindows: fitWin.map((w) => Object.assign({}, w)),
                demand: { e: false },
                asAt: mdAsAt
            }
        }
    ];

    let evWarning = null;
    if (pages.evHtml) {
        const evText = stripHtml(pages.evHtml);
        const evDaily = extractNum(evText, /Supply charge\s+(\d+(?:\.\d+)?)\s*cents per day/i);
        const evPeak = extractNum(evText, /Standard home electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
        const evSuper = extractNum(evText, /Super Off Peak electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
        const evOvernight = extractNum(evText, /Overnight electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
        const evOff = extractNum(evText, /Everyday EV off[- ]?peak electricity charge\s+(\d+(?:\.\d+)?)\s*cents per unit/i);
        const evDateM = evText.match(/effective at\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)/i);
        const evAsAt = (evDateM && parseAusDate(evDateM[1])) || mdAsAt;

        if (inRange(evDaily, 40, 400) && inRange(evSuper, 3, 150) && inRange(evOvernight, 3, 150)
            && inRange(evOff, 3, 150) && inRange(evPeak, 3, 150)
            && evSuper < evOvernight && evOvernight < evOff && evOff < evPeak) {
            entries.push({
                state: 'WA',
                name: 'Synergy EV Add On (TOU)',
                plan: {
                    rateType: 'tou',
                    daily: evDaily,
                    feedIn: debsOff,
                    cl: 0,
                    clock: 'local',
                    tou: {
                        superOffpeak: { rate: evSuper, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS.slice() }] },
                        peak: { rate: evPeak, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS.slice() }] },
                        shoulder: { rate: evOvernight, windows: [{ start: '23:00', end: '06:00', days: ALL_DAYS.slice() }] },
                        offpeak: { rate: evOff }
                    },
                    feedInWindows: fitWin.map((w) => Object.assign({}, w)),
                    demand: { e: false },
                    asAt: evAsAt
                }
            });
        } else {
            evWarning = `WA EV Add On rates out of bounds (daily=${evDaily}, super=${evSuper}, overnight=${evOvernight}, off=${evOff}, peak=${evPeak})`;
        }
    }

    return { ok: true, entries, evWarning };
}

function parseWaGovDriftHtml(pages) {
    if (!pages || !pages.pricingHtml || !pages.debsHtml) {
        return { ok: false, reason: 'missing required wa.gov.au HTML pages (pricing/debs)' };
    }
    const pricingText = stripHtml(pages.pricingHtml);
    const asAtM = pricingText.match(/current as of\s+(\d{1,2}\s+[A-Za-z]+\s+20\d\d)/i);
    const asAt = asAtM ? parseAusDate(asAtM[1]) : null;

    const a1Start = pricingText.search(/Residential electricity tariff:\s*A1 and A2/i);
    const a1End = pricingText.search(/Residential hot water/i);
    if (!asAt || a1Start === -1 || a1End === -1 || a1End <= a1Start) {
        return { ok: false, reason: 'missing effective date or A1/A2 section on wa.gov.au pricing page' };
    }
    const a1Sec = pricingText.slice(a1Start, a1End);
    const dailyDollars = extractNum(a1Sec, /Supply charge\s*[-–—]\s*per day\s+\$\d+(?:\.\d+)?\s+\$(\d+(?:\.\d+)?)/i);
    const daily = dailyDollars != null ? round4(dailyDollars * 100) : null;
    const flat = extractNum(a1Sec, /Electricity charge\s*[-–—]\s*cents per unit\s+\d+(?:\.\d+)?\s+(\d+(?:\.\d+)?)/i);

    const debsText = stripHtml(pages.debsHtml);
    const synStart = debsText.search(/DEBS rates for Synergy customers/i);
    const hpIdx = synStart >= 0 ? debsText.slice(synStart).search(/Horizon Power/i) : -1;
    if (synStart === -1 || hpIdx === -1) {
        return { ok: false, reason: 'missing Synergy DEBS section on wa.gov.au buyback page' };
    }
    const synSec = debsText.slice(synStart, synStart + hpIdx);
    const debsPeak = extractNum(synSec, /Peak[- ]?rates:[\s\S]{0,80}?(\d+(?:\.\d+)?)\s*cents/i);
    const debsOff = extractNum(synSec, /Off[- ]?peak rates:[\s\S]{0,80}?(\d+(?:\.\d+)?)\s*cents/i);

    if (!inRange(daily, 40, 400) || !inRange(flat, 3, 150)) {
        return { ok: false, reason: `wa.gov.au A1 rates out of bounds (daily=${daily}, flat=${flat})` };
    }
    if (!inRange(debsOff, 0, 40) || !inRange(debsPeak, debsOff, 40)) {
        return { ok: false, reason: `wa.gov.au DEBS rates out of bounds (off=${debsOff}, peak=${debsPeak})` };
    }
    return { ok: true, asAt, daily, flat, debsPeak, debsOff };
}

function extractManualNamesByState(templatesSource, constantsSource) {
    let stripped = templatesSource;
    for (const st of MANAGED_STATES) {
        stripped = replaceStateManagedBlock(stripped, st, '');
    }
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
    vm.runInContext(stripped, ctx, { filename: 'js/templates.js' });
    const out = {};
    for (const st of MANAGED_STATES) {
        const obj = (ctx.Amber.supplierTemplates && ctx.Amber.supplierTemplates[st]) || {};
        out[st] = new Set(Object.keys(obj));
    }
    return out;
}

function extractManagedPlansByState(templatesSource, constantsSource) {
    const out = {};
    for (const st of MANAGED_STATES) {
        const { begin, end } = markersForState(st);
        const beginIdx = templatesSource.indexOf(begin);
        const endIdx = templatesSource.indexOf(end);
        if (beginIdx === -1 || endIdx === -1 || endIdx <= beginIdx) {
            out[st] = {};
            continue;
        }
        const afterBegin = templatesSource.indexOf('\n', beginIdx);
        const beforeEndLine = templatesSource.lastIndexOf('\n', endIdx);
        const managedSnippet = templatesSource.slice(afterBegin + 1, beforeEndLine + 1).trim();
        if (!managedSnippet) {
            out[st] = {};
            continue;
        }
        const ctx = { Amber: {}, console };
        vm.createContext(ctx);
        vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
        vm.runInContext(`
            const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
            const WEEKDAYS = [1, 2, 3, 4, 5];
            const WEEKENDS = [6, 0];
            const AUSGRID_SEASONS = [11, 12, 1, 2, 3, 6, 7, 8];
            Amber.__managed = {
                ${managedSnippet}
            };
        `, ctx, { filename: `managed-${st}-plans` });
        out[st] = ctx.Amber.__managed || {};
    }
    return out;
}

function validateManagedPlans(templatesSource, constantsSource) {
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
    vm.runInContext(templatesSource, ctx, { filename: 'js/templates.js' });
    const allTemplates = ctx.Amber.supplierTemplates;
    if (!allTemplates || typeof allTemplates !== 'object') throw new Error('Amber.supplierTemplates missing');

    const managedByState = extractManagedPlansByState(templatesSource, constantsSource);
    const errors = [];
    const counts = {};

    for (const st of MANAGED_STATES) {
        const stObj = allTemplates[st];
        if (!stObj || typeof stObj !== 'object') {
            errors.push(`Amber.supplierTemplates.${st} missing`);
            continue;
        }
        const names = Object.keys(stObj);
        counts[st] = names.length;

        // Check every plan for 24:00 boundaries.
        for (const name of names) {
            const plan = stObj[name];
            if (plan.tou) {
                for (const band of Object.keys(plan.tou)) {
                    const wins = (plan.tou[band] && plan.tou[band].windows) || [];
                    for (const w of wins) {
                        if (w.end === '24:00' || w.start === '24:00') {
                            errors.push(`24:00 boundary in ${st}/${name} ${band}`);
                        }
                    }
                }
            }
            if (Array.isArray(plan.feedInWindows)) {
                for (const w of plan.feedInWindows) {
                    if (w.end === '24:00' || w.start === '24:00') {
                        errors.push(`24:00 boundary in ${st}/${name} feedInWindows`);
                    }
                }
            }
            if (st === 'NSW' && /ausgrid/i.test(name) && name.length > MAX_AUSGRID_NAME_LEN) {
                errors.push(`Ausgrid name exceeds ${MAX_AUSGRID_NAME_LEN} chars (${name.length}): ${name}`);
            }
        }

        // Check rendered label length for all CDR-managed plans.
        const managedNames = Object.keys(managedByState[st] || {});
        const nets = NETWORK_MAP.filter((n) => n.state === st);
        for (const net of nets) {
            const netPlans = names.filter((n) => ctx.Amber.planMatchesNetwork(n, stObj[n], net.label));
            const labels = netPlans.map((n) => ({ name: n, label: ctx.Amber.planListLabel(n, net.label) }));
            for (const item of labels) {
                if (managedNames.includes(item.name) && item.label.length > MAX_LABEL_LEN) {
                    errors.push(`${st}/${net.label} label exceeds ${MAX_LABEL_LEN} chars (${item.label.length}): ${item.label}`);
                }
            }
            for (let i = 0; i < labels.length; i++) {
                for (let j = i + 1; j < labels.length; j++) {
                    const a = labels[i];
                    const b = labels[j];
                    if (a.label === b.label || a.label.includes(b.label) || b.label.includes(a.label)) {
                        errors.push(`${st}/${net.label} label collision: "${a.label}" vs "${b.label}"`);
                    }
                }
            }
        }
    }

    // Also validate regulated NT and WA states (valid JS, no 24:00, valid rates/asAt, no label collisions).
    for (const st of REGULATED_STATES) {
        const stObj = allTemplates[st];
        if (!stObj || typeof stObj !== 'object') {
            errors.push(`Amber.supplierTemplates.${st} missing`);
            continue;
        }
        const names = Object.keys(stObj);
        counts[st] = names.length;
        for (const name of names) {
            const plan = stObj[name];
            if (!plan || !(plan.daily >= 0) || !(plan.feedIn >= 0) || !(plan.cl >= 0) || !plan.demand || !/^\d{4}-\d{2}-\d{2}$/.test(plan.asAt || '')) {
                errors.push(`${st}/${name} has invalid base fields or asAt`);
            }
            if (plan.rateType === 'flat' && !(plan.flat > 0)) errors.push(`${st}/${name} has invalid flat rate`);
            if (plan.rateType === 'tou' && (!plan.tou || !plan.tou.offpeak || !(plan.tou.offpeak.rate > 0))) errors.push(`${st}/${name} has invalid TOU offpeak`);
            if (plan.tou) {
                for (const band of Object.keys(plan.tou)) {
                    const wins = (plan.tou[band] && plan.tou[band].windows) || [];
                    for (const w of wins) {
                        if (w.end === '24:00' || w.start === '24:00') errors.push(`24:00 boundary in ${st}/${name} ${band}`);
                    }
                }
            }
            if (Array.isArray(plan.feedInWindows)) {
                for (const w of plan.feedInWindows) {
                    if (w.end === '24:00' || w.start === '24:00') errors.push(`24:00 boundary in ${st}/${name} feedInWindows`);
                }
            }
        }
        for (let i = 0; i < names.length; i++) {
            for (let j = i + 1; j < names.length; j++) {
                if (names[i] === names[j] || names[i].includes(names[j]) || names[j].includes(names[i])) {
                    errors.push(`${st} label collision: "${names[i]}" vs "${names[j]}"`);
                }
            }
        }
    }

    return { ok: errors.length === 0, errors, counts };
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url) {
    let lastErr;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AmberCompareBot/1.0)' },
                signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
            });
            if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
            return await res.text();
        } catch (err) {
            lastErr = err;
            if (attempt < MAX_RETRIES - 1) await sleep(1000 * Math.pow(2, attempt));
        }
    }
    throw lastErr;
}

async function fetchJson(url, headers) {
    let lastErr;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            const res = await fetch(url, {
                headers: Object.assign({ Accept: 'application/json' }, headers),
                signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
            });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status} for ${url}`);
            }
            return await res.json();
        } catch (err) {
            lastErr = err;
            if (attempt < MAX_RETRIES - 1) {
                await sleep(1000 * Math.pow(2, attempt));
            }
        }
    }
    throw lastErr;
}

async function runPool(items, concurrency, fn) {
    const results = new Array(items.length);
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (idx < items.length) {
            const i = idx++;
            results[i] = await fn(items[i], i);
        }
    });
    await Promise.all(workers);
    return results;
}

async function fetchRetailerPlans(retailer) {
    const listUrlBase = `${CDR_BASE}/${retailer.slug}/cds-au/v1/energy/plans`;
    const summaries = [];
    let page = 1;
    while (true) {
        const url = `${listUrlBase}?type=ALL&fuelType=ELECTRICITY&effective=CURRENT&page=${page}&page-size=200`;
        const json = await fetchJson(url, { 'x-v': '1' });
        const plans = (json && json.data && Array.isArray(json.data.plans)) ? json.data.plans : [];
        summaries.push(...plans);
        const totalPages = (json && json.meta && Number(json.meta.totalPages)) || 1;
        if (page >= totalPages || !plans.length) break;
        page += 1;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const candidates = summaries.filter((s) => {
        if (!s || !s.planId) return false;
        if (s.effectiveTo && String(s.effectiveTo).slice(0, 10) < todayIso) return false;
        const cust = String(s.customerType || 'RESIDENTIAL').toUpperCase();
        if (cust !== 'RESIDENTIAL') return false;
        const name = s.displayName || '';
        if (/\bbusiness\b/i.test(name)) return false;
        if (retailer.allPlans) {
            if (AGL_EXCLUDE_NAME.test(name)) return false;
        } else if (EXCLUDE_NAME.test(name)) {
            return false;
        }
        const matched = (s.geography && Array.isArray(s.geography.distributors) && s.geography.distributors.length)
            ? matchNetworks(s.geography.distributors)
            : [];
        if (s.geography && Array.isArray(s.geography.distributors) && s.geography.distributors.length && !matched.length) {
            return false;
        }
        if (matched.length && !matched.some((net) => allowPlanType(s.type, retailer, net))) {
            return false;
        }
        return true;
    });

    const parsed = [];
    const skipped = [];
    await runPool(candidates, DETAIL_CONCURRENCY, async (s) => {
        const detailUrl = `${listUrlBase}/${encodeURIComponent(s.planId)}`;
        const json = await fetchJson(detailUrl, { 'x-v': '3', 'x-min-v': '1' });
        const detail = (json && json.data) || json;
        const dists = (detail && detail.geography && Array.isArray(detail.geography.distributors)) ? detail.geography.distributors : [];
        const nets = matchNetworks(dists);
        if (!nets.length) {
            skipped.push({ name: s.displayName || s.planId, reason: 'unmanaged distributor' });
            return;
        }
        for (const net of nets) {
            const res = parsePlan(detail, retailer, s.displayName, net);
            if (res.ok) parsed.push(res);
            else skipped.push({ name: `${s.displayName || s.planId} (${net.label})`, reason: res.reason });
        }
    });

    return { retailer, parsed, skipped, totalSummaries: summaries.length, candidateCount: candidates.length };
}

function diffPlans(oldMap, newEntries) {
    const newMap = new Map(newEntries.map((e) => [e.name, e.plan]));
    const added = [];
    const updated = [];
    const removed = [];
    for (const [name, plan] of newMap.entries()) {
        if (!oldMap[name]) added.push(name);
        else if (signatureWithoutAsAt(oldMap[name]) !== signatureWithoutAsAt(plan)) updated.push(name);
    }
    for (const name of Object.keys(oldMap)) {
        if (!newMap.has(name)) removed.push(name);
    }
    return { added: added.sort(), updated: updated.sort(), removed: removed.sort() };
}

function resolveStateCollisions(stateEntries, manualSet, state) {
    // Load constants to reuse Amber.planListLabel & planMatchesNetwork identically to the app.
    const constantsSource = fs.readFileSync(CONSTANTS_PATH, 'utf8');
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });

    const nets = NETWORK_MAP.filter((n) => n.state === state);
    const dropped = [];
    const kept = stateEntries.slice();

    for (const net of nets) {
        const manualForNet = Array.from(manualSet).filter((n) => ctx.Amber.planMatchesNetwork(n, {}, net.label));
        const managedForNet = kept.filter((e) => e.networkKey === net.key);

        // Drop any CDR plan whose label collides with a manual benchmark/plan label.
        const toDrop = new Set();
        for (const e of managedForNet) {
            const label = ctx.Amber.planListLabel(e.name, net.label);
            for (const m of manualForNet) {
                const mLabel = ctx.Amber.planListLabel(m, net.label);
                if (label === mLabel || label.includes(mLabel) || mLabel.includes(label)) {
                    toDrop.add(e.name);
                    dropped.push(`${state}/${net.label}: "${e.name}" collided with manual "${m}"`);
                    break;
                }
            }
        }
        // Among remaining CDR plans on the same network, if one label is a strict substring of another,
        // keep the exact/shorter base name and drop the longer promotional variant (preferring Flat/TOU pair).
        const active = managedForNet.filter((e) => !toDrop.has(e.name)).sort((a, b) => {
            const la = ctx.Amber.planListLabel(a.name, net.label);
            const lb = ctx.Amber.planListLabel(b.name, net.label);
            return la.length - lb.length || a.name.localeCompare(b.name);
        });
        for (let i = 0; i < active.length; i++) {
            if (toDrop.has(active[i].name)) continue;
            const la = ctx.Amber.planListLabel(active[i].name, net.label);
            for (let j = i + 1; j < active.length; j++) {
                if (toDrop.has(active[j].name)) continue;
                const lb = ctx.Amber.planListLabel(active[j].name, net.label);
                if (la === lb || lb.includes(la)) {
                    toDrop.add(active[j].name);
                    dropped.push(`${state}/${net.label}: "${active[j].name}" collided with "${active[i].name}"`);
                }
            }
        }

        for (let i = kept.length - 1; i >= 0; i--) {
            if (toDrop.has(kept[i].name)) kept.splice(i, 1);
        }
    }

    if (dropped.length) {
        console.log(`Collision guard dropped ${dropped.length} plan(s):`);
        dropped.forEach((d) => console.log(`  - ${d}`));
    }
    return kept;
}

function extractCurrentStatePlans(templatesSource, constantsSource, state) {
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
    vm.runInContext(templatesSource, ctx, { filename: 'js/templates.js' });
    return (ctx.Amber.supplierTemplates && ctx.Amber.supplierTemplates[state]) || {};
}

function parseArgs(argv) {
    const args = { dryRun: false, summaryFile: null, warningsFile: null };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--dry-run') args.dryRun = true;
        else if (argv[i] === '--summary-file' && argv[i + 1]) {
            args.summaryFile = argv[i + 1];
            i += 1;
        } else if (argv[i] === '--warnings-file' && argv[i + 1]) {
            args.warningsFile = argv[i + 1];
            i += 1;
        }
    }
    return args;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const templatesSource = fs.readFileSync(TEMPLATES_PATH, 'utf8');
    const constantsSource = fs.readFileSync(CONSTANTS_PATH, 'utf8');

    const manualByState = extractManualNamesByState(templatesSource, constantsSource);
    const oldManagedByState = extractManagedPlansByState(templatesSource, constantsSource);

    const allParsed = [];
    const failures = [];
    let totalSkipped = 0;

    for (const retailer of RETAILERS) {
        try {
            const res = await fetchRetailerPlans(retailer);
            totalSkipped += res.skipped.length;
            console.log(`${retailer.company}: ${res.parsed.length} parsed, ${res.skipped.length} skipped (of ${res.candidateCount} candidates / ${res.totalSummaries} listed)`);
            allParsed.push(...res.parsed);
        } catch (err) {
            console.error(`ERROR fetching ${retailer.company}: ${err.message}`);
            failures.push({ company: retailer.company, error: err.message });
        }
    }

    if (failures.length) {
        throw new Error(`Aborting update: ${failures.length} retailer(s) failed (${failures.map((f) => f.company).join(', ')})`);
    }

    const mergedAll = mergeVariants(allParsed);
    let nextSource = templatesSource;
    const summaryLines = [];
    let totalAdded = 0;
    let totalUpdated = 0;
    let totalRemoved = 0;
    let totalPlans = 0;

    for (const st of MANAGED_STATES) {
        const manualSet = manualByState[st] || new Set();
        const rawEntries = mergedAll.filter((e) => e.state === st && !manualSet.has(e.name));
        const entries = resolveStateCollisions(rawEntries, manualSet, st);

        const minReq = STATE_MIN_PLANS[st] || 1;
        if (entries.length < minReq) {
            throw new Error(`Safety guard: expected >= ${minReq} CDR plans for ${st}, got ${entries.length}`);
        }
        if (st === 'NSW') {
            const ausgrid = entries.filter((e) => e.networkKey === 'ausgrid');
            const aglAus = ausgrid.filter((e) => e.company === 'AGL');
            if (ausgrid.length < 20) throw new Error(`Safety guard: expected >= 20 Ausgrid CDR plans, got ${ausgrid.length}`);
            if (aglAus.length < 5) throw new Error(`Safety guard: expected >= 5 AGL Ausgrid CDR plans, got ${aglAus.length}`);
        }

        const blockText = formatPlansBlock(entries);
        nextSource = replaceStateManagedBlock(nextSource, st, blockText);

        const diff = diffPlans(oldManagedByState[st] || {}, entries);
        totalAdded += diff.added.length;
        totalUpdated += diff.updated.length;
        totalRemoved += diff.removed.length;
        totalPlans += entries.length;

        const extra = st === 'NSW'
            ? ` (${entries.filter((e) => e.networkKey === 'ausgrid').length} Ausgrid, ${entries.filter((e) => e.networkKey === 'ausgrid' && e.company === 'AGL').length} AGL Ausgrid)`
            : '';
        summaryLines.push(`${st}: ${entries.length} plans${extra} | +${diff.added.length} ~${diff.updated.length} -${diff.removed.length}`);
        if (diff.added.length) summaryLines.push(`  Added: ${diff.added.join(', ')}`);
        if (diff.updated.length) summaryLines.push(`  Updated: ${diff.updated.join(', ')}`);
        if (diff.removed.length) summaryLines.push(`  Removed: ${diff.removed.join(', ')}`);
    }

    const warnings = [];

    // Non-fatal best-effort regulated tariff refresh for NT (Jacana Energy).
    try {
        const ntHtml = await fetchText(NT_PRICING_URL);
        const ntRes = parseJacanaNtHtml(ntHtml);
        if (!ntRes.ok) {
            throw new Error(ntRes.reason);
        }
        const oldNt = extractCurrentStatePlans(templatesSource, constantsSource, 'NT');
        nextSource = replaceRegulatedStateBlock(nextSource, 'NT', formatPlansBlock(ntRes.entries));
        const ntDiff = diffPlans(oldNt, ntRes.entries);
        totalAdded += ntDiff.added.length;
        totalUpdated += ntDiff.updated.length;
        totalRemoved += ntDiff.removed.length;
        totalPlans += ntRes.entries.length;
        summaryLines.push(`NT: ${ntRes.entries.length} plans (regulated) | +${ntDiff.added.length} ~${ntDiff.updated.length} -${ntDiff.removed.length}`);
        if (ntDiff.added.length) summaryLines.push(`  Added: ${ntDiff.added.join(', ')}`);
        if (ntDiff.updated.length) summaryLines.push(`  Updated: ${ntDiff.updated.join(', ')}`);
        if (ntDiff.removed.length) summaryLines.push(`  Removed: ${ntDiff.removed.join(', ')}`);
    } catch (err) {
        const msg = `NT regulated tariff check failed (${NT_PRICING_URL}): ${err.message}`;
        console.warn(`WARNING: ${msg}`);
        warnings.push(msg);
        summaryLines.push('NT: skipped (kept existing templates)');
    }

    // Non-fatal best-effort regulated tariff refresh for WA (Synergy).
    try {
        const [a1Html, middayHtml, debsHtml] = await Promise.all([
            fetchText(WA_URLS.a1),
            fetchText(WA_URLS.midday),
            fetchText(WA_URLS.debs)
        ]);
        let evHtml = null;
        try {
            evHtml = await fetchText(WA_URLS.ev);
        } catch (evErr) {
            const msg = `WA Synergy EV Add On page fetch failed (${WA_URLS.ev}): ${evErr.message}`;
            console.warn(`WARNING: ${msg}`);
            warnings.push(msg);
        }
        const waRes = parseSynergyWaHtml({ a1Html, middayHtml, evHtml, debsHtml });
        if (!waRes.ok) {
            throw new Error(waRes.reason);
        }
        if (waRes.evWarning) {
            const msg = `${waRes.evWarning} (${WA_URLS.ev})`;
            console.warn(`WARNING: ${msg}`);
            warnings.push(msg);
        }
        const oldWa = extractCurrentStatePlans(templatesSource, constantsSource, 'WA');
        nextSource = replaceRegulatedStateBlock(nextSource, 'WA', formatPlansBlock(waRes.entries));
        const waDiff = diffPlans(oldWa, waRes.entries);
        totalAdded += waDiff.added.length;
        totalUpdated += waDiff.updated.length;
        totalRemoved += waDiff.removed.length;
        totalPlans += waRes.entries.length;
        summaryLines.push(`WA: ${waRes.entries.length} plans (regulated) | +${waDiff.added.length} ~${waDiff.updated.length} -${waDiff.removed.length}`);
        if (waDiff.added.length) summaryLines.push(`  Added: ${waDiff.added.join(', ')}`);
        if (waDiff.updated.length) summaryLines.push(`  Updated: ${waDiff.updated.join(', ')}`);
        if (waDiff.removed.length) summaryLines.push(`  Removed: ${waDiff.removed.join(', ')}`);
    } catch (err) {
        const oldWa = extractCurrentStatePlans(templatesSource, constantsSource, 'WA');
        const existing = oldWa['Synergy Home Plan A1 (Flat)'];
        try {
            const [pricingHtml, debsHtml] = await Promise.all([
                fetchText(WA_GOV_URLS.pricing),
                fetchText(WA_GOV_URLS.debs)
            ]);
            const gov = parseWaGovDriftHtml({ pricingHtml, debsHtml });
            if (!gov.ok) throw new Error(gov.reason);
            if (!existing) throw new Error('missing existing Synergy Home Plan A1 (Flat) template');

            const sameDate = existing.asAt === gov.asAt;
            const sameDaily = Math.abs(existing.daily - gov.daily) <= 0.02;
            const sameFlat = Math.abs(existing.flat - gov.flat) <= 0.01;
            const sameDebsOff = Math.abs(existing.feedIn - gov.debsOff) <= 0.01;
            const sameDebsPeak = Array.isArray(existing.feedInWindows) && existing.feedInWindows[0]
                && Math.abs(existing.feedInWindows[0].rate - gov.debsPeak) <= 0.01;

            if (sameDate && sameDaily && sameFlat && sameDebsOff && sameDebsPeak) {
                console.log(`WA: verified unchanged via wa.gov.au (as at ${gov.asAt}; synergy.net.au returned ${err.message})`);
                const count = Object.keys(oldWa).length;
                totalPlans += count;
                summaryLines.push(`WA: ${count} plans (verified unchanged via wa.gov.au as at ${gov.asAt}) | +0 ~0 -0`);
            } else {
                const msg = `WA regulated tariffs changed on wa.gov.au (as at ${gov.asAt}: A1 daily=${gov.daily}c, flat=${gov.flat}c, DEBS=${gov.debsPeak}c/${gov.debsOff}c vs templates.js as at ${existing.asAt}: daily=${existing.daily}c, flat=${existing.flat}c). Run "node scripts/update-plans.js" locally from an Australian IP to refresh Synergy A1, Midday Saver, EV Add On, and DEBS.`;
                console.warn(`WARNING: ${msg}`);
                warnings.push(msg);
                summaryLines.push('WA: drift detected via wa.gov.au (kept existing templates; issue alert queued)');
            }
        } catch (govErr) {
            const msg = `WA regulated tariff check failed (${WA_URLS.a1}, ${WA_URLS.midday}, ${WA_URLS.debs}): ${err.message}; wa.gov.au fallback failed (${WA_GOV_URLS.pricing}, ${WA_GOV_URLS.debs}): ${govErr.message}`;
            console.warn(`WARNING: ${msg}`);
            warnings.push(msg);
            summaryLines.push('WA: skipped (kept existing templates)');
        }
    }

    const validation = validateManagedPlans(nextSource, constantsSource);
    if (!validation.ok) {
        throw new Error(`Validation failed:\n${validation.errors.join('\n')}`);
    }

    const allStates = MANAGED_STATES.concat(REGULATED_STATES).sort();
    const header = `Australian electricity plans: ${totalPlans} across ${allStates.join(', ')} (+${totalAdded} ~${totalUpdated} -${totalRemoved})`;
    const summary = [header, ...summaryLines].join('\n');
    console.log(`\nSkipped unsupported variants: ${totalSkipped}`);
    console.log(summary);

    if (args.summaryFile) {
        fs.writeFileSync(args.summaryFile, summary + '\n', 'utf8');
    }
    if (args.warningsFile) {
        if (warnings.length) {
            fs.writeFileSync(args.warningsFile, warnings.join('\n') + '\n', 'utf8');
        } else if (fs.existsSync(args.warningsFile)) {
            fs.unlinkSync(args.warningsFile);
        }
    }

    const anyChanges = totalAdded || totalUpdated || totalRemoved;
    if (!args.dryRun && anyChanges) {
        fs.writeFileSync(TEMPLATES_PATH, nextSource, 'utf8');
        console.log(`\nWrote ${TEMPLATES_PATH}`);
    } else if (args.dryRun) {
        console.log('\nDry run — js/templates.js unchanged.');
    } else {
        console.log('\nNo plan changes — js/templates.js unchanged.');
    }
}

module.exports = {
    RETAILERS,
    MANAGED_STATES,
    REGULATED_STATES,
    NETWORK_MAP,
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
    formatPlansBlock,
    replaceStateManagedBlock,
    replaceRegulatedStateBlock,
    stripHtml,
    parseAusDate,
    parseJacanaNtHtml,
    parseSynergyWaHtml,
    parseWaGovDriftHtml,
    validateManagedPlans
};

if (require.main === module) {
    main().catch((err) => {
        console.error(err.message || err);
        process.exit(1);
    });
}
