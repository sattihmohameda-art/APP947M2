(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BudgetCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MONTH_NAMES = [
    'Janvier',
    'Février',
    'Mars',
    'Avril',
    'Mai',
    'Juin',
    'Juillet',
    'Août',
    'Septembre',
    'Octobre',
    'Novembre',
    'Décembre',
  ];

  const EXPENSE_CATEGORIES = [
    'Loyer & Logement',
    'Énergie',
    'Voiture & Transport',
    'Courses & Alimentation',
    'Shopping & Achats',
    'Restauration & Sorties',
    'Factures & Abonnements',
    'Santé',
    'Virements & Retraits',
    'Impôts & Taxes',
    'Autre',
  ];

  function round2(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function round8(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100000000) / 100000000;
  }

  function getCardMonthlyFee(card) {
    if (!card || card.active === false) return 0;
    const fee = Math.max(0, Number(card.feeAmount) || 0);
    return card.feeFrequency === 'annual' ? round2(fee / 12) : round2(fee);
  }

  function getCardAnnualFee(card) {
    if (!card || card.active === false) return 0;
    const fee = Math.max(0, Number(card.feeAmount) || 0);
    return card.feeFrequency === 'annual' ? round2(fee) : round2(fee * 12);
  }

  function getBankFees(bank) {
    const cards = Array.isArray(bank && bank.cards) ? bank.cards : [];
    let monthly = 0;
    let annual = 0;
    for (const card of cards) {
      monthly += getCardMonthlyFee(card);
      annual += getCardAnnualFee(card);
    }
    return {
      monthly: round2(monthly),
      annual: round2(annual),
    };
  }

  function getTotalCardFees(banks) {
    const list = Array.isArray(banks) ? banks : [];
    let monthly = 0;
    let annual = 0;
    for (const bank of list) {
      const bf = getBankFees(bank);
      monthly += bf.monthly;
      annual += bf.annual;
    }
    return {
      monthly: round2(monthly),
      annual: round2(annual),
    };
  }

  function getSplitRatios(settings, income1, income2) {
    if (!settings || settings.mode !== 'duo') {
      return { ratio1: 1, ratio2: 0 };
    }
    const total = income1 + income2;
    if (settings.duoSplitRule === 'proportional' && total > 0) {
      const ratio1 = income1 / total;
      return { ratio1, ratio2: 1 - ratio1 };
    }
    return { ratio1: 0.5, ratio2: 0.5 };
  }

  function computeMonthSummary(data, yearKey, monthIndex) {
    const settings = (data && data.settings) || { mode: 'solo', duoSplitRule: '50_50' };
    const isDuo = settings.mode === 'duo';
    const banks = Array.isArray(data && data.banks) ? data.banks : [];
    const yearObj = (data && data.years && data.years[String(yearKey)]) || { months: [], expenses: [] };
    const m = (Array.isArray(yearObj.months) && yearObj.months[monthIndex]) || {
      salary1: 0,
      salary2: 0,
      bonus1: 0,
      bonus2: 0,
      manualSavingsAdjustment: 0,
      note: '',
    };

    const manualSalary1 = round2(m.salary1);
    const manualSalary2 = isDuo ? round2(m.salary2) : 0;
    const manualBonus1 = round2(m.bonus1);
    const manualBonus2 = isDuo ? round2(m.bonus2) : 0;

    const allIncomes = Array.isArray(yearObj.incomes) ? yearObj.incomes : [];
    const monthIncomes = allIncomes.filter((inc) => inc.month === monthIndex);
    let itemizedSalary1 = 0;
    let itemizedSalary2 = 0;
    let itemizedBonus1 = 0;
    let itemizedBonus2 = 0;

    for (const inc of monthIncomes) {
      const amt = Math.max(0, round2(inc.amount));
      const isSal = inc.kind === 'salary';
      if (!isDuo || inc.owner === 'person1') {
        if (isSal) itemizedSalary1 += amt;
        else itemizedBonus1 += amt;
      } else if (inc.owner === 'person2') {
        if (isSal) itemizedSalary2 += amt;
        else itemizedBonus2 += amt;
      } else {
        if (isSal) {
          itemizedSalary1 += amt / 2;
          itemizedSalary2 += amt / 2;
        } else {
          itemizedBonus1 += amt / 2;
          itemizedBonus2 += amt / 2;
        }
      }
    }

    const salary1 = round2(manualSalary1 + itemizedSalary1);
    const salary2 = isDuo ? round2(manualSalary2 + itemizedSalary2) : 0;
    const bonus1 = round2(manualBonus1 + itemizedBonus1);
    const bonus2 = isDuo ? round2(manualBonus2 + itemizedBonus2) : 0;
    const manualSavingsAdjustment = round2(m.manualSavingsAdjustment);

    const income1 = round2(salary1 + bonus1);
    const income2 = round2(salary2 + bonus2);
    const totalIncome = round2(income1 + income2);

    const allExpenses = Array.isArray(yearObj.expenses) ? yearObj.expenses : [];
    const monthExpenses = allExpenses.filter((e) => e.month === monthIndex);

    const expensesByBank = {};
    for (const bank of banks) {
      expensesByBank[bank.id] = 0;
    }

    const { ratio1, ratio2 } = getSplitRatios(settings, income1, income2);

    let totalExpenses = 0;
    let p1Expenses = 0;
    let p2Expenses = 0;

    for (const exp of monthExpenses) {
      const amount = Math.max(0, round2(exp.amount));
      totalExpenses += amount;
      expensesByBank[exp.bankId] = round2((expensesByBank[exp.bankId] || 0) + amount);

      if (!isDuo || exp.owner === 'person1') {
        p1Expenses += amount;
      } else if (exp.owner === 'person2') {
        p2Expenses += amount;
      } else {
        p1Expenses += amount * ratio1;
        p2Expenses += amount * ratio2;
      }
    }

    totalExpenses = round2(totalExpenses);
    p1Expenses = round2(p1Expenses);
    p2Expenses = round2(p2Expenses);

    const theoreticalCardFees = getTotalCardFees(banks).monthly;
    const hasActivity = totalIncome > 0 || totalExpenses > 0 || manualSavingsAdjustment !== 0;
    const appliedCardFees = hasActivity ? theoreticalCardFees : 0;

    let p1Fees = 0;
    let p2Fees = 0;
    if (hasActivity) {
      for (const bank of banks) {
        const cards = Array.isArray(bank.cards) ? bank.cards : [];
        for (const card of cards) {
          const fee = getCardMonthlyFee(card);
          if (fee <= 0) continue;
          if (!isDuo || card.owner === 'person1') {
            p1Fees += fee;
          } else if (card.owner === 'person2') {
            p2Fees += fee;
          } else {
            p1Fees += fee * ratio1;
            p2Fees += fee * ratio2;
          }
        }
      }
    }
    p1Fees = round2(p1Fees);
    p2Fees = round2(p2Fees);

    const savings = hasActivity
      ? round2(totalIncome - totalExpenses - appliedCardFees + manualSavingsAdjustment)
      : 0;
    const p1Savings = hasActivity ? round2(income1 - p1Expenses - p1Fees + (isDuo ? manualSavingsAdjustment * ratio1 : manualSavingsAdjustment)) : 0;
    const p2Savings = hasActivity && isDuo ? round2(income2 - p2Expenses - p2Fees + manualSavingsAdjustment * ratio2) : 0;

    return {
      monthIndex,
      monthName: MONTH_NAMES[monthIndex],
      manualSalary1,
      manualSalary2,
      manualBonus1,
      manualBonus2,
      itemizedSalary1: round2(itemizedSalary1),
      itemizedSalary2: round2(itemizedSalary2),
      itemizedBonus1: round2(itemizedBonus1),
      itemizedBonus2: round2(itemizedBonus2),
      salary1,
      salary2,
      bonus1,
      bonus2,
      incomeCount: monthIncomes.length,
      bonus2,
      income1,
      income2,
      totalIncome,
      totalExpenses,
      expensesByBank,
      theoreticalCardFees,
      appliedCardFees,
      manualSavingsAdjustment,
      savings,
      hasActivity,
      p1Expenses,
      p2Expenses,
      p1Fees,
      p2Fees,
      p1Savings,
      p2Savings,
      note: m.note || '',
      expenseCount: monthExpenses.length,
    };
  }

  function computeYearSummary(data, yearKey) {
    const banks = Array.isArray(data && data.banks) ? data.banks : [];
    const yearObj = (data && data.years && data.years[String(yearKey)]) || { months: [], expenses: [] };
    const allExpenses = Array.isArray(yearObj.expenses) ? yearObj.expenses : [];

    const months = [];
    let runningYearSavings = 0;
    let totalIncome = 0;
    let totalIncome1 = 0;
    let totalIncome2 = 0;
    let totalExpenses = 0;
    let totalAppliedCardFees = 0;
    let totalManualAdjustment = 0;
    let activeMonthsCount = 0;
    let p1Expenses = 0;
    let p2Expenses = 0;
    let p1Fees = 0;
    let p2Fees = 0;
    let p1Savings = 0;
    let p2Savings = 0;

    const bankExpenseTotals = {};
    for (const b of banks) {
      bankExpenseTotals[b.id] = 0;
    }

    for (let i = 0; i < 12; i++) {
      const ms = computeMonthSummary(data, yearKey, i);
      runningYearSavings = round2(runningYearSavings + ms.savings);
      ms.cumulativeYearSavings = runningYearSavings;
      months.push(ms);

      totalIncome += ms.totalIncome;
      totalIncome1 += ms.income1;
      totalIncome2 += ms.income2;
      totalExpenses += ms.totalExpenses;
      totalAppliedCardFees += ms.appliedCardFees;
      totalManualAdjustment += ms.manualSavingsAdjustment;
      if (ms.hasActivity) activeMonthsCount += 1;
      p1Expenses += ms.p1Expenses;
      p2Expenses += ms.p2Expenses;
      p1Fees += ms.p1Fees;
      p2Fees += ms.p2Fees;
      p1Savings += ms.p1Savings;
      p2Savings += ms.p2Savings;

      for (const b of banks) {
        bankExpenseTotals[b.id] = round2((bankExpenseTotals[b.id] || 0) + (ms.expensesByBank[b.id] || 0));
      }
    }

    const totalTheoreticalCardFees = getTotalCardFees(banks).annual;
    const yearSavings = round2(runningYearSavings);
    const savingsRate = totalIncome > 0 ? round2((yearSavings / totalIncome) * 100) : 0;

    const byBank = banks.map((bank) => {
      const fees = getBankFees(bank);
      const expTotal = round2(bankExpenseTotals[bank.id] || 0);
      const appliedFeesForBank = round2(fees.monthly * activeMonthsCount);
      return {
        bankId: bank.id,
        name: bank.name,
        color: bank.color,
        owner: bank.owner,
        initialBalance: round2(bank.initialBalance),
        expensesTotal: expTotal,
        monthlyCardFees: fees.monthly,
        annualCardFees: fees.annual,
        appliedCardFees: appliedFeesForBank,
        totalOutflowYear: round2(expTotal + fees.annual),
      };
    });

    const catMap = {};
    for (const exp of allExpenses) {
      const cat = exp.category || 'Autre';
      catMap[cat] = round2((catMap[cat] || 0) + Math.max(0, round2(exp.amount)));
    }
    const byCategory = Object.entries(catMap)
      .map(([category, amount]) => ({
        category,
        amount,
        share: totalExpenses > 0 ? round2((amount / totalExpenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      year: String(yearKey),
      months,
      activeMonthsCount,
      totalIncome: round2(totalIncome),
      totalIncome1: round2(totalIncome1),
      totalIncome2: round2(totalIncome2),
      totalExpenses: round2(totalExpenses),
      totalAppliedCardFees: round2(totalAppliedCardFees),
      totalTheoreticalCardFees: round2(totalTheoreticalCardFees),
      totalManualAdjustment: round2(totalManualAdjustment),
      yearSavings,
      savingsRate,
      p1Expenses: round2(p1Expenses),
      p2Expenses: round2(p2Expenses),
      p1Fees: round2(p1Fees),
      p2Fees: round2(p2Fees),
      p1Savings: round2(p1Savings),
      p2Savings: round2(p2Savings),
      byBank,
      byCategory,
    };
  }

  function getExchangeRate(currency, exchangeRates) {
    const code = String(currency || 'EUR').trim().toUpperCase();
    if (code === 'EUR') return 1;
    const rates = exchangeRates && typeof exchangeRates === 'object' ? exchangeRates : {};
    const val = Number(rates[code]);
    return Number.isFinite(val) && val > 0 ? val : 1;
  }

  function convertToEur(amount, currency, exchangeRates) {
    return round2((Number(amount) || 0) * getExchangeRate(currency, exchangeRates));
  }

  function computeSavingsPortfolio(data) {
    const settings = (data && data.settings) || {};
    const rates = settings.exchangeRates || { CHF: 1.07 };
    const accounts = Array.isArray(data && data.savingsAccounts) ? data.savingsAccounts : [];

    let totalEur = 0;
    let totalBankEur = 0;
    let totalCashEur = 0;
    const byCurrency = {};

    const enriched = accounts.map((acc) => {
      const code = String(acc.currency || 'EUR').toUpperCase();
      const amount = Math.max(0, round8(acc.amount));
      const rate = getExchangeRate(code, rates);
      const eurAmount = convertToEur(amount, code, rates);
      totalEur += eurAmount;
      if (acc.kind === 'cash') totalCashEur += eurAmount;
      else totalBankEur += eurAmount;

      if (!byCurrency[code]) byCurrency[code] = { native: 0, eur: 0, rate };
      byCurrency[code].native = round8(byCurrency[code].native + amount);
      byCurrency[code].eur = round2(byCurrency[code].eur + eurAmount);

      return {
        ...acc,
        currency: code,
        amount,
        rate,
        eurAmount,
      };
    });

    return {
      totalEur: round2(totalEur),
      totalBankEur: round2(totalBankEur),
      totalCashEur: round2(totalCashEur),
      byCurrency,
      accounts: enriched,
    };
  }

  function computeGlobalSavings(data) {
    const initialSavings = round2((data && data.settings && data.settings.initialSavings) || 0);
    const yearKeys = Object.keys((data && data.years) || {}).sort();
    const perYear = [];
    let allYearsSavings = 0;

    for (const yKey of yearKeys) {
      const ys = computeYearSummary(data, yKey);
      allYearsSavings = round2(allYearsSavings + ys.yearSavings);
      perYear.push({
        year: yKey,
        yearSavings: ys.yearSavings,
        totalIncome: ys.totalIncome,
        totalExpenses: ys.totalExpenses,
        totalAppliedCardFees: ys.totalAppliedCardFees,
      });
    }

    return {
      initialSavings,
      allYearsSavings,
      totalSaved: round2(initialSavings + allYearsSavings),
      perYear,
    };
  }

  function formatOwnerLabel(owner, settings) {
    if (!settings || settings.mode !== 'duo') {
      return (settings && settings.person1Name) || 'Personnel';
    }
    if (owner === 'person1') return settings.person1Name || 'Personne 1';
    if (owner === 'person2') return settings.person2Name || 'Personne 2';
    return 'Commun (Duo)';
  }

  function csvEscape(value) {
    const str = String(value == null ? '' : value);
    if (/[;"\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function csvNumber(value) {
    return round2(value).toFixed(2).replace('.', ',');
  }

  function toCsvRow(cells) {
    return cells.map(csvEscape).join(';');
  }

  function buildAnnualSummaryCsv(data, yearKey) {
    const settings = (data && data.settings) || {};
    const isDuo = settings.mode === 'duo';
    const yearSummary = computeYearSummary(data, yearKey);
    const portfolio = computeSavingsPortfolio(data);
    const banks = Array.isArray(data && data.banks) ? data.banks : [];
    const yearObj = (data && data.years && data.years[String(yearKey)]) || { incomes: [], savingsProgress: [] };
    const bankNameById = Object.fromEntries(banks.map((b) => [b.id, b.name]));
    const savingsProg = Array.isArray(yearObj.savingsProgress) ? yearObj.savingsProgress : [];

    const totalSalariesYear = round2(yearSummary.months.reduce((a, m) => a + m.salary1 + (isDuo ? m.salary2 : 0), 0));
    const totalOtherYear = round2(yearSummary.months.reduce((a, m) => a + m.bonus1 + (isDuo ? m.bonus2 : 0), 0));

    const lines = [];

    lines.push(toCsvRow([`RÉCAPITULATIF SALAIRES & ÉPARGNE ${yearKey}`]));
    lines.push(toCsvRow(['Mode', isDuo ? `Duo (${settings.person1Name} & ${settings.person2Name})` : `Seul (${settings.person1Name})`]));
    lines.push(toCsvRow([`Total Salaires ${yearKey} (EUR)`, csvNumber(totalSalariesYear)]));
    lines.push(toCsvRow([`Total Autres Entrées / Virements ${yearKey} (EUR)`, csvNumber(totalOtherYear)]));
    lines.push(toCsvRow([`Revenus Totaux ${yearKey} (EUR)`, csvNumber(yearSummary.totalIncome)]));
    lines.push(toCsvRow(['TOTAL ÉPARGNÉ ACTUEL (Comptes + Espèces convertis en EUR)', csvNumber(portfolio.totalEur)]));
    lines.push('');

    lines.push(toCsvRow(['PROGRESSION MENSUELLE (12 MOIS)']));
    const monthHeaders = [
      'Mois',
      isDuo ? `Salaire ${settings.person1Name}` : 'Salaires',
      ...(isDuo ? [`Salaire ${settings.person2Name}`] : []),
      'Autres Entrées / Virements',
      'Revenus Totaux',
      'Épargne enregistrée fin de mois (EUR)',
    ];
    lines.push(toCsvRow(monthHeaders));

    for (const m of yearSummary.months) {
      const totalBonus = round2(m.bonus1 + (isDuo ? m.bonus2 : 0));
      const progVal = savingsProg[m.monthIndex];
      const row = [
        m.monthName,
        csvNumber(m.salary1),
        ...(isDuo ? [csvNumber(m.salary2)] : []),
        csvNumber(totalBonus),
        csvNumber(m.totalIncome),
        progVal !== null && progVal !== undefined ? csvNumber(progVal) : '',
      ];
      lines.push(toCsvRow(row));
    }

    lines.push('');
    lines.push(toCsvRow(['COMPTES D ÉPARGNE & ESPÈCES']));
    lines.push(toCsvRow(['Nom', 'Type', 'Titulaire', 'Devise', 'Montant natif', 'Cours vers EUR', 'Équivalent EUR']));
    for (const acc of portfolio.accounts) {
      lines.push(
        toCsvRow([
          acc.name,
          acc.kind === 'cash' ? 'Espèces' : 'Compte bancaire',
          formatOwnerLabel(acc.owner, settings),
          acc.currency,
          csvNumber(acc.amount),
          String(acc.rate).replace('.', ','),
          csvNumber(acc.eurAmount),
        ])
      );
    }

    lines.push('');
    lines.push(toCsvRow([`DÉTAIL DES ENTRÉES D'ARGENT ${yearKey}`]));
    lines.push(toCsvRow(['Mois', 'Date', 'Banque', 'Type', 'De qui / Source', 'Libellé', 'Titulaire', 'Montant (EUR)']));
    const kindLabels = { salary: 'Salaire', transfer: 'Virement reçu', bonus: 'Prime / Autre' };
    const sortedIncomes = [...(yearObj.incomes || [])].sort((a, b) => a.month - b.month);
    for (const inc of sortedIncomes) {
      lines.push(
        toCsvRow([
          MONTH_NAMES[inc.month] || '',
          inc.date || '',
          bankNameById[inc.bankId] || 'Principal',
          kindLabels[inc.kind] || 'Entrée',
          inc.from || '',
          inc.label,
          formatOwnerLabel(inc.owner, settings),
          csvNumber(inc.amount),
        ])
      );
    }

    return '\uFEFF' + lines.join('\r\n');
  }

  function buildExpensesCsv(data, yearKey, filters) {
    const settings = (data && data.settings) || {};
    const banks = Array.isArray(data && data.banks) ? data.banks : [];
    const bankNameById = Object.fromEntries(banks.map((b) => [b.id, b.name]));
    const yearObj = (data && data.years && data.years[String(yearKey)]) || { expenses: [] };
    const f = filters || {};

    let list = [...(yearObj.expenses || [])];
    if (f.month !== undefined && f.month !== 'all') {
      list = list.filter((e) => e.month === Number(f.month));
    }
    if (f.bankId && f.bankId !== 'all') {
      list = list.filter((e) => e.bankId === f.bankId);
    }
    if (f.category && f.category !== 'all') {
      list = list.filter((e) => e.category === f.category);
    }

    list.sort((a, b) => a.month - b.month);

    const lines = [];
    lines.push(toCsvRow(['Année', 'Mois', 'Date', 'Banque', 'Catégorie', 'Libellé', 'Titulaire / Répartition', 'Récurrente', 'Montant (EUR)']));
    let total = 0;
    for (const exp of list) {
      total += Math.max(0, round2(exp.amount));
      lines.push(
        toCsvRow([
          yearKey,
          MONTH_NAMES[exp.month] || '',
          exp.date || '',
          bankNameById[exp.bankId] || 'Inconnue',
          exp.category,
          exp.label,
          formatOwnerLabel(exp.owner, settings),
          exp.recurring ? 'Oui' : 'Non',
          csvNumber(exp.amount),
        ])
      );
    }
    lines.push(toCsvRow(['TOTAL', '', '', '', '', '', '', '', csvNumber(total)]));

    return '\uFEFF' + lines.join('\r\n');
  }

  function normalizeTextKey(str) {
    return String(str == null ? '' : str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function detectCsvDelimiter(text) {
    const sampleLines = String(text || '')
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .slice(0, 15);
    const candidates = [';', ',', '\t'];
    let bestDelim = ';';
    let bestScore = -1;
    for (const delim of candidates) {
      let score = 0;
      for (const line of sampleLines) {
        let inQuotes = false;
        let count = 0;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === delim && !inQuotes) count++;
        }
        if (count > 0) score += count;
      }
      if (score > bestScore) {
        bestScore = score;
        bestDelim = delim;
      }
    }
    return bestDelim;
  }

  function parseCsvRows(text, delimiter) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const delim = delimiter || detectCsvDelimiter(clean);
    const rows = [];
    let currentRow = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            currentCell += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          currentCell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++;
        currentRow.push(currentCell.trim());
        if (currentRow.some((c) => c !== '')) rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else if (ch === '\n') {
        currentRow.push(currentCell.trim());
        if (currentRow.some((c) => c !== '')) rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
    if (currentCell.length > 0 || currentRow.length > 0) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c !== '')) rows.push(currentRow);
    }
    return rows;
  }

  function parseDateValue(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return null;

    // YYYY-MM-DD (optionally with time)
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return {
          year,
          monthIndex: month - 1,
          day,
          isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        };
      }
    }

    // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (optionally with time)
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s.*)?$/);
    if (m) {
      const day = Number(m[1]);
      const month = Number(m[2]);
      let year = Number(m[3]);
      if (year < 100) year += 2000;
      if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return {
          year,
          monthIndex: month - 1,
          day,
          isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        };
      }
    }

    return null;
  }

  function parseAmountValue(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s || s === '-' || s === '--') return null;

    let negative = false;
    if (/^\(.*\)$/.test(s)) {
      negative = true;
      s = s.slice(1, -1).trim();
    }

    s = s.replace(/[\u00A0\u202F\s]/g, '').replace(/[€$£]/g, '').replace(/eur/gi, '');
    if (!s) return null;

    if (s.startsWith('-')) {
      negative = true;
      s = s.slice(1);
    } else if (s.startsWith('+')) {
      s = s.slice(1);
    }

    // Determine decimal separator: if both ',' and '.' exist, the last one is decimal
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma !== -1 && lastDot !== -1) {
      if (lastComma > lastDot) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (lastComma !== -1) {
      s = s.replace(',', '.');
    }

    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const num = Number(s);
    if (!Number.isFinite(num)) return null;
    return round2(negative ? -num : num);
  }

  function findColumnIndex(normalizedHeaders, patterns, excludeIndices) {
    const excluded = excludeIndices || new Set();
    for (const pattern of patterns) {
      for (let i = 0; i < normalizedHeaders.length; i++) {
        if (excluded.has(i)) continue;
        const h = normalizedHeaders[i];
        if (h === pattern || h.includes(pattern)) {
          return i;
        }
      }
    }
    return -1;
  }

  function detectBankCsvMapping(rows) {
    let bestRowIdx = 0;
    let bestScore = -1;
    const limit = Math.min(rows.length, 20);

    for (let r = 0; r < limit; r++) {
      const row = rows[r];
      if (!row || row.length < 2) continue;
      const norm = row.map(normalizeTextKey);
      let score = 0;
      for (const h of norm) {
        if (/^(date|date operation|date de transaction|date valeur|started date|completed date)$/.test(h) || h.includes('date')) score += 2;
        if (/(titre|title|libelle|description|intitule|label|merchant|commercant|tiers|nom|reference|note|detail)/.test(h)) score += 2;
        if (/(montant|amount|debit|credit|somme|valeur)/.test(h)) score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        bestRowIdx = r;
      }
    }

    const headers = rows[bestRowIdx] || [];
    const normHeaders = headers.map(normalizeTextKey);
    const used = new Set();

    const dateCol = findColumnIndex(
      normHeaders,
      ['date de transaction', 'date operation', 'date d operation', 'date comptable', 'date valeur', 'started date', 'date'],
      used
    );
    if (dateCol >= 0) used.add(dateCol);

    const debitCol = findColumnIndex(normHeaders, ['debit', 'sortie', 'depense', 'outflow'], used);
    if (debitCol >= 0) used.add(debitCol);

    const creditCol = findColumnIndex(normHeaders, ['credit', 'entree', 'recette', 'inflow'], used);
    if (creditCol >= 0) used.add(creditCol);

    const amountCol =
      debitCol >= 0 || creditCol >= 0
        ? -1
        : findColumnIndex(normHeaders, ['montant', 'amount', 'somme', 'valeur'], used);
    if (amountCol >= 0) used.add(amountCol);

    const labelCol = findColumnIndex(
      normHeaders,
      ['titre', 'libelle', 'description', 'intitule', 'tiers', 'nom', 'beneficiaire', 'label', 'title', 'merchant', 'commercant', 'note', 'reference'],
      used
    );
    if (labelCol >= 0) used.add(labelCol);

    const categoryCol = findColumnIndex(normHeaders, ['categorie', 'category', 'sous categorie'], used);
    if (categoryCol >= 0) used.add(categoryCol);

    const typeCol = findColumnIndex(normHeaders, ['type de transaction', 'type operation', 'type', 'moyen de paiement'], used);

    return {
      headerRowIndex: bestRowIdx,
      headers,
      mapping: {
        dateCol,
        labelCol,
        amountCol,
        debitCol,
        creditCol,
        categoryCol,
        typeCol,
      },
    };
  }

  function guessExpenseCategory(label, rawCategory) {
    const text = normalizeTextKey(`${rawCategory || ''} ${label || ''}`);
    if (!text) return 'Autre';

    const rules = [
      ['Loyer & Logement', /(loyer|foncia|nexity|bail|syndic|immobilier|habitation|assurance habitation|ikea|leroy merlin|castorama|bricorama|mr bricolage|entr bricolage|but aubenas)/],
      ['Énergie', /(engie|depannage engie|edf|total direct|veolia|suez|electricite|gaz|eau)/],
      ['Voiture & Transport', /(moto|autoroutes|a p r r|aprr|aliae peage|area nfc|peage|totalenergies|^total$|total |stations services|station service|avia|dac comavia|dac sodimon|airesderavitaillemen|relais limagne|oscaro|autodoc|autosur|garage|movea|matmut|treso controle automatise|police cantonale|maponsia|sncf|trainline|ratp|navigo|uber |bolt|blablacar|essence|carburant|parking|stationnement|train|avion|air france|easyjet|ryanair)/],
      ['Courses & Alimentation', /(lidl|intermarche|leclerc|carrefour|auchan|aldi|monoprix|franprix|super u|hyper u|picard|boucherie|marie blachere|boulangerie|biocoop|grand frais|makh food|aux delices|les delices|capayan|maxicoffee|dallmayr|distri montelimar|kibele|courses|alimentation|supermarche)/],
      ['Shopping & Achats', /(^achat$|action|amazon|amzn|cdiscount|le bon coin|tiktok shop|b m france|centrakor|lk beauty|setupix|tebex|mlg games|g2abvshop|armurerie|cigaretteelec|tabac|zalando|zara|h m|uniqlo|decathlon|fnac|darty|boulanger|sephora|vinted|shein|kiabi|dolaka)/],
      ['Restauration & Sorties', /(mcdonald|mcdo|uber eats|deliveroo|chicken street|pizza|chamas tacos|auberge|le navire|royal bourgoin|vinatown|ali baba|disneyland|ticketing cine|cinema|pathe|ugc|mk2|concert|restaurant|resto|burger king|kfc|quick|cafe|bar|brasserie|hotel|booking|airbnb|sport|basic fit|fitness|swile)/],
      ['Factures & Abonnements', /(sumeria|google|mega limited|lycamobile|ouiheberg|myiq|ociane|orange|sfr|bouygues|free|sosh|red by|internet|telephone|mobile|netflix|spotify|disney|canal|apple com|icloud|assurance|mutuelle)/],
      ['Santé', /(teleconsultation|clinique veterinaire|veterinaire|pharmacie|doctolib|medecin|hopital|clinique|dentiste|ophtalmo|laboratoire|sante|kine|optique)/],
      ['Virements & Retraits', /(retrait d especes|retrait|virement|^vir |sattih|delavaud|verpillat|emilien|^dette$|^moi$|^[a-z]$)/],
      ['Impôts & Taxes', /(dgfip|impot|tresor public|urssaf|taxe|amende|prefecture)/],
    ];

    for (const [category, regex] of rules) {
      if (regex.test(text)) return category;
    }

    for (const cat of EXPENSE_CATEGORIES) {
      if (text.includes(normalizeTextKey(cat))) return cat;
    }

    return 'Autre';
  }

  function isExplicitInternalPocket(label) {
    const text = normalizeTextKey(label);
    if (!text) return true;
    return /^(arrondi|arrondi a l euro superieur|courant|porte monnaie lydia|reserve|compte courant remunere|transfert interne)$/.test(text);
  }

  function isGenericMemoLabel(label) {
    const text = normalizeTextKey(label);
    return /^(dette|moi|[a-z])$/.test(text);
  }

  function isInternalTransferLabel(label, direction) {
    if (isExplicitInternalPocket(label)) return true;
    const text = normalizeTextKey(label);
    if (direction === 'in') {
      if (isGenericMemoLabel(label)) return true;
      if (/^(loyer|loyer energie.*|course.*|carburant.*|gasoil|assurance mutuel.*|voyage|ok)$/.test(text)) {
        return true;
      }
    }
    return false;
  }

  function extractCounterparty(label, direction) {
    const raw = String(label || '').trim();
    const norm = normalizeTextKey(raw);
    if (!raw) return '';

    if (direction === 'in') {
      if (/(salaire|paie|traitement|remuneration|payroll|salary|mazet messagerie)/.test(norm)) {
        const clean = raw.replace(/^virement\s+/i, '').trim();
        return clean || 'Employeur';
      }
      let m = raw.match(/^(?:virement\s+de|vir\.?\s*de|envoy[eé]\s+depuis)\s+(.+)$/i);
      if (m) return m[1].trim();
      if (/^(mr|mme|m\.|vir\b)/i.test(raw)) return raw;
      if (/(vinted|remboursement|cashback)/i.test(norm)) return raw;
      return raw;
    }

    // Outgoing transfer / person
    let m = raw.match(/^(?:virement\s+(?:a|à|pour|vers)|vir\.?\s*(?:a|à|pour|vers)?)\s+(.+)$/i);
    if (m) return m[1].trim();
    if (/(sattih|delavaud|verpillat|emilien)/i.test(norm)) return raw;
    if (/^dette$/i.test(norm)) return 'Remboursement / Dette';
    if (/^[a-z]$/.test(norm)) return `Virement / Sortie (${raw})`;
    return '';
  }

  function guessOperationKind(label, direction, suggestedCategory, isInternalTransfer) {
    if (isInternalTransfer) return 'internal';
    const norm = normalizeTextKey(label);
    if (direction === 'in') {
      if (/(salaire|paie|traitement|remuneration|payroll|salary|employeur|mazet messagerie)/.test(norm)) {
        return 'salary';
      }
      if (/(virement|vir |envoye depuis|mr |mme )/.test(norm)) {
        return 'transfer_in';
      }
      return 'other_in';
    }
    if (suggestedCategory === 'Virements & Retraits') return 'transfer_out';
    return 'expense';
  }

  function guessIncomeTarget(label) {
    const text = normalizeTextKey(label);
    if (/(salaire|paie|traitement|remuneration|payroll|salary|employeur|mazet messagerie)/.test(text)) {
      return 'salary';
    }
    return 'bonus';
  }

  function computeTransactionHash(bankId, tx) {
    const datePart = tx.rawDate ? String(tx.rawDate).trim() : tx.isoDate;
    const occPart = tx.occurrenceIndex ? `#${tx.occurrenceIndex}` : '';
    const raw = `${bankId}|${datePart}|${tx.direction}|${round2(tx.amount).toFixed(2)}|${normalizeTextKey(tx.label)}${occPart}`;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `tx_${(hash >>> 0).toString(16)}_${tx.isoDate}_${round2(tx.amount).toFixed(2)}`;
  }

  function parseBankCsv(text, overrideMapping) {
    const delimiter = detectCsvDelimiter(text);
    const rows = parseCsvRows(text, delimiter);
    if (!rows.length) {
      return {
        delimiter,
        headerRowIndex: 0,
        headers: [],
        mapping: { dateCol: -1, labelCol: -1, amountCol: -1, debitCol: -1, creditCol: -1, categoryCol: -1, typeCol: -1 },
        transactions: [],
        skippedCount: 0,
      };
    }

    const detected = detectBankCsvMapping(rows);
    const headerRowIndex =
      overrideMapping && Number.isInteger(overrideMapping.headerRowIndex)
        ? overrideMapping.headerRowIndex
        : detected.headerRowIndex;
    const headers = rows[headerRowIndex] || detected.headers;
    const mapping = overrideMapping ? { ...detected.mapping, ...overrideMapping } : detected.mapping;

    const transactions = [];
    const seenKeys = {};
    let skippedCount = 0;

    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || !row.length) continue;

      const rawDate = mapping.dateCol >= 0 ? String(row[mapping.dateCol] || '').trim() : '';
      const dateInfo = rawDate ? parseDateValue(rawDate) : null;
      if (!dateInfo) {
        skippedCount++;
        continue;
      }

      let signedAmount = null;
      if (mapping.amountCol >= 0) {
        signedAmount = parseAmountValue(row[mapping.amountCol]);
      } else {
        const debitVal = mapping.debitCol >= 0 ? parseAmountValue(row[mapping.debitCol]) : null;
        const creditVal = mapping.creditCol >= 0 ? parseAmountValue(row[mapping.creditCol]) : null;
        if (debitVal !== null && debitVal !== 0) {
          signedAmount = -Math.abs(debitVal);
        } else if (creditVal !== null && creditVal !== 0) {
          signedAmount = Math.abs(creditVal);
        }
      }

      if (signedAmount === null || signedAmount === 0) {
        skippedCount++;
        continue;
      }

      const rawLabel = mapping.labelCol >= 0 ? row[mapping.labelCol] : '';
      const rawType = mapping.typeCol >= 0 ? row[mapping.typeCol] : '';
      const rawCategory = mapping.categoryCol >= 0 ? row[mapping.categoryCol] : '';
      const label = (rawLabel || rawType || 'Opération bancaire').trim().slice(0, 80);
      const direction = signedAmount > 0 ? 'in' : 'out';
      const amount = round2(Math.abs(signedAmount));
      const baseKey = `${rawDate}|${direction}|${amount.toFixed(2)}|${normalizeTextKey(label)}`;
      seenKeys[baseKey] = (seenKeys[baseKey] || 0) + 1;
      const isInternalTransfer = isInternalTransferLabel(label, direction);
      const suggestedCategory = direction === 'out' ? guessExpenseCategory(label, rawCategory) : '';
      const suggestedIncomeTarget = direction === 'in' ? guessIncomeTarget(label) : '';
      const operationKind = guessOperationKind(label, direction, suggestedCategory, isInternalTransfer);
      const counterparty = extractCounterparty(label, direction);
      const timestampMs = Date.parse(rawDate);

      transactions.push({
        rowIndex: r,
        rawDate,
        timestampMs: Number.isFinite(timestampMs) ? timestampMs : null,
        isoDate: dateInfo.isoDate,
        year: dateInfo.year,
        monthIndex: dateInfo.monthIndex,
        label,
        direction,
        amount,
        rawCategory,
        rawType,
        occurrenceIndex: seenKeys[baseKey],
        isInternalTransfer,
        operationKind,
        counterparty,
        suggestedCategory,
        suggestedIncomeTarget,
      });
    }

    // Pass 2: Outgoing generic-memo rows (o, Dette, Moi) are internal transfers ONLY when paired
    // with a matching incoming internal pocket transfer of the same amount within 5 minutes.
    const usedInPairs = new Set();
    for (const tx of transactions) {
      if (tx.direction !== 'out' || tx.isInternalTransfer || !isGenericMemoLabel(tx.label)) continue;
      for (let j = 0; j < transactions.length; j++) {
        if (usedInPairs.has(j)) continue;
        const cand = transactions[j];
        if (cand.direction !== 'in' || !cand.isInternalTransfer) continue;
        if (Math.abs(cand.amount - tx.amount) >= 0.01) continue;
        const closeInTime =
          tx.timestampMs !== null && cand.timestampMs !== null
            ? Math.abs(cand.timestampMs - tx.timestampMs) <= 300000
            : cand.isoDate === tx.isoDate;
        if (closeInTime) {
          tx.isInternalTransfer = true;
          tx.operationKind = 'internal';
          usedInPairs.add(j);
          break;
        }
      }
    }

    return {
      delimiter,
      headerRowIndex,
      headers,
      mapping,
      transactions,
      skippedCount,
    };
  }

  function toIsoDate(year, monthIndex, day) {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function addDaysIso(isoDate, deltaDays) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
    return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  }

  function getWeekdayFromIso(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return 0;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  }

  function isHabitScheduledOnDate(habit, isoDate) {
    if (!habit) return false;
    const dow = getWeekdayFromIso(isoDate); // 0=Sun .. 6=Sat
    if (habit.frequency === 'weekdays') return dow >= 1 && dow <= 5;
    if (habit.frequency === 'weekends') return dow === 0 || dow === 6;
    if (habit.frequency === 'custom') {
      return Array.isArray(habit.targetDays) && habit.targetDays.includes(dow);
    }
    return true;
  }

  function computeHabitStreak(habit, habitLogs, referenceIsoDate) {
    if (!habit || !referenceIsoDate) return 0;
    const logs = habitLogs && typeof habitLogs === 'object' ? habitLogs : {};
    const isDone = (d) => Array.isArray(logs[d]) && logs[d].includes(habit.id);

    let cursor = referenceIsoDate;
    // If today is scheduled but not checked yet, start checking streak from yesterday
    if (isHabitScheduledOnDate(habit, cursor) && !isDone(cursor)) {
      cursor = addDaysIso(cursor, -1);
    }

    let streak = 0;
    for (let i = 0; i < 365; i++) {
      if (isHabitScheduledOnDate(habit, cursor)) {
        if (isDone(cursor)) {
          streak += 1;
        } else {
          break;
        }
      }
      cursor = addDaysIso(cursor, -1);
    }
    return streak;
  }

  function doesTaskOccurOnDate(task, isoDate) {
    if (!task || !task.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return false;
    if (isoDate < task.date) return false;
    const repeat = task.repeat || 'none';
    if (repeat === 'daily') return true;
    if (repeat === 'weekly') return getWeekdayFromIso(task.date) === getWeekdayFromIso(isoDate);
    if (repeat === 'monthly') {
      const anchorDay = Number(task.date.slice(8, 10));
      const y = Number(isoDate.slice(0, 4));
      const m = Number(isoDate.slice(5, 7));
      const d = Number(isoDate.slice(8, 10));
      const daysInTarget = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return d === Math.min(anchorDay, daysInTarget);
    }
    return task.date === isoDate;
  }

  function isTaskDoneOnDate(task, isoDate) {
    if (!task) return false;
    const repeat = task.repeat || 'none';
    if (repeat === 'none') {
      return Boolean(task.done) || (Array.isArray(task.doneDates) && task.doneDates.includes(isoDate));
    }
    return Array.isArray(task.doneDates) && task.doneDates.includes(isoDate);
  }

  function toggleTaskDoneOnDate(task, isoDate, nextState) {
    if (!task) return false;
    const targetDone = nextState === undefined ? !isTaskDoneOnDate(task, isoDate) : Boolean(nextState);
    const repeat = task.repeat || 'none';
    if (repeat === 'none') {
      task.done = targetDone;
      return task.done;
    }
    const existing = Array.isArray(task.doneDates) ? task.doneDates.filter(Boolean) : [];
    const set = new Set(existing);
    if (targetDone) set.add(isoDate);
    else set.delete(isoDate);
    task.doneDates = Array.from(set).sort().slice(-400);
    return targetDone;
  }

  function getTasksForDate(tasks, isoDate) {
    const prioOrder = { high: 0, normal: 1, low: 2 };
    return (Array.isArray(tasks) ? tasks : [])
      .filter((t) => doesTaskOccurOnDate(t, isoDate))
      .map((t) => ({
        ...t,
        effectiveDone: isTaskDoneOnDate(t, isoDate),
      }))
      .sort((a, b) => {
        if (a.effectiveDone !== b.effectiveDone) return a.effectiveDone ? 1 : -1;
        const pa = prioOrder[a.priority] ?? 1;
        const pb = prioOrder[b.priority] ?? 1;
        if (pa !== pb) return pa - pb;
        return (a.time || '99:99').localeCompare(b.time || '99:99');
      });
  }

  function computeDayCalendarProgress(calendar, isoDate) {
    const cal = calendar && typeof calendar === 'object' ? calendar : {};
    const habits = Array.isArray(cal.habits) ? cal.habits : [];
    const logs = cal.habitLogs && typeof cal.habitLogs === 'object' ? cal.habitLogs : {};
    const tasks = Array.isArray(cal.tasks) ? cal.tasks : [];

    const scheduledHabits = habits.filter((h) => isHabitScheduledOnDate(h, isoDate));
    const dayLog = Array.isArray(logs[isoDate]) ? logs[isoDate] : [];
    const doneHabitsCount = scheduledHabits.filter((h) => dayLog.includes(h.id)).length;

    const dayTasks = tasks.filter((t) => doesTaskOccurOnDate(t, isoDate));
    const tasksDone = dayTasks.filter((t) => isTaskDoneOnDate(t, isoDate)).length;

    const totalItems = scheduledHabits.length + dayTasks.length;
    const doneItems = doneHabitsCount + tasksDone;
    const completionPct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

    return {
      isoDate,
      scheduledHabitsCount: scheduledHabits.length,
      doneHabitsCount,
      tasksTotal: dayTasks.length,
      tasksDone,
      completionPct,
    };
  }

  function computeMonthCalendarStats(calendar, year, monthIndex) {
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const days = [];
    let sumHabitScheduled = 0;
    let sumHabitDone = 0;
    let sumTasksTotal = 0;
    let sumTasksDone = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const isoDate = toIsoDate(year, monthIndex, d);
      const prog = computeDayCalendarProgress(calendar, isoDate);
      days.push({ day: d, weekday: getWeekdayFromIso(isoDate), ...prog });
      sumHabitScheduled += prog.scheduledHabitsCount;
      sumHabitDone += prog.doneHabitsCount;
      sumTasksTotal += prog.tasksTotal;
      sumTasksDone += prog.tasksDone;
    }

    const habitSuccessPct = sumHabitScheduled > 0 ? Math.round((sumHabitDone / sumHabitScheduled) * 100) : 0;

    return {
      year,
      monthIndex,
      daysInMonth,
      days,
      sumHabitScheduled,
      sumHabitDone,
      habitSuccessPct,
      sumTasksTotal,
      sumTasksDone,
    };
  }

  const FIXED_CHARGE_CATEGORIES = [
    'Logement',
    'Factures & Énergie',
    'Téléphone & Internet',
    'Assurances',
    'Transport & Voiture',
    'Abonnements',
    'Impôts & Taxes',
    'Autre',
  ];

  function getFixedChargeMonthly(charge, referenceYearMonth = null) {
    if (!charge || charge.active === false) return 0;
    const amt = Math.max(0, Number(charge.amount) || 0);
    if (charge.frequency === 'one_time') {
      if (!referenceYearMonth) return round2(amt);
      return charge.targetMonth === referenceYearMonth ? round2(amt) : 0;
    }
    if (charge.frequency === 'annual') return round2(amt / 12);
    if (charge.frequency === 'quarterly') return round2(amt / 3);
    if (charge.frequency === 'weekly') return round2((amt * 52) / 12);
    return round2(amt);
  }

  function getFixedChargeAnnual(charge) {
    if (!charge || charge.active === false) return 0;
    const amt = Math.max(0, Number(charge.amount) || 0);
    if (charge.frequency === 'one_time') return round2(amt);
    if (charge.frequency === 'annual') return round2(amt);
    if (charge.frequency === 'quarterly') return round2(amt * 4);
    if (charge.frequency === 'weekly') return round2(amt * 52);
    return round2(amt * 12);
  }

  function computeFixedChargesSummary(fixedCharges, referenceYearMonth = null) {
    const list = Array.isArray(fixedCharges) ? fixedCharges : [];
    let totalMonthly = 0;
    let totalAnnual = 0;
    let activeCount = 0;
    const catMap = new Map();

    const items = list.map((c) => {
      const active = c && c.active !== false;
      const isOneTime = c && c.frequency === 'one_time';
      const appliesToMonth = active && (!isOneTime || !referenceYearMonth || c.targetMonth === referenceYearMonth);
      const monthlyAmount = getFixedChargeMonthly(c, referenceYearMonth);
      const annualAmount = getFixedChargeAnnual(c);
      if (appliesToMonth) {
        activeCount += 1;
        totalMonthly += monthlyAmount;
        const cat = (c.category || 'Autre').trim() || 'Autre';
        catMap.set(cat, round2((catMap.get(cat) || 0) + monthlyAmount));
      }
      if (active) {
        totalAnnual += annualAmount;
      }
      return {
        ...c,
        active,
        appliesToMonth,
        monthlyAmount,
        annualAmount,
      };
    });

    const byCategory = Array.from(catMap.entries())
      .map(([category, monthly]) => ({
        category,
        monthly,
        pct: totalMonthly > 0 ? Math.round((monthly / totalMonthly) * 100) : 0,
      }))
      .sort((a, b) => b.monthly - a.monthly);

    return {
      items,
      totalCount: list.length,
      activeCount,
      totalMonthly: round2(totalMonthly),
      totalAnnual: round2(totalAnnual),
      byCategory,
    };
  }

  function simulateSavingsGrowth({ initialCapital = 0, monthlyDeposit = 0, months = 12, annualRatePct = 0 } = {}) {
    const cap = Math.max(0, Number(initialCapital) || 0);
    const dep = Math.max(0, Number(monthlyDeposit) || 0);
    const totalMonths = Math.max(0, Math.min(600, Math.round(Number(months) || 0)));
    const ratePct = Math.max(0, Number(annualRatePct) || 0);
    const monthlyRate = ratePct / 100 / 12;

    let balance = cap;
    for (let i = 0; i < totalMonths; i++) {
      balance = (balance + dep) * (1 + monthlyRate);
    }

    const totalContributed = round2(cap + dep * totalMonths);
    const finalBalance = round2(balance);
    const totalInterest = round2(Math.max(0, finalBalance - totalContributed));

    return {
      finalBalance,
      totalContributed,
      totalInterest,
      months: totalMonths,
    };
  }

  function computeWorkTimeForPrice(price, hourlyRate) {
    const p = Math.max(0, Number(price) || 0);
    const rate = Number(hourlyRate) || 0;
    if (rate <= 0 || p <= 0) {
      return { totalHours: 0, wholeHours: 0, minutes: 0, workDays7h: 0 };
    }
    const totalHours = p / rate;
    const totalMinutes = Math.round(totalHours * 60);
    const wholeHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const workDays7h = round2(totalHours / 7);
    return {
      totalHours: round2(totalHours),
      wholeHours,
      minutes,
      workDays7h,
    };
  }

  function computeDiscountPrice(price, discountPct) {
    const p = Math.max(0, Number(price) || 0);
    const pct = Math.max(0, Math.min(100, Number(discountPct) || 0));
    const savedAmount = round2((p * pct) / 100);
    const finalPrice = round2(Math.max(0, p - savedAmount));
    return { finalPrice, savedAmount };
  }

  function computeFrenchSalarySummary({
    grossHourlyRate = 0,
    weeklyHours = 35,
    nightHoursPerWeek = 0,
    nightBonusPct = 20,
    ot25Pct = 25,
    ot50Pct = 50,
    chargesPct = 22,
    grossBonusMonth = 0,
    netAllowancesMonth = 0,
    purchasePrice = 0,
  } = {}) {
    const FACTOR_MONTH = 52 / 12;
    const rate = Math.max(0, Number(grossHourlyRate) || 0);
    const wHours = Math.max(0, Number(weeklyHours) || 0);
    const nightW = Math.max(0, Math.min(wHours, Number(nightHoursPerWeek) || 0));
    const nightPct = Math.max(0, Number(nightBonusPct) || 0);
    const r25 = Math.max(0, Number(ot25Pct) || 0);
    const r50 = Math.max(0, Number(ot50Pct) || 0);
    const cotisPct = Math.max(0, Math.min(80, Number(chargesPct) || 0));
    const grossBonusVal = round2(Math.max(0, Number(grossBonusMonth) || 0));
    const netAllowancesVal = round2(Math.max(0, Number(netAllowancesMonth) || 0));

    const baseHoursWeek = Math.min(35, wHours);
    const ot25HoursWeek = Math.max(0, Math.min(8, wHours - 35));
    const ot50HoursWeek = Math.max(0, wHours - 43);

    const baseGrossWeek = baseHoursWeek * rate;
    const ot25GrossWeek = ot25HoursWeek * rate * (1 + r25 / 100);
    const ot50GrossWeek = ot50HoursWeek * rate * (1 + r50 / 100);
    const nightBonusWeek = nightW * rate * (nightPct / 100);
    const totalGrossWeek = baseGrossWeek + ot25GrossWeek + ot50GrossWeek + nightBonusWeek;

    const totalHoursMonth = round2(wHours * FACTOR_MONTH);
    const baseHoursMonth = round2(baseHoursWeek * FACTOR_MONTH);
    const ot25HoursMonth = round2(ot25HoursWeek * FACTOR_MONTH);
    const ot50HoursMonth = round2(ot50HoursWeek * FACTOR_MONTH);
    const nightHoursMonth = round2(nightW * FACTOR_MONTH);

    const baseGrossMonth = round2(baseGrossWeek * FACTOR_MONTH);
    const ot25GrossMonth = round2(ot25GrossWeek * FACTOR_MONTH);
    const ot50GrossMonth = round2(ot50GrossWeek * FACTOR_MONTH);
    const overtimeGrossMonth = round2(ot25GrossMonth + ot50GrossMonth);
    const nightBonusMonth = round2(nightBonusWeek * FACTOR_MONTH);
    const totalGrossMonth = round2(totalGrossWeek * FACTOR_MONTH + grossBonusVal);

    const socialChargesMonth = round2(totalGrossMonth * (cotisPct / 100));
    const netBeforeAllowances = round2(Math.max(0, totalGrossMonth - socialChargesMonth));
    const netMonth = round2(netBeforeAllowances + netAllowancesVal);
    const netWeek = round2(netMonth / FACTOR_MONTH);
    const effectiveNetHourly = totalHoursMonth > 0 ? round2(netMonth / totalHoursMonth) : 0;
    const purchaseWorkTime = computeWorkTimeForPrice(purchasePrice, effectiveNetHourly);

    return {
      totalHoursMonth,
      baseHoursMonth,
      ot25HoursMonth,
      ot50HoursMonth,
      nightHoursMonth,
      baseGrossMonth,
      ot25GrossMonth,
      ot50GrossMonth,
      overtimeGrossMonth,
      nightBonusMonth,
      grossBonusMonth: grossBonusVal,
      netAllowancesMonth: netAllowancesVal,
      totalGrossMonth,
      socialChargesMonth,
      netBeforeAllowances,
      netMonth,
      netWeek,
      effectiveNetHourly,
      purchaseWorkTime,
    };
  }

  function getVaultExpirationAlerts(vaultItems, referenceIsoDate, windowDays = 60) {
    const list = Array.isArray(vaultItems) ? vaultItems : [];
    const refIso = /^\d{4}-\d{2}-\d{2}$/.test(String(referenceIsoDate || ''))
      ? referenceIsoDate
      : toIsoDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const refMs = Date.UTC(Number(refIso.slice(0, 4)), Number(refIso.slice(5, 7)) - 1, Number(refIso.slice(8, 10)));
    const alerts = [];
    let expiredCount = 0;
    let soon30Count = 0;
    let soon60Count = 0;

    for (const item of list) {
      if (!item || typeof item.expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.expiresAt)) continue;
      const expMs = Date.UTC(
        Number(item.expiresAt.slice(0, 4)),
        Number(item.expiresAt.slice(5, 7)) - 1,
        Number(item.expiresAt.slice(8, 10))
      );
      const daysLeft = Math.round((expMs - refMs) / 86400000);
      if (daysLeft > windowDays) continue;
      let severity = 'warning';
      if (daysLeft < 0) {
        severity = 'expired';
        expiredCount += 1;
      } else if (daysLeft <= 30) {
        severity = 'urgent';
        soon30Count += 1;
      } else {
        soon60Count += 1;
      }
      alerts.push({
        id: item.id,
        title: item.title || 'Document',
        category: item.category || 'docs',
        expiresAt: item.expiresAt,
        daysLeft,
        severity,
      });
    }

    alerts.sort((a, b) => a.daysLeft - b.daysLeft);
    return {
      referenceIsoDate: refIso,
      expiredCount,
      soon30Count,
      soon60Count,
      totalAlerts: alerts.length,
      alerts,
    };
  }

  function buildUpcomingReminders(state, referenceDate = new Date()) {
    const s = state && typeof state === 'object' ? state : {};
    const settings = s.settings && typeof s.settings === 'object' ? s.settings : {};
    if (settings.notificationsEnabled === false) return [];

    const hourStr =
      typeof settings.morningReminderHour === 'string' && /^\d{2}:\d{2}$/.test(settings.morningReminderHour)
        ? settings.morningReminderHour
        : '08:00';
    const hh = Math.min(23, Math.max(0, Number(hourStr.slice(0, 2)) || 8));
    const mm = Math.min(59, Math.max(0, Number(hourStr.slice(3, 5)) || 0));

    const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const nowMs = ref.getTime();
    const tasks = s.calendar && Array.isArray(s.calendar.tasks) ? s.calendar.tasks : [];
    const charges = Array.isArray(s.fixedCharges) ? s.fixedCharges : [];
    const reminders = [];

    for (let offset = 0; offset < 7; offset++) {
      const targetLocal = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + offset, hh, mm, 0, 0);
      const triggerAtMs = targetLocal.getTime();
      if (triggerAtMs <= nowMs + 5000) continue;

      const iso = toIsoDate(targetLocal.getFullYear(), targetLocal.getMonth(), targetLocal.getDate());
      const highTasks = getTasksForDate(tasks, iso).filter((t) => !t.effectiveDone && t.priority === 'high');
      if (highTasks.length > 0) {
        const previewTitles = highTasks.slice(0, 3).map((t) => t.title).join(', ');
        reminders.push({
          id: 2000 + offset,
          triggerAtMs,
          title:
            highTasks.length === 1
              ? `Tâche importante : ${highTasks[0].title}`
              : `${highTasks.length} tâches importantes aujourd'hui`,
          body: highTasks.length > 1 ? previewTitles : (highTasks[0].time ? `Prévue à ${highTasks[0].time}` : 'À faire aujourd\'hui'),
          kind: 'task',
          date: iso,
        });
      }

      const tomorrowLocal = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + offset + 1);
      const tomYear = tomorrowLocal.getFullYear();
      const tomMonthIdx = tomorrowLocal.getMonth();
      const tomDay = tomorrowLocal.getDate();
      const tomYm = `${tomYear}-${String(tomMonthIdx + 1).padStart(2, '0')}`;
      const daysInTomMonth = new Date(tomYear, tomMonthIdx + 1, 0).getDate();

      const dueTomorrow = charges.filter((chg) => {
        if (!chg || chg.active === false) return false;
        const amt = Number(chg.amount) || 0;
        const isMajor =
          amt >= 50 ||
          ['Logement', 'Assurances', 'Impôts & Taxes'].includes(chg.category);
        if (!isMajor) return false;
        if (chg.frequency === 'one_time' && chg.targetMonth && chg.targetMonth !== tomYm) return false;
        const billDay = Number(chg.billingDay);
        if (!Number.isInteger(billDay) || billDay < 1 || billDay > 31) return false;
        const effectiveBillDay = Math.min(billDay, daysInTomMonth);
        return tomDay === effectiveBillDay;
      });

      dueTomorrow.slice(0, 4).forEach((chg, cIdx) => {
        const amtText = `${round2(chg.amount).toFixed(2).replace('.', ',')} €`;
        reminders.push({
          id: 3000 + offset * 10 + cIdx,
          triggerAtMs,
          title: `Prélèvement demain : ${chg.name}`,
          body: `Montant prévu : ${amtText} (${chg.category || 'Charge fixe'})`,
          kind: 'charge',
          date: iso,
        });
      });
    }

    return reminders.slice(0, 30);
  }

  function parseTimeToMinutes(hhmm) {
    const m = String(hhmm || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function computeShiftDurationMinutes(startTime, endTime, breakMinutes = 0) {
    const sMin = parseTimeToMinutes(startTime);
    const eMin = parseTimeToMinutes(endTime);
    if (sMin === null || eMin === null) {
      return { rawMinutes: 0, breakMinutes: 0, workedMinutes: 0 };
    }
    const rawMinutes = eMin >= sMin ? eMin - sMin : (1440 - sMin) + eMin;
    const brk = Math.max(0, Math.min(rawMinutes, Math.round(Number(breakMinutes) || 0)));
    return {
      rawMinutes,
      breakMinutes: brk,
      workedMinutes: Math.max(0, rawMinutes - brk),
    };
  }

  function formatDurationHm(totalMinutes) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}`;
  }

  function computeWorkMonthSummary(workLogs, yearMonth) {
    const ym = /^\d{4}-\d{2}$/.test(String(yearMonth || ''))
      ? yearMonth
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const monthLogs = (Array.isArray(workLogs) ? workLogs : [])
      .filter((w) => w && typeof w.date === 'string' && w.date.startsWith(ym + '-'))
      .sort((a, b) => a.date.localeCompare(b.date));

    let totalWorkedMinutes = 0;
    let totalBreakMinutes = 0;
    let totalRawMinutes = 0;

    const enriched = monthLogs.map((entry) => {
      const dur = computeShiftDurationMinutes(entry.startTime, entry.endTime, entry.breakMinutes);
      totalRawMinutes += dur.rawMinutes;
      totalBreakMinutes += dur.breakMinutes;
      totalWorkedMinutes += dur.workedMinutes;
      return {
        ...entry,
        ...dur,
        workedLabel: formatDurationHm(dur.workedMinutes),
        breakLabel: formatDurationHm(dur.breakMinutes),
      };
    });

    return {
      yearMonth: ym,
      daysCount: enriched.length,
      days: enriched,
      totalRawMinutes,
      totalBreakMinutes,
      totalWorkedMinutes,
      totalWorkedHoursDecimal: round2(totalWorkedMinutes / 60),
      totalWorkedLabel: formatDurationHm(totalWorkedMinutes),
      totalBreakLabel: formatDurationHm(totalBreakMinutes),
    };
  }

  function addSavingsGoalDeposit(goal, { amount, date, note = '' } = {}) {
    if (!goal || typeof goal !== 'object') return null;
    const amt = round2(Math.max(0, Number(amount) || 0));
    if (amt <= 0) return null;
    if (!Array.isArray(goal.deposits)) goal.deposits = [];
    const safeDate =
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : toIsoDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const entry = {
      id: `gdep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      date: safeDate,
      amount: amt,
      note: typeof note === 'string' ? note.trim().slice(0, 80) : '',
    };
    goal.deposits.push(entry);
    goal.savedAmount = round2(goal.deposits.reduce((s, d) => s + (Number(d.amount) || 0), 0));
    return entry;
  }

  function removeSavingsGoalDeposit(goal, depositId) {
    if (!goal || !Array.isArray(goal.deposits)) return false;
    const before = goal.deposits.length;
    goal.deposits = goal.deposits.filter((d) => d && d.id !== depositId);
    goal.savedAmount = round2(goal.deposits.reduce((s, d) => s + (Number(d.amount) || 0), 0));
    return goal.deposits.length !== before;
  }

  function computeSavingsGoalsProgress(goals) {
    return (Array.isArray(goals) ? goals : []).map((g) => {
      const target = round2(Math.max(1, Number(g.targetAmount) || 1));
      const deposits = Array.isArray(g.deposits) ? g.deposits : [];
      const saved = deposits.length
        ? round2(deposits.reduce((s, d) => s + Math.max(0, Number(d.amount) || 0), 0))
        : round2(Math.max(0, Number(g.savedAmount) || 0));
      const pct = Math.min(100, Math.round((Math.min(saved, target) / target) * 100));
      const remainingEur = round2(Math.max(0, target - saved));
      const reached = remainingEur <= 0;
      return {
        ...g,
        targetAmount: target,
        savedAmount: saved,
        deposits,
        pct,
        remainingEur,
        reached,
      };
    });
  }

  const EVO_HABIT_CATEGORIES = [
    'Discipline',
    'Santé',
    'Sport',
    'Mental',
    'Habitudes',
    'Travail',
    'Finances',
    'Autre',
  ];

  const EVO_TRAIT_CATEGORIES = [
    'Discipline',
    'Santé',
    'Sport',
    'Caractère',
    'Habitudes',
    'Travail',
    'Finances',
    'Relations',
    'Autre',
  ];

  /**
   * Build the 30-day schedule grid and progress stats for a 30-day habit.
   * @param {object} habit
   * @param {string} todayIso YYYY-MM-DD
   */
  function buildHabit30DaysGrid(habit, todayIso) {
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const safeToday = isoRe.test(String(todayIso || '')) ? String(todayIso) : new Date().toISOString().slice(0, 10);
    const startDate = habit && isoRe.test(String(habit.startDate || '')) ? String(habit.startDate) : safeToday;
    const doneSet = new Set(Array.isArray(habit && habit.daysDone) ? habit.daysDone : []);
    const missedSet = new Set(
      Array.isArray(habit && habit.daysMissed) ? habit.daysMissed.filter((d) => !doneSet.has(d)) : []
    );
    const days = [];
    for (let i = 0; i < 30; i++) {
      const date = addDaysIso(startDate, i);
      const done = doneSet.has(date);
      const missed = !done && missedSet.has(date);
      const status = done ? 'done' : (missed ? 'missed' : 'none');
      days.push({
        dayIndex: i + 1,
        date,
        labelShort: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        status,
        done,
        missed,
        isToday: date === safeToday,
        isFuture: date > safeToday,
      });
    }
    const doneCount = days.filter((d) => d.done).length;
    const missedCount = days.filter((d) => d.missed).length;
    const pendingCount = 30 - doneCount - missedCount;
    const endDate = days[29].date;
    const todayInRange = safeToday >= startDate && safeToday <= endDate;
    const todayDone = todayInRange && doneSet.has(safeToday);
    const todayMissed = todayInRange && !todayDone && missedSet.has(safeToday);
    const todayStatus = todayDone ? 'done' : (todayMissed ? 'missed' : 'none');

    // Consecutive streak ending at today (if today done) or yesterday (if today pending), or latest checked day if cycle ended
    let streak = 0;
    let streakCursor = safeToday;
    if (safeToday > endDate) streakCursor = endDate;
    if (streakCursor >= startDate && !doneSet.has(streakCursor)) {
      streakCursor = addDaysIso(streakCursor, -1);
    }
    while (streakCursor >= startDate && doneSet.has(streakCursor)) {
      streak += 1;
      streakCursor = addDaysIso(streakCursor, -1);
    }

    return {
      startDate,
      endDate,
      days,
      doneCount,
      missedCount,
      pendingCount,
      pct: Math.round((doneCount / 30) * 100),
      streak,
      todayInRange,
      todayDone,
      todayMissed,
      todayStatus,
      completed: doneCount >= 30,
    };
  }

  /**
   * Set explicit status ('done' | 'missed' | 'none') for a specific YYYY-MM-DD inside a 30-day habit.
   */
  function setHabit30DayStatus(habit, isoDate, targetStatus) {
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!habit || !isoRe.test(String(isoDate || ''))) return { changed: false, status: 'none', done: false, missed: false };
    const startDate = isoRe.test(String(habit.startDate || '')) ? String(habit.startDate) : isoDate;
    const endDate = addDaysIso(startDate, 29);
    if (isoDate < startDate || isoDate > endDate) return { changed: false, status: 'none', done: false, missed: false };

    if (!Array.isArray(habit.daysDone)) habit.daysDone = [];
    if (!Array.isArray(habit.daysMissed)) habit.daysMissed = [];
    habit.daysDone = habit.daysDone.filter((d) => d !== isoDate);
    habit.daysMissed = habit.daysMissed.filter((d) => d !== isoDate);

    const safeStatus = targetStatus === 'done' || targetStatus === 'missed' ? targetStatus : 'none';
    if (safeStatus === 'done') {
      habit.daysDone.push(isoDate);
      habit.daysDone.sort();
    } else if (safeStatus === 'missed') {
      habit.daysMissed.push(isoDate);
      habit.daysMissed.sort();
    }
    return {
      changed: true,
      status: safeStatus,
      done: safeStatus === 'done',
      missed: safeStatus === 'missed',
    };
  }

  /**
   * Cycle a day's status inside a habit's 30-day schedule: none -> done -> missed -> none.
   */
  function toggleHabit30Day(habit, isoDate) {
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!habit || !isoRe.test(String(isoDate || ''))) return { changed: false, status: 'none', done: false, missed: false };
    const isDone = Array.isArray(habit.daysDone) && habit.daysDone.includes(isoDate);
    const isMissed = !isDone && Array.isArray(habit.daysMissed) && habit.daysMissed.includes(isoDate);
    const nextStatus = !isDone && !isMissed ? 'done' : (isDone ? 'missed' : 'none');
    return setHabit30DayStatus(habit, isoDate, nextStatus);
  }

  /**
   * Summarize self-knowledge traits across positive (green), improve (orange), negative (red).
   */
  function computeSelfTraitsSummary(traits) {
    const list = Array.isArray(traits) ? traits : [];
    let positiveCount = 0;
    let improveCount = 0;
    let negativeCount = 0;
    const catMap = new Map();

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const lvl = item.level === 'positive' || item.level === 'negative' ? item.level : 'improve';
      if (lvl === 'positive') positiveCount += 1;
      else if (lvl === 'negative') negativeCount += 1;
      else improveCount += 1;

      const cat = String(item.category || 'Autre').trim() || 'Autre';
      if (!catMap.has(cat)) {
        catMap.set(cat, { category: cat, total: 0, positiveCount: 0, improveCount: 0, negativeCount: 0 });
      }
      const entry = catMap.get(cat);
      entry.total += 1;
      if (lvl === 'positive') entry.positiveCount += 1;
      else if (lvl === 'negative') entry.negativeCount += 1;
      else entry.improveCount += 1;
    }

    return {
      total: positiveCount + improveCount + negativeCount,
      positiveCount,
      improveCount,
      negativeCount,
      byCategory: Array.from(catMap.values()).sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, 'fr')),
    };
  }

  return {
    MONTH_NAMES,
    EXPENSE_CATEGORIES,
    FIXED_CHARGE_CATEGORIES,
    round2,
    getCardMonthlyFee,
    getCardAnnualFee,
    getBankFees,
    getTotalCardFees,
    getSplitRatios,
    computeMonthSummary,
    computeYearSummary,
    computeGlobalSavings,
    getExchangeRate,
    convertToEur,
    computeSavingsPortfolio,
    formatOwnerLabel,
    buildAnnualSummaryCsv,
    buildExpensesCsv,
    detectCsvDelimiter,
    parseCsvRows,
    parseDateValue,
    parseAmountValue,
    detectBankCsvMapping,
    guessExpenseCategory,
    isInternalTransferLabel,
    extractCounterparty,
    guessOperationKind,
    guessIncomeTarget,
    computeTransactionHash,
    parseBankCsv,
    toIsoDate,
    addDaysIso,
    getWeekdayFromIso,
    isHabitScheduledOnDate,
    computeHabitStreak,
    doesTaskOccurOnDate,
    isTaskDoneOnDate,
    toggleTaskDoneOnDate,
    getTasksForDate,
    computeDayCalendarProgress,
    computeMonthCalendarStats,
    getFixedChargeMonthly,
    getFixedChargeAnnual,
    computeFixedChargesSummary,
    simulateSavingsGrowth,
    computeWorkTimeForPrice,
    computeDiscountPrice,
    computeFrenchSalarySummary,
    getVaultExpirationAlerts,
    buildUpcomingReminders,
    computeShiftDurationMinutes,
    formatDurationHm,
    computeWorkMonthSummary,
    addSavingsGoalDeposit,
    removeSavingsGoalDeposit,
    computeSavingsGoalsProgress,
    EVO_HABIT_CATEGORIES,
    EVO_TRAIT_CATEGORIES,
    buildHabit30DaysGrid,
    setHabit30DayStatus,
    toggleHabit30Day,
    computeSelfTraitsSummary,
  };
}));
