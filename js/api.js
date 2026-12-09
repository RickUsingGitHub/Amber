(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Amber API client (https://api.amber.com.au/v1): the site list, and usage for a date range
     * fetched in chunks of Amber.FETCH_CHUNK_DAYS, a few at a time (mapPool). Every request has a
     * timeout; 429s, server errors and network failures are retried after Amber.RETRY_DELAYS_MS.
     * The caller (app.js fetchAndCompare) caches what comes back (storage.js).
     */

    Amber.sleep = function (ms, signal) {
        if (signal && signal.aborted) return Promise.resolve();
        return new Promise((resolve) => {
            const onAbort = () => { clearTimeout(timer); resolve(); };
            const timer = setTimeout(() => {
                if (signal) signal.removeEventListener('abort', onAbort);
                resolve();
            }, ms);
            if (signal) signal.addEventListener('abort', onAbort, { once: true });
        });
    };

    Amber.mapPool = async function (items, limit, fn, signal) {
        const results = new Array(items.length);
        let next = 0;
        let failed = false;
        async function worker() {
            while (!failed && !(signal && signal.aborted) && next < items.length) {
                const index = next++;
                try {
                    results[index] = await fn(items[index], index);
                } catch (err) {
                    failed = true;
                    throw err;
                }
            }
        }
        const n = Math.min(Math.max(1, limit || 1), items.length);
        const workers = [];
        for (let i = 0; i < n; i++) workers.push(worker());
        await Promise.all(workers);
        return results;
    };

    Amber.parseErrorDetail = async function (response, fallbackText) {
        const text = fallbackText != null ? fallbackText : await response.text();
        try {
            const json = JSON.parse(text);
            return json.message || json.error || text;
        } catch (e) {
            return text || `${response.status} ${response.statusText}`;
        }
    };

    Amber.fetchWithTimeout = async function (url, options, timeoutMs) {
        const ms = timeoutMs != null ? timeoutMs : Amber.FETCH_TIMEOUT_MS;
        const extSignal = options && options.signal;
        if (extSignal && extSignal.aborted) {
            const err = new Error('Request cancelled');
            err.name = 'AbortError';
            err.cancelled = true;
            throw err;
        }
        const controller = new AbortController();
        let timedOut = false;
        const onExtAbort = () => controller.abort();
        if (extSignal) extSignal.addEventListener('abort', onExtAbort, { once: true });
        const timer = setTimeout(() => { timedOut = true; controller.abort(); }, ms);
        try {
            return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
        } catch (err) {
            if (err && err.name === 'AbortError') {
                if (extSignal && extSignal.aborted && !timedOut) {
                    const cancelErr = new Error('Request cancelled');
                    cancelErr.name = 'AbortError';
                    cancelErr.cancelled = true;
                    throw cancelErr;
                }
                throw new Error(`Timed out after ${Math.round(ms / 1000)}s contacting Amber. Try again.`);
            }
            throw err;
        } finally {
            clearTimeout(timer);
            if (extSignal) extSignal.removeEventListener('abort', onExtAbort);
        }
    };

    /** Browser-level network failure ("Failed to fetch", "NetworkError…", Safari "Load failed"). */
    Amber.isNetworkError = function (err) {
        if (!err) return false;
        return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(err.message || '');
    };

    function retryDelay(attempt) {
        const delays = Amber.RETRY_DELAYS_MS || [2000, 6000, 15000];
        return delays[Math.min(attempt, delays.length - 1)];
    }

    function parseRetryWaitMs(response, attempt) {
        let waitMs = retryDelay(attempt);
        const rawRetryAfter = response.headers && response.headers.get('Retry-After');
        const rawReset = response.headers && response.headers.get('RateLimit-Reset');
        if (rawRetryAfter != null && rawRetryAfter !== '') {
            if (/^\s*\d+\s*$/.test(rawRetryAfter)) {
                waitMs = Math.max(waitMs, parseInt(rawRetryAfter, 10) * 1000);
            } else {
                const dateMs = Date.parse(rawRetryAfter);
                if (Number.isFinite(dateMs)) waitMs = Math.max(waitMs, Math.max(0, dateMs - Date.now()));
            }
        } else if (rawReset != null && rawReset !== '') {
            const reset = parseInt(rawReset, 10);
            if (Number.isFinite(reset) && reset >= 0) {
                const deltaMs = reset > 1e9 ? Math.max(0, reset * 1000 - Date.now()) : reset * 1000;
                waitMs = Math.max(waitMs, deltaMs);
            }
        }
        const jitter = Math.floor(Math.random() * 250);
        return Math.min(waitMs + jitter, 60000);
    }

    function cancelledError() {
        const err = new Error('Request cancelled');
        err.name = 'AbortError';
        err.cancelled = true;
        return err;
    }

    async function readWithTimeout(promise, ms, signal) {
        if (signal && signal.aborted) throw cancelledError();
        let timer;
        let onAbort;
        try {
            return await Promise.race([
                promise.catch((err) => {
                    if (err && err.name === 'AbortError' && signal && signal.aborted) throw cancelledError();
                    throw err;
                }),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error(`Timed out after ${Math.round(ms / 1000)}s contacting Amber. Try again.`)), ms);
                    if (signal) {
                        onAbort = () => reject(cancelledError());
                        signal.addEventListener('abort', onAbort, { once: true });
                    }
                })
            ]);
        } finally {
            clearTimeout(timer);
            if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        }
    }

    let rateLimitUntil = 0;

    /**
     * Retries 429/5xx and network failures with increasing waits. Amber allows 50 requests
     * per 5 minutes per account, and an over-limit reply can surface in the browser as a
     * bare network error ("Failed to fetch"), so those get the same back-off.
     */
    Amber.fetchWithRetry = async function (url, options, retries, timeoutMs) {
        const maxAttempts = retries != null ? retries : 1 + (Amber.RETRY_DELAYS_MS || [0, 0, 0]).length;
        const signal = options && options.signal;
        let lastError = null;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            if (signal && signal.aborted) {
                const cancelErr = new Error('Request cancelled');
                cancelErr.name = 'AbortError';
                cancelErr.cancelled = true;
                throw cancelErr;
            }
            const isLast = attempt === maxAttempts - 1;
            const cooldown = rateLimitUntil - Date.now();
            if (cooldown > 0) await Amber.sleep(Math.min(cooldown, 60000) + Math.floor(Math.random() * 250), signal);
            if (signal && signal.aborted) {
                const cancelErr = new Error('Request cancelled');
                cancelErr.name = 'AbortError';
                cancelErr.cancelled = true;
                throw cancelErr;
            }
            try {
                const response = await Amber.fetchWithTimeout(url, options, timeoutMs);
                if (response.status === 429 || response.status >= 500) {
                    const waitMs = parseRetryWaitMs(response, attempt);
                    if (response.status === 429) rateLimitUntil = Math.max(rateLimitUntil, Date.now() + waitMs);
                    lastError = new Error(response.status === 429 ? 'Rate limited by Amber (429)' : `Amber server error (${response.status})`);
                    lastError.status = response.status;
                    if (isLast) {
                        // Hand the real response back so callers can show Amber's message.
                        if (response.status >= 500) return response;
                        if (response.body && typeof response.body.cancel === 'function') response.body.cancel().catch(() => {});
                        break;
                    }
                    if (response.body && typeof response.body.cancel === 'function') response.body.cancel().catch(() => {});
                    await Amber.sleep(waitMs, signal);
                    continue;
                }
                return response;
            } catch (err) {
                if (err && err.cancelled) throw err;
                lastError = err;
                const timedOut = err && /Timed out after/.test(err.message);
                const network = Amber.isNetworkError(err);
                // Deterministic client errors (e.g. invalid header chars) should fail immediately.
                if (timedOut || !network || isLast) break;
                await Amber.sleep(retryDelay(attempt), signal);
            }
        }
        if (lastError && Amber.isNetworkError(lastError)) {
            const e = new Error('No response from Amber (network error or rate limit)');
            e.network = true;
            throw e;
        }
        throw lastError || new Error('Request failed after retries');
    };

    Amber.authHeaders = function (apiKey) {
        return { Authorization: `Bearer ${apiKey}`, accept: 'application/json' };
    };

    let sitesInflight = null;
    let sitesInflightKey = null;
    let sitesCache = null;
    let sitesCacheKey = null;
    let sitesGen = 0;

    Amber.clearSitesCache = function () {
        sitesGen += 1;
        sitesInflight = null;
        sitesInflightKey = null;
        sitesCache = null;
        sitesCacheKey = null;
    };

    Amber.fetchSites = async function (apiKey, signal) {
        if (signal && signal.aborted) {
            const err = new Error('Request cancelled');
            err.name = 'AbortError';
            err.cancelled = true;
            throw err;
        }
        if (sitesCache && sitesCacheKey === apiKey) return sitesCache;
        if (!signal && sitesInflight && sitesInflightKey === apiKey) return sitesInflight;

        const myGen = ++sitesGen;
        sitesInflightKey = apiKey;
        const promise = (async () => {
            let response;
            try {
                const opts = { headers: Amber.authHeaders(apiKey) };
                if (signal) opts.signal = signal;
                response = await Amber.fetchWithRetry(`${Amber.API_URL}/sites`, opts, 2, Amber.FETCH_SITES_TIMEOUT_MS);
            } catch (err) {
                if (err && /Timed out after/.test(err.message)) {
                    throw new Error('Timed out fetching site details from Amber. Try Compare again.');
                }
                throw err;
            }
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    throw new Error('Authentication failed. Your API Key appears to be invalid. Please check and try again.');
                }
                const detail = await Amber.parseErrorDetail(response);
                throw new Error(`Failed to fetch sites. ${detail}`);
            }
            const sites = await readWithTimeout(response.json(), Amber.FETCH_SITES_TIMEOUT_MS, signal);
            if (!Array.isArray(sites) || !sites.length) throw new Error('No sites found for this API key.');
            if (myGen === sitesGen) {
                sitesCache = sites;
                sitesCacheKey = apiKey;
            }
            return sites;
        })();
        sitesInflight = promise;

        try {
            return await promise;
        } finally {
            if (sitesInflight === promise) {
                sitesInflight = null;
                sitesInflightKey = null;
            }
        }
    };

    Amber.buildFetchRanges = function (datesToFetch, maxDays) {
        const chunkDays = maxDays || Amber.FETCH_CHUNK_DAYS;
        const fetchRanges = [];
        if (!datesToFetch.length) return fetchRanges;

        let rangeStart = datesToFetch[0];
        let rangeEnd = datesToFetch[0];
        const getDaysBetween = (start, end) =>
            Math.round((new Date(end + 'T00:00:00') - new Date(start + 'T00:00:00')) / (1000 * 3600 * 24)) + 1; // DST-safe

        for (let i = 1; i < datesToFetch.length; i++) {
            const nextDay = new Date(rangeEnd + 'T00:00:00');
            nextDay.setDate(nextDay.getDate() + 1);
            if (datesToFetch[i] === Amber.formatForInput(nextDay) && getDaysBetween(rangeStart, datesToFetch[i]) <= chunkDays) {
                rangeEnd = datesToFetch[i];
            } else {
                fetchRanges.push({ start: rangeStart, end: rangeEnd });
                rangeStart = datesToFetch[i];
                rangeEnd = datesToFetch[i];
            }
        }
        fetchRanges.push({ start: rangeStart, end: rangeEnd });
        return fetchRanges;
    };

    Amber.fetchUsageRange = async function (apiKey, siteId, range, signal) {
        const params = new URLSearchParams({ startDate: range.start, endDate: range.end });
        const usageUrl = `${Amber.API_URL}/sites/${encodeURIComponent(siteId)}/usage?${params.toString()}`;
        const opts = { headers: Amber.authHeaders(apiKey) };
        if (signal) opts.signal = signal;
        const response = await Amber.fetchWithRetry(usageUrl, opts);
        const responseText = await readWithTimeout(response.text(), Amber.FETCH_TIMEOUT_MS, signal);
        if (!response.ok) {
            const detail = await Amber.parseErrorDetail(response, responseText);
            const span = Amber.inclusiveDayCount(range.start, range.end);
            if (response.status === 422 && span > 1 && /too large|maximum \d+ days/i.test(detail)) {
                const midOffset = Math.ceil(span / 2) - 1;
                const mid = Amber.addDays(range.start, midOffset);
                const left = await Amber.fetchUsageRange(apiKey, siteId, { start: range.start, end: mid }, signal);
                const right = await Amber.fetchUsageRange(apiKey, siteId, { start: Amber.addDays(mid, 1), end: range.end }, signal);
                return left.concat(right);
            }
            const err = new Error(`Failed to fetch usage for ${range.start} to ${range.end}. Status: ${response.status}. Message: ${detail}`);
            err.status = response.status;
            throw err;
        }
        let apiResponseData;
        try {
            apiResponseData = JSON.parse(responseText);
        } catch (e) {
            throw new Error(`Unexpected response from Amber for ${range.start} to ${range.end}.`);
        }
        if (!Array.isArray(apiResponseData)) {
            throw new Error(`Unexpected response from Amber for ${range.start} to ${range.end}.`);
        }
        return apiResponseData.filter((item) => {
            const usageDateStr = Amber.usageDateStr(item);
            return usageDateStr >= range.start && usageDateStr <= range.end;
        });
    };

    Amber.eachDateInclusive = function (startDate, endDate, fn) {
        const current = new Date(startDate.getTime());
        while (current <= endDate) {
            fn(Amber.formatForInput(current), new Date(current.getTime()));
            current.setDate(current.getDate() + 1);
        }
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
