(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Browser storage. IndexedDB AmberDataCacheDB / dailyUsage holds the meter readings, one record
     * per site and NEM date (id "<siteId>_<YYYY-MM-DD>"). Only final whole days are cached (with
     * old empty days remembered), and estimated readings stay eligible for a refetch
     * (cachedDayUsable). Also the API key (obfuscated, not encrypted; localStorage, or
     * sessionStorage when not remembered) and escapeHTML for everything put into innerHTML.
     */

    const DB_NAME = 'AmberDataCacheDB';
    const STORE_NAME = 'dailyUsage';
    const DB_VERSION = 1;
    const OBFUSCATION_KEY = 'amber-compare-export-secure-key';

    Amber.DB_NAME = DB_NAME;

    const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' };

    /** Text made safe for HTML, inside an element or a quoted attribute (so quotes are escaped too). */
    Amber.escapeHTML = function (str) {
        if (str == null) return '';
        return String(str).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
    };

    Amber.storageGet = function (key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    };

    Amber.storageSet = function (key, value) {
        try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
    };

    Amber.storageRemove = function (key) {
        try { localStorage.removeItem(key); return true; } catch (e) { return false; }
    };

    Amber.obfuscate = function (str) {
        if (!str) return str;
        const bytes = typeof TextEncoder === 'function'
            ? new TextEncoder().encode(String(str))
            : Array.from(String(str), (ch) => ch.charCodeAt(0) & 0xff);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) {
            bin += String.fromCharCode(bytes[i] ^ OBFUSCATION_KEY.charCodeAt(i % OBFUSCATION_KEY.length));
        }
        return btoa(bin);
    };

    Amber.deobfuscate = function (str) {
        if (!str) return str;
        try {
            const decoded = atob(str);
            const bytes = new Uint8Array(decoded.length);
            for (let i = 0; i < decoded.length; i++) {
                bytes[i] = decoded.charCodeAt(i) ^ OBFUSCATION_KEY.charCodeAt(i % OBFUSCATION_KEY.length);
            }
            if (typeof TextDecoder === 'function') return new TextDecoder().decode(bytes);
            return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
        } catch (e) {
            return str;
        }
    };

    let sharedDbPromise = null;
    let sharedDbHandle = null;

    Amber.openDb = function () {
        if (sharedDbPromise) return sharedDbPromise;
        sharedDbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
            };
            request.onsuccess = (event) => {
                const db = event.target.result;
                sharedDbHandle = db;
                // Release the shared connection if the database is deleted or upgraded elsewhere.
                db.onversionchange = () => {
                    db.close();
                    if (sharedDbHandle === db) {
                        sharedDbHandle = null;
                        sharedDbPromise = null;
                    }
                };
                db.onclose = () => {
                    if (sharedDbHandle === db) {
                        sharedDbHandle = null;
                        sharedDbPromise = null;
                    }
                };
                resolve(db);
            };
            request.onblocked = () => {
                sharedDbPromise = null;
                sharedDbHandle = null;
                reject(new Error('blocked'));
            };
            request.onerror = (event) => {
                sharedDbPromise = null;
                sharedDbHandle = null;
                console.error('IndexedDB error:', event.target.error);
                reject(event.target.error);
            };
        });
        return sharedDbPromise;
    };

    Amber.setUsageData = function (db, id, data) {
        return Amber.setUsageDataMany(db, [{ id, data }]);
    };

    Amber.setUsageDataMany = function (db, entries) {
        return new Promise((resolve, reject) => {
            if (!entries || !entries.length) {
                resolve();
                return;
            }
            const transaction = db.transaction([STORE_NAME], 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            entries.forEach((entry) => store.put({ id: entry.id, data: entry.data }));
            transaction.oncomplete = () => resolve();
            transaction.onerror = (event) => reject(event.target.error || transaction.error);
            // A write that runs out of room is aborted, often with no error event first.
            transaction.onabort = () => reject(transaction.error || new Error('The browser could not save the readings.'));
        });
    };

    Amber.loadSiteCacheDates = function (db, siteId, dateStrs) {
        return new Promise((resolve, reject) => {
            const byDate = {};
            const dates = [];
            if (!siteId || !dateStrs || !dateStrs.length) {
                resolve({ byDate, dates });
                return;
            }
            const transaction = db.transaction([STORE_NAME], 'readonly');
            const store = transaction.objectStore(STORE_NAME);
            let pending = dateStrs.length;
            let settled = false;
            const done = (err) => {
                if (settled) return;
                settled = true;
                if (err) reject(err);
                else resolve({ byDate, dates });
            };
            dateStrs.forEach((dateStr) => {
                const request = store.get(`${siteId}_${dateStr}`);
                request.onsuccess = () => {
                    if (request.result && request.result.data) {
                        byDate[dateStr] = request.result.data;
                        dates.push(dateStr);
                    }
                    pending -= 1;
                    if (pending === 0) done();
                };
                request.onerror = () => done(request.error);
            });
            transaction.onerror = (event) => done(event.target.error || transaction.error);
            transaction.onabort = () => done(transaction.error || new Error('The saved readings could not be read.'));
        });
    };

    /**
     * A day is final (safe to cache and reuse) when it has no estimated intervals
     * and every channel with readings covers the full 24 hours (NEM time has no DST).
     */
    Amber.isCompleteDay = function (items) {
        if (!items || !items.length) return false;
        const isEst = Amber.isEstimatedQuality || ((q) => /^estimated?$/i.test(String(q || '')));
        if (items.some((item) => isEst(item.quality))) return false;
        return Amber.coversWholeDay(items);
    };

    /**
     * Every channel with readings that day has them for the full 24 hours (estimated or not).
     * A channel with no readings at all (e.g. a retired meter) doesn't count; one with only part
     * of the day does, so a day missing some solar readings isn't taken as whole and cached.
     * Deduplicates intervals by (channelIdentifier, nemTime) when nemTime is present.
     */
    Amber.coversWholeDay = function (items) {
        if (!items || !items.length) return false;
        const minutesByChannel = {};
        const seen = new Set();
        for (let i = 0; i < items.length; i++) {
            const ch = items[i].channelIdentifier || '?';
            const nt = items[i].nemTime;
            if (nt) {
                const key = `${ch}|${nt}`;
                if (seen.has(key)) continue;
                seen.add(key);
            }
            minutesByChannel[ch] = (minutesByChannel[ch] || 0) + (parseFloat(items[i].duration) || 30);
        }
        return Object.keys(minutesByChannel).every((ch) => minutesByChannel[ch] >= 1440);
    };

    /** Days with no data this old are remembered as empty (e.g. before the account started). */
    Amber.EMPTY_DAY_CACHE_AGE_DAYS = 14;

    Amber.emptyDayCutoff = function () {
        // Compute cutoff in NEM time (UTC+10) so it matches NEM-dated cache keys between 00:00 and 01:00 AEDT.
        const nemYesterdayMs = Date.now() + 10 * 3600000 - Amber.EMPTY_DAY_CACHE_AGE_DAYS * 86400000;
        return new Date(nemYesterdayMs).toISOString().substring(0, 10);
    };

    /** Whether a cached day can be used instead of fetching it again. */
    Amber.cachedDayUsable = function (items, dateStr, emptyCutoff) {
        if (!items) return false;
        if (items.length === 0) return dateStr < emptyCutoff;
        if (Amber.isCompleteDay(items)) return true;
        // Keep older whole days even if an interval stayed "estimated" (e.g. restored backups >3 months old)
        // so Amber's ~3-month API retention doesn't refetch empty and wipe them.
        return !!(emptyCutoff && dateStr < emptyCutoff && Amber.coversWholeDay(items));
    };

    Amber.loadAllSiteCache = function (db, siteId) {
        return new Promise((resolve, reject) => {
            if (!siteId) {
                resolve({ byDate: {}, dates: [] });
                return;
            }
            const prefix = `${siteId}_`;
            const transaction = db.transaction([STORE_NAME], 'readonly');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
            request.onsuccess = (event) => {
                const byDate = {};
                const dates = [];
                (event.target.result || []).forEach((rec) => {
                    if (rec && typeof rec.id === 'string' && rec.id.startsWith(prefix)) {
                        const dateStr = rec.id.substring(prefix.length);
                        byDate[dateStr] = rec.data;
                        dates.push(dateStr);
                    }
                });
                resolve({ byDate, dates });
            };
            request.onerror = (event) => reject(event.target.error);
            transaction.onabort = () => reject(transaction.error || new Error('The saved readings could not be read.'));
        });
    };

    /** Delete every cached day for one site. */
    Amber.deleteSiteCache = function (db, siteId) {
        return new Promise((resolve, reject) => {
            if (!siteId) { resolve(); return; }
            const prefix = `${siteId}_`;
            const transaction = db.transaction([STORE_NAME], 'readwrite');
            transaction.objectStore(STORE_NAME).delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
            transaction.oncomplete = () => resolve();
            transaction.onerror = (event) => reject(event.target.error);
            transaction.onabort = () => reject(transaction.error || new Error('The saved readings could not be removed.'));
        });
    };

    Amber.deleteDatabase = function () {
        if (sharedDbHandle) {
            try { sharedDbHandle.close(); } catch (e) { /* already closed */ }
            sharedDbHandle = null;
        }
        sharedDbPromise = null;
        return new Promise((resolve, reject) => {
            const request = indexedDB.deleteDatabase(DB_NAME);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error || new Error('Could not delete database'));
            request.onblocked = () => reject(new Error('blocked'));
        });
    };

    Amber.getApiKey = function () {
        try {
            const fromLocal = Amber.deobfuscate(localStorage.getItem('amberApiKey'));
            if (fromLocal) return { key: fromLocal, remember: true };
        } catch (e) { /* storage unavailable */ }
        try {
            const fromSession = Amber.deobfuscate(sessionStorage.getItem('amberApiKey'));
            if (fromSession) return { key: fromSession, remember: false };
        } catch (e) { /* storage unavailable */ }
        return { key: '', remember: true };
    };

    Amber.setApiKey = function (key, remember) {
        const stored = Amber.obfuscate(key);
        try {
            if (remember) {
                localStorage.setItem('amberApiKey', stored);
                sessionStorage.removeItem('amberApiKey');
            } else {
                sessionStorage.setItem('amberApiKey', stored);
                localStorage.removeItem('amberApiKey');
            }
        } catch (e) { /* storage unavailable or full */ }
    };

    Amber.clearApiKey = function () {
        try { localStorage.removeItem('amberApiKey'); } catch (e) { /* ignore */ }
        try { sessionStorage.removeItem('amberApiKey'); } catch (e) { /* ignore */ }
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
