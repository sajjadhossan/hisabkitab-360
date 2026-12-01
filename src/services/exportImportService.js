import * as XLSX from 'xlsx';
import { printHtmlContent } from './printService';
import { downloadNativeFile } from './nativeAppService';

export const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const BANGLA_MONTH_NAMES = {
  '01': 'জানুয়ারি',
  '02': 'ফেব্রুয়ারি',
  '03': 'মার্চ',
  '04': 'এপ্রিল',
  '05': 'মে',
  '06': 'জুন',
  '07': 'জুলাই',
  '08': 'আগস্ট',
  '09': 'সেপ্টেম্বর',
  '10': 'অক্টোবর',
  '11': 'নভেম্বর',
  '12': 'ডিসেম্বর'
};

export const formatBanglaMonthYear = (monthKey) => {
  if (!monthKey || typeof monthKey !== 'string') return '';
  if (monthKey.toLowerCase() === 'unknown') return 'তারিখবিহীন';
  const bnToEn = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
  const normalized = monthKey.replace(/[০-৯]/g, d => bnToEn[d] || d);
  const parts = normalized.split('-');
  if (parts.length < 2) return monthKey;
  const year = parts[0];
  const month = parts[1].padStart(2, '0');
  const bnMonth = BANGLA_MONTH_NAMES[month] || month;
  const bnDigits = { '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪', '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯' };
  const bnYear = String(year).replace(/[0-9]/g, d => bnDigits[d] || d);
  return `${bnMonth} ${bnYear}`;
};

// ----------------------------------------------------
// 1. EXCEL EXPORT HELPERS
// ----------------------------------------------------

export const exportToExcel = async (data, sheetName = 'Sheet1', fileName = 'Export.xlsx') => {
  try {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    // 1. Native Android APK Direct Spooler/Download Bridge
    if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.downloadBase64File === 'function') {
      try {
        const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'base64' });
        window.AndroidFileBridge.downloadBase64File(
          wbout,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileName
        );
        return true;
      } catch (bridgeErr) {
        console.warn('[Excel Export] AndroidFileBridge failed, falling back to Blob download:', bridgeErr);
      }
    }

    // 2. High-reliability Blob download via nativeAppService (works in modern Web, Chrome, Edge, Safari, Electron, Capacitor)
    try {
      const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const downloaded = await downloadNativeFile(
        blob,
        fileName,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      if (downloaded) return true;
    } catch (blobErr) {
      console.warn('[Excel Export] Blob download failed, attempting XLSX.writeFile:', blobErr);
    }

    // 3. Direct XLSX.writeFile
    try {
      XLSX.writeFile(workbook, fileName);
      return true;
    } catch (writeErr) {
      console.warn('[Excel Export] XLSX.writeFile failed, trying UTF-8 CSV fallback:', writeErr);
    }

    // 4. Universal Fallback: UTF-8 BOM CSV (Guaranteed readable by Excel on Windows/Mac with proper Bengali text)
    const csvData = XLSX.utils.sheet_to_csv(worksheet);
    const csvBlob = new Blob(['\uFEFF' + csvData], { type: 'text/csv;charset=utf-8;' });
    const csvFileName = fileName.replace(/\.xlsx$/i, '.csv');
    return await downloadNativeFile(csvBlob, csvFileName, 'text/csv;charset=utf-8;');
  } catch (error) {
    console.error('Excel Export Error:', error);
    // Emergency plain CSV fallback
    try {
      if (Array.isArray(data) && data.length > 0) {
        const headers = Object.keys(data[0]);
        const rows = data.map(row => headers.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(','));
        const rawCsv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
        const fallbackBlob = new Blob([rawCsv], { type: 'text/csv;charset=utf-8;' });
        return await downloadNativeFile(fallbackBlob, fileName.replace(/\.xlsx$/i, '.csv'), 'text/csv;charset=utf-8;');
      }
    } catch (e) {
      console.error('Critical Export Fallback Error:', e);
    }
    throw error;
  }
};

export const exportMultiSheetToExcel = async (sheets = [], fileName = 'Full_Export.xlsx') => {
  try {
    const workbook = XLSX.utils.book_new();
    sheets.forEach(({ data, sheetName }) => {
      const worksheet = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName || 'Sheet');
    });

    if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.downloadBase64File === 'function') {
      try {
        const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'base64' });
        window.AndroidFileBridge.downloadBase64File(
          wbout,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileName
        );
        return true;
      } catch (bridgeErr) {
        console.warn('[MultiSheet Export] AndroidFileBridge failed:', bridgeErr);
      }
    }

    try {
      const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const downloaded = await downloadNativeFile(
        blob,
        fileName,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      if (downloaded) return true;
    } catch (blobErr) {
      console.warn('[MultiSheet Export] Blob download failed, trying XLSX.writeFile:', blobErr);
    }

    try {
      XLSX.writeFile(workbook, fileName);
      return true;
    } catch (writeErr) {
      console.warn('[MultiSheet Export] XLSX.writeFile failed:', writeErr);
    }

    // Fallback: download first sheet as UTF-8 BOM CSV
    if (sheets.length > 0 && Array.isArray(sheets[0].data)) {
      const firstSheet = XLSX.utils.json_to_sheet(sheets[0].data);
      const csvData = XLSX.utils.sheet_to_csv(firstSheet);
      const csvBlob = new Blob(['\uFEFF' + csvData], { type: 'text/csv;charset=utf-8;' });
      return await downloadNativeFile(csvBlob, fileName.replace(/\.xlsx$/i, '.csv'), 'text/csv;charset=utf-8;');
    }
    return false;
  } catch (error) {
    console.error('MultiSheet Excel Export Error:', error);
    throw error;
  }
};

export const exportFamilyExpensesExcel = (expenses, lang = 'bn') => {
  const formattedData = expenses.map((exp, idx) => ({
    [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
    [lang === 'bn' ? 'তারিখ' : 'Date']: exp.date || '',
    [lang === 'bn' ? 'ফোল্ডার / খাত' : 'Folder']: exp.folder || exp.category || '',
    [lang === 'bn' ? 'বাজারের আইটেম / খরচ (তেল, চাল, ডাল)' : 'Item Description']: exp.item || exp.title || '',
    [lang === 'bn' ? 'পরিবারের সদস্য (কার খরচ)' : 'Member / Spent By']: exp.member || exp.person || exp.spentBy || 'পরিবার',
    [lang === 'bn' ? 'পরিমাণ' : 'Quantity']: exp.quantity !== null && exp.quantity !== undefined ? exp.quantity : '',
    [lang === 'bn' ? 'পরিমাপের একক' : 'Unit']: exp.unit || '',
    [lang === 'bn' ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT)']: Number(exp.amount) || 0,
    [lang === 'bn' ? 'ইভেন্ট / অনুষ্ঠান' : 'Event']: exp.eventName || '',
    [lang === 'bn' ? 'নোট / মেমো' : 'Notes']: exp.note || ''
  }));

  const fileName = `Family_Expenses_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportToExcel(formattedData, lang === 'bn' ? 'পারিবারিক বিস্তারিত খরচ' : 'Family Expenses', fileName);
};

export const exportDailyExpensesExcel = (expenses, lang = 'bn') => {
  const formattedData = expenses.map((exp, idx) => ({
    [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
    [lang === 'bn' ? 'তারিখ' : 'Date']: exp.date || '',
    [lang === 'bn' ? 'ক্যাটাগরি' : 'Category']: exp.category || '',
    [lang === 'bn' ? 'খরচের আইটেম / বিবরণ' : 'Item Description']: exp.item || exp.title || '',
    [lang === 'bn' ? 'সদস্য / ব্যক্তি' : 'Person']: exp.member || exp.person || 'ব্যক্তিগত',
    [lang === 'bn' ? 'পরিমাণ' : 'Quantity']: exp.quantity !== null && exp.quantity !== undefined ? exp.quantity : '',
    [lang === 'bn' ? 'একক' : 'Unit']: exp.unit || '',
    [lang === 'bn' ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT)']: Number(exp.amount) || 0,
    [lang === 'bn' ? 'ইভেন্ট' : 'Event']: exp.eventName || '',
    [lang === 'bn' ? 'নোট' : 'Notes']: exp.note || ''
  }));

  const fileName = `Daily_Expenses_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportToExcel(formattedData, lang === 'bn' ? 'দৈনিক খরচ' : 'Daily Expenses', fileName);
};

export const exportBusinessProductsExcel = (products, lang = 'bn') => {
  const formattedData = products.map((prod, idx) => {
    const stockQty = Number(prod.stock) || 0;
    const costPrice = Number(prod.costPrice) || 0;
    const sellPrice = Number(prod.sellingPrice) || 0;
    const damagedQty = Number(prod.damagedQuantity || prod.damagedStock) || 0;

    return {
      [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
      [lang === 'bn' ? 'বারকোড / SKU' : 'Barcode / SKU']: prod.barcode || prod.sku || '',
      [lang === 'bn' ? 'পণ্যের নাম' : 'Product Name']: prod.name || '',
      [lang === 'bn' ? 'ক্যাটাগরি' : 'Category']: prod.category || '',
      [lang === 'bn' ? 'বর্তমান স্টক' : 'Stock Quantity']: stockQty,
      [lang === 'bn' ? 'ক্রয় মূল্য (৳)' : 'Cost Price (BDT)']: costPrice,
      [lang === 'bn' ? 'বিক্রয় মূল্য (৳)' : 'Selling Price (BDT)']: sellPrice,
      [lang === 'bn' ? 'মোট স্টক ভ্যালু (৳)' : 'Stock Value (Cost)']: stockQty * costPrice,
      [lang === 'bn' ? 'সম্ভাব্য বিক্রয় মূল্য (৳)' : 'Potential Sell Value']: stockQty * sellPrice,
      [lang === 'bn' ? 'ড্যামেজ বা নষ্ট স্টক' : 'Damaged Stock']: damagedQty,
      [lang === 'bn' ? 'ক্ষতির আর্থিক পরিমাণ (৳)' : 'Damage Loss (BDT)']: damagedQty * costPrice
    };
  });

  const fileName = `Business_Inventory_Damage_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportToExcel(formattedData, lang === 'bn' ? 'পণ্য স্টক ও ক্ষতি' : 'Inventory & Damage', fileName);
};

export const exportDebtsExcel = (debts = [], lang = 'bn') => {
  const todayStr = new Date().toISOString().split('T')[0];
  const formattedData = debts.map((d, idx) => {
    const txs = d.transactions || [];
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    txs.forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });

    const netReceivable = (lent - repayLend) - (borrowed - repayBorrow);
    const isReceivable = netReceivable > 0;
    const isPayable = netReceivable < 0;
    const statusLabel = isReceivable
      ? (lang === 'bn' ? 'আমি পাবো (পাওনা)' : 'Receivable')
      : isPayable
      ? (lang === 'bn' ? 'আমি দেবো (দেনা)' : 'Payable')
      : (lang === 'bn' ? 'পরিশোধিত' : 'Settled');

    const upcomingTxs = txs.filter(t => t.dueDate && t.dueDate >= todayStr).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const nextDueDate = upcomingTxs[0]?.dueDate || d.initialDueDate || '—';

    return {
      [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
      [lang === 'bn' ? 'পার্টনার / ব্যক্তির নাম' : 'Name']: d.name || '',
      [lang === 'bn' ? 'সম্পর্ক / ধরণ' : 'Relation / Type']: d.relation || (d.type === 'supplier' ? 'মহাজন / সাপ্লায়ার' : 'কাস্টমার'),
      [lang === 'bn' ? 'মোবাইল নম্বর' : 'Phone']: d.phone || '',
      [lang === 'bn' ? 'মোট দিয়েছি (৳)' : 'Total Lent (BDT)']: lent,
      [lang === 'bn' ? 'ফেরত পেয়েছি (৳)' : 'Repaid to Me (BDT)']: repayLend,
      [lang === 'bn' ? 'মোট নিয়েছি (৳)' : 'Total Borrowed (BDT)']: borrowed,
      [lang === 'bn' ? 'দেনা শোধ (৳)' : 'Repaid by Me (BDT)']: repayBorrow,
      [lang === 'bn' ? 'নেট বাকি টাকা (৳)' : 'Net Balance (BDT)']: Math.abs(netReceivable),
      [lang === 'bn' ? 'বর্তমান অবস্থা' : 'Status']: statusLabel,
      [lang === 'bn' ? 'পরবর্তী সম্ভাব্য কালেকশন / তাগাদা' : 'Next Due Date']: nextDueDate,
      [lang === 'bn' ? 'ঠিকানা' : 'Address']: d.address || '',
      [lang === 'bn' ? 'নোট / মন্তব্য' : 'Notes']: d.notes || ''
    };
  });

  const fileName = `Debts_Khata_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportToExcel(formattedData, lang === 'bn' ? 'দেনা-পাওনা খাতা' : 'Debts Ledger', fileName);
};

export const exportFullBusinessExcel = ({ products = [], debts = [], salesHistory = [], lang = 'bn' }) => {
  let totalStockCost = 0, totalStockSell = 0, totalDamagedQty = 0, totalDamagedCost = 0;
  products.forEach(p => {
    const s = Number(p.stock) || 0;
    const c = Number(p.costPrice) || 0;
    const sel = Number(p.sellingPrice) || 0;
    const dmg = Number(p.damagedQuantity || p.damagedStock) || 0;
    totalStockCost += s * c;
    totalStockSell += s * sel;
    totalDamagedQty += dmg;
    totalDamagedCost += dmg * c;
  });

  let totalReceivable = 0, totalPayable = 0;
  debts.forEach(d => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    if (net > 0) totalReceivable += net;
    else if (net < 0) totalPayable += Math.abs(net);
  });

  const overviewData = [
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'মোট পণ্যের আইটেম' : 'Total Unique Products', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: products.length },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'মোট ভালো স্টক মূল্য (ক্রয়মূল্যে)' : 'Stock Valuation (Cost)', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${totalStockCost.toLocaleString('en-IN')}` },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'মোট সম্ভাব্য বিক্রয় মূল্য' : 'Stock Potential Selling Value', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${totalStockSell.toLocaleString('en-IN')}` },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'ড্যামেজ বা নষ্ট পণ্যের সংখ্যা' : 'Damaged Stock Qty', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: totalDamagedQty },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'ড্যামেজ পণ্যের আর্থিক ক্ষতি (৳)' : 'Damage Financial Loss', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${totalDamagedCost.toLocaleString('en-IN')}` },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'বাজার থেকে মোট পাওনা (৳)' : 'Total Market Receivables', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${totalReceivable.toLocaleString('en-IN')}` },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'মহাজন / সাপ্লায়ারের কাছে দেনা (৳)' : 'Total Business Payables', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${totalPayable.toLocaleString('en-IN')}` },
    { [lang === 'bn' ? 'সূচক' : 'Metric']: lang === 'bn' ? 'নেট ব্যবসায়িক স্থিতি (পাওনা - দেনা)' : 'Net Debt/Receivable Position', [lang === 'bn' ? 'পরিমাণ / মান' : 'Value']: `৳${(totalReceivable - totalPayable).toLocaleString('en-IN')}` }
  ];

  const inventoryData = products.map((prod, idx) => ({
    [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
    [lang === 'bn' ? 'বারকোড' : 'Barcode']: prod.barcode || prod.sku || '',
    [lang === 'bn' ? 'পণ্যের নাম' : 'Product Name']: prod.name || '',
    [lang === 'bn' ? 'ক্যাটাগরি' : 'Category']: prod.category || '',
    [lang === 'bn' ? 'বর্তমান স্টক' : 'Stock']: Number(prod.stock) || 0,
    [lang === 'bn' ? 'ক্রয় মূল্য (৳)' : 'Cost Price']: Number(prod.costPrice) || 0,
    [lang === 'bn' ? 'বিক্রয় মূল্য (৳)' : 'Sell Price']: Number(prod.sellingPrice) || 0,
    [lang === 'bn' ? 'মোট স্টক মূল্য (৳)' : 'Stock Value']: (Number(prod.stock) || 0) * (Number(prod.costPrice) || 0),
    [lang === 'bn' ? 'ড্যামেজ স্টক' : 'Damaged Stock']: Number(prod.damagedQuantity || prod.damagedStock) || 0,
    [lang === 'bn' ? 'ক্ষতির পরিমাণ (৳)' : 'Damage Loss']: (Number(prod.damagedQuantity || prod.damagedStock) || 0) * (Number(prod.costPrice) || 0)
  }));

  const debtsData = debts.map((d, idx) => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    const todayStr = new Date().toISOString().split('T')[0];
    const upcoming = (d.transactions || []).filter(t => t.dueDate && t.dueDate >= todayStr).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    return {
      [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
      [lang === 'bn' ? 'নাম' : 'Name']: d.name || '',
      [lang === 'bn' ? 'সম্পর্ক' : 'Relation']: d.relation || '',
      [lang === 'bn' ? 'মোবাইল' : 'Phone']: d.phone || '',
      [lang === 'bn' ? 'নেট বাকি টাকা (৳)' : 'Net Due']: Math.abs(net),
      [lang === 'bn' ? 'স্ট্যাটাস' : 'Status']: net > 0 ? 'পাবো' : net < 0 ? 'দেবো' : 'পরিশোধিত',
      [lang === 'bn' ? 'পরবর্তী তাগাদা' : 'Due Date']: upcoming[0]?.dueDate || d.initialDueDate || '—'
    };
  });

  const salesData = salesHistory.map((s, idx) => ({
    [lang === 'bn' ? 'ক্রমিক' : 'SL']: idx + 1,
    [lang === 'bn' ? 'ইনভয়েস নং' : 'Invoice No']: s.invoiceNo || `INV-${s.id}`,
    [lang === 'bn' ? 'তারিখ' : 'Date']: (s.date || '').split('T')[0],
    [lang === 'bn' ? 'কাস্টমার' : 'Customer']: s.customerName || 'খুচরা ক্রেতা',
    [lang === 'bn' ? 'মোট মূল্য (৳)' : 'Grand Total']: s.grandTotal || 0,
    [lang === 'bn' ? 'পেমেন্ট মেথড' : 'Payment Method']: s.paymentMethod || 'cash'
  }));

  const fileName = `Full_Business_Backup_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportMultiSheetToExcel([
    { data: overviewData, sheetName: lang === 'bn' ? 'আর্থিক সারসংক্ষেপ' : 'Overview' },
    { data: inventoryData, sheetName: lang === 'bn' ? 'পণ্য ও স্টক' : 'Inventory' },
    { data: debtsData, sheetName: lang === 'bn' ? 'দেনা-পাওনা খাতা' : 'Debts Khata' },
    { data: salesData, sheetName: lang === 'bn' ? 'বিক্রয় খাতা' : 'Sales History' }
  ], fileName);
};

