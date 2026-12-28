const { test, expect } = require('@playwright/test');

function pad(n) { return String(n).padStart(2, '0'); }

// Full days of 30-minute Amber data: evening use (EV/house), midday solar exports, a battery export at 9pm.
function amberDay(dateStr) {
    const out = [];
    for (let i = 1; i <= 48; i++) {
        const h = Math.floor((i * 30) / 60);
        const m = (i * 30) % 60;
        const endDate = h === 24 ? new Date(Date.parse(dateStr + 'T00:00:00Z') + 86400000).toISOString().substring(0, 10) : dateStr;
        const nemTime = `${endDate}T${pad(h % 24)}:${pad(m)}:00+10:00`;
        const midday = h >= 9 && h < 14;
        const evening = h >= 17 && h < 20;
        out.push({ type: 'Usage', nemTime, date: dateStr, kwh: evening ? 2 : (midday ? 0.2 : 0.4), channelIdentifier: 'E1', quality: 'billable', perKwh: evening ? 45 : 18, duration: 30, channelType: 'general' });
        out.push({ type: 'Usage', nemTime, date: dateStr, kwh: midday ? 1.2 : (h === 20 ? 3 : 0), channelIdentifier: 'B1', quality: 'billable', perKwh: h === 20 ? -30 : -2, duration: 30, channelType: 'feedIn' });
    }
    return out;
}

test.describe('Battery re-scheduling estimate', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            const key = 'amber-compare-export-secure-key';
            const ob = (str) => btoa(str.split('').map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join(''));
            window.Amber = Object.assign(window.Amber || {}, { AUTO_COMPARE: false });
            localStorage.setItem('amberApiKey', ob('fake-api-key'));
        });
        await page.route('**/sites', (route) => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([{
                id: 'site123', nmi: '4102000000', network: 'Ausgrid', status: 'active',
                channels: [{ identifier: 'E1', type: 'general', tariff: 'EA116' }, { identifier: 'B1', type: 'feedIn', tariff: 'EA029' }]
            }])
        }));
        await page.route('**/usage*', (route) => {
            const url = new URL(route.request().url());
            const start = url.searchParams.get('startDate');
            const end = url.searchParams.get('endDate');
            let data = [];
            for (let d = start; d <= end; d = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().substring(0, 10)) {
                data = data.concat(amberDay(d));
            }
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
        });
        await page.goto('/');
    });

    test('ranks free-window plans as metered and re-scheduled', async ({ page }) => {
        await page.fill('#startDate', '2025-11-01');
        await page.fill('#endDate', '2025-11-30');
        await page.click('#fetchData');
        await page.waitForSelector('#resultsSection:not(.hidden)');
        // It has its own tab now; Compare points to it.
        await page.click('#freePowerPointer [data-go-tab="free"]');
        await expect(page.locator('#tab-free')).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#configSection')).toBeVisible();
        await page.waitForSelector('#batteryShiftSection:not(.hidden)');
        await expect(page.locator('#freePowerEmpty')).toBeHidden();
        const table = page.locator('#batteryShiftTable');
        await expect(table).toContainText('Solar Sharer Offer');
        const freeNames = await page.evaluate(() => {
            const nsw = Amber.supplierTemplates.NSW;
            return Object.keys(nsw)
                .filter((n) => /ausgrid/i.test(n) && n !== 'Solar Sharer Offer (Ausgrid, TOU)' && Amber.planHasFreeWindow(nsw[n]))
                .map((n) => Amber.planListLabel(n, 'Ausgrid').replace(/\s*\(TOU\)\s*$/, '').trim());
        });
        expect(freeNames.length).toBeGreaterThanOrEqual(2);
        await expect(table).toContainText(freeNames[0]);
        await expect(table).toContainText(freeNames[1]);
        await expect(table).toContainText('Move 20 kWh a day');
        await expect(table).toContainText('1 whole month');
        await expect(page.locator('#batteryShiftMonthly')).toContainText('Total');

        await page.selectOption('#shiftBudgetSelect', '30');
        await expect(page.locator('#shiftBudgetSelect')).toHaveValue('30');
        await page.selectOption('#shiftPlanSelect', 'Solar Sharer Offer (Ausgrid, TOU)');
        await expect(page.locator('#batteryShiftMonthly')).toContainText('Nov 2025');

        await page.fill('#shiftBudgets', '5, 15');
        await page.locator('#shiftBudgets').dispatchEvent('change');
        await expect(table).toContainText('Move 15 kWh a day');
        await expect(table).not.toContainText('Move 20 kWh a day');
    });

    test('free window, EV rate and capped feed-in survive the plan form', async ({ page }) => {
        await page.selectOption('#stateSelector', 'NSW');
        const richPlan = await page.evaluate(() => {
            const nsw = Amber.supplierTemplates.NSW;
            const match = Object.keys(nsw).find((n) => {
                const p = nsw[n];
                return /ausgrid/i.test(n) && p && p.tou && p.tou.free && p.tou.free.capKwh && p.tou.superOffpeak
                    && Array.isArray(p.feedInWindows) && p.feedInWindows[0] && p.feedInWindows[0].capKwh;
            });
            return match ? { name: match, cfg: nsw[match] } : null;
        });
        expect(richPlan).not.toBeNull();
        await page.selectOption('#planSelector', richPlan.name);
        if (await page.locator('#ratesDetails').isHidden()) await page.click('#ratesDetailsToggle');
        await expect(page.locator('#tou_free_cap')).toHaveValue(String(richPlan.cfg.tou.free.capKwh));
        await expect(page.locator('#tou_free_windows_container .tou-start').first()).toHaveValue(richPlan.cfg.tou.free.windows[0].start);
        await expect(page.locator('#tou_superOffpeak_rate')).toHaveValue(String(richPlan.cfg.tou.superOffpeak.rate));
        await expect(page.locator('#feedInWindowsContainer .tou-cap').first()).toHaveValue(String(richPlan.cfg.feedInWindows[0].capKwh));
        await expect(page.locator('#feedInWindowsContainer .tou-over-rate').first()).toHaveValue(String(richPlan.cfg.feedInWindows[0].overRate));

        await page.selectOption('#planSelector', 'Solar Sharer Offer (Ausgrid, TOU)');
        await expect(page.locator('#tou_free_cap')).toHaveValue('24');
        await expect(page.locator('#tou_peak_windows_container')).toContainText('Months: Jan, Feb, Mar, Jun, Jul, Aug, Nov, Dec');

        // A plan without a free window clears it.
        await page.selectOption('#planSelector', '2026-27 DMO (Ausgrid, TOU)');
        await expect(page.locator('#tou_free_windows_container .tou-window')).toHaveCount(0);
        await expect(page.locator('#tou_free_cap')).toHaveValue('');
    });
});
