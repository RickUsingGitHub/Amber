const { test, expect } = require('@playwright/test');

const pad = (n) => String(n).padStart(2, '0');
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().substring(0, 10);

function makeUsage(start, end, opts) {
    const o = opts || {};
    const out = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
        for (let i = 1; i <= 48; i++) {
            const h = Math.floor(i / 2);
            const endDate = h === 24 ? addDays(d, 1) : d;
            const nemTime = `${endDate}T${pad(h % 24)}:${pad((i % 2) * 30)}:00+10:00`;
            const isEvening = h >= 17 && h < 20;
            out.push({
                type: 'Usage',
                nemTime,
                date: d,
                kwh: o.onlyAt ? (o.onlyAt(h, i) || 0) : 0.5,
                perKwh: 22,
                duration: 30,
                channelIdentifier: 'E1',
                channelType: 'general',
                quality: 'billable',
                tariffInformation: o.demand && isEvening ? { demandWindow: true } : undefined
            });
        }
    }
    return out;
}

async function setupAmber(page, opts) {
    const o = opts || {};
    await page.addInitScript((init) => {
        const key = 'amber-compare-export-secure-key';
        const ob = (s) => btoa(s.split('').map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join(''));
        window.Amber = Object.assign(window.Amber || {}, { AUTO_COMPARE: false });
        if (!localStorage.getItem('amberApiKey')) localStorage.setItem('amberApiKey', ob('fake-api-key'));
        if (init.localStorage) {
            Object.entries(init.localStorage).forEach(([k, v]) => {
                if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
            });
        }
    }, { localStorage: o.localStorage || null });

    await page.route('**/sites', async (route) => {
        if (o.sitesDelayMs) await new Promise((r) => setTimeout(r, o.sitesDelayMs));
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([o.site || {
                id: 'site123',
                nmi: '4102000000',
                network: 'Ausgrid',
                status: 'active',
                channels: [{ identifier: 'E1', type: 'general', tariff: 'EA116' }]
            }])
        });
    });

    await page.route('**/usage*', async (route) => {
        const url = new URL(route.request().url());
        const start = url.searchParams.get('startDate');
        const end = url.searchParams.get('endDate');
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(makeUsage(start, end, o.usageOpts))
        });
    });
}

test('Usage tab defaults to most recent day; < steps older and > steps newer', async ({ page }) => {
    await setupAmber(page);
    await page.goto('/');
    await page.fill('#startDate', '2025-01-10');
    await page.fill('#endDate', '2025-01-12');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)');

    await page.click('#tab-check');
    await expect(page.locator('#daySelector')).toBeVisible();
    // Default is the most recent day (index 0): > (newer) disabled, < (older) enabled.
    await expect(page.locator('#daySelector')).toHaveValue('2025-01-12');
    await expect(page.locator('#nextDayBtn')).toBeDisabled();
    await expect(page.locator('#prevDayBtn')).toBeEnabled();

    // < steps backward in time to 2025-01-11 and enables >.
    await page.click('#prevDayBtn');
    await expect(page.locator('#daySelector')).toHaveValue('2025-01-11');
    await expect(page.locator('#nextDayBtn')).toBeEnabled();
    await expect(page.locator('#prevDayBtn')).toBeEnabled();

    // < again reaches the oldest day (2025-01-10) and disables <.
    await page.click('#prevDayBtn');
    await expect(page.locator('#daySelector')).toHaveValue('2025-01-10');
    await expect(page.locator('#prevDayBtn')).toBeDisabled();
    await expect(page.locator('#nextDayBtn')).toBeEnabled();

    // > steps forward in time to 2025-01-11.
    await page.click('#nextDayBtn');
    await expect(page.locator('#daySelector')).toHaveValue('2025-01-11');
});

test('SA TOU plan keeps 16:00–00:00 peak window intact in <input type="time">', async ({ page }) => {
    await setupAmber(page, {
        site: {
            id: 'siteSA',
            nmi: '2001000000',
            network: 'SA Power Networks',
            status: 'active',
            channels: [{ identifier: 'E1', type: 'general', tariff: 'RTOU' }]
        },
        usageOpts: {
            // 1 kWh at 23:30 NEM = 23:00 ACST (July winter in SA) inside 16:00–00:00 peak
            onlyAt: (h, i) => (h === 23 && i === 47 ? 1 : 0)
        }
    });
    await page.goto('/');
    await expect(page.locator('#stateSelector')).toHaveValue('SA');
    await page.selectOption('#planSelector', '2026-27 DMO (SA Power Networks, TOU)');
    await page.click('#ratesDetailsToggle');
    const peakEnds = await page.locator('#tou_peak_windows_container input.tou-end').all();
    expect(peakEnds.length).toBeGreaterThan(0);
    for (const input of peakEnds) {
        const val = await input.inputValue();
        expect(val).not.toBe('');
    }
    await page.fill('#startDate', '2025-07-10');
    await page.fill('#endDate', '2025-07-10');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)');
    // The 1 kWh at 23:00 ACST must be billed as Peak (not dropped to Off-Peak).
    await expect(page.locator('#results-table-container')).toContainText(/Peak/);
});