export const exportBusinessSalesExcel = (sales, lang = 'bn') => {
  const formattedData = sales.map((sale, _idx) => ({
    [lang === 'bn' ? 'ইনভয়েস নং' : 'Invoice No']: sale.invoiceNo || `INV-${sale.id}`,
    [lang === 'bn' ? 'তারিখ' : 'Date']: (sale.date || '').split('T')[0],
    [lang === 'bn' ? 'কাস্টমার' : 'Customer']: sale.customerName || 'খুচরা ক্রেতা',
    [lang === 'bn' ? 'মোট মূল্য (৳)' : 'Grand Total']: sale.grandTotal || 0,
    [lang === 'bn' ? 'পেমেন্ট মেথড' : 'Payment Method']: sale.paymentMethod || 'cash'
  }));

  const fileName = `Business_Sales_${new Date().toISOString().split('T')[0]}.xlsx`;
  return exportToExcel(formattedData, lang === 'bn' ? 'বিক্রয় খাতা' : 'Sales History', fileName);
};

// ----------------------------------------------------
// 1B. UNIVERSAL IMPORT-READY CSV EXPORTERS
// ----------------------------------------------------

export const sanitizeCsvCell = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  let str = String(val).normalize('NFC').replace(/\r?\n/g, ' ').trim();
  const isPlainSignedNum = /^-\d+(\.\d+)?$/.test(str);
  if (!isPlainSignedNum && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const buildUniversalCsvString = ({ headers = [], rows = [] }) => {
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => sanitizeCsvCell(row?.[h])).join(',')
  );
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
};

export const exportUniversalCsv = async ({ headers = [], rows = [], fileName = 'HisabKitab360_Export.csv' }) => {
  const csvContent = buildUniversalCsvString({ headers, rows });

  if (typeof window !== 'undefined' && window.AndroidFileBridge && typeof window.AndroidFileBridge.downloadBase64File === 'function') {
    try {
      const bytes = new TextEncoder().encode(csvContent);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      window.AndroidFileBridge.downloadBase64File(btoa(binary), 'text/csv;charset=utf-8;', fileName);
      return true;
    } catch (err) {
      console.warn('[CSV Export] AndroidFileBridge failed, falling back to Blob download:', err);
    }
  }

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  return downloadNativeFile(blob, fileName, 'text/csv;charset=utf-8;');
};

export const exportExpensesCsv = (expenses = [], fileNamePrefix = 'Expenses') => {
  const sorted = sortByDateAscending(expenses, (e) => e?.date);
  const headers = ['Serial', 'Date', 'Type', 'Category', 'SubCategory', 'Item', 'Quantity', 'Unit', 'Member', 'Amount', 'PaymentMethod', 'Note'];
  const rows = sorted.map((item, idx) => ({
    Serial: idx + 1,
    Date: tryNormalizeDate(item.date) || item.date || '',
    Type: item.type === 'income' ? 'Income' : 'Expense',
    Category: item.folder || item.category || 'General',
    SubCategory: item.subFolder || '',
    Item: item.item || item.title || '',
    Quantity: item.quantity !== undefined && item.quantity !== null && item.quantity !== '' ? Number(item.quantity) || item.quantity : '',
    Unit: item.unit || '',
    Member: item.member || item.person || item.spentBy || '',
    Amount: Number(item.amount) || 0,
    PaymentMethod: item.paymentMethod || 'cash',
    Note: item.note || ''
  }));
  const today = new Date().toISOString().split('T')[0];
  return exportUniversalCsv({
    headers,
    rows,
    fileName: `HisabKitab360_${fileNamePrefix}_${today}.csv`
  });
};

export const exportBusinessSalesCsv = (salesHistory = []) => {
  const sorted = sortByDateAscending(salesHistory, (s) => s?.date);
  const headers = ['Serial', 'Date', 'InvoiceNo', 'Customer', 'PaymentMethod', 'ItemsCount', 'Discount', 'Vat', 'Amount', 'Note'];
  const rows = sorted.map((s, idx) => ({
    Serial: idx + 1,
    Date: tryNormalizeDate(s.date) || (s.date ? String(s.date).split('T')[0] : ''),
    InvoiceNo: s.invoiceNo || `INV-${s.id || idx + 1}`,
    Customer: s.customerName || 'Walk-in Customer',
    PaymentMethod: s.paymentMethod || 'cash',
    ItemsCount: Array.isArray(s.items) ? s.items.length : (Number(s.itemsCount) || 0),
    Discount: Number(s.discount) || 0,
    Vat: Number(s.vat || s.tax) || 0,
    Amount: Number(s.grandTotal) || 0,
    Note: s.note || ''
  }));
  const today = new Date().toISOString().split('T')[0];
  return exportUniversalCsv({
    headers,
    rows,
    fileName: `HisabKitab360_Business_Sales_${today}.csv`
  });
};

export const exportBusinessProductsCsv = (products = []) => {
  const headers = ['Serial', 'Barcode', 'Name', 'Category', 'Stock', 'CostPrice', 'SellingPrice', 'StockValue', 'DamagedQty', 'DamageLoss'];
  const rows = (products || []).map((p, idx) => {
    const stock = Number(p.stock) || 0;
    const cost = Number(p.costPrice) || 0;
    const dmg = Number(p.damagedQuantity || p.damagedStock) || 0;
    return {
      Serial: idx + 1,
      Barcode: p.barcode || p.sku || '',
      Name: p.name || '',
      Category: p.category || 'General',
      Stock: stock,
      CostPrice: cost,
      SellingPrice: Number(p.sellingPrice) || 0,
      StockValue: stock * cost,
      DamagedQty: dmg,
      DamageLoss: dmg * cost
    };
  });
  const today = new Date().toISOString().split('T')[0];
  return exportUniversalCsv({
    headers,
    rows,
    fileName: `HisabKitab360_Inventory_${today}.csv`
  });
};

export const exportDebtsCsv = (debts = []) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const headers = ['Serial', 'Name', 'Relation', 'Phone', 'TotalLent', 'TotalBorrowed', 'Status', 'NetBalance', 'NextDueDate'];
  const rows = (debts || []).map((d, idx) => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    const upcoming = (d.transactions || []).filter(t => t.dueDate && t.dueDate >= todayStr).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return {
      Serial: idx + 1,
      Name: d.name || '',
      Relation: d.relation || (d.type === 'supplier' ? 'Supplier' : 'Customer'),
      Phone: d.phone || '',
      TotalLent: lent,
      TotalBorrowed: borrowed,
      Status: net > 0 ? 'Receivable' : net < 0 ? 'Payable' : 'Settled',
      NetBalance: Math.abs(net),
      NextDueDate: upcoming[0]?.dueDate || d.initialDueDate || ''
    };
  });
  return exportUniversalCsv({
    headers,
    rows,
    fileName: `HisabKitab360_Debts_${todayStr}.csv`
  });
};

export const exportFullBusinessCsv = ({ products = [], debts = [], salesHistory = [] }) => {
  const headers = ['Serial', 'RecordType', 'Date', 'Reference', 'NameOrItem', 'CategoryOrRelation', 'Quantity', 'Amount', 'Status', 'Note'];
  const rows = [];
  let seq = 0;

  (products || []).forEach((p) => {
    seq += 1;
    const stock = Number(p.stock) || 0;
    const cost = Number(p.costPrice) || 0;
    rows.push({
      Serial: seq,
      RecordType: 'Product',
      Date: '',
      Reference: p.barcode || p.sku || '',
      NameOrItem: p.name || '',
      CategoryOrRelation: p.category || 'General',
      Quantity: stock,
      Amount: stock * cost,
      Status: stock <= (p.lowStockThreshold || 5) ? 'LowStock' : 'InStock',
      Note: ''
    });
  });

  (debts || []).forEach((d) => {
    seq += 1;
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    rows.push({
      Serial: seq,
      RecordType: 'Debt',
      Date: d.initialDueDate || '',
      Reference: d.phone || '',
      NameOrItem: d.name || '',
      CategoryOrRelation: d.relation || '',
      Quantity: 1,
      Amount: Math.abs(net),
      Status: net > 0 ? 'Receivable' : net < 0 ? 'Payable' : 'Settled',
      Note: ''
    });
  });

  sortByDateAscending(salesHistory, (s) => s?.date).forEach((s) => {
    seq += 1;
    rows.push({
      Serial: seq,
      RecordType: 'Sale',
      Date: tryNormalizeDate(s.date) || (s.date ? String(s.date).split('T')[0] : ''),
      Reference: s.invoiceNo || `INV-${s.id || ''}`,
      NameOrItem: s.customerName || 'Walk-in Customer',
      CategoryOrRelation: s.paymentMethod || 'cash',
      Quantity: Array.isArray(s.items) ? s.items.length : 1,
      Amount: Number(s.grandTotal) || 0,
      Status: 'Completed',
      Note: s.note || ''
    });
  });

  const today = new Date().toISOString().split('T')[0];
  return exportUniversalCsv({
    headers,
    rows,
    fileName: `HisabKitab360_Full_Business_${today}.csv`
  });
};

// ----------------------------------------------------
// 2. MODERN COLORFUL REPORT HTML GENERATORS
// ----------------------------------------------------

