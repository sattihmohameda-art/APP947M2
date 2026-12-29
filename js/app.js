(function () {
  'use strict';

  const C = window.BudgetCore;
  const MB = window.MobileBackend;
  const CVP = window.CvPdf;
  const ATS = window.CvAts;
  const CRYPTO = window.MyTydsCrypto;

  function apiFetch(url, options) {
    return MB && typeof MB.apiFetch === 'function' ? MB.apiFetch(url, options) : fetch(url, options);
  }

  let state = null;
  let lastSavedAt = null;
  let dataFilePath = '';
  let historyState = { currentIndex: 0, canBack: false, canForward: false, entries: [] };
  let saveTimer = null;
  let activeModule = 'calendar';
  let activeTab = 'dashboard';
  let activeNoteFilter = 'all';
  let activeCalcTab = 'normal';
  let activeVaultCat = 'all';
  let vaultUnlocked = false;
  let vaultPinBuffer = '';
  let vaultSetupFirstPin = '';
  let vaultSetupPinLen = 4;
  const vaultRevealedIds = new Set();
  let vaultModalImagesDraft = [];
  let vaultModalPdfsDraft = [];
  let vaultScanPagesDraft = [];
  let vaultScanFilter = 'color';
  let calcState = { display: '0', prev: null, op: null, resetNext: false };
  let toastTimer = null;
  let calViewMode = 'month';
  let cvSubTab = 'cv';
  let vaultAutoLockTimer = null;
  let vaultCropState = null;
  let biometricAvailable = false;
  let biometricInFlight = false;
  let clockMonthIso = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();
  let cvZoomScale = 0.9;
  let cvInlineMode = typeof window !== 'undefined' && window.innerWidth <= 640 ? 'mobile' : 'a4';
  let activeEvoTab = 'habits30';
  let activeTraitLevelFilter = 'all';
  let activeTraitCategoryFilter = 'all';
  let editingHabit30Id = null;
  let editingSelfTraitId = null;
  const expandedHabit30Ids = new Set();
  const expandedSelfTraitIds = new Set();
  let addTraitDetailsDraft = [];
  let editTraitDetailsDraft = [];
  let noteListDraft = [];

  function sha256Hex(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const utf8 = unescape(encodeURIComponent(String(ascii)));
    const words = [];
    const lenBits = utf8.length * 8;
    for (let i = 0; i < utf8.length; i++) {
      words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
    }
    words[lenBits >> 5] |= 0x80 << (24 - (lenBits % 32));
    words[(((lenBits + 64) >> 9) << 4) + 15] = lenBits;

    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    for (let j = 0; j < words.length; j += 16) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) w[i] = words[j + i] | 0;
      for (let i = 16; i < 64; i++) {
        const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }

    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function hashVaultPin(pin) {
    return sha256Hex(`monbudget-vault:${pin}`);
  }

  function compressImageFile(file, maxDim = 1280, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire l\'image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format d\'image non supporté.'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getTodayIso() {
    const now = new Date();
    return C.toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }

  let calSelectedDate = getTodayIso();
  let calViewYear = new Date().getFullYear();
  let calViewMonth = new Date().getMonth();
  let chargesViewYear = new Date().getFullYear();
  let chargesViewMonth = new Date().getMonth();
  let csvImportState = {
    fileName: '',
    rawText: '',
    parsed: null,
    rows: [],
  };

  const fmtEuro = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function money(value) {
    return fmtEuro.format(C.round2(value));
  }

  function formatCurrency(value, currencyCode) {
    const code = String(currencyCode || 'EUR').toUpperCase();
    const rawNum = Number(value);
    const num = Number.isFinite(rawNum) ? rawNum : 0;
    if (code === 'EUR') return money(num);
    if (code === 'BTC') {
      return `${num.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 8 })} BTC`;
    }
    if (code === 'OR') {
      return `${num.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 4 })} g d'Or`;
    }
    return `${C.round2(num).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function showToast(message, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.toggle('error', isError);
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function setSaveStatus(statusType, text) {
    const el = document.getElementById('saveStatus');
    el.className = 'save-status';
    if (statusType) el.classList.add(statusType);
    el.textContent = text;
  }

  function formatSavedTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  }

  function ensureYearExists(yearNum) {
    const key = String(yearNum);
    if (!state.years[key]) {
      state.years[key] = {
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
      };
    }
    if (!Array.isArray(state.years[key].incomes)) {
      state.years[key].incomes = [];
    }
    if (!Array.isArray(state.years[key].savingsProgress)) {
      state.years[key].savingsProgress = Array(12).fill(null);
    }
    return state.years[key];
  }

  function getActiveYear() {
    return String(state.settings.activeYear);
  }

  async function loadInitialData() {
    setSaveStatus('saving', 'Chargement...');
    const res = await apiFetch('/api/data', { cache: 'no-store' });
    if (!res.ok) throw new Error('Impossible de charger les données locales.');
    const payload = await res.json();
    state = payload.data;
    if (!state.settings.exchangeRates) state.settings.exchangeRates = { CHF: 1.07 };
    if (!Array.isArray(state.savingsAccounts)) state.savingsAccounts = [];
    ensureCalendarExists();
    ensureEvolutionExists();
    applyThemeToDom(state.settings && state.settings.theme);
    lastSavedAt = payload.lastSavedAt;
    dataFilePath = payload.dataFilePath || 'data/budget-data.json';
    if (payload.history) historyState = payload.history;
    setSaveStatus('saved', 'Sauvegardé');
    renderAll();
    switchModule(activeModule);
    syncAppNotifications();
    scheduleMidnightAutoSave();
    if (MB && typeof MB.checkBiometricAvailable === 'function') {
      MB.checkBiometricAvailable().then((bioRes) => {
        biometricAvailable = Boolean(bioRes && bioRes.available);
        if (activeModule === 'vault') renderVaultModule();
      });
    }
  }

  function scheduleSave() {
    setSaveStatus('saving', 'Enregistrement...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveNow(false);
    }, 350);
  }

  async function saveNow(showConfirmation = true, snapshotOptions = null) {
    clearTimeout(saveTimer);
    setSaveStatus('saving', 'Enregistrement...');
    try {
      const params = new URLSearchParams();
      if (snapshotOptions && snapshotOptions.manual) params.set('manual', '1');
      if (snapshotOptions && snapshotOptions.label) params.set('label', snapshotOptions.label);
      const qs = params.toString();
      const url = qs ? `/api/data?${qs}` : '/api/data';
      const res = await apiFetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });
      if (!res.ok) throw new Error('Échec de sauvegarde');
      const payload = await res.json();
      state = payload.data;
      lastSavedAt = payload.lastSavedAt;
      if (payload.history) historyState = payload.history;
      const timeOnly = new Date(lastSavedAt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setSaveStatus('saved', `Sauvegardé (${timeOnly})`);
      updateSaveMetaDisplay();
      renderHistoryTable();
      syncAppNotifications();
      if (showConfirmation) showToast('Sauvegarde enregistrée.');
    } catch (err) {
      setSaveStatus('', 'Erreur sauvegarde');
      showToast(err.message || 'Erreur lors de la sauvegarde', true);
    }
  }

  async function navigateHistory(action, index) {
    try {
      setSaveStatus('saving', 'Restauration...');
      const res = await apiFetch('/api/history/navigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, index }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Impossible de naviguer dans l\'historique.');
      state = payload.data;
      lastSavedAt = payload.lastSavedAt;
      if (payload.history) historyState = payload.history;
      setSaveStatus('saved', 'Restauré');
      renderAll();
      showToast(
        action === 'back'
          ? 'Revenu à la sauvegarde précédente.'
          : action === 'forward'
            ? 'Avancé vers la sauvegarde suivante.'
            : 'Sauvegarde restaurée.'
      );
    } catch (err) {
      setSaveStatus('', 'Erreur');
      showToast(err.message || 'Erreur historique', true);
    }
  }

  async function createManualSnapshot(label) {
    clearTimeout(saveTimer);
    try {
      setSaveStatus('saving', 'Sauvegarde...');
      const res = await apiFetch('/api/history/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: state, label: label || 'Sauvegarde manuelle' }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Erreur de sauvegarde.');
      state = payload.data;
      lastSavedAt = payload.lastSavedAt;
      if (payload.history) historyState = payload.history;
      setSaveStatus('saved', 'Sauvegardé');
      renderRecapTab();
      showToast('Sauvegarde horodatée enregistrée.');
    } catch (err) {
      setSaveStatus('', 'Erreur sauvegarde');
      showToast(err.message || 'Erreur lors de la sauvegarde', true);
    }
  }

  async function deleteHistorySnapshot(snapshotId) {
    try {
      const res = await apiFetch('/api/history/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: snapshotId }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Impossible de supprimer cette sauvegarde.');
      if (payload.history) historyState = payload.history;
      renderRecapTab();
      showToast('Sauvegarde supprimée.');
    } catch (err) {
      showToast(err.message || 'Erreur lors de la suppression.', true);
    }
  }

  function updateSaveMetaDisplay() {
    const pathEl = document.getElementById('dataFilePathDisplay');
    const lastEl = document.getElementById('lastSavedDisplay');
    if (pathEl) pathEl.textContent = dataFilePath;
    if (lastEl) lastEl.textContent = `Dernière sauvegarde : ${formatSavedTime(lastSavedAt)}`;
  }

  function downloadTextFile(content, filename, mimeType) {
    if (MB && typeof MB.saveOrShareFile === 'function') {
      MB.saveOrShareFile(content, filename, mimeType, false).catch((err) => {
        showToast(err.message || 'Impossible d\'exporter le fichier.', true);
      });
      return;
    }
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportAnnualCsv() {
    const yearKey = getActiveYear();
    const csv = C.buildAnnualSummaryCsv(state, yearKey);
    downloadTextFile(csv, `budget-recap-${yearKey}.csv`, 'text/csv;charset=utf-8');
    showToast(`Récapitulatif ${yearKey} exporté en .csv`);
  }

  function exportBackupJson() {
    const dateTag = new Date().toISOString().slice(0, 10);
    const passEl = document.getElementById('backupPassphraseInput');
    const passphrase = passEl ? passEl.value.trim() : '';
    if (!CRYPTO || typeof CRYPTO.encryptBackup !== 'function') {
      showToast('Module de chiffrement indisponible.', true);
      return;
    }
    const encryptedContent = CRYPTO.encryptBackup(state, passphrase);
    downloadTextFile(encryptedContent, `MyTyds-Sauvegarde-${dateTag}.mytyds`, 'application/octet-stream');
    showToast(
      passphrase
        ? 'Dossier complet chiffré (.mytyds) téléchargé avec votre mot de passe !'
        : 'Dossier complet chiffré (.mytyds) téléchargé !'
    );
  }

  function renderTopbar() {
    state.settings.mode = 'solo';

    const activeYear = state.settings.activeYear;
    document.querySelectorAll('.active-year-label').forEach((el) => {
      el.textContent = String(activeYear);
    });

    const yearSet = new Set(Object.keys(state.years).map(Number));
    yearSet.add(activeYear - 1);
    yearSet.add(activeYear);
    yearSet.add(activeYear + 1);
    const sortedYears = Array.from(yearSet).filter((y) => y >= 2000 && y <= 2100).sort((a, b) => a - b);

    const selectYear = document.getElementById('selectYear');
    selectYear.innerHTML = sortedYears.map((y) => `<option value="${y}">${y}</option>`).join('');
    selectYear.value = String(activeYear);
  }

  function renderDashboard() {
    const yearKey = getActiveYear();
    const ys = C.computeYearSummary(state, yearKey);
    const portfolio = C.computeSavingsPortfolio(state);

    const totalSalaries = C.round2(ys.months.reduce((a, m) => a + m.salary1 + m.salary2, 0));
    const totalOtherIn = C.round2(ys.months.reduce((a, m) => a + m.bonus1 + m.bonus2, 0));
    const chfInfo = portfolio.byCurrency.CHF
      ? ` • dont ${formatCurrency(portfolio.byCurrency.CHF.native, 'CHF')}`
      : '';

    document.getElementById('dashboardKpis').innerHTML = `
      <div class="kpi-card highlight">
        <span class="kpi-label">Total Épargné</span>
        <span class="kpi-value">${money(portfolio.totalEur)}</span>
        <span class="kpi-sub">Comptes : ${money(portfolio.totalBankEur)} • Espèces : ${money(portfolio.totalCashEur)}${escapeHtml(chfInfo)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Salaires ${escapeHtml(yearKey)}</span>
        <span class="kpi-value positive">${money(totalSalaries)}</span>
        <span class="kpi-sub">Moyenne / mois : ${money(totalSalaries / Math.max(1, ys.activeMonthsCount))}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Autres Entrées ${escapeHtml(yearKey)}</span>
        <span class="kpi-value">${money(totalOtherIn)}</span>
        <span class="kpi-sub">Virements reçus, primes, remboursements</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Revenus Totaux ${escapeHtml(yearKey)}</span>
        <span class="kpi-value">${money(ys.totalIncome)}</span>
        <span class="kpi-sub">Salaires + autres entrées</span>
      </div>
    `;

    renderDashboardSavingsBreakdown(portfolio);
    renderSavingsGoalsList();
  }

  function ensureSavingsGoalsExists() {
    if (!Array.isArray(state.savingsGoals)) state.savingsGoals = [];
    return state.savingsGoals;
  }

  let activeGoalModalId = null;

  function renderGoalDepositsModal() {
    const modal = document.getElementById('modalGoalDeposits');
    if (!modal || modal.classList.contains('hidden') || !activeGoalModalId) return;
    const goal = ensureSavingsGoalsExists().find((g) => g.id === activeGoalModalId);
    if (!goal) {
      modal.classList.add('hidden');
      return;
    }
    const [enriched] = C.computeSavingsGoalsProgress([goal]);
    document.getElementById('modalGoalDepositsTitle').textContent = `📋 Mes ajouts — ${goal.name}`;
    document.getElementById('modalGoalDepositsSub').textContent = `${money(enriched.savedAmount)} / ${money(enriched.targetAmount)} (${enriched.pct} %)`;

    const listEl = document.getElementById('modalGoalDepositsList');
    const todayIso = getTodayIso();
    const sorted = [...(enriched.deposits || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    if (!sorted.length) {
      listEl.innerHTML = '<p class="muted small">Aucun ajout enregistré pour cette cagnotte pour le moment.</p>';
      return;
    }

    const todaySum = C.round2(sorted.filter((d) => d.date === todayIso).reduce((s, d) => s + (Number(d.amount) || 0), 0));
    const todayHeader = todaySum > 0
      ? `<div class="goal-alert-paid" style="margin-top:0;margin-bottom:10px;">📅 Aujourd'hui : <strong>+${money(todaySum)}</strong> ajouté(s)</div>`
      : '';

    listEl.innerHTML =
      todayHeader +
      sorted
        .map((d) => {
          const isToday = d.date === todayIso;
          const dateLabel = isToday ? `Aujourd'hui (${formatShortFrDate(d.date)})` : formatShortFrDate(d.date);
          return `
            <div class="goal-deposit-row" data-goal-id="${escapeHtml(goal.id)}" data-dep-id="${escapeHtml(d.id)}">
              <span>📅 <strong>${escapeHtml(dateLabel)}</strong>${d.note ? ` • ${escapeHtml(d.note)}` : ''}</span>
              <div class="inline-actions" style="gap:6px;">
                <strong class="val-pos">+${money(d.amount)}</strong>
                <button type="button" class="btn-icon btn-del-goal-dep-modal" title="Retirer ce versement">🗑</button>
              </div>
            </div>
          `;
        })
        .join('');
  }

  function openGoalDepositsModal(goalId) {
    activeGoalModalId = goalId;
    document.getElementById('modalGoalDeposits').classList.remove('hidden');
    renderGoalDepositsModal();
  }

  function closeGoalDepositsModal() {
    document.getElementById('modalGoalDeposits').classList.add('hidden');
    activeGoalModalId = null;
  }

  function renderSavingsGoalsList() {
    const wrap = document.getElementById('savingsGoalsList');
    if (!wrap) return;
    const goals = ensureSavingsGoalsExists();
    if (!goals.length) {
      wrap.innerHTML = '<p class="muted small">Aucune cagnotte créée. Cliquez sur « + » (ex : Vacances 650 €) puis ajoutez des sommes au fur et à mesure.</p>';
      return;
    }
    const todayIso = getTodayIso();
    const items = C.computeSavingsGoalsProgress(goals);

    wrap.innerHTML = items
      .map((g) => {
        const fillColor = g.reached ? 'var(--success)' : 'var(--primary)';
        const statusText = g.reached
          ? '<strong class="val-pos">🎉 Objectif atteint !</strong>'
          : `Il reste <strong>${money(g.remainingEur)}</strong> pour atteindre votre objectif`;

        const deps = g.deposits || [];
        const todaySum = C.round2(deps.filter((d) => d.date === todayIso).reduce((s, d) => s + (Number(d.amount) || 0), 0));
        const latest = deps.length ? deps[deps.length - 1] : null;
        const summaryText = todaySum > 0
          ? `Aujourd'hui : <strong class="val-pos">+${money(todaySum)}</strong>`
          : latest
            ? `Dernier : +${money(latest.amount)} (${formatShortFrDate(latest.date).slice(0, 5)})`
            : 'Aucun ajout';

        return `
          <div class="goal-card" data-goal-id="${escapeHtml(g.id)}">
            <div class="goal-card-head">
              <div>
                <strong>🎯 ${escapeHtml(g.name)}</strong>
                <div class="muted small">${money(g.savedAmount)} / ${money(g.targetAmount)}</div>
              </div>
              <div class="inline-actions" style="gap:6px;">
                <span class="badge ${g.reached ? 'badge-in' : 'badge-duo'}">${g.pct} %</span>
                <button type="button" class="btn-icon btn-del-goal" title="Supprimer cet objectif">🗑</button>
              </div>
            </div>
            <div class="progress-track" style="height:10px;margin:8px 0 6px;">
              <div class="progress-fill" style="width:${g.pct}%;background:${fillColor};"></div>
            </div>
            <div class="muted small">${statusText}</div>
            <form class="goal-deposit-form" data-goal-id="${escapeHtml(g.id)}">
              <input type="number" class="goal-dep-amount" step="0.01" min="0.01" placeholder="Ajouter (€)" required />
              <input type="date" class="goal-dep-date" value="${todayIso}" required />
              <button type="submit" class="btn btn-primary btn-sm">+ Ajouter</button>
            </form>
            <div class="goal-footer-bar">
              <span class="muted small">${summaryText}</span>
              <button type="button" class="btn btn-secondary btn-sm btn-open-goal-deposits">📋 Voir mes ajouts (${deps.length})</button>
            </div>
          </div>
        `;
      })
      .join('');
    renderGoalDepositsModal();
  }

  function renderDashboardSavingsBreakdown(portfolio) {
    const el = document.getElementById('dashboardSavingsBreakdown');
    if (!portfolio.accounts.length) {
      el.innerHTML = '<p class="muted">Aucun compte d\'épargne ou espèces enregistré pour le moment.</p>';
      return;
    }
    const maxEur = Math.max(1, ...portfolio.accounts.map((a) => a.eurAmount));
    el.innerHTML = `<div class="breakdown-list">${portfolio.accounts
      .map((a) => {
        const pct = Math.min(100, Math.round((a.eurAmount / maxEur) * 100));
        const typeIcon = a.kind === 'cash' ? '💵 Espèces' : '🏦 Compte';
        const nativeText = a.currency !== 'EUR' ? ` (${formatCurrency(a.amount, a.currency)})` : '';
        return `
          <div class="breakdown-row">
            <div class="breakdown-row-top">
              <span><strong>${escapeHtml(a.name)}</strong> <span class="badge">${typeIcon}</span></span>
              <span><strong>${money(a.eurAmount)}</strong><span class="muted small">${escapeHtml(nativeText)}</span></span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%;background:${a.kind === 'cash' ? '#059669' : '#4f46e5'}"></div>
            </div>
          </div>
        `;
      })
      .join('')}</div>`;
  }

  function renderSalariesTab() {
    const yearKey = getActiveYear();
    const isDuo = state.settings.mode === 'duo';
    const ys = C.computeYearSummary(state, yearKey);

    const incDateEl = document.getElementById('incDate');
    if (incDateEl && !incDateEl.value) {
      const now = new Date();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      incDateEl.value = `${yearKey}-${mm}-${dd}`;
    }

    const filterMonth = document.getElementById('filterIncMonth');
    const prevFilterMonth = filterMonth.value || 'all';
    filterMonth.innerHTML = `<option value="all">Tous les mois</option>${C.MONTH_NAMES.map((m, i) => `<option value="${i}">${m}</option>`).join('')}`;
    filterMonth.value = prevFilterMonth;

    renderIncomesList();

    const totalSalariesAll = ys.months.reduce((a, m) => a + m.salary1 + (isDuo ? m.salary2 : 0), 0);
    const totalOtherIn = ys.months.reduce((a, m) => a + m.bonus1 + (isDuo ? m.bonus2 : 0), 0);

    document.getElementById('salariesSummaryStrip').innerHTML = `
      <span class="pill">💼 Total Salaires ${escapeHtml(yearKey)} : <strong class="val-pos">${money(totalSalariesAll)}</strong></span>
      <span class="pill">🔄 Autres Entrées / Virements : <strong>${money(totalOtherIn)}</strong></span>
      <span class="pill">Revenus Totaux ${escapeHtml(yearKey)} : <strong>${money(ys.totalIncome)}</strong></span>
    `;
  }

  function getFilteredIncomes() {
    const yearObj = ensureYearExists(Number(getActiveYear()));
    const fMonth = document.getElementById('filterIncMonth').value;
    const fKind = document.getElementById('filterIncKind').value;
    const fSearch = (document.getElementById('filterIncSearch').value || '').trim().toLowerCase();

    return [...(yearObj.incomes || [])]
      .filter((inc) => {
        if (fMonth !== 'all' && inc.month !== Number(fMonth)) return false;
        if (fKind !== 'all' && inc.kind !== fKind) return false;
        if (fSearch && !`${inc.from || ''} ${inc.label || ''}`.toLowerCase().includes(fSearch)) return false;
        return true;
      })
      .sort((a, b) => a.month - b.month || (b.date || '').localeCompare(a.date || ''));
  }

  function renderIncomesList() {
    const filtered = getFilteredIncomes();

    let total = 0;
    let salarySum = 0;
    let otherSum = 0;
    for (const inc of filtered) {
      total += inc.amount;
      if (inc.kind === 'salary') salarySum += inc.amount;
      else otherSum += inc.amount;
    }

    document.getElementById('incomesSummaryStrip').innerHTML = `
      <span class="pill">${filtered.length} affichée(s) • <strong class="val-pos">${money(total)}</strong></span>
      <span class="pill">💼 Salaires : <strong>${money(salarySum)}</strong></span>
      <span class="pill">🔄 Autres : <strong>${money(otherSum)}</strong></span>
    `;

    const container = document.getElementById('incomesListContainer');
    if (!filtered.length) {
      container.innerHTML = '<p class="muted">Aucune entrée d\'argent pour ces filtres.</p>';
      return;
    }

    const kindMeta = {
      salary: { icon: '💼', label: 'Salaire' },
      transfer: { icon: '🔄', label: 'Virement reçu' },
      bonus: { icon: '🎁', label: 'Prime / Autre' },
    };

    container.innerHTML = `<div class="charges-line-list">${filtered
      .map((inc) => {
        const km = kindMeta[inc.kind] || kindMeta.bonus;
        const sourceName = (inc.from || '').trim() || inc.label || 'Entrée';
        const dateFr = inc.date && /^\d{4}-\d{2}-\d{2}$/.test(inc.date)
          ? inc.date.split('-').reverse().join('/')
          : (C.MONTH_NAMES[inc.month] || '');
        const metaParts = [dateFr, km.label];
        if (inc.label && inc.label.trim() && inc.label.trim() !== sourceName) {
          metaParts.push(inc.label.trim());
        }

        return `
          <div class="charge-line-item" data-inc-id="${escapeHtml(inc.id)}">
            <div class="charge-line-top">
              <div class="charge-line-info">
                <strong class="charge-line-name">${km.icon} ${escapeHtml(sourceName)}</strong>
                <span class="charge-line-meta">${escapeHtml(metaParts.join(' • '))}</span>
              </div>
              <div class="charge-line-right">
                <strong class="charge-line-amount val-pos">+${money(inc.amount)}</strong>
                <button type="button" class="btn btn-secondary btn-sm btn-edit-income" title="Modifier cette entrée">✏️ Modifier</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('')}</div>`;
  }

  function openIncomeModal(incId) {
    const yearObj = ensureYearExists(Number(getActiveYear()));
    const inc = (yearObj.incomes || []).find((i) => i.id === incId);
    if (!inc) return;
    document.getElementById('editIncId').value = inc.id;
    document.getElementById('editIncDate').value = inc.date || C.toIsoDate(Number(getActiveYear()), inc.month || 0, 1);
    document.getElementById('editIncKind').value = inc.kind || 'bonus';
    document.getElementById('editIncFrom').value = inc.from || '';
    document.getElementById('editIncLabel').value = inc.label || '';
    document.getElementById('editIncAmount').value = inc.amount;
    document.getElementById('modalEditIncome').classList.remove('hidden');
  }

  function closeIncomeModal() {
    document.getElementById('modalEditIncome').classList.add('hidden');
  }

  function renderSavingsTab() {
    const portfolio = C.computeSavingsPortfolio(state);
    const rates = state.settings.exchangeRates || { CHF: 1.07, USD: 0.92, OR: 85, BTC: 45000 };

    const rateLabels = {
      CHF: '1 CHF (Franc suisse)',
      USD: '1 USD (Dollar $)',
      GBP: '1 GBP (Livre £)',
      OR: '1 g d\'Or (OR)',
      BTC: '1 BTC (Bitcoin)',
    };

    // Collect currencies to show in converter (always CHF, USD, OR, BTC + any other non-EUR currency present)
    const currSet = new Set(['CHF', 'USD', 'OR', 'BTC']);
    for (const acc of state.savingsAccounts || []) {
      const code = String(acc.currency || 'EUR').toUpperCase();
      if (code && code !== 'EUR') currSet.add(code);
    }

    document.getElementById('exchangeRatesList').innerHTML = Array.from(currSet)
      .map((code) => {
        const rate = C.getExchangeRate(code, rates);
        const label = rateLabels[code] || `1 ${code}`;
        return `
          <label class="rate-row">
            <span>${escapeHtml(label)} =</span>
            <input type="number" step="any" min="0.000001" class="input-exchange-rate" data-currency="${escapeHtml(code)}" value="${rate}" />
            <span>EUR (€)</span>
          </label>
        `;
      })
      .join('');

    const chfSummary = portfolio.byCurrency.CHF
      ? `<span class="pill">Total CHF : <strong>${formatCurrency(portfolio.byCurrency.CHF.native, 'CHF')}</strong> → <strong>${money(portfolio.byCurrency.CHF.eur)}</strong></span>`
      : '';

    document.getElementById('savingsTotalsStrip').innerHTML = `
      <span class="pill">🏦 Comptes : <strong>${money(portfolio.totalBankEur)}</strong></span>
      <span class="pill">💵 Espèces : <strong>${money(portfolio.totalCashEur)}</strong></span>
      ${chfSummary}
      <span class="pill">TOTAL : <strong class="val-pos">${money(portfolio.totalEur)}</strong></span>
    `;

    const listEl = document.getElementById('savingsAccountsList');
    if (!portfolio.accounts.length) {
      listEl.innerHTML = '<p class="muted">Aucun compte ou espèces ajouté pour le moment.</p>';
    } else {
      listEl.innerHTML = `<div class="charges-line-list">${portfolio.accounts
        .map((acc) => {
          const icon = acc.kind === 'cash' ? '💵' : acc.currency === 'BTC' ? '₿' : acc.currency === 'OR' ? '🪙' : '🏦';
          const typeLbl = acc.kind === 'cash' ? 'Espèces' : 'Compte';
          const metaParts = [typeLbl];
          if (acc.currency !== 'EUR') {
            metaParts.push(`${formatCurrency(acc.amount, acc.currency)}`);
          } else {
            metaParts.push('EUR');
          }
          return `
            <div class="charge-line-item" data-sav-id="${escapeHtml(acc.id)}">
              <div class="charge-line-top">
                <div class="charge-line-info">
                  <strong class="charge-line-name">${icon} ${escapeHtml(acc.name)}</strong>
                  <span class="charge-line-meta">${escapeHtml(metaParts.join(' • '))}</span>
                </div>
                <div class="charge-line-right">
                  <strong class="charge-line-amount val-pos">${money(acc.eurAmount)}</strong>
                  <button type="button" class="btn btn-secondary btn-sm btn-edit-sav" title="Modifier">✏️ Modifier</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}</div>`;
    }
  }

  function openSavingsModal(accId) {
    const acc = (state.savingsAccounts || []).find((a) => a.id === accId);
    if (!acc) return;
    document.getElementById('editSavId').value = acc.id;
    document.getElementById('editSavName').value = acc.name;
    document.getElementById('editSavKind').value = acc.kind === 'cash' ? 'cash' : 'bank';
    const isStandard = ['EUR', 'CHF', 'USD', 'GBP', 'OR', 'BTC'].includes(acc.currency);
    document.getElementById('editSavCurrency').value = isStandard ? acc.currency : 'OTHER';
    document.getElementById('editSavCustomCurrency').value = isStandard ? '' : acc.currency;
    document.getElementById('editSavCustomCurrencyWrap').classList.toggle('hidden', isStandard);
    document.getElementById('editSavAmount').value = acc.amount;
    document.getElementById('modalEditSavings').classList.remove('hidden');
  }

  function closeSavingsModal() {
    document.getElementById('modalEditSavings').classList.add('hidden');
  }

  function renderImportTab() {
    if (csvImportState.parsed) {
      refreshImportDuplicates();
      renderImportPreview();
    }
  }

  function renderHistoryTable() {
    const btnBack = document.getElementById('btnHistoryBack');
    const btnFwd = document.getElementById('btnHistoryForward');
    const tbody = document.getElementById('historyTableBody');
    if (!tbody) return;

    btnBack.disabled = !historyState.canBack;
    btnFwd.disabled = !historyState.canForward;

    const entries = historyState.entries || [];
    if (!entries.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">Aucune sauvegarde enregistrée pour le moment.</td></tr>';
      return;
    }

    // Show newest first so the latest saves appear at the top
    const canDelete = entries.length > 1;
    const reversed = entries.map((entry, idx) => ({ entry, idx })).reverse();
    tbody.innerHTML = reversed
      .map(({ entry, idx }) => {
        const dt = formatSavedTime(entry.createdAt);
        const typeBadge = entry.manual ? '<span class="badge badge-duo">Manuelle</span>' : '<span class="badge">Auto</span>';
        const restoreHtml = entry.isCurrent
          ? '<span class="muted small">Active</span>'
          : `<button type="button" class="btn btn-secondary btn-sm btn-restore-snap" data-snap-index="${idx}">Revenir ici</button>`;
        const deleteHtml = canDelete
          ? `<button type="button" class="btn btn-danger-ghost btn-sm btn-delete-snap" data-snap-id="${escapeHtml(entry.id)}" title="Supprimer cette sauvegarde">🗑</button>`
          : '';
        return `
          <tr class="${entry.isCurrent ? 'row-current' : ''}">
            <td data-label="Date / Heure"><strong>${escapeHtml(dt)}</strong></td>
            <td data-label="Sauvegarde">${escapeHtml(entry.label)} ${typeBadge}</td>
            <td data-label="Contenu" class="muted small">${escapeHtml(entry.summary || '')}</td>
            <td data-label="Statut">${entry.isCurrent ? '<span class="badge badge-in">● Actuelle</span>' : '<span class="badge">Enregistrée</span>'}</td>
            <td data-label="Actions" class="actions-col">
              <div class="inline-actions">
                ${restoreHtml}
                ${deleteHtml}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function applyThemeToDom(themeVal) {
    const theme = themeVal === 'dark' ? 'dark' : 'light';
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('mytyds_theme', theme);
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#090d14' : '#0f766e');
    document.querySelectorAll('#themeModePills [data-theme-val]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeVal === theme);
    });
  }

  async function syncAppNotifications(requestIfNeeded = false) {
    if (!state || !MB || typeof MB.syncNotifications !== 'function') return;
    if (requestIfNeeded && typeof MB.requestNotificationPermission === 'function') {
      await MB.requestNotificationPermission();
    }
    const reminders = C.buildUpcomingReminders(state);
    const res = await MB.syncNotifications(reminders);
    const badge = document.getElementById('notifStatusBadge');
    if (badge) {
      if (state.settings && state.settings.notificationsEnabled === false) {
        badge.textContent = 'Désactivé';
        badge.className = 'badge';
      } else if (res && res.reason === 'permission_required') {
        badge.textContent = 'Autorisation requise';
        badge.className = 'badge badge-amber';
      } else {
        badge.textContent = `${reminders.length} rappel(s) prévu(s)`;
        badge.className = 'badge badge-in';
      }
    }
  }

  function renderSettingsPrefs() {
    if (!state || !state.settings) return;
    applyThemeToDom(state.settings.theme);
    const autoLockEl = document.getElementById('selectVaultAutoLock');
    if (autoLockEl) {
      const val = state.settings.vaultAutoLockSeconds !== undefined ? String(state.settings.vaultAutoLockSeconds) : '120';
      autoLockEl.value = val;
    }
    const chkNotif = document.getElementById('chkNotifEnabled');
    if (chkNotif) chkNotif.checked = state.settings.notificationsEnabled !== false;
    const hrNotif = document.getElementById('inputNotifHour');
    if (hrNotif) hrNotif.value = state.settings.morningReminderHour || '08:00';
    syncAppNotifications(false);
  }

  function renderRecapTab() {
    updateSaveMetaDisplay();
    renderHistoryTable();
    renderSettingsPrefs();
  }

  function ensureCalendarExists() {
    if (!state.calendar || typeof state.calendar !== 'object') {
      state.calendar = { habits: [], habitLogs: {}, tasks: [] };
    }
    if (!Array.isArray(state.calendar.habits)) state.calendar.habits = [];
    if (!state.calendar.habitLogs || typeof state.calendar.habitLogs !== 'object') state.calendar.habitLogs = {};
    if (!Array.isArray(state.calendar.tasks)) state.calendar.tasks = [];
    return state.calendar;
  }

  function formatFrenchLongDate(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    try {
      return dt.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    } catch {
      return isoDate;
    }
  }

  const REPEAT_LABELS = {
    none: 'Une seule fois',
    daily: '🔁 Tous les jours',
    weekly: '🔁 Chaque semaine',
    monthly: '🔁 Chaque mois',
  };

  function getMajorChargesForDate(isoDate) {
    const charges = Array.isArray(state && state.fixedCharges) ? state.fixedCharges : [];
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return [];
    const year = Number(m[1]);
    const monthNum = Number(m[2]);
    const dayNum = Number(m[3]);
    const ym = `${m[1]}-${m[2]}`;
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    return charges.filter((chg) => {
      if (!chg || chg.active === false) return false;
      const amt = Number(chg.amount) || 0;
      const isMajor = amt >= 50 || ['Logement', 'Assurances', 'Impôts & Taxes'].includes(chg.category);
      if (!isMajor) return false;
      if (chg.frequency === 'one_time' && chg.targetMonth && chg.targetMonth !== ym) return false;
      const billDay = Number(chg.billingDay);
      if (!Number.isInteger(billDay) || billDay < 1 || billDay > 31) return false;
      return dayNum === Math.min(billDay, daysInMonth);
    });
  }

  function renderCalAgendaView(cal, todayIso) {
    const listEl = document.getElementById('calAgendaList');
    if (!listEl) return;

    const blocks = [];
    for (let offset = 0; offset < 7; offset++) {
      const iso = C.addDaysIso(todayIso, offset);
      const dayTasks = C.getTasksForDate(cal.tasks, iso);
      const dayCharges = getMajorChargesForDate(iso);
      const relLabel =
        offset === 0 ? "Aujourd'hui" : offset === 1 ? 'Demain' : formatFrenchLongDate(iso).replace(/\s+\d{4}$/, '');

      const tasksHtml = dayTasks.length
        ? dayTasks
            .map((t) => {
              const prioCls = t.effectiveDone ? 'cal-done-text' : `cal-prio-${t.priority || 'normal'}`;
              const repTag =
                t.repeat && t.repeat !== 'none'
                  ? `<span class="badge" style="font-size:0.7rem;">${t.repeat === 'daily' ? '🔁 Quotidien' : t.repeat === 'weekly' ? '🔁 Hebdo' : '🔁 Mensuel'}</span>`
                  : '';
              const timeTag = t.time ? `<span class="badge" style="font-size:0.7rem;">🕒 ${escapeHtml(t.time)}</span>` : '';
              return `
                <label class="cal-agenda-task-row ${t.effectiveDone ? 'is-done' : ''}">
                  <input type="checkbox" class="cal-check chk-agenda-task" data-cal-date="${iso}" data-tsk-id="${escapeHtml(t.id)}" ${t.effectiveDone ? 'checked' : ''} />
                  <span class="cal-agenda-task-title ${prioCls}">${escapeHtml(t.title)}</span>
                  <span class="cal-agenda-task-badges">${timeTag}${repTag}</span>
                </label>
              `;
            })
            .join('')
        : '<p class="muted small" style="margin:0;">Aucune tâche prévue ce jour.</p>';

      const chargesHtml = dayCharges
        .map(
          (chg) => `
            <div class="cal-agenda-charge-pill">
              💳 Prélèvement : <strong>${escapeHtml(chg.name)}</strong> (${money(chg.amount)})
            </div>
          `
        )
        .join('');

      blocks.push(`
        <div class="cal-agenda-day ${offset === 0 ? 'is-today' : ''}">
          <div class="cal-agenda-day-head">
            <div>
              <strong class="cal-agenda-day-title">${escapeHtml(relLabel)}</strong>
              <span class="muted small">${offset <= 1 ? formatFrenchLongDate(iso).replace(/\s+\d{4}$/, '') : ''}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm btn-agenda-open-day" data-cal-date="${iso}">+ / Détails</button>
          </div>
          <div class="cal-agenda-tasks">${tasksHtml}</div>
          ${chargesHtml ? `<div class="cal-agenda-charges">${chargesHtml}</div>` : ''}
        </div>
      `);
    }
    listEl.innerHTML = blocks.join('');
  }

  function renderCalendarModule() {
    const cal = ensureCalendarExists();
    const todayIso = getTodayIso();
    const todayProg = C.computeDayCalendarProgress(cal, todayIso);
    const monthStats = C.computeMonthCalendarStats(cal, calViewYear, calViewMonth);

    const monthTasksTotal = monthStats.sumTasksTotal;
    const monthTasksDone = monthStats.sumTasksDone;
    const monthSuccessPct = monthTasksTotal ? Math.round((monthTasksDone / monthTasksTotal) * 100) : 0;
    let highPendingCount = 0;
    for (const d of monthStats.days) {
      const occs = C.getTasksForDate(cal.tasks, d.isoDate);
      highPendingCount += occs.filter((t) => !t.effectiveDone && t.priority === 'high').length;
    }

    document.getElementById('calendarKpis').innerHTML = `
      <div class="kpi-card highlight">
        <span class="kpi-label">Tâches aujourd'hui</span>
        <span class="kpi-value">${todayProg.tasksDone} / ${todayProg.tasksTotal}</span>
        <span class="kpi-sub">${todayProg.tasksTotal ? `${todayProg.tasksTotal - todayProg.tasksDone} restante(s)` : 'Cliquez sur un jour pour en ajouter'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Tâches (${escapeHtml(C.MONTH_NAMES[calViewMonth])})</span>
        <span class="kpi-value">${monthTasksTotal}</span>
        <span class="kpi-sub">${monthTasksTotal - monthTasksDone} à faire ce mois-ci</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Terminées (${escapeHtml(C.MONTH_NAMES[calViewMonth])})</span>
        <span class="kpi-value positive">${monthSuccessPct} %</span>
        <span class="kpi-sub">${monthTasksDone} / ${monthTasksTotal} tâche(s) faite(s)</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Très importantes à faire</span>
        <span class="kpi-value" style="color:${highPendingCount > 0 ? '#dc2626' : '#059669'}">${highPendingCount}</span>
        <span class="kpi-sub">Sur le mois affiché</span>
      </div>
    `;

    document.querySelectorAll('#calViewSwitch [data-cal-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.calView === calViewMode);
    });
    const monthCard = document.getElementById('calMonthCard');
    const agendaCard = document.getElementById('calAgendaCard');
    if (monthCard) monthCard.classList.toggle('hidden', calViewMode !== 'month');
    if (agendaCard) agendaCard.classList.toggle('hidden', calViewMode !== 'agenda');

    renderCalAgendaView(cal, todayIso);

    const monthTitle = `${C.MONTH_NAMES[calViewMonth]} ${calViewYear}`;
    document.getElementById('calMonthTitle').textContent = monthTitle;

    const firstWeekday = C.getWeekdayFromIso(C.toIsoDate(calViewYear, calViewMonth, 1));
    const leadingEmpty = (firstWeekday + 6) % 7;
    const headersHtml = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
      .map((d) => `<div class="cal-weekday-head">${d}</div>`)
      .join('');
    const emptiesHtml = Array.from({ length: leadingEmpty }, () => '<div class="cal-day-cell empty"></div>').join('');

    const daysHtml = monthStats.days
      .map((d) => {
        const isToday = d.isoDate === todayIso;
        const isSel = d.isoDate === calSelectedDate;
        const dayTasks = C.getTasksForDate(cal.tasks, d.isoDate);

        const chips = [];
        for (const t of dayTasks) {
          const cls = t.effectiveDone ? 'done' : `prio-${t.priority || 'normal'}`;
          const repPrefix = t.repeat && t.repeat !== 'none' ? '🔁 ' : '';
          const prefix = t.effectiveDone ? '✓ ' : (t.time ? `${t.time} ` : '• ');
          chips.push(`<div class="cal-cell-chip ${cls}">${escapeHtml(repPrefix + prefix + t.title)}</div>`);
        }

        const visibleChips = chips.slice(0, 4).join('');
        const extraCount = chips.length > 4 ? `<div class="cal-cell-more">+${chips.length - 4} autre(s)</div>` : '';
        const doneCount = dayTasks.filter((t) => t.effectiveDone).length;
        const taskPct = dayTasks.length ? Math.round((doneCount / dayTasks.length) * 100) : 0;
        const barColor = taskPct === 100 ? '#059669' : taskPct >= 50 ? '#0f766e' : '#f59e0b';

        return `
          <button type="button" class="cal-day-cell ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-date="${d.isoDate}">
            <div class="cal-day-num">
              <span>${d.day}</span>
              ${isToday ? '<span class="badge badge-duo" style="padding:1px 5px;font-size:0.65rem;">Auj.</span>' : ''}
            </div>
            <div class="cal-cell-items">
              ${visibleChips}
              ${extraCount}
            </div>
            ${dayTasks.length > 0 ? `<div class="cal-day-stats"><div class="cal-mini-bar"><div class="cal-mini-fill" style="width:${taskPct}%;background:${barColor}"></div></div></div>` : ''}
          </button>
        `;
      })
      .join('');
    document.getElementById('calMonthGrid').innerHTML = headersHtml + emptiesHtml + daysHtml;

    if (!document.getElementById('modalCalDay').classList.contains('hidden')) {
      renderCalDayModal();
    }
  }

  function renderCalDayModal() {
    const cal = ensureCalendarExists();
    const dayProg = C.computeDayCalendarProgress(cal, calSelectedDate);

    document.getElementById('modalCalDayTitle').textContent = formatFrenchLongDate(calSelectedDate);
    document.getElementById('modalCalDaySub').textContent =
      `Tâches terminées : ${dayProg.tasksDone} / ${dayProg.tasksTotal}`;

    const dayTasks = C.getTasksForDate(cal.tasks, calSelectedDate);

    const rows = [];
    for (const t of dayTasks) {
      const prioClass = t.effectiveDone ? 'cal-done-text' : `cal-prio-${t.priority || 'normal'}`;
      const repVal = t.repeat || 'none';
      rows.push(`
        <tr class="${t.effectiveDone ? 'cal-row-done' : ''}" data-modal-tsk-id="${escapeHtml(t.id)}">
          <td><input type="checkbox" class="cal-check chk-modal-task" ${t.effectiveDone ? 'checked' : ''} /></td>
          <td>${t.time ? `<span class="badge">🕒 ${escapeHtml(t.time)}</span>` : '<span class="muted small">—</span>'}</td>
          <td>
            <input type="text" class="cell-label-input cal-item-title-text ${prioClass} input-modal-task-title" value="${escapeHtml(t.title)}" maxlength="120" />
          </td>
          <td>
            <select class="cell-kind-select select-modal-task-prio ${prioClass}">
              <option value="low" ${t.priority === 'low' ? 'selected' : ''}>Pas très importante</option>
              <option value="normal" ${t.priority === 'normal' ? 'selected' : ''}>Importante</option>
              <option value="high" ${t.priority === 'high' ? 'selected' : ''}>Très importante</option>
            </select>
          </td>
          <td>
            <select class="cell-kind-select select-modal-task-repeat">
              <option value="none" ${repVal === 'none' ? 'selected' : ''}>Une fois</option>
              <option value="daily" ${repVal === 'daily' ? 'selected' : ''}>🔁 Tous les jours</option>
              <option value="weekly" ${repVal === 'weekly' ? 'selected' : ''}>🔁 Chaque semaine</option>
              <option value="monthly" ${repVal === 'monthly' ? 'selected' : ''}>🔁 Chaque mois</option>
            </select>
          </td>
          <td class="actions-col">
            <div class="inline-actions">
              ${!t.effectiveDone && repVal === 'none' ? '<button type="button" class="btn btn-ghost btn-sm btn-postpone-task" title="Reporter au lendemain">➡ Demain</button>' : ''}
              <button type="button" class="btn-icon btn-delete-task" title="Supprimer cette tâche">🗑</button>
            </div>
          </td>
        </tr>
      `);
    }

    const tbody = document.getElementById('calDayModalBody');
    tbody.innerHTML = rows.length
      ? rows.join('')
      : '<tr><td colspan="6" class="muted">Aucune tâche ce jour. Cliquez sur "+ Ajouter une tâche" ci-dessus pour en créer une !</td></tr>';
  }

  function openCalDayModal(isoDate) {
    calSelectedDate = isoDate;
    document.getElementById('formAddTask').classList.add('hidden');
    renderCalendarModule();
    renderCalDayModal();
    document.getElementById('modalCalDay').classList.remove('hidden');
  }

  function closeCalDayModal() {
    document.getElementById('modalCalDay').classList.add('hidden');
  }

  function ensureFixedChargesExists() {
    if (!Array.isArray(state.fixedCharges)) state.fixedCharges = [];
    return state.fixedCharges;
  }

  function ensureNotesExists() {
    if (!Array.isArray(state.notes)) state.notes = [];
    return state.notes;
  }

  function populateChargeMonthYearSelects(monthSelectId, yearSelectId, defaultYear, defaultMonth) {
    const mEl = document.getElementById(monthSelectId);
    const yEl = document.getElementById(yearSelectId);
    if (mEl && !mEl.options.length) {
      mEl.innerHTML = C.MONTH_NAMES.map((m, i) => `<option value="${i}">${escapeHtml(m)}</option>`).join('');
    }
    if (yEl && !yEl.options.length) {
      const base = new Date().getFullYear();
      const yrs = [];
      for (let y = base - 1; y <= base + 10; y++) yrs.push(y);
      yEl.innerHTML = yrs.map((y) => `<option value="${y}">${y}</option>`).join('');
    }
    if (mEl && defaultMonth !== undefined) mEl.value = String(defaultMonth);
    if (yEl && defaultYear !== undefined) yEl.value = String(defaultYear);
  }

  function formatTargetMonthLabel(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '';
    const y = ym.slice(0, 4);
    const mIdx = Number(ym.slice(5, 7)) - 1;
    return `${C.MONTH_NAMES[mIdx] || ym.slice(5, 7)} ${y}`;
  }

  function renderChargesModule() {
    const charges = ensureFixedChargesExists();
    const catSelect = document.getElementById('chgCategory');
    const editCatSelect = document.getElementById('editChgCategory');
    if (catSelect && !catSelect.options.length) {
      catSelect.innerHTML = C.FIXED_CHARGE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    }
    if (editCatSelect && !editCatSelect.options.length) {
      editCatSelect.innerHTML = C.FIXED_CHARGE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    }
    populateChargeMonthYearSelects('chgTargetMonth', 'chgTargetYear', chargesViewYear, chargesViewMonth);
    populateChargeMonthYearSelects('editChgTargetMonth', 'editChgTargetYear', chargesViewYear, chargesViewMonth);

    const viewYm = `${chargesViewYear}-${String(chargesViewMonth + 1).padStart(2, '0')}`;
    const viewLabel = `${C.MONTH_NAMES[chargesViewMonth]} ${chargesViewYear}`;
    document.getElementById('chargesMonthLabel').textContent = viewLabel;

    const stats = C.computeFixedChargesSummary(charges, viewYm);
    const ms = C.computeMonthSummary(state, chargesViewYear, chargesViewMonth);
    const monthSalary = C.round2((ms.salary1 || 0) + (ms.salary2 || 0));
    const monthTotalIncome = C.round2(ms.totalIncome || 0);
    const incomeUsed = monthSalary > 0 ? monthSalary : monthTotalIncome;
    const resteAVivre = C.round2(incomeUsed - stats.totalMonthly);
    const incomeLabel = monthSalary > 0 ? 'Salaire du mois' : 'Entrées du mois';

    document.getElementById('chargesKpis').innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">${incomeLabel} (${escapeHtml(viewLabel)})</span>
        <span class="kpi-value positive">${money(incomeUsed)}</span>
        <span class="kpi-sub">${monthSalary > 0 && monthTotalIncome > monthSalary ? `Avec autres entrées : ${money(monthTotalIncome)}` : (incomeUsed > 0 ? 'Depuis Mes Finances' : 'Ajoutez votre salaire dans Mes Finances')}</span>
      </div>
      <div class="kpi-card highlight">
        <span class="kpi-label">Total Mensuel Charges — ${escapeHtml(viewLabel)}</span>
        <span class="kpi-value">${money(stats.totalMonthly)}</span>
        <span class="kpi-sub">${stats.activeCount} charge(s) prise(s) en compte ce mois</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Reste à vivre (${escapeHtml(C.MONTH_NAMES[chargesViewMonth])})</span>
        <span class="kpi-value ${resteAVivre >= 0 ? 'positive' : 'negative'}">${money(resteAVivre)}</span>
        <span class="kpi-sub">${incomeUsed > 0 ? `${money(incomeUsed)} − ${money(stats.totalMonthly)}` : 'En attente du salaire du mois'}</span>
      </div>
    `;

    const freqLabels = {
      monthly: 'Mensuel',
      quarterly: 'Trimestriel',
      annual: 'Annuel',
      weekly: 'Hebdo',
      one_time: 'Exceptionnelle',
    };

    const sortedItems = [...stats.items].sort(
      (a, b) =>
        Number(b.appliesToMonth) - Number(a.appliesToMonth) ||
        Number(b.active) - Number(a.active) ||
        b.monthlyAmount - a.monthlyAmount ||
        (a.billingDay || 99) - (b.billingDay || 99)
    );

    const listEl = document.getElementById('chargesBreakdown');
    if (!sortedItems.length) {
      listEl.innerHTML = '<p class="muted">Aucune charge enregistrée. Cliquez sur « + » ci-dessus pour en ajouter une.</p>';
      return;
    }

    listEl.innerHTML = `<div class="charges-line-list">${sortedItems
      .map((c) => {
        const pct = c.appliesToMonth && stats.totalMonthly > 0 ? Math.round((c.monthlyAmount / stats.totalMonthly) * 100) : 0;
        const metaParts = [];
        if (c.frequency === 'one_time') {
          const targetLbl = formatTargetMonthLabel(c.targetMonth) || 'Mois non défini';
          metaParts.push(`Exceptionnelle (${targetLbl})`);
        } else if (c.frequency && c.frequency !== 'monthly') {
          metaParts.push(`${freqLabels[c.frequency] || c.frequency} (${money(c.amount)})`);
        }
        if (c.billingDay) metaParts.push(`Le ${c.billingDay} du mois`);
        metaParts.push(c.category || 'Abonnements');
        if (!c.active) metaParts.push('En pause');

        let amountText = 'En pause';
        if (c.active) {
          if (c.frequency === 'one_time') {
            amountText = c.appliesToMonth ? `${money(c.amount)} (ce mois)` : `${money(c.amount)} (hors ${C.MONTH_NAMES[chargesViewMonth].slice(0, 4)}.)`;
          } else {
            amountText = `${money(c.monthlyAmount)} / mois`;
          }
        }

        const isDimmed = !c.active || (c.frequency === 'one_time' && !c.appliesToMonth);

        return `
          <div class="charge-line-item ${isDimmed ? 'charge-paused' : ''}" data-chg-id="${escapeHtml(c.id)}">
            <div class="charge-line-top">
              <div class="charge-line-info">
                <strong class="charge-line-name">${escapeHtml(c.name)}</strong>
                <span class="charge-line-meta">${escapeHtml(metaParts.join(' • '))}</span>
              </div>
              <div class="charge-line-right">
                <strong class="charge-line-amount">${escapeHtml(amountText)}</strong>
                <button type="button" class="btn btn-secondary btn-sm btn-edit-charge" title="Modifier cette charge">✏️ Modifier</button>
              </div>
            </div>
            ${c.appliesToMonth && stats.totalMonthly > 0 ? `<div class="progress-track"><div class="progress-fill" style="width:${Math.max(2, pct)}%"></div></div>` : ''}
          </div>
        `;
      })
      .join('')}</div>`;
  }

  function openChargeModal(chargeId) {
    const charges = ensureFixedChargesExists();
    const charge = charges.find((c) => c.id === chargeId);
    if (!charge) return;
    const editCatSelect = document.getElementById('editChgCategory');
    if (editCatSelect && !editCatSelect.options.length) {
      editCatSelect.innerHTML = C.FIXED_CHARGE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    }
    const targetY = charge.targetMonth && /^\d{4}-\d{2}$/.test(charge.targetMonth) ? Number(charge.targetMonth.slice(0, 4)) : chargesViewYear;
    const targetM = charge.targetMonth && /^\d{4}-\d{2}$/.test(charge.targetMonth) ? Number(charge.targetMonth.slice(5, 7)) - 1 : chargesViewMonth;
    populateChargeMonthYearSelects('editChgTargetMonth', 'editChgTargetYear', targetY, targetM);

    document.getElementById('editChgId').value = charge.id;
    document.getElementById('editChgName').value = charge.name;
    document.getElementById('editChgAmount').value = charge.amount;
    document.getElementById('editChgBillingDay').value = charge.billingDay || '';
    document.getElementById('editChgFrequency').value = charge.frequency || 'monthly';
    document.getElementById('editChgCategory').value = charge.category || 'Abonnements';
    document.getElementById('editChgActive').checked = charge.active !== false;
    document.getElementById('editChgExceptionalWrap').classList.toggle('hidden', charge.frequency !== 'one_time');
    document.getElementById('modalEditCharge').classList.remove('hidden');
  }

  function closeChargeModal() {
    document.getElementById('modalEditCharge').classList.add('hidden');
  }

  function sanitizeClientNoteUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    let u = rawUrl.trim().slice(0, 500);
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) {
      if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?)/i.test(u)) u = `https://${u}`;
      else return '';
    }
    return /^https?:\/\//i.test(u) ? u : '';
  }

  function syncNoteDebtDirUI(dir) {
    const safe = dir === 'i_owe' ? 'i_owe' : 'owed_to_me';
    const hidden = document.getElementById('noteDebtDirection');
    if (hidden) hidden.value = safe;
    document.querySelectorAll('#noteDebtDirPills .evo-level-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.debtDir === safe);
    });
  }

  function syncNoteEditorFieldsForCategory(cat, isEdit = false) {
    const safeCat = ['note', 'idea', 'important', 'list', 'debt'].includes(cat) ? cat : 'note';
    const isDebt = safeCat === 'debt';
    const isList = safeCat === 'list';
    const isImp = safeCat === 'important';

    document.getElementById('noteTitleGroup').classList.toggle('hidden', isDebt);
    document.getElementById('noteImportantFields').classList.toggle('hidden', !isImp);
    document.getElementById('noteListFields').classList.toggle('hidden', !isList);
    document.getElementById('noteDebtFields').classList.toggle('hidden', !isDebt);

    const cfg = {
      note: {
        newTitle: 'Nouvelle note',
        editTitle: 'Modifier la note',
        titleLabel: 'Titre',
        titlePh: 'Ex : Code digicode, Mémo...',
        contentLabel: 'Contenu',
        contentPh: 'Écris ta note ici...',
        rows: 7,
      },
      idea: {
        newTitle: 'Nouvelle idée',
        editTitle: 'Modifier l\'idée',
        titleLabel: 'Titre de l\'idée',
        titlePh: 'Ex : Projet, Amélioration, Idée cadeau...',
        contentLabel: 'Détails de l\'idée',
        contentPh: 'Décris ton idée, ce que tu veux tester...',
        rows: 7,
      },
      important: {
        newTitle: 'Nouveau point important',
        editTitle: 'Modifier le point important',
        titleLabel: 'Titre important',
        titlePh: 'Ex : Rendez-vous, Papier à faire, Délai...',
        contentLabel: 'Pourquoi c\'est important / Infos',
        contentPh: 'Ce qu\'il ne faut surtout pas oublier...',
        rows: 5,
      },
      list: {
        newTitle: 'Nouvelle liste / Achat',
        editTitle: 'Modifier la liste',
        titleLabel: 'Nom de la liste',
        titlePh: 'Ex : Courses semaine, Vêtements, Achats en ligne...',
        contentLabel: 'Notes complémentaires (optionnel)',
        contentPh: 'Ex : Magasin, budget max...',
        rows: 2,
      },
      debt: {
        newTitle: 'Nouvelle dette',
        editTitle: 'Modifier la dette',
        titleLabel: 'Titre',
        titlePh: '',
        contentLabel: 'Notes complémentaires (optionnel)',
        contentPh: 'Ex : Virement promis lundi, payé en espèces...',
        rows: 2,
      },
    }[safeCat];

    document.getElementById('modalNoteTitle').textContent = isEdit ? cfg.editTitle : cfg.newTitle;
    document.getElementById('noteTitleLabel').textContent = cfg.titleLabel;
    document.getElementById('noteTitle').placeholder = cfg.titlePh;
    document.getElementById('noteContentLabel').textContent = cfg.contentLabel;
    document.getElementById('noteContent').placeholder = cfg.contentPh;
    document.getElementById('noteContent').rows = cfg.rows;
  }

  function renderNoteListDraft() {
    const ul = document.getElementById('noteListItemsDraft');
    if (!ul) return;
    ul.classList.toggle('hidden', noteListDraft.length === 0);
    ul.innerHTML = noteListDraft
      .map((it, idx) => {
        const safeUrl = sanitizeClientNoteUrl(it.url);
        return `
          <li class="note-list-draft-item ${it.checked ? 'is-checked' : ''}">
            <label class="note-list-check-label">
              <input type="checkbox" class="chk-note-draft-item" data-idx="${idx}" ${it.checked ? 'checked' : ''} />
              <span>${escapeHtml(it.text)}</span>
            </label>
            <div class="note-list-draft-actions">
              ${safeUrl ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="note-link-pill" title="${escapeHtml(safeUrl)}">🔗 Lien</a>` : ''}
              <button type="button" class="btn-icon btn-del-note-draft-item" data-idx="${idx}" title="Retirer">✕</button>
            </div>
          </li>
        `;
      })
      .join('');
  }

  function commitNoteListDraftItem() {
    const textInput = document.getElementById('noteListItemInput');
    const urlInput = document.getElementById('noteListItemUrl');
    if (!textInput) return false;
    const text = textInput.value.trim().slice(0, 160);
    const rawUrl = urlInput ? urlInput.value.trim() : '';
    const safeUrl = sanitizeClientNoteUrl(rawUrl);
    if (rawUrl && !safeUrl) {
      showToast('Lien invalide (utilisez une adresse du type https://... ou site.fr/...).', true);
      return false;
    }
    if (!text && !safeUrl) return false;
    if (noteListDraft.length >= 100) {
      showToast('Maximum 100 articles par liste.', true);
      return false;
    }
    noteListDraft.push({
      text: text || safeUrl,
      url: safeUrl,
      checked: false,
    });
    textInput.value = '';
    if (urlInput) urlInput.value = '';
    renderNoteListDraft();
    return true;
  }

  function renderNotesModule() {
    const notes = ensureNotesExists();
    const search = (document.getElementById('filterNoteSearch').value || '').trim().toLowerCase();

    document.querySelectorAll('#notesCatFilter .note-cat-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.noteCat === activeNoteFilter);
    });

    const newBtnLabels = {
      all: '+ Nouvelle note / idée',
      note: '+ Nouvelle note',
      idea: '+ Nouvelle idée',
      important: '+ Point important',
      list: '+ Nouvelle liste',
      debt: '+ Nouvelle dette',
    };
    const btnNew = document.getElementById('btnNewNote');
    if (btnNew) btnNew.textContent = newBtnLabels[activeNoteFilter] || '+ Nouvelle note';

    const debtsSummaryEl = document.getElementById('notesDebtsSummary');
    if (debtsSummaryEl) {
      const showDebtKpis = activeNoteFilter === 'debt';
      debtsSummaryEl.classList.toggle('hidden', !showDebtKpis);
      if (showDebtKpis) {
        const debtNotes = notes.filter((n) => n.category === 'debt');
        let owedToMe = 0;
        let iOwe = 0;
        let unsettledCount = 0;
        for (const dNote of debtNotes) {
          const d = dNote.debt || {};
          if (!d.settled) {
            unsettledCount += 1;
            const amt = Number(d.amount) || 0;
            if (d.direction === 'i_owe') iOwe += amt;
            else owedToMe += amt;
          }
        }
        const net = C.round2(owedToMe - iOwe);
        debtsSummaryEl.innerHTML = `
          <div class="kpi-card evo-kpi-pos">
            <div class="kpi-label">🟢 On me doit</div>
            <div class="kpi-value">+${money(owedToMe)}</div>
            <div class="kpi-sub">en attente</div>
          </div>
          <div class="kpi-card evo-kpi-neg">
            <div class="kpi-label">🔴 Je dois</div>
            <div class="kpi-value">−${money(iOwe)}</div>
            <div class="kpi-sub">à rendre</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">⚖️ Solde net</div>
            <div class="kpi-value ${net >= 0 ? 'val-pos' : 'val-neg'}">${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</div>
            <div class="kpi-sub">${unsettledCount} dette(s) en cours</div>
          </div>
        `;
      }
    }

    const filtered = notes
      .filter((n) => {
        if (activeNoteFilter !== 'all' && n.category !== activeNoteFilter) return false;
        if (search) {
          const listStr = Array.isArray(n.listItems) ? n.listItems.map((it) => `${it.text || ''} ${it.url || ''}`).join(' ') : '';
          const d = n.debt || {};
          const debtStr = `${d.person || ''} ${d.what || ''} ${d.amount || ''}`;
          const hay = `${n.title || ''} ${n.content || ''} ${listStr} ${debtStr}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const catLabels = {
      note: '📝 Note',
      idea: '💡 Idée',
      important: '⭐ Important',
      list: '🛒 Liste',
      debt: '💸 Dette',
    };

    const grid = document.getElementById('notesGrid');
    if (!filtered.length) {
      const emptyByFilter = {
        all: 'Aucune note pour le moment. Cliquez sur « + Nouvelle note / idée » pour commencer !',
        note: 'Aucune note rapide dans cette page. Cliquez sur « + Nouvelle note ».',
        idea: 'Aucune idée enregistrée. Cliquez sur « + Nouvelle idée ».',
        important: 'Aucun point important ici. Cliquez sur « + Point important ».',
        list: 'Aucune liste de courses ou d\'achats. Cliquez sur « + Nouvelle liste ».',
        debt: 'Aucune dette enregistrée. Cliquez sur « + Nouvelle dette ».',
      };
      grid.innerHTML = `
        <div class="card notes-empty-card">
          <p class="muted">${notes.length && search ? 'Aucun élément ne correspond à votre recherche.' : (emptyByFilter[activeNoteFilter] || emptyByFilter.all)}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((n) => {
        const dt = n.updatedAt ? formatSavedTime(n.updatedAt) : '';
        const preview = (n.content || '').trim();
        let bodyHtml = '';

        if (n.category === 'debt') {
          const d = n.debt || {};
          const isIOwe = d.direction === 'i_owe';
          const amt = Number(d.amount) || 0;
          const dateStr = d.date ? formatIsoFrShort(d.date) : '';
          bodyHtml = `
            <div class="note-debt-card-box ${isIOwe ? 'is-owe' : 'is-owed'} ${d.settled ? 'is-settled' : ''}">
              <div class="note-debt-top-row">
                <span class="badge ${isIOwe ? 'note-debt-pill-neg' : 'note-debt-pill-pos'}">${isIOwe ? '🔴 Je dois' : '🟢 On me doit'}</span>
                <strong class="note-debt-amount ${isIOwe ? 'val-neg' : 'val-pos'}">${isIOwe ? '−' : '+'}${money(amt)}</strong>
              </div>
              <div class="note-debt-person">👤 ${escapeHtml(d.person || n.title || 'Personne')}</div>
              ${d.what ? `<div class="note-debt-what">Pour : ${escapeHtml(d.what)}</div>` : ''}
              ${dateStr ? `<div class="muted small">📅 ${escapeHtml(dateStr)}</div>` : ''}
              <div class="note-debt-actions-row">
                <button type="button" class="btn btn-sm note-debt-settle-btn ${d.settled ? 'is-done' : ''}">${d.settled ? '✓ Remboursé' : '○ Marquer remboursé'}</button>
              </div>
            </div>
            ${preview ? `<p class="note-card-body" style="margin-top:4px;">${escapeHtml(preview)}</p>` : ''}
          `;
        } else if (n.category === 'list') {
          const items = Array.isArray(n.listItems) ? n.listItems : [];
          const itemsHtml = items.length
            ? `<ul class="note-card-checklist">${items
                .map((it, idx) => {
                  const safeUrl = sanitizeClientNoteUrl(it.url);
                  return `
                    <li class="note-checklist-row ${it.checked ? 'is-checked' : ''}">
                      <button type="button" class="btn-toggle-list-item ${it.checked ? 'is-checked' : ''}" data-item-idx="${idx}" aria-pressed="${it.checked ? 'true' : 'false'}">
                        <span class="note-chk-box">${it.checked ? '✓' : ''}</span>
                        <span class="note-chk-text">${escapeHtml(it.text)}</span>
                      </button>
                      ${safeUrl ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="note-link-pill note-card-ext-link" title="${escapeHtml(safeUrl)}">🔗 Voir</a>` : ''}
                    </li>
                  `;
                })
                .join('')}</ul>`
            : '';
          bodyHtml = `
            ${itemsHtml}
            ${preview ? `<p class="note-card-body">${escapeHtml(preview)}</p>` : (!itemsHtml ? '<p class="note-card-body"><span class="muted small">Liste vide…</span></p>' : '')}
          `;
        } else {
          const dueBadge = n.category === 'important' && n.dueDate
            ? `<div class="note-due-badge">📅 Pour le ${escapeHtml(formatIsoFrShort(n.dueDate))}</div>`
            : '';
          bodyHtml = `
            ${dueBadge}
            <p class="note-card-body">${preview ? escapeHtml(preview) : '<span class="muted small">Aucun contenu…</span>'}</p>
          `;
        }

        const displayTitle = n.category === 'debt'
          ? (n.debt && n.debt.person ? n.debt.person : n.title || 'Dette')
          : (n.title || 'Sans titre');

        return `
          <article class="note-card note-color-${escapeHtml(n.color || 'default')} ${n.pinned ? 'is-pinned' : ''} ${n.category === 'debt' && n.debt && n.debt.settled ? 'is-settled-card' : ''}" data-note-id="${escapeHtml(n.id)}">
            <div class="note-card-top">
              <span class="badge">${catLabels[n.category] || '📝 Note'}</span>
              <div class="note-card-actions">
                <button type="button" class="btn-icon btn-pin-note ${n.pinned ? 'active' : ''}" title="${n.pinned ? 'Désépingler' : 'Épingler'}">📌</button>
                <button type="button" class="btn-icon btn-delete-note" title="Supprimer">🗑</button>
              </div>
            </div>
            ${n.category !== 'debt' ? `<h3 class="note-card-title">${escapeHtml(displayTitle)}</h3>` : ''}
            ${bodyHtml}
            <div class="note-card-foot">
              <span class="muted small">${escapeHtml(dt)}</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openNoteModal(noteId = null) {
    const notes = ensureNotesExists();
    const existing = noteId ? notes.find((n) => n.id === noteId) : null;
    const defaultCat = existing ? existing.category : (activeNoteFilter !== 'all' ? activeNoteFilter : 'note');

    document.getElementById('noteEditId').value = existing ? existing.id : '';
    document.getElementById('noteTitle').value = existing ? existing.title : '';
    document.getElementById('noteCategory').value = defaultCat;
    document.getElementById('noteColor').value = existing ? existing.color : (defaultCat === 'important' ? 'amber' : (defaultCat === 'debt' ? 'rose' : 'default'));
    document.getElementById('notePinned').checked = existing ? Boolean(existing.pinned) : false;
    document.getElementById('noteDueDate').value = existing ? (existing.dueDate || '') : '';
    document.getElementById('noteContent').value = existing ? existing.content : '';

    // List fields
    noteListDraft = existing && Array.isArray(existing.listItems)
      ? existing.listItems.map((it) => ({ text: it.text || '', url: it.url || '', checked: Boolean(it.checked) }))
      : [];
    document.getElementById('noteListItemInput').value = '';
    document.getElementById('noteListItemUrl').value = '';
    renderNoteListDraft();

    // Debt fields
    const d = (existing && existing.debt) || {};
    syncNoteDebtDirUI(d.direction || 'owed_to_me');
    document.getElementById('noteDebtPerson').value = d.person || '';
    document.getElementById('noteDebtAmount').value = d.amount ? String(d.amount) : '';
    document.getElementById('noteDebtWhat').value = d.what || '';
    document.getElementById('noteDebtDate').value = d.date || '';
    document.getElementById('noteDebtSettled').checked = Boolean(d.settled);

    syncNoteEditorFieldsForCategory(defaultCat, Boolean(existing));
    document.getElementById('btnDeleteNoteInModal').classList.toggle('hidden', !existing);
    document.getElementById('modalNoteEditor').classList.remove('hidden');
    setTimeout(() => {
      if (defaultCat === 'debt') {
        document.getElementById('noteDebtPerson').focus();
      } else if (existing && defaultCat === 'list') {
        document.getElementById('noteListItemInput').focus();
      } else {
        const target = existing ? document.getElementById('noteContent') : document.getElementById('noteTitle');
        if (target) target.focus();
      }
    }, 20);
  }

  function closeNoteModal() {
    noteListDraft = [];
    document.getElementById('modalNoteEditor').classList.add('hidden');
  }

  // ==================== MON ÉVOLUTION (HABITUDES 30J & ME CONNAÎTRE) ====================
  function ensureEvolutionExists() {
    if (!state.evolution || typeof state.evolution !== 'object') {
      state.evolution = { habits30: [], selfTraits: [] };
    }
    if (!Array.isArray(state.evolution.habits30)) state.evolution.habits30 = [];
    if (!Array.isArray(state.evolution.selfTraits)) state.evolution.selfTraits = [];
    return state.evolution;
  }

  function formatIsoFrShort(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  }

  function getTraitLevelMeta(level) {
    if (level === 'positive') {
      return { key: 'positive', badge: '🟢 Positif', shortLabel: 'Positif', dot: '🟢', next: 'improve' };
    }
    if (level === 'negative') {
      return { key: 'negative', badge: '🔴 Négatif', shortLabel: 'Négatif', dot: '🔴', next: 'improve' };
    }
    return { key: 'improve', badge: '🟠 À travailler', shortLabel: 'À travailler', dot: '🟠', next: 'positive' };
  }

  function renderEvolutionModule() {
    if (!state) return;
    const safeTab = activeEvoTab === 'self' ? 'self' : 'habits30';
    activeEvoTab = safeTab;

    document.querySelectorAll('.evo-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.evoTab === safeTab);
    });
    document.getElementById('evo-panel-habits30').classList.toggle('active', safeTab === 'habits30');
    document.getElementById('evo-panel-self').classList.toggle('active', safeTab === 'self');

    const startInput = document.getElementById('habit30StartDate');
    if (startInput && !startInput.value) {
      startInput.value = getTodayIso();
    }

    renderHabits30Panel();
    renderSelfTraitsPanel();
  }

  function renderHabits30Panel() {
    const evo = ensureEvolutionExists();
    const todayIso = getTodayIso();
    const habits = evo.habits30;

    let dueTodayCount = 0;
    let doneTodayCount = 0;
    let pctSum = 0;
    let completedCycles = 0;

    const grids = habits.map((h) => {
      const g = C.buildHabit30DaysGrid(h, todayIso);
      if (g.todayInRange) {
        dueTodayCount += 1;
        if (g.todayDone) doneTodayCount += 1;
      }
      if (g.completed) completedCycles += 1;
      pctSum += g.pct;
      return { habit: h, grid: g };
    });

    const avgPct = habits.length ? Math.round(pctSum / habits.length) : 0;
    document.getElementById('evoHabitsKpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Habitudes actives</div>
        <div class="kpi-value">${habits.length}</div>
        <div class="kpi-sub">${completedCycles} défi(s) 30j réussi(s)</div>
      </div>
      <div class="kpi-card highlight">
        <div class="kpi-label">Aujourd'hui</div>
        <div class="kpi-value">${dueTodayCount ? `${doneTodayCount} / ${dueTodayCount}` : '—'}</div>
        <div class="kpi-sub">cochée(s) ce jour</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Moyenne 30 jours</div>
        <div class="kpi-value">${avgPct} %</div>
        <div class="kpi-sub">régularité globale</div>
      </div>
    `;

    const listEl = document.getElementById('habits30List');
    if (!grids.length) {
      listEl.innerHTML = `
        <div class="card">
          <p class="muted" style="margin:0;">Aucune habitude 30 jours pour le moment. Appuie sur <strong>+</strong> ci-dessus pour créer ta première habitude avec son planning sur 30 jours !</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = grids
      .map(({ habit, grid }) => {
        const isExpanded = expandedHabit30Ids.has(habit.id);
        let todayMiniBadge = '';
        if (grid.todayInRange) {
          if (grid.todayDone) todayMiniBadge = '<span class="badge evo-today-mini is-done">✓ Fait ajd</span>';
          else if (grid.todayMissed) todayMiniBadge = '<span class="badge evo-today-mini is-missed">✕ Raté ajd</span>';
          else todayMiniBadge = '<span class="badge evo-today-mini">○ À faire ajd</span>';
        } else {
          todayMiniBadge = '<span class="badge">Cycle terminé</span>';
        }

        const todayQuickHtml = grid.todayInRange
          ? `
            <div class="evo-today-quick-row">
              <span class="small muted">Aujourd'hui :</span>
              <div class="evo-today-quick-btns">
                <button type="button" class="btn btn-sm evo-quick-status-btn is-done ${grid.todayDone ? 'active' : ''}" data-habit-id="${escapeHtml(habit.id)}" data-today="${escapeHtml(todayIso)}" data-status="done">✓ Fait</button>
                <button type="button" class="btn btn-sm evo-quick-status-btn is-missed ${grid.todayMissed ? 'active' : ''}" data-habit-id="${escapeHtml(habit.id)}" data-today="${escapeHtml(todayIso)}" data-status="missed">✕ Pas fait</button>
              </div>
            </div>
          `
          : '';

        const cellsHtml = grid.days
          .map((d) => {
            const cls = [
              'evo-day-cell',
              d.done ? 'is-done' : '',
              d.missed ? 'is-missed' : '',
              d.isToday ? 'is-today' : '',
              d.isFuture && !d.done && !d.missed ? 'is-future' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const stateTitle = d.done ? 'Fait' : (d.missed ? 'Pas fait' : 'Non coché');
            const title = `Jour ${d.dayIndex} (${formatIsoFrShort(d.date)}) — ${stateTitle}`;
            const markHtml = d.done
              ? '<span class="evo-day-mark is-done" aria-hidden="true">✓</span>'
              : (d.missed ? '<span class="evo-day-mark is-missed" aria-hidden="true">✕</span>' : '');
            return `
              <button type="button" class="${cls}" data-habit-id="${escapeHtml(habit.id)}" data-date="${escapeHtml(d.date)}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">
                <span class="evo-day-num">J${d.dayIndex}</span>
                <span class="evo-day-date">${escapeHtml(d.labelShort)}</span>
                ${markHtml}
              </button>
            `;
          })
          .join('');

        const motivationHtml = habit.note
          ? `
            <div class="evo-detail-box evo-motivation-box">
              <div class="evo-detail-title">🔥 Ma motivation / Pourquoi</div>
              <div class="evo-detail-text">${escapeHtml(habit.note)}</div>
            </div>
          `
          : '';

        const rewardHtml = habit.reward
          ? `
            <div class="evo-detail-box evo-reward-box ${grid.completed ? 'is-unlocked' : ''}">
              <div class="evo-detail-title">🎁 Récompense${grid.completed ? ' (Débloquée !)' : ' au bout des 30 jours'}</div>
              <div class="evo-detail-text">${escapeHtml(habit.reward)}</div>
            </div>
          `
          : '';

        return `
          <article class="card evo-habit-card ${grid.completed ? 'is-completed' : ''} ${isExpanded ? 'is-expanded' : ''}" data-habit-id="${escapeHtml(habit.id)}">
            <div class="evo-habit-toggle-head" data-habit-id="${escapeHtml(habit.id)}" role="button" tabindex="0" aria-expanded="${isExpanded ? 'true' : 'false'}">
              <div class="evo-habit-head">
                <div class="evo-habit-title-wrap">
                  <div class="evo-habit-badges">
                    <span class="badge">${escapeHtml(habit.category || 'Discipline')}</span>
                    ${todayMiniBadge}
                    ${grid.streak > 0 ? `<span class="badge evo-streak-badge">🔥 ${grid.streak} j</span>` : ''}
                    ${grid.completed ? '<span class="badge evo-win-badge">🏆 30/30</span>' : ''}
                  </div>
                  <h3 class="evo-habit-name">${escapeHtml(habit.name)}</h3>
                </div>
                <div class="evo-habit-actions">
                  <button type="button" class="btn-icon btn-edit-habit30" data-habit-id="${escapeHtml(habit.id)}" title="Modifier ou recommencer">✎</button>
                  <span class="evo-chevron" aria-hidden="true">${isExpanded ? '▴' : '▾'}</span>
                </div>
              </div>

              <div class="evo-habit-progress-meta">
                <span>
                  <strong class="evo-cnt-done">✓ ${grid.doneCount}</strong>
                  ${grid.missedCount > 0 ? ` · <strong class="evo-cnt-missed">✕ ${grid.missedCount}</strong>` : ''}
                  <span class="muted"> / 30 j (${grid.pct}%)</span>
                </span>
                <span class="muted small">${isExpanded ? `Du ${formatIsoFrShort(grid.startDate)} au ${formatIsoFrShort(grid.endDate)}` : 'Appuyer pour ouvrir le suivi ▾'}</span>
              </div>
              <div class="goal-progress-track">
                <div class="goal-progress-fill ${grid.completed ? 'reached' : ''}" style="width:${grid.pct}%;"></div>
              </div>
            </div>

            ${isExpanded ? `
              <div class="evo-habit-body">
                ${motivationHtml}
                ${rewardHtml}
                ${todayQuickHtml}
                <div class="evo-grid-legend muted small">
                  Appuie sur un jour : <span><strong>1×</strong> ✓ Fait</span> · <span><strong>2×</strong> ✕ Pas fait</span> · <span><strong>3×</strong> Effacer</span>
                </div>
                <div class="evo-30-grid" role="group" aria-label="Planning 30 jours pour ${escapeHtml(habit.name)}">
                  ${cellsHtml}
                </div>
              </div>
            ` : ''}
          </article>
        `;
      })
      .join('');
  }

  function renderSelfTraitsPanel() {
    const evo = ensureEvolutionExists();
    const traits = evo.selfTraits;
    const summary = C.computeSelfTraitsSummary(traits);

    document.getElementById('evoSelfKpis').innerHTML = `
      <div class="kpi-card evo-kpi-pos">
        <div class="kpi-label">🟢 Positifs</div>
        <div class="kpi-value">${summary.positiveCount}</div>
        <div class="kpi-sub">forces acquises</div>
      </div>
      <div class="kpi-card evo-kpi-imp">
        <div class="kpi-label">🟠 À travailler</div>
        <div class="kpi-value">${summary.improveCount}</div>
        <div class="kpi-sub">en progression</div>
      </div>
      <div class="kpi-card evo-kpi-neg">
        <div class="kpi-label">🔴 Négatifs</div>
        <div class="kpi-value">${summary.negativeCount}</div>
        <div class="kpi-sub">à corriger</div>
      </div>
    `;

    const filterCard = document.getElementById('selfTraitsFilterCard');
    if (filterCard) {
      filterCard.classList.toggle('hidden', traits.length === 0);
    }

    document.querySelectorAll('#traitLevelFilterPills .note-cat-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.traitLevel === activeTraitLevelFilter);
    });

    const catSelect = document.getElementById('filterTraitCategory');
    const allCats = Array.from(new Set([...C.EVO_TRAIT_CATEGORIES, ...traits.map((t) => t.category).filter(Boolean)]));
    if (!allCats.includes(activeTraitCategoryFilter)) activeTraitCategoryFilter = 'all';
    catSelect.innerHTML = [
      '<option value="all">Toutes les catégories</option>',
      ...allCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`),
    ].join('');
    catSelect.value = activeTraitCategoryFilter;

    const filtered = traits.filter((t) => {
      if (activeTraitLevelFilter !== 'all' && t.level !== activeTraitLevelFilter) return false;
      if (activeTraitCategoryFilter !== 'all' && t.category !== activeTraitCategoryFilter) return false;
      return true;
    });

    const container = document.getElementById('selfTraitsList');
    if (!filtered.length) {
      container.innerHTML = `
        <div class="card">
          <p class="muted" style="margin:0;">${traits.length ? 'Aucun point ne correspond à ce filtre.' : 'Aucun point enregistré pour le moment. Clique sur <strong>+</strong> pour noter tes qualités 🟢, points à travailler 🟠 et défauts 🔴 !'}</p>
        </div>
      `;
      return;
    }

    // Group filtered traits by category for clean readability on phone
    const levelOrder = { negative: 0, improve: 1, positive: 2 };
    const grouped = new Map();
    for (const t of filtered) {
      const cat = t.category || 'Autre';
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(t);
    }

    const sortedGroups = Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0], 'fr'));

    container.innerHTML = sortedGroups
      .map(([catName, items]) => {
        const sortedItems = [...items].sort((a, b) => (levelOrder[a.level] ?? 1) - (levelOrder[b.level] ?? 1));
        const pos = items.filter((i) => i.level === 'positive').length;
        const imp = items.filter((i) => i.level === 'improve').length;
        const neg = items.filter((i) => i.level === 'negative').length;
        const miniCounters = [
          pos ? `<span class="evo-mini-count pos">🟢 ${pos}</span>` : '',
          imp ? `<span class="evo-mini-count imp">🟠 ${imp}</span>` : '',
          neg ? `<span class="evo-mini-count neg">🔴 ${neg}</span>` : '',
        ]
          .filter(Boolean)
          .join('');

        const rowsHtml = sortedItems
          .map((item) => {
            const meta = getTraitLevelMeta(item.level);
            const isExpanded = expandedSelfTraitIds.has(item.id);
            const issueText = typeof item.issue === 'string' ? item.issue.trim() : '';
            const issuePrefix = item.level === 'positive' ? '💬 Précision :' : '⚠️ Ce qui ne va pas :';
            const issueHtml = issueText
              ? `<div class="evo-trait-issue-box"><span class="evo-trait-subhead">${issuePrefix}</span> <span class="evo-trait-issue-text">${escapeHtml(issueText)}</span></div>`
              : '';
            const detailsList = getTraitDetailsList(item);
            const actionsHeading = item.level === 'positive' ? '✨ Points clés / Actions :' : '📈 Comment progresser :';
            const detailsHtml = detailsList.length
              ? `<div class="evo-trait-actions-block"><div class="evo-trait-subhead">${actionsHeading}</div><ul class="evo-trait-details-list">${detailsList.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul></div>`
              : '';
            const hasDetails = Boolean(issueText || detailsList.length);
            const bodyContent = hasDetails
              ? `${issueHtml}${detailsHtml}`
              : `<div class="muted small">Aucun détail ajouté pour l'instant — appuie sur <strong>+</strong> ou <strong>✎</strong> pour compléter.</div>`;

            return `
              <div class="evo-trait-row level-${escapeHtml(meta.key)} ${isExpanded ? 'is-expanded' : ''}" data-trait-id="${escapeHtml(item.id)}">
                <div class="evo-trait-toggle-head" data-trait-id="${escapeHtml(item.id)}" role="button" tabindex="0" aria-expanded="${isExpanded ? 'true' : 'false'}">
                  <div class="evo-trait-main">
                    <div class="evo-trait-top">
                      <button type="button" class="evo-trait-level-badge level-${escapeHtml(meta.key)} btn-cycle-trait-level" data-trait-id="${escapeHtml(item.id)}" title="Cliquer pour changer de couleur">${meta.badge}</button>
                      ${detailsList.length ? `<span class="badge evo-trait-steps-badge">${detailsList.length} action${detailsList.length > 1 ? 's' : ''}</span>` : ''}
                    </div>
                    <div class="evo-trait-label">${escapeHtml(item.label)}</div>
                  </div>
                  <div class="evo-trait-row-actions">
                    <button type="button" class="btn-icon btn-add-trait-detail-inline" data-trait-id="${escapeHtml(item.id)}" title="Ajouter une action">+</button>
                    <button type="button" class="btn-icon btn-edit-self-trait" data-trait-id="${escapeHtml(item.id)}" title="Modifier ou supprimer">✎</button>
                    <span class="evo-chevron" aria-hidden="true">${isExpanded ? '▴' : '▾'}</span>
                  </div>
                </div>
                ${isExpanded ? `<div class="evo-trait-body">${bodyContent}</div>` : ''}
              </div>
            `;
          })
          .join('');

        return `
          <div class="card evo-trait-group-card">
            <div class="evo-trait-group-head">
              <h3>📂 ${escapeHtml(catName)}</h3>
              <div class="evo-mini-counters">${miniCounters}</div>
            </div>
            <div class="evo-traits-stack">
              ${rowsHtml}
            </div>
          </div>
        `;
      })
      .join('');
  }

  function syncLevelPillsUI(containerId, hiddenInputId, level) {
    const safe = level === 'positive' || level === 'negative' ? level : 'improve';
    const hidden = document.getElementById(hiddenInputId);
    if (hidden) hidden.value = safe;
    document.querySelectorAll(`#${containerId} .evo-level-pill`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.level === safe);
    });
  }

  function openHabit30Modal(habitId) {
    const habit = ensureEvolutionExists().habits30.find((h) => h.id === habitId);
    if (!habit) return;
    editingHabit30Id = habit.id;
    document.getElementById('editHabit30Name').value = habit.name || '';
    document.getElementById('editHabit30Category').value = habit.category || 'Discipline';
    document.getElementById('editHabit30StartDate').value = habit.startDate || getTodayIso();
    document.getElementById('editHabit30Note').value = habit.note || '';
    document.getElementById('editHabit30Reward').value = habit.reward || '';
    document.getElementById('modalHabit30').classList.remove('hidden');
  }

  function openEvoInfoModal(topic) {
    const titleEl = document.getElementById('modalEvoInfoTitle');
    const bodyEl = document.getElementById('modalEvoInfoBody');
    if (topic === 'reward') {
      titleEl.textContent = '🎁 Pourquoi se fixer une récompense ?';
      bodyEl.innerHTML = `
        <div class="evo-info-content">
          <p><strong>Ce champ est optionnel</strong>, mais c'est une arme redoutable pour tenir tes 30 jours.</p>
          <p>Le cerveau humain fonctionne à la <strong>dopamine</strong> : l'hormone du plaisir, de l'élan et de la récompense. Si tu ne fais que des efforts sans jamais célébrer à la fin, ton cerveau finit par associer la discipline uniquement à une contrainte.</p>
          <p>Choisir une vraie récompense (un vêtement qui te fait plaisir, une sortie, un bon restaurant…) envoie un message clair à ton cerveau : <strong>« Bravo, l'effort paie ! »</strong> — et tu auras beaucoup plus d'énergie pour ton prochain objectif.</p>
        </div>
      `;
    } else {
      titleEl.textContent = '💡 Pourquoi avoir une motivation claire ?';
      bodyEl.innerHTML = `
        <div class="evo-info-content">
          <p><strong>Ce champ reste optionnel</strong>, mais il fait toute la différence dans ton <strong>mindset</strong> les jours où tu n'as pas envie.</p>
          <p>La motivation du début finit toujours par baisser : fatigue, stress, imprévus… À ce moment-là, ton cerveau cherche une excuse facile pour lâcher.</p>
          <p>Écrire et relire ton vrai <strong>« Pourquoi »</strong> te reconnecte directement à la personne que tu veux devenir et à ce que cet objectif change concrètement dans ta vie. C'est ça qui transforme une simple envie en vraie discipline.</p>
        </div>
      `;
    }
    document.getElementById('modalEvoInfo').classList.remove('hidden');
  }

  function closeEvoInfoModal() {
    document.getElementById('modalEvoInfo').classList.add('hidden');
  }

  function closeHabit30Modal() {
    editingHabit30Id = null;
    document.getElementById('modalHabit30').classList.add('hidden');
  }

  function getTraitDetailsList(trait) {
    if (!trait || typeof trait !== 'object') return [];
    if (Array.isArray(trait.details) && trait.details.length) {
      return trait.details.map((d) => String(d || '').trim()).filter(Boolean);
    }
    const legacy = typeof trait.note === 'string' ? trait.note.trim() : '';
    return legacy ? [legacy] : [];
  }

  function renderTraitDetailsDraft(ulId, arr, delBtnClass) {
    const ul = document.getElementById(ulId);
    if (!ul) return;
    ul.classList.toggle('hidden', arr.length === 0);
    ul.innerHTML = arr
      .map(
        (txt, idx) => `
          <li class="evo-detail-draft-item">
            <span class="evo-detail-draft-text">${escapeHtml(txt)}</span>
            <button type="button" class="btn-icon ${delBtnClass}" data-idx="${idx}" title="Retirer ce détail">✕</button>
          </li>
        `
      )
      .join('');
  }

  function commitTraitDetailDraft(inputId, arr, ulId, delBtnClass) {
    const input = document.getElementById(inputId);
    if (!input) return false;
    const val = input.value.trim().slice(0, 160);
    if (!val) return false;
    if (arr.length >= 25) {
      showToast('Maximum 25 détails par point.', true);
      return false;
    }
    arr.push(val);
    input.value = '';
    renderTraitDetailsDraft(ulId, arr, delBtnClass);
    return true;
  }

  function openSelfTraitModal(traitId, focusDetailInput = false) {
    const trait = ensureEvolutionExists().selfTraits.find((t) => t.id === traitId);
    if (!trait) return;
    editingSelfTraitId = trait.id;
    document.getElementById('editTraitLabel').value = trait.label || '';
    document.getElementById('editTraitCategory').value = trait.category || 'Discipline';
    document.getElementById('editTraitIssue').value = trait.issue || '';
    editTraitDetailsDraft = getTraitDetailsList(trait);
    document.getElementById('editTraitDetailInput').value = '';
    renderTraitDetailsDraft('editTraitDetailsList', editTraitDetailsDraft, 'btn-del-edit-trait-detail');
    syncLevelPillsUI('editTraitLevelPills', 'editTraitLevel', trait.level || 'improve');
    document.getElementById('modalSelfTrait').classList.remove('hidden');
    if (focusDetailInput) {
      setTimeout(() => document.getElementById('editTraitDetailInput').focus(), 20);
    }
  }

  function closeSelfTraitModal() {
    editingSelfTraitId = null;
    editTraitDetailsDraft = [];
    document.getElementById('modalSelfTrait').classList.add('hidden');
  }

  // ==================== CALCULATRICE EXPRESS ====================
  function formatCalcNum(num) {
    if (!Number.isFinite(num)) return 'Erreur';
    const clean = Number(num.toPrecision(12));
    return String(clean);
  }

  function updateCalcScreen() {
    const opSymbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };
    document.getElementById('calcDisplay').textContent = calcState.display.replace('.', ',');
    document.getElementById('calcExpr').textContent =
      calcState.prev !== null && calcState.op ? `${formatCalcNum(calcState.prev).replace('.', ',')} ${opSymbols[calcState.op] || calcState.op}` : '\u00A0';
  }

  function runCalcOperation(a, b, op) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') return b === 0 ? NaN : a / b;
    return b;
  }

  function handleCalcInput(type, val) {
    if (type === 'digit') {
      if (calcState.resetNext || calcState.display === 'Erreur') {
        calcState.display = val === '.' ? '0.' : val;
        calcState.resetNext = false;
      } else if (val === '.') {
        if (!calcState.display.includes('.')) calcState.display += '.';
      } else if (calcState.display === '0') {
        calcState.display = val;
      } else if (calcState.display.length < 14) {
        calcState.display += val;
      }
    } else if (type === 'op') {
      const cur = Number(calcState.display);
      if (!Number.isFinite(cur)) return;
      if (calcState.prev !== null && calcState.op && !calcState.resetNext) {
        const res = runCalcOperation(calcState.prev, cur, calcState.op);
        calcState.prev = res;
        calcState.display = formatCalcNum(res);
      } else {
        calcState.prev = cur;
      }
      calcState.op = val;
      calcState.resetNext = true;
    } else if (type === 'action') {
      if (val === 'clear') {
        calcState = { display: '0', prev: null, op: null, resetNext: false };
      } else if (val === 'back') {
        if (!calcState.resetNext && calcState.display.length > 1) {
          calcState.display = calcState.display.slice(0, -1);
          if (calcState.display === '-') calcState.display = '0';
        } else {
          calcState.display = '0';
        }
      } else if (val === 'sign') {
        const cur = Number(calcState.display);
        if (Number.isFinite(cur) && cur !== 0) calcState.display = formatCalcNum(-cur);
      } else if (val === 'percent') {
        const cur = Number(calcState.display);
        if (Number.isFinite(cur)) {
          const pctVal = calcState.prev !== null ? (calcState.prev * cur) / 100 : cur / 100;
          calcState.display = formatCalcNum(pctVal);
        }
      } else if (val === 'equals') {
        if (calcState.prev !== null && calcState.op) {
          const cur = Number(calcState.display);
          const res = runCalcOperation(calcState.prev, cur, calcState.op);
          calcState.display = formatCalcNum(res);
          calcState.prev = null;
          calcState.op = null;
          calcState.resetNext = true;
        }
      }
    }
    updateCalcScreen();
  }

  function renderSavingsSim() {
    const initialCapital = Number(document.getElementById('simInitial').value) || 0;
    const monthlyDeposit = Number(document.getElementById('simMonthly').value) || 0;
    const durVal = Number(document.getElementById('simDurationVal').value) || 0;
    const durUnit = document.getElementById('simDurationUnit').value;
    const annualRatePct = Number(document.getElementById('simRate').value) || 0;
    const months = durUnit === 'years' ? durVal * 12 : durVal;

    const sim = C.simulateSavingsGrowth({ initialCapital, monthlyDeposit, months, annualRatePct });
    const contribPct = sim.finalBalance > 0 ? Math.round((sim.totalContributed / sim.finalBalance) * 100) : 100;
    const interestPct = 100 - contribPct;

    document.getElementById('simResultBox').innerHTML = `
      <div class="calc-big-result val-pos">${money(sim.finalBalance)}</div>
      <p class="muted small">Au bout de ${sim.months} mois (${C.round2(sim.months / 12)} an(s))</p>
      <div class="summary-strip" style="margin-top:12px;">
        <span class="pill">De votre poche : <strong>${money(sim.totalContributed)}</strong></span>
        <span class="pill">Intérêts gagnés : <strong class="val-pos">+${money(sim.totalInterest)}</strong></span>
      </div>
      <div class="progress-track" style="height:10px;margin-top:8px;">
        <div class="progress-fill" style="width:${contribPct}%;background:var(--primary);"></div>
      </div>
      <p class="muted small" style="margin-top:6px;">${contribPct} % versements • ${interestPct} % intérêts</p>
    `;
  }

  function renderWorkHoursCalc() {
    const grossHourlyRate = Number(document.getElementById('workGrossHourly').value) || 0;
    const weeklyHours = Number(document.getElementById('workWeeklyHours').value) || 0;
    const nightHoursPerWeek = Number(document.getElementById('workNightHours').value) || 0;
    const nightBonusPct = Number(document.getElementById('workNightPct').value) || 0;
    const ot25Pct = Number(document.getElementById('workOt25Pct').value) || 0;
    const ot50Pct = Number(document.getElementById('workOt50Pct').value) || 0;
    const chargesPct = Number(document.getElementById('workChargesPct').value) || 0;
    const grossBonusMonth = Number(document.getElementById('workGrossBonus').value) || 0;
    const netAllowancesMonth = Number(document.getElementById('workNetAllowances').value) || 0;
    const purchasePrice = Number(document.getElementById('workPurchasePrice').value) || 0;

    const sal = C.computeFrenchSalarySummary({
      grossHourlyRate,
      weeklyHours,
      nightHoursPerWeek,
      nightBonusPct,
      ot25Pct,
      ot50Pct,
      chargesPct,
      grossBonusMonth,
      netAllowancesMonth,
      purchasePrice,
    });

    const lines = [
      `<div class="duo-stat"><span>Heures de base (${sal.baseHoursMonth} h)</span><strong>${money(sal.baseGrossMonth)} brut</strong></div>`,
    ];
    if (sal.ot25HoursMonth > 0) {
      lines.push(`<div class="duo-stat"><span>Heures sup +${ot25Pct}% (${sal.ot25HoursMonth} h)</span><strong>+${money(sal.ot25GrossMonth)} brut</strong></div>`);
    }
    if (sal.ot50HoursMonth > 0) {
      lines.push(`<div class="duo-stat"><span>Heures sup +${ot50Pct}% (${sal.ot50HoursMonth} h)</span><strong>+${money(sal.ot50GrossMonth)} brut</strong></div>`);
    }
    if (sal.nightHoursMonth > 0) {
      lines.push(`<div class="duo-stat"><span>Maj. nuit +${nightBonusPct}% (${sal.nightHoursMonth} h)</span><strong>+${money(sal.nightBonusMonth)} brut</strong></div>`);
    }
    if (sal.grossBonusMonth > 0) {
      lines.push(`<div class="duo-stat"><span>Primes brutes</span><strong>+${money(sal.grossBonusMonth)} brut</strong></div>`);
    }
    lines.push(`<div class="duo-stat"><span>Total Brut mensuel</span><strong>${money(sal.totalGrossMonth)}</strong></div>`);
    lines.push(`<div class="duo-stat"><span>Cotisations (-${chargesPct}%)</span><strong class="val-neg">-${money(sal.socialChargesMonth)}</strong></div>`);
    if (sal.netAllowancesMonth > 0) {
      lines.push(`<div class="duo-stat"><span>Paniers repas / Indemnités nettes</span><strong class="val-pos">+${money(sal.netAllowancesMonth)}</strong></div>`);
    }

    document.getElementById('workResultBox').innerHTML = `
      <div class="calc-big-result val-pos">${money(sal.netMonth)} <span style="font-size:1rem;font-weight:600;">/ mois</span></div>
      <p class="muted small">Soit <strong>${money(sal.netWeek)} / semaine</strong> • Taux net réel : <strong>${money(sal.effectiveNetHourly)} / h</strong></p>
      <div class="duo-person-box" style="margin-top:12px;">
        ${lines.join('')}
      </div>
    `;

    const purEl = document.getElementById('workPurchaseResult');
    if (purchasePrice > 0 && sal.effectiveNetHourly > 0) {
      const wt = sal.purchaseWorkTime;
      purEl.innerHTML = `Cet achat coûte <strong>${wt.wholeHours} h ${String(wt.minutes).padStart(2, '0')} min</strong> de votre travail (${wt.workDays7h} j).`;
    } else {
      purEl.textContent = '';
    }
  }

  function renderDiscountCalc() {
    const price = Number(document.getElementById('discPrice').value) || 0;
    const pct = Number(document.getElementById('discPercent').value) || 0;
    const res = C.computeDiscountPrice(price, pct);

    document.getElementById('discResultBox').innerHTML = `
      <div class="calc-big-result val-pos">${money(res.finalPrice)}</div>
      <div class="summary-strip" style="margin-top:12px;">
        <span class="pill">Prix initial : <strong>${money(price)}</strong></span>
        <span class="pill">Économie : <strong class="val-pos">-${money(res.savedAmount)}</strong></span>
      </div>
    `;
  }

  function ensureWorkLogsExists() {
    if (!Array.isArray(state.workLogs)) state.workLogs = [];
    return state.workLogs;
  }

  function renderWorkTimeClock() {
    if (!state) return;
    const logs = ensureWorkLogsExists();
    const y = Number(clockMonthIso.slice(0, 4));
    const mIdx = Number(clockMonthIso.slice(5, 7)) - 1;
    const titleEl = document.getElementById('clockMonthTitle');
    if (titleEl) titleEl.textContent = `${C.MONTH_NAMES[mIdx] || clockMonthIso} ${y}`;

    const logDateEl = document.getElementById('clockLogDate');
    if (logDateEl && (!logDateEl.value || !logDateEl.value.startsWith(clockMonthIso))) {
      const todayIso = getTodayIso();
      logDateEl.value = todayIso.startsWith(clockMonthIso) ? todayIso : `${clockMonthIso}-01`;
    }

    const res = C.computeWorkMonthSummary(logs, clockMonthIso);
    const sumEl = document.getElementById('workClockSummaryBox');
    if (sumEl) {
      sumEl.innerHTML = `
        <div class="calc-big-result val-pos">${escapeHtml(res.totalWorkedLabel)} <span style="font-size:0.95rem;font-weight:600;">travaillées</span></div>
        <p class="muted small">${res.daysCount} journée(s) pointée(s) • Soit <strong>${res.totalWorkedHoursDecimal} h</strong> (pauses déduites)</p>
        <div class="duo-person-box" style="margin-top:10px;">
          <div class="duo-stat"><span>Temps total travaillé</span><strong>${escapeHtml(res.totalWorkedLabel)}</strong></div>
          <div class="duo-stat"><span>Pauses déduites</span><strong>${escapeHtml(res.totalBreakLabel)}</strong></div>
          <div class="duo-stat"><span>Jours pointés ce mois</span><strong>${res.daysCount} jour(s)</strong></div>
        </div>
      `;
    }

    const listEl = document.getElementById('workClockLogsList');
    if (listEl) {
      if (!res.days.length) {
        listEl.innerHTML = '<p class="muted small">Aucune journée pointée sur ce mois. Remplissez Début, Fin et Pause ci-dessus.</p>';
      } else {
        listEl.innerHTML = [...res.days]
          .reverse()
          .map((d) => {
            const metaParts = [];
            if (d.breakMinutes > 0) metaParts.push(`☕ Pause ${d.breakLabel}`);
            if (d.note) metaParts.push(escapeHtml(d.note));
            return `
              <div class="charge-line-item" data-wlog-id="${escapeHtml(d.id)}">
                <div class="charge-line-top">
                  <div class="charge-line-info">
                    <strong class="charge-line-name">📅 ${formatShortFrDate(d.date)} • ${escapeHtml(d.startTime)} → ${escapeHtml(d.endTime)}</strong>
                    <span class="charge-line-meta">Net : <strong>${escapeHtml(d.workedLabel)}</strong>${metaParts.length ? ` • ${metaParts.join(' • ')}` : ''}</span>
                  </div>
                  <button type="button" class="btn-icon btn-del-wlog" title="Supprimer cette journée">🗑</button>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  function renderCalcModule() {
    document.querySelectorAll('.calc-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.calcTab === activeCalcTab);
    });
    document.querySelectorAll('.calc-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `calc-panel-${activeCalcTab}`);
    });
    updateCalcScreen();
    renderSavingsSim();
    renderWorkHoursCalc();
    renderDiscountCalc();
    renderWorkTimeClock();
  }

  // ==================== MON COFFRE PRIVÉ (PIN + INFOS + IMAGES) ====================
  function ensureVaultExists() {
    if (!state.vault || typeof state.vault !== 'object') {
      state.vault = { pinHash: '', pinLength: 4, biometricEnabled: true, items: [] };
    }
    if (!Array.isArray(state.vault.items)) state.vault.items = [];
    state.vault.pinLength = Number(state.vault.pinLength) === 6 ? 6 : 4;
    if (typeof state.vault.biometricEnabled !== 'boolean') state.vault.biometricEnabled = true;
    return state.vault;
  }

  function renderVaultPinDots(targetLen) {
    const dots = [];
    for (let i = 0; i < targetLen; i++) {
      dots.push(`<span class="vault-pin-dot ${i < vaultPinBuffer.length ? 'filled' : ''}"></span>`);
    }
    document.getElementById('vaultPinDots').innerHTML = dots.join('');
  }

  function setVaultPinError(msg) {
    const el = document.getElementById('vaultPinError');
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
    } else {
      el.textContent = msg;
      el.classList.remove('hidden');
    }
  }

  let midnightTimer = null;
  function scheduleMidnightAutoSave() {
    clearTimeout(midnightTimer);
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5, 0);
    const msUntil = Math.max(60000, nextMidnight.getTime() - now.getTime());
    midnightTimer = setTimeout(() => {
      if (state) {
        saveNow(false);
      }
      scheduleMidnightAutoSave();
    }, msUntil);
  }

  function lockVaultNow(silent = false) {
    clearTimeout(vaultAutoLockTimer);
    vaultAutoLockTimer = null;
    vaultUnlocked = false;
    vaultPinBuffer = '';
    vaultRevealedIds.clear();
    setVaultPinError('');
    if (MB && typeof MB.setScreenPrivacy === 'function') {
      MB.setScreenPrivacy(false);
    }
    if (!silent) {
      renderVaultModule();
      showToast('Coffre verrouillé.');
    }
  }

  function resetVaultAutoLockTimer() {
    clearTimeout(vaultAutoLockTimer);
    vaultAutoLockTimer = null;
    if (!vaultUnlocked || activeModule !== 'vault' || !state || !state.settings) return;
    const secs = Number(state.settings.vaultAutoLockSeconds ?? 120);
    if (!Number.isFinite(secs) || secs <= 0) return;
    vaultAutoLockTimer = setTimeout(() => {
      if (vaultUnlocked) {
        lockVaultNow(false);
        showToast('Coffre verrouillé automatiquement après inactivité.');
      }
    }, secs * 1000);
  }

  function formatShortFrDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  }

  async function triggerVaultBiometricUnlock() {
    const vault = ensureVaultExists();
    if (!biometricAvailable || !vault.pinHash || vault.biometricEnabled === false || vaultUnlocked || biometricInFlight) {
      return;
    }
    if (!MB || typeof MB.authenticateBiometric !== 'function') return;
    biometricInFlight = true;
    try {
      const res = await MB.authenticateBiometric('Mon Coffre Privé', 'Touchez le capteur d\'empreinte Samsung');
      if (res && res.authenticated) {
        vaultPinBuffer = '';
        vaultUnlocked = true;
        setVaultPinError('');
        renderVaultModule();
        showToast('Coffre déverrouillé par empreinte !');
      }
    } finally {
      biometricInFlight = false;
    }
  }

  function renderVaultModule() {
    const vault = ensureVaultExists();
    const isSetup = !vault.pinHash;

    document.getElementById('vaultLockView').classList.toggle('hidden', vaultUnlocked);
    document.getElementById('vaultUnlockedView').classList.toggle('hidden', !vaultUnlocked);

    const bioUnlockBtn = document.getElementById('btnVaultBiometricUnlock');
    if (bioUnlockBtn) {
      const showBioBtn = !vaultUnlocked && !isSetup && biometricAvailable && vault.biometricEnabled !== false;
      bioUnlockBtn.classList.toggle('hidden', !showBioBtn);
    }

    const bioToggleBtn = document.getElementById('btnToggleVaultBio');
    if (bioToggleBtn) {
      bioToggleBtn.classList.toggle('hidden', !biometricAvailable);
      bioToggleBtn.textContent = vault.biometricEnabled !== false ? '👆 Empreinte : ON' : '👆 Empreinte : OFF';
      bioToggleBtn.classList.toggle('active', vault.biometricEnabled !== false);
    }

    if (!vaultUnlocked) {
      if (MB && typeof MB.setScreenPrivacy === 'function') {
        MB.setScreenPrivacy(false);
      }
      clearTimeout(vaultAutoLockTimer);
      vaultAutoLockTimer = null;
      document.getElementById('vaultPinLenWrap').classList.toggle('hidden', !isSetup || Boolean(vaultSetupFirstPin));
      document.querySelectorAll('.vault-len-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.pinLen) === vaultSetupPinLen);
      });

      const targetLen = isSetup ? vaultSetupPinLen : vault.pinLength;
      document.getElementById('vaultLockIcon').textContent = isSetup ? '🛡️' : '🔐';
      if (isSetup) {
        document.getElementById('vaultLockTitle').textContent = vaultSetupFirstPin
          ? 'Confirmez votre code PIN'
          : 'Créer votre code PIN';
        document.getElementById('vaultLockSub').textContent = vaultSetupFirstPin
          ? `Retapez le même code à ${targetLen} chiffres pour confirmer.`
          : `Choisissez 4 ou 6 chiffres pour protéger vos documents et infos privées.`;
        document.getElementById('btnVaultPinSubmit').textContent = vaultSetupFirstPin ? 'Valider le coffre' : 'Continuer';
      } else {
        document.getElementById('vaultLockTitle').textContent = 'Coffre verrouillé';
        document.getElementById('vaultLockSub').textContent = `Entrez votre code PIN à ${targetLen} chiffres.`;
        document.getElementById('btnVaultPinSubmit').textContent = 'Déverrouiller';
      }
      renderVaultPinDots(targetLen);
      return;
    }

    resetVaultAutoLockTimer();
    if (MB && typeof MB.setScreenPrivacy === 'function') {
      MB.setScreenPrivacy(true);
    }

    // Expiration alerts banner (within 60 days or expired)
    const expSummary = C.getVaultExpirationAlerts(vault.items, getTodayIso(), 60);
    const alertMap = new Map(expSummary.alerts.map((a) => [a.id, a]));
    const banner = document.getElementById('vaultExpiryBanner');
    if (banner) {
      if (expSummary.totalAlerts === 0) {
        banner.classList.add('hidden');
        banner.innerHTML = '';
      } else {
        banner.classList.remove('hidden');
        const chipsHtml = expSummary.alerts
          .slice(0, 5)
          .map((al) => {
            const label =
              al.daysLeft < 0
                ? `Expiré (${Math.abs(al.daysLeft)} j)`
                : al.daysLeft === 0
                  ? 'Expire aujourd\'hui'
                  : `Dans ${al.daysLeft} j`;
            return `<button type="button" class="vault-exp-chip ${al.severity}" data-open-vault-id="${escapeHtml(al.id)}"><strong>${escapeHtml(al.title)}</strong> : ${label}</button>`;
          })
          .join('');
        banner.innerHTML = `
          <div class="vault-expiry-banner-head">
            <span>⚠️ <strong>${expSummary.totalAlerts} document(s)</strong> expiré(s) ou proche(s) d'expiration (&lt; 2 mois)</span>
          </div>
          <div class="vault-expiry-chips">${chipsHtml}</div>
        `;
      }
    }

    // Unlocked view
    const search = (document.getElementById('filterVaultSearch').value || '').trim().toLowerCase();
    document.querySelectorAll('#vaultCatFilter .note-cat-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.vaultCat === activeVaultCat);
    });

    const filtered = [...vault.items]
      .filter((item) => {
        if (activeVaultCat !== 'all' && item.category !== activeVaultCat) return false;
        if (search) {
          const hay = `${item.title || ''} ${item.secretText || ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const catMeta = {
      docs: '🪪 Papier / Photo',
      bank: '💳 Banque / IBAN',
      codes: '🔑 Codes',
      other: '📄 Autre',
    };

    const grid = document.getElementById('vaultGrid');
    if (!filtered.length) {
      grid.innerHTML = `
        <div class="card notes-empty-card">
          <p class="muted">${vault.items.length ? 'Aucun élément trouvé.' : 'Votre coffre est vide. Cliquez sur « + Ajouter » pour enregistrer un code, un IBAN ou des photos (carte d\'identité, carte grise...).'}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((item) => {
        const revealed = vaultRevealedIds.has(item.id);
        const secret = (item.secretText || '').trim();
        const images = Array.isArray(item.images) ? item.images : [];
        const pdfs = Array.isArray(item.pdfs) ? item.pdfs : [];
        const expAlert = alertMap.get(item.id);
        let expBadgeHtml = '';
        if (item.expiresAt) {
          if (expAlert) {
            const msg =
              expAlert.daysLeft < 0
                ? `⚠️ Expiré (${formatShortFrDate(item.expiresAt)})`
                : expAlert.daysLeft === 0
                  ? '⚠️ Expire aujourd\'hui !'
                  : `⏳ Expire dans ${expAlert.daysLeft} j`;
            expBadgeHtml = `<span class="badge vault-exp-${expAlert.severity}">${escapeHtml(msg)}</span>`;
          } else {
            expBadgeHtml = `<span class="badge">📅 Exp. ${formatShortFrDate(item.expiresAt)}</span>`;
          }
        }
        const pdfsHtml = pdfs.length
          ? `<div class="vault-pdf-list">${pdfs
              .map(
                (p, pIdx) => `
                  <div class="vault-pdf-pill">
                    <span class="vault-pdf-name">📄 ${escapeHtml(p.name || 'Document.pdf')} <span class="muted small">(${p.pageCount || 1} p.)</span></span>
                    <div class="inline-actions" style="gap:4px;flex-shrink:0;">
                      <button type="button" class="btn btn-secondary btn-sm btn-vault-open-pdf" data-vault-pdf-idx="${pIdx}">👁 Ouvrir</button>
                      <button type="button" class="btn btn-primary btn-sm btn-vault-dl-pdf" data-vault-pdf-idx="${pIdx}" title="Télécharger / Partager">⬇</button>
                    </div>
                  </div>
                `
              )
              .join('')}</div>`
          : '';
        const imgsHtml = images.length
          ? `<div class="vault-thumb-strip">${images
              .map(
                (img, idx) =>
                  `<button type="button" class="vault-thumb-btn" data-vault-img-idx="${idx}" title="${escapeHtml(img.name || 'Voir image')}"><img src="${img.dataUrl}" alt="${escapeHtml(img.name || 'Document')}" /></button>`
              )
              .join('')}</div>`
          : '';

        return `
          <article class="card vault-item-card" data-vault-id="${escapeHtml(item.id)}">
            <div class="note-card-top">
              <div class="inline-actions" style="gap:6px;flex-wrap:wrap;">
                <span class="badge">${catMeta[item.category] || '📄 Autre'}</span>
                ${expBadgeHtml}
              </div>
              <div class="inline-actions" style="gap:4px;">
                ${secret ? `<button type="button" class="btn-icon btn-vault-reveal" title="${revealed ? 'Masquer' : 'Afficher'}">${revealed ? '🙈' : '👁️'}</button>` : ''}
                ${secret ? '<button type="button" class="btn-icon btn-vault-copy" title="Copier">📋</button>' : ''}
                <button type="button" class="btn btn-secondary btn-sm btn-edit-vault">✏️ Modifier</button>
              </div>
            </div>
            <h3 class="note-card-title">${escapeHtml(item.title)}</h3>
            ${
              secret
                ? `<div class="vault-secret-box ${revealed ? '' : 'masked'}">${revealed ? escapeHtml(secret) : '••••••••••••••••'}</div>`
                : ''
            }
            ${pdfsHtml}
            ${imgsHtml}
          </article>
        `;
      })
      .join('');
  }

  function submitVaultPinAttempt() {
    const vault = ensureVaultExists();
    const isSetup = !vault.pinHash;
    const expectedLen = isSetup ? vaultSetupPinLen : vault.pinLength;

    if (vaultPinBuffer.length !== expectedLen) {
      setVaultPinError(`Entrez ${expectedLen} chiffres.`);
      return;
    }

    if (isSetup) {
      if (!vaultSetupFirstPin) {
        vaultSetupFirstPin = vaultPinBuffer;
        vaultPinBuffer = '';
        setVaultPinError('');
        renderVaultModule();
        return;
      }
      if (vaultPinBuffer !== vaultSetupFirstPin) {
        vaultSetupFirstPin = '';
        vaultPinBuffer = '';
        setVaultPinError('Les deux codes ne correspondent pas. Recommencez.');
        renderVaultModule();
        return;
      }
      vault.pinLength = expectedLen;
      vault.pinHash = hashVaultPin(vaultPinBuffer);
      vaultSetupFirstPin = '';
      vaultPinBuffer = '';
      vaultUnlocked = true;
      setVaultPinError('');
      renderVaultModule();
      scheduleSave();
      showToast('Code PIN créé et coffre déverrouillé !');
      return;
    }

    if (hashVaultPin(vaultPinBuffer) === vault.pinHash) {
      vaultPinBuffer = '';
      vaultUnlocked = true;
      setVaultPinError('');
      renderVaultModule();
    } else {
      vaultPinBuffer = '';
      setVaultPinError('Code PIN incorrect.');
      renderVaultModule();
    }
  }

  function renderVaultModalImagesDraft() {
    const wrap = document.getElementById('vaultModalImages');
    if (!vaultModalImagesDraft.length) {
      wrap.innerHTML = '<span class="muted small">Aucune photo ajoutée.</span>';
      return;
    }
    wrap.innerHTML = vaultModalImagesDraft
      .map(
        (img, idx) => `
          <div class="vault-modal-thumb">
            <img src="${img.dataUrl}" alt="${escapeHtml(img.name || 'Image')}" />
            <button type="button" class="vault-thumb-remove" data-draft-idx="${idx}" title="Retirer">✕</button>
          </div>
        `
      )
      .join('');
  }

  function renderVaultModalPdfsDraft() {
    const wrap = document.getElementById('vaultModalPdfs');
    if (!wrap) return;
    if (!vaultModalPdfsDraft.length) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = vaultModalPdfsDraft
      .map(
        (p, idx) => `
          <div class="vault-pdf-pill">
            <span class="vault-pdf-name">📄 ${escapeHtml(p.name)} <span class="muted small">(${p.pageCount || 1} p.)</span></span>
            <button type="button" class="btn btn-ghost btn-sm btn-remove-vault-pdf" data-draft-pdf-idx="${idx}" title="Supprimer">✕</button>
          </div>
        `
      )
      .join('');
  }

  function processScanCanvas(rawDataUrl, rotationDeg = 0, mode = 'color') {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Impossible de traiter l\'image scannée.'));
      img.onload = () => {
        const maxDim = 1550;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const rot = ((rotationDeg % 360) + 360) % 360;
        const swap = rot === 90 || rot === 270;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, swap ? h : w);
        canvas.height = Math.max(1, swap ? w : h);
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();

        if (mode !== 'original') {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          // Sample histogram for white paper normalization
          const bins = new Uint32Array(256);
          for (let i = 0; i < d.length; i += 16) {
            const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            bins[lum] += 1;
          }
          const totalSamples = Math.max(1, Math.floor(d.length / 16));
          let acc = 0;
          let lowP = 18;
          let highP = 230;
          for (let b = 0; b < 256; b++) {
            acc += bins[b];
            if (acc >= totalSamples * 0.05) {
              lowP = b;
              break;
            }
          }
          acc = 0;
          for (let b = 0; b < 256; b++) {
            acc += bins[b];
            if (acc >= totalSamples * 0.88) {
              highP = b;
              break;
            }
          }
          const lo = Math.min(lowP, 95);
          const hi = Math.max(lo + 40, Math.min(250, highP));
          const span = hi - lo;

          if (mode === 'bw') {
            for (let i = 0; i < d.length; i += 4) {
              const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              let norm = (lum - lo) / span;
              norm = Math.max(0, Math.min(1, norm));
              // S-curve contrast boost for crisp text & white paper
              norm = norm < 0.52 ? Math.pow(norm, 1.45) : 1 - Math.pow(1 - norm, 1.65);
              const v = Math.round(norm * 255);
              d[i] = v;
              d[i + 1] = v;
              d[i + 2] = v;
            }
          } else {
            // Color document scan mode: lift white background & sharpen ink colors
            for (let i = 0; i < d.length; i += 4) {
              for (let c = 0; c < 3; c++) {
                let n = (d[i + c] - lo * 0.7) / Math.max(40, hi - lo * 0.7);
                n = Math.max(0, Math.min(1, n));
                n = n > 0.72 ? 0.72 + (n - 0.72) * 1.15 : n * 0.96;
                d[i + c] = Math.min(255, Math.max(0, Math.round(n * 255)));
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = rawDataUrl;
    });
  }

  function renderVaultScanStage() {
    const stage = document.getElementById('vaultScanStage');
    const pagesEl = document.getElementById('vaultScanPages');
    const countEl = document.getElementById('vaultScanCount');
    if (!stage || !pagesEl) return;

    stage.classList.toggle('hidden', vaultScanPagesDraft.length === 0);
    if (countEl) countEl.textContent = String(vaultScanPagesDraft.length);
    document.querySelectorAll('#vaultScanFilterPills [data-scan-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scanFilter === vaultScanFilter);
    });

    pagesEl.innerHTML = vaultScanPagesDraft
      .map(
        (pg, idx) => `
          <div class="vault-scan-page-card" data-scan-idx="${idx}">
            <img src="${pg.processedDataUrl}" alt="Page ${idx + 1}" />
            <div class="vault-scan-page-bar">
              <span>P.${idx + 1}</span>
              <div>
                <button type="button" class="vault-scan-mini-btn btn-crop-scan" data-scan-idx="${idx}" title="Recadrer les 4 coins">✂️</button>
                <button type="button" class="vault-scan-mini-btn btn-rotate-scan" data-scan-idx="${idx}" title="Pivoter 90°">↻</button>
                <button type="button" class="vault-scan-mini-btn btn-del-scan" data-scan-idx="${idx}" title="Retirer">✕</button>
              </div>
            </div>
          </div>
        `
      )
      .join('');
  }

  function perspectiveWarpImage(rawDataUrl, normCorners) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Impossible de recadrer cette image.'));
      img.onload = () => {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const pts = normCorners.map((p) => ({
          x: Math.max(0, Math.min(iw - 1, p.x * iw)),
          y: Math.max(0, Math.min(ih - 1, p.y * ih)),
        }));
        const [p0, p1, p2, p3] = pts;
        const wTop = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const wBot = Math.hypot(p2.x - p3.x, p2.y - p3.y);
        const hLeft = Math.hypot(p3.x - p0.x, p3.y - p0.y);
        const hRight = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        let outW = Math.max(80, Math.round((wTop + wBot) / 2));
        let outH = Math.max(80, Math.round((hLeft + hRight) / 2));
        const maxSide = 1400;
        if (outW > maxSide || outH > maxSide) {
          const r = Math.min(maxSide / outW, maxSide / outH);
          outW = Math.max(60, Math.round(outW * r));
          outH = Math.max(60, Math.round(outH * r));
        }

        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = iw;
        srcCanvas.height = ih;
        const sctx = srcCanvas.getContext('2d');
        sctx.drawImage(img, 0, 0);
        const srcData = sctx.getImageData(0, 0, iw, ih).data;

        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const octx = outCanvas.getContext('2d');
        const outImg = octx.createImageData(outW, outH);
        const dstData = outImg.data;

        const dx1 = p1.x - p2.x;
        const dx2 = p3.x - p2.x;
        const dx3 = p0.x - p1.x + p2.x - p3.x;
        const dy1 = p1.y - p2.y;
        const dy2 = p3.y - p2.y;
        const dy3 = p0.y - p1.y + p2.y - p3.y;
        const det = dx1 * dy2 - dx2 * dy1;
        let a, b, c, d, e, f, g, h;
        if (Math.abs(det) < 1e-5) {
          g = 0;
          h = 0;
          a = p1.x - p0.x;
          b = p3.x - p0.x;
          c = p0.x;
          d = p1.y - p0.y;
          e = p3.y - p0.y;
          f = p0.y;
        } else {
          g = (dx3 * dy2 - dx2 * dy3) / det;
          h = (dx1 * dy3 - dx3 * dy1) / det;
          a = p1.x - p0.x + g * p1.x;
          b = p3.x - p0.x + h * p3.x;
          c = p0.x;
          d = p1.y - p0.y + g * p1.y;
          e = p3.y - p0.y + h * p3.y;
          f = p0.y;
        }

        for (let y = 0; y < outH; y++) {
          const v = outH > 1 ? y / (outH - 1) : 0;
          for (let x = 0; x < outW; x++) {
            const u = outW > 1 ? x / (outW - 1) : 0;
            const denom = 1 + g * u + h * v || 1;
            const sx = (a * u + b * v + c) / denom;
            const sy = (d * u + e * v + f) / denom;
            const x0 = Math.max(0, Math.min(iw - 1, Math.floor(sx)));
            const y0 = Math.max(0, Math.min(ih - 1, Math.floor(sy)));
            const x1 = Math.min(iw - 1, x0 + 1);
            const y1 = Math.min(ih - 1, y0 + 1);
            const fx = sx - x0;
            const fy = sy - y0;

            const idx00 = (y0 * iw + x0) * 4;
            const idx10 = (y0 * iw + x1) * 4;
            const idx01 = (y1 * iw + x0) * 4;
            const idx11 = (y1 * iw + x1) * 4;
            const dstIdx = (y * outW + x) * 4;

            for (let ch = 0; ch < 3; ch++) {
              const top = srcData[idx00 + ch] * (1 - fx) + srcData[idx10 + ch] * fx;
              const bot = srcData[idx01 + ch] * (1 - fx) + srcData[idx11 + ch] * fx;
              dstData[dstIdx + ch] = Math.round(top * (1 - fy) + bot * fy);
            }
            dstData[dstIdx + 3] = 255;
          }
        }
        octx.putImageData(outImg, 0, 0);
        resolve(outCanvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = rawDataUrl;
    });
  }

  function drawVaultCropOverlay() {
    if (!vaultCropState) return;
    const canvas = document.getElementById('vaultCropCanvas');
    if (!canvas || !vaultCropState.img) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(vaultCropState.img, 0, 0, w, h);

    const pts = vaultCropState.corners.map((p) => ({ x: p.x * w, y: p.y * h }));
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.fill('evenodd');

    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
    ctx.closePath();
    ctx.stroke();

    pts.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = vaultCropState.dragIdx === idx ? '#0f766e' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#14b8a6';
      ctx.stroke();
    });
    ctx.restore();
  }

  function openVaultCropModal(scanIdx) {
    const pg = vaultScanPagesDraft[scanIdx];
    if (!pg) return;
    const rawUrl = pg.sourceRawDataUrl || pg.originalDataUrl;
    const img = new Image();
    img.onload = () => {
      const canvas = document.getElementById('vaultCropCanvas');
      const maxW = Math.min(540, Math.max(260, window.innerWidth - 64));
      const maxH = Math.min(460, Math.max(260, Math.round(window.innerHeight * 0.56)));
      const ratio = Math.min(maxW / img.width, maxH / img.height);
      canvas.width = Math.max(160, Math.round(img.width * ratio));
      canvas.height = Math.max(160, Math.round(img.height * ratio));
      vaultCropState = {
        scanIdx,
        img,
        rawUrl,
        corners: pg.corners
          ? pg.corners.map((c) => ({ ...c }))
          : [
              { x: 0.06, y: 0.06 },
              { x: 0.94, y: 0.06 },
              { x: 0.94, y: 0.94 },
              { x: 0.06, y: 0.94 },
            ],
        dragIdx: -1,
      };
      drawVaultCropOverlay();
      document.getElementById('modalVaultCrop').classList.remove('hidden');
    };
    img.src = rawUrl;
  }

  function closeVaultCropModal() {
    document.getElementById('modalVaultCrop').classList.add('hidden');
    vaultCropState = null;
  }

  async function reprocessAllScanPages() {
    for (const pg of vaultScanPagesDraft) {
      pg.processedDataUrl = await processScanCanvas(pg.originalDataUrl, pg.rotation, vaultScanFilter);
    }
    renderVaultScanStage();
  }

  async function handleVaultScanFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const file of files) {
      if (vaultScanPagesDraft.length >= 12) {
        showToast('Maximum 12 pages par PDF scanné.', true);
        break;
      }
      try {
        const rawDataUrl = await compressImageFile(file, 1600, 0.9);
        const processedDataUrl = await processScanCanvas(rawDataUrl, 0, vaultScanFilter);
        vaultScanPagesDraft.push({
          id: uid('pg'),
          sourceRawDataUrl: rawDataUrl,
          originalDataUrl: rawDataUrl,
          corners: null,
          rotation: 0,
          processedDataUrl,
        });
      } catch (err) {
        showToast(err.message || 'Impossible de scanner cette photo.', true);
      }
    }
    renderVaultScanStage();
  }

  function commitScannedPagesToPdfDraft(docTitle) {
    if (!vaultScanPagesDraft.length) return null;
    if (!CVP || typeof CVP.generateScannedDocumentPdfDataUrl !== 'function') {
      throw new Error('Générateur PDF indisponible.');
    }
    const safeBase = String(docTitle || 'Document_scanne')
      .trim()
      .replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 60) || 'Document_scanne';
    const fileName = `${safeBase}.pdf`;
    const pages = vaultScanPagesDraft.map((p) => p.processedDataUrl);
    const dataUrl = CVP.generateScannedDocumentPdfDataUrl(pages, docTitle || safeBase);
    const pdfEntry = {
      id: uid('vpdf'),
      name: fileName,
      pageCount: pages.length,
      dataUrl,
    };
    vaultModalPdfsDraft.push(pdfEntry);
    vaultScanPagesDraft = [];
    renderVaultScanStage();
    renderVaultModalPdfsDraft();
    return pdfEntry;
  }

  function openOrDownloadVaultPdf(pdfObj, forceDownload = false) {
    if (!pdfObj || !pdfObj.dataUrl) return;
    const filename = pdfObj.name || 'Document_scanne.pdf';
    if (forceDownload || (MB && typeof MB.isNativeAndroid === 'function' && MB.isNativeAndroid())) {
      if (MB && typeof MB.saveOrShareFile === 'function') {
        MB.saveOrShareFile(pdfObj.dataUrl, filename, 'application/pdf', true).catch((err) => {
          showToast(err.message || 'Impossible d\'ouvrir le PDF.', true);
        });
      }
      return;
    }
    try {
      const b64 = String(pdfObj.dataUrl).split(',')[1] || '';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener');
      if (!win) {
        MB.saveOrShareFile(pdfObj.dataUrl, filename, 'application/pdf', true);
      } else {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      }
    } catch {
      MB.saveOrShareFile(pdfObj.dataUrl, filename, 'application/pdf', true);
    }
  }

  function openVaultItemModal(itemId = null) {
    const vault = ensureVaultExists();
    const existing = itemId ? vault.items.find((i) => i.id === itemId) : null;
    document.getElementById('vaultEditId').value = existing ? existing.id : '';
    document.getElementById('modalVaultItemTitle').textContent = existing ? 'Modifier dans le coffre' : 'Ajouter dans le coffre';
    document.getElementById('vaultItemTitle').value = existing ? existing.title : '';
    document.getElementById('vaultItemCat').value = existing ? existing.category : 'docs';
    const expEl = document.getElementById('vaultItemExpiresAt');
    if (expEl) expEl.value = existing && existing.expiresAt ? existing.expiresAt : '';
    document.getElementById('vaultItemSecret').value = existing ? existing.secretText : '';
    vaultModalImagesDraft = existing && Array.isArray(existing.images) ? existing.images.map((im) => ({ ...im })) : [];
    vaultModalPdfsDraft = existing && Array.isArray(existing.pdfs) ? existing.pdfs.map((p) => ({ ...p })) : [];
    vaultScanPagesDraft = [];
    vaultScanFilter = 'color';
    renderVaultModalImagesDraft();
    renderVaultModalPdfsDraft();
    renderVaultScanStage();
    document.getElementById('btnDeleteVaultInModal').classList.toggle('hidden', !existing);
    document.getElementById('modalVaultItem').classList.remove('hidden');
  }

  function closeVaultItemModal() {
    document.getElementById('modalVaultItem').classList.add('hidden');
  }

  let currentViewedVaultImage = null;

  function openVaultImageViewer(title, imgObj) {
    currentViewedVaultImage = {
      name: ((imgObj.name || title || 'document').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.jpg$/i, '') || 'document') + '.jpg',
      dataUrl: imgObj.dataUrl,
    };
    document.getElementById('vaultViewerTitle').textContent = title || imgObj.name || 'Document';
    document.getElementById('vaultViewerImg').src = imgObj.dataUrl;
    document.getElementById('modalVaultImageViewer').classList.remove('hidden');
  }

  function closeVaultImageViewer() {
    document.getElementById('modalVaultImageViewer').classList.add('hidden');
  }

  function openVaultPinChangeModal() {
    document.getElementById('pinCurrentInput').value = '';
    document.getElementById('pinNewInput').value = '';
    document.getElementById('pinConfirmInput').value = '';
    document.getElementById('pinNewLen').value = String(ensureVaultExists().pinLength || 4);
    document.getElementById('modalVaultPinChange').classList.remove('hidden');
  }

  function closeVaultPinChangeModal() {
    document.getElementById('modalVaultPinChange').classList.add('hidden');
  }

  // ==================== MON CV (3 MODÈLES + PDF) ====================
  function createDefaultCvStyle() {
    return {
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
    };
  }

  function ensureCvExists() {
    if (!state.cv || typeof state.cv !== 'object') {
      state.cv = {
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
        style: createDefaultCvStyle(),
      };
    }
    if (!Array.isArray(state.cv.permits)) state.cv.permits = [];
    if (!Array.isArray(state.cv.jobs)) state.cv.jobs = [];
    if (!Array.isArray(state.cv.education)) state.cv.education = [];
    if (!Array.isArray(state.cv.skills)) state.cv.skills = [];
    if (!Array.isArray(state.cv.languages)) state.cv.languages = [];
    if (!Array.isArray(state.cv.atsKeywords)) state.cv.atsKeywords = [];
    if (typeof state.cv.atsVisibleFooter !== 'boolean') state.cv.atsVisibleFooter = true;
    if (!state.cv.style || typeof state.cv.style !== 'object') {
      state.cv.style = createDefaultCvStyle();
    } else {
      state.cv.style = { ...createDefaultCvStyle(), ...state.cv.style };
    }
    if (!state.cv.coverLetter || typeof state.cv.coverLetter !== 'object') {
      state.cv.coverLetter = {
        template: 'formelle',
        company: '',
        recipient: 'Madame, Monsieur',
        jobTitle: '',
        locationDate: '',
        body: '',
      };
    }
    return state.cv;
  }

  function ensureJobAppsExists() {
    if (!Array.isArray(state.jobApplications)) state.jobApplications = [];
    return state.jobApplications;
  }

  function fitSheetA4Scale(viewportId, scaleBoxId, inlineElId) {
    const viewport = document.getElementById(viewportId);
    const scaleBox = document.getElementById(scaleBoxId);
    const inlineEl = document.getElementById(inlineElId);
    if (!viewport || !scaleBox || !inlineEl) return;
    const sheet = inlineEl.querySelector('.cvp-a4');
    if (!sheet) return;
    const cs = window.getComputedStyle(viewport);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const availW = Math.max(220, viewport.clientWidth - padX);
    const scale = Math.min(1, availW / 794);
    sheet.style.transform = `scale(${scale})`;
    sheet.style.transformOrigin = 'top left';
    const rawH = Math.max(1123, sheet.scrollHeight || 1123);
    scaleBox.style.width = `${Math.floor(794 * scale)}px`;
    scaleBox.style.height = `${Math.ceil(rawH * scale)}px`;
  }

  function fitInlineCvA4Scale() {
    const mod = document.getElementById('module-cv');
    const viewport = document.getElementById('cvA4Viewport');
    const scaleBox = document.getElementById('cvA4ScaleBox');
    const inlineEl = document.getElementById('cvInlinePreview');
    if (!mod || mod.classList.contains('hidden') || !viewport || !scaleBox || !inlineEl) return;
    const sheet = inlineEl.querySelector('.cvp-a4');
    if (!sheet) return;

    const mobileBtn = document.getElementById('btnCvInlineMobile');
    const a4Btn = document.getElementById('btnCvInlineA4');
    if (mobileBtn) mobileBtn.classList.toggle('active', cvInlineMode === 'mobile');
    if (a4Btn) a4Btn.classList.toggle('active', cvInlineMode === 'a4');
    viewport.classList.toggle('cv-mode-mobile', cvInlineMode === 'mobile');
    sheet.classList.toggle('cvp-mobile-read', cvInlineMode === 'mobile');

    if (cvInlineMode === 'mobile') {
      sheet.style.transform = 'none';
      scaleBox.style.width = '100%';
      scaleBox.style.height = 'auto';
      return;
    }

    const cs = window.getComputedStyle(viewport);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const availW = Math.max(220, viewport.clientWidth - padX);
    const scale = Math.min(1, availW / 794);
    sheet.style.transform = `scale(${scale})`;
    sheet.style.transformOrigin = 'top left';
    const rawH = Math.max(1123, sheet.scrollHeight || 1123);
    scaleBox.style.width = `${Math.floor(794 * scale)}px`;
    scaleBox.style.height = `${Math.ceil(rawH * scale)}px`;
  }

  function renderInlineCvPreview() {
    const inlineEl = document.getElementById('cvInlinePreview');
    if (!inlineEl || !CVP || typeof CVP.renderCvHtmlPreview !== 'function') return;
    inlineEl.innerHTML = CVP.renderCvHtmlPreview(ensureCvExists());
    window.requestAnimationFrame(fitInlineCvA4Scale);
  }

  function renderCvModule() {
    const cv = ensureCvExists();

    document.querySelectorAll('#cvTemplateGrid .cv-tpl-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cvTpl === cv.template);
    });
    document.querySelectorAll('#cvAccentColors .cv-color-dot').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cvColor === cv.accentColor);
    });
    const st = cv.style;
    document.getElementById('cvAccentPicker').value = /^#[0-9a-fA-F]{6}$/.test(cv.accentColor || '') ? cv.accentColor : '#0f766e';
    document.getElementById('cvSectionColorPicker').value =
      /^#[0-9a-fA-F]{6}$/.test(st.sectionColor || '') ? st.sectionColor : document.getElementById('cvAccentPicker').value;
    document.getElementById('cvTextColorPicker').value = /^#[0-9a-fA-F]{6}$/.test(st.textColor || '') ? st.textColor : '#0f172a';
    document.getElementById('valNameSize').textContent = String(st.nameSize);
    document.getElementById('valTitleSize').textContent = String(st.titleSize);
    document.getElementById('valSectionSize').textContent = String(st.sectionSize);
    document.getElementById('valBodySize').textContent = String(st.bodySize);
    document.querySelectorAll('#cvStyleStudio .cv-bold-btn[data-bold-key]').forEach((btn) => {
      btn.classList.toggle('active', Boolean(st[btn.dataset.boldKey]));
    });
    document.querySelectorAll('#cvSpacingPills .cv-spacing-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.spacing === st.spacing);
    });
    const permitSet = new Set(cv.permits || []);
    document.querySelectorAll('#cvPermitPills .cv-permit-pill').forEach((btn) => {
      btn.classList.toggle('active', permitSet.has(btn.dataset.permit));
    });

    const photoImg = document.getElementById('cvPhotoPreview');
    const removeBtn = document.getElementById('btnRemoveCvPhoto');
    if (cv.photoDataUrl) {
      photoImg.src = cv.photoDataUrl;
      photoImg.classList.remove('hidden');
      removeBtn.classList.remove('hidden');
    } else {
      photoImg.src = '';
      photoImg.classList.add('hidden');
      removeBtn.classList.add('hidden');
    }

    document.getElementById('cvFullName').value = cv.fullName || '';
    document.getElementById('cvJobTitle').value = cv.jobTitle || '';
    document.getElementById('cvPhone').value = cv.phone || '';
    document.getElementById('cvEmail').value = cv.email || '';
    document.getElementById('cvLocation').value = cv.location || '';
    document.getElementById('cvDrivingLicense').value = cv.drivingLicense || '';
    document.getElementById('cvSummary').value = cv.summary || '';

    const jobsEl = document.getElementById('cvJobsList');
    if (!cv.jobs.length) {
      jobsEl.innerHTML = '<p class="muted small">Aucun emploi ajouté. Cliquez sur « + » juste au-dessus pour en ajouter un.</p>';
    } else {
      jobsEl.innerHTML = `<div class="charges-line-list">${cv.jobs
        .map((job) => {
          const period = [job.startDate, job.current ? 'Présent' : job.endDate].filter(Boolean).join(' – ');
          const meta = [job.company, job.city, period].filter(Boolean).join(' • ');
          return `
            <div class="charge-line-item" data-job-id="${escapeHtml(job.id)}">
              <div class="charge-line-top">
                <div class="charge-line-info">
                  <strong class="charge-line-name">💼 ${escapeHtml(job.role || 'Poste')}</strong>
                  <span class="charge-line-meta">${escapeHtml(meta || 'Expérience professionnelle')}</span>
                </div>
                <div class="charge-line-right">
                  <button type="button" class="btn btn-secondary btn-sm btn-edit-job">✏️ Modifier</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}</div>`;
    }

    const eduEl = document.getElementById('cvEduList');
    if (!cv.education.length) {
      eduEl.innerHTML = '<p class="muted small">Aucune formation ajoutée. Cliquez sur « + » juste au-dessus pour en ajouter une.</p>';
    } else {
      eduEl.innerHTML = `<div class="charges-line-list">${cv.education
        .map((ed) => {
          const meta = [ed.school, ed.period].filter(Boolean).join(' • ');
          return `
            <div class="charge-line-item" data-edu-id="${escapeHtml(ed.id)}">
              <div class="charge-line-top">
                <div class="charge-line-info">
                  <strong class="charge-line-name">🎓 ${escapeHtml(ed.degree || 'Formation')}</strong>
                  <span class="charge-line-meta">${escapeHtml(meta || 'Formation')}</span>
                </div>
                <div class="charge-line-right">
                  <button type="button" class="btn btn-secondary btn-sm btn-edit-edu">✏️ Modifier</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}</div>`;
    }

    document.getElementById('cvSkillsTags').innerHTML = cv.skills.length
      ? cv.skills
          .map(
            (s, idx) =>
              `<span class="cv-tag-pill">${escapeHtml(s)} <button type="button" class="cv-tag-del" data-skill-idx="${idx}" title="Supprimer">✕</button></span>`
          )
          .join('')
      : '<span class="muted small">Aucune compétence ajoutée.</span>';

    document.getElementById('cvLangsTags').innerHTML = cv.languages.length
      ? cv.languages
          .map(
            (l, idx) =>
              `<span class="cv-tag-pill">${escapeHtml(l)} <button type="button" class="cv-tag-del" data-lang-idx="${idx}" title="Supprimer">✕</button></span>`
          )
          .join('')
      : '<span class="muted small">Aucune langue ajoutée.</span>';

    renderCvAtsSection();
    renderInlineCvPreview();
    renderCoverLetterPanel();
    renderJobAppsPanel();
    switchCvSubTab(cvSubTab, false);
  }

  function switchCvSubTab(subTab, shouldRender = true) {
    const allowed = ['cv', 'letter', 'apps'];
    cvSubTab = allowed.includes(subTab) ? subTab : 'cv';
    document.querySelectorAll('#cvSubTabBar .cv-subtab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cvSubtab === cvSubTab);
    });
    const pCv = document.getElementById('cvPanelEditor');
    const pLet = document.getElementById('cvPanelLetter');
    const pApps = document.getElementById('cvPanelApps');
    if (pCv) pCv.classList.toggle('hidden', cvSubTab !== 'cv');
    if (pLet) pLet.classList.toggle('hidden', cvSubTab !== 'letter');
    if (pApps) pApps.classList.toggle('hidden', cvSubTab !== 'apps');
    if (shouldRender) {
      if (cvSubTab === 'cv') window.requestAnimationFrame(fitInlineCvA4Scale);
      else if (cvSubTab === 'letter') renderCoverLetterPanel();
      else if (cvSubTab === 'apps') renderJobAppsPanel();
    }
  }

  function renderInlineCoverLetterPreview() {
    const inlineEl = document.getElementById('clInlinePreview');
    if (!inlineEl || !CVP || typeof CVP.renderCoverLetterHtmlPreview !== 'function') return;
    const cv = ensureCvExists();
    inlineEl.innerHTML = CVP.renderCoverLetterHtmlPreview(cv, cv.coverLetter);
    window.requestAnimationFrame(() => fitSheetA4Scale('clA4Viewport', 'clA4ScaleBox', 'clInlinePreview'));
  }

  function renderCoverLetterPanel() {
    const cv = ensureCvExists();
    const cl = cv.coverLetter;
    document.querySelectorAll('#clTemplatePills [data-cl-tpl]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.clTpl === (cl.template || 'formelle'));
    });
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = v || '';
    };
    setVal('clCompany', cl.company);
    setVal('clJobTitle', cl.jobTitle);
    setVal('clRecipient', cl.recipient || 'Madame, Monsieur');
    setVal('clLocationDate', cl.locationDate);
    setVal('clBody', cl.body);
    renderInlineCoverLetterPreview();
  }

  function downloadCoverLetterPdf() {
    const cv = ensureCvExists();
    if (!CVP || typeof CVP.generateCoverLetterPdfDataUrl !== 'function') {
      showToast('Générateur PDF indisponible.', true);
      return;
    }
    const pdfDataUrl = CVP.generateCoverLetterPdfDataUrl(cv, cv.coverLetter);
    const compSlug = ((cv.coverLetter && cv.coverLetter.company) || cv.fullName || 'motivation')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    const filename = `Lettre-${compSlug || 'motivation'}.pdf`;

    if (MB && typeof MB.saveOrShareFile === 'function') {
      MB.saveOrShareFile(pdfDataUrl, filename, 'application/pdf', true)
        .then(() => showToast(`Lettre prête (${filename}) !`))
        .catch((err) => showToast(err.message || 'Erreur PDF lettre.', true));
    }
  }

  const APP_STATUS_META = {
    sent: { label: '📤 Envoyée', badgeCls: 'badge' },
    followup: { label: '🔔 À relancer', badgeCls: 'badge badge-amber' },
    interview: { label: '🤝 Entretien prévu', badgeCls: 'badge badge-duo' },
    accepted: { label: '✅ Acceptée', badgeCls: 'badge badge-in' },
    rejected: { label: '❌ Refusée', badgeCls: 'badge badge-out' },
  };

  function syncInterviewTaskForApplication(app, openPlanning = false) {
    if (!app) return null;
    if (!app.interviewDate || !/^\d{4}-\d{2}-\d{2}$/.test(app.interviewDate)) {
      if (openPlanning) showToast('Renseignez d\'abord une date d\'entretien.', true);
      return null;
    }
    const cal = ensureCalendarExists();
    const title = `Entretien : ${app.company || 'Entreprise'}${app.jobTitle ? ` (${app.jobTitle})` : ''}`.slice(0, 120);
    let task = app.calendarTaskId ? cal.tasks.find((t) => t.id === app.calendarTaskId) : null;
    if (task) {
      task.date = app.interviewDate;
      task.time = app.interviewTime || '';
      task.title = title;
      task.priority = 'high';
    } else {
      task = {
        id: uid('tsk'),
        date: app.interviewDate,
        title,
        time: app.interviewTime || '',
        priority: 'high',
        repeat: 'none',
        done: false,
        doneDates: [],
      };
      cal.tasks.push(task);
      app.calendarTaskId = task.id;
    }
    renderCalendarModule();
    if (openPlanning) {
      calViewYear = Number(app.interviewDate.slice(0, 4));
      calViewMonth = Number(app.interviewDate.slice(5, 7)) - 1;
      calSelectedDate = app.interviewDate;
      switchModule('calendar');
      openCalDayModal(app.interviewDate);
      showToast('Entretien ajouté dans Mon Planning !');
    }
    return task;
  }

  function renderJobAppsPanel() {
    const apps = ensureJobAppsExists();
    const badge = document.getElementById('cvAppsCountBadge');
    if (badge) {
      badge.textContent = String(apps.length);
      badge.classList.toggle('hidden', apps.length === 0);
    }
    const appliedInput = document.getElementById('appAppliedAt');
    if (appliedInput && !appliedInput.value) appliedInput.value = getTodayIso();

    const kpiEl = document.getElementById('appsKpis');
    if (kpiEl) {
      const followupCount = apps.filter((a) => a.status === 'followup').length;
      const interviewCount = apps.filter((a) => a.status === 'interview').length;
      kpiEl.innerHTML = `
        <div class="kpi-card highlight">
          <span class="kpi-label">Candidatures envoyées</span>
          <span class="kpi-value">${apps.length}</span>
          <span class="kpi-sub">Total suivi</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">À relancer</span>
          <span class="kpi-value" style="color:${followupCount ? '#d97706' : 'inherit'}">${followupCount}</span>
          <span class="kpi-sub">Entreprises en attente</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Entretiens prévus</span>
          <span class="kpi-value positive">${interviewCount}</span>
          <span class="kpi-sub">Synchronisables au Planning</span>
        </div>
      `;
    }

    const listEl = document.getElementById('jobAppsList');
    if (!listEl) return;
    if (!apps.length) {
      listEl.innerHTML = '<p class="muted small">Aucune candidature enregistrée. Ajoutez vos envois ci-dessus pour suivre vos relances et entretiens.</p>';
      return;
    }

    const sorted = [...apps].sort((a, b) => String(b.appliedAt || b.updatedAt || '').localeCompare(String(a.appliedAt || a.updatedAt || '')));
    listEl.innerHTML = sorted
      .map((app) => {
        const stMeta = APP_STATUS_META[app.status] || APP_STATUS_META.sent;
        const intLabel = app.interviewDate
          ? `🗓️ Entretien le ${formatShortFrDate(app.interviewDate)}${app.interviewTime ? ` à ${app.interviewTime}` : ''}`
          : '';
        return `
          <div class="charge-line-item" data-app-id="${escapeHtml(app.id)}">
            <div class="charge-line-top">
              <div class="charge-line-info">
                <strong class="charge-line-name">🏢 ${escapeHtml(app.company || 'Entreprise')}${app.jobTitle ? ` — ${escapeHtml(app.jobTitle)}` : ''}</strong>
                <span class="charge-line-meta">
                  ${app.appliedAt ? `Envoyée le ${formatShortFrDate(app.appliedAt)}` : 'Date non précisée'}
                  ${intLabel ? ` • <strong>${escapeHtml(intLabel)}</strong>` : ''}
                </span>
              </div>
              <div class="charge-line-right">
                <span class="${stMeta.badgeCls}">${stMeta.label}</span>
                <button type="button" class="btn btn-secondary btn-sm btn-edit-app">✏️</button>
              </div>
            </div>
            ${app.notes ? `<p class="muted small" style="margin:6px 0 0;">${escapeHtml(app.notes)}</p>` : ''}
            <div class="inline-actions" style="margin-top:8px;justify-content:space-between;flex-wrap:wrap;">
              <select class="cell-kind-select select-app-status-quick">
                <option value="sent" ${app.status === 'sent' ? 'selected' : ''}>📤 Envoyée</option>
                <option value="followup" ${app.status === 'followup' ? 'selected' : ''}>🔔 À relancer</option>
                <option value="interview" ${app.status === 'interview' ? 'selected' : ''}>🤝 Entretien prévu</option>
                <option value="accepted" ${app.status === 'accepted' ? 'selected' : ''}>✅ Acceptée</option>
                <option value="rejected" ${app.status === 'rejected' ? 'selected' : ''}>❌ Refusée</option>
              </select>
              ${
                app.interviewDate
                  ? `<button type="button" class="btn btn-primary btn-sm btn-sync-app-planning">${app.calendarTaskId ? '📅 Voir au Planning' : '📅 Ajouter au Planning'}</button>`
                  : '<span class="muted small">Ajoutez une date d\'entretien (✏️) pour l\'envoyer au Planning</span>'
              }
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openJobAppModal(appId) {
    const app = ensureJobAppsExists().find((a) => a.id === appId);
    if (!app) return;
    document.getElementById('editAppId').value = app.id;
    document.getElementById('editAppCompany').value = app.company || '';
    document.getElementById('editAppJobTitle').value = app.jobTitle || '';
    document.getElementById('editAppAppliedAt').value = app.appliedAt || '';
    document.getElementById('editAppStatus').value = app.status || 'sent';
    document.getElementById('editAppInterviewDate').value = app.interviewDate || '';
    document.getElementById('editAppInterviewTime').value = app.interviewTime || '';
    document.getElementById('editAppNotes').value = app.notes || '';
    document.getElementById('modalEditJobApp').classList.remove('hidden');
  }

  function closeJobAppModal() {
    document.getElementById('modalEditJobApp').classList.add('hidden');
  }

  function renderCvAtsSection() {
    const cv = ensureCvExists();
    const visibleChk = document.getElementById('cvAtsVisibleToggle');
    if (visibleChk) visibleChk.checked = cv.atsVisibleFooter !== false;

    const badgeEl = document.getElementById('cvAtsSectorBadge');
    const suggEl = document.getElementById('cvAtsSuggestions');
    const tagsEl = document.getElementById('cvAtsTags');
    const activeLower = new Set((cv.atsKeywords || []).map((k) => k.toLowerCase()));

    if (ATS && typeof ATS.suggestKeywordsForJob === 'function') {
      const info = ATS.suggestKeywordsForJob(cv.jobTitle, cv.summary);
      if (badgeEl) badgeEl.textContent = `Métier : ${info.sectorLabel}`;
      if (suggEl) {
        suggEl.innerHTML = info.suggestions
          .map((kw) => {
            const isAdded = activeLower.has(kw.toLowerCase());
            return `<button type="button" class="cv-ats-sugg-btn ${isAdded ? 'added' : ''}" data-ats-suggest="${escapeHtml(kw)}">${isAdded ? '✓' : '+'} ${escapeHtml(kw)}</button>`;
          })
          .join('');
      }
    }

    if (tagsEl) {
      tagsEl.innerHTML = cv.atsKeywords.length
        ? cv.atsKeywords
            .map(
              (kw, idx) =>
                `<span class="cv-tag-pill">${escapeHtml(kw)} <button type="button" class="cv-tag-del" data-ats-idx="${idx}" title="Supprimer">✕</button></span>`
            )
            .join('')
        : '<span class="muted small">Aucun mot-clé RH sélectionné. Cliquez sur « + Tout ajouter » ou sur les suggestions ci-dessus.</span>';
    }

    renderCvAtsOfferAnalysis();
  }

  function renderCvAtsOfferAnalysis() {
    const panel = document.getElementById('atsOfferPanel');
    const txtEl = document.getElementById('cvAtsOfferText');
    const resEl = document.getElementById('cvAtsOfferResult');
    if (!panel || panel.classList.contains('hidden') || !txtEl || !resEl) return;

    const raw = txtEl.value.trim();
    if (!raw) {
      resEl.innerHTML = '<p class="muted small" style="margin:0;">Collez le texte d\'une annonce ci-dessus pour comparer avec votre CV.</p>';
      return;
    }
    if (!ATS || typeof ATS.analyzeJobOffer !== 'function') return;

    const cv = ensureCvExists();
    const res = ATS.analyzeJobOffer(raw, cv);
    if (!res.allDetected.length) {
      resEl.innerHTML = '<p class="muted small" style="margin:0;">Aucun mot-clé spécifique détecté dans ce texte.</p>';
      return;
    }

    resEl.innerHTML = `
      <div class="cv-ats-suggest-head" style="margin-bottom:8px;">
        <strong>Score ATS : <span class="${res.matchPercent >= 70 ? 'val-pos' : ''}">${res.matchPercent} %</span> (${res.present.length}/${res.allDetected.length} présents)</strong>
        ${res.missing.length ? `<button type="button" id="btnAddMissingOfferAts" class="btn btn-primary btn-sm">+ Ajouter les ${res.missing.length} manquants</button>` : '<span class="badge badge-in">✓ Complet</span>'}
      </div>
      ${
        res.missing.length
          ? `<div class="muted small" style="margin-bottom:6px;">Manquants (cliquez pour ajouter) :</div>
             <div class="cv-ats-suggestions">${res.missing.map((kw) => `<button type="button" class="cv-ats-sugg-btn missing" data-ats-offer-kw="${escapeHtml(kw)}">+ ${escapeHtml(kw)}</button>`).join('')}</div>`
          : '<p class="muted small" style="margin:0;">Tous les mots-clés détectés dans cette annonce sont déjà sur votre CV !</p>'
      }
    `;
  }

  function openJobModal(jobId) {
    const cv = ensureCvExists();
    const job = cv.jobs.find((j) => j.id === jobId);
    if (!job) return;
    document.getElementById('editJobId').value = job.id;
    document.getElementById('editJobRole').value = job.role || '';
    document.getElementById('editJobCompany').value = job.company || '';
    document.getElementById('editJobCity').value = job.city || '';
    document.getElementById('editJobStart').value = job.startDate || '';
    document.getElementById('editJobEnd').value = job.endDate || '';
    document.getElementById('editJobCurrent').checked = Boolean(job.current);
    document.getElementById('editJobDesc').value = job.description || '';
    document.getElementById('modalEditJob').classList.remove('hidden');
  }

  function closeJobModal() {
    document.getElementById('modalEditJob').classList.add('hidden');
  }

  function openEduModal(eduId) {
    const cv = ensureCvExists();
    const ed = cv.education.find((e) => e.id === eduId);
    if (!ed) return;
    document.getElementById('editEduId').value = ed.id;
    document.getElementById('editEduDegree').value = ed.degree || '';
    document.getElementById('editEduSchool').value = ed.school || '';
    document.getElementById('editEduPeriod').value = ed.period || '';
    document.getElementById('editEduDesc').value = ed.description || '';
    document.getElementById('modalEditEdu').classList.remove('hidden');
  }

  function closeEduModal() {
    document.getElementById('modalEditEdu').classList.add('hidden');
  }

  function computeCvFitPageScale() {
    const viewport = document.getElementById('cvZoomViewport');
    const zoomRender = document.getElementById('cvZoomRender');
    if (!viewport || !zoomRender) return 0.45;
    const sheet = zoomRender.querySelector('.cvp-a4');
    const cs = window.getComputedStyle(viewport);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = Math.max(200, viewport.clientWidth - padX - 2);
    const availH = Math.max(220, viewport.clientHeight - padY - 2);
    const rawH = Math.max(1123, (sheet && sheet.scrollHeight) || 1123);
    const fit = Math.min(availW / 794, availH / rawH, 1.0);
    return Math.max(0.22, Math.floor(fit * 100) / 100);
  }

  function applyCvZoomScale() {
    const scaleBox = document.getElementById('cvZoomScaleBox');
    const zoomRender = document.getElementById('cvZoomRender');
    const lbl = document.getElementById('cvZoomLabel');
    if (!scaleBox || !zoomRender) return;
    const sheet = zoomRender.querySelector('.cvp-a4');
    if (!sheet) return;
    sheet.style.transform = `scale(${cvZoomScale})`;
    sheet.style.transformOrigin = 'top left';
    const rawH = Math.max(1123, sheet.scrollHeight || 1123);
    scaleBox.style.width = `${Math.floor(794 * cvZoomScale)}px`;
    scaleBox.style.height = `${Math.ceil(rawH * cvZoomScale)}px`;
    if (lbl) lbl.textContent = `${Math.round(cvZoomScale * 100)}%`;
  }

  function openCvZoomModal() {
    const cv = ensureCvExists();
    const zoomRender = document.getElementById('cvZoomRender');
    if (!zoomRender || !CVP || typeof CVP.renderCvHtmlPreview !== 'function') return;
    zoomRender.innerHTML = CVP.renderCvHtmlPreview(cv);
    document.getElementById('modalCvZoom').classList.remove('hidden');
    window.requestAnimationFrame(() => {
      cvZoomScale = computeCvFitPageScale();
      applyCvZoomScale();
      const vp = document.getElementById('cvZoomViewport');
      if (vp) {
        vp.scrollLeft = 0;
        vp.scrollTop = 0;
      }
    });
  }

  function closeCvZoomModal() {
    document.getElementById('modalCvZoom').classList.add('hidden');
  }

  function downloadCombinedCvAndCoverPdf() {
    const cv = ensureCvExists();
    if (!CVP || typeof CVP.generateCombinedCvAndCoverPdfDataUrl !== 'function') {
      showToast('Générateur PDF indisponible.', true);
      return;
    }
    const pdfDataUrl = CVP.generateCombinedCvAndCoverPdfDataUrl(cv, cv.coverLetter);
    const slug = (cv.fullName || 'candidature')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    const filename = `Dossier-${slug || 'mytyds'}.pdf`;

    if (MB && typeof MB.saveOrShareFile === 'function') {
      MB.saveOrShareFile(pdfDataUrl, filename, 'application/pdf', true)
        .then(() => showToast(`Dossier CV + Lettre prêt (${filename}) !`))
        .catch((err) => showToast(err.message || 'Erreur PDF combiné.', true));
    }
  }

  function downloadCvPdf() {
    const cv = ensureCvExists();
    if (!CVP || typeof CVP.generateCvPdfDataUrl !== 'function') {
      showToast('Générateur PDF indisponible.', true);
      return;
    }
    const pdfDataUrl = CVP.generateCvPdfDataUrl(cv);
    const slug = (cv.fullName || 'mon-cv')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    const filename = `CV-${slug || 'mytyds'}.pdf`;

    if (MB && typeof MB.saveOrShareFile === 'function') {
      MB.saveOrShareFile(pdfDataUrl, filename, 'application/pdf', true)
        .then(() => showToast(`CV prêt (${filename}) !`))
        .catch((err) => showToast(err.message || 'Erreur lors de la création du PDF.', true));
    } else {
      const a = document.createElement('a');
      a.href = pdfDataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`CV téléchargé (${filename}) !`);
    }
  }

  function renderAll() {
    renderTopbar();
    renderDashboard();
    renderSalariesTab();
    renderSavingsTab();
    renderImportTab();
    renderRecapTab();
    renderCalendarModule();
    renderEvolutionModule();
    renderChargesModule();
    renderNotesModule();
    renderCalcModule();
    renderVaultModule();
    renderCvModule();
  }

  function switchModule(moduleName) {
    const allowed = ['budget', 'calendar', 'evolution', 'charges', 'notes', 'calc', 'vault', 'cv', 'settings'];
    const prevModule = activeModule;
    activeModule = allowed.includes(moduleName) ? moduleName : 'calendar';

    // Verrouillage automatique dès qu'on quitte Mon Coffre Privé
    if (prevModule === 'vault' && activeModule !== 'vault' && vaultUnlocked) {
      lockVaultNow(true);
    }

    document.getElementById('module-budget').classList.toggle('hidden', activeModule !== 'budget');
    document.getElementById('module-calendar').classList.toggle('hidden', activeModule !== 'calendar');
    document.getElementById('module-evolution').classList.toggle('hidden', activeModule !== 'evolution');
    document.getElementById('module-charges').classList.toggle('hidden', activeModule !== 'charges');
    document.getElementById('module-notes').classList.toggle('hidden', activeModule !== 'notes');
    document.getElementById('module-calc').classList.toggle('hidden', activeModule !== 'calc');
    document.getElementById('module-vault').classList.toggle('hidden', activeModule !== 'vault');
    document.getElementById('module-cv').classList.toggle('hidden', activeModule !== 'cv');
    document.getElementById('module-settings').classList.toggle('hidden', activeModule !== 'settings');

    const isBudget = activeModule === 'budget';
    document.getElementById('budgetTopControls').classList.toggle('hidden', !isBudget);

    const meta = {
      budget: { icon: '€', title: 'Mes Finances' },
      calendar: { icon: '📅', title: 'Mon Planning' },
      evolution: { icon: '🎯', title: 'Mon Évolution' },
      charges: { icon: '🧾', title: 'Mes Charge Fix' },
      notes: { icon: '💡', title: 'Mes Notes & Idées' },
      calc: { icon: '🧮', title: 'Calculatrice Express' },
      vault: { icon: '🔐', title: 'Mon Coffre Privé' },
      cv: { icon: '📄', title: 'Mon CV' },
      settings: { icon: '⚙️', title: 'Paramètres' },
    }[activeModule];

    document.getElementById('brandIcon').textContent = meta.icon;
    document.getElementById('brandTitle').textContent = meta.title;

    document.querySelectorAll('.drawer-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.module === activeModule);
    });

    if (state) {
      if (activeModule === 'calendar') renderCalendarModule();
      else if (activeModule === 'evolution') renderEvolutionModule();
      else if (activeModule === 'charges') renderChargesModule();
      else if (activeModule === 'notes') renderNotesModule();
      else if (activeModule === 'calc') renderCalcModule();
      else if (activeModule === 'vault') {
        renderVaultModule();
        if (!vaultUnlocked && state.vault && state.vault.pinHash && state.vault.biometricEnabled !== false && biometricAvailable) {
          triggerVaultBiometricUnlock();
        }
      }
      else if (activeModule === 'cv') renderCvModule();
      else if (activeModule === 'settings') {
        renderRecapTab();
        renderImportTab();
      } else if (activeModule === 'budget') {
        switchTab('dashboard');
        renderDashboard();
        renderSalariesTab();
        renderSavingsTab();
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openDrawer() {
    document.getElementById('drawerBackdrop').classList.remove('hidden');
    document.getElementById('appDrawer').classList.remove('hidden');
  }

  function closeDrawer() {
    document.getElementById('drawerBackdrop').classList.add('hidden');
    document.getElementById('appDrawer').classList.add('hidden');
  }

  function switchTab(tabName) {
    const safeTab = tabName === 'main' ? 'main' : 'dashboard';
    activeTab = safeTab;
    document.querySelectorAll('#module-budget .nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === safeTab);
    });
    document.querySelectorAll('#module-budget .tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${safeTab}`);
    });
  }

  function bindEvents() {
    // Hamburger menu drawer (top-left 3 bars)
    document.getElementById('btnOpenDrawer').addEventListener('click', openDrawer);
    document.getElementById('btnCloseDrawer').addEventListener('click', closeDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawer();
        closeCalDayModal();
        closeNoteModal();
        closeChargeModal();
        closeIncomeModal();
        closeSavingsModal();
        closeVaultItemModal();
        closeVaultPinChangeModal();
        closeVaultImageViewer();
        closeJobModal();
        closeEduModal();
        closeCvZoomModal();
        closeHabit30Modal();
        closeSelfTraitModal();
        closeEvoInfoModal();
      }
    });
    document.querySelectorAll('.drawer-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchModule(btn.dataset.module);
        closeDrawer();
      });
    });

    // Calculatrice Express events
    document.querySelectorAll('.calc-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCalcTab = btn.dataset.calcTab;
        renderCalcModule();
      });
    });

    document.getElementById('calcKeypad').addEventListener('click', (e) => {
      const btn = e.target.closest('.calc-key');
      if (!btn) return;
      if (btn.dataset.calcVal) handleCalcInput('digit', btn.dataset.calcVal);
      else if (btn.dataset.calcOp) handleCalcInput('op', btn.dataset.calcOp);
      else if (btn.dataset.calcAction) handleCalcInput('action', btn.dataset.calcAction);
    });

    ['simInitial', 'simMonthly', 'simDurationVal', 'simDurationUnit', 'simRate'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderSavingsSim);
      document.getElementById(id).addEventListener('change', renderSavingsSim);
    });
    document.getElementById('simRatePresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sim-rate]');
      if (!btn) return;
      document.getElementById('simRate').value = btn.dataset.simRate;
      renderSavingsSim();
    });

    [
      'workGrossHourly',
      'workWeeklyHours',
      'workNightHours',
      'workNightPct',
      'workOt25Pct',
      'workOt50Pct',
      'workChargesPct',
      'workGrossBonus',
      'workNetAllowances',
      'workPurchasePrice',
    ].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderWorkHoursCalc);
    });
    document.getElementById('workMealPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-meal-amt]');
      if (!btn) return;
      document.getElementById('workNetAllowances').value = btn.dataset.mealAmt;
      renderWorkHoursCalc();
    });
    document.getElementById('workGrossMonthlyHelper').addEventListener('input', (e) => {
      const monthlyGross = Number(e.target.value) || 0;
      if (monthlyGross > 0) {
        document.getElementById('workGrossHourly').value = String(C.round2(monthlyGross / 151.6667));
        renderWorkHoursCalc();
      }
    });
    document.getElementById('workHoursPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-work-hrs]');
      if (!btn) return;
      document.getElementById('workWeeklyHours').value = btn.dataset.workHrs;
      renderWorkHoursCalc();
    });
    document.getElementById('workChargesPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-charges-pct]');
      if (!btn) return;
      document.getElementById('workChargesPct').value = btn.dataset.chargesPct;
      renderWorkHoursCalc();
    });

    ['discPrice', 'discPercent'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderDiscountCalc);
    });
    document.getElementById('discPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-disc-pct]');
      if (!btn) return;
      document.getElementById('discPercent').value = btn.dataset.discPct;
      renderDiscountCalc();
    });

    // Pointeuse d'heures du mois
    document.getElementById('btnClockPrevMonth').addEventListener('click', () => {
      const y = Number(clockMonthIso.slice(0, 4));
      const m = Number(clockMonthIso.slice(5, 7)) - 1;
      const d = new Date(Date.UTC(y, m - 1, 1));
      clockMonthIso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      renderWorkTimeClock();
    });
    document.getElementById('btnClockTodayMonth').addEventListener('click', () => {
      const d = new Date();
      clockMonthIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      renderWorkTimeClock();
    });
    document.getElementById('btnClockNextMonth').addEventListener('click', () => {
      const y = Number(clockMonthIso.slice(0, 4));
      const m = Number(clockMonthIso.slice(5, 7)) - 1;
      const d = new Date(Date.UTC(y, m + 1, 1));
      clockMonthIso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      renderWorkTimeClock();
    });

    document.getElementById('clockBreakPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-break-min]');
      if (!btn) return;
      document.getElementById('clockBreakMinutes').value = btn.dataset.breakMin;
    });

    document.getElementById('formAddWorkLog').addEventListener('submit', (e) => {
      e.preventDefault();
      const date = document.getElementById('clockLogDate').value;
      const startTime = document.getElementById('clockStartTime').value;
      const endTime = document.getElementById('clockEndTime').value;
      const breakMinutes = Math.max(0, Math.min(720, Math.round(Number(document.getElementById('clockBreakMinutes').value) || 0)));
      const note = document.getElementById('clockLogNote').value.trim().slice(0, 100);
      if (!date || !startTime || !endTime) return;

      ensureWorkLogsExists().push({
        id: uid('wlog'),
        date,
        startTime,
        endTime,
        breakMinutes,
        note,
      });
      clockMonthIso = date.slice(0, 7);
      document.getElementById('clockLogNote').value = '';
      renderWorkTimeClock();
      scheduleSave();
      showToast('Journée pointée !');
    });

    document.getElementById('workClockLogsList').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-del-wlog');
      if (!btn) return;
      const row = btn.closest('.charge-line-item[data-wlog-id]');
      if (!row) return;
      state.workLogs = ensureWorkLogsExists().filter((w) => w.id !== row.dataset.wlogId);
      renderWorkTimeClock();
      scheduleSave();
      showToast('Journée supprimée.');
    });

    // Mon Coffre Privé events
    document.querySelectorAll('.vault-len-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        vaultSetupPinLen = Number(btn.dataset.pinLen) === 6 ? 6 : 4;
        vaultPinBuffer = '';
        vaultSetupFirstPin = '';
        setVaultPinError('');
        renderVaultModule();
      });
    });

    document.getElementById('vaultPinPad').addEventListener('click', (e) => {
      const key = e.target.closest('.vault-pin-key');
      if (!key) return;
      const vault = ensureVaultExists();
      const maxLen = !vault.pinHash ? vaultSetupPinLen : vault.pinLength;
      setVaultPinError('');

      if (key.dataset.pinDigit !== undefined) {
        if (vaultPinBuffer.length < maxLen) {
          vaultPinBuffer += key.dataset.pinDigit;
          renderVaultPinDots(maxLen);
          if (vaultPinBuffer.length === maxLen) {
            setTimeout(submitVaultPinAttempt, 80);
          }
        }
      } else if (key.dataset.pinAction === 'clear') {
        vaultPinBuffer = '';
        renderVaultPinDots(maxLen);
      } else if (key.dataset.pinAction === 'back') {
        vaultPinBuffer = vaultPinBuffer.slice(0, -1);
        renderVaultPinDots(maxLen);
      }
    });

    document.getElementById('btnVaultPinSubmit').addEventListener('click', submitVaultPinAttempt);
    document.getElementById('btnVaultBiometricUnlock').addEventListener('click', triggerVaultBiometricUnlock);

    document.getElementById('btnToggleVaultBio').addEventListener('click', () => {
      const vault = ensureVaultExists();
      vault.biometricEnabled = vault.biometricEnabled === false;
      renderVaultModule();
      scheduleSave();
      showToast(vault.biometricEnabled ? 'Empreinte digitale activée.' : 'Empreinte digitale désactivée.');
    });

    document.getElementById('btnLockVault').addEventListener('click', () => {
      lockVaultNow(false);
    });

    const vaultMod = document.getElementById('module-vault');
    if (vaultMod) {
      ['pointerdown', 'keydown', 'input', 'scroll'].forEach((evtName) => {
        vaultMod.addEventListener(evtName, () => {
          if (vaultUnlocked) resetVaultAutoLockTimer();
        }, { passive: true });
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && vaultUnlocked && activeModule === 'vault') {
        resetVaultAutoLockTimer();
    if (MB && typeof MB.setScreenPrivacy === 'function') {
      MB.setScreenPrivacy(true);
    }
      }
    });

    const expiryBannerEl = document.getElementById('vaultExpiryBanner');
    if (expiryBannerEl) {
      expiryBannerEl.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-open-vault-id]');
        if (chip) openVaultItemModal(chip.dataset.openVaultId);
      });
    }

    document.getElementById('btnNewVaultItem').addEventListener('click', () => openVaultItemModal(null));
    document.getElementById('filterVaultSearch').addEventListener('input', renderVaultModule);
    document.getElementById('vaultCatFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.note-cat-pill[data-vault-cat]');
      if (!btn) return;
      activeVaultCat = btn.dataset.vaultCat;
      renderVaultModule();
    });

    document.getElementById('vaultGrid').addEventListener('click', async (e) => {
      const card = e.target.closest('.vault-item-card[data-vault-id]');
      if (!card) return;
      const vault = ensureVaultExists();
      const item = vault.items.find((i) => i.id === card.dataset.vaultId);
      if (!item) return;

      if (e.target.closest('.btn-vault-reveal')) {
        if (vaultRevealedIds.has(item.id)) vaultRevealedIds.delete(item.id);
        else vaultRevealedIds.add(item.id);
        renderVaultModule();
      } else if (e.target.closest('.btn-vault-copy')) {
        try {
          await navigator.clipboard.writeText(item.secretText || '');
          showToast('Copié dans le presse-papiers !');
        } catch {
          showToast('Affichez le texte pour le copier.', true);
        }
      } else if (e.target.closest('.btn-edit-vault')) {
        openVaultItemModal(item.id);
      } else if (e.target.closest('.btn-vault-open-pdf')) {
        const btn = e.target.closest('.btn-vault-open-pdf');
        const pdfObj = Array.isArray(item.pdfs) ? item.pdfs[Number(btn.dataset.vaultPdfIdx)] : null;
        if (pdfObj) openOrDownloadVaultPdf(pdfObj, false);
      } else if (e.target.closest('.btn-vault-dl-pdf')) {
        const btn = e.target.closest('.btn-vault-dl-pdf');
        const pdfObj = Array.isArray(item.pdfs) ? item.pdfs[Number(btn.dataset.vaultPdfIdx)] : null;
        if (pdfObj) openOrDownloadVaultPdf(pdfObj, true);
      } else {
        const thumbBtn = e.target.closest('.vault-thumb-btn[data-vault-img-idx]');
        if (thumbBtn && Array.isArray(item.images)) {
          const imgObj = item.images[Number(thumbBtn.dataset.vaultImgIdx)];
          if (imgObj) openVaultImageViewer(item.title, imgObj);
        }
      }
    });

    document.getElementById('vaultScanInput').addEventListener('change', async (e) => {
      const files = e.target.files;
      await handleVaultScanFiles(files);
      e.target.value = '';
    });

    document.getElementById('vaultScanMoreInput').addEventListener('change', async (e) => {
      const files = e.target.files;
      await handleVaultScanFiles(files);
      e.target.value = '';
    });

    document.getElementById('vaultScanFilterPills').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-scan-filter]');
      if (!btn) return;
      vaultScanFilter = btn.dataset.scanFilter || 'color';
      await reprocessAllScanPages();
    });

    document.getElementById('vaultScanPages').addEventListener('click', async (e) => {
      const cropBtn = e.target.closest('.btn-crop-scan');
      if (cropBtn) {
        openVaultCropModal(Number(cropBtn.dataset.scanIdx));
        return;
      }
      const rotBtn = e.target.closest('.btn-rotate-scan');
      if (rotBtn) {
        const pg = vaultScanPagesDraft[Number(rotBtn.dataset.scanIdx)];
        if (pg) {
          pg.rotation = (pg.rotation + 90) % 360;
          pg.processedDataUrl = await processScanCanvas(pg.originalDataUrl, pg.rotation, vaultScanFilter);
          renderVaultScanStage();
        }
        return;
      }
      const delBtn = e.target.closest('.btn-del-scan');
      if (delBtn) {
        vaultScanPagesDraft.splice(Number(delBtn.dataset.scanIdx), 1);
        renderVaultScanStage();
      }
    });

    // Interactive 4-corner cropper canvas events
    const cropCanvas = document.getElementById('vaultCropCanvas');
    if (cropCanvas) {
      const getCanvasNorm = (evt) => {
        const rect = cropCanvas.getBoundingClientRect();
        return {
          x: Math.max(0.01, Math.min(0.99, (evt.clientX - rect.left) / rect.width)),
          y: Math.max(0.01, Math.min(0.99, (evt.clientY - rect.top) / rect.height)),
        };
      };
      cropCanvas.addEventListener('pointerdown', (e) => {
        if (!vaultCropState) return;
        const pos = getCanvasNorm(e);
        let bestIdx = -1;
        let bestDist = Infinity;
        vaultCropState.corners.forEach((pt, idx) => {
          const dist = Math.hypot((pt.x - pos.x) * cropCanvas.width, (pt.y - pos.y) * cropCanvas.height);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0 && bestDist <= 42) {
          vaultCropState.dragIdx = bestIdx;
          cropCanvas.setPointerCapture(e.pointerId);
          drawVaultCropOverlay();
        }
      });
      cropCanvas.addEventListener('pointermove', (e) => {
        if (!vaultCropState || vaultCropState.dragIdx < 0) return;
        vaultCropState.corners[vaultCropState.dragIdx] = getCanvasNorm(e);
        drawVaultCropOverlay();
      });
      const stopDrag = () => {
        if (vaultCropState && vaultCropState.dragIdx >= 0) {
          vaultCropState.dragIdx = -1;
          drawVaultCropOverlay();
        }
      };
      cropCanvas.addEventListener('pointerup', stopDrag);
      cropCanvas.addEventListener('pointercancel', stopDrag);
    }

    document.getElementById('btnCloseVaultCropModal').addEventListener('click', closeVaultCropModal);
    document.getElementById('btnCancelVaultCrop').addEventListener('click', closeVaultCropModal);
    document.getElementById('modalVaultCrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalVaultCrop') closeVaultCropModal();
    });
    document.getElementById('btnResetVaultCrop').addEventListener('click', () => {
      if (!vaultCropState) return;
      vaultCropState.corners = [
        { x: 0.03, y: 0.03 },
        { x: 0.97, y: 0.03 },
        { x: 0.97, y: 0.97 },
        { x: 0.03, y: 0.97 },
      ];
      drawVaultCropOverlay();
    });
    document.getElementById('btnApplyVaultCrop').addEventListener('click', async () => {
      if (!vaultCropState) return;
      const pg = vaultScanPagesDraft[vaultCropState.scanIdx];
      if (!pg) {
        closeVaultCropModal();
        return;
      }
      try {
        const corners = vaultCropState.corners.map((c) => ({ ...c }));
        const warped = await perspectiveWarpImage(vaultCropState.rawUrl, corners);
        pg.corners = corners;
        pg.originalDataUrl = warped;
        pg.rotation = 0;
        pg.processedDataUrl = await processScanCanvas(warped, 0, vaultScanFilter);
        closeVaultCropModal();
        renderVaultScanStage();
        showToast('Document recadré !');
      } catch (err) {
        showToast(err.message || 'Erreur lors du recadrage.', true);
      }
    });

    document.getElementById('btnCommitScannedPdf').addEventListener('click', () => {
      try {
        const title = document.getElementById('vaultItemTitle').value.trim() || 'Document_scanne';
        const added = commitScannedPagesToPdfDraft(title);
        if (added) showToast(`PDF créé (${added.pageCount} page(s)) ! Appuyez sur Enregistrer.`);
      } catch (err) {
        showToast(err.message || 'Erreur lors de la création du PDF.', true);
      }
    });

    document.getElementById('vaultModalPdfs').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-remove-vault-pdf');
      if (!btn) return;
      vaultModalPdfsDraft.splice(Number(btn.dataset.draftPdfIdx), 1);
      renderVaultModalPdfsDraft();
    });

    document.getElementById('vaultImageInput').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      for (const file of files) {
        if (vaultModalImagesDraft.length >= 8) {
          showToast('Maximum 8 images par élément.', true);
          break;
        }
        try {
          const dataUrl = await compressImageFile(file);
          vaultModalImagesDraft.push({
            id: uid('vimg'),
            name: file.name || 'Document',
            dataUrl,
          });
        } catch (err) {
          showToast(err.message || 'Erreur lors du chargement de l\'image.', true);
        }
      }
      renderVaultModalImagesDraft();
    });

    document.getElementById('vaultModalImages').addEventListener('click', (e) => {
      const btn = e.target.closest('.vault-thumb-remove[data-draft-idx]');
      if (!btn) return;
      vaultModalImagesDraft.splice(Number(btn.dataset.draftIdx), 1);
      renderVaultModalImagesDraft();
    });

    document.getElementById('btnCloseVaultItemModal').addEventListener('click', closeVaultItemModal);
    document.getElementById('btnCancelVaultItemModal').addEventListener('click', closeVaultItemModal);
    document.getElementById('modalVaultItem').addEventListener('click', (e) => {
      if (e.target.id === 'modalVaultItem') closeVaultItemModal();
    });

    document.getElementById('formVaultItem').addEventListener('submit', (e) => {
      e.preventDefault();
      const vault = ensureVaultExists();
      const editId = document.getElementById('vaultEditId').value;
      const title = document.getElementById('vaultItemTitle').value.trim().slice(0, 100);
      const category = document.getElementById('vaultItemCat').value || 'docs';
      const expiresAtEl = document.getElementById('vaultItemExpiresAt');
      const expiresAt = expiresAtEl && /^\d{4}-\d{2}-\d{2}$/.test(expiresAtEl.value) ? expiresAtEl.value : '';
      const secretText = document.getElementById('vaultItemSecret').value.slice(0, 4000);
      if (!title) return;

      // Auto-convert any pending scanned pages into a PDF when user clicks Enregistrer
      if (vaultScanPagesDraft.length > 0) {
        try {
          commitScannedPagesToPdfDraft(title);
        } catch (err) {
          showToast(err.message || 'Erreur PDF du scan.', true);
          return;
        }
      }

      const nowIso = new Date().toISOString();
      if (editId) {
        const existing = vault.items.find((i) => i.id === editId);
        if (existing) {
          existing.title = title;
          existing.category = category;
          existing.expiresAt = expiresAt;
          existing.secretText = secretText;
          existing.images = vaultModalImagesDraft.map((im) => ({ ...im }));
          existing.pdfs = vaultModalPdfsDraft.map((p) => ({ ...p }));
          existing.updatedAt = nowIso;
        }
      } else {
        vault.items.unshift({
          id: uid('vlt'),
          title,
          category,
          expiresAt,
          secretText,
          images: vaultModalImagesDraft.map((im) => ({ ...im })),
          pdfs: vaultModalPdfsDraft.map((p) => ({ ...p })),
          updatedAt: nowIso,
        });
      }
      closeVaultItemModal();
      renderVaultModule();
      scheduleSave();
      showToast(editId ? 'Élément modifié.' : 'Ajouté au coffre !');
    });

    document.getElementById('btnDeleteVaultInModal').addEventListener('click', () => {
      const editId = document.getElementById('vaultEditId').value;
      if (!editId) return;
      const vault = ensureVaultExists();
      vault.items = vault.items.filter((i) => i.id !== editId);
      closeVaultItemModal();
      renderVaultModule();
      scheduleSave();
      showToast('Supprimé du coffre.');
    });

    document.getElementById('btnChangeVaultPin').addEventListener('click', openVaultPinChangeModal);
    document.getElementById('btnClosePinChangeModal').addEventListener('click', closeVaultPinChangeModal);
    document.getElementById('btnCancelPinChangeModal').addEventListener('click', closeVaultPinChangeModal);
    document.getElementById('modalVaultPinChange').addEventListener('click', (e) => {
      if (e.target.id === 'modalVaultPinChange') closeVaultPinChangeModal();
    });

    document.getElementById('formChangeVaultPin').addEventListener('submit', (e) => {
      e.preventDefault();
      const vault = ensureVaultExists();
      const cur = document.getElementById('pinCurrentInput').value.trim();
      const len = Number(document.getElementById('pinNewLen').value) === 6 ? 6 : 4;
      const nextPin = document.getElementById('pinNewInput').value.trim();
      const confirmPin = document.getElementById('pinConfirmInput').value.trim();

      if (hashVaultPin(cur) !== vault.pinHash) {
        showToast('Code PIN actuel incorrect.', true);
        return;
      }
      if (!new RegExp(`^\\d{${len}}$`).test(nextPin)) {
        showToast(`Le nouveau code doit contenir exactement ${len} chiffres.`, true);
        return;
      }
      if (nextPin !== confirmPin) {
        showToast('La confirmation du nouveau code ne correspond pas.', true);
        return;
      }

      vault.pinLength = len;
      vault.pinHash = hashVaultPin(nextPin);
      closeVaultPinChangeModal();
      scheduleSave();
      showToast('Code PIN mis à jour !');
    });

    document.getElementById('btnCloseImageViewer').addEventListener('click', closeVaultImageViewer);
    document.getElementById('btnDoneImageViewer').addEventListener('click', closeVaultImageViewer);
    document.getElementById('btnDownloadVaultImage').addEventListener('click', () => {
      if (!currentViewedVaultImage) return;
      if (MB && typeof MB.saveOrShareFile === 'function') {
        MB.saveOrShareFile(currentViewedVaultImage.dataUrl, currentViewedVaultImage.name, 'image/jpeg', true).catch((err) => {
          showToast(err.message || 'Impossible de partager l\'image.', true);
        });
      }
    });
    document.getElementById('modalVaultImageViewer').addEventListener('click', (e) => {
      if (e.target.id === 'modalVaultImageViewer') closeVaultImageViewer();
    });

    // Mon CV sub-tabs + Cover letter + Job applications
    document.getElementById('cvSubTabBar').addEventListener('click', (e) => {
      const btn = e.target.closest('.cv-subtab-btn[data-cv-subtab]');
      if (btn) switchCvSubTab(btn.dataset.cvSubtab, true);
    });

    document.getElementById('clTemplatePills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cl-tpl]');
      if (!btn) return;
      const cv = ensureCvExists();
      cv.coverLetter.template = btn.dataset.clTpl;
      renderCoverLetterPanel();
      scheduleSave();
    });

    [
      ['clCompany', 'company', 100],
      ['clJobTitle', 'jobTitle', 100],
      ['clRecipient', 'recipient', 100],
      ['clLocationDate', 'locationDate', 100],
      ['clBody', 'body', 4500],
    ].forEach(([domId, prop, maxLen]) => {
      const el = document.getElementById(domId);
      if (!el) return;
      el.addEventListener('input', () => {
        const cv = ensureCvExists();
        cv.coverLetter[prop] = el.value.slice(0, maxLen);
        renderInlineCoverLetterPreview();
        scheduleSave();
      });
    });

    document.getElementById('btnGenerateCoverDraft').addEventListener('click', () => {
      const cv = ensureCvExists();
      if (CVP && typeof CVP.buildCoverLetterBodyDraft === 'function') {
        cv.coverLetter.body = CVP.buildCoverLetterBodyDraft(cv, cv.coverLetter);
        const bodyEl = document.getElementById('clBody');
        if (bodyEl) bodyEl.value = cv.coverLetter.body;
        renderInlineCoverLetterPreview();
        scheduleSave();
        showToast('Lettre rédigée à partir de votre CV !');
      }
    });

    document.getElementById('btnDownloadCoverPdf').addEventListener('click', downloadCoverLetterPdf);
    document.getElementById('btnDownloadCoverPdfBottom').addEventListener('click', downloadCoverLetterPdf);

    document.getElementById('btnAddLetterToApps').addEventListener('click', () => {
      const cv = ensureCvExists();
      const apps = ensureJobAppsExists();
      const company = (cv.coverLetter.company || '').trim();
      const jobTitle = (cv.coverLetter.jobTitle || cv.jobTitle || '').trim();
      if (!company) {
        showToast('Indiquez d\'abord le nom de l\'entreprise.', true);
        return;
      }
      apps.unshift({
        id: uid('app'),
        company: company.slice(0, 100),
        jobTitle: jobTitle.slice(0, 100),
        appliedAt: getTodayIso(),
        status: 'sent',
        interviewDate: '',
        interviewTime: '',
        calendarTaskId: '',
        notes: 'Lettre de motivation générée depuis MyTyds',
        updatedAt: new Date().toISOString(),
      });
      renderJobAppsPanel();
      scheduleSave();
      switchCvSubTab('apps', true);
      showToast(`Candidature chez ${company} enregistrée !`);
    });

    document.getElementById('btnToggleAddAppForm').addEventListener('click', () => {
      const form = document.getElementById('formAddJobApp');
      const btn = document.getElementById('btnToggleAddAppForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
    });

    document.getElementById('formAddJobApp').addEventListener('submit', (e) => {
      e.preventDefault();
      const apps = ensureJobAppsExists();
      const company = document.getElementById('appCompany').value.trim().slice(0, 100);
      if (!company) return;
      const appObj = {
        id: uid('app'),
        company,
        jobTitle: document.getElementById('appJobTitle').value.trim().slice(0, 100),
        appliedAt: document.getElementById('appAppliedAt').value || getTodayIso(),
        status: document.getElementById('appStatus').value || 'sent',
        interviewDate: document.getElementById('appInterviewDate').value || '',
        interviewTime: document.getElementById('appInterviewTime').value || '',
        calendarTaskId: '',
        notes: document.getElementById('appNotes').value.trim().slice(0, 800),
        updatedAt: new Date().toISOString(),
      };
      if (appObj.interviewDate) {
        syncInterviewTaskForApplication(appObj, false);
      }
      apps.unshift(appObj);
      document.getElementById('formAddJobApp').reset();
      document.getElementById('appAppliedAt').value = getTodayIso();
      renderJobAppsPanel();
      scheduleSave();
      showToast(appObj.interviewDate ? 'Candidature + entretien ajoutés au Planning !' : 'Candidature enregistrée !');
    });

    document.getElementById('jobAppsList').addEventListener('change', (e) => {
      const sel = e.target.closest('.select-app-status-quick');
      if (!sel) return;
      const row = sel.closest('.charge-line-item[data-app-id]');
      if (!row) return;
      const app = ensureJobAppsExists().find((a) => a.id === row.dataset.appId);
      if (!app) return;
      app.status = sel.value;
      app.updatedAt = new Date().toISOString();
      renderJobAppsPanel();
      scheduleSave();
    });

    document.getElementById('jobAppsList').addEventListener('click', (e) => {
      const row = e.target.closest('.charge-line-item[data-app-id]');
      if (!row) return;
      const app = ensureJobAppsExists().find((a) => a.id === row.dataset.appId);
      if (!app) return;
      if (e.target.closest('.btn-edit-app')) {
        openJobAppModal(app.id);
      } else if (e.target.closest('.btn-sync-app-planning')) {
        syncInterviewTaskForApplication(app, true);
        scheduleSave();
      }
    });

    document.getElementById('btnCloseEditAppModal').addEventListener('click', closeJobAppModal);
    document.getElementById('btnCancelEditAppModal').addEventListener('click', closeJobAppModal);
    document.getElementById('modalEditJobApp').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditJobApp') closeJobAppModal();
    });

    document.getElementById('formEditJobApp').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('editAppId').value;
      const app = ensureJobAppsExists().find((a) => a.id === id);
      if (!app) return;
      app.company = document.getElementById('editAppCompany').value.trim().slice(0, 100) || app.company;
      app.jobTitle = document.getElementById('editAppJobTitle').value.trim().slice(0, 100);
      app.appliedAt = document.getElementById('editAppAppliedAt').value || '';
      app.status = document.getElementById('editAppStatus').value || 'sent';
      app.interviewDate = document.getElementById('editAppInterviewDate').value || '';
      app.interviewTime = document.getElementById('editAppInterviewTime').value || '';
      app.notes = document.getElementById('editAppNotes').value.trim().slice(0, 800);
      app.updatedAt = new Date().toISOString();
      if (app.interviewDate) {
        syncInterviewTaskForApplication(app, false);
      }
      closeJobAppModal();
      renderJobAppsPanel();
      scheduleSave();
      showToast('Candidature mise à jour.');
    });

    document.getElementById('btnDeleteAppInModal').addEventListener('click', () => {
      const id = document.getElementById('editAppId').value;
      state.jobApplications = ensureJobAppsExists().filter((a) => a.id !== id);
      closeJobAppModal();
      renderJobAppsPanel();
      scheduleSave();
      showToast('Candidature supprimée.');
    });

    // Mon CV events
    document.getElementById('cvTemplateGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.cv-tpl-card[data-cv-tpl]');
      if (!btn) return;
      const cv = ensureCvExists();
      cv.template = btn.dataset.cvTpl;
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvAccentColors').addEventListener('click', (e) => {
      const btn = e.target.closest('.cv-color-dot[data-cv-color]');
      if (!btn) return;
      const cv = ensureCvExists();
      cv.accentColor = btn.dataset.cvColor;
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvAccentPicker').addEventListener('input', (e) => {
      const cv = ensureCvExists();
      cv.accentColor = e.target.value;
      document.querySelectorAll('#cvAccentColors .cv-color-dot').forEach((btn) => btn.classList.remove('active'));
      if (!cv.style.sectionColor) {
        document.getElementById('cvSectionColorPicker').value = e.target.value;
      }
      renderInlineCvPreview();
      scheduleSave();
    });

    document.getElementById('btnToggleCvStyle').addEventListener('click', () => {
      const panel = document.getElementById('cvStyleStudio');
      const btn = document.getElementById('btnToggleCvStyle');
      const willHide = !panel.classList.contains('hidden');
      panel.classList.toggle('hidden', willHide);
      btn.setAttribute('aria-expanded', willHide ? 'false' : 'true');
      btn.textContent = willHide ? '+' : '−';
    });

    document.getElementById('btnResetCvStyle').addEventListener('click', () => {
      const cv = ensureCvExists();
      cv.style = createDefaultCvStyle();
      renderCvModule();
      scheduleSave();
      showToast('Style du CV réinitialisé.');
    });

    const styleBounds = {
      nameSize: [15, 36],
      titleSize: [10, 22],
      sectionSize: [8.5, 16],
      bodySize: [8, 14],
    };

    document.getElementById('cvStyleStudio').addEventListener('click', (e) => {
      const stepBtn = e.target.closest('.cv-step-btn[data-style-key]');
      if (stepBtn) {
        const key = stepBtn.dataset.styleKey;
        const delta = Number(stepBtn.dataset.step) || 0;
        const [minV, maxV] = styleBounds[key] || [8, 36];
        const cv = ensureCvExists();
        const cur = Number(cv.style[key]) || minV;
        cv.style[key] = Math.round(Math.min(maxV, Math.max(minV, cur + delta)) * 10) / 10;
        renderCvModule();
        scheduleSave();
        return;
      }
      const boldBtn = e.target.closest('.cv-bold-btn[data-bold-key]');
      if (boldBtn) {
        const key = boldBtn.dataset.boldKey;
        const cv = ensureCvExists();
        cv.style[key] = !cv.style[key];
        renderCvModule();
        scheduleSave();
      }
    });

    document.getElementById('cvSectionColorPicker').addEventListener('input', (e) => {
      const cv = ensureCvExists();
      cv.style.sectionColor = e.target.value;
      renderInlineCvPreview();
      scheduleSave();
    });

    document.getElementById('cvTextColorPicker').addEventListener('input', (e) => {
      const cv = ensureCvExists();
      cv.style.textColor = e.target.value;
      renderInlineCvPreview();
      scheduleSave();
    });

    document.getElementById('cvSpacingPills').addEventListener('click', (e) => {
      const pill = e.target.closest('.cv-spacing-pill[data-spacing]');
      if (!pill) return;
      const cv = ensureCvExists();
      cv.style.spacing = pill.dataset.spacing;
      renderCvModule();
      scheduleSave();
    });

    [
      ['cvFullName', 'fullName', 80],
      ['cvJobTitle', 'jobTitle', 100],
      ['cvPhone', 'phone', 30],
      ['cvEmail', 'email', 100],
      ['cvLocation', 'location', 100],
      ['cvDrivingLicense', 'drivingLicense', 60],
      ['cvSummary', 'summary', 1200],
    ].forEach(([elId, key, maxLen]) => {
      document.getElementById(elId).addEventListener('input', (e) => {
        const cv = ensureCvExists();
        cv[key] = e.target.value.slice(0, maxLen);
        if (key === 'jobTitle' || key === 'summary') renderCvAtsSection();
        renderInlineCvPreview();
        scheduleSave();
      });
    });

    document.getElementById('cvPermitPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.cv-permit-pill[data-permit]');
      if (!btn) return;
      const code = btn.dataset.permit;
      const cv = ensureCvExists();
      const idx = cv.permits.indexOf(code);
      if (idx >= 0) cv.permits.splice(idx, 1);
      else cv.permits.push(code);
      btn.classList.toggle('active', idx < 0);
      renderInlineCvPreview();
      scheduleSave();
    });

    document.getElementById('cvPhotoInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 600, 0.85);
        ensureCvExists().photoDataUrl = dataUrl;
        renderCvModule();
        scheduleSave();
        showToast('Photo ajoutée au CV.');
      } catch (err) {
        showToast(err.message || 'Impossible de charger la photo.', true);
      }
    });

    document.getElementById('btnRemoveCvPhoto').addEventListener('click', () => {
      ensureCvExists().photoDataUrl = '';
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('btnToggleAddJobForm').addEventListener('click', () => {
      const form = document.getElementById('formAddJob');
      const btn = document.getElementById('btnToggleAddJobForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) document.getElementById('jobRole').focus();
    });

    document.getElementById('formAddJob').addEventListener('submit', (e) => {
      e.preventDefault();
      const cv = ensureCvExists();
      const role = document.getElementById('jobRole').value.trim();
      if (!role) return;
      cv.jobs.unshift({
        id: uid('job'),
        role: role.slice(0, 100),
        company: document.getElementById('jobCompany').value.trim().slice(0, 100),
        city: document.getElementById('jobCity').value.trim().slice(0, 60),
        startDate: document.getElementById('jobStart').value.trim().slice(0, 30),
        endDate: document.getElementById('jobEnd').value.trim().slice(0, 30),
        current: document.getElementById('jobCurrent').checked,
        description: document.getElementById('jobDesc').value.slice(0, 1500),
      });
      document.getElementById('formAddJob').reset();
      document.getElementById('formAddJob').classList.add('hidden');
      const btn = document.getElementById('btnToggleAddJobForm');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '+';
      renderCvModule();
      scheduleSave();
      showToast('Emploi ajouté au CV !');
    });

    document.getElementById('cvJobsList').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-job');
      if (!btn) return;
      const item = btn.closest('.charge-line-item[data-job-id]');
      if (item) openJobModal(item.dataset.jobId);
    });

    document.getElementById('btnCloseJobModal').addEventListener('click', closeJobModal);
    document.getElementById('btnCancelJobModal').addEventListener('click', closeJobModal);
    document.getElementById('modalEditJob').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditJob') closeJobModal();
    });

    document.getElementById('formEditJob').addEventListener('submit', (e) => {
      e.preventDefault();
      const cv = ensureCvExists();
      const job = cv.jobs.find((j) => j.id === document.getElementById('editJobId').value);
      if (!job) return;
      job.role = document.getElementById('editJobRole').value.trim().slice(0, 100) || job.role;
      job.company = document.getElementById('editJobCompany').value.trim().slice(0, 100);
      job.city = document.getElementById('editJobCity').value.trim().slice(0, 60);
      job.startDate = document.getElementById('editJobStart').value.trim().slice(0, 30);
      job.endDate = document.getElementById('editJobEnd').value.trim().slice(0, 30);
      job.current = document.getElementById('editJobCurrent').checked;
      job.description = document.getElementById('editJobDesc').value.slice(0, 1500);
      closeJobModal();
      renderCvModule();
      scheduleSave();
      showToast('Emploi mis à jour.');
    });

    document.getElementById('btnDeleteJobInModal').addEventListener('click', () => {
      const id = document.getElementById('editJobId').value;
      const cv = ensureCvExists();
      cv.jobs = cv.jobs.filter((j) => j.id !== id);
      closeJobModal();
      renderCvModule();
      scheduleSave();
      showToast('Emploi supprimé.');
    });

    document.getElementById('btnToggleAddEduForm').addEventListener('click', () => {
      const form = document.getElementById('formAddEdu');
      const btn = document.getElementById('btnToggleAddEduForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) document.getElementById('eduDegree').focus();
    });

    document.getElementById('formAddEdu').addEventListener('submit', (e) => {
      e.preventDefault();
      const cv = ensureCvExists();
      const degree = document.getElementById('eduDegree').value.trim();
      if (!degree) return;
      cv.education.unshift({
        id: uid('edu'),
        degree: degree.slice(0, 100),
        school: document.getElementById('eduSchool').value.trim().slice(0, 100),
        period: document.getElementById('eduPeriod').value.trim().slice(0, 40),
        description: document.getElementById('eduDesc').value.trim().slice(0, 800),
      });
      document.getElementById('formAddEdu').reset();
      document.getElementById('formAddEdu').classList.add('hidden');
      const btn = document.getElementById('btnToggleAddEduForm');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '+';
      renderCvModule();
      scheduleSave();
      showToast('Formation ajoutée !');
    });

    document.getElementById('cvEduList').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-edu');
      if (!btn) return;
      const item = btn.closest('.charge-line-item[data-edu-id]');
      if (item) openEduModal(item.dataset.eduId);
    });

    document.getElementById('btnCloseEduModal').addEventListener('click', closeEduModal);
    document.getElementById('btnCancelEduModal').addEventListener('click', closeEduModal);
    document.getElementById('modalEditEdu').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditEdu') closeEduModal();
    });

    document.getElementById('formEditEdu').addEventListener('submit', (e) => {
      e.preventDefault();
      const cv = ensureCvExists();
      const ed = cv.education.find((x) => x.id === document.getElementById('editEduId').value);
      if (!ed) return;
      ed.degree = document.getElementById('editEduDegree').value.trim().slice(0, 100) || ed.degree;
      ed.school = document.getElementById('editEduSchool').value.trim().slice(0, 100);
      ed.period = document.getElementById('editEduPeriod').value.trim().slice(0, 40);
      ed.description = document.getElementById('editEduDesc').value.trim().slice(0, 800);
      closeEduModal();
      renderCvModule();
      scheduleSave();
      showToast('Formation mise à jour.');
    });

    document.getElementById('btnDeleteEduInModal').addEventListener('click', () => {
      const id = document.getElementById('editEduId').value;
      const cv = ensureCvExists();
      cv.education = cv.education.filter((x) => x.id !== id);
      closeEduModal();
      renderCvModule();
      scheduleSave();
      showToast('Formation supprimée.');
    });

    document.getElementById('formAddCvSkill').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('cvSkillInput');
      const val = input.value.trim().slice(0, 50);
      if (!val) return;
      const cv = ensureCvExists();
      if (!cv.skills.includes(val)) cv.skills.push(val);
      input.value = '';
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvSkillsTags').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-skill-idx]');
      if (!btn) return;
      ensureCvExists().skills.splice(Number(btn.dataset.skillIdx), 1);
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('formAddCvLang').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('cvLangInput');
      const val = input.value.trim().slice(0, 50);
      if (!val) return;
      const cv = ensureCvExists();
      if (!cv.languages.includes(val)) cv.languages.push(val);
      input.value = '';
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvLangsTags').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lang-idx]');
      if (!btn) return;
      ensureCvExists().languages.splice(Number(btn.dataset.langIdx), 1);
      renderCvModule();
      scheduleSave();
    });

    // ATS Keywords controls
    document.getElementById('cvAtsSuggestions').addEventListener('click', (e) => {
      const btn = e.target.closest('.cv-ats-sugg-btn[data-ats-suggest]');
      if (!btn) return;
      const kw = btn.dataset.atsSuggest;
      const cv = ensureCvExists();
      const existingIdx = cv.atsKeywords.findIndex((x) => x.toLowerCase() === kw.toLowerCase());
      if (existingIdx >= 0) cv.atsKeywords.splice(existingIdx, 1);
      else if (cv.atsKeywords.length < 60) cv.atsKeywords.push(kw);
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('btnAddAllAtsSuggested').addEventListener('click', () => {
      const cv = ensureCvExists();
      if (!ATS || typeof ATS.suggestKeywordsForJob !== 'function') return;
      const info = ATS.suggestKeywordsForJob(cv.jobTitle, cv.summary);
      const lowerSet = new Set(cv.atsKeywords.map((k) => k.toLowerCase()));
      let addedCount = 0;
      for (const kw of info.suggestions) {
        if (!lowerSet.has(kw.toLowerCase()) && cv.atsKeywords.length < 60) {
          cv.atsKeywords.push(kw);
          lowerSet.add(kw.toLowerCase());
          addedCount++;
        }
      }
      renderCvModule();
      scheduleSave();
      showToast(addedCount > 0 ? `${addedCount} mot(s)-clé(s) RH ajoutés au CV !` : 'Tous les mots-clés suggérés sont déjà présents.');
    });

    document.getElementById('btnClearAtsKeywords').addEventListener('click', () => {
      const cv = ensureCvExists();
      if (!cv.atsKeywords.length) return;
      cv.atsKeywords = [];
      renderCvModule();
      scheduleSave();
      showToast('Mots-clés RH vidés.');
    });

    document.getElementById('formAddCvAts').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('cvAtsInput');
      const val = input.value.trim().slice(0, 45);
      if (!val) return;
      const cv = ensureCvExists();
      if (!cv.atsKeywords.some((k) => k.toLowerCase() === val.toLowerCase()) && cv.atsKeywords.length < 60) {
        cv.atsKeywords.push(val);
      }
      input.value = '';
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvAtsTags').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ats-idx]');
      if (!btn) return;
      ensureCvExists().atsKeywords.splice(Number(btn.dataset.atsIdx), 1);
      renderCvModule();
      scheduleSave();
    });

    document.getElementById('cvAtsVisibleToggle').addEventListener('change', (e) => {
      ensureCvExists().atsVisibleFooter = Boolean(e.target.checked);
      renderInlineCvPreview();
      scheduleSave();
    });

    document.getElementById('btnToggleAtsOffer').addEventListener('click', () => {
      const panel = document.getElementById('atsOfferPanel');
      panel.classList.toggle('hidden');
      renderCvAtsOfferAnalysis();
    });

    document.getElementById('cvAtsOfferText').addEventListener('input', renderCvAtsOfferAnalysis);

    document.getElementById('cvAtsOfferResult').addEventListener('click', (e) => {
      const cv = ensureCvExists();
      const singleBtn = e.target.closest('[data-ats-offer-kw]');
      if (singleBtn) {
        const kw = singleBtn.dataset.atsOfferKw;
        if (!cv.atsKeywords.some((k) => k.toLowerCase() === kw.toLowerCase()) && cv.atsKeywords.length < 60) {
          cv.atsKeywords.push(kw);
          renderCvModule();
          scheduleSave();
        }
        return;
      }
      if (e.target.closest('#btnAddMissingOfferAts')) {
        const txt = document.getElementById('cvAtsOfferText').value.trim();
        if (!txt || !ATS) return;
        const analysis = ATS.analyzeJobOffer(txt, cv);
        const lowerSet = new Set(cv.atsKeywords.map((k) => k.toLowerCase()));
        let added = 0;
        for (const kw of analysis.missing) {
          if (!lowerSet.has(kw.toLowerCase()) && cv.atsKeywords.length < 60) {
            cv.atsKeywords.push(kw);
            lowerSet.add(kw.toLowerCase());
            added++;
          }
        }
        renderCvModule();
        scheduleSave();
        if (added > 0) showToast(`${added} mot(s)-clé(s) de l'annonce ajoutés !`);
      }
    });

    document.getElementById('btnCvInlineMobile').addEventListener('click', () => {
      cvInlineMode = 'mobile';
      fitInlineCvA4Scale();
    });
    document.getElementById('btnCvInlineA4').addEventListener('click', () => {
      cvInlineMode = 'a4';
      fitInlineCvA4Scale();
    });
    document.getElementById('btnDownloadCombinedPdf').addEventListener('click', downloadCombinedCvAndCoverPdf);
    document.getElementById('btnDownloadCombinedPdfFromLetter').addEventListener('click', downloadCombinedCvAndCoverPdf);
    document.getElementById('btnDownloadCvPdf').addEventListener('click', downloadCvPdf);
    document.getElementById('btnDownloadCvPdfBottom').addEventListener('click', downloadCvPdf);
    document.getElementById('btnOpenCvZoom').addEventListener('click', openCvZoomModal);
    document.getElementById('btnCloseCvZoomModal').addEventListener('click', closeCvZoomModal);
    document.getElementById('btnDoneCvZoom').addEventListener('click', closeCvZoomModal);
    document.getElementById('btnDownloadCvFromZoom').addEventListener('click', downloadCvPdf);
    document.getElementById('modalCvZoom').addEventListener('click', (e) => {
      if (e.target.id === 'modalCvZoom') closeCvZoomModal();
    });
    document.getElementById('btnCvZoomFit').addEventListener('click', () => {
      cvZoomScale = computeCvFitPageScale();
      applyCvZoomScale();
      const vp = document.getElementById('cvZoomViewport');
      if (vp) {
        vp.scrollLeft = 0;
        vp.scrollTop = 0;
      }
    });
    document.getElementById('btnCvZoomIn').addEventListener('click', () => {
      cvZoomScale = Math.min(1.6, Math.round((cvZoomScale + 0.12) * 100) / 100);
      applyCvZoomScale();
    });
    document.getElementById('btnCvZoomOut').addEventListener('click', () => {
      cvZoomScale = Math.max(0.22, Math.round((cvZoomScale - 0.12) * 100) / 100);
      applyCvZoomScale();
    });
    window.addEventListener('resize', fitInlineCvA4Scale);

    // Calendar module events
    document.getElementById('btnCalToday').addEventListener('click', () => {
      const todayIso = getTodayIso();
      calViewYear = Number(todayIso.slice(0, 4));
      calViewMonth = Number(todayIso.slice(5, 7)) - 1;
      openCalDayModal(todayIso);
    });
    document.getElementById('btnCalPrevMonth').addEventListener('click', () => {
      calViewMonth -= 1;
      if (calViewMonth < 0) {
        calViewMonth = 11;
        calViewYear -= 1;
      }
      renderCalendarModule();
    });
    document.getElementById('btnCalNextMonth').addEventListener('click', () => {
      calViewMonth += 1;
      if (calViewMonth > 11) {
        calViewMonth = 0;
        calViewYear += 1;
      }
      renderCalendarModule();
    });

    document.getElementById('calViewSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cal-view]');
      if (!btn) return;
      calViewMode = btn.dataset.calView === 'agenda' ? 'agenda' : 'month';
      renderCalendarModule();
    });

    document.getElementById('btnCalAgendaAddToday').addEventListener('click', () => {
      openCalDayModal(getTodayIso());
      const tForm = document.getElementById('formAddTask');
      if (tForm) tForm.classList.remove('hidden');
    });

    document.getElementById('calAgendaList').addEventListener('change', (e) => {
      const chk = e.target.closest('.chk-agenda-task');
      if (!chk) return;
      const cal = ensureCalendarExists();
      const task = cal.tasks.find((t) => t.id === chk.dataset.tskId);
      if (!task) return;
      C.toggleTaskDoneOnDate(task, chk.dataset.calDate, chk.checked);
      renderCalendarModule();
      scheduleSave();
    });

    document.getElementById('calAgendaList').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-agenda-open-day');
      if (!btn) return;
      openCalDayModal(btn.dataset.calDate);
    });

    document.getElementById('calMonthGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.cal-day-cell[data-cal-date]');
      if (!btn) return;
      openCalDayModal(btn.dataset.calDate);
    });

    document.getElementById('btnCloseCalDayModal').addEventListener('click', closeCalDayModal);
    document.getElementById('modalCalDay').addEventListener('click', (e) => {
      if (e.target.id === 'modalCalDay') closeCalDayModal();
    });

    document.getElementById('btnToggleDayTaskForm').addEventListener('click', () => {
      const tForm = document.getElementById('formAddTask');
      const willShow = tForm.classList.contains('hidden');
      tForm.classList.toggle('hidden', !willShow);
      if (willShow) document.getElementById('tskTitle').focus();
    });

    document.getElementById('formAddTask').addEventListener('submit', (e) => {
      e.preventDefault();
      const cal = ensureCalendarExists();
      const title = document.getElementById('tskTitle').value.trim();
      const time = document.getElementById('tskTime').value || '';
      const priority = document.getElementById('tskPriority').value || 'normal';
      const repeat = (document.getElementById('tskRepeat') && document.getElementById('tskRepeat').value) || 'none';
      if (!title) return;
      cal.tasks.push({
        id: uid('tsk'),
        date: calSelectedDate,
        title,
        time,
        priority,
        repeat,
        done: false,
        doneDates: [],
      });
      document.getElementById('tskTitle').value = '';
      document.getElementById('tskTime').value = '';
      if (document.getElementById('tskRepeat')) document.getElementById('tskRepeat').value = 'none';
      document.getElementById('formAddTask').classList.add('hidden');
      renderCalendarModule();
      scheduleSave();
      showToast('Tâche ajoutée.');
    });

    const modalBody = document.getElementById('calDayModalBody');
    modalBody.addEventListener('change', (e) => {
      const cal = ensureCalendarExists();
      const tskTr = e.target.closest('tr[data-modal-tsk-id]');
      if (!tskTr) return;
      const task = cal.tasks.find((t) => t.id === tskTr.dataset.modalTskId);
      if (!task) return;
      if (e.target.classList.contains('chk-modal-task')) {
        C.toggleTaskDoneOnDate(task, calSelectedDate, e.target.checked);
      } else if (e.target.classList.contains('input-modal-task-title')) {
        task.title = e.target.value.trim().slice(0, 120) || task.title;
      } else if (e.target.classList.contains('select-modal-task-prio')) {
        task.priority = e.target.value;
      } else if (e.target.classList.contains('select-modal-task-repeat')) {
        task.repeat = e.target.value;
      }
      renderCalendarModule();
      scheduleSave();
    });

    modalBody.addEventListener('click', (e) => {
      const cal = ensureCalendarExists();
      const tskTr = e.target.closest('tr[data-modal-tsk-id]');
      if (!tskTr) return;
      const tskId = tskTr.dataset.modalTskId;
      if (e.target.closest('.btn-postpone-task')) {
        const task = cal.tasks.find((t) => t.id === tskId);
        if (task) {
          task.date = C.addDaysIso(task.date, 1);
          renderCalendarModule();
          scheduleSave();
          showToast('Tâche reportée au lendemain.');
        }
      } else if (e.target.closest('.btn-delete-task')) {
        cal.tasks = cal.tasks.filter((t) => t.id !== tskId);
        renderCalendarModule();
        scheduleSave();
        showToast('Tâche supprimée.');
      }
    });

    // Mes Charge Fix events
    document.getElementById('btnChargesPrevMonth').addEventListener('click', () => {
      chargesViewMonth -= 1;
      if (chargesViewMonth < 0) {
        chargesViewMonth = 11;
        chargesViewYear -= 1;
      }
      renderChargesModule();
    });
    document.getElementById('btnChargesNextMonth').addEventListener('click', () => {
      chargesViewMonth += 1;
      if (chargesViewMonth > 11) {
        chargesViewMonth = 0;
        chargesViewYear += 1;
      }
      renderChargesModule();
    });

    document.getElementById('chgFrequency').addEventListener('change', (e) => {
      document.getElementById('chgExceptionalWrap').classList.toggle('hidden', e.target.value !== 'one_time');
    });
    document.getElementById('editChgFrequency').addEventListener('change', (e) => {
      document.getElementById('editChgExceptionalWrap').classList.toggle('hidden', e.target.value !== 'one_time');
    });

    document.getElementById('btnToggleAddChargeForm').addEventListener('click', () => {
      const form = document.getElementById('formAddCharge');
      const btn = document.getElementById('btnToggleAddChargeForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) document.getElementById('chgName').focus();
    });

    document.getElementById('formAddCharge').addEventListener('submit', (e) => {
      e.preventDefault();
      const charges = ensureFixedChargesExists();
      const name = document.getElementById('chgName').value.trim();
      const amount = Math.max(0, C.round2(document.getElementById('chgAmount').value));
      const frequency = document.getElementById('chgFrequency').value || 'monthly';
      const category = document.getElementById('chgCategory').value || 'Abonnements';
      const rawDay = Number(document.getElementById('chgBillingDay').value);
      const billingDay = Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 31 ? rawDay : null;
      let targetMonth = '';
      if (frequency === 'one_time') {
        const ty = Number(document.getElementById('chgTargetYear').value) || chargesViewYear;
        const tm = Number(document.getElementById('chgTargetMonth').value);
        const safeM = Number.isInteger(tm) && tm >= 0 && tm <= 11 ? tm : chargesViewMonth;
        targetMonth = `${ty}-${String(safeM + 1).padStart(2, '0')}`;
      }
      if (!name) return;

      charges.push({
        id: uid('chg'),
        name: name.slice(0, 80),
        category,
        amount,
        frequency,
        targetMonth,
        billingDay,
        active: true,
        note: '',
      });
      document.getElementById('chgName').value = '';
      document.getElementById('chgAmount').value = '';
      document.getElementById('chgBillingDay').value = '';
      document.getElementById('chgFrequency').value = 'monthly';
      document.getElementById('chgExceptionalWrap').classList.add('hidden');
      document.getElementById('formAddCharge').classList.add('hidden');
      const toggleBtn = document.getElementById('btnToggleAddChargeForm');
      toggleBtn.setAttribute('aria-expanded', 'false');
      toggleBtn.textContent = '+';
      renderChargesModule();
      scheduleSave();
      showToast(
        frequency === 'one_time'
          ? `Charge exceptionnelle ajoutée pour ${formatTargetMonthLabel(targetMonth)}.`
          : 'Charge ajoutée.'
      );
    });

    document.getElementById('chargesBreakdown').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-charge');
      if (!btn) return;
      const item = btn.closest('.charge-line-item[data-chg-id]');
      if (!item) return;
      openChargeModal(item.dataset.chgId);
    });

    document.getElementById('btnCloseChargeModal').addEventListener('click', closeChargeModal);
    document.getElementById('btnCancelChargeModal').addEventListener('click', closeChargeModal);
    document.getElementById('modalEditCharge').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditCharge') closeChargeModal();
    });

    document.getElementById('formEditCharge').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('editChgId').value;
      const charges = ensureFixedChargesExists();
      const charge = charges.find((c) => c.id === id);
      if (!charge) return;

      const name = document.getElementById('editChgName').value.trim();
      if (name) charge.name = name.slice(0, 80);
      charge.amount = Math.max(0, C.round2(document.getElementById('editChgAmount').value));
      const d = Number(document.getElementById('editChgBillingDay').value);
      charge.billingDay = Number.isInteger(d) && d >= 1 && d <= 31 ? d : null;
      charge.frequency = document.getElementById('editChgFrequency').value || 'monthly';
      if (charge.frequency === 'one_time') {
        const ty = Number(document.getElementById('editChgTargetYear').value) || chargesViewYear;
        const tm = Number(document.getElementById('editChgTargetMonth').value);
        const safeM = Number.isInteger(tm) && tm >= 0 && tm <= 11 ? tm : chargesViewMonth;
        charge.targetMonth = `${ty}-${String(safeM + 1).padStart(2, '0')}`;
      } else {
        charge.targetMonth = '';
      }
      charge.category = document.getElementById('editChgCategory').value || 'Abonnements';
      charge.active = document.getElementById('editChgActive').checked;

      closeChargeModal();
      renderChargesModule();
      scheduleSave();
      showToast('Charge modifiée.');
    });

    document.getElementById('btnDeleteChargeInModal').addEventListener('click', () => {
      const id = document.getElementById('editChgId').value;
      state.fixedCharges = ensureFixedChargesExists().filter((c) => c.id !== id);
      closeChargeModal();
      renderChargesModule();
      scheduleSave();
      showToast('Charge supprimée.');
    });

    // Mes Notes & Idées events
    document.getElementById('btnNewNote').addEventListener('click', () => openNoteModal(null));
    document.getElementById('filterNoteSearch').addEventListener('input', renderNotesModule);
    document.getElementById('notesCatFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.note-cat-pill[data-note-cat]');
      if (!btn) return;
      activeNoteFilter = btn.dataset.noteCat;
      renderNotesModule();
    });

    document.getElementById('notesGrid').addEventListener('click', (e) => {
      if (e.target.closest('a.note-card-ext-link')) {
        e.stopPropagation();
        return;
      }

      const card = e.target.closest('.note-card[data-note-id]');
      if (!card) return;
      const noteId = card.dataset.noteId;
      const notes = ensureNotesExists();
      const note = notes.find((n) => n.id === noteId);
      if (!note) return;

      if (e.target.closest('.btn-pin-note')) {
        note.pinned = !note.pinned;
        note.updatedAt = new Date().toISOString();
        renderNotesModule();
        scheduleSave();
        return;
      }

      if (e.target.closest('.btn-delete-note')) {
        state.notes = notes.filter((n) => n.id !== noteId);
        renderNotesModule();
        scheduleSave();
        showToast('Élément supprimé.');
        return;
      }

      const listToggleBtn = e.target.closest('.btn-toggle-list-item[data-item-idx]');
      if (listToggleBtn && Array.isArray(note.listItems)) {
        const idx = Number(listToggleBtn.dataset.itemIdx);
        if (Number.isInteger(idx) && note.listItems[idx]) {
          note.listItems[idx].checked = !note.listItems[idx].checked;
          note.updatedAt = new Date().toISOString();
          renderNotesModule();
          scheduleSave();
        }
        return;
      }

      if (e.target.closest('.note-debt-settle-btn')) {
        note.debt = note.debt && typeof note.debt === 'object' ? note.debt : { direction: 'owed_to_me', person: '', what: '', amount: 0, date: '', settled: false };
        note.debt.settled = !note.debt.settled;
        note.updatedAt = new Date().toISOString();
        renderNotesModule();
        scheduleSave();
        showToast(note.debt.settled ? 'Dette marquée remboursée !' : 'Dette réouverte.');
        return;
      }

      openNoteModal(noteId);
    });

    document.getElementById('noteCategory').addEventListener('change', (e) => {
      const isEdit = Boolean(document.getElementById('noteEditId').value);
      syncNoteEditorFieldsForCategory(e.target.value, isEdit);
    });

    document.getElementById('noteDebtDirPills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-debt-dir]');
      if (!pill) return;
      syncNoteDebtDirUI(pill.dataset.debtDir);
    });

    document.getElementById('btnAddNoteListItem').addEventListener('click', () => {
      if (commitNoteListDraftItem()) {
        document.getElementById('noteListItemInput').focus();
      }
    });

    document.getElementById('noteListItemInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitNoteListDraftItem();
      }
    });

    document.getElementById('noteListItemUrl').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitNoteListDraftItem();
      }
    });

    document.getElementById('noteListItemsDraft').addEventListener('click', (e) => {
      const del = e.target.closest('.btn-del-note-draft-item[data-idx]');
      if (del) {
        const idx = Number(del.dataset.idx);
        if (Number.isInteger(idx) && idx >= 0 && idx < noteListDraft.length) {
          noteListDraft.splice(idx, 1);
          renderNoteListDraft();
        }
        return;
      }
      const chk = e.target.closest('.chk-note-draft-item[data-idx]');
      if (chk) {
        const idx = Number(chk.dataset.idx);
        if (Number.isInteger(idx) && noteListDraft[idx]) {
          noteListDraft[idx].checked = Boolean(chk.checked);
        }
      }
    });

    document.getElementById('btnCloseNoteModal').addEventListener('click', closeNoteModal);
    document.getElementById('btnCancelNoteModal').addEventListener('click', closeNoteModal);
    document.getElementById('modalNoteEditor').addEventListener('click', (e) => {
      if (e.target.id === 'modalNoteEditor') closeNoteModal();
    });

    document.getElementById('formNoteEditor').addEventListener('submit', (e) => {
      e.preventDefault();
      const notes = ensureNotesExists();
      const editId = document.getElementById('noteEditId').value;
      const category = document.getElementById('noteCategory').value || 'note';
      const color = document.getElementById('noteColor').value || 'default';
      const pinned = document.getElementById('notePinned').checked;
      const content = document.getElementById('noteContent').value.slice(0, 4000);
      const dueDate = category === 'important' ? (document.getElementById('noteDueDate').value || '') : '';

      let title = document.getElementById('noteTitle').value.trim().slice(0, 100);
      let listItems = [];
      let debt = { direction: 'owed_to_me', person: '', what: '', amount: 0, date: '', settled: false };

      if (category === 'list') {
        commitNoteListDraftItem();
        listItems = noteListDraft.map((it) => ({ text: it.text, url: it.url, checked: Boolean(it.checked) }));
        if (!title && !listItems.length && !content.trim()) {
          showToast('Donnez un nom ou ajoutez au moins un article à la liste.', true);
          return;
        }
      } else if (category === 'debt') {
        const person = document.getElementById('noteDebtPerson').value.trim().slice(0, 80);
        const amount = Math.max(0, C.round2(document.getElementById('noteDebtAmount').value));
        const what = document.getElementById('noteDebtWhat').value.trim().slice(0, 160);
        const date = document.getElementById('noteDebtDate').value || '';
        const direction = document.getElementById('noteDebtDirection').value === 'i_owe' ? 'i_owe' : 'owed_to_me';
        const settled = document.getElementById('noteDebtSettled').checked;
        if (!person && !what && !amount) {
          showToast('Indiquez au moins la personne et le montant.', true);
          return;
        }
        debt = { direction, person, what, amount, date, settled };
        title = person || what || 'Dette';
      } else {
        if (!title && !content.trim()) {
          showToast('Écrivez au moins un titre ou un texte.', true);
          return;
        }
      }

      const nowIso = new Date().toISOString();
      if (editId) {
        const existing = notes.find((n) => n.id === editId);
        if (existing) {
          existing.title = title || 'Sans titre';
          existing.content = content;
          existing.category = category;
          existing.color = color;
          existing.pinned = pinned;
          existing.dueDate = dueDate;
          existing.listItems = listItems;
          existing.debt = debt;
          existing.updatedAt = nowIso;
        }
      } else {
        notes.unshift({
          id: uid('note'),
          title: title || 'Sans titre',
          content,
          category,
          color,
          pinned,
          dueDate,
          listItems,
          debt,
          updatedAt: nowIso,
        });
      }

      closeNoteModal();
      renderNotesModule();
      scheduleSave();
      showToast(editId ? 'Enregistrement mis à jour.' : 'Enregistré !');
    });

    document.getElementById('btnDeleteNoteInModal').addEventListener('click', () => {
      const editId = document.getElementById('noteEditId').value;
      if (!editId) return;
      state.notes = ensureNotesExists().filter((n) => n.id !== editId);
      closeNoteModal();
      renderNotesModule();
      scheduleSave();
      showToast('Note supprimée.');
    });

    document.getElementById('btnCopyNoteContent').addEventListener('click', async () => {
      const cat = document.getElementById('noteCategory').value;
      let text = document.getElementById('noteContent').value || '';
      if (cat === 'list' && noteListDraft.length) {
        const itemsText = noteListDraft
          .map((it) => `${it.checked ? '[x]' : '[ ]'} ${it.text}${it.url ? ` (${it.url})` : ''}`)
          .join('\n');
        text = [document.getElementById('noteTitle').value, itemsText, text].filter(Boolean).join('\n');
      } else if (cat === 'debt') {
        const dir = document.getElementById('noteDebtDirection').value === 'i_owe' ? 'Je dois' : 'On me doit';
        const person = document.getElementById('noteDebtPerson').value;
        const amt = document.getElementById('noteDebtAmount').value;
        const what = document.getElementById('noteDebtWhat').value;
        text = [`${dir} : ${person}`, amt ? `${amt} €` : '', what, text].filter(Boolean).join(' — ');
      } else if (!text) {
        text = document.getElementById('noteTitle').value;
      }
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast('Texte copié !');
      } catch {
        showToast('Sélectionnez le texte pour le copier.', true);
      }
    });

    document.querySelectorAll('#module-budget .nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Mon Évolution (Mes Habitudes 30j + Me Connaître)
    document.querySelectorAll('.evo-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeEvoTab = btn.dataset.evoTab === 'self' ? 'self' : 'habits30';
        renderEvolutionModule();
      });
    });

    document.getElementById('btnToggleAddHabit30Form').addEventListener('click', () => {
      const form = document.getElementById('formAddHabit30');
      const btn = document.getElementById('btnToggleAddHabit30Form');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) {
        const startEl = document.getElementById('habit30StartDate');
        if (startEl && !startEl.value) startEl.value = getTodayIso();
        document.getElementById('habit30Name').focus();
      }
    });

    document.getElementById('formAddHabit30').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('habit30Name').value.trim().slice(0, 80);
      const category = document.getElementById('habit30Category').value || 'Discipline';
      const startDate = document.getElementById('habit30StartDate').value || getTodayIso();
      const note = document.getElementById('habit30Note').value.trim().slice(0, 600);
      const reward = document.getElementById('habit30Reward').value.trim().slice(0, 240);
      if (!name) return;

      ensureEvolutionExists().habits30.unshift({
        id: uid('hab30'),
        name,
        category,
        startDate,
        daysDone: [],
        daysMissed: [],
        note,
        reward,
      });
      document.getElementById('formAddHabit30').reset();
      document.getElementById('habit30StartDate').value = getTodayIso();
      document.getElementById('formAddHabit30').classList.add('hidden');
      const btn = document.getElementById('btnToggleAddHabit30Form');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '+';
      renderHabits30Panel();
      scheduleSave();
      showToast('Habitude 30j créée ! Appuie dessus pour ouvrir le suivi.');
    });

    document.getElementById('habits30List').addEventListener('click', (e) => {
      const editBtn = e.target.closest('.btn-edit-habit30[data-habit-id]');
      if (editBtn) {
        e.stopPropagation();
        openHabit30Modal(editBtn.dataset.habitId);
        return;
      }

      const quickBtn = e.target.closest('.evo-quick-status-btn[data-habit-id]');
      if (quickBtn) {
        e.stopPropagation();
        const habit = ensureEvolutionExists().habits30.find((h) => h.id === quickBtn.dataset.habitId);
        if (!habit) return;
        const iso = quickBtn.dataset.today || getTodayIso();
        const desired = quickBtn.dataset.status === 'missed' ? 'missed' : 'done';
        const alreadySame = desired === 'done'
          ? Array.isArray(habit.daysDone) && habit.daysDone.includes(iso)
          : Array.isArray(habit.daysMissed) && habit.daysMissed.includes(iso);
        const res = C.setHabit30DayStatus(habit, iso, alreadySame ? 'none' : desired);
        if (res.changed) {
          renderHabits30Panel();
          scheduleSave();
          if (res.done) showToast(`✓ ${habit.name} validée aujourd'hui !`);
          else if (res.missed) showToast(`✕ ${habit.name} notée « pas fait » aujourd'hui.`);
          else showToast('Statut du jour effacé.');
        }
        return;
      }

      const dayBtn = e.target.closest('.evo-day-cell[data-habit-id][data-date]');
      if (dayBtn) {
        e.stopPropagation();
        const habit = ensureEvolutionExists().habits30.find((h) => h.id === dayBtn.dataset.habitId);
        if (!habit) return;
        const res = C.toggleHabit30Day(habit, dayBtn.dataset.date);
        if (res.changed) {
          renderHabits30Panel();
          scheduleSave();
        }
        return;
      }

      const toggleHead = e.target.closest('.evo-habit-toggle-head[data-habit-id]');
      if (toggleHead) {
        const id = toggleHead.dataset.habitId;
        if (expandedHabit30Ids.has(id)) expandedHabit30Ids.delete(id);
        else expandedHabit30Ids.add(id);
        renderHabits30Panel();
      }
    });

    document.getElementById('habits30List').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const toggleHead = e.target.closest('.evo-habit-toggle-head[data-habit-id]');
      if (!toggleHead || e.target.closest('button')) return;
      e.preventDefault();
      const id = toggleHead.dataset.habitId;
      if (expandedHabit30Ids.has(id)) expandedHabit30Ids.delete(id);
      else expandedHabit30Ids.add(id);
      renderHabits30Panel();
    });

    document.addEventListener('click', (e) => {
      const helpBtn = e.target.closest('[data-evo-help]');
      if (helpBtn) {
        openEvoInfoModal(helpBtn.dataset.evoHelp);
      }
    });

    document.getElementById('btnCloseEvoInfoModal').addEventListener('click', closeEvoInfoModal);
    document.getElementById('btnDoneEvoInfoModal').addEventListener('click', closeEvoInfoModal);
    document.getElementById('modalEvoInfo').addEventListener('click', (e) => {
      if (e.target.id === 'modalEvoInfo') closeEvoInfoModal();
    });

    document.getElementById('btnCloseHabit30Modal').addEventListener('click', closeHabit30Modal);
    document.getElementById('btnCancelHabit30').addEventListener('click', closeHabit30Modal);
    document.getElementById('modalHabit30').addEventListener('click', (e) => {
      if (e.target.id === 'modalHabit30') closeHabit30Modal();
    });
    document.getElementById('formEditHabit30').addEventListener('submit', (e) => {
      e.preventDefault();
      const habit = ensureEvolutionExists().habits30.find((h) => h.id === editingHabit30Id);
      if (!habit) return;
      const name = document.getElementById('editHabit30Name').value.trim().slice(0, 80);
      if (!name) return;
      habit.name = name;
      habit.category = document.getElementById('editHabit30Category').value || 'Discipline';
      habit.startDate = document.getElementById('editHabit30StartDate').value || getTodayIso();
      habit.note = document.getElementById('editHabit30Note').value.trim().slice(0, 600);
      habit.reward = document.getElementById('editHabit30Reward').value.trim().slice(0, 240);
      closeHabit30Modal();
      renderHabits30Panel();
      scheduleSave();
      showToast('Habitude mise à jour.');
    });
    document.getElementById('btnResetHabit30Cycle').addEventListener('click', () => {
      const habit = ensureEvolutionExists().habits30.find((h) => h.id === editingHabit30Id);
      if (!habit) return;
      habit.startDate = getTodayIso();
      habit.daysDone = [];
      habit.daysMissed = [];
      closeHabit30Modal();
      renderHabits30Panel();
      scheduleSave();
      showToast('Nouveau cycle de 30 jours démarré aujourd\'hui !');
    });
    document.getElementById('btnDeleteHabit30').addEventListener('click', () => {
      if (!editingHabit30Id) return;
      ensureEvolutionExists().habits30 = ensureEvolutionExists().habits30.filter((h) => h.id !== editingHabit30Id);
      closeHabit30Modal();
      renderHabits30Panel();
      scheduleSave();
      showToast('Habitude supprimée.');
    });

    document.getElementById('btnToggleAddTraitForm').addEventListener('click', () => {
      const form = document.getElementById('formAddSelfTrait');
      const btn = document.getElementById('btnToggleAddTraitForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) document.getElementById('traitLabel').focus();
    });

    document.getElementById('addTraitLevelPills').addEventListener('click', (e) => {
      const pill = e.target.closest('.evo-level-pill[data-level]');
      if (!pill) return;
      syncLevelPillsUI('addTraitLevelPills', 'traitLevel', pill.dataset.level);
    });

    document.getElementById('editTraitLevelPills').addEventListener('click', (e) => {
      const pill = e.target.closest('.evo-level-pill[data-level]');
      if (!pill) return;
      syncLevelPillsUI('editTraitLevelPills', 'editTraitLevel', pill.dataset.level);
    });

    document.getElementById('btnAddTraitDetailDraft').addEventListener('click', () => {
      if (commitTraitDetailDraft('traitDetailDraftInput', addTraitDetailsDraft, 'addTraitDetailsDraftList', 'btn-del-add-trait-detail')) {
        document.getElementById('traitDetailDraftInput').focus();
      }
    });

    document.getElementById('traitDetailDraftInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitTraitDetailDraft('traitDetailDraftInput', addTraitDetailsDraft, 'addTraitDetailsDraftList', 'btn-del-add-trait-detail');
      }
    });

    document.getElementById('addTraitDetailsDraftList').addEventListener('click', (e) => {
      const del = e.target.closest('.btn-del-add-trait-detail[data-idx]');
      if (!del) return;
      const idx = Number(del.dataset.idx);
      if (Number.isInteger(idx) && idx >= 0 && idx < addTraitDetailsDraft.length) {
        addTraitDetailsDraft.splice(idx, 1);
        renderTraitDetailsDraft('addTraitDetailsDraftList', addTraitDetailsDraft, 'btn-del-add-trait-detail');
      }
    });

    document.getElementById('btnAddEditTraitDetail').addEventListener('click', () => {
      if (commitTraitDetailDraft('editTraitDetailInput', editTraitDetailsDraft, 'editTraitDetailsList', 'btn-del-edit-trait-detail')) {
        document.getElementById('editTraitDetailInput').focus();
      }
    });

    document.getElementById('editTraitDetailInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitTraitDetailDraft('editTraitDetailInput', editTraitDetailsDraft, 'editTraitDetailsList', 'btn-del-edit-trait-detail');
      }
    });

    document.getElementById('editTraitDetailsList').addEventListener('click', (e) => {
      const del = e.target.closest('.btn-del-edit-trait-detail[data-idx]');
      if (!del) return;
      const idx = Number(del.dataset.idx);
      if (Number.isInteger(idx) && idx >= 0 && idx < editTraitDetailsDraft.length) {
        editTraitDetailsDraft.splice(idx, 1);
        renderTraitDetailsDraft('editTraitDetailsList', editTraitDetailsDraft, 'btn-del-edit-trait-detail');
      }
    });

    document.getElementById('formAddSelfTrait').addEventListener('submit', (e) => {
      e.preventDefault();
      const label = document.getElementById('traitLabel').value.trim().slice(0, 120);
      const category = document.getElementById('traitCategory').value || 'Caractère';
      const level = document.getElementById('traitLevel').value || 'improve';
      const issue = document.getElementById('traitIssue').value.trim().slice(0, 400);
      commitTraitDetailDraft('traitDetailDraftInput', addTraitDetailsDraft, 'addTraitDetailsDraftList', 'btn-del-add-trait-detail');
      const details = [...addTraitDetailsDraft];
      if (!label) return;

      ensureEvolutionExists().selfTraits.unshift({
        id: uid('trait'),
        label,
        category,
        level,
        issue,
        details,
        note: details[0] || '',
      });
      document.getElementById('formAddSelfTrait').reset();
      addTraitDetailsDraft = [];
      renderTraitDetailsDraft('addTraitDetailsDraftList', addTraitDetailsDraft, 'btn-del-add-trait-detail');
      syncLevelPillsUI('addTraitLevelPills', 'traitLevel', level);
      document.getElementById('formAddSelfTrait').classList.add('hidden');
      const btn = document.getElementById('btnToggleAddTraitForm');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '+';
      renderSelfTraitsPanel();
      scheduleSave();
      showToast('Point ajouté à Me Connaître !');
    });

    document.getElementById('traitLevelFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-trait-level]');
      if (!btn) return;
      activeTraitLevelFilter = btn.dataset.traitLevel || 'all';
      renderSelfTraitsPanel();
    });

    document.getElementById('filterTraitCategory').addEventListener('change', (e) => {
      activeTraitCategoryFilter = e.target.value || 'all';
      renderSelfTraitsPanel();
    });

    document.getElementById('selfTraitsList').addEventListener('click', (e) => {
      const cycleBtn = e.target.closest('.btn-cycle-trait-level[data-trait-id]');
      if (cycleBtn) {
        e.stopPropagation();
        const trait = ensureEvolutionExists().selfTraits.find((t) => t.id === cycleBtn.dataset.traitId);
        if (!trait) return;
        const order = { negative: 'improve', improve: 'positive', positive: 'negative' };
        trait.level = order[trait.level] || 'improve';
        renderSelfTraitsPanel();
        scheduleSave();
        return;
      }

      const addDetBtn = e.target.closest('.btn-add-trait-detail-inline[data-trait-id]');
      if (addDetBtn) {
        e.stopPropagation();
        openSelfTraitModal(addDetBtn.dataset.traitId, true);
        return;
      }

      const editBtn = e.target.closest('.btn-edit-self-trait[data-trait-id]');
      if (editBtn) {
        e.stopPropagation();
        openSelfTraitModal(editBtn.dataset.traitId, false);
        return;
      }

      const toggleHead = e.target.closest('.evo-trait-toggle-head[data-trait-id]');
      if (toggleHead) {
        const id = toggleHead.dataset.traitId;
        if (expandedSelfTraitIds.has(id)) expandedSelfTraitIds.delete(id);
        else expandedSelfTraitIds.add(id);
        renderSelfTraitsPanel();
      }
    });

    document.getElementById('selfTraitsList').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const toggleHead = e.target.closest('.evo-trait-toggle-head[data-trait-id]');
      if (!toggleHead || e.target.closest('button')) return;
      e.preventDefault();
      const id = toggleHead.dataset.traitId;
      if (expandedSelfTraitIds.has(id)) expandedSelfTraitIds.delete(id);
      else expandedSelfTraitIds.add(id);
      renderSelfTraitsPanel();
    });

    document.getElementById('btnCloseSelfTraitModal').addEventListener('click', closeSelfTraitModal);
    document.getElementById('btnCancelSelfTrait').addEventListener('click', closeSelfTraitModal);
    document.getElementById('modalSelfTrait').addEventListener('click', (e) => {
      if (e.target.id === 'modalSelfTrait') closeSelfTraitModal();
    });
    document.getElementById('formEditSelfTrait').addEventListener('submit', (e) => {
      e.preventDefault();
      const trait = ensureEvolutionExists().selfTraits.find((t) => t.id === editingSelfTraitId);
      if (!trait) return;
      const label = document.getElementById('editTraitLabel').value.trim().slice(0, 120);
      if (!label) return;
      commitTraitDetailDraft('editTraitDetailInput', editTraitDetailsDraft, 'editTraitDetailsList', 'btn-del-edit-trait-detail');
      trait.label = label;
      trait.category = document.getElementById('editTraitCategory').value || 'Caractère';
      trait.level = document.getElementById('editTraitLevel').value || 'improve';
      trait.issue = document.getElementById('editTraitIssue').value.trim().slice(0, 400);
      trait.details = [...editTraitDetailsDraft];
      trait.note = trait.details[0] || '';
      closeSelfTraitModal();
      renderSelfTraitsPanel();
      scheduleSave();
      showToast('Point mis à jour.');
    });
    document.getElementById('btnDeleteSelfTrait').addEventListener('click', () => {
      if (!editingSelfTraitId) return;
      ensureEvolutionExists().selfTraits = ensureEvolutionExists().selfTraits.filter((t) => t.id !== editingSelfTraitId);
      closeSelfTraitModal();
      renderSelfTraitsPanel();
      scheduleSave();
      showToast('Point supprimé.');
    });

    document.getElementById('btnDashGoSavings').addEventListener('click', () => {
      switchTab('main');
      document.getElementById('savingsSectionAnchor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.getElementById('btnToggleAddGoalForm').addEventListener('click', () => {
      const form = document.getElementById('formAddSavingsGoal');
      const btn = document.getElementById('btnToggleAddGoalForm');
      const willShow = form.classList.contains('hidden');
      form.classList.toggle('hidden', !willShow);
      btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      btn.textContent = willShow ? '−' : '+';
      if (willShow) document.getElementById('goalName').focus();
    });

    document.getElementById('formAddSavingsGoal').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('goalName').value.trim().slice(0, 80);
      const targetAmount = Math.max(1, C.round2(document.getElementById('goalTarget').value));
      if (!name) return;

      const goalObj = {
        id: uid('goal'),
        name,
        targetAmount,
        savedAmount: 0,
        deposits: [],
      };
      ensureSavingsGoalsExists().push(goalObj);
      document.getElementById('formAddSavingsGoal').reset();
      document.getElementById('formAddSavingsGoal').classList.add('hidden');
      const btn = document.getElementById('btnToggleAddGoalForm');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '+';
      renderDashboard();
      scheduleSave();
      showToast('Cagnotte / objectif créé !');
    });

    document.getElementById('savingsGoalsList').addEventListener('submit', (e) => {
      const depForm = e.target.closest('.goal-deposit-form[data-goal-id]');
      if (!depForm) return;
      e.preventDefault();
      const goal = ensureSavingsGoalsExists().find((g) => g.id === depForm.dataset.goalId);
      if (!goal) return;
      const amtInput = depForm.querySelector('.goal-dep-amount');
      const dateInput = depForm.querySelector('.goal-dep-date');
      const amt = C.round2(Number(amtInput ? amtInput.value : 0));
      const date = (dateInput && dateInput.value) || getTodayIso();
      if (!amt || amt <= 0) return;

      C.addSavingsGoalDeposit(goal, { amount: amt, date });
      renderSavingsGoalsList();
      scheduleSave();
      showToast(`+${money(amt)} ajouté à ${goal.name} !`);
    });

    document.getElementById('savingsGoalsList').addEventListener('click', (e) => {
      const card = e.target.closest('.goal-card[data-goal-id]');
      if (!card) return;
      const goal = ensureSavingsGoalsExists().find((g) => g.id === card.dataset.goalId);
      if (!goal) return;

      if (e.target.closest('.btn-open-goal-deposits')) {
        openGoalDepositsModal(goal.id);
        return;
      }

      if (e.target.closest('.btn-del-goal')) {
        state.savingsGoals = ensureSavingsGoalsExists().filter((g) => g.id !== goal.id);
        renderDashboard();
        scheduleSave();
        showToast('Objectif supprimé.');
      }
    });

    document.getElementById('btnCloseGoalDepositsModal').addEventListener('click', closeGoalDepositsModal);
    document.getElementById('btnDoneGoalDepositsModal').addEventListener('click', closeGoalDepositsModal);
    document.getElementById('modalGoalDeposits').addEventListener('click', (e) => {
      if (e.target.id === 'modalGoalDeposits') closeGoalDepositsModal();
    });
    document.getElementById('modalGoalDepositsList').addEventListener('click', (e) => {
      const delBtn = e.target.closest('.btn-del-goal-dep-modal');
      if (!delBtn) return;
      const row = delBtn.closest('.goal-deposit-row[data-dep-id]');
      if (!row) return;
      const goal = ensureSavingsGoalsExists().find((g) => g.id === row.dataset.goalId);
      if (goal && C.removeSavingsGoalDeposit(goal, row.dataset.depId)) {
        renderSavingsGoalsList();
        scheduleSave();
        showToast('Ajout retiré.');
      }
    });

    // Year navigation
    document.getElementById('selectYear').addEventListener('change', (e) => {
      const y = Number(e.target.value);
      state.settings.activeYear = y;
      ensureYearExists(y);
      renderAll();
      scheduleSave();
    });
    document.getElementById('btnPrevYear').addEventListener('click', () => {
      const y = Math.max(2000, state.settings.activeYear - 1);
      state.settings.activeYear = y;
      ensureYearExists(y);
      renderAll();
      scheduleSave();
    });
    document.getElementById('btnNextYear').addEventListener('click', () => {
      const y = Math.min(2100, state.settings.activeYear + 1);
      state.settings.activeYear = y;
      ensureYearExists(y);
      renderAll();
      scheduleSave();
    });

    document.getElementById('themeModePills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-val]');
      if (!btn || !state || !state.settings) return;
      state.settings.theme = btn.dataset.themeVal === 'dark' ? 'dark' : 'light';
      applyThemeToDom(state.settings.theme);
      scheduleSave();
    });

    document.getElementById('selectVaultAutoLock').addEventListener('change', (e) => {
      if (!state || !state.settings) return;
      state.settings.vaultAutoLockSeconds = Number(e.target.value);
      scheduleSave();
      showToast('Délai de verrouillage mis à jour.');
    });

    document.getElementById('chkNotifEnabled').addEventListener('change', (e) => {
      if (!state || !state.settings) return;
      state.settings.notificationsEnabled = e.target.checked;
      scheduleSave();
      syncAppNotifications(e.target.checked);
    });

    document.getElementById('inputNotifHour').addEventListener('change', (e) => {
      if (!state || !state.settings) return;
      state.settings.morningReminderHour = e.target.value || '08:00';
      scheduleSave();
      syncAppNotifications(false);
    });

    document.getElementById('btnEnableNotifPerm').addEventListener('click', async () => {
      await syncAppNotifications(true);
      showToast('Rappels vérifiés et synchronisés.');
    });

    document.getElementById('btnTestNotif').addEventListener('click', async () => {
      if (!MB || typeof MB.sendTestNotification !== 'function') {
        showToast('Notifications non supportées sur ce navigateur.', true);
        return;
      }
      const res = await MB.sendTestNotification();
      if (res && res.ok) showToast('Notification de test envoyée !');
      else showToast('Autorisation de notification requise sur le téléphone.', true);
    });

    document.getElementById('btnSaveNow').addEventListener('click', () => saveNow(true, { manual: true, label: 'Sauvegarde manuelle' }));

    document.getElementById('btnHistoryBack').addEventListener('click', () => navigateHistory('back'));
    document.getElementById('btnHistoryForward').addEventListener('click', () => navigateHistory('forward'));

    document.getElementById('formCreateSnapshot').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('inputSnapshotLabel');
      const label = input.value.trim() || 'Sauvegarde manuelle';
      input.value = '';
      createManualSnapshot(label);
    });

    document.getElementById('historyTableBody').addEventListener('click', (e) => {
      const restoreBtn = e.target.closest('.btn-restore-snap');
      if (restoreBtn) {
        navigateHistory('goto', Number(restoreBtn.dataset.snapIndex));
        return;
      }
      const delBtn = e.target.closest('.btn-delete-snap');
      if (delBtn && delBtn.dataset.snapId) {
        if (confirm('Supprimer cette sauvegarde de l\'historique ?')) {
          deleteHistorySnapshot(delBtn.dataset.snapId);
        }
      }
    });

    // Add Income (with full day/month/year date)
    document.getElementById('formAddIncome').addEventListener('submit', (e) => {
      e.preventDefault();
      const rawDate = document.getElementById('incDate').value;
      const dateInfo = C.parseDateValue(rawDate);
      const targetYear = dateInfo ? dateInfo.year : state.settings.activeYear;
      const month = dateInfo ? dateInfo.monthIndex : new Date().getMonth();
      const isoDate = dateInfo ? dateInfo.isoDate : '';

      const yearObj = ensureYearExists(targetYear);
      const kind = document.getElementById('incKind').value;
      const from = document.getElementById('incFrom').value.trim();
      const label = document.getElementById('incLabel').value.trim() || from || 'Entrée';
      const amount = Math.max(0, C.round2(document.getElementById('incAmount').value));
      const owner = 'person1';
      const defaultBankId = (state.banks[0] && state.banks[0].id) || 'bank_default_1';

      if (!from || amount <= 0) return;

      yearObj.incomes.push({
        id: uid('inc'),
        month,
        date: isoDate,
        bankId: defaultBankId,
        kind,
        from,
        label,
        amount,
        owner,
      });

      state.settings.activeYear = targetYear;
      document.getElementById('incFrom').value = '';
      document.getElementById('incLabel').value = '';
      document.getElementById('incAmount').value = '';
      renderAll();
      scheduleSave();
      showToast('Entrée d\'argent ajoutée.');
    });

    ['filterIncMonth', 'filterIncKind'].forEach((id) => {
      document.getElementById(id).addEventListener('change', renderIncomesList);
    });
    document.getElementById('filterIncSearch').addEventListener('input', renderIncomesList);

    document.getElementById('incomesListContainer').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-income');
      if (!btn) return;
      const item = btn.closest('.charge-line-item[data-inc-id]');
      if (!item) return;
      openIncomeModal(item.dataset.incId);
    });

    document.getElementById('btnCloseIncomeModal').addEventListener('click', closeIncomeModal);
    document.getElementById('btnCancelIncomeModal').addEventListener('click', closeIncomeModal);
    document.getElementById('modalEditIncome').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditIncome') closeIncomeModal();
    });

    document.getElementById('formEditIncome').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('editIncId').value;
      const yearObj = ensureYearExists(state.settings.activeYear);
      const inc = (yearObj.incomes || []).find((i) => i.id === id);
      if (!inc) return;

      const parsed = C.parseDateValue(document.getElementById('editIncDate').value);
      const from = document.getElementById('editIncFrom').value.trim();
      const label = document.getElementById('editIncLabel').value.trim() || from || inc.label;
      const amount = Math.max(0, C.round2(document.getElementById('editIncAmount').value));
      const kind = document.getElementById('editIncKind').value || 'bonus';
      if (!from || amount <= 0) return;

      inc.from = from.slice(0, 80);
      inc.label = label.slice(0, 80);
      inc.amount = amount;
      inc.kind = kind;

      if (parsed) {
        inc.date = parsed.isoDate;
        inc.month = parsed.monthIndex;
        if (parsed.year !== state.settings.activeYear) {
          yearObj.incomes = yearObj.incomes.filter((i) => i.id !== inc.id);
          const destYear = ensureYearExists(parsed.year);
          destYear.incomes.push(inc);
          state.settings.activeYear = parsed.year;
        }
      }

      closeIncomeModal();
      renderAll();
      scheduleSave();
      showToast('Entrée modifiée.');
    });

    document.getElementById('btnDeleteIncomeInModal').addEventListener('click', () => {
      const id = document.getElementById('editIncId').value;
      const yearObj = ensureYearExists(state.settings.activeYear);
      const removed = (yearObj.incomes || []).find((i) => i.id === id);
      yearObj.incomes = (yearObj.incomes || []).filter((i) => i.id !== id);
      if (removed && removed.importHash && Array.isArray(state.importedHashes)) {
        state.importedHashes = state.importedHashes.filter((h) => h !== removed.importHash);
      }
      closeIncomeModal();
      renderAll();
      scheduleSave();
      showToast('Entrée supprimée.');
    });

    // Savings & Currencies events
    document.getElementById('savAccCurrency').addEventListener('change', (e) => {
      document.getElementById('savCustomCurrencyWrap').classList.toggle('hidden', e.target.value !== 'OTHER');
    });

    document.getElementById('formAddSavingsAccount').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('savAccName').value.trim();
      const kind = document.getElementById('savAccKind').value === 'cash' ? 'cash' : 'bank';
      const currChoice = document.getElementById('savAccCurrency').value;
      const customCurr = document.getElementById('savCustomCurrency').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const currency = currChoice === 'OTHER' ? (customCurr || 'USD') : currChoice;
      const rawAmt = Number(document.getElementById('savAccAmount').value);
      const amount = Number.isFinite(rawAmt) && rawAmt >= 0 ? Math.round(rawAmt * 100000000) / 100000000 : 0;
      const owner = 'common';

      if (!name) return;

      state.savingsAccounts = state.savingsAccounts || [];
      state.savingsAccounts.push({
        id: uid('sav'),
        name,
        kind,
        currency,
        amount,
        owner,
      });

      if (currency !== 'EUR' && !state.settings.exchangeRates[currency]) {
        state.settings.exchangeRates[currency] = 1;
      }

      document.getElementById('savAccName').value = '';
      document.getElementById('savAccAmount').value = '0';
      document.getElementById('savCustomCurrency').value = '';
      renderAll();
      scheduleSave();
      showToast(`"${name}" ajouté à votre épargne.`);
    });

    document.getElementById('exchangeRatesList').addEventListener('change', (e) => {
      const input = e.target.closest('.input-exchange-rate');
      if (!input) return;
      const code = input.dataset.currency;
      const val = Number(input.value);
      if (code && Number.isFinite(val) && val > 0) {
        state.settings.exchangeRates = state.settings.exchangeRates || {};
        state.settings.exchangeRates[code] = Math.round(val * 1000000) / 1000000;
        renderAll();
        scheduleSave();
      }
    });

    document.getElementById('savingsAccountsList').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-sav');
      if (!btn) return;
      const item = btn.closest('.charge-line-item[data-sav-id]');
      if (!item) return;
      openSavingsModal(item.dataset.savId);
    });

    document.getElementById('editSavCurrency').addEventListener('change', (e) => {
      document.getElementById('editSavCustomCurrencyWrap').classList.toggle('hidden', e.target.value !== 'OTHER');
    });

    document.getElementById('btnCloseSavModal').addEventListener('click', closeSavingsModal);
    document.getElementById('btnCancelSavModal').addEventListener('click', closeSavingsModal);
    document.getElementById('modalEditSavings').addEventListener('click', (e) => {
      if (e.target.id === 'modalEditSavings') closeSavingsModal();
    });

    document.getElementById('formEditSavings').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('editSavId').value;
      const acc = (state.savingsAccounts || []).find((a) => a.id === id);
      if (!acc) return;

      const name = document.getElementById('editSavName').value.trim();
      const kind = document.getElementById('editSavKind').value === 'cash' ? 'cash' : 'bank';
      const currChoice = document.getElementById('editSavCurrency').value;
      const customCurr = document.getElementById('editSavCustomCurrency').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const currency = currChoice === 'OTHER' ? (customCurr || 'USD') : currChoice;
      const rawAmt = Number(document.getElementById('editSavAmount').value);
      const amount = Number.isFinite(rawAmt) && rawAmt >= 0 ? Math.round(rawAmt * 100000000) / 100000000 : 0;

      if (!name) return;
      acc.name = name.slice(0, 60);
      acc.kind = kind;
      acc.currency = currency;
      acc.amount = amount;

      if (currency !== 'EUR' && !state.settings.exchangeRates[currency]) {
        state.settings.exchangeRates[currency] = 1;
      }

      closeSavingsModal();
      renderAll();
      scheduleSave();
      showToast('Épargne modifiée.');
    });

    document.getElementById('btnFetchLiveRates').addEventListener('click', async () => {
      const btn = document.getElementById('btnFetchLiveRates');
      const statusEl = document.getElementById('liveRatesStatus');
      const oldText = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ Mise à jour...';
      try {
        const codes = Array.from(
          new Set([
            'CHF',
            'USD',
            'GBP',
            'OR',
            'BTC',
            ...Object.keys(state.settings.exchangeRates || {}),
            ...(state.savingsAccounts || []).map((a) => String(a.currency || '').toUpperCase()),
          ])
        ).filter((c) => c && c !== 'EUR');

        const res = await apiFetch(`/api/rates/live?codes=${encodeURIComponent(codes.join(','))}`);
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Cours en direct indisponibles.');

        state.settings.exchangeRates = {
          ...(state.settings.exchangeRates || {}),
          ...(payload.rates || {}),
        };
        const timeStr = new Date(payload.fetchedAt || Date.now()).toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        });
        statusEl.textContent = `Mis à jour en direct à ${timeStr} (${(payload.sources || []).join(' + ')})`;
        statusEl.classList.remove('hidden');
        renderAll();
        scheduleSave();
        showToast('Cours actualisés en direct !');
      } catch (err) {
        showToast(err.message || 'Impossible de récupérer les cours en direct.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    });

    document.getElementById('btnDeleteSavInModal').addEventListener('click', () => {
      const id = document.getElementById('editSavId').value;
      state.savingsAccounts = (state.savingsAccounts || []).filter((a) => a.id !== id);
      closeSavingsModal();
      renderAll();
      scheduleSave();
      showToast('Compte d\'épargne supprimé.');
    });

    // CSV Bank Import (Incomes only)
    const csvFileInput = document.getElementById('inputBankCsvFile');
    const csvDropzone = document.getElementById('csvDropzone');

    csvFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) await handleBankCsvFile(file);
    });

    csvDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      csvDropzone.classList.add('drag-over');
    });
    csvDropzone.addEventListener('dragleave', () => {
      csvDropzone.classList.remove('drag-over');
    });
    csvDropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      csvDropzone.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) await handleBankCsvFile(file);
    });

    ['mapDateCol', 'mapLabelCol', 'mapAmountCol', 'mapCreditCol'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        if (!csvImportState.rawText || !csvImportState.parsed) return;
        const customMapping = {
          headerRowIndex: csvImportState.parsed.headerRowIndex,
          dateCol: Number(document.getElementById('mapDateCol').value),
          labelCol: Number(document.getElementById('mapLabelCol').value),
          amountCol: Number(document.getElementById('mapAmountCol').value),
          creditCol: Number(document.getElementById('mapCreditCol').value),
        };
        parseAndPopulateImport(csvImportState.rawText, customMapping);
      });
    });

    document.getElementById('importSkipDuplicates').addEventListener('change', () => {
      if (!csvImportState.parsed) return;
      const skipDup = document.getElementById('importSkipDuplicates').checked;
      const skipInternal = document.getElementById('importSkipInternal').checked;
      for (const row of csvImportState.rows) {
        if (row.isDuplicate) row.selected = !skipDup && !(skipInternal && row.tx.isInternalTransfer);
      }
      renderImportPreview();
    });

    document.getElementById('importSkipInternal').addEventListener('change', () => {
      if (!csvImportState.parsed) return;
      const skipDup = document.getElementById('importSkipDuplicates').checked;
      const skipInternal = document.getElementById('importSkipInternal').checked;
      for (const row of csvImportState.rows) {
        if (row.tx.isInternalTransfer) {
          row.selected = !skipInternal && !(skipDup && row.isDuplicate);
        }
      }
      renderImportPreview();
    });

    document.getElementById('btnImportSelectNew').addEventListener('click', () => {
      const skipInternal = document.getElementById('importSkipInternal').checked;
      for (const row of csvImportState.rows) {
        row.selected = !row.isDuplicate && !(skipInternal && row.tx.isInternalTransfer);
      }
      renderImportPreview();
    });

    document.getElementById('btnImportSelectNone').addEventListener('click', () => {
      for (const row of csvImportState.rows) row.selected = false;
      renderImportPreview();
    });

    document.getElementById('chkImportAll').addEventListener('change', (e) => {
      const checked = e.target.checked;
      const skipInternal = document.getElementById('importSkipInternal').checked;
      for (const row of csvImportState.rows) {
        if (skipInternal && row.tx.isInternalTransfer) continue;
        row.selected = checked;
      }
      renderImportPreview();
    });

    document.getElementById('btnClearCsvIncomes').addEventListener('click', () => {
      if (!confirm('Supprimer toutes les entrées d\'argent importées par CSV ?')) return;
      const removedHashes = new Set();
      for (const yObj of Object.values(state.years || {})) {
        const kept = [];
        for (const inc of yObj.incomes || []) {
          if (inc.importHash) removedHashes.add(inc.importHash);
          else kept.push(inc);
        }
        yObj.incomes = kept;
      }
      if (Array.isArray(state.importedHashes)) {
        state.importedHashes = state.importedHashes.filter((h) => !removedHashes.has(h));
      }
      refreshImportDuplicates();
      renderAll();
      saveNow(false);
      showToast('Entrées importées par CSV supprimées.');
    });

    const previewBody = document.getElementById('importPreviewBody');
    previewBody.addEventListener('change', (e) => {
      const tr = e.target.closest('tr[data-idx]');
      if (!tr) return;
      const row = csvImportState.rows[Number(tr.dataset.idx)];
      if (!row) return;

      if (e.target.classList.contains('chk-import-row')) {
        row.selected = e.target.checked;
        updateImportSummary();
      } else if (e.target.classList.contains('cell-from-input')) {
        row.from = e.target.value.trim() || row.from;
      } else if (e.target.classList.contains('cell-label-input')) {
        row.label = e.target.value.trim() || row.tx.label;
      } else if (e.target.classList.contains('cell-dest-select')) {
        row.incomeTarget = e.target.value;
        const badgeCell = tr.querySelector('.cell-notif');
        if (badgeCell) badgeCell.innerHTML = renderIncomeImportNotif(row);
      }
    });

    document.getElementById('btnConfirmImport').addEventListener('click', applyBankCsvImport);

    // Export & Backup
    document.getElementById('btnDownloadAnnualCsv').addEventListener('click', exportAnnualCsv);
    document.getElementById('btnBackupDownload').addEventListener('click', exportBackupJson);

    document.getElementById('inputRestoreJson').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        let parsed;
        if (CRYPTO && CRYPTO.isEncryptedBackupText(text)) {
          const passEl = document.getElementById('backupPassphraseInput');
          let pass = passEl ? passEl.value.trim() : '';
          try {
            parsed = CRYPTO.decryptBackup(text, pass);
          } catch (cryptErr) {
            if (cryptErr.code === 'PASSPHRASE_REQUIRED' || cryptErr.code === 'WRONG_PASSPHRASE') {
              const asked = window.prompt('Cette sauvegarde chiffrée est protégée par un mot de passe :');
              if (asked === null) return;
              pass = asked.trim();
              parsed = CRYPTO.decryptBackup(text, pass);
            } else {
              throw cryptErr;
            }
          }
        } else {
          parsed = JSON.parse(text);
        }
        const res = await apiFetch('/api/backup/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed),
        });
        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}));
          throw new Error(errPayload.error || 'Fichier de sauvegarde invalide.');
        }
        const payload = await res.json();
        state = payload.data;
        lastSavedAt = payload.lastSavedAt;
        if (payload.history) historyState = payload.history;
        vaultUnlocked = false;
        vaultPinBuffer = '';
        renderAll();
        showToast('Toutes vos applications ont été restaurées avec succès !');
      } catch (err) {
        showToast(err.message || 'Erreur lors de la restauration.', true);
      }
    });

    document.getElementById('btnResetAll').addEventListener('click', () => {
      if (!confirm('Voulez-vous vraiment effacer toutes vos données et repartir de zéro ?')) return;
      const year = new Date().getFullYear();
      state = {
        version: 1,
        settings: {
          mode: 'solo',
          person1Name: 'Moi',
          person2Name: 'Partenaire',
          duoSplitRule: '50_50',
          initialSavings: 0,
          currency: 'EUR',
          activeYear: year,
          exchangeRates: { CHF: 1.07 },
        },
        savingsAccounts: [],
        banks: [{ id: 'bank_default_1', name: 'Banque Principale', color: '#0f766e', owner: 'common', initialBalance: 0, cards: [] }],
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
        workLogs: [],
        jobApplications: [],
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
          style: createDefaultCvStyle(),
        },
      };
      vaultUnlocked = false;
      vaultPinBuffer = '';
      vaultSetupFirstPin = '';
      renderAll();
      saveNow(true);
    });

    const closePrivacyModal = () => document.getElementById('modalPrivacyPolicy').classList.add('hidden');
    document.getElementById('btnOpenPrivacyModal').addEventListener('click', () => {
      document.getElementById('modalPrivacyPolicy').classList.remove('hidden');
    });
    document.getElementById('btnClosePrivacyModal').addEventListener('click', closePrivacyModal);
    document.getElementById('btnDonePrivacyModal').addEventListener('click', closePrivacyModal);
    document.getElementById('modalPrivacyPolicy').addEventListener('click', (e) => {
      if (e.target.id === 'modalPrivacyPolicy') closePrivacyModal();
    });
  }

  async function readCsvFileSmart(file) {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('windows-1252').decode(buf);
    }
    return text;
  }

  async function handleBankCsvFile(file) {
    try {
      const text = await readCsvFileSmart(file);
      csvImportState.fileName = file.name;
      csvImportState.rawText = text;
      document.getElementById('importFileInfo').textContent = `Fichier chargé : ${file.name}`;
      parseAndPopulateImport(text, null);
    } catch (err) {
      showToast(err.message || 'Impossible de lire le fichier CSV.', true);
    }
  }

  function fillColumnSelect(selectId, headers, selectedIndex, emptyLabel = '— Aucune —') {
    const sel = document.getElementById(selectId);
    const options = [`<option value="-1">${escapeHtml(emptyLabel)}</option>`];
    headers.forEach((h, idx) => {
      options.push(`<option value="${idx}">${escapeHtml(h || `Colonne ${idx + 1}`)}</option>`);
    });
    sel.innerHTML = options.join('');
    sel.value = selectedIndex >= 0 && selectedIndex < headers.length ? String(selectedIndex) : '-1';
  }

  function getImportBankKey() {
    return (state.banks[0] && state.banks[0].id) || 'bank_default_1';
  }

  function getExistingImportHashSet() {
    const set = new Set(Array.isArray(state.importedHashes) ? state.importedHashes : []);
    for (const yObj of Object.values(state.years || {})) {
      for (const inc of yObj.incomes || []) {
        if (inc.importHash) set.add(inc.importHash);
      }
    }
    return set;
  }

  function parseAndPopulateImport(text, customMapping) {
    const parsed = C.parseBankCsv(text, customMapping);
    csvImportState.parsed = parsed;

    // Keep ONLY incoming transactions (direction === 'in')
    const incomingOnly = parsed.transactions.filter((tx) => tx.direction === 'in');
    const outIgnored = parsed.transactions.length - incomingOnly.length;

    const delimLabel = parsed.delimiter === '\t' ? 'Tabulation' : parsed.delimiter;
    document.getElementById('importFormatBadge').textContent =
      `Séparateur : "${delimLabel}" • ${incomingOnly.length} entrée(s) détectée(s) (${outIgnored} sortie(s) ignorée(s))`;

    fillColumnSelect('mapDateCol', parsed.headers, parsed.mapping.dateCol);
    fillColumnSelect('mapLabelCol', parsed.headers, parsed.mapping.labelCol);
    fillColumnSelect('mapAmountCol', parsed.headers, parsed.mapping.amountCol);
    fillColumnSelect('mapCreditCol', parsed.headers, parsed.mapping.creditCol);

    const bankKey = getImportBankKey();
    const existingSet = getExistingImportHashSet();
    const skipDuplicates = document.getElementById('importSkipDuplicates').checked;
    const skipInternal = document.getElementById('importSkipInternal').checked;

    csvImportState.rows = incomingOnly.map((tx) => {
      const hash = C.computeTransactionHash(bankKey, tx);
      const isDuplicate = existingSet.has(hash);
      const shouldSkip = (isDuplicate && skipDuplicates) || (tx.isInternalTransfer && skipInternal);
      return {
        tx,
        hash,
        isDuplicate,
        selected: !shouldSkip,
        from: tx.counterparty || tx.label,
        label: tx.label,
        incomeTarget: tx.suggestedIncomeTarget === 'salary' ? 'salary1' : 'bonus1',
      };
    });

    document.getElementById('importMappingCard').classList.remove('hidden');
    document.getElementById('importPreviewCard').classList.remove('hidden');
    renderImportPreview();
  }

  function refreshImportDuplicates() {
    const bankKey = getImportBankKey();
    const existingSet = getExistingImportHashSet();
    const skipDuplicates = document.getElementById('importSkipDuplicates').checked;
    for (const row of csvImportState.rows) {
      row.hash = C.computeTransactionHash(bankKey, row.tx);
      row.isDuplicate = existingSet.has(row.hash);
      if (row.isDuplicate && skipDuplicates) row.selected = false;
    }
  }

  function renderIncomeImportNotif(row) {
    if (row.tx.isInternalTransfer) {
      return '<span class="badge">🔁 Interne Sumeria</span>';
    }
    const isSalary = row.incomeTarget === 'salary1' || row.incomeTarget === 'salary2';
    if (isSalary) return '<span class="badge badge-in">💼 Salaire</span>';
    if (row.tx.operationKind === 'transfer_in') return '<span class="badge badge-duo">🔄 Virement reçu</span>';
    return '<span class="badge badge-in">🎁 Prime / Autre</span>';
  }

  function updateImportSummary() {
    const rows = csvImportState.rows;
    const skipInternal = document.getElementById('importSkipInternal').checked;
    let inSum = 0;
    let salarySum = 0;
    let dupCount = 0;
    let internalCount = 0;
    let selectedCount = 0;
    let visibleCount = 0;

    for (const r of rows) {
      if (r.tx.isInternalTransfer) internalCount++;
      const isHidden = skipInternal && r.tx.isInternalTransfer;
      if (!isHidden) visibleCount++;
      if (!isHidden && r.isDuplicate) dupCount++;
      if (!r.selected) continue;
      selectedCount++;
      inSum += r.tx.amount;
      if (r.incomeTarget === 'salary1' || r.incomeTarget === 'salary2') salarySum += r.tx.amount;
    }

    document.getElementById('importTotalCount').textContent = `${visibleCount} externe(s) sur ${rows.length}`;
    document.getElementById('importSummaryStrip').innerHTML = `
      <span class="pill">Sélectionnées : <strong>${selectedCount} / ${visibleCount}</strong></span>
      <span class="pill">Total Entrées (+) : <strong class="val-pos">+${money(inSum)}</strong></span>
      <span class="pill">dont Salaires : <strong>${money(salarySum)}</strong></span>
      <span class="pill">Transferts internes Sumeria ${skipInternal ? 'masqués' : 'visibles'} : <strong>${internalCount}</strong></span>
      <span class="pill">Doublons : <strong>${dupCount}</strong></span>
    `;
    document.getElementById('btnConfirmImport').textContent = `✓ Importer ${selectedCount} entrée(s)`;
    document.getElementById('btnConfirmImport').disabled = selectedCount === 0;
    document.getElementById('chkImportAll').checked = visibleCount > 0 && selectedCount === visibleCount;
  }

  function renderImportPreview() {
    const isDuo = state.settings.mode === 'duo';
    const skipInternal = document.getElementById('importSkipInternal').checked;
    const tbody = document.getElementById('importPreviewBody');

    const indexedRows = csvImportState.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => !(skipInternal && row.tx.isInternalTransfer));

    if (!indexedRows.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">Aucune entrée d\'argent externe à afficher.</td></tr>';
      updateImportSummary();
      return;
    }

    const p1 = state.settings.person1Name;
    const p2 = state.settings.person2Name;
    const incomeChoices = [
      { value: 'bonus1', label: isDuo ? `Virement / Prime (${p1})` : 'Virement / Prime / Autre' },
      { value: 'salary1', label: isDuo ? `Salaire (${p1})` : 'Salaire du mois' },
      ...(isDuo
        ? [
            { value: 'bonus2', label: `Virement / Prime (${p2})` },
            { value: 'salary2', label: `Salaire (${p2})` },
          ]
        : []),
    ];

    tbody.innerHTML = indexedRows
      .map(({ row, idx }) => {
        const dateFr = row.tx.isoDate.split('-').reverse().join('/');
        const destOptions = incomeChoices
          .map((o) => `<option value="${o.value}" ${row.incomeTarget === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
          .join('');
        let statusBadge = '<span class="badge">Nouveau</span>';
        if (row.isDuplicate) statusBadge = '<span class="badge badge-dup">Déjà importé</span>';
        else if (row.tx.isInternalTransfer) statusBadge = '<span class="badge">Transfert interne</span>';

        return `
          <tr data-idx="${idx}" class="${row.isDuplicate || (row.tx.isInternalTransfer && !row.selected) ? 'row-dup' : ''}">
            <td><input type="checkbox" class="chk-import-row" ${row.selected ? 'checked' : ''} /></td>
            <td>${escapeHtml(dateFr)}</td>
            <td class="cell-notif">${renderIncomeImportNotif(row)}</td>
            <td><input type="text" class="cell-from-input" value="${escapeHtml(row.from)}" maxlength="80" /></td>
            <td><input type="text" class="cell-label-input" value="${escapeHtml(row.label)}" maxlength="80" /></td>
            <td><select class="cell-dest-select">${destOptions}</select></td>
            <td class="num val-pos"><strong>+${money(row.tx.amount)}</strong></td>
            <td>${statusBadge}</td>
          </tr>
        `;
      })
      .join('');

    updateImportSummary();
  }

  function applyBankCsvImport() {
    const selectedRows = csvImportState.rows.filter((r) => r.selected);
    if (!selectedRows.length) return;

    const bankId = getImportBankKey();
    state.importedHashes = Array.isArray(state.importedHashes) ? state.importedHashes : [];
    const hashSet = new Set(state.importedHashes);

    let inCount = 0;
    const touchedYears = new Set();

    for (const row of selectedRows) {
      const yearObj = ensureYearExists(row.tx.year);
      touchedYears.add(row.tx.year);

      const targetField = ['salary1', 'salary2', 'bonus1', 'bonus2'].includes(row.incomeTarget)
        ? row.incomeTarget
        : 'bonus1';
      const isSal = targetField === 'salary1' || targetField === 'salary2';
      const incKind = isSal ? 'salary' : (row.tx.operationKind === 'transfer_in' ? 'transfer' : 'bonus');
      const incOwner =
        state.settings.mode === 'duo'
          ? targetField === 'salary2' || targetField === 'bonus2'
            ? 'person2'
            : 'person1'
          : 'person1';

      yearObj.incomes.push({
        id: uid('inc'),
        month: row.tx.monthIndex,
        date: row.tx.isoDate,
        bankId,
        kind: incKind,
        from: (row.from || row.label || 'Entrée').slice(0, 80),
        label: (row.label || row.tx.label).slice(0, 80),
        amount: row.tx.amount,
        owner: incOwner,
        importHash: row.hash,
      });
      inCount++;

      if (!hashSet.has(row.hash)) {
        hashSet.add(row.hash);
        state.importedHashes.push(row.hash);
      }
    }

    if (touchedYears.size === 1) {
      state.settings.activeYear = Array.from(touchedYears)[0];
    }

    refreshImportDuplicates();
    renderAll();
    saveNow(false, { manual: true, label: `Import CSV (${inCount} entrée(s))` });
    showToast(`${inCount} entrée(s) d'argent importée(s) !`);
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadInitialData().catch((err) => {
      showToast(err.message || 'Erreur de démarrage', true);
    });
  });
}());