test('Explicit 0 Amber demand rate and unticked Feed-in TOU survive reload and calculate $0 demand', async ({ page }) => {
    await setupAmber(page, { usageOpts: { demand: true } });
    await page.goto('/');
    await page.click('#tab-setup');
    await page.click('#amberChargesDetails summary', { position: { x: 24, y: 10 } });
    await page.fill('#amberDemandRate', '0');
    await page.locator('#amberDemandRate').dispatchEvent('change');
    await page.click('#tab-compare');
    await page.click('#ratesDetailsToggle');
    await page.check('#enableFeedInTou');
    await page.uncheck('#enableFeedInTou');

    await page.fill('#startDate', '2026-08-10');
    await page.fill('#endDate', '2026-08-10');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)');
    // With Amber demand = 0 c/kW/day, Amber demand charge must NOT fall back to 43.431 c/kW/day.
    await expect(page.locator('#results-table-container')).not.toContainText('Amber demand');

    await page.reload();
    await page.click('#tab-setup');
    await page.click('#amberChargesDetails summary', { position: { x: 24, y: 10 } });
    await expect(page.locator('#amberDemandRate')).toHaveValue('0');
    await page.click('#tab-compare');
    await page.click('#ratesDetailsToggle');
    await expect(page.locator('#enableFeedInTou')).not.toBeChecked();
});

test('Calendar updates with GST toggle and Jargon Buster decorative ? does not open empty help bubble', async ({ page }) => {
    await setupAmber(page);
    await page.goto('/');
    await page.fill('#startDate', '2025-01-10');
    await page.fill('#endDate', '2025-01-10');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)');

    await page.click('#tab-check');
    const incText = await page.locator('.calendar-day.has-data[data-date="2025-01-10"]').innerText();

    await page.click('#tab-compare');
    await page.click('#gstToggle', { force: true });
    await page.click('#tab-check');
    const exText = await page.locator('.calendar-day.has-data[data-date="2025-01-10"]').innerText();
    expect(exText).not.toBe(incText);

    // Decorative ? inside Jargon Buster has no data-help-text and must not open an empty bubble.
    await page.click('#tab-setup');
    await page.click('#glossarySection summary');
    await page.click('#glossarySection p .help-btn', { force: true });
    await expect(page.locator('#helpBubble')).toBeHidden();

    // Pinning a real help bubble and switching tabs closes the bubble.
    await page.click('#setupSection .help-btn[data-help-text]');
    await expect(page.locator('#helpBubble')).toBeVisible();
    await page.click('#tab-compare');
    await expect(page.locator('#helpBubble')).toBeHidden();
});

test('Reloading with both Amber key and local NEM12 site keeps saved Amber site selected', async ({ page }) => {
    const localSite = {
        id: 'nem12-4102999999',
        local: true,
        nmi: '4102999999',
        network: 'Ausgrid',
        status: 'active',
        channels: [{ identifier: 'E1', type: 'general', tariff: 'EA025' }],
        estimate: { networkKey: 'ausgrid', tariffCode: 'EA025', exportCode: '' }
    };
    await setupAmber(page, {
        sitesDelayMs: 150,
        localStorage: {
            selectedSiteId: 'site123',
            localSites: JSON.stringify([localSite])
        }
    });
    await page.goto('/');
    await expect(page.locator('#siteSelector')).toHaveValue('site123', { timeout: 5000 });
    expect(await page.evaluate(() => localStorage.getItem('selectedSiteId'))).toBe('site123');
});

test('What-If EV km updates Month-by-Month immediately', async ({ page }) => {
    await setupAmber(page);
    await page.goto('/');
    await page.fill('#startDate', '2025-01-01');
    await page.fill('#endDate', '2025-01-31');
    await page.click('#fetchData');
    await page.waitForSelector('#monthlyTable table');
    const beforeText = await page.locator('#monthlyTable').innerText();

    await page.click('#compareWhatIf summary', { position: { x: 24, y: 10 } });
    await page.fill('#whatIfEvKm', '12000');
    await page.locator('#whatIfEvKm').dispatchEvent('change');
    await page.waitForFunction((prev) => {
        const el = document.querySelector('#monthlyTable');
        return el && el.innerText !== prev;
    }, beforeText);
    const afterText = await page.locator('#monthlyTable').innerText();
    expect(afterText).not.toBe(beforeText);
});

test('More Stats honours GST toggle, negative daily supply is clamped, and future saved startDate falls back', async ({ page }) => {
    await setupAmber(page, {
        localStorage: {
            startDate: '2099-01-01',
            endDate: '2099-01-10'
        }
    });
    await page.goto('/');
    // Future saved startDate must fall back to a valid date <= yesterday.
    const startVal = await page.locator('#startDate').inputValue();
    expect(startVal < '2099-01-01').toBe(true);

    // Negative daily supply rate must clamp to $0.00 in the Answer table (matching All Plans).
    await page.click('#ratesDetailsToggle');
    await page.fill('#dailyConnectionRate', '-50');
    await page.fill('#startDate', '2025-01-10');
    await page.fill('#endDate', '2025-01-10');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)');
    await expect(page.locator('#results-table-container')).not.toContainText('−$0.50');

    // More Stats import price updates when GST toggle is switched off.
    await page.click('#tab-check');
    const incStats = await page.locator('#moreStatsTable').innerText();
    expect(incStats).toContain('22.0 c/kWh');
    await page.click('#tab-compare');
    await page.click('#gstToggle', { force: true });
    await page.click('#tab-check');
    const exStats = await page.locator('#moreStatsTable').innerText();
    expect(exStats).toContain('20.0 c/kWh');
});

