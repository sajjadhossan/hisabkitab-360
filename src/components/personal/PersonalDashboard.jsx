import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Wallet,
  TrendingDown,
  TrendingUp,
  PieChart as PieIcon,
  PlusCircle,
  Calendar,
  Trash2,
  Tag,
  Target,
  Home,
  ShoppingBag,
  Edit2,
  Users,
  Zap,
  Coins,
  ShoppingCart,
  FileSpreadsheet,
  Sparkles,
  Search,
  X
} from 'lucide-react';
import { FastSearchInput } from '../common/FastSearchInput';
import { DailyExpenseAddEditModal } from './DailyExpenseAddEditModal';
import { CashflowCalendarModal } from './CashflowCalendarModal';
import { FamilyBudgetAllocationModal } from './FamilyBudgetAllocationModal';
import { RecurringBillsManagerModal } from './RecurringBillsManagerModal';
import { SavingsGoalManagerModal } from './SavingsGoalManagerModal';
import { ZakatCalculatorModal } from './ZakatCalculatorModal';
import { BazaarShoppingListModal } from './BazaarShoppingListModal';
import RecycleBinModal from './RecycleBinModal';
import SmartExpenseExportModal from './SmartExpenseExportModal';
import SmartAITextImportModal from './SmartAITextImportModal';
import SmartGroceryFolderModal from './SmartGroceryFolderModal';
import PersonalMultiWalletModal from './PersonalMultiWalletModal';
import PersonalNetWorthModal from './PersonalNetWorthModal';
import { 
  getPersonalWallets, 
  getWalletTransfers, 
  computeLiveWalletBalances, 
  calculateBudgetBurnVelocity, 
  QUICK_MICRO_PRESETS 
} from '../../services/personalFinanceEngine';
import { showConfirmDialog, showPromptDialog } from '../../services/dialogService';
import { isPersonalExpenseTombstoned } from '../../services/cloudStateSyncService';
import { tryNormalizeDate } from '../../services/exportImportService';

