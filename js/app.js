(function (root) {
    const Amber = root.Amber = root.Amber || {};
    const app = Amber.app;
    const state = app.state;
    const $ = app.$;

    /*
     * The page controller's top level, loaded last: tabs, the Start tab's welcome and account
     * fields, the dates bar and Download menu, the Compare run itself (fetchAndCompare reads the
     * cache, fetches what is missing, prices it and hands the result to app-results.js), and
     * init(), which starts the page. The rest of the controller is in the app-*.js files (listed
     * in app-core.js); they share `state` and call each other through Amber.app. Amber.appApi is
     * what planner-ui.js may use. See docs/ARCHITECTURE.md.
     */

    // ---------- Tabs ----------

    const TABS = ['setup', 'compare', 'check', 'bill', 'free', 'plan'];
    const ACTIVE_TAB_KEY = 'activeTab';

    function selectTab(name, opts) {
        if (Amber.hideTooltip) Amber.hideTooltip();
        if (Amber.hideHelp) Amber.hideHelp();
        const tab = TABS.indexOf(name) === -1 ? 'compare' : name;
        TABS.forEach((t) => {
            const on = t === tab;
            const button = $(`tab-${t}`);
            button.setAttribute('aria-selected', on ? 'true' : 'false');
            button.tabIndex = on ? 0 : -1;
            $(`panel-${t}`).classList.toggle('hidden', !on);
        });
        state.activeTab = tab;
        if (tab !== 'setup') state.resultsTab = tab;
        // On a narrow phone with a wide font the tab bar scrolls: keep the chosen tab in view.
        const list = $('mainTabs');
        if (list.scrollWidth > list.clientWidth + 1) {
            const b = $(`tab-${tab}`);
            list.scrollLeft = Math.max(0, Math.min(b.offsetLeft - (list.clientWidth - b.offsetWidth) / 2, list.scrollWidth - list.clientWidth));
        }
        try { localStorage.setItem(ACTIVE_TAB_KEY, tab); } catch (e) { /* ignore */ }
        if (opts && opts.focus) $(`tab-${tab}`).focus();
        // Charts drawn while their tab was hidden have no size until resized.
        [state.usageChart, state.dailyUsageChart].forEach((chart) => {
            if (chart) chart.resize();
        });
        app.syncScrollHints();
        if (tab === 'bill' && state.ready) app.ensureBillLoaded({ fromTab: true });
        if (tab === 'plan' && Amber.plannerUi) Amber.plannerUi.show();
        syncConnectedUi();
    }

    function initialTab() {
        let localSelected = false;
        try { localSelected = app.loadLocalSites().some((x) => x.id === localStorage.getItem('selectedSiteId')); } catch (e) { /* ignore */ }
        if (!$('apiKey').value.trim() && !localSelected) return 'setup';
        let saved = null;
        try { saved = localStorage.getItem(ACTIVE_TAB_KEY); } catch (e) { /* ignore */ }
        return TABS.indexOf(saved) !== -1 ? saved : 'compare';
    }

    // Connected = an Amber API key, or a household imported from meter readings.
    function isConnected() {
        return !!$('apiKey').value.trim() || app.loadLocalSites().length > 0;
    }

    /** Show the welcome until there's something to look at; then the dates bar and results tools on tabs that use them. */
    function syncConnectedUi() {
        const connected = isConnected();
        const usesDatesBar = state.activeTab === 'compare' || state.activeTab === 'check' || state.activeTab === 'free';
        $('welcomeCard').classList.toggle('hidden', connected);
        $('connectedCard').classList.toggle('hidden', !connected);
        $('configSection').classList.toggle('hidden', !connected || !usesDatesBar);
        $('resultTools').classList.toggle('hidden', !connected || !usesDatesBar);
        syncResultPlaceholders();
    }

    function syncResultPlaceholders() {
        const hasResults = !$('resultsSection').classList.contains('hidden');
        const connected = isConnected();
        if (!hasResults) $('freePowerEmpty').classList.add('hidden');
        document.querySelectorAll('[data-results-placeholder]').forEach((el) => {
            el.classList.toggle('hidden', hasResults);
            if (hasResults) return;
            el.innerHTML = connected
                ? 'Pick the dates at the top (or a quick pick) and press <strong>Compare costs</strong>. Your results will show here.'
                : 'Nothing to show yet. Start on the <button type="button" data-go-start class="text-indigo-600 font-medium hover:underline">Start</button> tab: connect your Amber account, or import meter readings if you\'re not with Amber yet.';
        });
        document.querySelectorAll('[data-jump-nav]').forEach((nav) => nav.classList.toggle('hidden', !hasResults));
        document.querySelectorAll('[data-jump]').forEach((link) => {
            const target = $(link.getAttribute('data-jump'));
            link.classList.toggle('hidden', !target || target.classList.contains('hidden'));
        });
    }

    function setupStartTab() {
        $('chooseAmber').addEventListener('click', () => {
            const card = $('setupSection');
            card.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => $('apiKey').focus({ preventScroll: true }), 300);
        });
        $('chooseCurious').addEventListener('click', () => {
            $('nem12Section').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        $('goCompare').addEventListener('click', () => selectTab('compare'));
        document.addEventListener('click', (e) => {
            if (!e.target.closest) return;
            if (e.target.closest('[data-go-start]')) selectTab('setup');
            // Links to another tab from inside a tab (for example Compare to Free?).
            const goTab = e.target.closest('[data-go-tab]');
            if (goTab) {
                selectTab(goTab.getAttribute('data-go-tab'));
                $('mainTabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            // Links to a section inside generated text (the nav buttons have their own handlers).
            const jump = e.target.closest('[data-jump]:not(.jump-link)');
            if (jump && $(jump.getAttribute('data-jump'))) $(jump.getAttribute('data-jump')).scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        const list = $('glossaryList');
        list.innerHTML = (Amber.GLOSSARY || []).map(([term, key]) => `<div><dt class="font-semibold text-gray-900">${Amber.escapeHTML(term)}</dt><dd class="text-gray-600">${Amber.escapeHTML(Amber.helpText(key))}</dd></div>`).join('');
    }

    function setupTabs() {
        const list = $('mainTabs');
        TABS.forEach((t) => {
            $(`tab-${t}`).addEventListener('click', () => selectTab(t));
        });
        list.addEventListener('keydown', (e) => {
            const i = TABS.indexOf(state.activeTab);
            let next = null;
            if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
            else if (e.key === 'ArrowLeft') next = TABS[(i + TABS.length - 1) % TABS.length];
            else if (e.key === 'Home') next = TABS[0];
            else if (e.key === 'End') next = TABS[TABS.length - 1];
            if (!next) return;
            e.preventDefault();
            selectTab(next, { focus: true });
        });
        document.querySelectorAll('[data-jump]').forEach((link) => {
            link.addEventListener('click', () => {
                const target = $(link.getAttribute('data-jump'));
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
        if (typeof MutationObserver === 'function') {
            const observer = new MutationObserver(syncResultPlaceholders);
            const watched = ['resultsSection'].concat(Array.from(document.querySelectorAll('[data-jump]')).map((l) => l.getAttribute('data-jump')));
            watched.forEach((id) => {
                if ($(id)) observer.observe($(id), { attributes: true, attributeFilter: ['class'] });
            });
        }
        syncResultPlaceholders();
        selectTab(initialTab());
    }

    // ---------- The Start tab's account fields ----------

    async function tryLoadSites(key) {
        if (!key || key.length < 8) return;
        if (state.sites.some((s) => !s.local) && state.sitesApiKey === key) return;
        try {
            const sites = await Amber.fetchSites(key);
            // Discard stale site list if the user edited or cleared the API key while fetching.
            if ($('apiKey').value.trim() !== key) return;
            app.populateSites(sites);
            state.sitesApiKey = key;
            app.updateCacheSummary();
        } catch (err) {
            /* ignore until Compare */
        }
    }

    function resetSitesIfKeyChanged(key) {
        if ((state.sitesApiKey && key !== state.sitesApiKey) || (activeFetchKey && key !== activeFetchKey)) {
            Amber.clearSitesCache();
            state.sitesApiKey = null;
            clearComparisonState();
            app.populateSites([]);
            app.updateCacheSummary();
        }
    }

    /** Wire up the API key and Amber's fixed charges on the Start tab. */
    function setupAccount() {
        // Amber's charges change the results straight away.
        app.AMBER_CHARGE_FIELDS.forEach((id) => {
            $(id).addEventListener('change', () => {
                app.saveAllSettings();
                if (state.cachedChannelData && state.lastFetchedStartDate && !state.fetching) recalculateAndShow(true);
                else app.renderBillCheck();
            });
        });
        $('rememberApiKey').addEventListener('change', () => {
            const key = $('apiKey').value.trim();
            if (key) Amber.setApiKey(key, $('rememberApiKey').checked);
            else if (!$('rememberApiKey').checked) Amber.clearApiKey();
        });
        let siteFetchTimer = null;
        $('apiKey').addEventListener('input', () => {
            resetSitesIfKeyChanged($('apiKey').value.trim());
            syncConnectedUi();
        });
        $('apiKey').addEventListener('blur', () => {
            const key = $('apiKey').value.trim();
            Amber.setApiKey(key, $('rememberApiKey').checked);
            resetSitesIfKeyChanged(key);
            clearTimeout(siteFetchTimer);
            siteFetchTimer = setTimeout(() => tryLoadSites(key), 200);
        });
    }

    // ---------- Date quick picks ----------

    function applyDatePreset(name) {
        if (state.fetching) return;
        const yesterday = Amber.localYesterday();
        const yStr = Amber.formatForInput(yesterday);
        let startStr;
        let endStr = yStr;
        if (name === '7d') {
            startStr = Amber.addDays(yStr, -6);
        } else if (name === 'thisMonth') {
            const first = new Date(yesterday.getFullYear(), yesterday.getMonth(), 1);
            startStr = Amber.formatForInput(first);
        } else if (name === 'lastMonth') {
            const first = new Date(yesterday.getFullYear(), yesterday.getMonth() - 1, 1);
            const last = new Date(yesterday.getFullYear(), yesterday.getMonth(), 0);
            startStr = Amber.formatForInput(first);
            endStr = Amber.formatForInput(last);
        } else if (name === '3m') {
            const first = new Date(yesterday.getFullYear(), yesterday.getMonth() - 3, 1);
            const last = new Date(yesterday.getFullYear(), yesterday.getMonth(), 0);
            startStr = Amber.formatForInput(first);
            endStr = Amber.formatForInput(last);
        } else if (name === '90d') {
            startStr = Amber.addDays(yStr, -89);
        } else if (name === '12m') {
            const first = new Date(yesterday.getFullYear(), yesterday.getMonth() - 12, 1);
            const last = new Date(yesterday.getFullYear(), yesterday.getMonth(), 0);
            startStr = Amber.formatForInput(first);
            endStr = Amber.formatForInput(last);
        } else {
            return;
        }
        $('startDate').value = startStr;
        $('endDate').value = endStr;
        Amber.storageSet('startDate', startStr);
        Amber.storageSet('endDate', endStr);
        return fetchAndCompare();
    }

    function defaultDateRange() {
        const yesterday = Amber.localYesterday();
        const first = new Date(yesterday.getFullYear(), yesterday.getMonth(), 1);
        return { start: Amber.formatForInput(first), end: Amber.formatForInput(yesterday) };
    }

    // ---------- The dates bar, GST switch and Download menu ----------

    function closeCsvMenu() {
        const csvMenu = $('csvDropdownMenu');
        if (!csvMenu) return;
        csvMenu.classList.add('hidden');
        $('downloadCsvButton').setAttribute('aria-expanded', 'false');
    }

    /** Wire up the dates bar, the GST switch and the Download menu (which shares its closing with the settings menu). */
    function setupResultTools() {
        $('datePresets').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-preset]');
            if (!btn) return;
            applyDatePreset(btn.getAttribute('data-preset'));
        });
        $('fetchData').addEventListener('click', fetchAndCompare);
        $('gstToggle').addEventListener('change', () => {
            if (state.lastResultDataPayload && !state.fetching) {
                app.displayResults(
                    state.lastResultDataPayload.channelTotals,
                    state.lastResultDataPayload.startDateStr,
                    state.lastResultDataPayload.endDateStr,
                    state.lastResultDataPayload.numDays,
                    state.lastResultDataPayload.demandTariffInfo,
                    state.lastResultDataPayload.otherDemandTariffInfo,
                    true
                );
            }
        });

        const csvMenu = $('csvDropdownMenu');
        $('downloadCsvButton').addEventListener('click', (event) => {
            event.stopPropagation();
            if ($('downloadCsvButton').disabled) return;
            app.closeSettingsMenu();
            const hidden = csvMenu.classList.toggle('hidden');
            $('downloadCsvButton').setAttribute('aria-expanded', hidden ? 'false' : 'true');
        });
        csvMenu.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const items = Array.from(csvMenu.querySelectorAll('[role="menuitem"]'));
            if (!items.length) return;
            event.preventDefault();
            const idx = items.indexOf(document.activeElement);
            const next = event.key === 'ArrowDown'
                ? (idx < 0 ? 0 : (idx + 1) % items.length)
                : (idx <= 0 ? items.length - 1 : idx - 1);
            items[next].focus();
        });
        window.addEventListener('click', (event) => {
            if (!csvMenu.contains(event.target) && !$('downloadCsvButton').contains(event.target)) closeCsvMenu();
            if (!$('settingsMenu').contains(event.target) && !$('settingsBtn').contains(event.target)) {
                $('settingsMenu').classList.add('hidden');
                $('settingsBtn').setAttribute('aria-expanded', 'false');
            }
        });
        // Escape closes whichever menu is open and hands the keyboard back to its button.
        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            if (!csvMenu.classList.contains('hidden')) {
                closeCsvMenu();
                $('downloadCsvButton').focus();
            }
            if (!$('settingsMenu').classList.contains('hidden')) {
                app.closeSettingsMenu();
                $('settingsBtn').focus();
            }
        });
        $('downloadFullIntervalCsv').addEventListener('click', (e) => {
            e.preventDefault();
            if (!state.cachedChannelData) return;
            Amber.generateFullIntervalCsv(state.cachedChannelData, state.lastFetchedStartDate, state.lastFetchedEndDate);
            closeCsvMenu();
        });
        $('downloadDailySummaryCsv').addEventListener('click', (e) => {
            e.preventDefault();
            Amber.generateDailySummariesCsv(state.dailySummaries, {
                amberRates: app.readAmberRates(),
                otherDailyCents: app.createPlanObjectFromForm().daily,
                startDate: state.lastFetchedStartDate,
                endDate: state.lastFetchedEndDate,
                gstInclusive: app.gstInclusive()
            });
            closeCsvMenu();
        });
        $('downloadResultsTableCsv').addEventListener('click', (e) => {
            e.preventDefault();
            const table = document.querySelector('#results-table-container table');
            if (!table) return;
            Amber.generateResultsTableCsv(table, state.lastFetchedStartDate, state.lastFetchedEndDate);
            closeCsvMenu();
        });
        if ($('downloadSummaryCardPng')) {
            $('downloadSummaryCardPng').addEventListener('click', (e) => {
                e.preventDefault();
                const p = state.lastResultDataPayload;
                if (!p) return;
                Amber.generateSummaryCardPng({
                    startDate: p.startDateStr,
                    endDate: p.endDateStr,
                    numDays: p.numDays,
                    planName: p.planName,
                    amberTotal: p.amberTotal,
                    otherTotal: p.otherTotal,
                    importKwh: p.importKwh,
                    exportKwh: p.exportKwh,
                    missingDays: p.missingDays,
                    dataDays: p.dataDays,
                    gstInclusive: p.gstInclusive
                });
                closeCsvMenu();
            });
        }
        if ($('copySummaryText')) {
            $('copySummaryText').addEventListener('click', async (e) => {
                e.preventDefault();
                const p = state.lastResultDataPayload;
                if (!p) return;
                const text = Amber.formatShareSummaryText({
                    startDate: p.startDateStr,
                    endDate: p.endDateStr,
                    numDays: p.numDays,
                    planName: p.planName,
                    amberTotal: p.amberTotal,
                    otherTotal: p.otherTotal,
                    importKwh: p.importKwh,
                    exportKwh: p.exportKwh,
                    missingDays: p.missingDays,
                    dataDays: p.dataDays,
                    gstInclusive: p.gstInclusive
                });
                closeCsvMenu();
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    try {
                        await navigator.clipboard.writeText(text);
                        app.showMessage('Copied plain-English summary to clipboard.', false);
                        return;
                    } catch { /* fallback to download */ }
                }
                Amber.downloadCSV(text, `amber_summary_${p.startDateStr}_to_${p.endDateStr}.txt`);
            });
        }

        ['whatIfEvKm', 'whatIfEvCharge', 'whatIfHotWater', 'whatIfHotWaterRun'].forEach((id) => {
            const el = $(id);
            if (!el) return;
            el.addEventListener('change', () => {
                if (state.cachedChannelData && state.lastFetchedStartDate && !state.fetching) {
                    state.monthly = null;
                    state.batteryShift = null;
                    recalculateAndShow(false);
                }
            });
        });

        root.addEventListener('resize', app.syncScrollHints);
    }

    // ---------- Compare ----------

    let fetchRun = 0;
    let activeFetchController = null;
    let activeFetchKey = null;

    function clearComparisonState(opts) {
        ++fetchRun;
        if (activeFetchController) {
            activeFetchController.abort();
            activeFetchController = null;
        }
        activeFetchKey = null;
        app.cancelPlanRecalc();
        if (state.fetching) setFetching(false);
        state.cachedChannelData = null;
        state.cachedAllChannelData = null;
        state.lastResultDataPayload = null;
        state.monthly = null;
        state.dailySummaries = {};
        state.demandInfoForTooltip = null;
        state.lastFetchedStartDate = null;
        state.lastFetchedEndDate = null;
        state.lastFetchTimestamp = null;
        state.lastFetchIncomplete = false;
        state.lastFetchedSiteId = null;
        state.amberCostBaseline = null;
        state.batteryShift = null;
        state.batteryDetect = null;
        if (!(opts && opts.keepBillData)) {
            app.cancelBillLoad();
            state.billData = null;
        }
        app.hideResults();
        $('calendar-container').innerHTML = '';
        app.updatePlanSavings();
        app.renderBillCheck();
    }

    function setFetching(isFetching) {
        state.fetching = isFetching;
        const btn = $('fetchData');
        btn.disabled = isFetching;
        btn.setAttribute('aria-busy', isFetching ? 'true' : 'false');
        btn.textContent = isFetching ? 'Comparing…' : 'Compare costs';
        document.querySelectorAll('#datePresets [data-preset]').forEach((b) => { b.disabled = isFetching; });
    }

    function readWhatIfOpts() {
        const rawEv = $('whatIfEvKm') ? parseFloat($('whatIfEvKm').value) : 0;
        return {
            evKm: Number.isFinite(rawEv) && rawEv > 0 ? rawEv : 0,
            evCharge: $('whatIfEvCharge') ? $('whatIfEvCharge').value : 'overnight',
            hotWater: $('whatIfHotWater') ? $('whatIfHotWater').value : '',
            hotWaterRun: $('whatIfHotWaterRun') ? $('whatIfHotWaterRun').value : 'solar'
        };
    }

    function resetWhatIf() {
        if ($('whatIfEvKm')) $('whatIfEvKm').value = '0';
        if ($('whatIfHotWater')) $('whatIfHotWater').value = '';
        if (state.cachedChannelData && state.lastFetchedStartDate && !state.fetching) {
            state.monthly = null;
            state.batteryShift = null;
            recalculateAndShow(false);
        }
    }

    async function recalculateAndShow(skipGraphs) {
        if (!state.cachedChannelData) return;
        const startDateStr = state.lastFetchedStartDate;
        const endDateStr = state.lastFetchedEndDate;
        const numDays = Amber.inclusiveDayCount(startDateStr, endDateStr);
        const planConfig = app.createPlanObjectFromForm();
        const rates = app.readAmberRates();
        Amber.applyWhatIfLoads(state.cachedChannelData, readWhatIfOpts(), app.currentStateCode());
        Amber.applyAmberFeedInSettlement(state.cachedChannelData, app.selectedSite(), numDays, { from: startDateStr, to: endDateStr });
        Amber.calculateOtherSupplierCosts(state.cachedChannelData, planConfig, app.currentStateCode());
        const otherDemand = Amber.calculateOtherDemandTariff(state.cachedChannelData, startDateStr, endDateStr, planConfig, app.currentStateCode());
        const demandTariffInfo = Amber.calculateDemandTariff(state.cachedChannelData, rates, { from: startDateStr, to: endDateStr });
        const { summaries, monthlyDemandInfo } = Amber.precalculateDailySummaries(
            state.cachedAllChannelData || state.cachedChannelData, planConfig, rates, app.currentStateCode()
        );
        state.dailySummaries = summaries;
        state.demandInfoForTooltip = monthlyDemandInfo;
        // Rebuild Month by month (and Free?) if cleared by a What-If change.
        if (!state.monthly) {
            const chList = Object.values(state.cachedChannelData);
            const allItems = chList.flatMap((c) => c.usageData || []);
            state.monthly = app.loadMonthlyData(chList, allItems, startDateStr, endDateStr);
        }
        await app.displayResults(state.cachedChannelData, startDateStr, endDateStr, numDays, demandTariffInfo, otherDemand, skipGraphs === true);
    }

    /**
     * A site's readings for from..to (inclusive dates): the saved days from the cache and the rest
     * from Amber, saving the final days that come back. An imported household only ever has its
     * saved days. progress({ processedDays, cachedDays, toFetch, chunks, completedChunks }) is told
     * how it is going. Used by Compare and by the bill check, which loads its own period.
     * Returns { items, cachedDays, localMissing, chunkErrors, failedRanges, cacheWriteFailed }.
     */
    async function loadReadings(site, apiKey, from, to, progress, signal) {
        const tell = progress || (() => {});
        const db = await Amber.openDb();
        const rangeDates = [];
        Amber.eachDateInclusive(new Date(from + 'T00:00:00'), new Date(to + 'T00:00:00'), (dateStr) => {
            rangeDates.push(dateStr);
        });
        const cache = await Amber.loadSiteCacheDates(db, site.id, rangeDates);
        const emptyCutoff = Amber.emptyDayCutoff();

        const items = [];
        const datesToFetch = [];
        let processedDays = 0;
        let cachedDays = 0;
        let localMissing = 0;
        rangeDates.forEach((dateStr) => {
            const cached = cache.byDate[dateStr];
            if (site.local) {
                if (cached && cached.length) {
                    items.push(...cached);
                    cachedDays++;
                } else {
                    localMissing++;
                }
                processedDays++;
                return;
            }
            if (Amber.cachedDayUsable(cached, dateStr, emptyCutoff)) {
                items.push(...cached);
                cachedDays++;
                processedDays++;
            } else {
                datesToFetch.push(dateStr);
            }
        });

        const fetchRanges = Amber.buildFetchRanges(datesToFetch);
        const chunkErrors = [];
        const failedRanges = [];
        let completedChunks = 0;
        const report = () => tell({ processedDays, cachedDays, toFetch: datesToFetch.length, chunks: fetchRanges.length, completedChunks });
        report();
        const cacheWrites = [];
        const chunkAbort = new AbortController();
        const onExtAbort = () => chunkAbort.abort();
        if (signal) {
            if (signal.aborted) chunkAbort.abort();
            else signal.addEventListener('abort', onExtAbort, { once: true });
        }
        let chunkResults;
        try {
            chunkResults = await Amber.mapPool(fetchRanges, Amber.FETCH_CONCURRENCY, async (range) => {
                if (chunkAbort.signal.aborted) return [];
                try {
                    const data = await Amber.fetchUsageRange(apiKey, site.id, range, chunkAbort.signal);
                    if (chunkAbort.signal.aborted) return [];
                    processedDays += Amber.inclusiveDayCount(range.start, range.end);
                    completedChunks++;
                    report();

                    const dailyData = {};
                    data.forEach((item) => {
                        const usageDateStr = Amber.usageDateStr(item);
                        if (!usageDateStr) return;
                        if (!dailyData[usageDateStr]) dailyData[usageDateStr] = [];
                        dailyData[usageDateStr].push(item);
                    });
                    // Cache final days, and remember old days Amber has no data for (never overwriting a non-empty cached day with []).
                    for (let d = range.start; d <= range.end; d = Amber.addDays(d, 1)) {
                        const dayItems = dailyData[d] || [];
                        const hadCached = cache.byDate[d] && cache.byDate[d].length > 0;
                        if (Amber.isCompleteDay(dayItems) || (!dayItems.length && !hadCached && d < emptyCutoff)) {
                            cacheWrites.push({ id: `${site.id}_${d}`, data: dayItems });
                        }
                    }
                    return data;
                } catch (err) {
                    if (err && (err.cancelled || (chunkAbort.signal.aborted && err.name === 'AbortError'))) return [];
                    chunkErrors.push(err.message);
                    failedRanges.push({ range, busy: !!(err.network || err.status === 429) });
                    if (err && (err.status === 401 || err.status === 403)) chunkAbort.abort();
                    return [];
                }
            }, chunkAbort.signal);
        } finally {
            if (signal) signal.removeEventListener('abort', onExtAbort);
        }
        // The readings are in hand either way: if the browser can't save them (its storage is
        // full, say), carry on and say they'll download again next time.
        let cacheWriteFailed = false;
        if (cacheWrites.length && !(signal && signal.aborted)) {
            try {
                await Amber.setUsageDataMany(db, cacheWrites);
            } catch (err) {
                console.error(err);
                cacheWriteFailed = true;
            }
        }
        (chunkResults || []).forEach((data) => { if (data) items.push(...data); });
        return { items, cachedDays, localMissing, chunkErrors, failedRanges, cacheWriteFailed };
    }

    async function fetchAndCompare() {
        if (state.fetching) return;
        app.saveCustomPlan();
        app.saveAllSettings();

        const apiKey = $('apiKey').value.trim();
        const startDateValue = $('startDate').value;
        const endDateValue = $('endDate').value;
        Amber.setApiKey(apiKey, $('rememberApiKey').checked);

        const chosen = app.selectedSite();
        const localMode = !!(chosen && chosen.local);
        if (!apiKey && !localMode) {
            app.hideResults();
            selectTab('setup');
            $('apiKey').focus();
            app.showMessage('First connect your Amber account (paste your API key below), or import meter readings if you are not with Amber yet.', true);
            return;
        }
        if (!startDateValue || !endDateValue) {
            app.showMessage('Please select a start and end date.', true);
            return;
        }
        if (endDateValue < startDateValue) {
            app.showMessage('End date cannot be before the start date.', true);
            return;
        }
        const yesterday = Amber.formatForInput(Amber.localYesterday());
        if (startDateValue > yesterday) {
            app.showMessage(`Start date cannot be after yesterday (${app.fmtDate(yesterday)}), because today's meter readings aren't final yet.`, true);
            return;
        }
        const clampedEnd = endDateValue > yesterday ? yesterday : endDateValue;
        if (clampedEnd !== endDateValue) $('endDate').value = clampedEnd;
        Amber.storageSet('startDate', startDateValue);
        Amber.storageSet('endDate', clampedEnd);
        if (state.activeTab === 'setup') selectTab(state.resultsTab || 'compare');
        app.hideResults();
        const numDays = Amber.inclusiveDayCount(startDateValue, clampedEnd);

        const run = ++fetchRun;
        const controller = new AbortController();
        activeFetchController = controller;
        activeFetchKey = localMode ? null : apiKey;
        setFetching(true);
        $('progressBar').style.width = '0%';

        try {
            let sites = state.sites;
            if (localMode) {
                // An estimated household: everything comes from its imported days, never the API.
            } else if (sites.some((s) => !s.local) && state.sitesApiKey === apiKey) {
                app.populateSites(sites);
            } else {
                app.showMessage('Fetching your site details...');
                await Amber.sleep(0);
                if (run !== fetchRun || $('apiKey').value.trim() !== apiKey) {
                    if (run === fetchRun) app.hideMessage();
                    return;
                }
                sites = await Amber.fetchSites(apiKey, controller.signal);
                if (run !== fetchRun || $('apiKey').value.trim() !== apiKey) {
                    if (run === fetchRun) app.hideMessage();
                    return;
                }
                app.populateSites(sites);
                state.sitesApiKey = apiKey;
            }
            const site = app.selectedSite();
            if (!site) throw new Error('No sites found for this API key.');
            const targetSiteId = site.id;
            if (state.currentSiteId !== targetSiteId) state.amberCostBaseline = null;
            state.currentSiteId = targetSiteId;
            const channels = [...(site.channels || [])];
            if (!channels.length) throw new Error('No channels found for this site.');

            const cacheFresh = state.cachedChannelData
                && !state.lastFetchIncomplete
                && state.lastFetchTimestamp
                && (Date.now() - state.lastFetchTimestamp < Amber.CACHE_FRESH_MS)
                && startDateValue === state.lastFetchedStartDate
                && clampedEnd === state.lastFetchedEndDate
                && state.lastFetchedSiteId === targetSiteId;

            if (cacheFresh) {
                app.hideMessage();
                await recalculateAndShow(false);
                return;
            }

            state.monthly = null;
            app.showMessage(`Site found: ${site.nmi || site.id}. Preparing to fetch usage data...`);
            await Amber.sleep(0);
            if (run !== fetchRun || (app.selectedSite() && app.selectedSite().id) !== targetSiteId) return;
            const loaded = await loadReadings(site, apiKey, startDateValue, clampedEnd, (p) => {
                if (run !== fetchRun) return;
                $('progressBar').style.width = `${Math.min(100, (p.processedDays / numDays) * 100)}%`;
                if (!p.chunks) return;
                const note = `${p.cachedDays} of ${numDays} days from cache; fetching ${p.toFetch} day(s) from Amber (${p.completedChunks}/${p.chunks} chunks)...`;
                if (p.completedChunks === 0) app.showMessage(note);
                else $('message').textContent = note;
            }, controller.signal);
            if (run !== fetchRun || (app.selectedSite() && app.selectedSite().id) !== targetSiteId) return;
            const selectedUsageData = loaded.items;
            const { chunkErrors, failedRanges, localMissing, cacheWriteFailed } = loaded;

            if (!selectedUsageData.length) {
                if (localMode) throw new Error(`No imported meter data for NMI ${site.nmi} in these dates. Its data covers ${app.fmtDate(site.firstDay || '')} – ${app.fmtDate(site.lastDay || '')}.`);
                const uniqueErrors = Array.from(new Set(chunkErrors));
                const detail = uniqueErrors.length ? uniqueErrors.slice(0, 2).join(' ') : 'No usage returned.';
                throw new Error(detail);
            }

            app.showMessage('Calculating costs...');
            await Amber.sleep(0);
            if (run !== fetchRun || (app.selectedSite() && app.selectedSite().id) !== targetSiteId) return;
            const channelTotalsSelectedPeriod = {};
            channels.forEach((c) => {
                channelTotalsSelectedPeriod[c.identifier] = Amber.emptyChannel(c);
            });

            Amber.processUsageData(selectedUsageData, channelTotalsSelectedPeriod, true);
            Object.values(channelTotalsSelectedPeriod).forEach((c) => c.usageData.sort((a, b) => a.nemTime.localeCompare(b.nemTime)));
            Amber.applyWhatIfLoads(channelTotalsSelectedPeriod, readWhatIfOpts(), app.currentStateCode());
            Amber.applyAmberFeedInSettlement(channelTotalsSelectedPeriod, site, numDays, { from: startDateValue, to: clampedEnd });

            const planConfig = app.createPlanObjectFromForm();
            const rates = app.readAmberRates();
            Amber.calculateOtherSupplierCosts(channelTotalsSelectedPeriod, planConfig, app.currentStateCode());
            const otherDemandInfo = Amber.calculateOtherDemandTariff(channelTotalsSelectedPeriod, startDateValue, clampedEnd, planConfig, app.currentStateCode());
            const demandTariffInfo = Amber.calculateDemandTariff(channelTotalsSelectedPeriod, rates, { from: startDateValue, to: clampedEnd });
            const { summaries, monthlyDemandInfo } = Amber.precalculateDailySummaries(channelTotalsSelectedPeriod, planConfig, rates, app.currentStateCode());

            state.lastFetchedStartDate = startDateValue;
            state.lastFetchedEndDate = clampedEnd;
            state.lastFetchedSiteId = targetSiteId;
            state.cachedChannelData = channelTotalsSelectedPeriod;
            state.cachedAllChannelData = channelTotalsSelectedPeriod;
            state.lastFetchIncomplete = chunkErrors.length > 0;
            state.lastFetchTimestamp = chunkErrors.length ? null : Date.now();
            state.dailySummaries = summaries;
            state.demandInfoForTooltip = monthlyDemandInfo;

            if (chunkErrors.length) {
                app.showMessage(failedChunksMessage(failedRanges, chunkErrors), true);
            } else if (localMode && localMissing) {
                app.showMessage(`${localMissing} of ${numDays} days have no imported meter data for NMI ${site.nmi}, so this comparison is incomplete. Fixed charges still cover the full selected period.`, true);
            } else if (cacheWriteFailed) {
                app.showMessage('Your results are below, but this browser couldn\'t save the meter readings (its storage may be full), so they will download again next time.', true);
            } else {
                app.hideMessage();
            }

            await app.displayResults(channelTotalsSelectedPeriod, startDateValue, clampedEnd, numDays, demandTariffInfo, otherDemandInfo, false);
            if (run !== fetchRun || (app.selectedSite() && app.selectedSite().id) !== targetSiteId) return;

            // Month by month loads after the main results so they appear first.
            try {
                await Amber.sleep(0);
                if (run !== fetchRun || (app.selectedSite() && app.selectedSite().id) !== targetSiteId) return;
                state.monthly = app.loadMonthlyData(channels, selectedUsageData, startDateValue, clampedEnd);
                app.renderMonthly();
            } catch (err) {
                console.error(err);
            }
        } catch (error) {
            if (run !== fetchRun) return;
            console.error(error);
            clearComparisonState({ keepBillData: true });
            app.showMessage(`Error: ${error.message}`, true);
        } finally {
            if (activeFetchController === controller) {
                activeFetchController = null;
                activeFetchKey = null;
            }
            if (run === fetchRun) {
                setFetching(false);
                app.renderBillCheck();
            }
        }
    }

    function failedChunksMessage(failedRanges, chunkErrors) {
        const ranges = failedRanges.map((f) => f.range).sort((a, b) => a.start.localeCompare(b.start));
        const days = ranges.reduce((n, r) => n + Amber.inclusiveDayCount(r.start, r.end), 0);
        const fmtDay = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
        const spans = ranges.map((r) => (r.start === r.end ? fmtDay(r.start) : `${fmtDay(r.start)}–${fmtDay(r.end)}`)).join(', ');
        const reason = failedRanges.some((f) => f.busy)
            ? 'Amber didn\'t respond, usually because of its limit of 50 requests per 5 minutes (shared with anything else using your Amber account).'
            : chunkErrors[0];
        return `Couldn't load ${days} day(s): ${spans}. ${reason} Totals below leave those days out. Loaded days are cached, so click Compare again in a few minutes to fill the gaps.`;
    }

    // ---------- Start-up ----------

    function clearRetiredStatsStorage() {
        // v1.19 kept Tesla uploads and overnight settings here; v1.20 removed that section.
        try {
            localStorage.removeItem('teslaHomeLoad');
            localStorage.removeItem('nightStatsSettings');
        } catch (e) { /* ignore */ }
    }

    function init() {
        Amber.registerChartPlugins();
        app.mergeCustomPlans();
        const versionLabel = `Amber Compare & Export v${Amber.APP_VERSION}`;
        document.title = versionLabel;

        const storedKey = Amber.getApiKey();
        $('apiKey').value = storedKey.key;
        $('rememberApiKey').checked = storedKey.remember;
        try { localStorage.removeItem('configHidden'); } catch (e) { /* retired */ }
        setupTabs();
        setupStartTab();

        const yesterday = Amber.formatForInput(Amber.localYesterday());
        $('startDate').setAttribute('max', yesterday);
        $('endDate').setAttribute('max', yesterday);
        const savedStart = Amber.storageGet('startDate');
        const savedEnd = Amber.storageGet('endDate');
        const clampedSavedEnd = savedEnd && savedEnd > yesterday ? yesterday : savedEnd;
        if (savedStart && clampedSavedEnd && savedStart <= yesterday && savedStart <= clampedSavedEnd) {
            $('startDate').value = savedStart;
            $('endDate').value = clampedSavedEnd;
        } else {
            const range = defaultDateRange();
            $('startDate').value = range.start;
            $('endDate').value = range.end;
        }

        Object.keys(state.templates).forEach((stateCode) => {
            const option = document.createElement('option');
            option.value = stateCode;
            option.textContent = stateCode;
            $('stateSelector').appendChild(option);
        });
        app.loadAllSettings();
        app.loadShiftSettings();
        clearRetiredStatsStorage();
        app.setupImports();
        app.setupBillCheck();
        app.setupPlanForm();
        app.setupFreeTab();
        setupAccount();
        setupResultTools();
        app.setupSettingsMenu();

        const savedSiteId = Amber.storageGet('selectedSiteId');
        const savedIsLocal = app.loadLocalSites().some((s) => s.id === savedSiteId);
        const pendingAmberSite = !!(storedKey.key && !savedIsLocal);
        app.populateSites([], { deferLocalFallback: pendingAmberSite });
        syncConnectedUi();
        if (storedKey.key) tryLoadSites(storedKey.key);
        state.ready = true;
        const localSelected = !pendingAmberSite && !!(app.selectedSite() && app.selectedSite().local);
        // With a saved key, open on this month's figures (or the saved bill's period on Bill Check).
        if (localSelected && Amber.AUTO_COMPARE) {
            const site = app.selectedSite();
            const days = [];
            for (let d = site.firstDay; d && d <= site.lastDay; d = Amber.addDays(d, 1)) days.push(d);
            const span = Amber.wholeMonthSpan(days);
            if (site.firstDay) {
                $('startDate').value = span ? span.start : site.firstDay;
                $('endDate').value = span ? span.end : site.lastDay;
            }
            fetchAndCompare();
        } else if (storedKey.key && Amber.AUTO_COMPARE) {
            const p = applyDatePreset('thisMonth');
            if (state.activeTab === 'bill') {
                Promise.resolve(p).then(() => { if (state.activeTab === 'bill') app.ensureBillLoaded({ fromTab: true }); });
            }
        }
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !navigator.webdriver && /^https?:$/.test(root.location && root.location.protocol || '')) {
            // The version in the URL names sw.js's cache, so a release clears the old one without editing sw.js.
            navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(Amber.APP_VERSION)}`).catch(() => {});
        }
    }

    // What the other app-*.js files use from this one.
    Object.assign(app, {
        selectTab, syncConnectedUi, clearComparisonState, recalculateAndShow, loadReadings, fetchAndCompare,
        failedChunksMessage, closeCsvMenu, readWhatIfOpts, resetWhatIf
    });

    // What the Solar & battery tab (planner-ui.js) reads from the rest of the app.
    Amber.appApi = {
        selectedSite: app.selectedSite,
        currentStateCode: app.currentStateCode,
        readAmberRates: app.readAmberRates,
        templates: () => state.templates,
        selectedPlanName: () => $('planSelector').value,
        selectTab
    };

    // Every file is loaded by now, so everything on Amber.app is in place before init runs.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
