'use strict';

/*
 * Refreshes the CDR-managed NSW Ausgrid electricity plans inside js/templates.js from the
 * AER Energy Made Easy Consumer Data Right (CDR) API. Leaves manual plans (DMO/VDO, Endeavour,
 * Essential Energy, other states, generic Solar Sharer Offer benchmarks, and non-CDR AGL plans)
 * untouched outside the BEGIN/END markers.
 *
 * Usage:
 *   node scripts/update-plans.js [--dry-run] [--summary-file <path>]
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const TEMPLATES_PATH = path.join(ROOT, 'js', 'templates.js');
const CONSTANTS_PATH = path.join(ROOT, 'js', 'constants.js');

const BEGIN_MARKER = '// BEGIN CDR-MANAGED AUSGRID PLANS (updated monthly by scripts/update-plans.js)';
const END_MARKER = '// END CDR-MANAGED AUSGRID PLANS';

const CDR_BASE = 'https://cdr.energymadeeasy.gov.au';
const FETCH_TIMEOUT_MS = 25000;
const DETAIL_CONCURRENCY = 6;
const MAX_RETRIES = 3;
const MAX_NAME_LEN = 46;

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
    { slug: 'gee-energy', company: 'GEE Energy' }
];

const EXCLUDE_NAME = /aff var|-obs-|affinity|3rd party|bp fuel|velocity|westpac|wholesale|wholesave|ezi market|set and forget|transitional|vpp|demand|evmax|easyev|move cust|retention|winback|staff|employee|friend|referral|new to |exclusive|special|campaign|qantas|bcna|movie perks|nrma|perks plus/i;
const AGL_EXCLUDE_NAME = /3rd party|bp fuel|velocity|westpac|new to agl|value saver/i;
const PROMO_DEDUP_RE = /bcna|qantas|nrma|perks|movie|partner|rewards|movers|solar boost/i;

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

function round2(n) {
    return Math.round(n * 100) / 100;
}

function round4(n) {
    return Math.round(n * 10000) / 10000;
}

function isHalfHour(hhmm) {
    return /^([01]\d|2[0-3]):(00|30)$/.test(hhmm);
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
    // Preserve canonical ordering (Mon..Sun).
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

function cleanName(rawName, company, rateType) {
    let s = String(rawName || '').trim();
    // Remove leading state/punctuation and repeated company/brand prefixes.
    s = s.replace(/^\s*NSW\s*[-–]?\s*/i, '');
    s = s.replace(/^[-–]+\s*/, '');
    const escCompany = company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`^${escCompany}\\s*[-–]?\\s*`, 'i'), '');
    if (company === 'EnergyAustralia') s = s.replace(/^Energy\s*Australia\s*[-–]?\s*/i, '');
    if (company === 'Engie') s = s.replace(/^(?:NSW\s*[-–]?\s*)?ENGIE\s*[-–]?\s*/i, '');
    if (company === 'GEE Energy') s = s.replace(/^GEE(?:\s+Energy)?\s*[-–]?\s*/i, '');
    if (company === 'Red Energy') s = s.replace(/^Red(?:\s+Energy)?\s*[-–]?\s*/i, '');
    if (company === 'Kogan') s = s.replace(/^Kogan(?:\s+Energy)?\s*[-–]?\s*/i, '');
    s = s.replace(/^[-–]+\s*/, '');

    // Strip parenthetical tariff/network annotations and trailing network/channel tags.
    s = s.replace(/\s*\((?:Ausgrid|Residential|Resi|Market|Standing|Elec|Electricity|Flexible Rate[^)]*|Two Rate[^)]*|Single Rate[^)]*|Bundled|CL\d?|CTL)[^)]*\)/gi, '');
    s = s.replace(/\s*[-–]\s*(?:Ausgrid|Endeavour|Essential|NSW|Residential|Resi|Online|Direct|Market|CL\d?|Controlled Load).*$/i, '');
    s = s.replace(/\s+NSW\s+Ausgrid(?:\s+Residential)?(?:\s+TOU)?\s*$/i, '');
    s = s.replace(/\s+Switched On\s+\d+(?:\.\d+)?!?$/i, '');
    s = s.replace(/\s*\b(?:Residential|Resi)\b\s*/gi, ' ');
    s = s.replace(/\s+\b(?:Ongoing|Direct|Online|TOU)\b$/i, '');
    s = s.replace(/\s*\(CL\d?\)\s*$/i, '');
    s = s.replace(/\s+\bCL[12]?\b$/i, '');
    s = s.replace(/\s*[-–+]+\s*$/, '');
    s = s.replace(/\s+/g, ' ').trim();

    if (company === 'AGL') {
        if (/^Standing(?:\s+Offer)?$/i.test(s)) s = 'Standing Offer';
        else if (/^Solar Sharer(?:\s+Offer)?$/i.test(s)) s = 'Solar Sharer';
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'EnergyAustralia') {
        if (/^Seniors(?:\s+Offer)?$/i.test(s)) s = 'NSW Seniors';
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'Red Energy') {
        if (/^Living Energy(?:\s+Saver)?$/i.test(s)) s = 'Living Energy Saver';
        else s = s.replace(/\s+Offer$/i, '');
    } else if (company === 'GloBird') {
        const upper = s.toUpperCase();
        const mapped = Object.keys(GLOBIRD_NAME_MAP).find((k) => upper === k || upper.startsWith(k + ' '));
        if (mapped) s = GLOBIRD_NAME_MAP[mapped] + s.slice(mapped.length);
        s = s.replace(/\s+Offer$/i, '');
    } else {
        s = s.replace(/\s+Offer$/i, '');
    }

    s = s.replace(/\s*[-–+]+\s*$/, '').replace(/^[-–]+\s*/, '').replace(/\s+/g, ' ').trim();
    if (!s) return null;

    const kind = rateType === 'tou' ? 'TOU' : 'Flat';
    const build = (mid) => `${company} ${mid} (Ausgrid, ${kind})`;
    let full = build(s);
    if (full.length > MAX_NAME_LEN) {
        const trimmed = s.replace(/\s+(?:Variable|Plan|Electricity|Elec)$/i, '').trim();
        if (trimmed) {
            s = trimmed;
            full = build(s);
        }
    }
    if (full.length > MAX_NAME_LEN) return null;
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

