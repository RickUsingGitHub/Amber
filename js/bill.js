(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Amber bills: the text of a PDF (pdf.js, loaded on demand) or a text file is read into the bill
     * period, Amber's fixed rates (connection, subscription, demand) and the line items
     * (parseAmberBillText, parseBillCheck). compareBill then checks each line against the meter
     * data for the same period. Used by the Bill? tab, and on Start to fill Amber's fixed charges.
     * Layout-dependent: if a bill can't be read, the caller shows the text that was read.
     */

    function roundCents(n) {
        if (!Number.isFinite(n)) return null;
        return Math.round(n * 1000) / 1000;
    }

    function toNumber(str) {
        if (str == null) return null;
        const n = parseFloat(String(str).replace(/,/g, ''));
        return Number.isFinite(n) ? n : null;
    }

    Amber.normalizeBillText = function (raw) {
        // Amber's bill font maps brackets and dashes to private-use glyphs
        // (\ue081/\ue082 ≈ "(" ")", \ue088/\ue089 ≈ "-"), so restore them before stripping.
        return String(raw || '')
            .replace(/\u00a0/g, ' ')
            .replace(/[\ue081]/g, '(')
            .replace(/[\ue082]/g, ')')
            .replace(/[–—−‒‐‑―\ue088\ue089]/g, '-')
            .replace(/[\ue000-\uf8ff]/g, ' ')
            .replace(/¢/g, 'c')
            .replace(/[^\x20-\x7E\n]/g, ' ')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{2,}/g, '\n')
            .trim();
    };

    Amber.billRatesAreExGst = function (text) {
        return /\(\s*excl(?:uding)?\s*GST/i.test(text)
            || /Totals\s*\(\s*excl/i.test(text)
            || (/GST\s*-?\s*10%\s+-?\$/i.test(text) && /CHARGES TOTAL/i.test(text));
    };

    function isoDayCount(start, end) {
        if (!start || !end) return null;
        const a = Date.parse(`${start}T00:00:00Z`);
        const b = Date.parse(`${end}T00:00:00Z`);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
        return Math.round((b - a) / 86400000) + 1;
    }

    Amber.inferBillDays = function (text, fileName) {
        const period = text.match(/Billing Period:\s*(\d+)\s*days/i);
        if (period) return parseInt(period[1], 10);
        const supply = text.match(/Network Daily Supply Charges\s+(\d+)\s*days/i);
        if (supply) return parseInt(supply[1], 10);
        const parsedPeriod = Amber.parseBillPeriod(text, fileName);
        if (parsedPeriod && parsedPeriod.start && parsedPeriod.end) {
            const count = isoDayCount(parsedPeriod.start, parsedPeriod.end);
            if (count) return count;
        }
        const anyDays = text.match(/\b(\d{1,3})\s+days\b/i);
        if (anyDays) return parseInt(anyDays[1], 10);
        return null;
    };

    function dollarsToIncGstCents(dollars, exGst) {
        if (!Number.isFinite(dollars)) return null;
        return roundCents(dollars * (exGst ? 1.1 : 1) * 100);
    }

    function lastMatch(re, text) {
        let last = null;
        let m;
        while ((m = re.exec(text))) last = m;
        return last;
    }

    Amber.parseConnectionDollarsPerDay = function (text) {
        // Prefer the NETWORK DAILY SUPPLY CHARGES table so controlled-load daily charges are
        // included and bills spanning 1 July pick the latest financial year's daily rates.
        const secStart = text.search(/NETWORK DAILY SUPPLY CHARGES/i);
        if (secStart >= 0) {
            const secEndRel = text.substring(secStart).search(/Daily Supply Totals|AMBER FEES|CHARGES TOTAL/i);
            const section = text.substring(secStart, secEndRel >= 0 ? secStart + secEndRel : secStart + 1200);
            const rowRe = /(\d{1,2}\s+[A-Za-z]{3,9}\s*-\s*\d{1,2}\s+[A-Za-z]{3,9})\s+(\d{1,3})\s+([\d.]+)\s*\$/gi;
            const bySpan = Object.create(null);
            const spanOrder = [];
            let m;
            while ((m = rowRe.exec(section))) {
                const spanKey = m[1].replace(/\s+/g, ' ').trim().toLowerCase();
                const rate = toNumber(m[3]);
                if (rate == null) continue;
                if (!bySpan[spanKey]) {
                    bySpan[spanKey] = 0;
                    spanOrder.push(spanKey);
                }
                bySpan[spanKey] += rate;
            }
            if (spanOrder.length) return bySpan[spanOrder[spanOrder.length - 1]];
        }
        const daily = lastMatch(/Network\s*-\s*Daily[\s\S]{0,90}?\b(\d{1,3})\s+([\d.]+)\s*\$/gi, text);
        const metering = lastMatch(/Metering Charge[\s\S]{0,90}?\b(\d{1,3})\s+([\d.]+)\s*\$/gi, text);
        if (daily && metering) {
            const a = toNumber(daily[2]);
            const b = toNumber(metering[2]);
            if (a != null && b != null) return a + b;
        }
        const summary = text.match(/Network Daily Supply Charges[\s\S]{0,80}?([\d.]+)\s*\$\s*\/\s*Day/i);
        if (summary) return toNumber(summary[1]);
        return null;
    };

    Amber.parseSubscriptionDollarsPerDay = function (text, days) {
        const detailed = lastMatch(/Amber Monthly Subscription[\s\S]{0,90}?\b(\d{1,3})\s+([\d.]+)\s*\$([\d.]+)/gi, text);
        if (detailed) {
            const rate = toNumber(detailed[2]);
            if (rate != null && rate < 20) return rate;
        }
        const perDay = text.match(/Amber Monthly Subscription[\s\S]{0,80}?([\d.]+)\s*\$\s*\/\s*day/i);
        if (perDay) return toNumber(perDay[1]);
        const costOnly = text.match(/Amber Monthly Subscription\s+\$([\d.]+)/i);
        if (costOnly && days) {
            const cost = toNumber(costOnly[1]);
            if (cost != null) return cost / days;
        }
        return null;
    };

    const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

    function spanDaysForYear(d1, mon1, d2, mon2, refYear) {
        const m1 = MONTHS[String(mon1 || '').substring(0, 3).toLowerCase()];
        const m2 = MONTHS[String(mon2 || '').substring(0, 3).toLowerCase()];
        if (!m1 || !m2) return null;
        const y2 = refYear || 2026;
        const y1 = m1 > m2 ? y2 - 1 : y2;
        const pad2 = (n) => String(n).padStart(2, '0');
        return isoDayCount(`${y1}-${pad2(m1)}-${pad2(+d1)}`, `${y2}-${pad2(m2)}-${pad2(+d2)}`);
    }

    function parseDemandRows(text, period) {
        const refYear = (period && period.end && parseInt(period.end.substring(0, 4), 10))
            || (period && period.start && parseInt(period.start.substring(0, 4), 10))
            || null;
        const re = /Network\s*-\s*Peak Demand(?:\s+(\d{1,2})\s+([A-Za-z]{3,9})\s*-\s*(\d{1,2})\s+([A-Za-z]{3,9}))?[\s\S]{0,80}?([\d.]+)\s*kW\s+([\d.]+)\s*\$\s*\/\s*kW\s*\/\s*Day\s*\$?\s*([\d,.]+)/gi;
        const rows = [];
        let m;
        while ((m = re.exec(text))) {
            const kw = toNumber(m[5]);
            const price = toNumber(m[6]);
            const cost = toNumber(m[7]);
            const rowDays = (m[1] && m[2] && m[3] && m[4]) ? spanDaysForYear(m[1], m[2], m[3], m[4], refYear) : null;
            if (price != null) rows.push({ kw, price, cost, rowDays });
        }
        return rows;
    }

    Amber.parseDemandDollarsPerKwDay = function (text, days, period) {
        const rows = parseDemandRows(text, period);
        if (!rows.length) return null;
        const row = rows[rows.length - 1];
        const useDays = row.rowDays || days;
        const { kw, price, cost } = row;
        if (kw && cost != null && useDays) {
            const asPeriod = Math.abs(kw * price - cost);
            const asDaily = Math.abs(kw * price * useDays - cost);
            if (asPeriod <= asDaily && asPeriod / Math.max(cost, 0.01) < 0.05) {
                return price / useDays;
            }
            if (asDaily / Math.max(cost, 0.01) < 0.05) return price;
        }
        if (useDays && price > 2) return price / useDays;
        return price;
    };

    /** "01/07/2026", "1/7/26", "1 Jul 2026", "01 July 2026" -> "2026-07-01". */
    function auDateToIso(s) {
        const str = String(s || '').trim();
        let m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
        let day;
        let month;
        let year;
        if (m) {
            day = +m[1]; month = +m[2]; year = +m[3];
        } else {
            m = str.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{2,4})$/);
            if (!m) return null;
            day = +m[1]; month = MONTHS[m[2].substring(0, 3).toLowerCase()]; year = +m[3];
        }
        if (year < 100) year += 2000;
        if (!month || month > 12 || day < 1 || day > 31) return null;
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    const DATE_RE = '(\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]{3,9}\\.?,?\\s+\\d{2,4})';

    /**
     * Billing period start/end. Tries, in order: a date range near "Billing Period", any date
     * range in the text, "01 Aug - 31 Aug 2026" (year on the end only), then the file name
     * (Amber names bills like 20260801-20260831.pdf).
     */
    Amber.parseBillPeriod = function (rawText, fileName) {
        const text = String(rawText || '').replace(/(\d)\s*\/\s*(?=\d)/g, '$1/');
        const range = new RegExp(`${DATE_RE}\\s*(?:-+|to)\\s*${DATE_RE}`, 'i');
        const yearEndRe = /(\d{1,2})\s+([A-Za-z]{3,9})\s*(?:-+|to)\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/i;
        const ok = (start, end) => start && end && end >= start ? { start, end } : null;
        // Two dates separated only by spaces (the dash may have been an unreadable glyph):
        // accept when 2–121 days apart.
        const spaced = new RegExp(`${DATE_RE}\\s+${DATE_RE}`, 'i');
        const plausible = (m) => {
            if (!m) return null;
            const r = ok(auDateToIso(m[1]), auDateToIso(m[2]));
            if (!r) return null;
            const days = isoDayCount(r.start, r.end);
            return days >= 2 && days <= 121 ? r : null;
        };
        const parseYearEnd = (str) => {
            const m = str.match(yearEndRe);
            if (!m) return null;
            const endIso = auDateToIso(`${m[3]} ${m[4]} ${m[5]}`);
            let startIso = auDateToIso(`${m[1]} ${m[2]} ${m[5]}`);
            if (startIso && endIso && startIso > endIso) startIso = auDateToIso(`${m[1]} ${m[2]} ${+m[5] - 1}`);
            const r = ok(startIso, endIso);
            const days = r && isoDayCount(r.start, r.end);
            return days >= 2 && days <= 121 ? r : null;
        };
        const labelled = (label) => {
            const at = text.match(new RegExp(`${label}[\\s\\S]{0,160}`, 'i'));
            return at ? (plausible(at[0].match(range)) || parseYearEnd(at[0]) || plausible(at[0].match(spaced))) : null;
        };
        let found = labelled('Time\\s*period') || labelled('Bill(?:ing)?\\s*Period')
            || plausible(text.match(range)) || parseYearEnd(text) || plausible(text.match(spaced));
        if (found) return found;

        const m = String(fileName || '').match(/(20\d{2})(\d{2})(\d{2})\D{0,3}(20\d{2})(\d{2})(\d{2})/);
        if (m) {
            found = ok(`${m[1]}-${m[2]}-${m[3]}`, `${m[4]}-${m[5]}-${m[6]}`);
            if (found) { found.fromFileName = true; return found; }
        }
        return { start: null, end: null };
    };

    function money(re, text) {
        const m = text.match(re);
        return m ? toNumber(m[1]) : null;
    }

    function signedMoney(re, text) {
        const m = text.match(re);
        if (!m) return null;
        const val = toNumber(m[3]);
        if (val == null) return null;
        return (m[1] || m[2]) ? -val : val;
    }

    /**
     * Bill line items for the bill check. Amounts are as printed on the bill (ex GST in the
     * charges summary); null when a line isn't found.
     */
    Amber.parseBillCheck = function (text, fileName) {
        const period = Amber.parseBillPeriod(text, fileName);
        const usage = text.match(/\bUsage\s+([\d,]+(?:\.\d+)?)\s*kWh\s+(-?[\d.]+)\s*\$\s*\/\s*kWh\s+(-)?\$\s*(-)?([\d,]+(?:\.\d+)?)/i);
        const demandRows = parseDemandRows(text, period);
        const demandKw = demandRows.length ? Math.max(...demandRows.map((r) => r.kw).filter((v) => v != null)) : null;
        const demandTotal = money(/Demand Totals\s*\(excl GST\):\s*\$\s*([\d,.]+)/i, text)
            ?? money(/Network Demand Charges\s+\$\s*([\d,.]+)/i, text)
            ?? (demandRows.length ? demandRows.reduce((s, r) => s + (r.cost || 0), 0) : null);
        const exportCredits = Amber.parseExportCredits(text);
        const feedIn = text.match(/(?:Feed[- ]?in|Solar Export(?:s)?|Export(?!\s+Charge)(?:ed)?(?: Energy)?|Credits?)[^\n$]{0,60}?([\d,]+(?:\.\d+)?)\s*kWh[^\n$]{0,60}?(?:(-)?[\d.]+\s*\$\s*\/\s*kWh\s+)?(-)?\s*\$\s*(-)?\s*\(?([\d,]+(?:\.\d+)?)\)?/i);
        const usageVal = usage ? toNumber(usage[5]) : null;
        const usageCost = usage ? (usageVal != null && (usage[3] || usage[4]) ? -usageVal : usageVal)
            : signedMoney(/Usage Totals\s*\(excl GST\):\s*(-)?\$\s*(-)?([\d,.]+)/i, text);
        let fallbackFeedInCredit = null;
        if (feedIn) {
            const v = toNumber(feedIn[5]);
            fallbackFeedInCredit = v != null ? (feedIn[2] ? -v : v) : null;
        }
        const check = {
            start: period.start,
            end: period.end,
            periodFromFileName: !!period.fromFileName,
            usageKwh: usage ? toNumber(usage[1]) : null,
            usageCost,
            demandKw: Number.isFinite(demandKw) ? demandKw : null,
            demandCost: demandTotal,
            supplyCost: money(/Daily Supply Totals\s*\(excl GST\):\s*\$\s*([\d,.]+)/i, text)
                ?? money(/Network Daily Supply Charges[^\n$]*\$\s*\/\s*Day\s+\$\s*([\d,.]+)/i, text),
            subscriptionCost: money(/Amber Fee Totals\s*\(excl GST\):\s*\$\s*([\d,.]+)/i, text)
                ?? money(/Amber Monthly Subscription\s+\$\s*([\d,.]+)/i, text),
            gst: signedMoney(/GST\s*-?\s*10%\s+(-)?\$\s*(-)?([\d,.]+)/i, text),
            otherCost: signedMoney(/Other Total\s*\(\s*excl GST\):?\s*(-)?\$\s*(-)?([\d,.]+)/i, text)
                ?? signedMoney(/Other Charges\s+(-)?\$\s*(-)?([\d,.]+)/i, text),
            voucherCredit: signedMoney(/Voucher[s]? & Concession Totals\s*\(\s*excl GST\):?\s*(-)?\$\s*(-)?([\d,.]+)/i, text)
                ?? signedMoney(/Vouchers & Concessions\s+(-)?\$\s*(-)?([\d,.]+)/i, text),
            chargesTotal: signedMoney(/CHARGES TOTAL\s+(-)?\$\s*(-)?([\d,.]+)/i, text),
            feedInKwh: exportCredits ? exportCredits.exportKwh : (feedIn ? toNumber(feedIn[1]) : null),
            feedInCredit: exportCredits ? exportCredits.credit : fallbackFeedInCredit,
            exportRewardKwh: exportCredits ? exportCredits.rewardKwh : null,
            exportRewardCredit: exportCredits ? exportCredits.rewardCredit : null,
            exportRows: exportCredits ? exportCredits.rows : null
        };
        const found = Object.keys(check).filter((k) => check[k] != null && !['start', 'end', 'exportRows', 'periodFromFileName', 'otherCost', 'voucherCredit'].includes(k));
        check.found = found;
        check.ok = !!(check.start && check.end && found.length >= 2);
        return check;
    };

    /**
     * "YOUR EXPORT CREDITS" table: rows like "Solar Exports 01 Aug - 31 Aug 44.39 kWh 0.1428 $6.34"
     * and "Export Reward Energy ... 1.25 kWh 0.0401 $0.05", then "Export Totals (excl GST): $6.39".
     * Export reward kWh (Ausgrid EA029 evening exports) are part of total exports, so exported
     * kWh come from the Solar Exports row; the credit is the section total.
     */
    Amber.parseExportCredits = function (text) {
        const start = text.search(/EXPORT CREDITS/i);
        if (start < 0) return null;
        const endRel = text.substring(start).search(/Export Totals/i);
        const section = text.substring(start, endRel >= 0 ? start + endRel + 60 : start + 1500);
        const rowRe = /([A-Za-z][A-Za-z /&.'-]*?)\s+\d{1,2}\s+[A-Za-z]{3,9}\s*-\s*\d{1,2}\s+[A-Za-z]{3,9}\s+([\d,]+(?:\.\d+)?)\s*kWh\s+(-?[\d.]+)\s+(-)?\$\s*(-)?([\d,]+(?:\.\d+)?)/gi;
        const rows = [];
        let m;
        while ((m = rowRe.exec(section))) {
            const val = toNumber(m[6]);
            const credit = val != null && (m[4] || m[5]) ? -val : val;
            rows.push({ label: m[1].replace(/^(Charge Description|Dates|Amount|Rate|Credit|\(\$\/kWh\)|\s)+/i, '').trim(), kwh: toNumber(m[2]), rate: toNumber(m[3]), credit });
        }
        if (!rows.length) return null;
        const rewardRows = rows.filter((r) => /reward/i.test(r.label));
        const mainRows = rows.filter((r) => !/reward/i.test(r.label));
        // Exported kWh: the credits summary "Solar Exports N kWh" line, else the sum of
        // non-reward rows (handles split-period / multi-register export tables).
        const summary = text.match(/Solar Exports\s+([\d,]+(?:\.\d+)?)\s*kWh/i);
        const total = signedMoney(/Export Totals\s*\(excl GST\):?\s*(-)?\$\s*(-)?([\d,.]+)/i, section);
        return {
            rows,
            exportKwh: summary ? toNumber(summary[1]) : (mainRows.length ? mainRows.reduce((s, r) => s + r.kwh, 0) : null),
            credit: total != null ? total : rows.reduce((s, r) => s + r.credit, 0),
            rewardKwh: rewardRows.length ? rewardRows.reduce((s, r) => s + r.kwh, 0) : null,
            rewardCredit: rewardRows.length ? rewardRows.reduce((s, r) => s + r.credit, 0) : null
        };
    };

    /**
     * Compare bill lines with meter-data totals (from Amber.periodTotals, GST-inclusive).
     * Bill charges are ex GST, so meter charges are divided by 1.1 to match.
     * Returns rows { key, label, unit, bill, meter, diff, ok } for lines present on the bill.
     */
    Amber.compareBill = function (check, totals) {
        const ex = (v) => v / 1.1;
        const rows = [];
        const add = (key, label, unit, bill, meter, tol) => {
            if (bill == null || meter == null || !Number.isFinite(meter)) return;
            const diff = meter - bill;
            rows.push({ key, label, unit, bill, meter, diff, ok: Math.abs(diff) <= tol(bill) });
        };
        const kwhTol = (b) => Math.max(1, Math.abs(b) * 0.01);
        const dollarTol = (b) => Math.max(0.5, Math.abs(b) * 0.01);
        add('usageKwh', 'Usage', 'kWh', check.usageKwh, totals.importKwh, kwhTol);
        add('usageCost', 'Usage charges', '$', check.usageCost, ex(totals.amberUsage), dollarTol);
        add('demandKw', 'Peak demand', 'kW', check.demandKw, totals.demandKw, () => 0.05);
        add('demandCost', 'Demand charges', '$', check.demandCost, ex(totals.amberDemand), dollarTol);
        add('supplyCost', 'Daily supply', '$', check.supplyCost, ex(totals.amberConnection), dollarTol);
        add('subscriptionCost', 'Amber subscription', '$', check.subscriptionCost, ex(totals.amberSubscription), dollarTol);
        // Other charges (e.g. card payment fee) aren't in meter data: take them from the bill.
        const other = (check.otherCost || 0) * 1.1;
        const charges = totals.amberCharges + other;
        add('gst', 'GST', '$', check.gst, charges - ex(charges), dollarTol);
        add('chargesTotal', 'Charges total (inc GST)', '$', check.chargesTotal, charges, dollarTol);
        add('feedInKwh', 'Solar exports', 'kWh', check.feedInKwh, totals.exportKwh, kwhTol);
        add('feedInCredit', 'Export credits', '$', check.feedInCredit, -totals.amberFeedIn, dollarTol);
        add('exportRewardKwh', 'Export reward (4–9 pm exports)', 'kWh', check.exportRewardKwh, totals.eveningExportKwh, (b) => Math.max(0.3, Math.abs(b) * 0.05));
        return rows;
    };

    Amber.parseAmberBillText = function (raw, fileName) {
        const text = Amber.normalizeBillText(raw);
        const check = Amber.parseBillCheck(text, fileName);
        const days = Amber.inferBillDays(text, fileName);
        const exGst = Amber.billRatesAreExGst(text);
        const connectionDay = Amber.parseConnectionDollarsPerDay(text);
        const subscriptionDay = Amber.parseSubscriptionDollarsPerDay(text, days);
        const demandDay = Amber.parseDemandDollarsPerKwDay(text, days, check);
        const found = [];
        const connectionCents = dollarsToIncGstCents(connectionDay, exGst);
        const subscriptionCents = dollarsToIncGstCents(subscriptionDay, exGst);
        const demandCents = dollarsToIncGstCents(demandDay, exGst);
        if (connectionCents != null) found.push('daily connection');
        if (subscriptionCents != null) found.push('subscription');
        if (demandCents != null) found.push('demand');
        return {
            check,
            days,
            exGst,
            connectionCents,
            subscriptionCents,
            demandCents,
            found,
            ok: found.length > 0
        };
    };

    Amber.extractPdfText = async function (buffer) {
        const pdfjsLib = root.pdfjsLib;
        if (!pdfjsLib) throw new Error('PDF reader is not loaded.');
        if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
        }
        const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
        const loading = pdfjsLib.getDocument({
            data,
            disableWorker: false,
            isEvalSupported: false,
            useSystemFonts: true
        });
        const doc = await loading.promise;
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            pages.push(content.items.map((item) => item.str).join(' '));
        }
        return pages.join('\n');
    };

    Amber.readBillFile = async function (file, loadPdfJs) {
        if (!file) throw new Error('No file selected.');
        const name = (file.name || '').toLowerCase();
        const type = file.type || '';
        if (type.indexOf('image/') === 0) {
            throw new Error('Images cannot be read here. Upload the PDF Amber emailed you, or type the rates from the charges page.');
        }
        const buffer = await file.arrayBuffer();
        if (type === 'application/pdf' || name.endsWith('.pdf')) {
            if (typeof loadPdfJs === 'function') await loadPdfJs();
            return Amber.extractPdfText(buffer);
        }
        const text = new TextDecoder('utf-8').decode(buffer);
        if (!text.trim()) throw new Error('That file looks empty.');
        return text;
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