export const PersonalDashboard = () => {
  const {
    personalExpenses,
    personalIncomes,
    personalSavings,
    personalEvents = [],
    personalDebts = [],
    addPersonalExpense,
    updatePersonalExpense,
    deletePersonalExpense,
    addPersonalIncome,
    setActiveTab,
    showToast,
    trashBin = [],
    t,
    lang
  } = useApp();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [modalType, setModalType] = useState('daily'); // 'daily' | 'family'
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [showRecycleBinModal, setShowRecycleBinModal] = useState(false);
  const [showSmartExportModal, setShowSmartExportModal] = useState(false);
  const [showAIImportModal, setShowAIImportModal] = useState(false);
  const [showGroceryModal, setShowGroceryModal] = useState(false);
  const [showMultiWalletModal, setShowMultiWalletModal] = useState(false);
  const [showNetWorthModal, setShowNetWorthModal] = useState(false);
  const [showLifetimeAnalyticsModal, setShowLifetimeAnalyticsModal] = useState(false);

  React.useEffect(() => {
    if (!showLifetimeAnalyticsModal) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setShowLifetimeAnalyticsModal(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showLifetimeAnalyticsModal]);
  const [walletRefreshKey, setWalletRefreshKey] = useState(0);
  const [showQuickIncomeModal, setShowQuickIncomeModal] = useState(false);
  const [quickIncomeForm, setQuickIncomeForm] = useState({
    amount: '',
    source: 'মাসিক বেতন / পেশাগত আয়',
    date: new Date().toISOString().split('T')[0],
    note: ''
  });

  const handleSaveQuickIncome = (e) => {
    e.preventDefault();
    const amt = Number(quickIncomeForm.amount);
    if (!amt || amt <= 0) {
      if (showToast) showToast(lang === 'bn' ? 'সঠিক আয়ের পরিমাণ লিখুন' : 'Enter a valid amount', 'warning');
      return;
    }
    if (typeof addPersonalIncome === 'function') {
      addPersonalIncome({
        amount: amt,
        source: quickIncomeForm.source || 'মাসিক আয়',
        date: quickIncomeForm.date || new Date().toISOString().split('T')[0],
        category: 'salary',
        note: quickIncomeForm.note || ''
      });
      if (showToast) showToast(lang === 'bn' ? `৳${amt.toLocaleString()} টাকা মাসিক আয় সফলভাবে যোগ হয়েছে!` : `BDT ${amt.toLocaleString()} income added!`, 'success');
      setShowQuickIncomeModal(false);
      setQuickIncomeForm({
        amount: '',
        source: 'মাসিক বেতন / পেশাগত আয়',
        date: new Date().toISOString().split('T')[0],
        note: ''
      });
    }
  };

  // Category 7 Modals
  const [showCashflowModal, setShowCashflowModal] = useState(false);
  const [showFamilyBudgetModal, setShowFamilyBudgetModal] = useState(false);
  const [showRecurringBillsModal, setShowRecurringBillsModal] = useState(false);
  const [showSavingsGoalModal, setShowSavingsGoalModal] = useState(false);
  const [showZakatModal, setShowZakatModal] = useState(false);
  const [showShoppingListModal, setShowShoppingListModal] = useState(false);

  // ----------------------------------------------------
  // 📅 TIME FRAME INTELLIGENCE & SCOPED METRICS
  // ----------------------------------------------------
  const now = useMemo(() => new Date(), []);
  const toYMD = (d) => d.toISOString().split('T')[0];
  const pad = (n) => String(n).padStart(2, '0');

  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth();
  const thisMonthPrefix = `${thisYear}-${pad(thisMonth + 1)}`;
  const lastMonthDate = useMemo(() => new Date(thisYear, thisMonth - 1, 1), [thisYear, thisMonth]);
  const lastMonthPrefix = `${lastMonthDate.getFullYear()}-${pad(lastMonthDate.getMonth() + 1)}`;
  const thisYearPrefix = String(thisYear);

  // Active Non-Trashed Expenses Set (Excludes any item moved to Recycle Bin or Tombstoned)
  const activeTrashIdSet = useMemo(() => {
    const s = new Set();
    (trashBin || []).forEach(t => {
      if (t.id) s.add(String(t.id));
      if (t.trashId) s.add(String(t.trashId));
    });
    return s;
  }, [trashBin]);

  const activePersonalExpenses = useMemo(() => {
    return (personalExpenses || []).filter(e => {
      if (!e || !e.id) return false;
      const strId = String(e.id);
      if (activeTrashIdSet.has(strId)) return false;
      if (isPersonalExpenseTombstoned(strId)) return false;
      return true;
    });
  }, [personalExpenses, activeTrashIdSet]);

  // Available unique months from dataset
  const availableMonths = useMemo(() => {
    const set = new Set();
    activePersonalExpenses.forEach(e => {
      if (e.date && e.date.length >= 7) set.add(e.date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [activePersonalExpenses]);

  const getMonthNameBengali = (yyyyMm) => {
    if (!yyyyMm) return '';
    const parts = yyyyMm.split('-');
    if (parts.length !== 2) return yyyyMm;
    const monthNum = parseInt(parts[1], 10);
    const monthsBn = [
      'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
      'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
    ];
    return `${monthsBn[monthNum - 1] || parts[1]} ${parts[0]}`;
  };

  // Strictly Scoped Metrics
  const thisMonthExpenseList = useMemo(() => {
    return activePersonalExpenses.filter(e => (e.date || '').startsWith(thisMonthPrefix));
  }, [activePersonalExpenses, thisMonthPrefix]);

  const thisMonthTotalExpense = useMemo(() => {
    return thisMonthExpenseList.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [thisMonthExpenseList]);

  const thisMonthDailyTotal = useMemo(() => {
    return thisMonthExpenseList.filter(e => e.type === 'daily').reduce((s, e) => s + (Number(e.amount) || 0), 0);
  }, [thisMonthExpenseList]);

  const thisMonthFamilyTotal = useMemo(() => {
    return thisMonthExpenseList.filter(e => e.type === 'family').reduce((s, e) => s + (Number(e.amount) || 0), 0);
  }, [thisMonthExpenseList]);

  const lastMonthExpenseList = useMemo(() => {
    return activePersonalExpenses.filter(e => (e.date || '').startsWith(lastMonthPrefix));
  }, [activePersonalExpenses, lastMonthPrefix]);

  const lastMonthTotalExpense = useMemo(() => {
    return lastMonthExpenseList.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [lastMonthExpenseList]);

  const thisYearExpenseList = useMemo(() => {
    return activePersonalExpenses.filter(e => (e.date || '').startsWith(thisYearPrefix));
  }, [activePersonalExpenses, thisYearPrefix]);

  const thisYearTotalExpense = useMemo(() => {
    return thisYearExpenseList.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [thisYearExpenseList]);

  // Income metrics
  const thisMonthIncome = useMemo(() => {
    return personalIncomes
      .filter(i => (i.date || '').startsWith(thisMonthPrefix))
      .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [personalIncomes, thisMonthPrefix]);

  const totalAllTimeIncome = useMemo(() => {
    return personalIncomes.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [personalIncomes]);

  const totalAllTimeExpense = useMemo(() => {
    return activePersonalExpenses.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [activePersonalExpenses]);
  const totalExpense = totalAllTimeExpense;

  const lifetimeExpenseMeta = useMemo(() => {
    let dailySum = 0;
    let familySum = 0;
    let datedSum = 0;
    const validDates = [];
    const monthMap = {};
    activePersonalExpenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      if (e.type === 'family') familySum += amt;
      else dailySum += amt;
      const dStr = tryNormalizeDate(e.date);
      if (dStr) {
        validDates.push(dStr);
        datedSum += amt;
        const mKey = dStr.slice(0, 7);
        if (!monthMap[mKey]) {
          monthMap[mKey] = { monthKey: mKey, total: 0, count: 0 };
        }
        monthMap[mKey].total += amt;
        monthMap[mKey].count += 1;
      }
    });
    validDates.sort();
    const monthlyBreakdown = Object.values(monthMap).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    const maxMonthTotal = monthlyBreakdown.reduce((m, r) => Math.max(m, r.total), 0);
    const monthlyAverage = monthlyBreakdown.length > 0
      ? Math.round(datedSum / monthlyBreakdown.length)
      : 0;
    const peakMonth = monthlyBreakdown.reduce(
      (best, curr) => (!best || curr.total > best.total ? curr : best),
      null
    );
    return {
      dailySum,
      familySum,
      count: activePersonalExpenses.length,
      minDate: validDates[0] || '',
      maxDate: validDates[validDates.length - 1] || '',
      monthlyBreakdown,
      maxMonthTotal,
      monthlyAverage,
      peakMonth
    };
  }, [activePersonalExpenses]);

  const thisMonthNetBalance = thisMonthIncome - thisMonthTotalExpense;
  const totalAllTimeNetBalance = totalAllTimeIncome - totalAllTimeExpense;

  // ----------------------------------------------------
  // ⚡ DOMAIN 1: WALLET, NET-WORTH & VELOCITY METRICS
  // ----------------------------------------------------
  const personalWalletsData = useMemo(() => {
    const rawWallets = getPersonalWallets();
    const rawTransfers = getWalletTransfers();
    const balances = computeLiveWalletBalances(personalIncomes, activePersonalExpenses, rawTransfers);
    return { wallets: rawWallets, balances, transfers: rawTransfers };
  }, [personalIncomes, activePersonalExpenses, walletRefreshKey]);

  const budgetVelocityData = useMemo(() => {
    // Standard monthly target budget (falls back to this month's income or total expense baseline)
    const baselineBudget = thisMonthIncome > 0 ? thisMonthIncome : Math.max(10000, thisMonthTotalExpense * 1.2);
    return calculateBudgetBurnVelocity(thisMonthExpenseList, baselineBudget, now);
  }, [thisMonthExpenseList, thisMonthIncome, thisMonthTotalExpense, now]);

  const personalNetWorthMetrics = useMemo(() => {
    const balances = personalWalletsData.balances || {};
    const cash = balances['wallet_cash'] || 0;
    const bank = (balances['wallet_bank'] || 0) + (balances['wallet_card'] || 0) + (balances['wallet_bkash'] || 0) + (balances['wallet_nagad'] || 0);
    const savings = (personalSavings || []).reduce((s, item) => s + (Number(item.currentAmount || item.amount) || 0), 0);
    
    // Calculate debts
    let debtReceivable = 0;
    let debtPayable = 0;
    (personalDebts || []).forEach(d => {
      const remaining = Number(d.amount || 0) - Number(d.paidAmount || 0);
      if (remaining > 0) {
        if (d.type === 'give' || d.type === 'receivable') {
          debtReceivable += remaining;
        } else {
          debtPayable += remaining;
        }
      }
    });

    return { cash, bank, savings, debtReceivable, debtPayable };
  }, [personalWalletsData.balances, personalSavings, personalDebts]);

  const handleQuickMicroExpense = (preset) => {
    if (typeof addPersonalExpense !== 'function') return;
    const nowIso = new Date().toISOString();
    const todayStr = toYMD(now);
    
    addPersonalExpense({
      title: preset.title,
      item: preset.title,
      amount: preset.amount,
      category: preset.category || 'daily',
      type: 'daily',
      date: todayStr,
      time: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
      paymentMethod: 'wallet_cash',
      walletId: 'wallet_cash',
      note: '১-ট্যাপ কুইক এন্ট্রি (Micro-Expense)',
      createdAt: nowIso
    });

    if (showToast) {
      showToast(
        lang === 'bn' 
          ? `⚡ ${preset.icon} ${preset.title} (৳${preset.amount}) খরচ ক্যাশ থেকে যুক্ত হয়েছে!` 
          : `⚡ Added ${preset.title} (৳${preset.amount}) to Cash!`, 
        'success'
      );
    }
  };

  const familySharePercent = thisMonthTotalExpense > 0
    ? Math.round((thisMonthFamilyTotal / thisMonthTotalExpense) * 100)
    : (totalAllTimeExpense > 0 ? Math.round((activePersonalExpenses.filter(e => e.type === 'family').reduce((s, e) => s + (Number(e.amount) || 0), 0) / totalAllTimeExpense) * 100) : 0);

  // 🕒 Multi-Timeframe Personal Expense Intelligence (Today, This Month, Last Month - with imported records)
  const timeframeExpenses = useMemo(() => {
    const todayStr = toYMD(now);
    const todayList = activePersonalExpenses.filter(e => (e.date || '').startsWith(todayStr));
    const todayTotal = todayList.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    // 7-day breakdown
    const bnDayNames = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
    const past7Days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dStr = toYMD(d);
      const dayList = activePersonalExpenses.filter(e => (e.date || '').startsWith(dStr));
      const total = dayList.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      let label = bnDayNames[d.getDay()];
      if (i === 0) label = lang === 'bn' ? 'আজ' : 'Today';
      else if (i === 1) label = lang === 'bn' ? 'গতকাল' : 'Yesterday';
      past7Days.push({ date: dStr, label, total, count: dayList.length });
    }

    const lastMonthName = lastMonthDate.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'long', year: 'numeric' });

    return {
      todayTotal,
      todayCount: todayList.length,
      thisMonthTotal: thisMonthTotalExpense,
      thisMonthCount: thisMonthExpenseList.length,
      lastMonthTotal: lastMonthTotalExpense,
      lastMonthCount: lastMonthExpenseList.length,
      lastMonthName,
      past7Days
    };
  }, [activePersonalExpenses, lang, now, lastMonthDate, thisMonthTotalExpense, thisMonthExpenseList.length, lastMonthTotalExpense, lastMonthExpenseList.length]);

  // ----------------------------------------------------
  // 🔍 TABLE TIMEFRAME FILTER & CONCURRENT SEARCH STATE
  // ----------------------------------------------------
  const [tableTimeframe, setTableTimeframe] = useState('this_month'); // 'this_month' | 'last_month' | 'today' | 'week' | 'custom_month' | 'year' | 'all'
  const [customSelectedMonth, setCustomSelectedMonth] = useState(() => availableMonths[0] || thisMonthPrefix);
  const [tableSearchQuery, setTableSearchQuery] = useState('');

  const filteredTableExpenses = useMemo(() => {
    const todayStr = toYMD(now);
    const d7 = new Date(now);
    d7.setDate(now.getDate() - 7);
    const weekAgoStr = toYMD(d7);
    const bnToEn = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
    const q = (tableSearchQuery || '').normalize('NFC').toLowerCase().trim();
    const qDigits = q.replace(/[০-৯]/g, ch => bnToEn[ch] || ch);

    return activePersonalExpenses.filter(e => {
      const d = tryNormalizeDate(e.date) || e.date || '';
      let matchesTime = true;
      if (tableTimeframe === 'today') matchesTime = d.startsWith(todayStr);
      else if (tableTimeframe === 'week') matchesTime = d >= weekAgoStr && d <= todayStr;
      else if (tableTimeframe === 'this_month') matchesTime = d.startsWith(thisMonthPrefix);
      else if (tableTimeframe === 'last_month') matchesTime = d.startsWith(lastMonthPrefix);
      else if (tableTimeframe === 'custom_month') matchesTime = customSelectedMonth ? d.startsWith(customSelectedMonth) : true;
      else if (tableTimeframe === 'year') matchesTime = d.startsWith(thisYearPrefix);

      if (!matchesTime) return false;

      if (!q) return true;
      const itemTitle = String(e.item || e.title || '').normalize('NFC').toLowerCase();
      const cat = String(e.category || '').normalize('NFC').toLowerCase();
      const folder = String(e.folder || '').normalize('NFC').toLowerCase();
      const note = String(e.note || '').normalize('NFC').toLowerCase();
      const amt = String(e.amount || '');
      return itemTitle.includes(q) || cat.includes(q) || folder.includes(q) || note.includes(q) || amt.includes(qDigits);
    });
  }, [activePersonalExpenses, tableTimeframe, customSelectedMonth, tableSearchQuery, now, thisMonthPrefix, lastMonthPrefix, thisYearPrefix]);

  const tableFilterTotalAmount = useMemo(() => {
    return filteredTableExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  }, [filteredTableExpenses]);

  // Quick Rename Handler
  const handleQuickRename = async (expense) => {
    const cur = expense.item || expense.title || '';
    const next = await showPromptDialog({
      title: lang === 'bn' ? 'খরচের বিবরণ পরিবর্তন' : 'Rename Expense',
      message: lang === 'bn' ? 'আইটেম বা খরচের নতুন নাম লিখুন:' : 'Enter new item name:',
      defaultValue: cur,
      placeholder: lang === 'bn' ? 'যেমন: চাল, ডাল, মাছ...' : 'Item name...'
    });
    if (next && next.trim() && next.trim() !== cur) {
      updatePersonalExpense(expense.id, {
        item: next.trim(),
        title: next.trim()
      });
    }
  };

  // Category breakdown for chart (Memoized)
  const categories = useMemo(() => [
    { key: 'bazaar', label: t.personal.expenseCategories.bazaar, color: '#10b981' },
    { key: 'rent', label: t.personal.expenseCategories.rent, color: '#6366f1' },
    { key: 'utility', label: t.personal.expenseCategories.utility, color: '#f59e0b' },
    { key: 'medical', label: t.personal.expenseCategories.medical, color: '#ec4899' },
    { key: 'education', label: t.personal.expenseCategories.education, color: '#8b5cf6' },
    { key: 'transport', label: t.personal.expenseCategories.transport, color: '#06b6d4' },
    { key: 'snacks', label: t.personal.expenseCategories.snacks, color: '#f97316' },
    { key: 'internet', label: t.personal.expenseCategories.internet, color: '#14b8a6' },
    { key: 'shopping', label: t.personal.expenseCategories.shopping, color: '#a855f7' },
    { key: 'other', label: t.personal.expenseCategories.other, color: '#64748b' }
  ], [t]);

  const categoryTotals = useMemo(() => {
    return categories.map(cat => {
      const total = activePersonalExpenses
        .filter(e => e.category === cat.key)
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      return { ...cat, total };
    }).filter(c => c.total > 0);
  }, [categories, activePersonalExpenses]);

  const handleOpenModal = (type) => {
    setEditingExpense(null);
    setModalType(type);
    setShowAddModal(true);
  };

  const handleEditExpense = (expense) => {
    setEditingExpense(expense);
    setModalType(expense.type || 'daily');
    setShowAddModal(true);
  };

  return (
    <div className="animate-fade-in">
      {/* Action Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
            {lang === 'bn' ? 'ব্যক্তিগত ও পারিবারিক আর্থিক ড্যাশবোর্ড' : 'Personal & Household Finance Dashboard'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {lang === 'bn' ? 'দৈনন্দিন কেনাকাটা, পারিবারিক ইউটিলিটি বিল ও ব্যক্তিগত সঞ্চয় ট্র্যাকার' : 'Track daily spending, household recurring bills, and savings targets'}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', minWidth: '280px' }}>
          <button className="btn btn-primary" onClick={() => handleOpenModal('daily')} style={{ width: '100%', justifyContent: 'center', whiteSpace: 'nowrap', padding: '10px 14px' }}>
            <ShoppingBag size={16} />
            <span>{t.personal.addDailyExpense}</span>
          </button>
          <button className="btn btn-secondary" onClick={() => handleOpenModal('family')} style={{ width: '100%', justifyContent: 'center', whiteSpace: 'nowrap', padding: '10px 14px' }}>
            <Home size={16} />
            <span>{t.personal.addFamilyExpense}</span>
          </button>
        </div>
      </div>

      {/* 🚀 Mobile / Desktop Slidable Smart Personal Suite Bar */}
      <div
        className="personal-suite-slidable-bar"
        style={{
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.01))',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '10px 12px',
          marginBottom: '1.5rem',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.15)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', padding: '0 4px' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', letterSpacing: '0.02em' }}>
            <span>⚡ স্মার্ট পার্সোনাল স্যুট (স্ক্রল/স্লাইড করুন):</span>
          </span>
          <span style={{ fontSize: '0.68rem', color: '#0ea5e9', fontWeight: '700' }}>
            {lang === 'bn' ? '👉 ডানে স্লাইড করুন' : '👉 Slide right'}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            paddingBottom: '4px',
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {/* 0. Multi-Wallet Cashless Manager */}
          <button
            onClick={() => setShowMultiWalletModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(6, 182, 212, 0.15))',
              color: '#34d399',
              border: '1.5px solid rgba(16, 185, 129, 0.4)',
              fontSize: '0.82rem',
              fontWeight: '800',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.2)'
            }}
          >
            <Wallet size={15} />
            <span>{lang === 'bn' ? '💳 মাল্টি-ওয়ালেট লেজার' : '💳 Multi-Wallet Ledger'}</span>
          </button>

          {/* 0.1 Net-Worth Solvency */}
          <button
            onClick={() => setShowNetWorthModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(234, 88, 12, 0.15))',
              color: '#fbbf24',
              border: '1.5px solid rgba(245, 158, 11, 0.4)',
              fontSize: '0.82rem',
              fontWeight: '800',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(245, 158, 11, 0.2)'
            }}
          >
            <Coins size={15} />
            <span>{lang === 'bn' ? '⚖️ নিট সম্পদ ও সচ্ছলতা' : '⚖️ Net-Worth Solvency'}</span>
          </button>

          {/* 1. Trash (রিসাইকেল বিন) */}
          <button
            onClick={() => setShowRecycleBinModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#ef4444',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Trash2 size={15} />
            <span>{lang === 'bn' ? 'ট্র্যাশ (রিসাইকেল)' : 'Trash Bin'}</span>
            {trashBin.length > 0 && (
              <span style={{ backgroundColor: '#ef4444', color: '#ffffff', fontSize: '0.68rem', fontWeight: '800', borderRadius: '10px', padding: '1px 6px', marginLeft: '2px' }}>
                {trashBin.length}
              </span>
            )}
          </button>

          {/* 2. Smart Export */}
          <button
            onClick={() => setShowSmartExportModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(99, 102, 241, 0.12)',
              color: '#818cf8',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <FileSpreadsheet size={15} />
            <span>{lang === 'bn' ? 'স্মার্ট এক্সপোর্ট' : 'Smart Export'}</span>
          </button>

          {/* 3. AI Text Export */}
          <button
            onClick={() => setShowSmartExportModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.12), rgba(99, 102, 241, 0.12))',
              color: '#38bdf8',
              border: '1px solid rgba(14, 165, 233, 0.35)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Sparkles size={15} />
            <span>{lang === 'bn' ? 'AI টেক্সট এক্সপোর্ট' : 'AI Text Export'}</span>
          </button>

          {/* 4. AI Text Import */}
          <button
            onClick={() => setShowAIImportModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15), rgba(6, 182, 212, 0.15))',
              color: '#34d399',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Sparkles size={15} />
            <span>{lang === 'bn' ? '⚡ AI টেক্সট ইমপোর্ট' : '⚡ AI Text Import'}</span>
          </button>

          {/* Smart Grocery Folders & Price Memory */}
          <button
            onClick={() => setShowGroceryModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(16, 185, 129, 0.15))',
              color: '#60a5fa',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.2)'
            }}
          >
            <ShoppingCart size={15} />
            <span>{lang === 'bn' ? '🛒 বাজার ও দর মেমোরি' : '🛒 Grocery & Price Memory'}</span>
          </button>

          {/* 5. Cash Flow */}
          <button
            onClick={() => setShowCashflowModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(6, 182, 212, 0.1)',
              color: '#06b6d4',
              border: '1px solid rgba(6, 182, 212, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <TrendingUp size={15} />
            <span>{lang === 'bn' ? 'ক্যাশ ফ্লো (Cash Flow)' : 'Cash Flow'}</span>
          </button>

          {/* 6. Calendar */}
          <button
            onClick={() => setShowCashflowModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(59, 130, 246, 0.1)',
              color: '#60a5fa',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Calendar size={15} />
            <span>{lang === 'bn' ? 'ক্যালেন্ডার ও দিনলিপি' : 'Calendar'}</span>
          </button>

          {/* 7. Paribarik Budget */}
          <button
            onClick={() => setShowFamilyBudgetModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(139, 92, 246, 0.1)',
              color: '#a78bfa',
              border: '1px solid rgba(139, 92, 246, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Users size={15} />
            <span>{lang === 'bn' ? 'পারিবারিক বাজেট' : 'Family Budget'}</span>
          </button>

          {/* 8. Sonchoy */}
          <button
            onClick={() => setShowSavingsGoalModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Target size={15} />
            <span>{lang === 'bn' ? 'সঞ্চয় ও সেভিংস লক্ষ্য' : 'Savings Goals'}</span>
          </button>

          {/* 9. Zakat Calculation */}
          <button
            onClick={() => setShowZakatModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(236, 72, 153, 0.1)',
              color: '#f472b6',
              border: '1px solid rgba(236, 72, 153, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Coins size={15} />
            <span>{lang === 'bn' ? 'যাকাত ক্যালকুলেটর' : 'Zakat Calculator'}</span>
          </button>

          {/* 10. Recurring Bills */}
          <button
            onClick={() => setShowRecurringBillsModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(245, 158, 11, 0.1)',
              color: '#fbbf24',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Zap size={15} />
            <span>{lang === 'bn' ? 'রিকারিং বিল' : 'Recurring Bills'}</span>
          </button>

          {/* 11. Shopping List */}
          <button
            onClick={() => setShowShoppingListModal(true)}
            style={{
              flex: '0 0 auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#34d399',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <ShoppingCart size={15} />
            <span>{lang === 'bn' ? 'বাজারের ফর্দ' : 'Shopping List'}</span>
          </button>
        </div>
      </div>

      {/* 💳 DOMAIN 1: Multi-Wallet Cashless Strip */}
      <div
        className="glass-card"
        style={{
          padding: '12px 14px',
          borderRadius: '16px',
          marginBottom: '1rem',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.7), rgba(30, 41, 59, 0.6))',
          border: '1.5px solid rgba(16, 185, 129, 0.3)',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={16} />
            </div>
            <div>
              <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#f1f5f9' }}>
                {lang === 'bn' ? 'মাল্টি-ওয়ালেট ক্যাশলেস লেজার' : 'Multi-Wallet Cashless Balances'}
              </span>
              <span style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>
                {lang === 'bn' ? 'ক্যাশ, বিকাশ, নগদ ও ব্যাংকের রিয়েল-টাইম ব্যালেন্স' : 'Real-time multi-account tracking'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMultiWalletModal(true)}
            style={{
              padding: '4px 10px',
              borderRadius: '8px',
              background: 'rgba(16, 185, 129, 0.2)',
              color: '#34d399',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              fontSize: '0.72rem',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            {lang === 'bn' ? '⚙️ ওয়ালেট ট্রান্সফার ও ব্যালেন্স' : '⚙️ Manage & Transfer'}
          </button>
        </div>

        {/* Wallet Pill List */}
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
          {personalWalletsData.wallets.map((w) => {
            const bal = (personalWalletsData.balances && personalWalletsData.balances[w.id]) || 0;
            return (
              <div
                key={w.id}
                style={{
                  flex: '1 0 110px',
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '10px',
                  padding: '8px 10px',
                  minWidth: '105px'
                }}
              >
                <div style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>{w.icon}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.name}</span>
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: '800', color: bal >= 0 ? '#34d399' : '#f87171', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                  ৳{bal.toLocaleString('en-IN')}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ⚡ DOMAIN 1: Quick 1-Tap Micro-Expense Pad */}
      <div
        className="glass-card"
        style={{
          padding: '12px 14px',
          borderRadius: '16px',
          marginBottom: '1rem',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(234, 88, 12, 0.05))',
          border: '1.5px solid rgba(245, 158, 11, 0.3)',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.15)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '1rem' }}>⚡</span>
            <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#fbbf24' }}>
              {lang === 'bn' ? '১-ট্যাপ দ্রুত খরচ এন্ট্রি (Micro-Expense Pad):' : '1-Tap Micro-Expense Pad:'}
            </span>
          </div>
          <span style={{ fontSize: '0.66rem', color: '#94a3b8' }}>
            {lang === 'bn' ? 'ক্যাশ থেকে সরাসরি যুক্ত হয়' : 'Auto-deducts from cash'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '3px', scrollbarWidth: 'none' }}>
          {QUICK_MICRO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleQuickMicroExpense(preset)}
              className="press-scale"
              style={{
                flex: '0 0 auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '10px',
                background: 'rgba(15, 23, 42, 0.9)',
                color: '#f8fafc',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                fontSize: '0.76rem',
                fontWeight: '700',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <span>{preset.icon}</span>
              <span>{preset.title}</span>
              <span style={{ color: '#fbbf24', fontWeight: '900', background: 'rgba(245, 158, 11, 0.15)', padding: '1px 5px', borderRadius: '6px' }}>
                ৳{preset.amount}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 🚀 DOMAIN 1: Smart AI Budget Velocity & Runaway Predictor */}
      <div
        className="glass-card"
        style={{
          padding: '14px 16px',
          borderRadius: '16px',
          marginBottom: '1.25rem',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(168, 85, 247, 0.08))',
          border: '1.5px solid rgba(99, 102, 241, 0.35)',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.15)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.25)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={16} />
            </div>
            <div>
              <span style={{ fontSize: '0.84rem', fontWeight: '800', color: '#e0e7ff' }}>
                {lang === 'bn' ? 'স্মার্ট এআই বাজেট ভেলোসিটি ও পূর্বাভাস (Velocity Predictor)' : 'Smart AI Budget Velocity & Forecast'}
              </span>
              <span style={{ fontSize: '0.68rem', color: '#a5b4fc', display: 'block' }}>
                {lang === 'bn' 
                  ? `মাসের বাকি ${budgetVelocityData.remainingDaysInMonth} দিন এই গতিতে চললে মাস শেষে আনুমানিক খরচ হবে ৳${Math.round(budgetVelocityData.projectedMonthEndExpense).toLocaleString('en-IN')}`
                  : `At current burn rate, projected month end is BDT ${Math.round(budgetVelocityData.projectedMonthEndExpense).toLocaleString()}`}
              </span>
            </div>
          </div>
          <span 
            style={{ 
              padding: '3px 8px', 
              borderRadius: '6px', 
              fontSize: '0.7rem', 
              fontWeight: '800',
              background: budgetVelocityData.riskLevel === 'critical' ? 'rgba(239, 68, 68, 0.2)' : budgetVelocityData.riskLevel === 'warning' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.2)',
              color: budgetVelocityData.riskLevel === 'critical' ? '#f87171' : budgetVelocityData.riskLevel === 'warning' ? '#fbbf24' : '#34d399',
              border: `1px solid ${budgetVelocityData.riskLevel === 'critical' ? 'rgba(239, 68, 68, 0.4)' : budgetVelocityData.riskLevel === 'warning' ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.4)'}`
            }}
          >
            {budgetVelocityData.riskLevel === 'critical' ? '⚠️ অতিমাত্রায় বেশি খরচ' : budgetVelocityData.riskLevel === 'warning' ? '⚡ সতর্ক খরচ সীমা' : '✅ স্বাভাবিক নিয়ন্ত্রণ'}
          </span>
        </div>

        {/* 4 Velocity Stat Badges */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
          <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '8px 10px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>দৈনিক বর্তমান বার্ন-রেট</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#f8fafc', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
              ৳{Math.round(budgetVelocityData.dailyBurnRate).toLocaleString('en-IN')}/দিন
            </div>
          </div>
          <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '8px 10px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>বাকি দিনের অনুমোদিত বার্ন</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#38bdf8', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
              ৳{Math.round(budgetVelocityData.suggestedDailyBurn).toLocaleString('en-IN')}/দিন
            </div>
          </div>
          <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '8px 10px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>বাকি দিন টিকে থাকার রানওয়ে</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: budgetVelocityData.runwayDaysRemaining < 10 ? '#f87171' : '#34d399', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
              {budgetVelocityData.runwayDaysRemaining} দিন
            </div>
          </div>
          <div style={{ background: 'rgba(15, 23, 42, 0.7)', borderRadius: '10px', padding: '8px 10px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>বাজেট ব্যবহার শতাংশ</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: budgetVelocityData.budgetUtilizationPct > 100 ? '#f87171' : '#fbbf24', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
              {budgetVelocityData.budgetUtilizationPct}%
            </div>
          </div>
        </div>
      </div>

      {/* 💎 Lifetime Total Expense Hero Highlight Card */}
      <div
        className="glass-card glow-card"
        onClick={() => setShowLifetimeAnalyticsModal(true)}
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-label={lang === 'bn' ? `লাইফটাইম মোট খরচ ${totalAllTimeExpense} টাকা — মাসিক গড় ও চার্ট দেখতে চাপুন` : `Lifetime Total Expense ${totalAllTimeExpense} — View monthly analytics`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setShowLifetimeAnalyticsModal(true);
          }
        }}
        style={{
          padding: '18px 20px',
          borderRadius: '18px',
          marginBottom: '1.1rem',
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.14), rgba(139, 92, 246, 0.12))',
          border: '1.5px solid rgba(239, 68, 68, 0.4)',
          boxShadow: '0 8px 24px rgba(239, 68, 68, 0.12)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          cursor: 'pointer'
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 240px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 10px',
                borderRadius: '9999px',
                background: 'rgba(239, 68, 68, 0.18)',
                color: '#f87171',
                fontSize: '0.74rem',
                fontWeight: '800',
                border: '1px solid rgba(239, 68, 68, 0.35)'
              }}
            >
              💎 {lang === 'bn' ? 'লাইফটাইম মোট খরচ (সর্বমোট অল-টাইম)' : 'Lifetime Total Expense (All-Time)'}
            </span>
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: '800',
                color: '#38bdf8',
                background: 'rgba(14, 165, 233, 0.14)',
                padding: '3px 9px',
                borderRadius: '9999px',
                border: '1px solid rgba(14, 165, 233, 0.3)'
              }}
            >
              {lifetimeExpenseMeta.count} {lang === 'bn' ? 'টি ট্রানজেকশন' : 'Transactions'}
            </span>
          </div>

          <div
            style={{
              fontSize: 'clamp(1.85rem, 4.8vw, 2.65rem)',
              fontWeight: '900',
              color: '#f87171',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.15,
              letterSpacing: '-0.5px',
              wordBreak: 'break-word'
            }}
          >
            ৳{totalAllTimeExpense.toLocaleString('en-IN')}
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {lifetimeExpenseMeta.minDate && (
              <span>
                📅 {lang === 'bn' ? 'সময়কাল:' : 'Span:'} <strong style={{ color: 'var(--text-main)' }}>{lifetimeExpenseMeta.minDate}</strong> {lang === 'bn' ? 'থেকে' : 'to'} <strong style={{ color: 'var(--text-main)' }}>{lifetimeExpenseMeta.maxDate}</strong>
              </span>
            )}
            <span>
              • {lang === 'bn' ? 'দৈনিক:' : 'Daily:'} <strong style={{ color: '#0ea5e9' }}>৳{lifetimeExpenseMeta.dailySum.toLocaleString('en-IN')}</strong>
            </span>
            <span>
              • {lang === 'bn' ? 'পারিবারিক:' : 'Family:'} <strong style={{ color: '#f59e0b' }}>৳{lifetimeExpenseMeta.familySum.toLocaleString('en-IN')}</strong>
            </span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            background: 'rgba(15, 23, 42, 0.35)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '10px 14px',
            minWidth: '185px',
            flex: '0 1 auto'
          }}
        >
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>
            {lang === 'bn' ? 'লাইফটাইম মোট আয়' : 'Lifetime Total Income'}
          </div>
          <div style={{ fontSize: '1.18rem', fontWeight: '900', color: '#10b981', fontFamily: 'var(--font-mono)' }}>
            ৳{totalAllTimeIncome.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: '800', color: totalAllTimeNetBalance >= 0 ? '#34d399' : '#f87171' }}>
            {lang === 'bn' ? 'সর্বমোট নিট ব্যালেন্স:' : 'All-Time Net:'} ৳{totalAllTimeNetBalance.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#38bdf8', marginTop: '2px' }}>
            📊 {lang === 'bn' ? 'মাসিক গড় ও চার্ট দেখুন →' : 'View Monthly Chart →'}
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="stats-grid">
        {/* Card 1: Current Month Expenses */}
        <div className="glass-card stat-card glow-card" style={{ border: '1.5px solid rgba(14, 165, 233, 0.35)' }}>
          <div className="stat-icon" style={{ background: 'rgba(14, 165, 233, 0.15)', color: '#0ea5e9' }}>
            <TrendingDown size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ color: '#0ea5e9' }}>{lang === 'bn' ? 'চলতি মাসের মোট খরচ' : 'This Month Expense'}</h3>
            <div className="stat-value" style={{ color: '#0ea5e9' }}>৳{thisMonthTotalExpense.toLocaleString()}</div>
            <div className="stat-trend" style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
              ৳{thisMonthDailyTotal.toLocaleString()} {lang === 'bn' ? 'দৈনিক' : 'Daily'} + ৳{thisMonthFamilyTotal.toLocaleString()} {lang === 'bn' ? 'পারিবারিক' : 'Family'}
            </div>
          </div>
        </div>

        {/* Card 2: Last Month Expenses (Pre-imported Month) */}
        <div className="glass-card stat-card glow-card" style={{ border: '1.5px solid rgba(245, 158, 11, 0.35)' }}>
          <div className="stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
            <Calendar size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ color: '#f59e0b' }}>{lang === 'bn' ? `গত মাসের খরচ (${timeframeExpenses.lastMonthName})` : 'Last Month Expense'}</h3>
            <div className="stat-value" style={{ color: '#f59e0b' }}>৳{lastMonthTotalExpense.toLocaleString()}</div>
            <div className="stat-trend" style={{ color: '#f59e0b', fontSize: '0.74rem' }}>
              {lastMonthExpenseList.length} {lang === 'bn' ? 'টি এন্ট্রি (এক্সেল/পিডিএফ ইমপোর্ট)' : 'items (imported)'}
            </div>
          </div>
        </div>

        {/* Card 3: This Year Total Expense */}
        <div className="glass-card stat-card glow-card" style={{ border: '1.5px solid rgba(139, 92, 246, 0.35)' }}>
          <div className="stat-icon" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
            <Home size={24} />
          </div>
          <div className="stat-info">
            <h3 style={{ color: '#8b5cf6' }}>{lang === 'bn' ? `এই বছরের খরচ (${thisYear})` : 'This Year Expense'}</h3>
            <div className="stat-value" style={{ color: '#8b5cf6' }}>৳{thisYearTotalExpense.toLocaleString()}</div>
            <div className="stat-trend" style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
              {lang === 'bn' ? 'সর্বমোট অল-টাইম:' : 'All-time:'} ৳{totalAllTimeExpense.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Card 4: Current Month Income & Net Balance */}
        <div className="glass-card stat-card glow-card" style={{ border: '1.5px solid rgba(16, 185, 129, 0.35)', position: 'relative' }}>
          <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            <Wallet size={24} />
          </div>
          <div className="stat-info" style={{ width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '6px' }}>
              <h3 style={{ color: '#10b981', margin: 0 }}>{lang === 'bn' ? 'চলতি মাসের আয় ও ব্যালেন্স' : 'This Month Income & Net'}</h3>
              <button
                type="button"
                onClick={() => setShowQuickIncomeModal(true)}
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                  flexShrink: 0
                }}
              >
                <PlusCircle size={12} />
                <span>{lang === 'bn' ? '+ আয় যোগ' : '+ Income'}</span>
              </button>
            </div>
            <div className="stat-value" style={{ color: '#10b981', marginTop: '4px' }}>৳{thisMonthIncome.toLocaleString()}</div>
            <div className="stat-trend" style={{ color: thisMonthNetBalance >= 0 ? '#10b981' : '#ef4444', fontSize: '0.74rem', fontWeight: '700' }}>
              {lang === 'bn' ? 'নিট ব্যালেন্স:' : 'Net:'} ৳{thisMonthNetBalance.toLocaleString()} {thisMonthNetBalance >= 0 ? '(উদ্বৃত্ত)' : '(ঘাটতি)'}
            </div>
          </div>
        </div>
      </div>

      {/* 🕒 সময়কালভিত্তিক ব্যক্তিগত ও পারিবারিক খরচের তুলনা (Timeframe Comparison) */}
      <div
        className="glass-card"
        style={{
          padding: '16px',
          borderRadius: '16px',
          marginBottom: '1.5rem',
          background: 'var(--bg-card)',
          border: '1.5px solid rgba(6, 182, 212, 0.25)',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.05)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>🕒</span>
              <span>{lang === 'bn' ? 'সময়কালভিত্তিক খরচের বিস্তারিত বিবরণ' : 'Timeframe Expense Comparison'}</span>
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {lang === 'bn'
                ? 'আজকের খরচ, চলতি মাসের হিসাব এবং আগের মাসের ইমপোর্টকৃত মোট ব্যয়ের পরিসংখ্যান'
                : "Today's spending, current month total, and previous month imported records"}
            </p>
          </div>
        </div>

        {/* 3 Metric Comparison Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '14px' }}>
          {/* Card 1: Today */}
          <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#10b981' }}>
                🟢 {lang === 'bn' ? 'আজকের খরচ (Today)' : 'Today'}
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{timeframeExpenses.todayCount} {lang === 'bn' ? 'টি' : 'items'}</span>
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: '900', color: '#10b981', fontFamily: 'var(--font-mono)' }}>
              ৳{timeframeExpenses.todayTotal.toLocaleString('en-IN')}
            </div>
          </div>

          {/* Card 2: This Month */}
          <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#0ea5e9' }}>
                📆 {lang === 'bn' ? 'চলতি মাসের মোট খরচ' : 'This Month'}
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{timeframeExpenses.thisMonthCount} {lang === 'bn' ? 'টি' : 'items'}</span>
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: '900', color: '#0ea5e9', fontFamily: 'var(--font-mono)' }}>
              ৳{timeframeExpenses.thisMonthTotal.toLocaleString('en-IN')}
            </div>
          </div>

          {/* Card 3: Last Month (Pre-imported Month) */}
          <div style={{ background: 'var(--bg-main)', border: '1.5px solid rgba(245, 158, 11, 0.4)', borderRadius: '12px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#f59e0b' }}>
                📂 {lang === 'bn' ? `গত মাস (${timeframeExpenses.lastMonthName})` : 'Last Month'}
              </span>
              <span style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: '700' }}>
                {timeframeExpenses.lastMonthCount} {lang === 'bn' ? 'টি (ইমপোর্টকৃত)' : 'imported'}
              </span>
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: '900', color: '#f59e0b', fontFamily: 'var(--font-mono)' }}>
              ৳{timeframeExpenses.lastMonthTotal.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {lang === 'bn' ? 'পিডিএফ থেকে ইমপোর্টকৃত খরচসমূহ অন্তর্ভুক্ত' : 'Includes imported PDF records'}
            </div>
          </div>
        </div>

        {/* 7-Day Day-by-Day Strip */}
        <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '10px 12px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '8px' }}>
            {lang === 'bn' ? '📊 বিগত ৭ দিনের দিনভিত্তিক খরচ:' : 'Past 7 Days Daily Breakdown:'}
          </div>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', scrollbarWidth: 'none' }}>
            {timeframeExpenses.past7Days.map((d) => (
              <div
                key={d.date}
                style={{
                  flex: '1 0 90px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>{d.label}</div>
                <div style={{ fontSize: '0.82rem', fontWeight: '900', color: d.total > 0 ? '#ef4444' : 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  ৳{(Number(d?.total) || 0).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Grid: Charts & Savings Goals */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
        
        {/* Category Breakdown Progress */}
        <div className="glass-card">
          <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PieIcon size={18} style={{ color: 'var(--personal-primary)' }} />
            <span>{lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী খরচের বিবরণ' : 'Expense Breakdown by Category'}</span>
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(() => {
              const catTotalSum = categoryTotals.reduce((s, c) => s + c.total, 0) || totalExpense || 1;
              return categoryTotals.map((item) => {
              const pct = catTotalSum > 0 ? Math.round((item.total / catTotalSum) * 100) : 0;
              return (
                <div key={item.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color }} />
                      {item.label}
                    </span>
                    <span style={{ fontWeight: '600', fontFamily: 'var(--font-mono)' }}>
                      ৳{(Number(item?.total) || 0).toLocaleString()} ({pct}%)
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: item.color, borderRadius: '4px', transition: 'width 0.4s ease' }} />
                  </div>
                </div>
              );
              });
            })()}
          </div>
        </div>

        {/* Savings Goals */}
        <div className="glass-card">
          <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Target size={18} style={{ color: '#06b6d4' }} />
            <span>{t.personal.savingsGoal}</span>
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {personalSavings.map((goal) => {
              const progress = Math.min(100, Math.round((goal.saved / goal.target) * 100));
              return (
                <div key={goal.id} style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontWeight: '600', fontSize: '0.875rem' }}>{goal.title}</span>
                    <span className="badge" style={{ background: `${goal.color}25`, color: goal.color }}>
                      {progress}%
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    <span>{t.personal.saved}: ৳{(Number(goal?.saved) || 0).toLocaleString()}</span>
                    <span>{t.personal.target}: ৳{(Number(goal?.target) || 0).toLocaleString()}</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${progress}%`, height: '100%', background: goal.color, borderRadius: '4px' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Personal Transactions Table */}
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0 }}>
              {lang === 'bn' ? 'ব্যক্তিগত ও পারিবারিক খরচের তালিকা (সময়কাল ফিল্টার সহ)' : 'Personal & Family Expenses (Filtered)'}
            </h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {lang === 'bn' ? 'নির্বাচিত ফিল্টারে মোট এন্ট্রি:' : 'Filtered Entries:'} <strong style={{ color: '#0ea5e9' }}>{filteredTableExpenses.length}</strong> {lang === 'bn' ? 'টি' : ''} | {lang === 'bn' ? 'মোট:' : 'Total:'} <strong style={{ color: '#ef4444' }}>৳{tableFilterTotalAmount.toLocaleString('en-IN')}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowAllEntries(!showAllEntries)}
            style={{
              padding: '5px 12px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)',
              fontSize: '0.76rem',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            {showAllEntries
              ? (lang === 'bn' ? 'সংক্ষিপ্ত দেখুন (১০টি)' : 'Show 10')
              : (lang === 'bn' ? `সবগুলো দেখুন (${filteredTableExpenses.length}টি)` : `Show All (${filteredTableExpenses.length})`)}
          </button>
        </div>

        {/* 📅 Comprehensive Timeframe Filter Bar (Side-by-side period & month selection) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '1rem',
            padding: '10px 14px',
            background: 'rgba(255, 255, 255, 0.03)',
            borderRadius: '14px',
            border: '1px solid var(--border-color)'
          }}
        >
          {/* Left: Scrollable Period Filter Pills */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              overflowX: 'auto',
              flex: '1 1 320px',
              paddingBottom: '2px',
              scrollbarWidth: 'none',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            <span style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0, marginRight: '4px' }}>
              <Calendar size={14} style={{ color: '#0ea5e9' }} /> {lang === 'bn' ? 'ফিল্টার:' : 'Filter:'}
            </span>

            {[
              { id: 'today', label: lang === 'bn' ? 'আজ' : 'Today' },
              { id: 'week', label: lang === 'bn' ? 'এই সপ্তাহ' : 'This Week' },
              { id: 'this_month', label: lang === 'bn' ? 'চলতি মাস' : 'This Month' },
              { id: 'last_month', label: lang === 'bn' ? 'গত মাস' : 'Last Month' },
              { id: 'year', label: lang === 'bn' ? `এই বছর (${thisYear})` : 'This Year' },
              { id: 'all', label: lang === 'bn' ? 'সকল লেনদেন' : 'All Time' }
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTableTimeframe(f.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: tableTimeframe === f.id ? '#0284c7' : 'rgba(255, 255, 255, 0.06)',
                  color: tableTimeframe === f.id ? '#ffffff' : 'var(--text-muted)',
                  fontWeight: tableTimeframe === f.id ? '800' : '600',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  transition: 'all 0.15s ease'
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Right: Specific Month Selector (Side-by-side) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <select
              value={tableTimeframe === 'custom_month' ? customSelectedMonth : ''}
              onChange={(e) => {
                if (e.target.value) {
                  setCustomSelectedMonth(e.target.value);
                  setTableTimeframe('custom_month');
                }
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: tableTimeframe === 'custom_month' ? '#0284c7' : 'var(--bg-secondary)',
                color: '#ffffff',
                border: '1px solid var(--border-color)',
                fontSize: '0.78rem',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="" style={{ backgroundColor: '#1e2230' }}>
                {lang === 'bn' ? '📅 নির্দিষ্ট মাস নির্বাচন...' : 'Select month...'}
              </option>
              {availableMonths.map(m => (
                <option key={m} value={m} style={{ backgroundColor: '#1e2230' }}>
                  {getMonthNameBengali(m)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ⚡ High-Performance Concurrent Search Bar */}
        <div style={{ marginBottom: '14px', position: 'relative' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-dim)',
              pointerEvents: 'none'
            }}
          />
          <input
            type="text"
            className="input-field"
            value={tableSearchQuery}
            onChange={(e) => setTableSearchQuery(e.target.value)}
            placeholder={lang === 'bn' ? '⚡ খরচের নাম, পণ্য, ক্যাটাগরি বা নোট লিখে নিমেষেই খুঁজুন...' : 'Search expense name, category, folder or note...'}
            style={{
              width: '100%',
              paddingLeft: '38px',
              paddingRight: tableSearchQuery ? '36px' : '14px',
              borderRadius: '10px',
              fontSize: '0.85rem',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)',
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
            }}
          />
          {tableSearchQuery && (
            <button
              type="button"
              onClick={() => setTableSearchQuery('')}
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'rgba(255, 255, 255, 0.1)',
                border: 'none',
                color: 'var(--text-muted)',
                borderRadius: '50%',
                width: '20px',
                height: '20px',
                fontSize: '11px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              ✕
            </button>
          )}
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.date}</th>
                <th>{t.category}</th>
                <th>{lang === 'bn' ? 'আইটেম / কী কিনছি' : 'Item Description'}</th>
                <th>{lang === 'bn' ? 'ধরন' : 'Type'}</th>
                <th style={{ textAlign: 'right' }}>{t.amount}</th>
                <th style={{ textAlign: 'center' }}>{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTableExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                    {lang === 'bn' ? 'নির্বাচিত সময়কালে কোনো খরচের তথ্য পাওয়া যায়নি।' : 'No expenses found in selected timeframe.'}
                  </td>
                </tr>
              ) : (
                (showAllEntries ? filteredTableExpenses : filteredTableExpenses.slice(0, 10)).map((exp) => (
                <tr key={exp.id}>
                  <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    <Calendar size={13} style={{ display: 'inline', marginRight: '4px' }} />
                    {exp.date}
                  </td>
                  <td>
                    <span className="badge" style={{ background: 'rgba(255, 255, 255, 0.08)', color: 'var(--text-main)' }}>
                      <Tag size={12} />
                      {t.personal.expenseCategories[exp.category] || (exp.category && exp.category !== 'other' ? exp.category : (exp.type === 'family' ? (exp.folder || 'পারিবারিক খরচ') : (exp.folder || 'দৈনন্দিন বাজার')))}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: '600', color: 'var(--text-main)' }}>{exp.item || exp.title}</div>
                    {exp.quantity !== null && exp.quantity !== undefined && exp.quantity !== '' && (
                      <div style={{ fontSize: '0.75rem', color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', fontWeight: '600' }}>
                        <span>⚖️ {exp.quantity} {exp.unit}</span>
                      </div>
                    )}
                    {exp.note && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{exp.note}</div>}
                  </td>
                  <td>
                    <span className={`badge ${exp.type === 'family' ? 'badge-warning' : 'badge-mode'}`}>
                      {exp.type === 'family' ? (lang === 'bn' ? 'পারিবারিক' : 'Family') : (lang === 'bn' ? 'দৈনন্দিন' : 'Daily')}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: '700', fontFamily: 'var(--font-mono)', color: '#ef4444' }}>
                    -৳{(Number(exp?.amount) || 0).toLocaleString()}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <button
                        className="btn-icon"
                        onClick={() => handleQuickRename(exp)}
                        title={lang === 'bn' ? 'রিনেম / নাম পরিবর্তন' : 'Rename Expense'}
                        style={{ color: '#06b6d4', padding: '4px' }}
                      >
                        <span style={{ fontSize: '13px' }}>🏷️</span>
                      </button>
                      <button
                        className="btn-icon"
                        onClick={() => handleEditExpense(exp)}
                        title={lang === 'bn' ? 'সম্পাদনা / রি-এডিট' : 'Edit Expense'}
                        style={{ color: '#10b981', padding: '4px' }}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        className="btn-icon"
                        onClick={async () => {
                          const ok = await showConfirmDialog({
                            title: lang === 'bn' ? 'খরচ মুছে ফেলার নিশ্চিতকরণ' : 'Confirm Delete',
                            message: lang === 'bn' ? `আপনি কি "${exp.item || exp.title || 'এই খরচ'}" মুছে ফেলতে চান?` : 'Delete this expense?',
                            subMessage: lang === 'bn' ? `পরিমাণ: ৳${Number(exp.amount || 0).toLocaleString()} • এটি মুছে ফেললে ড্যাশবোর্ড মোট হিসাব থেকে বাদ পড়বে।` : `Amount: ৳${exp.amount || 0}`,
                            confirmText: lang === 'bn' ? 'মুছে ফেলুন' : 'Delete',
                            cancelText: lang === 'bn' ? 'বাতিল' : 'Cancel',
                            type: 'danger'
                          });
                          if (ok) {
                            deletePersonalExpense(exp.id);
                          }
                        }}
                        title={t.delete}
                        style={{ color: '#ef4444', padding: '4px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {/* Unified Add Expense Modal (Identical to DailyExpenses.jsx) */}
      <DailyExpenseAddEditModal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        initialType={modalType}
      />

      {/* Cashflow Calendar Modal (Item 62) */}
      <CashflowCalendarModal
        isOpen={showCashflowModal}
        onClose={() => setShowCashflowModal(false)}
      />

      {/* Family Budget Allocation Modal (Item 63) */}
      <FamilyBudgetAllocationModal
        isOpen={showFamilyBudgetModal}
        onClose={() => setShowFamilyBudgetModal(false)}
      />

      {/* Recurring Bills Manager Modal (Item 64) */}
      <RecurringBillsManagerModal
        isOpen={showRecurringBillsModal}
        onClose={() => setShowRecurringBillsModal(false)}
      />

      {/* Savings Goal Manager Modal (Item 65) */}
      <SavingsGoalManagerModal
        isOpen={showSavingsGoalModal}
        onClose={() => setShowSavingsGoalModal(false)}
      />

      {/* Zakat & Sadaqah Calculator Modal (Item 68) */}
      <ZakatCalculatorModal
        isOpen={showZakatModal}
        onClose={() => setShowZakatModal(false)}
      />

      {/* Bazaar Shopping List Modal (Item 61) */}
      <BazaarShoppingListModal
        isOpen={showShoppingListModal}
        onClose={() => setShowShoppingListModal(false)}
        onOpenExpenseModal={() => handleOpenModal('daily')}
      />

      {/* Recycle Bin Modal */}
      <RecycleBinModal
        isOpen={showRecycleBinModal}
        onClose={() => setShowRecycleBinModal(false)}
      />

      {/* Smart Expense Export Modal */}
      <SmartExpenseExportModal
        isOpen={showSmartExportModal}
        onClose={() => setShowSmartExportModal(false)}
      />

      {/* Smart AI Text Import Modal */}
      <SmartAITextImportModal
        isOpen={showAIImportModal}
        onClose={() => setShowAIImportModal(false)}
        defaultType="daily"
      />

      {/* Smart Grocery Folders & Price Memory Modal */}
      <SmartGroceryFolderModal
        isOpen={showGroceryModal}
        onClose={() => setShowGroceryModal(false)}
      />

      {/* 💳 DOMAIN 1: Multi-Wallet Cashless Manager Modal */}
      <PersonalMultiWalletModal
        isOpen={showMultiWalletModal}
        onClose={() => setShowMultiWalletModal(false)}
        incomes={personalIncomes}
        expenses={activePersonalExpenses}
        onWalletsChanged={() => setWalletRefreshKey(k => k + 1)}
      />

      {/* ⚖️ DOMAIN 1: Personal Net-Worth Solvency Modal */}
      <PersonalNetWorthModal
        isOpen={showNetWorthModal}
        onClose={() => setShowNetWorthModal(false)}
        liquidCash={personalNetWorthMetrics.cash}
        bankBalances={personalNetWorthMetrics.bank}
        savingsDeposit={personalNetWorthMetrics.savings}
        personalDebtsReceivable={personalNetWorthMetrics.debtReceivable}
        personalDebtsPayable={personalNetWorthMetrics.debtPayable}
        loansPayable={0}
      />

      {/* 💵 Quick Monthly Income Entry Modal (Requirement 12) */}
      {showQuickIncomeModal && (
        <div className="modal-overlay" style={{ zIndex: 1200, backdropFilter: 'blur(8px)', background: 'rgba(0, 0, 0, 0.75)' }}>
          <div
            className="modal-content animate-fade-in"
            style={{
              maxWidth: '440px',
              width: '92%',
              padding: '1.25rem',
              borderRadius: '20px',
              background: 'var(--bg-card)',
              border: '1.5px solid rgba(16, 185, 129, 0.4)',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Wallet size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-main)' }}>
                    {lang === 'bn' ? 'মাসিক আয় যোগ করুন' : 'Add Monthly Income'}
                  </h3>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {lang === 'bn' ? 'বেতন, ব্যবসা বা অন্য কোনো উৎসের আয় সংরক্ষণ করুন' : 'Record salary, profits or other revenue'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowQuickIncomeModal(false)}
                style={{ borderRadius: '50%' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveQuickIncome} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '4px', display: 'block' }}>
                  {lang === 'bn' ? 'আয়ের পরিমাণ (টাকা) *' : 'Income Amount (BDT) *'}
                </label>
                <input
                  type="number"
                  required
                  autoFocus
                  placeholder="যেমন: 20000"
                  className="input-field"
                  value={quickIncomeForm.amount}
                  onChange={(e) => setQuickIncomeForm({ ...quickIncomeForm, amount: e.target.value })}
                  style={{ width: '100%', borderRadius: '10px', fontSize: '1.1rem', fontWeight: '800', color: '#10b981', fontFamily: 'var(--font-mono)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '4px', display: 'block' }}>
                  {lang === 'bn' ? 'আয়ের উৎস / বিবরণ' : 'Income Source / Title'}
                </label>
                <input
                  type="text"
                  placeholder="যেমন: মাসিক বেতন / বাড়ি ভাড়া / টিউশন"
                  className="input-field"
                  value={quickIncomeForm.source}
                  onChange={(e) => setQuickIncomeForm({ ...quickIncomeForm, source: e.target.value })}
                  style={{ width: '100%', borderRadius: '10px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '4px', display: 'block' }}>
                  {lang === 'bn' ? 'আয়ের তারিখ' : 'Date'}
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={quickIncomeForm.date}
                  onChange={(e) => setQuickIncomeForm({ ...quickIncomeForm, date: e.target.value })}
                  style={{ width: '100%', borderRadius: '10px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowQuickIncomeModal(false)}
                  style={{ flex: 1, padding: '10px', borderRadius: '10px' }}
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="btn press-scale"
                  style={{
                    flex: 2,
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: '800',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)'
                  }}
                >
                  {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Income'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 📊 Lifetime Monthly Breakdown & Average Analytics Modal */}
      {showLifetimeAnalyticsModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifetime-analytics-title"
          style={{
            zIndex: 9999,
            paddingTop: 'max(16px, env(safe-area-inset-top))',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(16px, env(safe-area-inset-left))',
            paddingRight: 'max(16px, env(safe-area-inset-right))'
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowLifetimeAnalyticsModal(false); }}
        >
          <div
            className="modal-content animate-slide-up"
            style={{
              maxWidth: '640px',
              width: '100%',
              maxHeight: 'calc(100dvh - max(32px, calc(env(safe-area-inset-top, 0px) + env(safe-area-inset-bottom, 0px) + 16px)))',
              overflowY: 'auto',
              padding: '18px 20px',
              borderRadius: '18px',
              background: 'var(--bg-card)',
              border: '1.5px solid rgba(139, 92, 246, 0.45)',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '14px', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
              <div style={{ minWidth: 0 }}>
                <h3 id="lifetime-analytics-title" style={{ margin: 0, fontSize: '1.08rem', fontWeight: '800', color: 'var(--text-main)' }}>
                  📊 {lang === 'bn' ? 'লাইফটাইম খরচের মাসভিত্তিক বিশ্লেষণ' : 'Lifetime Monthly Expense Analytics'}
                </h3>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {lang === 'bn' ? 'পুরনো মাস থেকে বর্তমান মাস পর্যন্ত তুলনামূলক চিত্র ও মাসিক গড়' : 'Chronological month-by-month comparison & average'}
                </div>
              </div>
              <button
                type="button"
                className="btn-icon"
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                onClick={() => setShowLifetimeAnalyticsModal(false)}
                style={{ borderRadius: '50%', minWidth: '44px', minHeight: '44px', flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Summary KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '16px' }}>
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '10px 12px' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>{lang === 'bn' ? 'মাসিক গড় খরচ' : 'Monthly Average'}</div>
                <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#38bdf8', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  ৳{lifetimeExpenseMeta.monthlyAverage.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '10px 12px' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>{lang === 'bn' ? 'সক্রিয় মাস সংখ্যা' : 'Active Months'}</div>
                <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#a78bfa', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  {lifetimeExpenseMeta.monthlyBreakdown.length} {lang === 'bn' ? 'মাস' : 'Months'}
                </div>
              </div>
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '10px 12px' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>{lang === 'bn' ? 'সর্বোচ্চ খরচের মাস' : 'Peak Month'}</div>
                <div style={{ fontSize: '0.92rem', fontWeight: '900', color: '#f87171', marginTop: '2px' }}>
                  {lifetimeExpenseMeta.peakMonth ? getMonthNameBengali(lifetimeExpenseMeta.peakMonth.monthKey) : '—'}
                </div>
                {lifetimeExpenseMeta.peakMonth && (
                  <div style={{ fontSize: '0.74rem', color: '#f87171', fontFamily: 'var(--font-mono)', fontWeight: '700' }}>
                    ৳{lifetimeExpenseMeta.peakMonth.total.toLocaleString('en-IN')}
                  </div>
                )}
              </div>
            </div>

            {/* Monthly Bar Chart */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {lifetimeExpenseMeta.monthlyBreakdown.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  {lang === 'bn' ? 'এখনো কোনো তারিখের খরচ রেকর্ড করা হয়নি।' : 'No dated expense records found.'}
                </div>
              ) : (
                lifetimeExpenseMeta.monthlyBreakdown.map((m, idx) => {
                  const pct = lifetimeExpenseMeta.maxMonthTotal > 0
                    ? Math.max(4, Math.round((m.total / lifetimeExpenseMeta.maxMonthTotal) * 100))
                    : 0;
                  return (
                    <div key={m.monthKey} style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-main)' }}>
                          {idx + 1}. {getMonthNameBengali(m.monthKey)} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600' }}>({m.count}টি)</span>
                        </span>
                        <span style={{ fontSize: '0.92rem', fontWeight: '900', color: '#f87171', fontFamily: 'var(--font-mono)' }}>
                          ৳{m.total.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div style={{ width: '100%', height: '8px', borderRadius: '9999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            borderRadius: '9999px',
                            background: 'linear-gradient(90deg, #8b5cf6, #ef4444)',
                            transition: 'width 0.35s ease'
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