function parseFit(ec) {
    const fitArr = Array.isArray(ec.solarFeedInTariff) ? ec.solarFeedInTariff : [];
    const retailerFits = fitArr.filter((f) => f && String(f.payerType || '').toUpperCase() === 'RETAILER');
    if (!retailerFits.length) return { feedIn: 0, feedInWindows: null };

    // Red Energy EA029 two-way FiT: prefer standard singleTariff when timeVaryingTariffs is EA029/two-way/surplus.
    const standardSingle = retailerFits.filter((f) => f.singleTariff && (Array.isArray(f.singleTariff.rates) || f.singleTariff.amount != null));
    const nonEa029Varying = retailerFits.filter((f) => {
        if (!f.timeVaryingTariffs) return false;
        const meta = `${f.displayName || ''} ${f.description || ''}`;
        return !/EA029|two[- ]way|surplus/i.test(meta);
    });
    const hasEa029 = retailerFits.some((f) => f.timeVaryingTariffs && /EA029|two[- ]way|surplus/i.test(`${f.displayName || ''} ${f.description || ''}`));

    let activeFits;
    if (standardSingle.length && (hasEa029 || !nonEa029Varying.length)) {
        activeFits = [standardSingle[0]];
    } else if (nonEa029Varying.length) {
        activeFits = nonEa029Varying;
    } else {
        activeFits = retailerFits;
    }

    let baseFeedIn = null;
    const winGroups = new Map();

    for (const fit of activeFits) {
        const fitDesc = `${fit.displayName || ''} ${fit.description || ''}`;
        if (fit.singleTariff && (Array.isArray(fit.singleTariff.rates) || fit.singleTariff.amount != null)) {
            const st = fit.singleTariff;
            const rawRates = Array.isArray(st.rates) ? st.rates : [{ unitPrice: st.amount }];
            const tiers = sortFitTiers(rawRates);
            if (!tiers.length) continue;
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

        const tvList = Array.isArray(fit.timeVaryingTariffs)
            ? fit.timeVaryingTariffs
            : (fit.timeVaryingTariffs ? [fit.timeVaryingTariffs] : []);
        for (const band of tvList) {
            if (!band || typeof band !== 'object') continue;
            const bandDesc = `${band.displayName || ''} ${band.description || ''} ${fitDesc}`;
            const rawRates = Array.isArray(band.rates) ? band.rates : (band.amount != null ? [{ unitPrice: band.amount }] : []);
            const tiers = sortFitTiers(rawRates);
            if (!tiers.length) continue;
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

    const feedIn = baseFeedIn != null ? baseFeedIn : 0;
    const feedInWindows = [];

    for (const grp of winGroups.values()) {
        // Deduplicate identical (rate, vol) tiers.
        const uniq = [];
        for (const t of grp.tiers) {
            if (!uniq.some((u) => u.rate === t.rate && u.vol === t.vol)) uniq.push(t);
        }
        uniq.sort((a, b) => {
            const aCap = a.vol != null ? 0 : 1;
            const bCap = b.vol != null ? 0 : 1;
            return aCap - bCap;
        });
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
    // Group by (start, end, daysKey) and merge months sets; if all 12 months covered, omit months.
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

function parsePlan(detail, retailer, rawNameOverride) {
    if (!detail || typeof detail !== 'object') return { ok: false, reason: 'empty detail' };
    const ec = detail.electricityContract;
    if (!ec || typeof ec !== 'object') return { ok: false, reason: 'no electricityContract' };

    const cust = String(detail.customerType || 'RESIDENTIAL').toUpperCase();
    if (cust !== 'RESIDENTIAL') return { ok: false, reason: 'non-residential' };

    const rawName = rawNameOverride || detail.displayName || '';
    const isStanding = String(detail.type || '').toUpperCase() === 'STANDING';
    if (isStanding && !retailer.includeStanding) return { ok: false, reason: 'standing offer' };
    if (/\bbusiness\b/i.test(rawName)) return { ok: false, reason: 'business plan' };

    if (retailer.allPlans) {
        if (AGL_EXCLUDE_NAME.test(rawName)) return { ok: false, reason: 'excluded AGL variant' };
    } else if (EXCLUDE_NAME.test(rawName)) {
        return { ok: false, reason: 'excluded name' };
    }

    const dists = (detail.geography && Array.isArray(detail.geography.distributors)) ? detail.geography.distributors : [];
    if (!dists.some((d) => /ausgrid/i.test(String(d)))) return { ok: false, reason: 'not Ausgrid' };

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

        const name = cleanName(rawName, retailer.company, 'flat');
        if (!name) return { ok: false, reason: `name too long: ${rawName}` };

        const plan = {
            rateType: 'flat',
            daily,
            flat,
            feedIn: fit.feedIn,
            cl
        };
        if (fit.feedInWindows) {
            plan.clock = 'local';
            plan.feedInWindows = fit.feedInWindows;
        }
        plan.demand = { e: false };
        plan.asAt = asAt;
        return { ok: true, company: retailer.company, name, hasCl, clRates, plan };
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
        // Find this period's OFF_PEAK rate so seasonal PEAK entries billed at OFF_PEAK rate
        // (common on Ausgrid Apr-May & Sep-Oct periods) are collapsed instead of triggering
        // "multiple distinct peak rates".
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
                // Non-peak season billed at the same rate as off-peak; skip window.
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

    // Determine distinct positive rates to reject fake-TOU single-rate copies.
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

    // Off-peak and optional superOffpeak.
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

    // Peak & shoulder handling (including Origin Battery Charge: 1 peak + lower SHOULDER > 20c kept as shoulder).
    const activePeakRates = new Set(peakBands.map((b) => b.rate));
    const activeShoulderRates = new Set(shoulderBands.map((b) => b.rate));
    if (activePeakRates.size > 1) return { ok: false, reason: 'multiple distinct peak rates' };
    if (activeShoulderRates.size > 1) return { ok: false, reason: 'multiple distinct shoulder rates' };

    if (peakBands.length) {
        const peakWins = collapseSeasonalWindows(peakBands.flatMap((b) => b.wins));
        if (peakWins.length) {
            tou.peak = { rate: peakBands[0].rate, windows: peakWins };
        } else if (!baseOffpeak) {
            baseOffpeak = peakBands[0];
        }
    }

    if (shoulderBands.length) {
        const sRate = shoulderBands[0].rate;
        const sWins = collapseSeasonalWindows(shoulderBands.flatMap((b) => b.wins));
        if (sWins.length) {
            const isOriginShoulder = tou.peak && sRate > 20 && sRate < tou.peak.rate;
            if (isOriginShoulder || !baseOffpeak || sRate !== baseOffpeak.rate) {
                tou.shoulder = { rate: sRate, windows: sWins };
            }
        }
    }

    if (!baseOffpeak) {
        // Fallback: if no OFF_PEAK was labelled, take the lowest remaining windowed band as offpeak.
        const fallback = tou.shoulder || tou.peak;
        if (!fallback) return { ok: false, reason: 'no offpeak rate' };
        baseOffpeak = { rate: fallback.rate };
    }
    tou.offpeak = { rate: baseOffpeak.rate };

    // Ensure at least one active window band remains.
    if (!tou.free && !tou.superOffpeak && !tou.peak && !tou.shoulder) {
        return { ok: false, reason: 'no TOU windows' };
    }

    const name = cleanName(rawName, retailer.company, 'tou');
    if (!name) return { ok: false, reason: `name too long: ${rawName}` };

    const plan = {
        rateType: 'tou',
        daily,
        feedIn: fit.feedIn,
        cl,
        clock: 'local',
        tou
    };
    if (fit.feedInWindows) plan.feedInWindows = fit.feedInWindows;
    plan.demand = { e: false };
    plan.asAt = asAt;
    return { ok: true, company: retailer.company, name, hasCl, clRates, plan };
}

function signatureWithoutAsAt(plan) {
    const copy = Object.assign({}, plan);
    delete copy.asAt;
    return JSON.stringify(copy);
}

function mergeVariants(parsedPlans) {
    const groups = new Map();
    for (const item of parsedPlans) {
        if (!item || !item.ok) continue;
        const key = `${item.company}|${item.name}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    }

    const merged = [];
    for (const group of groups.values()) {
        const latestDate = group.reduce((max, x) => (x.plan.asAt > max ? x.plan.asAt : max), '');
        const latest = group.filter((x) => x.plan.asAt === latestDate);

        // Prefer non-CL variant's daily supply charge if present; otherwise lowest daily charge.
        // Sort deterministically so concurrent fetch order can never affect the chosen variant.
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

        // Deterministic CL1 selection: always minimum positive CL rate across latest variants (fallback all).
        const latestPosCl = latest.flatMap((x) => (Array.isArray(x.clRates) ? x.clRates : (x.plan.cl > 0 ? [x.plan.cl] : []))).filter((r) => r > 0);
        const allPosCl = group.flatMap((x) => (Array.isArray(x.clRates) ? x.clRates : (x.plan.cl > 0 ? [x.plan.cl] : []))).filter((r) => r > 0);
        const cl = latestPosCl.length ? Math.min(...latestPosCl) : (allPosCl.length ? Math.min(...allPosCl) : 0);

        const base = JSON.parse(JSON.stringify(dailySource[0].plan));
        base.daily = daily;
        base.cl = cl;
        merged.push({ company: dailySource[0].company, name: dailySource[0].name, plan: base });
    }

    // Deduplicate rate-identical plans within the same company, preferring non-promo names, then shorter/cleaner.
    const byCompanySig = new Map();
    for (const item of merged) {
        const sig = `${item.company}|${signatureWithoutAsAt(item.plan)}`;
        const prev = byCompanySig.get(sig);
        if (!prev) {
            byCompanySig.set(sig, item);
            continue;
        }
        const itemPromo = PROMO_DEDUP_RE.test(item.name) ? 1 : 0;
        const prevPromo = PROMO_DEDUP_RE.test(prev.name) ? 1 : 0;
        if (itemPromo < prevPromo
            || (itemPromo === prevPromo && item.name.length < prev.name.length)
            || (itemPromo === prevPromo && item.name.length === prev.name.length && item.name.localeCompare(prev.name) < 0)) {
            byCompanySig.set(sig, item);
        }
    }

    return Array.from(byCompanySig.values()).sort((a, b) => a.name.localeCompare(b.name));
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
        if (plan.feedInWindows && plan.feedInWindows.length) row.push(`clock: 'local'`);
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

function replaceManagedBlock(content, blockText) {
    const eol = content.includes('\r\n') ? '\r\n' : '\n';
    const beginIdx = content.indexOf(BEGIN_MARKER);
    const endIdx = content.indexOf(END_MARKER);
    if (beginIdx === -1 || endIdx === -1 || endIdx <= beginIdx) {
        throw new Error('Could not locate BEGIN/END CDR-MANAGED AUSGRID PLANS markers in js/templates.js');
    }
    const afterBegin = content.indexOf('\n', beginIdx);
    const beforeEndLine = content.lastIndexOf('\n', endIdx);
    if (afterBegin === -1 || beforeEndLine === -1 || beforeEndLine < afterBegin) {
        throw new Error('Malformed BEGIN/END markers in js/templates.js');
    }
    const normalizedBlock = blockText ? blockText.replace(/\r?\n/g, eol) + eol : '';
    return content.slice(0, afterBegin + 1) + normalizedBlock + content.slice(beforeEndLine + 1);
}

function extractManualAusgridNames(templatesSource, constantsSource) {
    const withoutManaged = replaceManagedBlock(templatesSource, '');
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
    vm.runInContext(withoutManaged, ctx, { filename: 'js/templates.js' });
    const nsw = (ctx.Amber.supplierTemplates && ctx.Amber.supplierTemplates.NSW) || {};
    return new Set(Object.keys(nsw).filter((n) => /ausgrid/i.test(n)));
}

function extractManagedAusgridPlans(templatesSource, constantsSource) {
    const beginIdx = templatesSource.indexOf(BEGIN_MARKER);
    const endIdx = templatesSource.indexOf(END_MARKER);
    if (beginIdx === -1 || endIdx === -1 || endIdx <= beginIdx) return {};
    const afterBegin = templatesSource.indexOf('\n', beginIdx);
    const beforeEndLine = templatesSource.lastIndexOf('\n', endIdx);
    const managedSnippet = templatesSource.slice(afterBegin + 1, beforeEndLine + 1).trim();
    if (!managedSnippet) return {};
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
    `, ctx, { filename: 'managed-ausgrid-plans' });
    return ctx.Amber.__managed || {};
}

function validateAusgridPlans(templatesSource, constantsSource) {
    const ctx = { Amber: {}, console };
    vm.createContext(ctx);
    vm.runInContext(constantsSource, ctx, { filename: 'js/constants.js' });
    vm.runInContext(templatesSource, ctx, { filename: 'js/templates.js' });
    const nsw = ctx.Amber.supplierTemplates && ctx.Amber.supplierTemplates.NSW;
    if (!nsw || typeof nsw !== 'object') throw new Error('Amber.supplierTemplates.NSW missing');

    const ausgridNames = Object.keys(nsw).filter((n) => /ausgrid/i.test(n));
    const errors = [];

    for (const name of ausgridNames) {
        if (name.length > MAX_NAME_LEN) {
            errors.push(`name exceeds ${MAX_NAME_LEN} chars (${name.length}): ${name}`);
        }
        const plan = nsw[name];
        if (plan.tou) {
            for (const band of Object.keys(plan.tou)) {
                const wins = (plan.tou[band] && plan.tou[band].windows) || [];
                for (const w of wins) {
                    if (w.end === '24:00' || w.start === '24:00') {
                        errors.push(`24:00 boundary in ${name} ${band}`);
                    }
                }
            }
        }
        if (Array.isArray(plan.feedInWindows)) {
            for (const w of plan.feedInWindows) {
                if (w.end === '24:00' || w.start === '24:00') {
                    errors.push(`24:00 boundary in ${name} feedInWindows`);
                }
            }
        }
    }

    const labels = ausgridNames.map((n) => ({ name: n, label: ctx.Amber.planListLabel(n, 'Ausgrid') }));
    for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
            const a = labels[i];
            const b = labels[j];
            if (a.label === b.label || a.label.includes(b.label) || b.label.includes(a.label)) {
                errors.push(`label collision: "${a.label}" vs "${b.label}"`);
            }
        }
    }

    return { ok: errors.length === 0, errors, count: ausgridNames.length };
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
        const type = String(s.type || '').toUpperCase();
        if (type === 'STANDING' && !retailer.includeStanding) return false;
        // Pre-filter on summary geography when present to avoid unnecessary detail fetches.
        if (s.geography && Array.isArray(s.geography.distributors) && s.geography.distributors.length) {
            if (!s.geography.distributors.some((d) => /ausgrid/i.test(String(d)))) return false;
        }
        const name = s.displayName || '';
        if (retailer.allPlans) {
            if (AGL_EXCLUDE_NAME.test(name)) return false;
        } else if (EXCLUDE_NAME.test(name)) {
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
        const res = parsePlan(detail, retailer, s.displayName);
        if (res.ok) parsed.push(res);
        else skipped.push({ name: s.displayName || s.planId, reason: res.reason });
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

function formatSummary(diff, totalPlans, aglCount) {
    const lines = [
        `NSW Ausgrid CDR plans: ${totalPlans} (${aglCount} AGL)`,
        `Added (${diff.added.length}): ${diff.added.length ? diff.added.join(', ') : 'none'}`,
        `Updated (${diff.updated.length}): ${diff.updated.length ? diff.updated.join(', ') : 'none'}`,
        `Removed (${diff.removed.length}): ${diff.removed.length ? diff.removed.join(', ') : 'none'}`
    ];
    return lines.join('\n');
}

function parseArgs(argv) {
    const args = { dryRun: false, summaryFile: null };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--dry-run') args.dryRun = true;
        else if (argv[i] === '--summary-file' && argv[i + 1]) {
            args.summaryFile = argv[i + 1];
            i += 1;
        }
    }
    return args;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const templatesSource = fs.readFileSync(TEMPLATES_PATH, 'utf8');
    const constantsSource = fs.readFileSync(CONSTANTS_PATH, 'utf8');

    const manualNames = extractManualAusgridNames(templatesSource, constantsSource);
    const oldManaged = extractManagedAusgridPlans(templatesSource, constantsSource);

    const allParsed = [];
    const failures = [];
    let totalSkipped = 0;

    for (const retailer of RETAILERS) {
        try {
            const res = await fetchRetailerPlans(retailer);
            totalSkipped += res.skipped.length;
            const ausgridCount = res.parsed.length;
            console.log(`${retailer.company}: ${ausgridCount} parsed, ${res.skipped.length} skipped (of ${res.candidateCount} candidates / ${res.totalSummaries} listed)`);
            allParsed.push(...res.parsed);
        } catch (err) {
            console.error(`ERROR fetching ${retailer.company}: ${err.message}`);
            failures.push({ company: retailer.company, error: err.message });
        }
    }

    if (failures.length) {
        throw new Error(`Aborting update: ${failures.length} retailer(s) failed (${failures.map((f) => f.company).join(', ')})`);
    }

    const merged = mergeVariants(allParsed).filter((e) => !manualNames.has(e.name));
    const aglCount = merged.filter((e) => e.company === 'AGL').length;
    if (merged.length < 20) {
        throw new Error(`Safety guard: expected >= 20 CDR Ausgrid plans, got ${merged.length}`);
    }
    if (aglCount < 5) {
        throw new Error(`Safety guard: expected >= 5 AGL CDR Ausgrid plans, got ${aglCount}`);
    }

    const blockText = formatPlansBlock(merged);
    const nextSource = replaceManagedBlock(templatesSource, blockText);
    const validation = validateAusgridPlans(nextSource, constantsSource);
    if (!validation.ok) {
        throw new Error(`Validation failed:\n${validation.errors.join('\n')}`);
    }

    const diff = diffPlans(oldManaged, merged);
    const summary = formatSummary(diff, merged.length, aglCount);
    console.log(`\nSkipped unsupported variants: ${totalSkipped}`);
    console.log(summary);

    if (args.summaryFile) {
        fs.writeFileSync(args.summaryFile, summary + '\n', 'utf8');
    }

    if (!args.dryRun && (diff.added.length || diff.updated.length || diff.removed.length)) {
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
    BEGIN_MARKER,
    END_MARKER,
    cleanName,
    normStart,
    normEnd,
    parseFit,
    parsePlan,
    mergeVariants,
    formatPlanEntry,
    formatPlansBlock,
    replaceManagedBlock,
    validateAusgridPlans
};

if (require.main === module) {
    main().catch((err) => {
        console.error(err.message || err);
        process.exit(1);
    });
}