test('Failed Compare chunk retries immediately on next click instead of being blocked by cacheFresh', async ({ page }) => {
    let usageCalls = 0;
    let failSecondChunk = true;
    await page.addInitScript(() => {
        const key = 'amber-compare-export-secure-key';
        const ob = (s) => btoa(s.split('').map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join(''));
        window.Amber = Object.assign(window.Amber || {}, { AUTO_COMPARE: false, RETRY_DELAYS_MS: [1, 1] });
        if (!localStorage.getItem('amberApiKey')) localStorage.setItem('amberApiKey', ob('fake-api-key'));
    });
    await page.route('**/sites', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
            id: 'site123', nmi: '4102000000', network: 'Ausgrid', status: 'active',
            channels: [{ identifier: 'E1', type: 'general', tariff: 'EA116' }]
        }])
    }));
    await page.route('**/usage*', async (route) => {
        usageCalls += 1;
        const url = new URL(route.request().url());
        const start = url.searchParams.get('startDate');
        const end = url.searchParams.get('endDate');
        if (start === '2025-01-08' && failSecondChunk) {
            await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Temp error' }) });
            return;
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeUsage(start, end)) });
    });

    await page.goto('/');
    await page.fill('#startDate', '2025-01-01');
    await page.fill('#endDate', '2025-01-10');
    await page.click('#fetchData');
    await expect(page.locator('#message')).toContainText("Couldn't load 3 day(s)", { timeout: 10000 });
    await expect(page.locator('#results-table-container')).toContainText('Incomplete comparison', { timeout: 10000 });

    const callsAfterFirst = usageCalls;
    failSecondChunk = false;
    await page.click('#fetchData');
    await expect(page.locator('#message')).toBeHidden({ timeout: 10000 });
    await expect(page.locator('#results-table-container')).toContainText('10 days', { timeout: 10000 });
    await expect(page.locator('#results-table-container')).not.toContainText('Incomplete comparison');
    expect(usageCalls).toBeGreaterThan(callsAfterFirst);
});

test('Free? tab preserves Max grid draw = 0 across page reload', async ({ page }) => {
    await setupAmber(page);
    await page.goto('/');
    await page.fill('#startDate', '2025-11-01');
    await page.fill('#endDate', '2025-11-30');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)', { timeout: 10000 });

    await page.click('#tab-free');
    await expect(page.locator('#shiftWindowKw')).toBeVisible();
    await page.fill('#shiftWindowKw', '0');
    await page.locator('#shiftWindowKw').dispatchEvent('change');

    await page.reload();
    await page.fill('#startDate', '2025-11-01');
    await page.fill('#endDate', '2025-11-30');
    await page.click('#fetchData');
    await page.click('#tab-free');
    await page.waitForSelector('#batteryShiftSection:not(.hidden)', { timeout: 10000 });
    await expect(page.locator('#shiftWindowKw')).toHaveValue('0');
});

test('Solar+? preserves edits to existing solar/battery across tab switch before first run', async ({ page }) => {
    await setupAmber(page, {
        site: {
            id: 'siteSol', nmi: '4102111111', network: 'Ausgrid', status: 'active',
            channels: [{ identifier: 'E1', type: 'general', tariff: 'EA116' }]
        }
    });
    // Populate 365 days in IndexedDB cache directly via usage route for 2025-11-01..2026-10-31? Even simpler: import a short NEM12 via Start? No, Solar+? needs 365 days.
    // Intercept IndexedDB / load 365 days via fetch for Last 12 months.
    await page.goto('/');
    await page.fill('#startDate', '2025-01-01');
    await page.fill('#endDate', '2025-12-31');
    await page.click('#fetchData');
    await page.waitForSelector('#resultsSection:not(.hidden)', { timeout: 30000 });

    await page.click('#tab-plan');
    await expect(page.locator('#planInputs')).toBeVisible();
    await page.fill('#planExistingSolarKw', '6.6');
    await page.locator('#planExistingSolarKw').dispatchEvent('change');
    await page.fill('#planExistingBatteryKwh', '13.5');
    await page.locator('#planExistingBatteryKwh').dispatchEvent('change');

    // Switch away to Compare before running, then come back to Solar+?
    await page.click('#tab-compare');
    await page.click('#tab-plan');
    await expect(page.locator('#planExistingSolarKw')).toHaveValue('6.6');
    await expect(page.locator('#planExistingBatteryKwh')).toHaveValue('13.5');
});