export const buildModernDocumentHtml = ({
  title,
  subtitle = '',
  periodLabel = '',
  totalCount = null,
  kpiCards = [],
  tables = [],
  summaryRows = [],
  footerNote = '',
  lang = 'bn'
}) => {
  const currentDate = new Date().toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const computedTotalCount = totalCount !== null
    ? totalCount
    : tables.reduce((sum, tbl) => sum + ((tbl.rows && tbl.rows.filter(r => !r.__isSubtotal).length) || 0), 0);

  return `
    <!DOCTYPE html>
    <html lang="${lang}">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(title)}</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
        
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        body {
          font-family: 'Hind Siliguri', 'Plus Jakarta Sans', -apple-system, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 24px;
          background: #ffffff;
          line-height: 1.5;
        }

        .header {
          border-bottom: 2px solid #0f766e;
          padding-bottom: 14px;
          margin-bottom: 20px;
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 16px;
        }

        .brand-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(15, 118, 110, 0.1);
          color: #0f766e;
          padding: 4px 10px;
          border-radius: 9999px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          margin-bottom: 6px;
        }

        .brand {
          font-size: 22px;
          font-weight: 800;
          color: #0f766e;
          letter-spacing: -0.5px;
        }

        .report-title {
          font-size: 20px;
          font-weight: 800;
          color: #0f172a;
          margin: 4px 0 2px;
        }

        .report-subtitle {
          font-size: 13px;
          color: #64748b;
          font-weight: 500;
        }

        .meta {
          font-size: 12px;
          color: #64748b;
          text-align: right;
          flex-shrink: 0;
        }

        /* KPI Cards Grid */
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 12px;
          margin-bottom: 24px;
        }

        .kpi-card {
          border-radius: 14px;
          padding: 14px 16px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .kpi-title {
          font-size: 11.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.4px;
        }

        .kpi-value {
          font-size: 20px;
          font-weight: 800;
          letter-spacing: -0.5px;
        }

        .kpi-sub {
          font-size: 11px;
          color: #64748b;
        }

        /* Table Section */
        .section-title {
          font-size: 15px;
          font-weight: 800;
          color: #1e293b;
          margin: 18px 0 8px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        table {
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          margin-top: 6px;
          font-size: 12px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          overflow: hidden;
        }

        th {
          background-color: #f1f5f9;
          color: #334155;
          font-weight: 700;
          text-align: left;
          padding: 9px 12px;
          border-bottom: 2px solid #cbd5e1;
        }

        td {
          padding: 8px 12px;
          border-bottom: 1px solid #e2e8f0;
          color: #334155;
        }

        tr:last-child td {
          border-bottom: none;
        }

        tr:nth-child(even) td {
          background-color: #f8fafc;
        }

        tr.subtotal-row td {
          background-color: #f0fdfa !important;
          color: #0f766e;
          font-weight: 800;
          border-top: 1.5px solid #99f6e4;
          border-bottom: 1.5px solid #99f6e4;
        }

        .badge {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 700;
        }

        .badge-green { background: #dcfce7; color: #15803d; }
        .badge-red { background: #fee2e2; color: #b91c1c; }
        .badge-amber { background: #fef3c7; color: #b45309; }
        .badge-blue { background: #e0f2fe; color: #0369a1; }

        .summary-box {
          margin-top: 18px;
          border-top: 2px solid #cbd5e1;
          padding-top: 12px;
          display: flex;
          justify-content: flex-end;
        }

        .summary-table {
          width: auto;
          min-width: 280px;
          border: none;
        }

        .summary-table td {
          padding: 4px 10px;
          border: none;
          background: transparent !important;
        }

        .summary-table .total-label {
          font-weight: 700;
          text-align: right;
          color: #475569;
        }

        .summary-table .total-val {
          font-weight: 800;
          font-size: 15px;
          color: #0f766e;
          text-align: right;
        }

        .footer {
          margin-top: 28px;
          border-top: 1px dashed #cbd5e1;
          padding-top: 10px;
          font-size: 11px;
          color: #94a3b8;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        @media print {
          body { padding: 0; }
          .no-print { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 16px; display: flex; gap: 10px; align-items: center; background: #f8fafc; padding: 12px 16px; border-radius: 10px; border: 1px solid #e2e8f0;">
        <button onclick="window.print()" style="padding: 9px 18px; background: #0f766e; color: #fff; border: none; border-radius: 8px; font-weight: 800; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
          🖨️ ${lang === 'bn' ? 'প্রিন্ট বা PDF হিসেবে সেভ করুন' : 'Print / Save as PDF'}
        </button>
        <button onclick="window.close()" style="padding: 9px 16px; background: #e2e8f0; color: #334155; border: none; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer;">
          ✕ ${lang === 'bn' ? 'বন্ধ করুন / ফিরে যান' : 'Close'}
        </button>
        <span style="font-size: 12px; color: #64748b; margin-left: auto;">
          ${lang === 'bn' ? '💡 মোবাইল থেকে সেভ করতে Print বাটনে চাপ দিয়ে "Save as PDF" নির্বাচন করুন।' : 'Select "Save as PDF" to download.'}
        </span>
      </div>

      <div class="header">
        <div>
          <div class="brand-badge">✨ HisabKitab 360 Smart Report</div>
          <div class="brand">হিসাব-কিতাব ৩৬০</div>
          <div class="report-title">${escapeHtml(title)}</div>
          ${subtitle ? `<div class="report-subtitle">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <div class="meta">
          ${periodLabel ? `<div><strong>${lang === 'bn' ? 'হিসাবের সময়কাল:' : 'Period:'}</strong> ${escapeHtml(periodLabel)}</div>` : ''}
          <div><strong>${lang === 'bn' ? 'মোট লেনদেন / এন্ট্রি:' : 'Total Records:'}</strong> ${computedTotalCount} ${lang === 'bn' ? 'টি' : ''}</div>
          <div><strong>${lang === 'bn' ? 'প্রিন্ট / তৈরির তারিখ:' : 'Printed On:'}</strong> ${escapeHtml(currentDate)}</div>
          <div>${lang === 'bn' ? 'স্মার্ট ফিন্যান্সিয়াল ব্যাকআপ ভেরিফাইড' : 'Verified Smart Backup'}</div>
        </div>
      </div>

      ${kpiCards.length > 0 ? `
        <div class="kpi-grid">
          ${kpiCards.map(c => `
            <div class="kpi-card" style="background: ${c.bg || '#f8fafc'}; border-color: ${c.border || '#e2e8f0'};">
              <div class="kpi-title" style="color: ${c.color || '#475569'};">${escapeHtml(c.label)}</div>
              <div class="kpi-value" style="color: ${c.color || '#0f172a'};">${escapeHtml(c.value)}</div>
              ${c.subtext ? `<div class="kpi-sub">${escapeHtml(c.subtext)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${tables.map(tbl => `
        ${tbl.sectionTitle ? `<div class="section-title">${escapeHtml(tbl.sectionTitle)}</div>` : ''}
        <table>
          <thead>
            <tr>
              ${(tbl.columns || []).map(col => `<th style="${col.align ? `text-align: ${col.align};` : ''}">${escapeHtml(col.header)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${(tbl.rows && tbl.rows.length > 0) ? tbl.rows.map(row => `
              <tr class="${row.__isSubtotal ? 'subtotal-row' : ''}">
                ${(tbl.columns || []).map(col => `<td style="${col.align ? `text-align: ${col.align};` : ''}">${row[col.key] !== undefined && row[col.key] !== null ? row[col.key] : '—'}</td>`).join('')}
              </tr>
            `).join('') : `
              <tr>
                <td colspan="${Math.max(1, (tbl.columns || []).length)}" style="text-align:center; padding: 18px; color: #64748b;">
                  ${lang === 'bn' ? 'এই সময়কালে কোনো লেনদেন পাওয়া যায়নি।' : 'No records found for this period.'}
                </td>
              </tr>
            `}
          </tbody>
        </table>
      `).join('')}

      ${summaryRows.length > 0 ? `
        <div class="summary-box">
          <table class="summary-table">
            ${summaryRows.map(sr => `
              <tr>
                <td class="total-label">${escapeHtml(sr.label)}</td>
                <td class="total-val">${escapeHtml(sr.value)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
      ` : ''}

      <div class="footer">
        <span>হিসাব-কিতাব ৩৬০ ডিজিটাল ব্যবসায়িক হিসাব খাতা | ${escapeHtml(footerNote || 'সব অধিকার সংরক্ষিত')}</span>
        <span>পৃষ্ঠা ১/১</span>
      </div>

      <script>
        window.onload = function() {
          // If inside a desktop popup window, auto trigger print
          if (window.opener && window.print) {
            setTimeout(function() {
              window.print();
            }, 300);
          }
        };
      </script>
    </body>
    </html>
  `;
};

// Shared Chronological Sort & Date Span Helpers (Oldest -> Newest)
export const sortByDateAscending = (items = [], getDate = (x) => x?.date) => {
  return (items || [])
    .map((item, idx) => ({
      item,
      idx,
      dateKey: tryNormalizeDate(getDate(item)) || '9999-99-99'
    }))
    .sort((a, b) => {
      const cmp = a.dateKey.localeCompare(b.dateKey);
      return cmp !== 0 ? cmp : a.idx - b.idx;
    })
    .map((entry) => entry.item);
};

export const getDateSpan = (items = [], getDate = (x) => x?.date, lang = 'bn') => {
  const validDates = (items || [])
    .map((item) => tryNormalizeDate(getDate(item)))
    .filter(Boolean)
    .sort();
  if (validDates.length === 0) return { min: '', max: '', label: '' };
  const min = validDates[0];
  const max = validDates[validDates.length - 1];
  const sep = lang === 'bn' ? 'থেকে' : 'to';
  return { min, max, label: min === max ? min : `${min} ${sep} ${max}` };
};

const formatMonthLabel = (mKey, lang = 'bn') => {
  if (!mKey || mKey === 'unknown') return lang === 'bn' ? 'তারিখবিহীন' : 'Undated';
  if (lang === 'bn') return formatBanglaMonthYear(mKey) || mKey;
  const parts = String(mKey).split('-');
  if (parts.length !== 2) return mKey;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  if (isNaN(dt.getTime())) return mKey;
  return dt.toLocaleString('en-US', { month: 'long', year: 'numeric' });
};

export const buildRowsWithMonthlySubtotals = ({
  items = [],
  mapRow,
  getDate = (x) => x?.date,
  getAmount = (x) => Number(x?.amount) || 0,
  labelKey = 'item',
  dateKey = 'date',
  amountKey = 'amount',
  slKey = 'sl',
  lang = 'bn'
}) => {
  if (!items || items.length === 0) return [];
  const rows = [];
  let currentMonth = null;
  let monthSum = 0;
  let monthCount = 0;

  const pushSubtotal = (mKey, count, sum) => {
    const monthLabel = escapeHtml(formatMonthLabel(mKey, lang));
    rows.push({
      __isSubtotal: true,
      [slKey]: '∑',
      [dateKey]: `📅 ${monthLabel}`,
      [labelKey]: lang === 'bn'
        ? `${monthLabel} মাসিক মোট (${count}টি লেনদেন)`
        : `${monthLabel} Subtotal (${count} entries)`,
      [amountKey]: `৳${sum.toLocaleString('en-IN')}`
    });
  };

  items.forEach((item, idx) => {
    const normDate = tryNormalizeDate(getDate(item));
    const mKey = normDate ? normDate.slice(0, 7) : 'unknown';
    if (currentMonth !== null && mKey !== currentMonth) {
      pushSubtotal(currentMonth, monthCount, monthSum);
      monthSum = 0;
      monthCount = 0;
    }
    currentMonth = mKey;
    monthCount += 1;
    monthSum += Number(getAmount(item)) || 0;
    rows.push(mapRow(item, idx));
  });

  if (currentMonth !== null && monthCount > 0) {
    pushSubtotal(currentMonth, monthCount, monthSum);
  }
  return rows;
};

// Specialized Generator: Stock & Damaged Items Report
export const generateStockReportHtml = ({ products = [], lang = 'bn' }) => {
  let totalStockCost = 0;
  let totalStockSell = 0;
  let totalDamagedQty = 0;
  let totalDamagedCost = 0;
  let lowStockCount = 0;

  products.forEach(p => {
    const s = Number(p.stock) || 0;
    const c = Number(p.costPrice) || 0;
    const sel = Number(p.sellingPrice) || 0;
    const dmg = Number(p.damagedQuantity || p.damagedStock) || 0;
    totalStockCost += s * c;
    totalStockSell += s * sel;
    totalDamagedQty += dmg;
    totalDamagedCost += dmg * c;
    if (s <= (p.lowStockThreshold || 5)) lowStockCount++;
  });

  const kpiCards = [
    {
      label: lang === 'bn' ? 'মোট পণ্যের আইটেম' : 'Total Products',
      value: `${products.length} টি`,
      subtext: lang === 'bn' ? `কম স্টক সতর্কতা: ${lowStockCount} টি` : `${lowStockCount} items low stock`,
      color: '#0f766e',
      bg: 'rgba(15, 118, 110, 0.05)',
      border: 'rgba(15, 118, 110, 0.2)'
    },
    {
      label: lang === 'bn' ? 'মোট বর্তমান স্টক মূল্য' : 'Stock Value (Cost)',
      value: `৳${totalStockCost.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? `সম্ভাব্য বিক্রয়: ৳${totalStockSell.toLocaleString('en-IN')}` : `Retail: ৳${totalStockSell.toLocaleString('en-IN')}`,
      color: '#0284c7',
      bg: 'rgba(2, 132, 199, 0.05)',
      border: 'rgba(2, 132, 199, 0.2)'
    },
    {
      label: lang === 'bn' ? 'ড্যামেজ বা বিনষ্ট পণ্য' : 'Damaged Stock Qty',
      value: `${totalDamagedQty} টি`,
      subtext: lang === 'bn' ? 'নষ্ট / বিক্রয় অযোগ্য' : 'Damaged / expired',
      color: '#ea580c',
      bg: 'rgba(234, 88, 12, 0.05)',
      border: 'rgba(234, 88, 12, 0.2)'
    },
    {
      label: lang === 'bn' ? 'ড্যামেজ পণ্যের আর্থিক ক্ষতি' : 'Total Damage Loss',
      value: `৳${totalDamagedCost.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'ক্রয়মূল্য ভিত্তিক ক্ষতি' : 'Direct capital loss',
      color: '#e11d48',
      bg: 'rgba(225, 29, 72, 0.05)',
      border: 'rgba(225, 29, 72, 0.2)'
    }
  ];

  const columns = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'বারকোড' : 'Barcode', key: 'sku' },
    { header: lang === 'bn' ? 'পণ্যের নাম' : 'Product Name', key: 'name' },
    { header: lang === 'bn' ? 'ক্যাটাগরি' : 'Category', key: 'cat' },
    { header: lang === 'bn' ? 'বর্তমান স্টক' : 'Stock', key: 'stock', align: 'center' },
    { header: lang === 'bn' ? 'ক্রয় মূল্য' : 'Cost Price', key: 'cost', align: 'right' },
    { header: lang === 'bn' ? 'বিক্রয় মূল্য' : 'Sell Price', key: 'sell', align: 'right' },
    { header: lang === 'bn' ? 'স্টক ভ্যালু (৳)' : 'Stock Value', key: 'val', align: 'right' },
    { header: lang === 'bn' ? 'ড্যামেজ' : 'Damaged', key: 'dmg', align: 'center' },
    { header: lang === 'bn' ? 'ক্ষতির পরিমাণ' : 'Damage Loss', key: 'loss', align: 'right' }
  ];

  const rows = products.map((p, idx) => {
    const s = Number(p.stock) || 0;
    const c = Number(p.costPrice) || 0;
    const dmg = Number(p.damagedQuantity || p.damagedStock) || 0;
    return {
      sl: idx + 1,
      sku: escapeHtml(p.barcode || p.sku || '—'),
      name: `<strong>${escapeHtml(p.name)}</strong>`,
      cat: escapeHtml(p.category || 'সাধারণ'),
      stock: s <= 5 ? `<span class="badge badge-amber">${s} টি</span>` : `${s} টি`,
      cost: `৳${c.toLocaleString('en-IN')}`,
      sell: `৳${(Number(p.sellingPrice) || 0).toLocaleString('en-IN')}`,
      val: `<strong>৳${(s * c).toLocaleString('en-IN')}</strong>`,
      dmg: dmg > 0 ? `<span class="badge badge-red">${dmg} টি</span>` : '০',
      loss: dmg > 0 ? `<span style="color: #e11d48; font-weight: 700;">৳${(dmg * c).toLocaleString('en-IN')}</span>` : '—'
    };
  });

  return buildModernDocumentHtml({
    title: lang === 'bn' ? 'দোকানের বর্তমান পণ্য স্টক ও ড্যামেজ রিপোর্ট' : 'Business Inventory & Damage Report',
    subtitle: lang === 'bn' ? 'স্টক ভ্যালুয়েশন, ক্ষতি মূল্যায়ন ও রিস্টক গাইডলাইন' : 'Stock valuation, damage loss and restock guide',
    kpiCards,
    tables: [{ sectionTitle: lang === 'bn' ? '📦 পণ্য তালিকা ও স্টক বিবরণী' : 'Product Inventory Breakdown', columns, rows }],
    summaryRows: [
      { label: lang === 'bn' ? 'মোট ভালো স্টক মূল্য:' : 'Total Good Stock Value:', value: `৳${totalStockCost.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'মোট ড্যামেজ আর্থিক ক্ষতি:' : 'Total Damage Loss:', value: `৳${totalDamagedCost.toLocaleString('en-IN')}` }
    ],
    lang
  });
};

// Specialized Generator: Debt & Dues Ledger Report
export const generateDebtReportHtml = ({ debts = [], lang = 'bn' }) => {
  let totalReceivable = 0;
  let totalPayable = 0;
  let overdueCount = 0;
  const todayStr = new Date().toISOString().split('T')[0];

  debts.forEach(d => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;

      if (t.dueDate && t.dueDate < todayStr) overdueCount++;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    if (net > 0) totalReceivable += net;
    else if (net < 0) totalPayable += Math.abs(net);
  });

  const kpiCards = [
    {
      label: lang === 'bn' ? 'বাজার থেকে মোট পাওনা' : 'Total Receivables',
      value: `৳${totalReceivable.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'আমি পাবো (কাস্টমার ও পার্টনার)' : 'Money owed to business',
      color: '#15803d',
      bg: 'rgba(21, 128, 61, 0.05)',
      border: 'rgba(21, 128, 61, 0.2)'
    },
    {
      label: lang === 'bn' ? 'মহাজন / সাপ্লায়ারের কাছে দেনা' : 'Total Payables',
      value: `৳${totalPayable.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'আমি দেবো (মহাজন ও পাওনাদার)' : 'Business liabilities',
      color: '#b91c1c',
      bg: 'rgba(185, 28, 28, 0.05)',
      border: 'rgba(185, 28, 28, 0.2)'
    },
    {
      label: lang === 'bn' ? 'নেট ব্যালেন্স (পাওনা - দেনা)' : 'Net Position',
      value: `৳${(totalReceivable - totalPayable).toLocaleString('en-IN')}`,
      subtext: totalReceivable >= totalPayable ? (lang === 'bn' ? 'সার্বিক উদ্বৃত্ত' : 'Positive Surplus') : (lang === 'bn' ? 'সার্বিক ঘাটতি' : 'Deficit'),
      color: '#0f766e',
      bg: 'rgba(15, 118, 110, 0.05)',
      border: 'rgba(15, 118, 110, 0.2)'
    },
    {
      label: lang === 'bn' ? 'বকেয়া গ্রাহক ও পার্টনার' : 'Total Debtors/Creditors',
      value: `${debts.length} জন`,
      subtext: lang === 'bn' ? `মেয়াদোত্তীর্ণ লেনদেন: ${overdueCount} টি` : `${overdueCount} overdue entries`,
      color: '#7c3aed',
      bg: 'rgba(124, 58, 237, 0.05)',
      border: 'rgba(124, 58, 237, 0.2)'
    }
  ];

  const columns = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'ব্যক্তি / প্রতিষ্ঠানের নাম' : 'Name', key: 'name' },
    { header: lang === 'bn' ? 'সম্পর্ক' : 'Relation', key: 'rel' },
    { header: lang === 'bn' ? 'মোবাইল' : 'Phone', key: 'phone' },
    { header: lang === 'bn' ? 'মোট দেওয়া' : 'Lent', key: 'lent', align: 'right' },
    { header: lang === 'bn' ? 'মোট নেওয়া' : 'Borrowed', key: 'borrowed', align: 'right' },
    { header: lang === 'bn' ? 'অবস্থা' : 'Status', key: 'status', align: 'center' },
    { header: lang === 'bn' ? 'বাকি ব্যালেন্স' : 'Net Due', key: 'balance', align: 'right' },
    { header: lang === 'bn' ? 'পরবর্তী সম্ভাব্য তাগাদা' : 'Next Due Date', key: 'due', align: 'center' }
  ];

  const rows = debts.map((d, idx) => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });

    const net = (lent - repayLend) - (borrowed - repayBorrow);
    const upcoming = (d.transactions || []).filter(t => t.dueDate && t.dueDate >= todayStr).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const nextDue = upcoming[0]?.dueDate || d.initialDueDate || '—';

    let statusHtml = '<span class="badge badge-blue">পরিশোধিত</span>';
    if (net > 0) {
      statusHtml = '<span class="badge badge-green">পাবো</span>';
    } else if (net < 0) {
      statusHtml = '<span class="badge badge-red">দেবো</span>';
    }

    return {
      sl: idx + 1,
      name: `<strong>${escapeHtml(d.name)}</strong>`,
      rel: escapeHtml(d.relation || (d.type === 'supplier' ? 'মহাজন' : 'কাস্টমার')),
      phone: escapeHtml(d.phone || '—'),
      lent: `৳${lent.toLocaleString('en-IN')}`,
      borrowed: `৳${borrowed.toLocaleString('en-IN')}`,
      status: statusHtml,
      balance: `<strong style="color: ${net > 0 ? '#15803d' : net < 0 ? '#b91c1c' : '#475569'};">৳${Math.abs(net).toLocaleString('en-IN')}</strong>`,
      due: nextDue !== '—' ? `<span class="badge badge-amber">${escapeHtml(nextDue)}</span>` : '—'
    };
  });

  return buildModernDocumentHtml({
    title: lang === 'bn' ? 'দেনা-পাওনা ও বাকির খাতার পূর্ণাঙ্গ বিবরণী' : 'Debt & Credit Ledger Statement',
    subtitle: lang === 'bn' ? 'সকল গ্রাহক, সাপ্লায়ার ও ব্যবসায়িক পার্টনারের বকেয়া ও তাগাদার সময়সূচী' : 'Receivables, payables and upcoming collection schedules',
    totalCount: rows.length,
    kpiCards,
    tables: [{ sectionTitle: lang === 'bn' ? '👥 দেনা-পাওনা বিবরণী তালিকা' : 'Debtor & Creditor Ledger List', columns, rows }],
    summaryRows: [
      { label: lang === 'bn' ? 'মোট ব্যক্তি/প্রতিষ্ঠান:' : 'Total Accounts:', value: `${rows.length} ${lang === 'bn' ? 'টি' : ''}` },
      { label: lang === 'bn' ? 'মোট বাজার পাওনা:' : 'Total Receivables:', value: `৳${totalReceivable.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'মোট দেনা (মহাজন):' : 'Total Payables:', value: `৳${totalPayable.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'সার্বিক নেট অবস্থান:' : 'Overall Net Position:', value: `৳${(totalReceivable - totalPayable).toLocaleString('en-IN')}` }
    ],
    lang
  });
};

// Specialized Generator: Full All-in-One Business Financial Report
export const generateFullBusinessReportHtml = ({ products = [], debts = [], salesHistory = [], lang = 'bn' }) => {
  let totalStockCost = 0;
  let totalDamagedCost = 0;
  products.forEach(p => {
    const s = Number(p.stock) || 0;
    const c = Number(p.costPrice) || 0;
    const dmg = Number(p.damagedQuantity || p.damagedStock) || 0;
    totalStockCost += s * c;
    totalDamagedCost += dmg * c;
  });

  let totalReceivable = 0;
  let totalPayable = 0;
  debts.forEach(d => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    if (net > 0) totalReceivable += net;
    else if (net < 0) totalPayable += Math.abs(net);
  });

  const sortedSales = sortByDateAscending(salesHistory, (sl) => sl.date);
  const salesSpan = getDateSpan(sortedSales, (sl) => sl.date);
  const totalSalesVal = sortedSales.reduce((s, sl) => s + (Number(sl.grandTotal) || 0), 0);

  const kpiCards = [
    {
      label: lang === 'bn' ? 'স্টক সম্পদ মূল্য' : 'Stock Capital',
      value: `৳${totalStockCost.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? `মোট ${products.length} প্রকার পণ্য` : `${products.length} total products`,
      color: '#0f766e',
      bg: 'rgba(15, 118, 110, 0.05)',
      border: 'rgba(15, 118, 110, 0.2)'
    },
    {
      label: lang === 'bn' ? 'ড্যামেজ পণ্যের ক্ষতি' : 'Damaged Stock Loss',
      value: `৳${totalDamagedCost.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'অপ্রয়োজনীয় আর্থিক অপচয়' : 'Damaged inventory loss',
      color: '#e11d48',
      bg: 'rgba(225, 29, 72, 0.05)',
      border: 'rgba(225, 29, 72, 0.2)'
    },
    {
      label: lang === 'bn' ? 'বাজার থেকে পাওনা' : 'Receivables',
      value: `৳${totalReceivable.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'আমি কাস্টমারদের কাছে পাবো' : 'Customer dues',
      color: '#15803d',
      bg: 'rgba(21, 128, 61, 0.05)',
      border: 'rgba(21, 128, 61, 0.2)'
    },
    {
      label: lang === 'bn' ? 'মহাজন দেনা' : 'Payables',
      value: `৳${totalPayable.toLocaleString('en-IN')}`,
      subtext: lang === 'bn' ? 'সাপ্লায়ারকে পরিশোধ করতে হবে' : 'Supplier debt',
      color: '#b91c1c',
      bg: 'rgba(185, 28, 28, 0.05)',
      border: 'rgba(185, 28, 28, 0.2)'
    }
  ];

  // Section 1: All Stock items with serial numbers (no 15-item truncation)
  const stockCols = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'পণ্যের নাম' : 'Product Name', key: 'name' },
    { header: lang === 'bn' ? 'স্টক' : 'Stock', key: 'stock', align: 'center' },
    { header: lang === 'bn' ? 'ক্রয় মূল্য' : 'Cost', key: 'cost', align: 'right' },
    { header: lang === 'bn' ? 'স্টক মূল্য' : 'Value', key: 'val', align: 'right' },
    { header: lang === 'bn' ? 'ড্যামেজ ক্ষতি' : 'Damage Loss', key: 'dmg', align: 'right' }
  ];
  const stockRows = products.map((p, idx) => {
    const s = Number(p.stock) || 0;
    const c = Number(p.costPrice) || 0;
    const d = Number(p.damagedQuantity || p.damagedStock) || 0;
    return {
      sl: `<strong>${idx + 1}</strong>`,
      name: escapeHtml(p.name),
      stock: `${s} টি`,
      cost: `৳${c.toLocaleString('en-IN')}`,
      val: `৳${(s * c).toLocaleString('en-IN')}`,
      dmg: d > 0 ? `<span style="color:#e11d48;">৳${(d * c).toLocaleString('en-IN')}</span>` : '—'
    };
  });

  // Section 2: All Debts with serial numbers (no 15-item truncation)
  const debtCols = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'নাম ও মোবাইল' : 'Name & Phone', key: 'name' },
    { header: lang === 'bn' ? 'সম্পর্ক' : 'Relation', key: 'rel' },
    { header: lang === 'bn' ? 'স্ট্যাটাস' : 'Status', key: 'status', align: 'center' },
    { header: lang === 'bn' ? 'বাকি টাকা (৳)' : 'Net Due', key: 'due', align: 'right' }
  ];
  const debtRows = debts.map((d, idx) => {
    let lent = 0, repayLend = 0, borrowed = 0, repayBorrow = 0;
    (d.transactions || []).forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === 'lend') lent += a;
      else if (t.type === 'repay_lend') repayLend += a;
      else if (t.type === 'borrow') borrowed += a;
      else if (t.type === 'repay_borrow') repayBorrow += a;
    });
    const net = (lent - repayLend) - (borrowed - repayBorrow);
    return {
      sl: `<strong>${idx + 1}</strong>`,
      name: `<strong>${escapeHtml(d.name)}</strong> <span style="font-size:10px; color:#64748b;">(${escapeHtml(d.phone || '—')})</span>`,
      rel: escapeHtml(d.relation || ''),
      status: net > 0 ? '<span class="badge badge-green">পাবো</span>' : net < 0 ? '<span class="badge badge-red">দেবো</span>' : '<span class="badge badge-blue">পরিশোধিত</span>',
      due: `৳${Math.abs(net).toLocaleString('en-IN')}`
    };
  });

  // Section 3: Sales History sorted chronologically (oldest -> newest) with 1, 2, 3 serials
  const salesCols = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'তারিখ' : 'Date', key: 'date' },
    { header: lang === 'bn' ? 'ইনভয়েস নং' : 'Invoice', key: 'inv' },
    { header: lang === 'bn' ? 'কাস্টমার' : 'Customer', key: 'cust' },
    { header: lang === 'bn' ? 'পেমেন্ট' : 'Method', key: 'method', align: 'center' },
    { header: lang === 'bn' ? 'মোট মূল্য (৳)' : 'Total', key: 'total', align: 'right' }
  ];
  const salesRows = buildRowsWithMonthlySubtotals({
    items: sortedSales,
    getDate: (sl) => sl.date,
    getAmount: (sl) => Number(sl.grandTotal) || 0,
    dateKey: 'date',
    labelKey: 'cust',
    amountKey: 'total',
    lang,
    mapRow: (sl, idx) => ({
      sl: `<strong>${idx + 1}</strong>`,
      date: escapeHtml(tryNormalizeDate(sl.date) || (sl.date || '').split('T')[0] || '—'),
      inv: escapeHtml(sl.invoiceNo || `INV-${sl.id}`),
      cust: escapeHtml(sl.customerName || 'খুচরা ক্রেতা'),
      method: escapeHtml(sl.paymentMethod || 'cash'),
      total: `<strong>৳${(Number(sl.grandTotal) || 0).toLocaleString('en-IN')}</strong>`
    })
  });

  const tables = [
    { sectionTitle: lang === 'bn' ? `📦 ইনভেন্টরি স্টক ও ড্যামেজ (${stockRows.length}টি)` : `Inventory & Damage (${stockRows.length})`, columns: stockCols, rows: stockRows },
    { sectionTitle: lang === 'bn' ? `🤝 দেনা-পাওনা খাতা (${debtRows.length}টি)` : `Debts & Receivables (${debtRows.length})`, columns: debtCols, rows: debtRows }
  ];
  if (salesRows.length > 0) {
    tables.push({
      sectionTitle: lang === 'bn' ? `📈 বিক্রয় লেনদেন ইতিহাস — পুরনো থেকে নতুন (${sortedSales.length}টি)` : `Sales Transactions (${sortedSales.length})`,
      columns: salesCols,
      rows: salesRows
    });
  }

  return buildModernDocumentHtml({
    title: lang === 'bn' ? 'সম্পূর্ণ ব্যবসায়িক আর্থিক হিসাব ব্যাকআপ' : 'Full Business Financial Backup Report',
    subtitle: lang === 'bn' ? 'স্টক ভ্যালু, ড্যামেজ মূল্যায়ন, দেনা-পাওনা ও বিক্রয়ের পূর্ণাঙ্গ তালিকা' : 'Stock valuation, damage loss, receivables, liabilities and sales',
    periodLabel: salesSpan.label || '',
    totalCount: stockRows.length + debtRows.length + sortedSales.length,
    kpiCards,
    tables,
    summaryRows: [
      { label: lang === 'bn' ? 'মোট পণ্য / দেনা-পাওনা / বিক্রয় এন্ট্রি:' : 'Total Records:', value: `${stockRows.length} / ${debtRows.length} / ${sortedSales.length} টি` },
      { label: lang === 'bn' ? 'মোট স্টক মূলধন:' : 'Total Stock Capital:', value: `৳${totalStockCost.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'মোট বাজার পাওনা:' : 'Total Market Receivables:', value: `৳${totalReceivable.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'মোট দেনা (সাপ্লায়ার):' : 'Total Supplier Debt:', value: `৳${totalPayable.toLocaleString('en-IN')}` },
      { label: lang === 'bn' ? 'মোট বিক্রয় লেনদেন:' : 'Recorded Sales:', value: `৳${totalSalesVal.toLocaleString('en-IN')}` }
    ],
    lang
  });
};

// Specialized Generator: Detailed Itemized Family Expenses Report
export const generateFamilyExpenseReportHtml = ({ expenses = [], periodLabel = '', lang = 'bn' }) => {
  const sortedExpenses = sortByDateAscending(expenses, (e) => e.date);
  const span = getDateSpan(sortedExpenses, (e) => e.date, lang);
  const effectivePeriod = periodLabel || span.label || '';
  const total = sortedExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const kpiCards = [
    {
      label: lang === 'bn' ? 'মোট পারিবারিক ব্যয়' : 'Total Household Expenses',
      value: `৳${total.toLocaleString('en-IN')}`,
      subtext: effectivePeriod ? `${lang === 'bn' ? 'সময়কাল:' : 'Period:'} ${effectivePeriod}` : (lang === 'bn' ? 'সকল কেনাকাটা ও খরচের সমষ্টি' : 'Sum of all expenses'),
      color: '#ea580c',
      bg: 'rgba(234, 88, 12, 0.05)',
      border: 'rgba(234, 88, 12, 0.2)'
    },
    {
      label: lang === 'bn' ? 'মোট ট্রানজেকশন সংখ্যা' : 'Total Transactions',
      value: `${sortedExpenses.length} টি`,
      subtext: lang === 'bn' ? 'পুরনো তারিখ থেকে নতুন তারিখের সিরিয়াল অনুযায়ী' : 'Sorted oldest to newest with serials',
      color: '#0f766e',
      bg: 'rgba(15, 118, 110, 0.05)',
      border: 'rgba(15, 118, 110, 0.2)'
    }
  ];

  const columns = [
    { header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: 'sl', align: 'center' },
    { header: lang === 'bn' ? 'তারিখ' : 'Date', key: 'date' },
    { header: lang === 'bn' ? 'খাত / ফোল্ডার' : 'Folder', key: 'folder' },
    { header: lang === 'bn' ? 'বাজারের পণ্য / আইটেম (তেল, চাল, ডাল)' : 'Item Description', key: 'item' },
    { header: lang === 'bn' ? 'পরিবারের সদস্য' : 'Member', key: 'member' },
    { header: lang === 'bn' ? 'পরিমাণ ও একক' : 'Quantity', key: 'qty', align: 'center' },
    { header: lang === 'bn' ? 'টাকার পরিমাণ (৳)' : 'Amount', key: 'amount', align: 'right' },
    { header: lang === 'bn' ? 'নোট' : 'Notes', key: 'note' }
  ];

  const rows = buildRowsWithMonthlySubtotals({
    items: sortedExpenses,
    getDate: (item) => item.date,
    getAmount: (item) => Number(item.amount) || 0,
    dateKey: 'date',
    labelKey: 'item',
    amountKey: 'amount',
    lang,
    mapRow: (item, idx) => ({
      sl: `<strong>${idx + 1}</strong>`,
      date: escapeHtml(tryNormalizeDate(item.date) || item.date || '—'),
      folder: `<span class="badge badge-amber">${escapeHtml(item.folder || item.category || 'গৃহস্থালি')}</span>`,
      item: `<strong>${escapeHtml(item.item || item.title || 'বাজার খরচ')}</strong>`,
      member: escapeHtml(item.member || item.person || item.spentBy || 'পরিবার'),
      qty: item.quantity ? escapeHtml(`${item.quantity} ${item.unit || ''}`.trim()) : '—',
      amount: `<strong style="color: #ea580c;">৳${(Number(item.amount) || 0).toLocaleString('en-IN')}</strong>`,
      note: escapeHtml(item.note || '—')
    })
  });

  const subtitleText = sortedExpenses.length === 0
    ? (lang === 'bn' ? 'এই সময়কালে কোনো লেনদেন পাওয়া যায়নি' : 'No transactions found for this period')
    : (lang === 'bn'
      ? `পুরনো থেকে নতুন তারিখ ক্রমে সাজানো (১ থেকে ${sortedExpenses.length} পর্যন্ত মোট ${sortedExpenses.length}টি ট্রানজেকশন)`
      : `Chronological breakdown (${sortedExpenses.length} transactions)`);

  return buildModernDocumentHtml({
    title: lang === 'bn' ? 'পারিবারিক খরচের বিস্তারিত লাইন-বাই-লাইন হিসাব' : 'Detailed Family Household Expense Report',
    subtitle: subtitleText,
    periodLabel: effectivePeriod,
    totalCount: sortedExpenses.length,
    kpiCards,
    tables: [{ sectionTitle: lang === 'bn' ? `🛒 বাজার ও পারিবারিক ব্যয়ের তালিকা (মোট ${sortedExpenses.length}টি)` : `Expense Line Items (${sortedExpenses.length})`, columns, rows }],
    summaryRows: [
      { label: lang === 'bn' ? 'সর্বমোট ট্রানজেকশন:' : 'Total Transactions:', value: `${sortedExpenses.length} টি` },
      { label: lang === 'bn' ? 'সর্বমোট পারিবারিক ব্যয়:' : 'Total Household Expenses:', value: `৳${total.toLocaleString('en-IN')}` }
    ],
    lang
  });
};

export const exportTableToPrintablePdf = ({
  title,
  subtitle = '',
  periodLabel = '',
  columns = [],
  rows = [],
  summaryRows = [],
  kpiCards = [],
  lang = 'bn'
}) => {
  const hasSerialCol = columns.some((c) => ['sl', 'serial', '__auto_sl'].includes(c.key));
  const finalColumns = hasSerialCol || rows.length === 0
    ? columns
    : [{ header: lang === 'bn' ? 'ক্রমিক' : 'SL', key: '__auto_sl', align: 'center' }, ...columns];
  let seq = 0;
  const finalRows = hasSerialCol || rows.length === 0
    ? rows
    : rows.map((r) => {
        if (r?.__isSubtotal) return { __auto_sl: '∑', ...r };
        seq += 1;
        return { __auto_sl: `<strong>${seq}</strong>`, ...r };
      });

  const html = buildModernDocumentHtml({
    title,
    subtitle,
    periodLabel,
    totalCount: finalRows.filter(r => !r?.__isSubtotal).length,
    kpiCards,
    tables: [{ columns: finalColumns, rows: finalRows }],
    summaryRows,
    lang
  });

  // Safe fallback if popups are blocked or on mobile WebView
  try {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      // Popups blocked or Android WebView restriction: Print directly via compositor iframe!
      printHtmlContent(html, { title, paperType: 'a4' });
      return;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  } catch (err) {
    console.warn('Popup print blocked or failed, using offscreen print iframe fallback:', err);
    printHtmlContent(html, { title, paperType: 'a4' });
  }
};

// ----------------------------------------------------
// 3. INTELLIGENT EXCEL PARSER
// ----------------------------------------------------

export const parseExcelFile = async (file) => {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  // Raw array of arrays (headers + rows)
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  if (!rawRows || rawRows.length < 2) {
    throw new Error('এক্সেল ফাইলটিতে পর্যাপ্ত ডেটা পাওয়া যায়নি।');
  }

  // Find header line
  let headerIndex = 0;
  for (let i = 0; i < Math.min(5, rawRows.length); i++) {
    const row = rawRows[i];
    if (row && row.some(cell => String(cell).trim().length > 0)) {
      headerIndex = i;
      break;
    }
  }

  const rawHeaders = rawRows[headerIndex].map(h => String(h || '').normalize('NFC').trim());
  const dataRows = rawRows.slice(headerIndex + 1)
    .filter(r => r && r.some(c => String(c).trim().length > 0))
    .map(r => r.map(c => (typeof c === 'string' ? c.normalize('NFC') : c)));

  // Intelligent column detection
  const detectedMapping = {
    date: detectColumnIndex(rawHeaders, ['date', 'তারিখ', 'time', 'দিন', 'dt']),
    item: detectColumnIndex(rawHeaders, ['item', 'title', 'description', 'বিবরণ', 'পণ্য', 'নাম', 'খরচ', 'নাম/বিবরণ', 'খরচের নাম']),
    member: detectColumnIndex(rawHeaders, ['member', 'person', 'spentby', 'who', 'কার খরচ', 'সদস্য', 'ব্যক্তি']),
    amount: detectColumnIndex(rawHeaders, ['amount', 'total', 'taka', 'টাকা', 'মূল্য', 'মোট', 'টাকার পরিমাণ', 'price', 'খরচ']),
    quantity: detectColumnIndex(rawHeaders, ['quantity', 'qty', 'পরিমাণ', 'সংখ্যা', 'কতটুকু']),
    unit: detectColumnIndex(rawHeaders, ['unit', 'একক', 'পরিমাপ']),
    folder: detectColumnIndex(rawHeaders, ['folder', 'category', 'খাত', 'ক্যাটাগরি', 'ধরন', 'ফোল্ডার']),
    note: detectColumnIndex(rawHeaders, ['note', 'remarks', 'মন্তব্য', 'মেমো', 'নোট'])
  };

  return {
    headers: rawHeaders,
    rawRows: dataRows,
    detectedMapping
  };
};

function detectColumnIndex(headers, keywords) {
  for (let idx = 0; idx < headers.length; idx++) {
    const h = headers[idx].toLowerCase();
    for (const kw of keywords) {
      if (h.includes(kw.toLowerCase())) {
        return idx;
      }
    }
  }
  return -1;
}

// ----------------------------------------------------
// 4. INTELLIGENT PDF PARSER
// ----------------------------------------------------

export const parsePdfFile = async (file, onProgress) => {
  const reportProgress = (percent, stage) => {
    if (typeof onProgress === 'function') {
      onProgress({ percent, stage });
    }
  };

  reportProgress(10, 'ফাইল পড়া শুরু হচ্ছে...');
  const buffer = await file.arrayBuffer();

  reportProgress(20, 'PDF ইঞ্জিন প্রস্তুত হচ্ছে ও পেজ ডিটেক্ট করা হচ্ছে...');
  const pdfjsLib = await import('pdfjs-dist');
  if (pdfjsLib.GlobalWorkerOptions) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '';
    } catch (_) {}
  }
  let pdf;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: buffer,
      isEvalSupported: false,
      useSystemFonts: true
    });
    pdf = await loadingTask.promise;
  } catch (err) {
    console.warn('Primary PDF loading failed, attempting offline fallback:', err);
    try {
      if (pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = '';
      }
      const fallbackTask = pdfjsLib.getDocument({ data: buffer });
      pdf = await fallbackTask.promise;
    } catch (fallbackErr) {
      console.error('Fatal PDF loading error:', fallbackErr);
      throw new Error(`PDF ফাইলটি লোড করা যায়নি: ${fallbackErr.message || 'ডকুমেন্ট ফরম্যাট ত্রুটি'}`);
    }
  }

  let allLines = [];
  const totalPages = pdf.numPages || 1;

  for (let i = 1; i <= totalPages; i++) {
    const pagePercent = Math.round(25 + ((i / totalPages) * 35));
    reportProgress(pagePercent, `পেজ ${i}/${totalPages} স্ক্যান ও লাইন এক্সট্রাক্ট করা হচ্ছে...`);

    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const items = textContent.items || [];

    // Group items by line (similar y coordinates)
    const lineMap = new Map();
    items.forEach(item => {
      const y = Math.round(item.transform[5]);
      if (!lineMap.has(y)) {
        lineMap.set(y, []);
      }
      lineMap.get(y).push({
        x: item.transform[4],
        text: item.str
      });
    });

    // Sort lines from top to bottom
    const sortedY = Array.from(lineMap.keys()).sort((a, b) => b - a);
    sortedY.forEach(y => {
      const lineItems = lineMap.get(y).sort((a, b) => a.x - b.x);
      const lineText = lineItems.map(it => it.text).join(' ').trim();
      if (lineText.length > 0) {
        allLines.push(lineText);
      }
    });
  }

  reportProgress(65, 'লাইন বাই লাইন লেনদেন ও তারিখ অ্যানালাইসিস শুরু...');
  const parsedRecords = [];

  const monthNamesAlternation = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|জানু(?:য়ারি|য়ারী|য়ারি|য়ারী)?|ফেব্রু(?:য়ারি|য়ারী|য়ারি|য়ারী)?|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|অগাস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসে(?:ম্বর)?';

  // Robust Date regex: YYYY-MM-DD, DD/MM/YYYY, DD Mon YYYY, Mon DD YYYY (with Bengali ordinals & dot abbreviations)
  const dateRegex = new RegExp(
    `([0-9০-৯]{4}[-/.][0-9০-৯]{1,2}[-/.][0-9০-৯]{1,2}|[0-9০-৯]{1,2}[-/.][0-9০-৯]{1,2}[-/.][0-9০-৯]{2,4}|[0-9০-৯]{1,2}(?:st|nd|rd|th|লা|রা|ই|শে|ঠা)?[-/\\s,]+(?:${monthNamesAlternation})\\.?[-/\\s,]+[0-9০-৯]{2,4}|(?:${monthNamesAlternation})\\.?[-/\\s,]+[0-9০-৯]{1,2}(?:st|nd|rd|th|লা|রা|ই|শে|ঠা)?[-/\\s,]+[0-9০-৯]{2,4})`,
    'i'
  );
  // Standalone Month-Year header regex (e.g., "December 2025", "ডিসেম্বর ২০২৫", "2025-12", "২০২৫-১২")
  const monthYearHeaderRegex = new RegExp(
    `(?:(?:${monthNamesAlternation})\\.?[-/\\s,]+[0-9০-৯]{4}|[0-9০-৯]{4}[-/](?:[0০]?[1-9১-৯]|[1১][0-2০-২])(?=$|[^0-9০-৯]))`,
    'i'
  );
  // Currency/Number regex: handles South-Asian lakh/crore grouping (1,50,000), international (1,500.00), and Bengali digits
  const numberRegex = /(?:[৳$€£]\s*)?([0-9০-৯]{1,3}(?:,[0-9০-৯]{2,3})+(?:\.[0-9০-৯]+)?|[0-9০-৯]+(?:\.[0-9০-৯]+)?)/g;

  const isPrintTimestampLine = (text = '') => {
    const l = text.toLowerCase();
    return (
      l.includes('generated on') ||
      l.includes('printed on') ||
      l.includes('print date') ||
      l.includes('exported on') ||
      l.startsWith('as of:') ||
      l.includes('তৈরির তারিখ') ||
      l.includes('প্রিন্ট / তৈরির তারিখ') ||
      l.includes('প্রিন্ট তারিখ')
    );
  };

  // Track contextual state across PDF pages/lines
  // Seed from first real non-timestamp date in the document instead of print timestamp or today
  let lastSeenDate = new Date().toISOString().split('T')[0];
  for (const rawLine of allLines) {
    const cleaned = cleanOcrText(rawLine.trim()).normalize('NFC');
    if (!cleaned || isPrintTimestampLine(cleaned)) continue;
    const m = cleaned.match(dateRegex);
    if (m) {
      const parsed = tryNormalizeDate(m[0]);
      if (parsed) {
        lastSeenDate = parsed;
        break;
      }
    }
    const myMatch = cleaned.match(monthYearHeaderRegex);
    if (myMatch) {
      const parsedMy = tryExtractMonthYear(myMatch[0]);
      if (parsedMy) {
        lastSeenDate = parsedMy;
        break;
      }
    }
  }
  let currentContextFolder = '';

  const totalLines = allLines.length;
  allLines.forEach((line, idx) => {
    if (idx % 20 === 0 && totalLines > 0) {
      const lineProgress = Math.round(65 + ((idx / totalLines) * 25));
      reportProgress(lineProgress, `আইটেম ও টাকার বিবরণ আলাদাভাবে সংগ্রহ হচ্ছে (${idx}/${totalLines})...`);
    }

    const trimmedLine = cleanOcrText(line.normalize('NFC').trim());
    if (!trimmedLine) return;

    // 1. Ignore lines that are strictly page numbers, document titles or table headers
    const lowerLine = trimmedLine.toLowerCase();
    if (
      isPrintTimestampLine(trimmedLine) ||
      trimmedLine.match(/^page\s+[0-9০-৯]+/i) ||
      trimmedLine.includes('Page ') ||
      trimmedLine.match(/^[0-9০-৯]+\/[0-9০-৯]+/i) || // e.g. "1/2", "2/2"
      lowerLine.match(/page\s+[0-9০-৯]+\s+of\s+[0-9০-৯]+/i) || // e.g. "Page 1 of 5"
      lowerLine.includes('hisabghor') ||
      lowerLine.includes('monthly report') ||
      lowerLine.includes('financial report') ||
      lowerLine.includes('executive summary') ||
      lowerLine.includes('report summary') ||
      lowerLine.includes('category-wise expense') ||
      lowerLine.includes('person-wise expense') ||
      lowerLine.includes('category: সব') ||
      lowerLine.includes('person: সব') ||
      lowerLine.includes('created with monee') ||
      lowerLine.includes('monee-app') ||
      lowerLine.startsWith('shared account') ||
      lowerLine.startsWith('flat list') ||
      lowerLine.includes('hisabkitab') ||
      trimmedLine.match(/^(?:ক্রমিক|তারিখ|বিবরণ|নাম|পরিমাণ|দর|একক|মোট|খাত|ক্যাটাগরি|ধরন|ব্যক্তি|স্ট্যাটাস|sl|date|name|description|item|qty|amount|total|rate|person|type|status)(?=$|[\s.,:;()[\]\-])/i)
    ) {
      // Only update contextual date from explicit statement period/month headers, never from print timestamps
      if (!isPrintTimestampLine(trimmedLine) && !lowerLine.includes('hisabkitab') && !lowerLine.includes('from:')) {
        const headerDateMatch = trimmedLine.match(dateRegex);
        const parsedHeaderDate = headerDateMatch ? tryNormalizeDate(headerDateMatch[0]) : null;
        if (parsedHeaderDate) {
          lastSeenDate = parsedHeaderDate;
        } else {
          const myHeader = trimmedLine.match(monthYearHeaderRegex);
          const parsedMy = myHeader ? tryExtractMonthYear(myHeader[0]) : null;
          if (parsedMy) lastSeenDate = parsedMy;
        }
      }
      return;
    }

    // Detect standalone Month-Year section header lines (e.g., "December 2025", "ডিসেম্বর ২০২৫")
    if (trimmedLine.length <= 40 && !trimmedLine.match(/[৳$€£]/)) {
      const standaloneMy = trimmedLine.match(monthYearHeaderRegex);
      if (standaloneMy && !trimmedLine.match(dateRegex)) {
        const parsedMy = tryExtractMonthYear(standaloneMy[0]);
        if (parsedMy) {
          lastSeenDate = parsedMy;
          return;
        }
      }
    }

    // 2. Check if this line is purely a Grand Total / Summary line
    const isTotalSummaryLine = (
      (lowerLine.includes('income') && lowerLine.includes('expense') && lowerLine.includes('net') && lowerLine.includes('records')) ||
      lowerLine.includes('income bdt') ||
      lowerLine.includes('expenses -bdt') ||
      lowerLine.includes('total -bdt') ||
      trimmedLine.startsWith('সর্বমোট') ||
      trimmedLine.startsWith('মোট খরচ') ||
      trimmedLine.startsWith('মোট টাকা') ||
      trimmedLine.startsWith('মোট বিক্রয়') ||
      trimmedLine.startsWith('মোট ব্যয়') ||
      lowerLine.startsWith('grand total') ||
      lowerLine.startsWith('sub total') ||
      lowerLine.startsWith('total:') ||
      lowerLine.startsWith('net total')
    );
    if (isTotalSummaryLine) {
      return; // Do not create an expense item for grand total
    }

    // 3. Check if line is a Category Section Header (e.g., "ক্যাটাগরি: গৃহস্থালি ও নিত্য কেনাকাটা" or "খাত: বাজার খরচ")
    const isCategoryHeaderLine = (
      trimmedLine.includes('ক্যাটাগরি:') ||
      trimmedLine.includes('খাত:') ||
      trimmedLine.includes('বিভাগ:') ||
      lowerLine.includes('category:') ||
      trimmedLine.startsWith('📁') ||
      trimmedLine.startsWith('📂')
    );
    if (isCategoryHeaderLine) {
      const cleanCat = trimmedLine
        .replace(/^(ক্যাটাগরি|খাত|বিভাগ|category|📁|📂)[:\s-]*/i, '')
        .replace(/[-_–:].*$/, '')
        .trim();
      if (cleanCat.length > 1) {
        currentContextFolder = guessFolderFromText(cleanCat, 'family');
      }
      return;
    }

    // ------------------------------------------------------------------
    // A. DIRECT HISABGHOR TABULAR PATTERN MATCHING
    // Format: YYYY-MM-DD [Item Name] [Category] [Person] [Expense|Income] ৳[Amount] [active]
    // Example: 2026-10-13 অটো ভাড়া গোলঘর কিনছি Family Sajjad Hossan Expense ৳10 active
    // Example: 2026-09-01 বেতন Sajjad Hossan Income ৳20,000 active
    // ------------------------------------------------------------------
    const hisabGhorPattern = /^(?:[#№]?\s*[0-9০-৯]+[.)\-\s]+)?([0-9০-৯]{4}[-/][0-9০-৯]{2}[-/][0-9০-৯]{2})\s+(.+?)\s+(Expense|Income)\s+[৳$]?\s*([0-9০-৯,]+(?:\.[0-9০-৯]+)?)(?:\s+(active|inactive))?$/i;
    const hisabGhorMatch = trimmedLine.match(hisabGhorPattern);

    if (hisabGhorMatch) {
      const rowDate = normalizeDate(hisabGhorMatch[1]);
      lastSeenDate = rowDate;
      const middle = hisabGhorMatch[2].trim();
      const recType = hisabGhorMatch[3].toLowerCase(); // 'expense' or 'income'
      const amountVal = parseAmountSafely(hisabGhorMatch[4]);

      if (amountVal > 0) {
        // Known Persons from HisabGhor statements
        const knownPersons = [
          'Tahmina akter roni',
          'Sajjad Hossan',
          'Arham Hossan',
          'Amalina rimi',
          'রিমির নানু বাসায়',
          'রিমির নানু বাসা',
          'আইডী সাথী',
          'Household',
          'সাজ্জাদ',
          'রিমি',
          'আরহাম'
        ];

        // Known Categories from HisabGhor statements
        const knownCategories = [
          'Food & Groceries',
          'Transportation',
          'সদকা/ দান/ সাহায্য',
          'সদকা/দান/সাহায্য',
          'Housing',
          'Financial',
          'Shopping',
          'Clothing',
          'Education',
          'Family'
        ];

        let detectedPerson = '';
        let rest = middle;

        for (const p of knownPersons) {
          if (rest.endsWith(p)) {
            detectedPerson = p;
            rest = rest.slice(0, rest.length - p.length).trim();
            break;
          }
        }

        let fileCategory = '';
        for (const c of knownCategories) {
          if (rest.endsWith(c)) {
            fileCategory = c;
            rest = rest.slice(0, rest.length - c.length).trim();
            break;
          }
        }

        let itemTitle = rest;
        // Clean trailing verbs e.g. "কিনছি", "পরিশোধ করেছি", "দিসি", "দিছি"
        itemTitle = itemTitle.replace(/\s+(কিনছি|পরিশোধ করেছি|দিসি|দিছি|গেছিল|আসছি)$/i, '').trim();

        // Extract qty & unit if present e.g. "0.9gx12pcs", "10গ্রাম x1"
        const qtyMatch = itemTitle.match(/([0-9০-৯]+(?:\.[0-9০-৯]+)?)\s*(কেজি|গ্রাম|লিটার|পিস|টি|ডজন|ব্যাগ|প্যাকেট|kg|g|gm|ltr|l|pcs|pc|ft|box|pkt)/i);
        let quantity = null;
        let unit = '';
        if (qtyMatch) {
          quantity = parseAmountSafely(qtyMatch[1]);
          unit = qtyMatch[2];
        }

        const { folder: guessedFolder, subFolder: guessedSubFolder } = guessFolderAndSubFolder(itemTitle, 'family');
        const finalPerson = guessPersonFromText(itemTitle, detectedPerson || 'Household');

        parsedRecords.push({
          serial: parsedRecords.length + 1,
          date: rowDate,
          month: rowDate.slice(0, 7), // "2026-10" or "2026-09"
          item: itemTitle,
          amount: amountVal,
          type: recType,
          quantity: quantity,
          unit: unit,
          folder: guessedFolder || fileCategory || 'গৃহস্থালি ও নিত্য কেনাকাটা',
          subFolder: guessedSubFolder,
          person: finalPerson || detectedPerson || 'Household',
          member: detectedPerson || 'Sajjad Hossan',
          note: `HisabGhor থেকে ইমপোর্টকৃত (${detectedPerson || 'Household'})`
        });
        return; // Handled with 100% precision!
      }
    }

    // ------------------------------------------------------------------
    // B. DIRECT MONEE-APP / STATEMENT PATTERN MATCHING
    // Format: [Item Description] - [Member] [Date] [-+]?BDT[Amount]
    // Example: photo copy - sajjadhossan 31 August 2026 -BDT10.00
    // Example: auto vara bazer to sreenagar - Sajjad 22 August 2026 -BDT50.00
    // ------------------------------------------------------------------
    const moneePattern = /^(.*?)\s*-\s*([a-zA-Z0-9_\u0980-\u09FF\s]+?)\s+([0-9০-৯]{1,2}\s+[a-zA-Z\u0980-\u09FF.]+\s+[0-9০-৯]{2,4})\s+[-+]?\s*BDT\s*([0-9০-৯,]+(?:\.[0-9০-৯]+)?)$/i;
    const moneeMatch = trimmedLine.match(moneePattern);

    if (moneeMatch) {
      let rawItem = cleanOcrText(moneeMatch[1]).trim();
      const rawMember = moneeMatch[2].trim();
      const rawDateStr = moneeMatch[3].trim();
      const rawAmtStr = moneeMatch[4].trim();

      const itemDate = normalizeDate(rawDateStr);
      lastSeenDate = itemDate;
      const amountVal = parseAmountSafely(rawAmtStr);

      if (amountVal > 0) {
        // Extract quantity and unit if present e.g. "Dim30pcs", "toast biscuits 500g", "coffee 24pcs 5tk"
        const qtyMatch = rawItem.match(/([0-9০-৯]+(?:\.[0-9০-৯]+)?)\s*(কেজি|গ্রাম|লিটার|পিস|টি|ডজন|ব্যাগ|প্যাকেট|kg|g|gm|ltr|l|pcs|pc|ft|box|pkt)/i);
        let quantity = null;
        let unit = '';
        if (qtyMatch) {
          quantity = parseAmountSafely(qtyMatch[1]);
          unit = qtyMatch[2];
        }

        const { folder, subFolder } = guessFolderAndSubFolder(rawItem, 'family');
        const person = guessPersonFromText(rawItem, rawMember);

        parsedRecords.push({
          serial: parsedRecords.length + 1,
          date: itemDate,
          month: itemDate.slice(0, 7), // "2026-08"
          item: rawItem,
          amount: amountVal,
          type: 'expense',
          quantity: quantity,
          unit: unit,
          folder: folder,
          subFolder: subFolder,
          person: person,
          member: rawMember,
          note: `Monee-App থেকে ইমপোর্টকৃত (${rawMember})`
        });
        return; // Handled directly with 100% precision!
      }
    }

    // ------------------------------------------------------------------
    // B. GENERIC FALLBACK FOR OTHER PDF FORMATS & STATEMENTS
    // ------------------------------------------------------------------
    const lineDateMatch = trimmedLine.match(dateRegex);
    let rowDate = lastSeenDate;
    if (lineDateMatch) {
      const parsedLineDate = tryNormalizeDate(lineDateMatch[0]);
      if (parsedLineDate) {
        rowDate = parsedLineDate;
        lastSeenDate = rowDate; // carry forward
      }
    }

    const rawMatches = trimmedLine.match(numberRegex) || [];
    if (rawMatches.length === 0) {
      const possibleFolder = guessFolderFromText(trimmedLine, 'family');
      if (possibleFolder && possibleFolder !== 'অন্যান্য পারিবারিক খরচ') {
        currentContextFolder = possibleFolder;
      }
      return;
    }

    // Pick the last number on the line as the candidate amount
    const lastNumStr = rawMatches[rawMatches.length - 1];
    const amountVal = parseAmountSafely(lastNumStr);

    if (amountVal > 0) {
      let desc = trimmedLine;
      if (lineDateMatch) {
        desc = desc.replace(lineDateMatch[0], '');
      }
      desc = desc.replace(lastNumStr, '');
      desc = desc.replace(/^[#№]?\s*[0-9০-৯]+[\.\)\-\:\s]+/i, '').trim();
      desc = desc
        .replace(/[৳$€£,]/g, '')
        .replace(/(?:^|[\s.,:;()[\]\-৳])(টাকা(?:র|য়)?|\/-)(?=$|[\s.,:;()[\]\-।])/gi, ' ')
        .replace(/\b(tk|bdt|taka)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      const qtyMatch = desc.match(/([0-9০-৯]+(?:\.[0-9০-৯]+)?)\s*(কেজি|গ্রাম|লিটার|পিস|টি|ডজন|ব্যাগ|প্যাকেট|kg|g|gm|ltr|l|pcs|pc|ft|box|pkt)/i);
      let quantity = null;
      let unit = '';
      if (qtyMatch) {
        quantity = parseAmountSafely(qtyMatch[1]);
        unit = qtyMatch[2];
        desc = desc.replace(qtyMatch[0], '').replace(/\s+/g, ' ').trim();
      }

      if (desc.length < 2) {
        desc = currentContextFolder ? `${currentContextFolder} আইটেম` : `খরচের আইটেম #${parsedRecords.length + 1}`;
      }

      if (
        desc === 'মোট' || 
        desc === 'সর্বমোট' || 
        desc.toLowerCase() === 'total' || 
        desc.toLowerCase() === 'subtotal'
      ) {
        return;
      }

      const { folder, subFolder } = guessFolderAndSubFolder(desc, 'family');
      const person = guessPersonFromText(desc, '');

      parsedRecords.push({
        serial: parsedRecords.length + 1,
        date: rowDate,
        month: rowDate.slice(0, 7),
        item: desc,
        amount: amountVal,
        quantity: quantity,
        unit: unit,
        folder: currentContextFolder || folder,
        subFolder: subFolder,
        person: person,
        member: person,
        note: 'PDF থেকে ইমপোর্টকৃত'
      });
    }
  });

  // Sort parsed records chronologically oldest -> newest (e.g. Dec 2025 -> Jan 2026 -> ...)
  // and re-assign sequential 1, 2, 3 serial numbers
  const sortedParsedRecords = parsedRecords
    .map((rec, idx) => ({
      rec,
      idx,
      dateKey: tryNormalizeDate(rec.date) || '9999-99-99'
    }))
    .sort((a, b) => {
      const cmp = a.dateKey.localeCompare(b.dateKey);
      return cmp !== 0 ? cmp : a.idx - b.idx;
    })
    .map((entry, idx) => ({
      ...entry.rec,
      serial: idx + 1,
      month: entry.rec.month || (entry.rec.date ? entry.rec.date.slice(0, 7) : 'Unknown')
    }));

  reportProgress(100, `অ্যানালাইসিস সম্পন্ন! মোট ${sortedParsedRecords.length}টি আইটেম-ভিত্তিক খরচ পাওয়া গেছে।`);

  // Group records by month (YYYY-MM) and compute summary stats per month (sorted oldest -> newest)
  const monthMap = {};
  sortedParsedRecords.forEach(rec => {
    const mKey = rec.month || (rec.date ? rec.date.slice(0, 7) : 'Unknown');
    if (!monthMap[mKey]) {
      monthMap[mKey] = {
        monthKey: mKey,
        monthNameBn: formatBanglaMonthYear(mKey) || mKey,
        count: 0,
        totalAmount: 0,
        dateMin: rec.date,
        dateMax: rec.date
      };
    }
    monthMap[mKey].count += 1;
    monthMap[mKey].totalAmount += (Number(rec.amount) || 0);
    if (rec.date && rec.date < monthMap[mKey].dateMin) monthMap[mKey].dateMin = rec.date;
    if (rec.date && rec.date > monthMap[mKey].dateMax) monthMap[mKey].dateMax = rec.date;
  });

  const monthGroups = Object.values(monthMap).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  const isImageOnlyPdf = totalPages > 0 && allLines.length === 0;

  return {
    rawLinesCount: allLines.length,
    parsedRecords: sortedParsedRecords,
    monthGroups,
    isImageOnlyPdf,
    totalPages
  };
};

export function parseAmountSafely(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : Math.abs(val);
  if (!val) return 0;
  try {
    const bnDigits = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
    let clean = String(val)
      .replace(/[০-৯]/g, d => bnDigits[d] || d)
      .replace(/[৳$€£,]/g, '')
      .replace(/tk|bdt|taka|টাকা/gi, '')
      .trim();
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : Math.abs(parsed);
  } catch (err) {
    console.warn('parseAmountSafely fallback:', err);
    return 0;
  }
}

const MONTH_LOOKUP_TABLE = {
  jan: '01', january: '01', 'জানু': '01', 'জানুয়ারি': '01', 'জানুয়ারী': '01',
  feb: '02', february: '02', 'ফেব্রু': '02', 'ফেব্রুয়ারি': '02', 'ফেব্রুয়ারী': '02',
  mar: '03', march: '03', 'মার্চ': '03',
  apr: '04', april: '04', 'এপ্রিল': '04',
  may: '05', 'মে': '05',
  jun: '06', june: '06', 'জুন': '06',
  jul: '07', july: '07', 'জুলাই': '07',
  aug: '08', august: '08', 'আগস্ট': '08', 'অগাস্ট': '08',
  sep: '09', sept: '09', september: '09', 'সেপ্টে': '09', 'সেপ্টেম্বর': '09',
  oct: '10', october: '10', 'অক্টো': '10', 'অক্টোবর': '10',
  nov: '11', november: '11', 'নভে': '11', 'নভেম্বর': '11',
  dec: '12', december: '12', 'ডিসে': '12', 'ডিসেম্বর': '12'
};

function resolveMonthToken(token) {
  if (!token) return null;
  const norm = String(token).normalize('NFC').toLowerCase().replace(/[.,]/g, '').trim();
  if (MONTH_LOOKUP_TABLE[norm]) return MONTH_LOOKUP_TABLE[norm];
  if (/^[a-z]+$/.test(norm)) {
    const p3 = norm.slice(0, 3);
    return MONTH_LOOKUP_TABLE[p3] || null;
  }
  return null;
}

function isValidCalendarDate(yearNum, monthNum, dayNum) {
  if (!Number.isInteger(yearNum) || !Number.isInteger(monthNum) || !Number.isInteger(dayNum)) return false;
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return false;
  const dt = new Date(yearNum, monthNum - 1, dayNum);
  return dt.getFullYear() === yearNum && dt.getMonth() === monthNum - 1 && dt.getDate() === dayNum;
}

export function tryExtractMonthYear(str) {
  if (!str) return null;
  const bnDigits = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
  const clean = String(str).normalize('NFC').replace(/[০-৯]/g, d => bnDigits[d] || d).trim();

  const ym = clean.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ym) {
    const mNum = parseInt(ym[2], 10);
    if (mNum >= 1 && mNum <= 12) return `${ym[1]}-${String(mNum).padStart(2, '0')}-01`;
  }

  const textYm = clean.match(/^([a-zA-Z\u0980-\u09FF]+)\.?[-\s,]+(\d{4})$/);
  if (textYm) {
    const m = resolveMonthToken(textYm[1]);
    if (m) return `${textYm[2]}-${m}-01`;
  }
  return null;
}

export function tryNormalizeDate(str) {
  if (!str) return null;
  try {
    // 1. JavaScript Date instance (local calendar parts prevent UTC off-by-one shift)
    if (str instanceof Date && !isNaN(str.getTime())) {
      const y = str.getFullYear();
      const m = String(str.getMonth() + 1).padStart(2, '0');
      const d = String(str.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    // 2. Excel Numeric Serial Date (e.g. 45200 ~ 2023+)
    if (typeof str === 'number' || (typeof str === 'string' && /^\d+(\.\d+)?$/.test(str.trim()) && Number(str) > 20000 && Number(str) < 70000)) {
      const excelEpoch = new Date(Math.round((Number(str) - 25569) * 86400 * 1000));
      if (!isNaN(excelEpoch.getTime())) {
        return excelEpoch.toISOString().split('T')[0];
      }
    }

    // 3. Convert Bengali digits to English & normalize Unicode
    const bnDigits = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
    const clean = String(str).normalize('NFC').replace(/[০-৯]/g, d => bnDigits[d] || d).trim();

    // ISO timestamp prefix: YYYY-MM-DDTHH...
    const isoPrefix = clean.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
    if (isoPrefix) {
      const yNum = parseInt(isoPrefix[1], 10);
      const mNum = parseInt(isoPrefix[2], 10);
      const dNum = parseInt(isoPrefix[3], 10);
      if (isValidCalendarDate(yNum, mNum, dNum)) {
        return `${isoPrefix[1]}-${isoPrefix[2]}-${isoPrefix[3]}`;
      }
      return null;
    }

    // Check for "15 May 2026", "15-May-2026", "15 Dec, 2025", "১৫ই ডিসেম্বর ২০২৫"
    const textMonthMatch = clean.match(/^(\d{1,2})(?:st|nd|rd|th|লা|রা|ই|শে|ঠা)?[-/\s,]+([a-zA-Z\u0980-\u09FF]+)\.?[-/\s,]+(\d{2,4})$/);
    if (textMonthMatch) {
      const month = resolveMonthToken(textMonthMatch[2]);
      if (month) {
        const dayNum = parseInt(textMonthMatch[1], 10);
        let year = textMonthMatch[3];
        if (year.length === 2) year = `20${year}`;
        const yNum = parseInt(year, 10);
        if (isValidCalendarDate(yNum, parseInt(month, 10), dayNum)) {
          return `${year}-${month}-${String(dayNum).padStart(2, '0')}`;
        }
      }
    }

    // Check for "May 15, 2026" or "ডিসেম্বর ১৫, ২০২৫"
    const monthFirstMatch = clean.match(/^([a-zA-Z\u0980-\u09FF]+)\.?[-/\s,]+(\d{1,2})(?:st|nd|rd|th|লা|রা|ই|শে|ঠা)?[-/\s,]+(\d{2,4})$/);
    if (monthFirstMatch) {
      const month = resolveMonthToken(monthFirstMatch[1]);
      if (month) {
        const dayNum = parseInt(monthFirstMatch[2], 10);
        let year = monthFirstMatch[3];
        if (year.length === 2) year = `20${year}`;
        const yNum = parseInt(year, 10);
        if (isValidCalendarDate(yNum, parseInt(month, 10), dayNum)) {
          return `${year}-${month}-${String(dayNum).padStart(2, '0')}`;
        }
      }
    }

    const parts = clean.split(/[-/.]/);
    if (parts.length === 3 && parts.every(p => /^\d+$/.test(p))) {
      // YYYY-MM-DD
      if (parts[0].length === 4) {
        const yNum = parseInt(parts[0], 10);
        const mNum = parseInt(parts[1], 10);
        const dNum = parseInt(parts[2], 10);
        if (isValidCalendarDate(yNum, mNum, dNum)) {
          return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        }
      }
      // DD-MM-YYYY or MM-DD-YYYY
      if (parts[2].length === 4 || parts[2].length === 2) {
        const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
        const yNum = parseInt(year, 10);
        const p0 = parseInt(parts[0], 10);
        const p1 = parseInt(parts[1], 10);
        let day = p0;
        let month = p1;
        if (p1 > 12 && p0 >= 1 && p0 <= 12) {
          month = p0;
          day = p1;
        }
        if (isValidCalendarDate(yNum, month, day)) {
          return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
      }
    }
  } catch (e) {
    console.warn('Date normalize fallback:', e);
  }
  return null;
}

export function normalizeDate(str) {
  return tryNormalizeDate(str) || new Date().toISOString().split('T')[0];
}

export function guessFolderFromText(text, destinationType = 'family') {
  if (!text) return destinationType === 'biz_expense' ? 'অন্যান্য ব্যবসায়িক খরচ' : 'গৃহস্থালি ও নিত্য কেনাকাটা';
  const t = String(text).normalize('NFC').toLowerCase();

  // Gas, Cylinder, LPG, Electricity, Water, Utilities
  if (
    t.includes('গ্যাস') || t.includes('gas') || t.includes('lpg') || t.includes('এলপিজি') ||
    t.includes('সিলিন্ডার') || t.includes('cylinder') || t.includes('বিদ্যুৎ') || t.includes('কারেন্ট') ||
    t.includes('পানি') || t.includes('water') || t.includes('bill') || t.includes('ডেসকো') ||
    t.includes('ওয়াসা') || t.includes('নেস্কো') || t.includes('পল্লী') || t.includes('বিদ্যুত')
  ) {
    return destinationType === 'biz_expense' ? 'ইউটিলিটি ও বিল' : 'বিদ্যুৎ, গ্যাস ও ইউটিলিটি';
  }

  // House / Flat / Shop Rent
  if (t.includes('ভাড়া') || t.includes('বাসা') || t.includes('ফ্ল্যাট') || t.includes('rent') || t.includes('দোকান ভাড়া') || t.includes('গোডাউন')) {
    return destinationType === 'biz_expense' ? 'দোকান ও গোডাউন ভাড়া' : 'বাসা ও ফ্ল্যাট খরচ';
  }

  // Grocery, Bazaar, Meat, Fish, Daily items
  if (
    t.includes('চাল') || t.includes('তেল') || t.includes('বাজার') || t.includes('মাছ') ||
    t.includes('সবজি') || t.includes('ডিম') || t.includes('grocery') || t.includes('মুরগি') ||
    t.includes('মাংস') || t.includes('গোশত') || t.includes('ডাল') || t.includes('আলু') ||
    t.includes('পেঁয়াজ') || t.includes('মসলা') || t.includes('দুধ') || t.includes('চিনি')
  ) {
    return destinationType === 'biz_expense' ? 'দোকান ও টিফিন খরচ' : 'গৃহস্থালি ও নিত্য কেনাকাটা';
  }

  // Children, School, Tuition, Books
  if (t.includes('স্কুল') || t.includes('কলেজ') || t.includes('বই') || t.includes('টিউটর') || t.includes('খাতা') || t.includes('school') || t.includes('মাদ্রাসা') || t.includes('কোচিং') || t.includes('ফি')) {
    return destinationType === 'biz_expense' ? 'অফিস সাপ্লাই ও স্টেশনারি' : 'সন্তানের পড়াশোনা ও স্কুল';
  }

  // Medical, Doctor, Medicine, Pharmacy
  if (t.includes('ওষুধ') || t.includes('ঔষধ') || t.includes('ডাক্তার') || t.includes('হাসপাতাল') || t.includes('ফার্মেসি') || t.includes('টেস্ট') || t.includes('pharma') || t.includes('med') || t.includes('clinic')) {
    return destinationType === 'biz_expense' ? 'জরুরি চিকিৎসা ও ফার্স্ট এইড' : 'পারিবারিক চিকিৎসা ও ওষুধ';
  }

  // Internet, Mobile, Recharge, WiFi
  if (t.includes('ইন্টারনেট') || t.includes('মোবাইল') || t.includes('রিচার্জ') || t.includes('ওয়াইফাই') || t.includes('wifi') || t.includes('recharge') || t.includes('mb') || t.includes('data')) {
    return destinationType === 'biz_expense' ? 'ইন্টারনেট ও ফোন বিল' : 'ইন্টারনেট ও মোবাইল রিচার্জ';
  }

  // Transport, Travel, Fuel
  if (t.includes('গাড়ি') || t.includes('সিএনজি') || t.includes('রিকশা') || t.includes('উবার') || t.includes('পাঠাও') || t.includes('তেল/অকটেন') || t.includes('ফুয়েল') || t.includes('পেট্রোল') || t.includes('ডিজেল') || t.includes('যাতায়াত')) {
    return destinationType === 'biz_expense' ? 'যাতায়াত ও পরিবহন খরচ' : 'যাতায়াত ও পরিবহন';
  }

  // Salary, Staff wages
  if (t.includes('বেতন') || t.includes('salary') || t.includes('স্টাফ') || t.includes('মজুরি') || t.includes('কর্মচারী')) {
    return destinationType === 'biz_expense' ? 'কর্মচারী বেতন ও মজুরি' : 'গৃহকর্মী ও কাজের লোক';
  }

  return destinationType === 'biz_expense' ? 'অন্যান্য ব্যবসায়িক খরচ' : 'অন্যান্য পারিবারিক খরচ';
}

export function cleanOcrText(str) {
  if (!str) return '';
  let res = String(str).normalize('NFC').trim();
  res = res.replace(/ভা\s+ড়া/g, 'ভাড়া');
  res = res.replace(/লে\s+বু/g, 'লেবু');
  res = res.replace(/রশুভা/g, 'রসুন');
  res = res.replace(/রি\s+মি/g, 'রিমি');
  res = res.replace(/স\s+দস্য/g, 'সদস্য');
  return res;
}

export function guessPersonFromText(text, fallbackMember = '') {
  const combined = `${text || ''} ${fallbackMember || ''}`.normalize('NFC').toLowerCase();
  
  if (combined.includes('arham') || combined.includes('আরহাম')) return 'আরহাম (Arham)';
  if (combined.includes('rimi') || combined.includes('রিমি') || combined.includes('রি মি')) return 'রিমি (Rimi)';
  if (combined.includes('faiza') || combined.includes('ফাইজা')) return 'ফাইজা (Faiza)';
  if (combined.includes('sajjad') || combined.includes('সাজ্জাদ')) return 'সাজ্জাদ (Sajjad)';
  if (combined.includes('shongshar') || combined.includes('সংসার') || combined.includes('nanu')) return 'পরিবার / সংসার';

  if (fallbackMember) {
    const cleaned = String(fallbackMember).trim();
    if (cleaned.toLowerCase().includes('sajjad')) return 'সাজ্জাদ (Sajjad)';
    return cleaned;
  }
  return '';
}

export function guessFolderAndSubFolder(text, destinationType = 'family') {
  if (!text) {
    return {
      folder: destinationType === 'biz_expense' ? 'অন্যান্য ব্যবসায়িক খরচ' : 'গৃহস্থালি ও নিত্য কেনাকাটা',
      subFolder: destinationType === 'biz_expense' ? 'সাধারণ খরচ' : 'নিত্য প্রয়োজনীয়'
    };
  }

  const t = String(text).normalize('NFC').toLowerCase();

  // 1. যাতায়াত ও পরিবহন (Transport & Travel)
  if (
    t.includes('auto') || t.includes('vara') || t.includes('ভাড়া') || t.includes('ভা ড়া') ||
    t.includes('honda') || t.includes('mottogram') || t.includes('sreenagar') || t.includes('sologhor') ||
    t.includes('dawan') || t.includes('jawa asa') || t.includes('rickshaw') || t.includes('রিকশা') ||
    t.includes('c to s') || t.includes('m to s') || t.includes('উবার') || t.includes('পাঠাও') ||
    t.includes('সিএনজি') || t.includes('বাস') || t.includes('তেল/অকটেন') || t.includes('ফুয়েল') ||
    t.includes('পেট্রোল') || t.includes('যাতায়াত') || t.includes('গাড়ি')
  ) {
    const folder = destinationType === 'biz_expense' ? 'যাতায়াত ও পরিবহন খরচ' : 'যাতায়াত ও পরিবহন';
    let subFolder = 'লোকাল যাতায়াত';
    if (t.includes('honda') || t.includes('বাইক')) subFolder = 'হোন্ডা / বাইক ভাড়া';
    else if (t.includes('auto') || t.includes('অটো')) subFolder = 'অটো রিকশা ভাড়া';
    else if (t.includes('fuel') || t.includes('তেল') || t.includes('পেট্রোল')) subFolder = 'জ্বালানি ও ফুয়েল';
    return { folder, subFolder };
  }

  // 2. চিকিৎসা ও ওষুধ (Health & Medicine)
  if (
    t.includes('oshod') || t.includes('famomax') || t.includes('tuspel') || t.includes('doctor') ||
    t.includes('serial') || t.includes('pad+ace') || t.includes('abroks') || t.includes('daipar') ||
    t.includes('ওষুধ') || t.includes('ঔষধ') || t.includes('ডাক্তার') || t.includes('হাসপাতাল') ||
    t.includes('ফার্মেসি') || t.includes('টেস্ট') || t.includes('pharma') || t.includes('med') ||
    t.includes('clinic') || t.includes('ডায়পার')
  ) {
    const folder = destinationType === 'biz_expense' ? 'জরুরি চিকিৎসা ও ফার্স্ট এইড' : 'পারিবারিক চিকিৎসা ও ওষুধ';
    let subFolder = 'ওষুধ ও ফার্মেসি';
    if (t.includes('doctor') || t.includes('serial') || t.includes('ডাক্তার')) subFolder = 'ডাক্তার সিরিয়াল ও ফি';
    else if (t.includes('daipar') || t.includes('ডায়পার')) subFolder = 'শিশুর ডায়পার ও বেবি কেয়ার';
    else if (t.includes('pad') || t.includes('ace')) subFolder = 'জরুরি ওষুধ ও ফার্স্ট এইড';
    return { folder, subFolder };
  }

  // 3. নাস্তা, খাবার, মিষ্টি ও স্ন্যাক্স (Snacks, Tea & Beverages)
  if (
    t.includes('cha') || t.includes('cha ') || t.includes('cha-') || t.includes('চা') ||
    t.includes('coffee') || t.includes('nescafe') || t.includes('nescafé') || t.includes('taza') ||
    t.includes('danu') || t.includes('ice cream') || t.includes('chop') || t.includes('puri') ||
    t.includes('bud') || t.includes('fochka') || t.includes('cake') || t.includes('choklet') ||
    t.includes('toast') || t.includes('biscuits') || t.includes('bread') || t.includes('roti') ||
    t.includes('chips') || t.includes('misti') || t.includes('মিষ্টি') || t.includes('ফুচকা') ||
    t.includes('বিস্কুট') || t.includes('কফি') || t.includes('কেক') || t.includes('চিপস')
  ) {
    const folder = destinationType === 'biz_expense' ? 'দোকান ও টিফিন খরচ' : 'নাস্তা, খাবার ও মিষ্টি';
    let subFolder = 'টিফিন ও হালকা নাস্তা';
    if (t.includes('cha') || t.includes('চা') || t.includes('coffee') || t.includes('কফি') || t.includes('danu')) subFolder = 'চা, কফি ও পানীয়';
    else if (t.includes('misti') || t.includes('মিষ্টি') || t.includes('cake') || t.includes('ice cream') || t.includes('choklet')) subFolder = 'মিষ্টি, কেক ও আইসক্রিম';
    else if (t.includes('bread') || t.includes('roti') || t.includes('toast') || t.includes('রুটি')) subFolder = 'রুটি, পাউরুটি ও বিস্কুট';
    else if (t.includes('puri') || t.includes('chop') || t.includes('fochka') || t.includes('ফুচকা')) subFolder = 'হালকা স্ট্রিটফুড ও নাস্তা';
    else if (t.includes('chips') || t.includes('চিপস')) subFolder = 'চিপস ও স্ন্যাক্স';
    return { folder, subFolder };
  }

  // 4. কাঁচাবাজার ও খাদ্যদ্রব্য (Bazaar, Vegetables, Meat, Groceries)
  if (
    t.includes('চাল') || t.includes('তেল') || t.includes('বাজার') || t.includes('মাছ') ||
    t.includes('সবজি') || t.includes('ডিম') || t.includes('grocery') || t.includes('মুরগি') ||
    t.includes('মাংস') || t.includes('গোশত') || t.includes('ডাল') || t.includes('আলু') ||
    t.includes('পেঁয়াজ') || t.includes('মসলা') || t.includes('দুধ') || t.includes('চিনি') ||
    t.includes('morgi') || t.includes('farom') || t.includes('dim') || t.includes('dudh') ||
    t.includes('gorur') || t.includes('morich') || t.includes('sosha') || t.includes('sosa') ||
    t.includes('gajor') || t.includes('bitroot') || t.includes('লেবু') || t.includes('লে বু') ||
    t.includes('রসুন') || t.includes('রশুভা') || t.includes('mosla') || t.includes('mosol') ||
    t.includes('chok bazaar') || t.includes('finish pati')
  ) {
    const folder = destinationType === 'biz_expense' ? 'দোকান ও টিফিন খরচ' : 'গৃহস্থালি ও নিত্য কেনাকাটা';
    let subFolder = 'কাঁচাবাজার ও সদাই';
    if (t.includes('morgi') || t.includes('farom') || t.includes('মুরগি') || t.includes('মাংস') || t.includes('মাছ')) subFolder = 'মাছ ও ব্রয়লার মুরগি';
    else if (t.includes('dim') || t.includes('ডিম')) subFolder = 'ডিম';
    else if (t.includes('dudh') || t.includes('দুধ') || t.includes('gorur')) subFolder = 'গরুর খাঁটি দুধ';
    else if (t.includes('morich') || t.includes('sosha') || t.includes('sosa') || t.includes('gajor') || t.includes('bitroot') || t.includes('লেবু') || t.includes('লে বু') || t.includes('সবজি')) subFolder = 'শাকসবজি ও সালাদ সামগ্রী';
    else if (t.includes('mosla') || t.includes('mosol') || t.includes('রসুন') || t.includes('রশুভা') || t.includes('মসলা')) subFolder = 'রান্নার মসলা ও সরঞ্জাম';
    else if (t.includes('finish pati') || t.includes('chok bazaar')) subFolder = 'চকবাজার সংসারের ফিনিশ সামগ্রী';
    return { folder, subFolder };
  }

  // 5. বিদ্যুৎ, গ্যাস, ওয়াইফাই ও ইউটিলিটি
  if (
    t.includes('গ্যাস') || t.includes('gas') || t.includes('lpg') || t.includes('এলপিজি') ||
    t.includes('সিলিন্ডার') || t.includes('cylinder') || t.includes('বিদ্যুৎ') || t.includes('কারেন্ট') ||
    t.includes('পানি') || t.includes('water') || t.includes('bill') || t.includes('wifi') ||
    t.includes('ওয়াইফাই') || t.includes('burner') || t.includes('চুলা') || t.includes('বার্নার')
  ) {
    const folder = destinationType === 'biz_expense' ? 'ইউটিলিটি ও বিল' : 'বিদ্যুৎ, গ্যাস ও ইউটিলিটি';
    let subFolder = 'মাসিক ইউটিলিটি বিল';
    if (t.includes('wifi') || t.includes('ওয়াইফাই') || t.includes('নেট')) subFolder = 'ওয়াইফাই ও ব্রডব্যান্ড বিল';
    else if (t.includes('burner') || t.includes('বার্নার') || t.includes('গ্যাস') || t.includes('চুলা')) subFolder = 'গ্যাসের চুলা ও বার্নার ফিটিং';
    else if (t.includes('বিদ্যুৎ') || t.includes('কারেন্ট')) subFolder = 'বিদ্যুৎ বিল';
    return { folder, subFolder };
  }

  // 6. পোশাক, পরিধান ও হিজাব (Clothing & Fashion)
  if (
    t.includes('chador') || t.includes('hijab') || t.includes('3pis') || t.includes('চাদর') ||
    t.includes('হিজাব') || t.includes('থ্রিপিস') || t.includes('কাপড়') || t.includes('জামা')
  ) {
    const folder = destinationType === 'biz_expense' ? 'অফিস সাপ্লাই ও স্টেশনারি' : 'পোশাক ও পরিধান';
    let subFolder = 'পোশাক ও কাপড়';
    if (t.includes('hijab') || t.includes('হিজাব')) subFolder = 'হিজাব ও বোরকা';
    else if (t.includes('3pis') || t.includes('থ্রিপিস')) subFolder = 'থ্রিপিস ও ড্রেস';
    else if (t.includes('chador') || t.includes('চাদর')) subFolder = 'চাদর ও শীতের পোশাক';
    return { folder, subFolder };
  }

  // 7. প্রসাধন, ব্যক্তিগত যত্ন ও লন্ড্রি (Personal Care & Laundry)
  if (
    t.includes('sampo') || t.includes('shampoo') || t.includes('powder') || t.includes('ghamachi') ||
    t.includes('rin') || t.includes('chol kata') || t.includes('khansama') || t.includes('সাবান') ||
    t.includes('শ্যাম্পু') || t.includes('চুল কাটা') || t.includes('লন্ড্রি')
  ) {
    const folder = destinationType === 'biz_expense' ? 'অফিস সাপ্লাই ও স্টেশনারি' : 'ব্যক্তিগত যত্ন ও প্রসাধন';
    let subFolder = 'প্রসাধন ও রূপচর্চা';
    if (t.includes('chol kata') || t.includes('khansama') || t.includes('চুল কাটা')) subFolder = 'সেলুন ও চুল কাটা';
    else if (t.includes('rin') || t.includes('লন্ড্রি') || t.includes('detergent')) subFolder = 'রিন পাউডার ও লন্ড্রি';
    else if (t.includes('sampo') || t.includes('shampoo')) subFolder = 'শ্যাম্পু ও হেয়ার কেয়ার';
    else if (t.includes('ghamachi') || t.includes('powder')) subFolder = 'ঘামাচি পাউডার ও স্কিন কেয়ার';
    return { folder, subFolder };
  }

  // 8. স্টেশনারি ও ইলেকট্রনিক্স এক্সেসরিজ
  if (
    t.includes('photo copy') || t.includes('photocopy') || t.includes('ফটোকপি') ||
    t.includes('screen protector') || t.includes('গ্লাস') || t.includes('কাগজ') || t.includes('খাতা')
  ) {
    const folder = destinationType === 'biz_expense' ? 'অফিস সাপ্লাই ও স্টেশনারি' : 'স্টেশনারি ও ইলেকট্রনিক্স';
    let subFolder = 'ফটোকপি ও স্টেশনারি';
    if (t.includes('screen protector')) subFolder = 'মোবাইল স্ক্রিন প্রটেক্টর';
    return { folder, subFolder };
  }

  // 9. দান ও সদকা
  if (t === 'dan' || t.includes('দান') || t.includes('সদকা') || t.includes('charity')) {
    const folder = destinationType === 'biz_expense' ? 'অন্যান্য ব্যবসায়িক খরচ' : 'দান ও সদকা';
    return { folder, subFolder: 'সদকা ও দান' };
  }

  // 10. বাড়ি ও দোকান ভাড়া
  if (t.includes('বাসা ভাড়া') || t.includes('দোকান ভাড়া') || t.includes('rent') || t.includes('গোডাউন')) {
    return {
      folder: destinationType === 'biz_expense' ? 'দোকান ও গোডাউন ভাড়া' : 'বাসা ও ফ্ল্যাট খরচ',
      subFolder: destinationType === 'biz_expense' ? 'দোকান ভাড়া' : 'মাসিক বাসা ভাড়া'
    };
  }

  // 11. বেতন ও স্টাফ
  if (t.includes('বেতন') || t.includes('salary') || t.includes('স্টাফ') || t.includes('মজুরি') || t.includes('কর্মচারী')) {
    return {
      folder: destinationType === 'biz_expense' ? 'কর্মচারী বেতন ও মজুরি' : 'গৃহকর্মী ও কাজের লোক',
      subFolder: 'মাসিক বেতন'
    };
  }

  return {
    folder: destinationType === 'biz_expense' ? 'অন্যান্য ব্যবসায়িক খরচ' : 'গৃহস্থালি ও নিত্য কেনাকাটা',
    subFolder: 'সাধারণ বিবিধ খরচ'
  };
}
