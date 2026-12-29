(function (root) {
  'use strict';

  const DB_NAME = 'MesFinancesLocalDB';
  const STORE_NAME = 'kv';
  const MAX_MOBILE_HISTORY = 45;
  const HISTORY_RETENTION_DAYS = 30;
  const TROY_OUNCE_IN_GRAMS = 31.1034768;

  function getMobileDayKey(dateOrIso = new Date()) {
    const dt = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso || Date.now());
    if (Number.isNaN(dt.getTime())) {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function formatMobileDayFr(dayKey) {
    if (!dayKey || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return '';
    return `${dayKey.slice(8, 10)}/${dayKey.slice(5, 7)}/${dayKey.slice(0, 4)}`;
  }

  function pruneMobileHistory(history) {
    if (!history || !Array.isArray(history.entries) || !history.entries.length) return false;
    const cutoffMs = Date.now() - HISTORY_RETENTION_DAYS * 86400 * 1000;
    const activeId = history.entries[history.currentIndex] ? history.entries[history.currentIndex].id : null;
    const kept = history.entries.filter((e) => {
      const ts = Date.parse(e && e.createdAt);
      return Number.isFinite(ts) && ts >= cutoffMs;
    });
    const finalEntries = kept.length > 0 ? kept : [history.entries[history.entries.length - 1]];
    const changed = finalEntries.length !== history.entries.length;
    history.entries = finalEntries;
    const idx = activeId ? finalEntries.findIndex((e) => e.id === activeId) : -1;
    history.currentIndex = idx >= 0 ? idx : finalEntries.length - 1;
    return changed;
  }

  function isNativeAndroid() {
    return Boolean(
      root.Capacitor &&
      typeof root.Capacitor.isNativePlatform === 'function' &&
      root.Capacitor.isNativePlatform()
    );
  }

  function createDefaultMobileData() {
    const year = new Date().getFullYear();
    return {
      version: 1,
      settings: {
        mode: 'solo',
        person1Name: 'Moi',
        person2Name: 'Partenaire',
        duoSplitRule: '50_50',
        initialSavings: 0,
        currency: 'EUR',
        activeYear: year,
        exchangeRates: {
          CHF: 1.07,
          USD: 0.92,
          OR: 85,
          BTC: 45000,
        },
        theme: 'light',
        notificationsEnabled: true,
        morningReminderHour: '08:00',
        vaultAutoLockSeconds: 120,
      },
      savingsAccounts: [],
      banks: [
        {
          id: 'bank_default_1',
          name: 'Banque Principale',
          color: '#0f766e',
          owner: 'common',
          initialBalance: 0,
          cards: [],
        },
      ],
      years: {
        [String(year)]: {
          months: Array.from({ length: 12 }, () => ({
            salary1: 0,
            salary2: 0,
            bonus1: 0,
            bonus2: 0,
            manualSavingsAdjustment: 0,
            note: '',
          })),
          expenses: [],
          incomes: [],
          savingsProgress: Array(12).fill(null),
        },
      },
      importedHashes: [],
      calendar: {
        habits: [],
        habitLogs: {},
        tasks: [],
      },
      fixedCharges: [],
      notes: [],
      vault: {
        pinHash: '',
        pinLength: 4,
        biometricEnabled: true,
        items: [],
      },
      savingsGoals: [],
      workPayProfile: {
        grossHourlyRate: 14,
        nightBonusPct: 20,
        ot25Pct: 25,
        ot50Pct: 50,
        chargesPct: 22,
      },
      workLogs: [],
      evolution: {
        habits30: [],
        selfTraits: [],
      },
      cv: {
        template: 'modern',
        accentColor: '#0f766e',
        fullName: '',
        jobTitle: '',
        phone: '',
        email: '',
        location: '',
        drivingLicense: '',
        permits: [],
        summary: '',
        photoDataUrl: '',
        jobs: [],
        education: [],
        skills: [],
        languages: [],
        atsKeywords: [],
        atsVisibleFooter: true,
        style: {
          nameSize: 23,
          titleSize: 13,
          sectionSize: 10.5,
          bodySize: 9.8,
          spacing: 'airy',
          boldName: true,
          boldTitle: true,
          boldSection: true,
          boldJobRole: true,
          boldBody: false,
          textColor: '#0f172a',
          sectionColor: '',
        },
        coverLetter: {
          template: 'formelle',
          company: '',
          recipient: 'Madame, Monsieur',
          jobTitle: '',
          locationDate: '',
          body: '',
        },
      },
      jobApplications: [],
    };
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('IndexedDB indisponible'));
        return;
      }
      const req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch {
      const raw = root.localStorage ? root.localStorage.getItem(`${DB_NAME}:${key}`) : null;
      return raw ? JSON.parse(raw) : undefined;
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      if (root.localStorage) {
        root.localStorage.setItem(`${DB_NAME}:${key}`, JSON.stringify(value));
      }
    }
  }

  function summarizeData(data) {
    const yearKey = String((data && data.settings && data.settings.activeYear) || new Date().getFullYear());
    const yObj = (data && data.years && data.years[yearKey]) || {};
    const incCount = Array.isArray(yObj.incomes) ? yObj.incomes.length : 0;
    const savCount = Array.isArray(data && data.savingsAccounts) ? data.savingsAccounts.length : 0;
    const chgCount = Array.isArray(data && data.fixedCharges) ? data.fixedCharges.length : 0;
    const noteCount = Array.isArray(data && data.notes) ? data.notes.length : 0;
    const tskCount = Array.isArray(data && data.calendar && data.calendar.tasks) ? data.calendar.tasks.length : 0;
    return `${incCount} entrée(s) (${yearKey}) • ${savCount} épargne • ${chgCount} charge(s) • ${noteCount} note(s) • ${tskCount} tâche(s)`;
  }

  function buildHistorySummary(history) {
    const entries = (history && history.entries) || [];
    const currentIndex = history ? history.currentIndex : 0;
    return {
      currentIndex,
      canBack: currentIndex > 0,
      canForward: currentIndex < entries.length - 1,
      entries: entries.map((e, idx) => ({
        id: e.id,
        createdAt: e.createdAt,
        label: e.label,
        manual: Boolean(e.manual),
        summary: e.summary || summarizeData(e.data),
        isCurrent: idx === currentIndex,
      })),
    };
  }

  async function ensureHistory(currentData) {
    let history = await idbGet('budgetHistory');
    if (history && Array.isArray(history.entries) && history.entries.length > 0) {
      history.currentIndex = Math.max(0, Math.min(history.entries.length - 1, Number(history.currentIndex) || 0));
      if (pruneMobileHistory(history)) {
        await idbSet('budgetHistory', history);
      }
      return history;
    }
    const clone = JSON.parse(JSON.stringify(currentData));
    const nowIso = new Date().toISOString();
    history = {
      currentIndex: 0,
      entries: [
        {
          id: `snap_${Date.now().toString(36)}`,
          createdAt: nowIso,
          dayKey: getMobileDayKey(nowIso),
          label: 'État initial',
          manual: false,
          summary: summarizeData(clone),
          data: clone,
        },
      ],
    };
    await idbSet('budgetHistory', history);
    return history;
  }

  async function recordMobileSnapshot(data, options = {}) {
    const clone = JSON.parse(JSON.stringify(data));
    const history = await ensureHistory(clone);
    const manual = Boolean(options.manual);
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const todayKey = getMobileDayKey(nowDate);
    const label =
      typeof options.label === 'string' && options.label.trim()
        ? options.label.trim().slice(0, 80)
        : manual
          ? 'Sauvegarde manuelle'
          : `Sauvegarde auto (${formatMobileDayFr(todayKey)})`;

    pruneMobileHistory(history);

    const curEntry = history.entries[history.currentIndex];
    const curJson = curEntry ? JSON.stringify(curEntry.data) : '';
    const newJson = JSON.stringify(clone);
    const curDayKey = curEntry ? (curEntry.dayKey || getMobileDayKey(curEntry.createdAt)) : '';
    if (curJson === newJson && !manual && curDayKey === todayKey) {
      return buildHistorySummary(history);
    }

    if (history.currentIndex < history.entries.length - 1) {
      history.entries = history.entries.slice(0, history.currentIndex + 1);
    }

    const curAfterSlice = history.entries[history.currentIndex];
    const sameDayAuto =
      !manual &&
      curAfterSlice &&
      !curAfterSlice.manual &&
      (curAfterSlice.dayKey || getMobileDayKey(curAfterSlice.createdAt)) === todayKey;

    if (sameDayAuto) {
      curAfterSlice.createdAt = nowIso;
      curAfterSlice.dayKey = todayKey;
      curAfterSlice.label = label;
      curAfterSlice.summary = summarizeData(clone);
      curAfterSlice.data = clone;
    } else {
      history.entries.push({
        id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: nowIso,
        dayKey: todayKey,
        label,
        manual,
        summary: summarizeData(clone),
        data: clone,
      });
      if (history.entries.length > MAX_MOBILE_HISTORY) {
        history.entries = history.entries.slice(history.entries.length - MAX_MOBILE_HISTORY);
      }
      history.currentIndex = history.entries.length - 1;
    }

    await idbSet('budgetHistory', history);
    return buildHistorySummary(history);
  }

  async function fetchLiveRatesDirect(codes) {
    const rates = {};
    const sources = [];
    const wantedFiat = new Set(['CHF', 'USD', 'GBP']);
    for (const c of codes || []) {
      const clean = String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (clean && clean !== 'EUR' && clean !== 'OR' && clean !== 'BTC') wantedFiat.add(clean);
    }

    try {
      const r1 = await fetch('https://open.er-api.com/v6/latest/EUR');
      if (r1.ok) {
        const er = await r1.json();
        if (er && er.rates) {
          for (const code of wantedFiat) {
            const perEur = Number(er.rates[code]);
            if (Number.isFinite(perEur) && perEur > 0) {
              rates[code] = Math.round((1 / perEur) * 10000) / 10000;
            }
          }
          sources.push('ExchangeRate-API');
        }
      }
    } catch {
      // ignore
    }

    try {
      const r2 = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,pax-gold&vs_currencies=eur');
      if (r2.ok) {
        const cg = await r2.json();
        if (cg && cg.bitcoin && Number.isFinite(Number(cg.bitcoin.eur))) {
          rates.BTC = Math.round(Number(cg.bitcoin.eur) * 100) / 100;
        }
        if (cg && cg['pax-gold'] && Number.isFinite(Number(cg['pax-gold'].eur))) {
          rates.OR = Math.round((Number(cg['pax-gold'].eur) / TROY_OUNCE_IN_GRAMS) * 100) / 100;
        }
        if (rates.BTC || rates.OR) sources.push('CoinGecko');
      }
    } catch {
      // ignore
    }

    if (!rates.BTC) {
      try {
        const r3 = await fetch('https://api.coinbase.com/v2/prices/BTC-EUR/spot');
        if (r3.ok) {
          const cb = await r3.json();
          const amt = Number(cb && cb.data && cb.data.amount);
          if (Number.isFinite(amt) && amt > 0) {
            rates.BTC = Math.round(amt * 100) / 100;
            sources.push('Coinbase');
          }
        }
      } catch {
        // ignore
      }
    }

    if (!Object.keys(rates).length) {
      throw new Error('Impossible de joindre Internet pour actualiser les cours.');
    }

    return { ok: true, rates, sources, fetchedAt: new Date().toISOString() };
  }

  function shouldUseClientBackend() {
    if (isNativeAndroid()) return true;
    if (!root.location) return false;
    const proto = String(root.location.protocol || '').toLowerCase();
    const host = String(root.location.hostname || '').toLowerCase();
    if (proto === 'file:') return true;
    const isLocalHost = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    return !isLocalHost;
  }

  async function apiFetch(url, options = {}) {
    if (!shouldUseClientBackend()) {
      return root.fetch(url, options);
    }

    const parsedUrl = new URL(url, 'http://localhost');
    const pathname = parsedUrl.pathname;
    const method = (options.method || 'GET').toUpperCase();

    const makeJsonResponse = (status, obj) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });

    if (pathname === '/api/data' && method === 'GET') {
      let stored = await idbGet('budgetData');
      let lastSavedAt = (await idbGet('budgetSavedAt')) || new Date().toISOString();
      if (!stored || typeof stored !== 'object') {
        stored = createDefaultMobileData();
        await idbSet('budgetData', stored);
        await idbSet('budgetSavedAt', lastSavedAt);
      }
      const history = buildHistorySummary(await ensureHistory(stored));
      return makeJsonResponse(200, {
        data: stored,
        lastSavedAt,
        dataFilePath: 'Mémoire interne du téléphone',
        history,
      });
    }

    if (pathname === '/api/data' && method === 'PUT') {
      const payload = JSON.parse(options.body || '{}');
      const lastSavedAt = new Date().toISOString();
      await idbSet('budgetData', payload);
      await idbSet('budgetSavedAt', lastSavedAt);
      const manual = parsedUrl.searchParams.get('manual') === '1';
      const label = parsedUrl.searchParams.get('label') || '';
      const history = await recordMobileSnapshot(payload, { manual, label });
      return makeJsonResponse(200, { ok: true, data: payload, lastSavedAt, history });
    }

    if (pathname === '/api/history/snapshot' && method === 'POST') {
      const parsed = options.body ? JSON.parse(options.body) : {};
      const current = parsed.data || (await idbGet('budgetData')) || createDefaultMobileData();
      const lastSavedAt = new Date().toISOString();
      await idbSet('budgetData', current);
      await idbSet('budgetSavedAt', lastSavedAt);
      const history = await recordMobileSnapshot(current, {
        manual: true,
        label: parsed.label || 'Sauvegarde manuelle',
      });
      return makeJsonResponse(200, { ok: true, data: current, lastSavedAt, history });
    }

    if (pathname === '/api/history/navigate' && method === 'POST') {
      const parsed = options.body ? JSON.parse(options.body) : {};
      const current = (await idbGet('budgetData')) || createDefaultMobileData();
      const history = await ensureHistory(current);
      let nextIndex = history.currentIndex;
      if (parsed.action === 'back') nextIndex -= 1;
      else if (parsed.action === 'forward') nextIndex += 1;
      else if (parsed.action === 'goto' && Number.isInteger(Number(parsed.index))) nextIndex = Number(parsed.index);

      if (nextIndex < 0 || nextIndex >= history.entries.length) {
        return makeJsonResponse(400, { error: 'Aucune sauvegarde disponible dans cette direction.' });
      }
      const restored = JSON.parse(JSON.stringify(history.entries[nextIndex].data));
      const lastSavedAt = new Date().toISOString();
      history.currentIndex = nextIndex;
      await idbSet('budgetData', restored);
      await idbSet('budgetSavedAt', lastSavedAt);
      await idbSet('budgetHistory', history);
      return makeJsonResponse(200, {
        ok: true,
        data: restored,
        lastSavedAt,
        history: buildHistorySummary(history),
      });
    }

    if (pathname === '/api/history/delete' && method === 'POST') {
      const parsed = options.body ? JSON.parse(options.body) : {};
      const current = (await idbGet('budgetData')) || createDefaultMobileData();
      const history = await ensureHistory(current);
      if (history.entries.length <= 1) {
        return makeJsonResponse(400, { error: 'Au moins une sauvegarde doit être conservée.' });
      }
      const idx = history.entries.findIndex((e) => e.id === parsed.id);
      if (idx < 0) {
        return makeJsonResponse(404, { error: 'Sauvegarde introuvable.' });
      }
      history.entries.splice(idx, 1);
      if (idx < history.currentIndex) history.currentIndex -= 1;
      else if (history.currentIndex >= history.entries.length) history.currentIndex = history.entries.length - 1;
      await idbSet('budgetHistory', history);
      return makeJsonResponse(200, {
        ok: true,
        history: buildHistorySummary(history),
      });
    }

    if (pathname === '/api/backup/import' && method === 'POST') {
      const parsed = JSON.parse(options.body || '{}');
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        (!parsed.years && !parsed.banks && !parsed.settings && !parsed.calendar && !parsed.evolution && !parsed.cv && !parsed.vault)
      ) {
        return makeJsonResponse(400, { error: 'Fichier de sauvegarde invalide.' });
      }
      const lastSavedAt = new Date().toISOString();
      await idbSet('budgetData', parsed);
      await idbSet('budgetSavedAt', lastSavedAt);
      const history = await recordMobileSnapshot(parsed, { manual: true, label: 'Restauration dossier chiffré' });
      return makeJsonResponse(200, { ok: true, data: parsed, lastSavedAt, history });
    }

    if (pathname === '/api/rates/live' && method === 'GET') {
      try {
        const codes = (parsedUrl.searchParams.get('codes') || '').split(',').filter(Boolean);
        const live = await fetchLiveRatesDirect(codes);
        return makeJsonResponse(200, live);
      } catch (err) {
        return makeJsonResponse(503, { error: err.message || 'Cours en direct indisponibles.' });
      }
    }

    return makeJsonResponse(404, { error: 'Route non supportée' });
  }

  async function saveOrShareFile(contentOrDataUrl, filename, mimeType, isDataUrl = false) {
    const plugins = root.Capacitor && root.Capacitor.Plugins;
    if (isNativeAndroid() && plugins && plugins.Filesystem && plugins.Share) {
      let writeOpts;
      if (isDataUrl) {
        const base64 = String(contentOrDataUrl).split(',')[1] || '';
        writeOpts = { path: filename, data: base64, directory: 'CACHE' };
      } else {
        writeOpts = { path: filename, data: contentOrDataUrl, directory: 'CACHE', encoding: 'utf8' };
      }
      const written = await plugins.Filesystem.writeFile(writeOpts);
      await plugins.Share.share({
        title: filename,
        url: written.uri,
        dialogTitle: 'Enregistrer ou partager le fichier',
      });
      return true;
    }

    const a = document.createElement('a');
    if (isDataUrl) {
      a.href = contentOrDataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      const blob = new Blob([contentOrDataUrl], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    }
    return true;
  }

  function getNotifPlugin() {
    const plugins = root.Capacitor && root.Capacitor.Plugins;
    return isNativeAndroid() && plugins && plugins.MyTydsNotifications ? plugins.MyTydsNotifications : null;
  }

  async function requestNotificationPermission() {
    const plugin = getNotifPlugin();
    if (plugin) {
      try {
        return await plugin.requestPermission();
      } catch {
        return { granted: false };
      }
    }
    if (typeof root.Notification === 'function') {
      if (root.Notification.permission === 'granted') return { granted: true };
      if (root.Notification.permission === 'denied') return { granted: false };
      const res = await root.Notification.requestPermission();
      return { granted: res === 'granted' };
    }
    return { granted: false };
  }

  async function checkNotificationPermission() {
    const plugin = getNotifPlugin();
    if (plugin) {
      try {
        return await plugin.checkPermission();
      } catch {
        return { granted: false };
      }
    }
    if (typeof root.Notification === 'function') {
      return { granted: root.Notification.permission === 'granted' };
    }
    return { granted: false };
  }

  async function syncNotifications(reminders) {
    const list = Array.isArray(reminders) ? reminders : [];
    const plugin = getNotifPlugin();
    if (plugin) {
      try {
        if (!list.length) {
          await plugin.cancelAll();
          return { ok: true, count: 0, platform: 'android' };
        }
        const perm = await plugin.checkPermission();
        if (!perm || !perm.granted) {
          return { ok: false, reason: 'permission_required', platform: 'android' };
        }
        await plugin.scheduleReminders({ notifications: list });
        return { ok: true, count: list.length, platform: 'android' };
      } catch (err) {
        return { ok: false, reason: err && err.message ? err.message : 'sync_error', platform: 'android' };
      }
    }
    return { ok: true, count: list.length, platform: 'web' };
  }

  async function sendTestNotification(title = 'MyTyds — Rappel activé', body = 'Vos rappels matinaux (tâches importantes et gros prélèvements) fonctionneront ici.') {
    const plugin = getNotifPlugin();
    if (plugin) {
      const perm = await plugin.requestPermission();
      if (!perm || !perm.granted) return { ok: false, reason: 'permission_denied' };
      await plugin.showTestNotification({ title, body });
      return { ok: true, platform: 'android' };
    }
    if (typeof root.Notification === 'function') {
      const perm = await requestNotificationPermission();
      if (!perm.granted) return { ok: false, reason: 'permission_denied' };
      new root.Notification(title, { body });
      return { ok: true, platform: 'web' };
    }
    return { ok: false, reason: 'unsupported' };
  }

  function getBioPlugin() {
    const plugins = root.Capacitor && root.Capacitor.Plugins;
    return isNativeAndroid() && plugins && plugins.MyTydsBiometrics ? plugins.MyTydsBiometrics : null;
  }

  async function checkBiometricAvailable() {
    const plugin = getBioPlugin();
    if (!plugin) return { available: false };
    try {
      return await plugin.isAvailable();
    } catch {
      return { available: false };
    }
  }

  async function authenticateBiometric(
    title = 'Déverrouiller Mon Coffre Privé',
    subtitle = 'Utilisez votre empreinte digitale Samsung'
  ) {
    const plugin = getBioPlugin();
    if (!plugin) return { authenticated: false, reason: 'unavailable' };
    try {
      return await plugin.authenticate({ title, subtitle });
    } catch (err) {
      return { authenticated: false, reason: (err && err.message) || 'error' };
    }
  }

  async function setScreenPrivacy(enabled) {
    const plugin = getBioPlugin();
    if (!plugin || typeof plugin.setScreenPrivacy !== 'function') return false;
    try {
      await plugin.setScreenPrivacy({ enabled: Boolean(enabled) });
      return true;
    } catch {
      return false;
    }
  }

  root.MobileBackend = {
    isNativeAndroid,
    apiFetch,
    saveOrShareFile,
    requestNotificationPermission,
    checkNotificationPermission,
    syncNotifications,
    sendTestNotification,
    checkBiometricAvailable,
    authenticateBiometric,
    setScreenPrivacy,
  };
}(typeof window !== 'undefined' ? window : this));
