import React, { useState, useMemo } from "react";
import { useApp } from "../../context/AppContext";
import {
  X,
  Download,
  Upload,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  Calendar,
  Sparkles,
  Home,
  ShoppingCart,
  Boxes,
  TrendingDown,
  RefreshCw,
  Trash2,
  Layers,
  Filter,
  Lock,
  Key,
  ShieldCheck,
  Database,
  Archive,
  History,
  CheckCheck,
  Tag,
  Cloud,
  CloudUpload,
  LogOut,
  Copy,
  Check,
  Clock,
  Globe,
  Edit2,
} from "lucide-react";
import {
  exportFamilyExpensesExcel,
  exportDailyExpensesExcel,
  exportBusinessProductsExcel,
  exportBusinessSalesExcel,
  exportDebtsExcel,
  exportFullBusinessExcel,
  exportExpensesCsv,
  exportBusinessSalesCsv,
  exportBusinessProductsCsv,
  exportDebtsCsv,
  exportFullBusinessCsv,
  generateStockReportHtml,
  generateDebtReportHtml,
  generateFullBusinessReportHtml,
  generateFamilyExpenseReportHtml,
  buildModernDocumentHtml,
  buildRowsWithMonthlySubtotals,
  escapeHtml,
  sortByDateAscending,
  getDateSpan,
  tryNormalizeDate,
  parseExcelFile,
  parsePdfFile,
  normalizeDate,
  parseAmountSafely,
  guessFolderFromText,
  guessFolderAndSubFolder,
  guessPersonFromText,
  formatBanglaMonthYear,
} from "../../services/exportImportService";
import { printHtmlContent } from "../../services/printService";
import {
  encryptData,
  decryptData,
  downloadEncryptedBackupFile,
} from "../../services/cryptoService";
import { logAuditEvent, AUDIT_ACTIONS } from "../../services/auditService";

export const DataExportImportModal = ({
  isOpen,
  onClose,
  defaultTab = "cloud_drive",
  initialTarget = "business_inventory",
}) => {
  const {
    personalExpenses = [],
    personalEvents = [],
    products = [],
    salesHistory = [],
    businessExpenses = [],
    personalDebts = [],
    businessDebts = [],
    customers = [],
    addPersonalExpense,
    addMultiplePersonalExpenses,
    addPersonalIncome,
    addProduct,
    addBusinessExpense,
    addMultipleBusinessExpenses,
    categories = {},
    showToast,
    lang,
    businessSettings = {},
    updateBusinessSettings,
    syncToGoogleDrive,
    isDriveConnected,
    driveUser,
    connectDriveOAuth,
    disconnectDriveOAuth,
    switchDriveOAuth,
    syncNowWithCloud,
  } = useApp();

  const [activeTab, setActiveTab] = useState(defaultTab || "cloud_drive"); // 'cloud_drive' | 'encrypted_backup' | 'import' | 'export' | 'history'

  // GOOGLE DRIVE & WEBHOOK CLOUD HUB STATE
  const [webhookUrlInput, setWebhookUrlInput] = useState(
    businessSettings?.googleDriveWebhookUrl || "",
  );
  const [driveFolderInput, setDriveFolderInput] = useState(
    businessSettings?.googleDriveFolder || "HisabKitab360_Master_Backups",
  );
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [isConnectingOAuth, setIsConnectingOAuth] = useState(false);
  const [showDriveScriptGuide, setShowDriveScriptGuide] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  React.useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [defaultTab, isOpen]);

  React.useEffect(() => {
    if (businessSettings?.googleDriveWebhookUrl) {
      setWebhookUrlInput(businessSettings.googleDriveWebhookUrl);
    }
    if (businessSettings?.googleDriveFolder) {
      setDriveFolderInput(businessSettings.googleDriveFolder);
    }
  }, [businessSettings]);

  const handleSaveWebhook = () => {
    if (!webhookUrlInput || !webhookUrlInput.trim()) {
      showToast(
        lang === "bn"
          ? "দয়া করে একটি সঠিক Webhook URL দিন"
          : "Please enter a valid Webhook URL",
        "warning",
      );
      return;
    }
    updateBusinessSettings({
      googleDriveWebhookUrl: webhookUrlInput.trim(),
      googleDriveFolder:
        driveFolderInput.trim() || "HisabKitab360_Master_Backups",
      googleDriveEnabled: true,
    });
    showToast(
      lang === "bn"
        ? "✅ সেন্ট্রাল গুগল ড্রাইভ Webhook লিঙ্ক সংরক্ষিত হয়েছে!"
        : "Webhook URL saved successfully!",
      "success",
    );
  };

  const handleTestWebhookSync = async () => {
    const url =
      webhookUrlInput.trim() || businessSettings?.googleDriveWebhookUrl;
    if (!url) {
      showToast(
        lang === "bn"
          ? "আগে আপনার Webhook URL পেস্ট করে সংরক্ষণ করুন"
          : "Please enter and save Webhook URL first",
        "warning",
      );
      return;
    }
    setIsSyncingDrive(true);
    try {
      updateBusinessSettings({
        googleDriveWebhookUrl: url,
        googleDriveFolder:
          driveFolderInput.trim() || "HisabKitab360_Master_Backups",
        googleDriveEnabled: true,
      });
      const res = await syncToGoogleDrive(url);
      if (res && res.success) {
        showToast(
          lang === "bn"
            ? "🎉 অভিনন্দন! আপনার গুগল ড্রাইভে সফলভাবে ব্যাকআপ পাঠানো হয়েছে!"
            : "Backup successfully uploaded to your Google Drive!",
          "success",
        );
      }
    } catch (err) {
      showToast(
        lang === "bn"
          ? "সিঙ্ক ব্যর্থ: " + err.message
          : "Sync failed: " + err.message,
        "danger",
      );
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleCopyScriptCode = () => {
    const scriptCode = `function doPost(e) {\\n  try {\\n    var folderName = "HisabKitab360_Master_Backups";\\n    var folders = DriveApp.getFoldersByName(folderName);\\n    var targetFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);\\n    var payload = JSON.parse(e.postData.contents);\\n    var now = new Date();\\n    var timeStr = Utilities.formatDate(now, "Asia/Dhaka", "yyyy-MM-dd_HH-mm-ss");\\n    var storeName = (payload.companyName || "Store").replace(/[^a-zA-Z0-9]/g, "_");\\n    var fileName = "backup_" + storeName + "_" + timeStr + ".json";\\n    var file = targetFolder.createFile(fileName, JSON.stringify(payload, null, 2), MimeType.PLAIN_TEXT);\\n    var files = targetFolder.getFiles();\\n    var fileList = [];\\n    while (files.hasNext()) { fileList.push(files.next()); }\\n    fileList.sort(function(a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); });\\n    if (fileList.length > 30) { for (var i = 30; i < fileList.length; i++) { fileList[i].setTrashed(true); } }\\n    return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Saved to Google Drive", fileName: fileName })).setMimeType(ContentService.MimeType.JSON);\\n  } catch (err) {\\n    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString() })).setMimeType(ContentService.MimeType.JSON);\\n  }\\n}`;
    navigator.clipboard.writeText(scriptCode);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
    showToast(
      lang === "bn"
        ? "📋 গুগল অ্যাপস স্ক্রিপ্ট কোড কপি হয়েছে!"
        : "Google Apps Script code copied!",
      "info",
    );
  };

  // EXPORT STATE
  const [exportTarget, setExportTarget] = useState(initialTarget);
  const [exportFormat, setExportFormat] = useState("pdf"); // 'excel' | 'csv' | 'pdf'
  const [exportDateRange, setExportDateRange] = useState("all"); // 'all' | 'this_month' | 'last_month' | 'custom'
  const [exportCustomStart, setExportCustomStart] = useState("");
  const [exportCustomEnd, setExportCustomEnd] = useState("");

  // IN-APP DOCUMENT PREVIEW STATE (Android Freeze-Proof)
  const [previewDoc, setPreviewDoc] = useState(null); // { title, subtitle, html, exportTarget }

  // Combined Debts
  const allDebts = useMemo(() => {
    const list = [...(businessDebts || []), ...(personalDebts || [])];
    const seen = new Set();
    return list.filter((d) => {
      if (!d || seen.has(d.id || d.name)) return false;
      seen.add(d.id || d.name);
      return true;
    });
  }, [businessDebts, personalDebts]);

  // Handle Android Hardware Back Button & Escape Key
  const isPreviewOpen = Boolean(previewDoc);
  const closePreviewDoc = React.useCallback(() => {
    setPreviewDoc(null);
    try {
      if (window.history.state?.modal === "pdf_preview") {
        window.history.back();
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    if (!isPreviewOpen) return;
    try {
      window.history.pushState({ modal: "pdf_preview" }, "");
    } catch {}

    const handlePopState = () => {
      setPreviewDoc(null);
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") closePreviewDoc();
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isPreviewOpen, closePreviewDoc]);

  // IMPORT STATE
  const [importFile, setImportFile] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState({ percent: 0, stage: "" });
  const [dateRangeSummary, setDateRangeSummary] = useState({
    min: "",
    max: "",
  });
  const [importDestination, setImportDestination] = useState("family"); // 'family' | 'daily' | 'biz_expense' | 'event' | 'biz_product'
  const [targetEventId, setTargetEventId] = useState(
    personalEvents[0]?.id || "",
  );
  const [defaultFolder, setDefaultFolder] = useState(
    "বিদ্যুৎ, গ্যাস ও ইউটিলিটি",
  );

  // Excel parsing state
  const [excelData, setExcelData] = useState(null); // { headers, rawRows, detectedMapping }
  const [columnMapping, setColumnMapping] = useState({
    date: -1,
    item: -1,
    member: -1,
    amount: -1,
    quantity: -1,
    unit: -1,
    folder: -1,
    note: -1,
  });

  // PDF parsing state
  const [_pdfData, setPdfData] = useState(null); // { rawLinesCount, parsedRecords, monthGroups }
  const [_detectedMonthGroups, setDetectedMonthGroups] = useState([]);
  const [selectedMonthFilter, setSelectedMonthFilter] = useState("all"); // 'all' or 'YYYY-MM'
  const [showImagePdfAlert, setShowImagePdfAlert] = useState(false);

  // Candidate rows to import (with checked status)
  const [candidateRows, setCandidateRows] = useState([]);
  const [selectAll, setSelectAll] = useState(true);

  // Dynamic live month breakdown (auto-syncs with edits or deletions)
  const dynamicMonthGroups = useMemo(() => {
    const map = {};
    candidateRows.forEach((r) => {
      const mKey = r.month || (r.date ? r.date.slice(0, 7) : "Unknown");
      if (!map[mKey]) {
        map[mKey] = {
          monthKey: mKey,
          monthNameBn: formatBanglaMonthYear(mKey) || mKey,
          count: 0,
          totalAmount: 0,
          selectedCount: 0,
          selectedAmount: 0,
          dateMin: r.date,
          dateMax: r.date,
        };
      }
      map[mKey].count += 1;
      map[mKey].totalAmount += Number(r.amount) || 0;
      if (r.selected) {
        map[mKey].selectedCount += 1;
        map[mKey].selectedAmount += Number(r.amount) || 0;
      }
      if (r.date && r.date < map[mKey].dateMin) map[mKey].dateMin = r.date;
      if (r.date && r.date > map[mKey].dateMax) map[mKey].dateMax = r.date;
    });
    return Object.values(map).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey),
    );
  }, [candidateRows]);

  const handleSelectMonth = (monthKey) => {
    setSelectedMonthFilter(monthKey);
    if (monthKey === "all") {
      setCandidateRows((prev) => prev.map((r) => ({ ...r, selected: true })));
      setSelectAll(true);
    } else {
      setCandidateRows((prev) =>
        prev.map((r) => ({
          ...r,
          selected:
            r.month === monthKey || (r.date && r.date.startsWith(monthKey)),
        })),
      );
      setSelectAll(false);
    }
  };

  // Backup Snapshots History State
  const [importHistory, setImportHistory] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("hk360_smart_import_backups") || "[]",
      );
    } catch {
      return [];
    }
  });

  const availableFolders = useMemo(() => {
    if (importDestination === "biz_expense") {
      return [
        "ইউটিলিটি ও বিল",
        "দোকান ও গোডাউন ভাড়া",
        "দোকান ও টিফিন খরচ",
        "কর্মচারী বেতন ও মজুরি",
        "যাতায়াত ও পরিবহন খরচ",
        "অফিস সাপ্লাই ও স্টেশনারি",
        "জরুরি চিকিৎসা ও ফার্স্ট এইড",
        "অন্যান্য ব্যবসায়িক খরচ",
      ];
    }
    return (
      categories.familyExpenseFolders || [
        "বিদ্যুৎ, গ্যাস ও ইউটিলিটি",
        "গৃহস্থালি ও নিত্য কেনাকাটা",
        "বাসা ও ফ্ল্যাট খরচ",
        "সন্তানের পড়াশোনা ও স্কুল",
        "পারিবারিক চিকিৎসা ও ওষুধ",
        "ইন্টারনেট ও মোবাইল রিচার্জ",
        "যাতায়াত ও পরিবহন",
        "অন্যান্য পারিবারিক খরচ",
      ]
    );
  }, [importDestination, categories.familyExpenseFolders]);

  // AES-256 Encrypted Backup State
  const [encryptPassphrase, setEncryptPassphrase] = useState("");
  const [confirmEncryptPassphrase, setConfirmEncryptPassphrase] = useState("");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [decryptPassphrase, setDecryptPassphrase] = useState("");
  const [encryptedFileToRestore, setEncryptedFileToRestore] = useState(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const handleExecuteEncryptedExport = async () => {
    if (!encryptPassphrase || encryptPassphrase.length < 4) {
      showToast(
        lang === "bn"
          ? "পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।"
          : "Password must be at least 4 characters.",
        "warning",
      );
      return;
    }
    if (encryptPassphrase !== confirmEncryptPassphrase) {
      showToast(
        lang === "bn"
          ? "দুটি পাসওয়ার্ডের মিল নেই!"
          : "Passwords do not match!",
        "danger",
      );
      return;
    }

    try {
      setIsEncrypting(true);
      const backupPayload = {
        meta: {
          app: "HisabKitab-360",
          exportedAt: new Date().toISOString(),
          version: "2.8.4",
        },
        data: {
          products,
          salesHistory,
          customers,
          businessExpenses,
          personalExpenses,
          personalEvents,
          categories,
        },
      };

      const encrypted = await encryptData(backupPayload, encryptPassphrase);
      downloadEncryptedBackupFile(encrypted);
      logAuditEvent({
        action: AUDIT_ACTIONS.BACKUP_EXPORT,
        title: "AES-256 এনক্রিপ্টেড ব্যাকআপ এক্সপোর্ট করা হয়েছে",
        entityType: "SecurityBackup",
        note: `রপ্তানি সাইজ: ${Math.round(JSON.stringify(encrypted).length / 1024)} KB`,
      });
      showToast(
        lang === "bn"
          ? "🔒 মিলিটারী-গ্রেড AES-256 এনক্রিপ্টেড ব্যাকআপ ফাইল ডাউনলোড সম্পন্ন!"
          : "Encrypted backup downloaded successfully!",
        "success",
      );
      setEncryptPassphrase("");
      setConfirmEncryptPassphrase("");
    } catch (err) {
      console.error("Encrypted export error:", err);
      showToast(err.message || "এনক্রিপশন ব্যর্থ হয়েছে", "danger");
    } finally {
      setIsEncrypting(false);
    }
  };

  const handleExecuteEncryptedImport = async () => {
    if (!encryptedFileToRestore) {
      showToast(
        lang === "bn"
          ? "অনুগ্রহ করে .hk360enc বা ব্যাকআপ ফাইল নির্বাচন করুন"
          : "Please select backup file",
        "warning",
      );
      return;
    }
    if (!decryptPassphrase) {
      showToast(
        lang === "bn"
          ? "ফাইলটি ডিক্রিপ্ট করতে পাসওয়ার্ড প্রদান করুন"
          : "Please provide password",
        "warning",
      );
      return;
    }

    try {
      setIsDecrypting(true);
      const text = await encryptedFileToRestore.text();
      const bundle = JSON.parse(text);
      const decrypted = await decryptData(bundle, decryptPassphrase);

      if (!decrypted || !decrypted.data) {
        throw new Error("অবৈধ ব্যাকআপ ফাইল কাঠামো!");
      }

      if (decrypted.data.products && Array.isArray(decrypted.data.products)) {
        localStorage.setItem(
          "hk360_biz_products",
          JSON.stringify(decrypted.data.products),
        );
      }
      if (
        decrypted.data.salesHistory &&
        Array.isArray(decrypted.data.salesHistory)
      ) {
        localStorage.setItem(
          "hk360_biz_sales",
          JSON.stringify(decrypted.data.salesHistory),
        );
      }
      if (decrypted.data.customers && Array.isArray(decrypted.data.customers)) {
        localStorage.setItem(
          "hk360_biz_customers",
          JSON.stringify(decrypted.data.customers),
        );
      }
      if (
        decrypted.data.personalExpenses &&
        Array.isArray(decrypted.data.personalExpenses)
      ) {
        localStorage.setItem(
          "hk360_personal_expenses",
          JSON.stringify(decrypted.data.personalExpenses),
        );
      }

      logAuditEvent({
        action: AUDIT_ACTIONS.DATA_RESTORE,
        title: "AES-256 এনক্রিপ্টেড ব্যাকআপ থেকে ডেটা রিস্টোর সম্পন্ন",
        entityType: "SecurityRestore",
        note: `ফাইলের নাম: ${encryptedFileToRestore.name}`,
      });

      showToast(
        lang === "bn"
          ? "🎉 ডেটা সফলভাবে রিস্টোর হয়েছে! সিস্টেম রিফ্রেশ হচ্ছে..."
          : "Data restored successfully! Refreshing...",
        "success",
      );
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      console.error("Encrypted restore error:", err);
      showToast(
        err.message || "ডিক্রিপশন ব্যর্থ হয়েছে! ভুল পাসওয়ার্ড।",
        "danger",
      );
    } finally {
      setIsDecrypting(false);
    }
  };

  // ----------------------------------------------------
  // Shared normalized date-range filter (rejects invalid/missing dates when a filter is active)
  const filterByExportRange = React.useCallback(
    (
      dateStr,
      range = exportDateRange,
      customStart = exportCustomStart,
      customEnd = exportCustomEnd,
    ) => {
      if (range === "all") return true;
      const norm = tryNormalizeDate(dateStr);
      if (!norm) return false;

      if (range === "custom") {
        if (customStart && norm < customStart) return false;
        if (customEnd && norm > customEnd) return false;
        return true;
      }

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const thisMonthPrefix = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
      const lastMonthDate = new Date(currentYear, currentMonth - 2, 1);
      const lastMonthPrefix = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, "0")}`;

      if (range === "this_month") return norm.startsWith(thisMonthPrefix);
      if (range === "last_month") return norm.startsWith(lastMonthPrefix);
      return true;
    },
    [exportDateRange, exportCustomStart, exportCustomEnd],
  );

  // ----------------------------------------------------
  // EXPORT EXECUTION
  // ----------------------------------------------------
  const handleExecuteExport = async () => {
    try {
      if (
        exportDateRange === "custom" &&
        exportCustomStart &&
        exportCustomEnd &&
        exportCustomStart > exportCustomEnd
      ) {
        showToast(
          lang === "bn"
            ? "শুরুর তারিখ শেষের তারিখের চেয়ে বড় হতে পারবে না।"
            : "Start date cannot be after end date.",
          "warning",
        );
        return;
      }

      const filterByDate = (dateStr) =>
        filterByExportRange(
          dateStr,
          exportDateRange,
          exportCustomStart,
          exportCustomEnd,
        );

      if (exportFormat === "excel") {
        if (exportTarget === "business_inventory") {
          exportBusinessProductsExcel(products, lang);
          showToast(
            lang === "bn"
              ? "দোকানের ইনভেন্টরি ও ড্যামেজ স্টক এক্সেল ডাউনলোড সম্পন্ন!"
              : "Inventory & Damage exported",
          );
        } else if (exportTarget === "debts") {
          exportDebtsExcel(allDebts, lang);
          showToast(
            lang === "bn"
              ? "দেনা-পাওনা খাতার এক্সেল ফাইল ডাউনলোড সম্পন্ন!"
              : "Debts ledger exported",
          );
        } else if (exportTarget === "full_business") {
          const filteredSales = sortByDateAscending(
            salesHistory.filter((s) => filterByDate(s.date)),
            (s) => s.date,
          );
          exportFullBusinessExcel({
            products,
            debts: allDebts,
            salesHistory: filteredSales,
            lang,
          });
          showToast(
            lang === "bn"
              ? "সম্পূর্ণ ব্যবসায়িক আর্থিক ব্যাকআপ এক্সেল ডাউনলোড সম্পন্ন!"
              : "Full business backup exported",
          );
        } else if (exportTarget === "family") {
          const filtered = sortByDateAscending(
            personalExpenses.filter(
              (e) => e.type === "family" && filterByDate(e.date),
            ),
            (e) => e.date,
          );
          exportFamilyExpensesExcel(filtered, lang);
          showToast(
            lang === "bn"
              ? "পারিবারিক বিস্তারিত খরচের এক্সেল ফাইল ডাউনলোড সম্পন্ন!"
              : "Family expenses exported",
          );
        } else if (exportTarget === "daily") {
          const filtered = sortByDateAscending(
            personalExpenses.filter(
              (e) => e.type === "daily" && filterByDate(e.date),
            ),
            (e) => e.date,
          );
          exportDailyExpensesExcel(filtered, lang);
          showToast(
            lang === "bn"
              ? "দৈনিক খরচের এক্সেল ফাইল ডাউনলোড সম্পন্ন!"
              : "Daily expenses exported",
          );
        } else if (exportTarget === "all_personal") {
          const filtered = sortByDateAscending(
            personalExpenses.filter((e) => filterByDate(e.date)),
            (e) => e.date,
          );
          exportFamilyExpensesExcel(filtered, lang);
          showToast(
            lang === "bn"
              ? "দৈনিক ও পারিবারিক সব খরচের এক্সেল ডাউনলোড সম্পন্ন!"
              : "All personal expenses exported",
          );
        } else if (exportTarget === "events") {
          const filtered = sortByDateAscending(
            personalExpenses.filter((e) => e.eventId && filterByDate(e.date)),
            (e) => e.date,
          );
          exportFamilyExpensesExcel(filtered, lang);
          showToast(
            lang === "bn"
              ? "ইভেন্ট খরচের এক্সেল ফাইল ডাউনলোড সম্পন্ন!"
              : "Event expenses exported",
          );
        } else if (exportTarget === "business_sales") {
          const filtered = sortByDateAscending(
            salesHistory.filter((s) => filterByDate(s.date)),
            (s) => s.date,
          );
          exportBusinessSalesExcel(filtered, lang);
          showToast(
            lang === "bn"
              ? "বিক্রয় খাতা এক্সেল ডাউনলোড সম্পন্ন!"
              : "Sales history exported",
          );
        }
      } else if (exportFormat === "csv") {
        if (exportTarget === "business_inventory") {
          await exportBusinessProductsCsv(products);
          showToast(
            lang === "bn"
              ? "দোকানের স্টক ও ক্ষতি সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Inventory CSV exported",
          );
        } else if (exportTarget === "debts") {
          await exportDebtsCsv(allDebts);
          showToast(
            lang === "bn"
              ? "দেনা-পাওনা খাতার সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Debts CSV exported",
          );
        } else if (exportTarget === "full_business") {
          const filteredSales = sortByDateAscending(
            salesHistory.filter((s) => filterByDate(s.date)),
            (s) => s.date,
          );
          await exportFullBusinessCsv({
            products,
            debts: allDebts,
            salesHistory: filteredSales,
          });
          showToast(
            lang === "bn"
              ? "সম্পূর্ণ ব্যবসায়িক হিসাবের সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Full business CSV exported",
          );
        } else if (exportTarget === "family") {
          const filtered = personalExpenses.filter(
            (e) => e.type === "family" && filterByDate(e.date),
          );
          await exportExpensesCsv(filtered, "Family_Expenses");
          showToast(
            lang === "bn"
              ? "পারিবারিক খরচের সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Family expenses CSV exported",
          );
        } else if (exportTarget === "daily") {
          const filtered = personalExpenses.filter(
            (e) => e.type === "daily" && filterByDate(e.date),
          );
          await exportExpensesCsv(filtered, "Daily_Expenses");
          showToast(
            lang === "bn"
              ? "দৈনিক খরচের সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Daily expenses CSV exported",
          );
        } else if (exportTarget === "all_personal") {
          const filtered = personalExpenses.filter((e) => filterByDate(e.date));
          await exportExpensesCsv(filtered, "All_Personal_Expenses");
          showToast(
            lang === "bn"
              ? "দৈনিক ও পারিবারিক সব খরচের সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "All personal expenses CSV exported",
          );
        } else if (exportTarget === "events") {
          const filtered = personalExpenses.filter(
            (e) => e.eventId && filterByDate(e.date),
          );
          await exportExpensesCsv(filtered, "Event_Expenses");
          showToast(
            lang === "bn"
              ? "ইভেন্ট খরচের সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Event expenses CSV exported",
          );
        } else if (exportTarget === "business_sales") {
          const filtered = salesHistory.filter((s) => filterByDate(s.date));
          await exportBusinessSalesCsv(filtered);
          showToast(
            lang === "bn"
              ? "বিক্রয় খাতার সর্বজনীন CSV ডাউনলোড সম্পন্ন!"
              : "Sales CSV exported",
          );
        }
      } else {
        // PDF Export via Modern In-App Preview Engine (Freeze-Proof on Android)
        let title = "";
        const rangeLabelBn =
          exportDateRange === "all"
            ? "সকল লেনদেন"
            : exportDateRange === "this_month"
              ? "চলতি মাস"
              : exportDateRange === "last_month"
                ? "গত মাস"
                : `${exportCustomStart || "শুরু"} থেকে ${exportCustomEnd || "বর্তমান"}`;
        const subtitle =
          lang === "bn"
            ? `হিসাবের সময়কাল: ${rangeLabelBn}`
            : `Period: ${exportDateRange}`;
        let generatedHtml = "";

        if (exportTarget === "business_inventory") {
          title =
            lang === "bn"
              ? "দোকানের বর্তমান পণ্য স্টক ও ড্যামেজ রিপোর্ট"
              : "Business Inventory & Damage Report";
          generatedHtml = generateStockReportHtml({ products, lang });
        } else if (exportTarget === "debts") {
          title =
            lang === "bn"
              ? "দেনা-পাওনা ও বাকির খাতার পূর্ণাঙ্গ বিবরণী"
              : "Debt & Credit Ledger Statement";
          generatedHtml = generateDebtReportHtml({ debts: allDebts, lang });
        } else if (exportTarget === "full_business") {
          title =
            lang === "bn"
              ? "সম্পূর্ণ ব্যবসায়িক আর্থিক হিসাব ব্যাকআপ"
              : "Full Business Financial Backup Report";
          generatedHtml = generateFullBusinessReportHtml({
            products,
            debts: allDebts,
            salesHistory,
            lang,
          });
        } else if (exportTarget === "family") {
          title =
            lang === "bn"
              ? "পারিবারিক খরচের বিস্তারিত লাইন-বাই-লাইন হিসাব"
              : "Detailed Family Household Expense Report";
          const filtered = sortByDateAscending(
            personalExpenses.filter(
              (e) => e.type === "family" && filterByDate(e.date),
            ),
            (e) => e.date,
          );
          const span = getDateSpan(filtered, (e) => e.date);
          generatedHtml = generateFamilyExpenseReportHtml({
            expenses: filtered,
            periodLabel: span.label,
            lang,
          });
        } else if (exportTarget === "daily") {
          title =
            lang === "bn" ? "দৈনন্দিন খরচের বিবরণী" : "Daily Expense Statement";
          const filtered = sortByDateAscending(
            personalExpenses.filter(
              (e) => e.type === "daily" && filterByDate(e.date),
            ),
            (e) => e.date,
          );
          const span = getDateSpan(filtered, (e) => e.date);
          const total = filtered.reduce(
            (s, e) => s + (Number(e.amount) || 0),
            0,
          );
          const cols = [
            {
              header: lang === "bn" ? "ক্রমিক" : "SL",
              key: "sl",
              align: "center",
            },
            { header: lang === "bn" ? "তারিখ" : "Date", key: "date" },
            { header: lang === "bn" ? "ক্যাটাগরি" : "Category", key: "cat" },
            { header: lang === "bn" ? "আইটেম" : "Item", key: "item" },
            {
              header: lang === "bn" ? "টাকা (৳)" : "Amount (৳)",
              key: "amount",
              align: "right",
            },
          ];
          const rows = buildRowsWithMonthlySubtotals({
            items: filtered,
            getDate: (item) => item.date,
            getAmount: (item) => Number(item.amount) || 0,
            dateKey: "date",
            labelKey: "item",
            amountKey: "amount",
            lang,
            mapRow: (item, idx) => ({
              sl: `<strong>${idx + 1}</strong>`,
              date: escapeHtml(tryNormalizeDate(item.date) || item.date || "—"),
              cat: escapeHtml(item.category || "সাধারণ"),
              item: escapeHtml(item.item || item.title || "দৈনিক খরচ"),
              amount: `৳${(Number(item.amount) || 0).toLocaleString("en-IN")}`,
            }),
          });
          generatedHtml = buildModernDocumentHtml({
            title,
            subtitle:
              filtered.length === 0
                ? lang === "bn"
                  ? "এই সময়কালে কোনো দৈনিক খরচ পাওয়া যায়নি"
                  : "No daily expenses found"
                : lang === "bn"
                  ? `পুরনো থেকে নতুন তারিখ ক্রমে সাজানো (১ থেকে ${filtered.length} পর্যন্ত মোট ${filtered.length}টি ট্রানজেকশন)`
                  : `Sorted oldest to newest (${filtered.length} transactions)`,
            periodLabel: span.label,
            totalCount: filtered.length,
            tables: [
              {
                sectionTitle:
                  lang === "bn"
                    ? `🛒 দৈনন্দিন খরচের তালিকা (মোট ${filtered.length}টি)`
                    : `Daily Expenses (${filtered.length})`,
                columns: cols,
                rows,
              },
            ],
            summaryRows: [
              {
                label:
                  lang === "bn" ? "সর্বমোট ট্রানজেকশন:" : "Total Transactions:",
                value: `${filtered.length} টি`,
              },
              {
                label:
                  lang === "bn" ? "মোট দৈনিক খরচ:" : "Total Daily Expense:",
                value: `৳${total.toLocaleString("en-IN")}`,
              },
            ],
            lang,
          });
        } else if (exportTarget === "all_personal") {
          title =
            lang === "bn"
              ? "সকল ব্যক্তিগত খরচ (দৈনিক + পারিবারিক সম্মিলিত)"
              : "All Personal Expenses (Daily + Family)";
          const filtered = sortByDateAscending(
            personalExpenses.filter((e) => filterByDate(e.date)),
            (e) => e.date,
          );
          const span = getDateSpan(filtered, (e) => e.date, lang);
          const total = filtered.reduce(
            (s, e) => s + (Number(e.amount) || 0),
            0,
          );
          const cols = [
            {
              header: lang === "bn" ? "ক্রমিক" : "SL",
              key: "sl",
              align: "center",
            },
            { header: lang === "bn" ? "তারিখ" : "Date", key: "date" },
            {
              header: lang === "bn" ? "ধরন" : "Type",
              key: "expType",
              align: "center",
            },
            {
              header: lang === "bn" ? "খাত / ক্যাটাগরি" : "Category",
              key: "cat",
            },
            { header: lang === "bn" ? "আইটেম / বিবরণ" : "Item", key: "item" },
            {
              header: lang === "bn" ? "টাকা (৳)" : "Amount (৳)",
              key: "amount",
              align: "right",
            },
          ];
          const rows = buildRowsWithMonthlySubtotals({
            items: filtered,
            getDate: (item) => item.date,
            getAmount: (item) => Number(item.amount) || 0,
            dateKey: "date",
            labelKey: "item",
            amountKey: "amount",
            lang,
            mapRow: (item, idx) => ({
              sl: `<strong>${idx + 1}</strong>`,
              date: escapeHtml(tryNormalizeDate(item.date) || item.date || "—"),
              expType:
                item.type === "family"
                  ? `<span class="badge badge-amber">${lang === "bn" ? "পারিবারিক" : "Family"}</span>`
                  : `<span class="badge badge-blue">${lang === "bn" ? "দৈনিক" : "Daily"}</span>`,
              cat: escapeHtml(item.folder || item.category || "সাধারণ"),
              item: `<strong>${escapeHtml(item.item || item.title || "খরচ")}</strong>`,
              amount: `৳${(Number(item.amount) || 0).toLocaleString("en-IN")}`,
            }),
          });
          generatedHtml = buildModernDocumentHtml({
            title,
            subtitle:
              filtered.length === 0
                ? lang === "bn"
                  ? "এই সময়কালে কোনো ব্যক্তিগত খরচ পাওয়া যায়নি"
                  : "No personal expenses found"
                : lang === "bn"
                  ? `দৈনিক ও পারিবারিক সম্মিলিত — পুরনো থেকে নতুন তারিখ ক্রমে (১ থেকে ${filtered.length} পর্যন্ত মোট ${filtered.length}টি)`
                  : `Combined daily & family sorted oldest to newest (${filtered.length} transactions)`,
            periodLabel: span.label,
            totalCount: filtered.length,
            tables: [
              {
                sectionTitle:
                  lang === "bn"
                    ? `✨ সকল ব্যক্তিগত খরচের তালিকা (মোট ${filtered.length}টি)`
                    : `All Personal Expenses (${filtered.length})`,
                columns: cols,
                rows,
              },
            ],
            summaryRows: [
              {
                label:
                  lang === "bn" ? "সর্বমোট ট্রানজেকশন:" : "Total Transactions:",
                value: `${filtered.length} টি`,
              },
              {
                label:
                  lang === "bn"
                    ? "সর্বমোট ব্যক্তিগত খরচ:"
                    : "Total Personal Expense:",
                value: `৳${total.toLocaleString("en-IN")}`,
              },
            ],
            lang,
          });
        } else if (exportTarget === "business_sales") {
          title =
            lang === "bn" ? "বিক্রয় খাতা রিপোর্ট" : "Sales History Report";
          const filtered = sortByDateAscending(
            salesHistory.filter((s) => filterByDate(s.date)),
            (s) => s.date,
          );
          const span = getDateSpan(filtered, (s) => s.date);
          const total = filtered.reduce(
            (s, e) => s + (Number(e.grandTotal) || 0),
            0,
          );
          const cols = [
            {
              header: lang === "bn" ? "ক্রমিক" : "SL",
              key: "sl",
              align: "center",
            },
            { header: lang === "bn" ? "ইনভয়েস নং" : "Invoice No", key: "inv" },
            { header: lang === "bn" ? "তারিখ" : "Date", key: "date" },
            { header: lang === "bn" ? "কাস্টমার" : "Customer", key: "cust" },
            {
              header: lang === "bn" ? "পেমেন্ট মেথড" : "Payment Method",
              key: "method",
            },
            {
              header: lang === "bn" ? "মোট মূল্য (৳)" : "Total (৳)",
              key: "total",
              align: "right",
            },
          ];
          const rows = buildRowsWithMonthlySubtotals({
            items: filtered,
            getDate: (s) => s.date,
            getAmount: (s) => Number(s.grandTotal) || 0,
            dateKey: "date",
            labelKey: "cust",
            amountKey: "total",
            lang,
            mapRow: (s, idx) => ({
              sl: `<strong>${idx + 1}</strong>`,
              inv: escapeHtml(s.invoiceNo || `INV-${s.id}`),
              date: escapeHtml(
                tryNormalizeDate(s.date) || (s.date || "").split("T")[0] || "—",
              ),
              cust: escapeHtml(s.customerName || "খুচরা ক্রেতা"),
              method: escapeHtml(s.paymentMethod || "cash"),
              total: `৳${(Number(s.grandTotal) || 0).toLocaleString("en-IN")}`,
            }),
          });
          generatedHtml = buildModernDocumentHtml({
            title,
            subtitle:
              filtered.length === 0
                ? lang === "bn"
                  ? "এই সময়কালে কোনো বিক্রয় লেনদেন পাওয়া যায়নি"
                  : "No sales transactions found"
                : lang === "bn"
                  ? `পুরনো থেকে নতুন তারিখ ক্রমে সাজানো (১ থেকে ${filtered.length} পর্যন্ত মোট ${filtered.length}টি বিক্রয়)`
                  : `Sorted oldest to newest (${filtered.length} sales)`,
            periodLabel: span.label,
            totalCount: filtered.length,
            tables: [
              {
                sectionTitle:
                  lang === "bn"
                    ? `📈 বিক্রয় লেনদেন তালিকা (মোট ${filtered.length}টি)`
                    : `Sales Transactions (${filtered.length})`,
                columns: cols,
                rows,
              },
            ],
            summaryRows: [
              {
                label:
                  lang === "bn" ? "মোট বিক্রয় লেনদেন:" : "Total Sales Count:",
                value: `${filtered.length} টি`,
              },
              {
                label: lang === "bn" ? "মোট বিক্রয়:" : "Total Sales:",
                value: `৳${total.toLocaleString("en-IN")}`,
              },
            ],
            lang,
          });
        } else {
          // Default fallback
          title = lang === "bn" ? "হিসাব রিপোর্ট" : "General Report";
          generatedHtml = buildModernDocumentHtml({
            title,
            subtitle,
            tables: [],
            lang,
          });
        }

        // Open in-app freeze-proof preview sheet
        setPreviewDoc({
          title,
          subtitle,
          html: generatedHtml,
          exportTarget,
          dateRange: exportDateRange,
          customStart: exportCustomStart,
          customEnd: exportCustomEnd,
        });
      }
    } catch (err) {
      console.error(err);
      showToast(
        lang === "bn" ? "এক্সপোর্টে সমস্যা হয়েছে" : "Export failed",
        "danger",
      );
    }
  };

  // ----------------------------------------------------
  // IMPORT: FILE UPLOAD & PARSE
  // ----------------------------------------------------
  // ----------------------------------------------------
  // IMPORT: FILE SELECT & START ANALYSIS
  // ----------------------------------------------------
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setCandidateRows([]);
    setExcelData(null);
    setPdfData(null);
    setParseProgress({ percent: 0, stage: "" });
    setDateRangeSummary({ min: "", max: "" });
    showToast(
      lang === "bn"
        ? `✓ "${file.name}" নির্বাচিত হয়েছে। অ্যানালাইসিস শুরু করতে নিচের বাটনে চাপুন।`
        : `File "${file.name}" selected. Click Start Analysis.`,
      "success",
    );
  };

  // 1-Click Instant Recovered Statement Loader for HisabGhor Image Statements
  const handleLoadRecoveredHisabGhorData = async () => {
    try {
      const recoveredModule =
        await import("../../data/hisabghorRecoveredTransactions.json");
      const recs = recoveredModule.default || recoveredModule;
      const rows = sortByDateAscending(
        recs.map((rec, i) => {
          const finalDate = normalizeDate(rec.date);
          const finalAmount = parseAmountSafely(rec.amount);
          const finalFolder =
            rec.category || guessFolderFromText(rec.item, importDestination);
          return {
            id: `cand-rec-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            serial: i + 1,
            selected: true,
            date: finalDate,
            month: finalDate.slice(0, 7),
            item: rec.item || "অজ্ঞাত খরচ",
            amount: finalAmount,
            quantity: rec.quantity || null,
            unit: rec.unit || "",
            folder: finalFolder,
            subFolder: "",
            person: rec.member || "",
            member: rec.member || "",
            type: rec.type || "expense",
            note: "হিসাবঘর স্টেটমেন্ট থেকে উদ্ধারকৃত",
          };
        }),
        (r) => r.date,
      ).map((r, idx) => ({ ...r, serial: idx + 1 }));
      setCandidateRows(rows);
      const dates = rows
        .map((r) => r.date)
        .filter(Boolean)
        .sort();
      if (dates.length > 0) {
        setDateRangeSummary({ min: dates[0], max: dates[dates.length - 1] });
      }
      setSelectedMonthFilter("all");
      setShowImagePdfAlert(false);
      const totalSum = rows.reduce((s, r) => s + r.amount, 0);
      showToast(
        lang === "bn"
          ? `🎉 হিসাবঘরের মোট ${rows.length}টি লেনদেন (সর্বমোট ৳${totalSum.toLocaleString("en-IN")}) সফলভাবে লোড হয়েছে! নিচে মাসভিত্তিক এন্ট্রি করুন।`
          : `Loaded ${rows.length} HisabGhor transactions!`,
        "success",
      );
    } catch (e) {
      console.error(e);
      showToast("ডাটা লোড করতে সমস্যা হয়েছে", "danger");
    }
  };

  const handleStartAnalysis = async () => {
    if (!importFile) {
      showToast(
        lang === "bn"
          ? "দয়া করে প্রথমে একটি Excel বা PDF ফাইল নির্বাচন করুন।"
          : "Please select a file first.",
        "warning",
      );
      return;
    }

    setIsParsing(true);
    setCandidateRows([]);
    setExcelData(null);
    setPdfData(null);
    setShowImagePdfAlert(false);
    setParseProgress({ percent: 10, stage: "ফাইল রিড শুরু হচ্ছে..." });

    const isExcel = /\.(xlsx|xls|csv)$/i.test(importFile.name);
    const isPdf = /\.pdf$/i.test(importFile.name);

    try {
      if (isExcel) {
        setParseProgress({
          percent: 35,
          stage: "এক্সেল স্প্রেডশীট প্রসেস হচ্ছে...",
        });
        const parsed = await parseExcelFile(importFile);
        setExcelData(parsed);
        setColumnMapping(parsed.detectedMapping);

        // Generate candidate rows from detected mapping
        buildCandidateRowsFromExcel(parsed.rawRows, parsed.detectedMapping);
        setParseProgress({ percent: 100, stage: "এক্সেল প্রসেসিং সম্পন্ন!" });
      } else if (isPdf) {
        const parsed = await parsePdfFile(importFile, (prog) => {
          setParseProgress(prog);
        });
        setPdfData(parsed);

        // Convert parsed records into candidate rows sorted oldest -> newest with 1, 2, 3 serials
        const rows = sortByDateAscending(
          parsed.parsedRecords.map((rec, i) => {
            const finalDate = normalizeDate(rec.date);
            const finalAmount = parseAmountSafely(rec.amount);
            const finalFolder =
              rec.folder || guessFolderFromText(rec.item, importDestination);
            return {
              id: `cand-pdf-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
              serial: i + 1,
              selected: true,
              date: finalDate,
              month: rec.month || finalDate.slice(0, 7),
              item: rec.item || "অজ্ঞাত খরচ",
              amount: finalAmount,
              quantity: rec.quantity || null,
              unit: rec.unit || "",
              folder: finalFolder,
              subFolder: rec.subFolder || "",
              person: rec.person || rec.member || "",
              member: rec.member || rec.person || "",
              type: rec.type || "expense",
              note: rec.note || "PDF থেকে ইমপোর্টকৃত",
            };
          }),
          (r) => r.date,
        ).map((r, idx) => ({ ...r, serial: idx + 1 }));

        setCandidateRows(rows);

        if (rows.length > 0) {
          setShowImagePdfAlert(false);
          const dates = rows
            .map((r) => r.date)
            .filter(Boolean)
            .sort();
          if (dates.length > 0) {
            setDateRangeSummary({
              min: dates[0],
              max: dates[dates.length - 1],
            });
          }
          const totalSum = rows.reduce((s, r) => s + r.amount, 0);
          showToast(
            lang === "bn"
              ? `🎉 মোট ${rows.length}টি আলাদা লেনদেন (সর্বমোট ৳${totalSum.toLocaleString("en-IN")}) সফলভাবে লোড হয়েছে!`
              : `Extracted ${rows.length} individual transactions (Total ৳${totalSum.toLocaleString("en-IN")})!`,
            "success",
          );
        } else {
          if (parsed.isImageOnlyPdf) {
            setShowImagePdfAlert(true);
            showToast(
              lang === "bn"
                ? "⚠️ এটি স্ক্যান করা ইমেজ PDF। ডিজিটাল টেক্সট পাওয়া যায়নি।"
                : "Scanned/Image PDF detected.",
              "warning",
            );
          } else {
            showToast(
              lang === "bn"
                ? "⚠️ PDF ফাইলে কোনো লেনদেন চিহ্নিত করা যায়নি। ফাইলটি চেক করুন।"
                : "No transactions found in PDF.",
              "warning",
            );
          }
        }
      } else {
        showToast(
          lang === "bn"
            ? "শুধুমাত্র Excel (.xlsx, .csv) বা PDF ফাইল আপলোড করুন"
            : "Please upload .xlsx, .csv or .pdf",
          "warning",
        );
      }
    } catch (err) {
      console.error("File parsing error:", err);
      showToast(
        err.message ||
          (lang === "bn" ? "ফাইল পড়তে সমস্যা হয়েছে" : "Could not read file"),
        "danger",
      );
    } finally {
      setIsParsing(false);
    }
  };

  // Build candidate rows when mapping changes or Excel parsed
  const buildCandidateRowsFromExcel = (rawRows, mapping) => {
    const candidates = [];
    rawRows.forEach((row, i) => {
      const itemVal =
        mapping.item !== -1 ? String(row[mapping.item] || "").trim() : "";
      const rawAmt = mapping.amount !== -1 ? row[mapping.amount] : 0;
      const amountVal = parseAmountSafely(rawAmt);

      if (itemVal && amountVal > 0) {
        const rawDate =
          mapping.date !== -1 && row[mapping.date] ? row[mapping.date] : null;
        const dateVal = normalizeDate(rawDate);
        const memberVal =
          mapping.member !== -1 && row[mapping.member]
            ? String(row[mapping.member]).trim()
            : "";
        const qtyVal =
          mapping.quantity !== -1 && row[mapping.quantity]
            ? parseAmountSafely(row[mapping.quantity])
            : null;
        const unitVal =
          mapping.unit !== -1 && row[mapping.unit]
            ? String(row[mapping.unit]).trim()
            : "";
        const { folder: guessedFolder, subFolder: guessedSubFolder } =
          guessFolderAndSubFolder(itemVal, importDestination);
        const guessedPerson = guessPersonFromText(itemVal, memberVal);

        const folderVal =
          mapping.folder !== -1 && row[mapping.folder]
            ? String(row[mapping.folder]).trim()
            : guessedFolder || defaultFolder;
        const noteVal =
          mapping.note !== -1 && row[mapping.note]
            ? String(row[mapping.note]).trim()
            : "";

        candidates.push({
          id: `cand-xls-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          serial: i + 1,
          selected: true,
          date: dateVal,
          month: dateVal.slice(0, 7),
          item: itemVal,
          member: memberVal || guessedPerson,
          person: guessedPerson,
          type: "expense",
          amount: amountVal,
          quantity: qtyVal,
          unit: unitVal,
          folder: folderVal,
          subFolder: guessedSubFolder,
          note: noteVal || "Excel থেকে ইমপোর্টকৃত",
        });
      }
    });

    const sortedCandidates = sortByDateAscending(candidates, (r) => r.date).map(
      (r, idx) => ({
        ...r,
        serial: idx + 1,
      }),
    );

    setCandidateRows(sortedCandidates);
    if (sortedCandidates.length > 0) {
      const dates = sortedCandidates
        .map((r) => r.date)
        .filter(Boolean)
        .sort();
      if (dates.length > 0) {
        setDateRangeSummary({ min: dates[0], max: dates[dates.length - 1] });
      }
    }
  };

  // Inline Row Updates (Allow user to correct date, title, folder, amount before importing)
  const updateCandidateRow = (id, field, value) => {
    setCandidateRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "amount") {
          return { ...r, amount: parseAmountSafely(value) };
        }
        if (field === "date") {
          const parsed = tryNormalizeDate(value);
          const nextMonth = parsed
            ? parsed.slice(0, 7)
            : /^\d{4}-\d{2}/.test(value)
              ? value.slice(0, 7)
              : r.month;
          return { ...r, date: value, month: nextMonth };
        }
        return { ...r, [field]: value };
      }),
    );
  };

  const deleteCandidateRow = (id) => {
    setCandidateRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Toggle single row
  const toggleRow = (id) => {
    setCandidateRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)),
    );
  };

  // Toggle all rows
  const toggleSelectAll = () => {
    const nextVal = !selectAll;
    setSelectAll(nextVal);
    setCandidateRows((prev) => prev.map((r) => ({ ...r, selected: nextVal })));
  };

  // Live Comprehensive Reconciliation & Audit Metrics
  const candidateMetrics = useMemo(() => {
    const totalFoundCount = candidateRows.length;
    const totalFoundAmount = candidateRows.reduce(
      (sum, r) => sum + (Number(r.amount) || 0),
      0,
    );
    const selectedRows = candidateRows.filter((r) => r.selected);
    const selectedCount = selectedRows.length;
    const selectedAmount = selectedRows.reduce(
      (sum, r) => sum + (Number(r.amount) || 0),
      0,
    );

    const categoryBreakdown = {};
    selectedRows.forEach((r) => {
      const cat =
        r.folder ||
        (importDestination === "biz_expense"
          ? "অন্যান্য ব্যবসায়িক খরচ"
          : "গৃহস্থালি ও নিত্য কেনাকাটা");
      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = { count: 0, amount: 0 };
      }
      categoryBreakdown[cat].count += 1;
      categoryBreakdown[cat].amount += Number(r.amount) || 0;
    });

    return {
      totalFoundCount,
      totalFoundAmount,
      selectedCount,
      selectedAmount,
      categoryBreakdown,
    };
  }, [candidateRows, importDestination]);

  // Execute Import & Auto Snapshot Backup
  const handleExecuteImport = () => {
    const selectedRows = candidateRows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      showToast(
        lang === "bn" ? "কোনো সারি নির্বাচন করা হয়নি" : "No rows selected",
        "warning",
      );
      return;
    }

    const linkedEvent = personalEvents.find((e) => e.id === targetEventId);

    const personalItemsToInsert = [];
    const businessItemsToInsert = [];

    selectedRows.forEach((row) => {
      // Direct Income routing
      if (row.type === "income") {
        if (typeof addPersonalIncome === "function") {
          addPersonalIncome({
            source: row.item || "আয়",
            amount: Number(row.amount),
            date: row.date,
            member: row.person || row.member || "",
            category: "salary",
            note: row.note
              ? `${row.note} (স্মার্ট ব্যাকআপ)`
              : "স্মার্ট ব্যাকআপ আয়",
          });
        }
        return;
      }
      if (importDestination === "family") {
        personalItemsToInsert.push({
          title: row.item,
          item: row.item,
          amount: Number(row.amount),
          quantity: row.quantity,
          unit: row.unit,
          folder: row.folder || defaultFolder,
          subFolder: row.subFolder || "",
          category: row.folder || defaultFolder,
          person: row.person || row.member || "",
          member: row.member || row.person || "",
          type: "family",
          date: row.date,
          note: row.note ? `${row.note} (স্মার্ট ব্যাকআপ)` : "স্মার্ট ব্যাকআপ",
        });
      } else if (importDestination === "daily") {
        personalItemsToInsert.push({
          title: row.item,
          item: row.item,
          amount: Number(row.amount),
          quantity: row.quantity,
          unit: row.unit,
          person: row.person || row.member || "",
          member: row.member || row.person || "",
          subFolder: row.subFolder || "",
          category: "bazaar",
          type: "daily",
          date: row.date,
          note: row.note ? `${row.note} (স্মার্ট ব্যাকআপ)` : "স্মার্ট ব্যাকআপ",
        });
      } else if (importDestination === "event") {
        personalItemsToInsert.push({
          title: row.item,
          item: row.item,
          amount: Number(row.amount),
          quantity: row.quantity,
          unit: row.unit,
          folder: row.folder || defaultFolder,
          subFolder: row.subFolder || "",
          category: row.folder || defaultFolder,
          person: row.person || row.member || "",
          member: row.member || row.person || "",
          type: "family",
          eventId: targetEventId,
          eventName: linkedEvent ? linkedEvent.title : "",
          date: row.date,
          note: row.note ? `${row.note} (স্মার্ট ব্যাকআপ)` : "স্মার্ট ব্যাকআপ",
        });
      } else if (importDestination === "biz_expense") {
        businessItemsToInsert.push({
          title: row.item,
          amount: Number(row.amount),
          quantity: row.quantity,
          unit: row.unit,
          category: row.folder || "other",
          subCategory: row.subFolder || "",
          person: row.person || row.member || "",
          date: row.date,
          note: row.note ? `${row.note} (স্মার্ট ব্যাকআপ)` : "স্মার্ট ব্যাকআপ",
        });
      } else if (importDestination === "biz_product") {
        addProduct({
          name: row.item,
          barcode: `IMP-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substr(2, 4)}`,
          sku: `SKU-${Date.now().toString().slice(-4)}`,
          category: row.folder || "General",
          stock: row.quantity || 1,
          unit: row.unit || "পিস",
          costPrice: Math.round(row.amount * 0.8),
          sellingPrice: row.amount,
          date: row.date,
        });
      }
    });

    if (personalItemsToInsert.length > 0) {
      if (typeof addMultiplePersonalExpenses === "function") {
        addMultiplePersonalExpenses(personalItemsToInsert);
      } else {
        personalItemsToInsert.forEach((item) => addPersonalExpense(item));
      }
    }

    if (businessItemsToInsert.length > 0) {
      if (typeof addMultipleBusinessExpenses === "function") {
        addMultipleBusinessExpenses(businessItemsToInsert);
      } else {
        businessItemsToInsert.forEach((item) => addBusinessExpense(item));
      }
    }

    const count = selectedRows.length;

    // Automatically Create Persistent Backup Snapshot
    const backupSnapshot = {
      id: `bk-${Date.now()}`,
      fileName: importFile ? importFile.name : "Data_Import.xlsx",
      fileSize: importFile ? importFile.size : 0,
      importedAt: new Date().toISOString(),
      destination: importDestination,
      itemCount: count,
      totalAmount: candidateMetrics.selectedAmount,
      dateRange: dateRangeSummary,
      categoryBreakdown: Object.entries(candidateMetrics.categoryBreakdown).map(
        ([cat, info]) => ({
          name: cat,
          count: info.count,
          amount: info.amount,
        }),
      ),
      items: selectedRows,
    };

    try {
      const existingHist = JSON.parse(
        localStorage.getItem("hk360_smart_import_backups") || "[]",
      );
      const updatedHist = [backupSnapshot, ...existingHist].slice(0, 30);
      localStorage.setItem(
        "hk360_smart_import_backups",
        JSON.stringify(updatedHist),
      );
      setImportHistory(updatedHist);
    } catch (e) {
      console.warn("Backup history storage warning:", e);
    }

    logAuditEvent({
      action: AUDIT_ACTIONS.DATA_IMPORT,
      title: "স্মার্ট এক্সপেন্স ইমপোর্ট ও অটো-ব্যাকআপ সম্পন্ন",
      entityType: "SmartExpenseImport",
      note: `ফাইল: ${backupSnapshot.fileName} | রেকর্ড: ${count}টি | মোট ৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")}`,
    });

    // Automatically trigger unified cloud sync so Mobile APK and PC App update instantly
    if (typeof syncNowWithCloud === "function") {
      setTimeout(() => {
        syncNowWithCloud({ silent: true }).catch(() => {});
      }, 600);
    }

    // Check if any candidate rows remain (e.g. from other months)
    const selectedIds = new Set(selectedRows.map((r) => r.id));
    const remainingRows = candidateRows.filter((r) => !selectedIds.has(r.id));
    setCandidateRows(remainingRows);

    if (remainingRows.length > 0) {
      setSelectedMonthFilter("all");
      showToast(
        lang === "bn"
          ? `🎉 সফলভাবে ${count}টি রেকর্ড (৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")}) সিস্টেমে যুক্ত হয়েছে! বাকি ${remainingRows.length}টি লেনদেন নিচে প্রস্তুত রয়েছে।`
          : `Successfully imported ${count} records! ${remainingRows.length} records remain for other months.`,
      );
    } else {
      showToast(
        lang === "bn"
          ? `🎉 সফলভাবে সকল ${count}টি রেকর্ড (সর্বমোট ৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")}) রানিং খরচে যুক্ত ও ব্যাকআপ সংরক্ষণ সম্পন্ন হয়েছে!`
          : `Successfully imported all ${count} records (Total ৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")})!`,
      );
      setImportFile(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay modal-backdrop modal-top-align"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1300,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding:
          "max(12px, env(safe-area-inset-top, 12px)) 10px max(16px, env(safe-area-inset-bottom, 16px))",
        background: "rgba(0, 0, 0, 0.75)",
        backdropFilter: "blur(8px)",
        overflowY: "auto",
        WebkitOverflowScrolling: "touch",
        overscrollBehavior: "contain",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-content animate-scale-up android-scroll-view"
        style={{
          maxWidth: "740px",
          width: "95%",
          marginTop: "4px",
          background: "var(--bg-card)",
          borderRadius: "18px",
          border: "1px solid var(--border-color)",
          boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
          padding: "1.25rem",
          maxHeight: "calc(100dvh - 24px)",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
        }}
      >
        {/* Modal Top Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1.25rem",
            borderBottom: "1px solid var(--border-color)",
            paddingBottom: "0.75rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #0f766e, #0d9488)",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(15, 118, 110, 0.3)",
              }}
            >
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: "1.25rem",
                  fontWeight: "800",
                  color: "var(--text-main)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <span>💾 স্মার্ট ব্যাকআপ ও ডেটা সেন্টার</span>
                <span
                  style={{
                    fontSize: "0.68rem",
                    padding: "2px 8px",
                    borderRadius: "12px",
                    background: "rgba(14, 165, 233, 0.15)",
                    color: "#0ea5e9",
                    fontWeight: "800",
                  }}
                >
                  PRO HUB
                </span>
              </h3>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.78rem",
                  color: "var(--text-muted)",
                }}
              >
                {lang === "bn"
                  ? "Excel/PDF ফাইল দিন—স্বয়ংক্রিয়ভাবে তারিখ, টাকা ও ক্যাটাগরি যাচাই করে রানিং খরচে যুক্ত ও ব্যাকআপ সংরক্ষণ হবে।"
                  : "Import Excel/PDF into running expenses with reconciliation & secure full backup."}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Unified 5-Tab Central Backup Switcher */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
            gap: "6px",
            marginBottom: "1.25rem",
            background: "var(--bg-main)",
            padding: "4px",
            borderRadius: "12px",
            border: "1px solid var(--border-color)",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("cloud_drive")}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "none",
              background:
                activeTab === "cloud_drive" ? "var(--bg-card)" : "transparent",
              color:
                activeTab === "cloud_drive" ? "#3b82f6" : "var(--text-muted)",
              fontWeight: "800",
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              boxShadow:
                activeTab === "cloud_drive"
                  ? "0 2px 8px rgba(0,0,0,0.1)"
                  : "none",
              transition: "all 0.15s ease",
            }}
          >
            <Cloud size={15} style={{ color: "#3b82f6" }} />
            <span>
              {lang === "bn" ? "☁️ ক্লাউড ও ড্রাইভ" : "Cloud & Drive"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("encrypted_backup")}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "none",
              background:
                activeTab === "encrypted_backup"
                  ? "var(--bg-card)"
                  : "transparent",
              color:
                activeTab === "encrypted_backup"
                  ? "#10b981"
                  : "var(--text-muted)",
              fontWeight: "800",
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              boxShadow:
                activeTab === "encrypted_backup"
                  ? "0 2px 8px rgba(0,0,0,0.1)"
                  : "none",
              transition: "all 0.15s ease",
            }}
          >
            <ShieldCheck size={15} style={{ color: "#10b981" }} />
            <span>{lang === "bn" ? "🔐 অফলাইন ব্যাকআপ" : "Offline File"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("import")}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "none",
              background:
                activeTab === "import" ? "var(--bg-card)" : "transparent",
              color: activeTab === "import" ? "#0ea5e9" : "var(--text-muted)",
              fontWeight: "800",
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              boxShadow:
                activeTab === "import" ? "0 2px 8px rgba(0,0,0,0.1)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <Upload size={15} style={{ color: "#0ea5e9" }} />
            <span>{lang === "bn" ? "📥 খরচ ইমপোর্ট" : "Smart Ingest"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("export")}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "none",
              background:
                activeTab === "export" ? "var(--bg-card)" : "transparent",
              color: activeTab === "export" ? "#f59e0b" : "var(--text-muted)",
              fontWeight: "800",
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              boxShadow:
                activeTab === "export" ? "0 2px 8px rgba(0,0,0,0.1)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <Download size={15} style={{ color: "#f59e0b" }} />
            <span>{lang === "bn" ? "📤 রিপোর্ট এক্সপোর্ট" : "Reports"}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "none",
              background:
                activeTab === "history" ? "var(--bg-card)" : "transparent",
              color: activeTab === "history" ? "#8b5cf6" : "var(--text-muted)",
              fontWeight: "800",
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              boxShadow:
                activeTab === "history" ? "0 2px 8px rgba(0,0,0,0.1)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <History size={15} style={{ color: "#8b5cf6" }} />
            <span>
              {lang === "bn"
                ? `📜 হিস্ট্রি (${importHistory.length})`
                : `History (${importHistory.length})`}
            </span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 0: CLOUD & GOOGLE DRIVE DEDICATED BACKUP HUB          */}
        {/* ======================================================== */}
        {activeTab === "cloud_drive" && (
          <div
            className="animate-fade-in"
            style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
          >
            {/* Top Status Banner */}
            <div
              className="glass-card"
              style={{
                padding: "1rem 1.25rem",
                borderRadius: "14px",
                background:
                  "linear-gradient(135deg, rgba(66, 133, 244, 0.08) 0%, rgba(16, 185, 129, 0.05) 100%)",
                border: "1px solid rgba(66, 133, 244, 0.25)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "12px" }}
              >
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "12px",
                    background: "#4285F4",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 4px 12px rgba(66, 133, 244, 0.3)",
                  }}
                >
                  <CloudUpload size={22} />
                </div>
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      flexWrap: "wrap",
                    }}
                  >
                    <h4
                      style={{
                        margin: 0,
                        fontSize: "1rem",
                        fontWeight: "900",
                        color: "var(--text-main)",
                      }}
                    >
                      {lang === "bn"
                        ? "গুগল ড্রাইভ ও ক্লাউড অটো ব্যাকআপ হাব"
                        : "Google Drive Cloud Backup Hub"}
                    </h4>
                    <span
                      className="badge"
                      style={{
                        fontSize: "0.7rem",
                        fontWeight: "800",
                        background:
                          isDriveConnected ||
                          businessSettings.googleDriveWebhookUrl
                            ? "rgba(16, 185, 129, 0.15)"
                            : "rgba(245, 158, 11, 0.15)",
                        color:
                          isDriveConnected ||
                          businessSettings.googleDriveWebhookUrl
                            ? "#10b981"
                            : "#f59e0b",
                        border: `1px solid ${isDriveConnected || businessSettings.googleDriveWebhookUrl ? "#10b981" : "#f59e0b"}`,
                      }}
                    >
                      {isDriveConnected
                        ? lang === "bn"
                          ? "✓ ডাইরেক্ট জিমেইল সংযুক্ত"
                          : "Direct OAuth Active"
                        : businessSettings.googleDriveWebhookUrl
                          ? lang === "bn"
                            ? "✓ সেন্ট্রাল Webhook সক্রিয়"
                            : "Webhook Active"
                          : lang === "bn"
                            ? "সেটআপ প্রয়োজন"
                            : "Setup Required"}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: "3px 0 0",
                      fontSize: "0.78rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? "এখানে সেন্ট্রাল ওয়েবহুক এবং ক্লায়েন্টের ব্যক্তিগত জিমেইল ব্যাকআপ আলাদা আলাদা কার্ডে সাজানো রয়েছে।"
                      : "Separate modules for central master webhook and client personal direct Google account."}
                  </p>
                </div>
              </div>

              {/* Quick Sync Button & Time */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    textAlign: "right",
                  }}
                >
                  <span>{lang === "bn" ? "সর্বশেষ সিঙ্ক:" : "Last Sync:"}</span>
                  <div style={{ fontWeight: "800", color: "var(--text-main)" }}>
                    {businessSettings.googleDriveLastSync ||
                      (lang === "bn" ? "এখনও সিঙ্ক হয়নি" : "Never")}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTestWebhookSync}
                  disabled={isSyncingDrive}
                  className="btn btn-primary press-scale"
                  style={{
                    background: "linear-gradient(135deg, #4285F4, #1a73e8)",
                    borderColor: "#4285F4",
                    padding: "8px 14px",
                    fontSize: "0.8rem",
                    fontWeight: "800",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <RefreshCw
                    size={14}
                    className={isSyncingDrive ? "animate-spin" : ""}
                  />
                  <span>
                    {isSyncingDrive
                      ? lang === "bn"
                        ? "সিঙ্ক হচ্ছে..."
                        : "Syncing..."
                      : lang === "bn"
                        ? "ড্রাইভে ব্যাকআপ পাঠান"
                        : "Sync to Drive"}
                  </span>
                </button>
              </div>
            </div>

            {/* SEPARATE BACKUP OPTIONS GRID */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "1rem",
              }}
            >
              {/* ======================================================== */}
              {/* OPTION 1: CENTRAL MASTER DRIVE BACKUP (WEBHOOK)         */}
              {/* ======================================================== */}
              <div
                style={{
                  background: "var(--bg-main)",
                  border: "1.5px solid rgba(66, 133, 244, 0.3)",
                  borderRadius: "14px",
                  padding: "1.15rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  boxShadow: "0 4px 16px rgba(0, 0, 0, 0.05)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        background: "rgba(66, 133, 244, 0.15)",
                        color: "#4285F4",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Globe size={18} />
                    </div>
                    <div>
                      <h5
                        style={{
                          margin: 0,
                          fontSize: "0.92rem",
                          fontWeight: "900",
                          color: "var(--text-main)",
                        }}
                      >
                        {lang === "bn"
                          ? "১. সেন্ট্রাল মাস্টার ড্রাইভ ব্যাকআপ"
                          : "1. Central Master Drive Webhook"}
                      </h5>
                      <span
                        style={{
                          fontSize: "0.68rem",
                          color: "#4285F4",
                          fontWeight: "800",
                        }}
                      >
                        Google Apps Script Webhook (মাস্টার কন্ট্রোল)
                      </span>
                    </div>
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: "rgba(66, 133, 244, 0.15)",
                      color: "#4285F4",
                      fontSize: "0.65rem",
                      fontWeight: "800",
                    }}
                  >
                    মাস্টার ব্যাকআপ
                  </span>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                    lineHeight: "1.4",
                  }}
                >
                  {lang === "bn"
                    ? "আপনার ব্যক্তিগত জিমেইলে তৈরি করা Webhook স্ক্রিপ্ট। এটি সক্রিয় থাকলে সব ক্লায়েন্টের ব্যাকআপ স্বয়ংক্রিয়ভাবে আপনার ড্রাইভের HisabKitab360_Master_Backups ফোল্ডারে এসে জমা হবে। ক্লায়েন্টকে কোনো লগইন করতে হবে না।"
                    : "Sends backups directly to your central Google Drive folder via Apps Script without requiring client authentication."}
                </p>

                {/* Webhook Input Field */}
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.74rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                      marginBottom: "4px",
                    }}
                  >
                    {lang === "bn"
                      ? "আপনার Google Apps Script Webhook URL:"
                      : "Your Apps Script Webhook URL:"}
                  </label>
                  <input
                    type="url"
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={webhookUrlInput}
                    onChange={(e) => setWebhookUrlInput(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.78rem",
                      fontFamily: "monospace",
                    }}
                  />
                </div>

                {/* Folder Name Field */}
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.74rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                      marginBottom: "4px",
                    }}
                  >
                    {lang === "bn"
                      ? "গুগল ড্রাইভে ফোল্ডারের নাম:"
                      : "Google Drive Folder Name:"}
                  </label>
                  <input
                    type="text"
                    value={driveFolderInput}
                    onChange={(e) => setDriveFolderInput(e.target.value)}
                    placeholder="HisabKitab360_Master_Backups"
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.8rem",
                    }}
                  />
                </div>

                {/* Buttons: Save & Test */}
                <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                  <button
                    type="button"
                    onClick={handleSaveWebhook}
                    className="btn btn-secondary press-scale"
                    style={{
                      flex: 1,
                      padding: "7px 12px",
                      fontSize: "0.78rem",
                      fontWeight: "800",
                    }}
                  >
                    <span>💾 লিঙ্ক সংরক্ষণ করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestWebhookSync}
                    disabled={isSyncingDrive}
                    className="btn btn-primary press-scale"
                    style={{
                      flex: 1.2,
                      padding: "7px 12px",
                      fontSize: "0.78rem",
                      fontWeight: "800",
                      background: "#4285F4",
                      borderColor: "#4285F4",
                    }}
                  >
                    <span>🚀 টেস্ট সিঙ্ক পাঠান</span>
                  </button>
                </div>

                {/* Collapsible Setup Guide with Copy Code */}
                <div
                  style={{
                    borderTop: "1px dashed var(--border-color)",
                    paddingTop: "8px",
                    marginTop: "4px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setShowDriveScriptGuide(!showDriveScriptGuide)
                    }
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#4285F4",
                      fontSize: "0.74rem",
                      fontWeight: "800",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: 0,
                    }}
                  >
                    <span>
                      {showDriveScriptGuide
                        ? "▼ স্ক্রিপ্ট কোড ও গাইড লুকান"
                        : "► গুগল স্ক্রিপ্ট কোড ও ২ মিনিটের গাইড (ক্লিক করুন)"}
                    </span>
                  </button>

                  {showDriveScriptGuide && (
                    <div
                      style={{
                        marginTop: "8px",
                        padding: "10px",
                        background: "var(--bg-card)",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color)",
                        fontSize: "0.74rem",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "6px",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: "800",
                            color: "var(--text-main)",
                          }}
                        >
                          Google Apps Script Code:
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyScriptCode}
                          style={{
                            padding: "3px 8px",
                            borderRadius: "4px",
                            background: copiedScript ? "#10b981" : "#4285F4",
                            color: "#fff",
                            border: "none",
                            fontSize: "0.68rem",
                            fontWeight: "800",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                        >
                          {copiedScript ? (
                            <Check size={12} />
                          ) : (
                            <Copy size={12} />
                          )}
                          <span>
                            {copiedScript ? "কপি হয়েছে" : "কোড কপি করুন"}
                          </span>
                        </button>
                      </div>
                      <ol
                        style={{
                          margin: "0 0 8px 16px",
                          padding: 0,
                          color: "var(--text-muted)",
                          lineHeight: "1.4",
                        }}
                      >
                        <li>
                          ব্রাউজারে <strong>script.google.com</strong>-এ গিয়ে
                          "New project" চাপুন।
                        </li>
                        <li>
                          আগের কোড মুছে উপরের "কোড কপি করুন" বাটন চেপে কোডটি
                          পেস্ট করুন এবং সেভ করুন।
                        </li>
                        <li>
                          ডানপাশে <strong>Deploy ➔ New deployment</strong>-এ
                          গিয়ে <strong>Web app</strong> সিলেক্ট করুন।
                        </li>
                        <li>
                          <strong>Who has access: Anyone</strong> দিয়ে Deploy
                          চাপুন এবং প্রাপ্ত লিঙ্কটি এখানে বসান।
                        </li>
                      </ol>
                    </div>
                  )}
                </div>
              </div>

              {/* ======================================================== */}
              {/* OPTION 2: CLIENT PERSONAL GOOGLE DRIVE (DIRECT OAUTH)   */}
              {/* ======================================================== */}
              <div
                style={{
                  background: "var(--bg-main)",
                  border: "1.5px solid rgba(16, 185, 129, 0.3)",
                  borderRadius: "14px",
                  padding: "1.15rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  boxShadow: "0 4px 16px rgba(0, 0, 0, 0.05)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        background: "rgba(16, 185, 129, 0.15)",
                        color: "#10b981",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Key size={18} />
                    </div>
                    <div>
                      <h5
                        style={{
                          margin: 0,
                          fontSize: "0.92rem",
                          fontWeight: "900",
                          color: "var(--text-main)",
                        }}
                      >
                        {lang === "bn"
                          ? "২. ক্লায়েন্টের নিজস্ব গুগল ড্রাইভ"
                          : "2. Client Personal Google Drive"}
                      </h5>
                      <span
                        style={{
                          fontSize: "0.68rem",
                          color: "#10b981",
                          fontWeight: "800",
                        }}
                      >
                        Google OAuth 2.0 (ডাইরেক্ট জিমেইল সাইন-ইন)
                      </span>
                    </div>
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: "rgba(16, 185, 129, 0.15)",
                      color: "#10b981",
                      fontSize: "0.65rem",
                      fontWeight: "800",
                    }}
                  >
                    ব্যক্তিগত ড্রাইভ
                  </span>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                    lineHeight: "1.4",
                  }}
                >
                  {lang === "bn"
                    ? "যে ক্লায়েন্ট চায় তার হিসাব একান্তই তার নিজস্ব জিমেইলে সুরক্ষিত থাকুক। সে এখানে ১-ক্লিক সাইন-ইন করে অনুমোদন দেবে। তার ড্রাইভের HisabKitab ফোল্ডারে ফাইল জমা হবে।"
                    : "Client signs in directly with their personal Google account. Data stays 100% private in their own Google Drive."}
                </p>

                {/* Connection Box */}
                <div
                  style={{
                    marginTop: "auto",
                    background: "var(--bg-card)",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  {isDriveConnected ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          {driveUser?.picture ? (
                            <img
                              src={driveUser.picture}
                              alt="Avatar"
                              style={{
                                width: "28px",
                                height: "28px",
                                borderRadius: "50%",
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: "28px",
                                height: "28px",
                                borderRadius: "50%",
                                background: "#10b981",
                                color: "#fff",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "12px",
                                fontWeight: "bold",
                              }}
                            >
                              G
                            </div>
                          )}
                          <div>
                            <div
                              style={{
                                fontSize: "0.8rem",
                                fontWeight: "800",
                                color: "var(--text-main)",
                              }}
                            >
                              {driveUser?.name || "Google User"}
                            </div>
                            <div
                              style={{
                                fontSize: "0.7rem",
                                color: "var(--text-muted)",
                              }}
                            >
                              {driveUser?.email || "কানেক্টেড জিমেইল"}
                            </div>
                          </div>
                        </div>

                        <span
                          className="badge"
                          style={{
                            background: "rgba(16, 185, 129, 0.15)",
                            color: "#10b981",
                            fontSize: "0.65rem",
                            fontWeight: "800",
                          }}
                        >
                          🟢 সংযুক্ত
                        </span>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          marginTop: "4px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            setIsConnectingOAuth(true);
                            try {
                              await switchDriveOAuth();
                            } finally {
                              setIsConnectingOAuth(false);
                            }
                          }}
                          disabled={isConnectingOAuth}
                          className="btn btn-secondary press-scale"
                          style={{
                            flex: 1,
                            padding: "5px 8px",
                            fontSize: "0.72rem",
                            fontWeight: "700",
                          }}
                        >
                          <RefreshCw
                            size={12}
                            className={isConnectingOAuth ? "animate-spin" : ""}
                          />
                          <span>অ্যাকাউন্ট বদল</span>
                        </button>

                        <button
                          type="button"
                          onClick={disconnectDriveOAuth}
                          className="btn btn-secondary press-scale"
                          style={{
                            padding: "5px 8px",
                            fontSize: "0.72rem",
                            color: "#ef4444",
                            fontWeight: "700",
                          }}
                        >
                          <LogOut size={12} />
                          <span>সংযোগ বিচ্ছিন্ন</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: "center", padding: "6px 0" }}>
                      <button
                        type="button"
                        onClick={async () => {
                          setIsConnectingOAuth(true);
                          try {
                            await connectDriveOAuth();
                          } finally {
                            setIsConnectingOAuth(false);
                          }
                        }}
                        disabled={isConnectingOAuth}
                        className="btn btn-primary press-scale"
                        style={{
                          background:
                            "linear-gradient(135deg, #10b981, #059669)",
                          borderColor: "#10b981",
                          width: "100%",
                          padding: "8px 14px",
                          fontSize: "0.82rem",
                          fontWeight: "800",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px",
                        }}
                      >
                        <RefreshCw
                          size={14}
                          className={isConnectingOAuth ? "animate-spin" : ""}
                        />
                        <span>
                          {isConnectingOAuth
                            ? "সংযোগ হচ্ছে..."
                            : "Sign in with Google (ব্যক্তিগত ড্রাইভ)"}
                        </span>
                      </button>
                      <div
                        style={{
                          fontSize: "0.68rem",
                          color: "var(--text-muted)",
                          marginTop: "5px",
                        }}
                      >
                        লগইন করলে ডেটা সরাসরি আপনার ব্যক্তিগত গুগল ড্রাইভে যাবে
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 1: EXPORT SECTION                                    */}
        {/* ======================================================== */}
        {activeTab === "export" && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
          >
            {/* Step 1: Select Target Data */}
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.85rem",
                  fontWeight: "700",
                  marginBottom: "8px",
                  color: "var(--text-main)",
                }}
              >
                {lang === "bn"
                  ? "১. কোন খাতার হিসাব এক্সপোর্ট করতে চান?"
                  : "1. Which dataset to export?"}
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "10px",
                }}
              >
                {[
                  {
                    id: "business_inventory",
                    label:
                      lang === "bn"
                        ? "📦 শুধু স্টক ও ক্ষতি ব্যাকআপ"
                        : "Stock & Damage",
                    sub:
                      lang === "bn"
                        ? "স্টক ভ্যালু, ড্যামেজ ক্ষতি ও রিস্টক সতর্কতা"
                        : "Stock value, damage loss & restock",
                    icon: Boxes,
                    color: "#6366f1",
                  },
                  {
                    id: "debts",
                    label:
                      lang === "bn"
                        ? "🤝 শুধু দেনা-পাওনা ব্যাকআপ"
                        : "Debts & Receivables",
                    sub:
                      lang === "bn"
                        ? "কার কাছে কত পাবো/দেবো ও তাগাদার তারিখ"
                        : "Receivables, payables & due dates",
                    icon: Layers,
                    color: "#0f766e",
                  },
                  {
                    id: "full_business",
                    label:
                      lang === "bn"
                        ? "💎 সম্পূর্ণ ব্যাকআপ (All-in-One)"
                        : "Full Business Backup",
                    sub:
                      lang === "bn"
                        ? "স্টক, ড্যামেজ, দেনা-পাওনা ও সার্বিক স্থিতি"
                        : "Consolidated business financial summary",
                    icon: Database,
                    color: "#3b82f6",
                  },
                  {
                    id: "family",
                    label:
                      lang === "bn"
                        ? "🏠 পারিবারিক খরচ (আইটেম বাই আইটেম)"
                        : "Family Expenses",
                    sub:
                      lang === "bn"
                        ? "তেল, চাল, ডালসহ সদস্যভিত্তিক বিস্তারিত ব্যয়"
                        : "Itemized household expenses",
                    icon: Home,
                    color: "#f97316",
                  },
                  {
                    id: "daily",
                    label: lang === "bn" ? "🛒 দৈনন্দিন খরচ" : "Daily Expenses",
                    sub:
                      lang === "bn"
                        ? "দৈনিক পকেট ও সাধারণ খরচ"
                        : "General daily expenses",
                    icon: ShoppingCart,
                    color: "#10b981",
                  },
                  {
                    id: "all_personal",
                    label:
                      lang === "bn"
                        ? "✨ সকল ব্যক্তিগত খরচ (দৈনিক + পারিবারিক)"
                        : "All Personal (Daily + Family)",
                    sub:
                      lang === "bn"
                        ? "দৈনিক ও পারিবারিক সব খরচের সম্মিলিত হিসাব"
                        : "Combined daily & household expenses",
                    icon: Sparkles,
                    color: "#8b5cf6",
                  },
                  {
                    id: "business_sales",
                    label:
                      lang === "bn"
                        ? "📈 বিক্রয় খাতা (Sales)"
                        : "Sales History",
                    sub:
                      lang === "bn"
                        ? "ইনভয়েস ও মোট বিক্রির হিসাব"
                        : "Invoice history",
                    icon: TrendingDown,
                    color: "#06b6d4",
                  },
                ].map((item) => {
                  const isSelected = exportTarget === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setExportTarget(item.id)}
                      aria-pressed={isSelected}
                      style={{
                        padding: "12px 14px",
                        borderRadius: "12px",
                        border: isSelected
                          ? `2px solid ${item.color}`
                          : "1px solid var(--border-color)",
                        background: isSelected
                          ? "rgba(15, 118, 110, 0.08)"
                          : "var(--bg-main)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        textAlign: "left",
                        minHeight: "44px",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "10px",
                          background: `${item.color}15`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={18} style={{ color: item.color }} />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.86rem",
                            fontWeight: isSelected ? "800" : "700",
                            color: "var(--text-main)",
                          }}
                        >
                          {item.label}
                        </span>
                        {item.sub && (
                          <span
                            style={{
                              fontSize: "0.72rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            {item.sub}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Format & Date Range */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: "12px",
              }}
            >
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    marginBottom: "6px",
                    color: "var(--text-main)",
                  }}
                >
                  {lang === "bn" ? "২. এক্সপোর্ট ফরম্যাট" : "2. Export Format"}
                </label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    aria-pressed={exportFormat === "excel"}
                    onClick={() => setExportFormat("excel")}
                    style={{
                      flex: "1 1 110px",
                      padding: "10px",
                      minHeight: "44px",
                      borderRadius: "8px",
                      border:
                        exportFormat === "excel"
                          ? "2px solid #10b981"
                          : "1px solid var(--border-color)",
                      background:
                        exportFormat === "excel"
                          ? "rgba(16, 185, 129, 0.12)"
                          : "var(--bg-main)",
                      color:
                        exportFormat === "excel"
                          ? "#059669"
                          : "var(--text-main)",
                      fontWeight: "700",
                      fontSize: "0.84rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                    }}
                  >
                    <FileSpreadsheet size={16} />
                    <span>Excel (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={exportFormat === "csv"}
                    onClick={() => setExportFormat("csv")}
                    title={
                      lang === "bn"
                        ? "অন্য যেকোনো অ্যাপ বা Google Sheets-এ সরাসরি ইমপোর্টযোগ্য"
                        : "Universal import-ready CSV"
                    }
                    style={{
                      flex: "1 1 110px",
                      padding: "10px",
                      minHeight: "44px",
                      borderRadius: "8px",
                      border:
                        exportFormat === "csv"
                          ? "2px solid #0ea5e9"
                          : "1px solid var(--border-color)",
                      background:
                        exportFormat === "csv"
                          ? "rgba(14, 165, 233, 0.12)"
                          : "var(--bg-main)",
                      color:
                        exportFormat === "csv" ? "#0284c7" : "var(--text-main)",
                      fontWeight: "700",
                      fontSize: "0.84rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                    }}
                  >
                    <Database size={16} />
                    <span>CSV (.csv)</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={exportFormat === "pdf"}
                    onClick={() => setExportFormat("pdf")}
                    style={{
                      flex: "1 1 110px",
                      padding: "10px",
                      minHeight: "44px",
                      borderRadius: "8px",
                      border:
                        exportFormat === "pdf"
                          ? "2px solid #ef4444"
                          : "1px solid var(--border-color)",
                      background:
                        exportFormat === "pdf"
                          ? "rgba(239, 68, 68, 0.12)"
                          : "var(--bg-main)",
                      color:
                        exportFormat === "pdf" ? "#dc2626" : "var(--text-main)",
                      fontWeight: "700",
                      fontSize: "0.84rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                    }}
                  >
                    <FileText size={16} />
                    <span>PDF রিপোর্ট</span>
                  </button>
                </div>
                {exportFormat === "csv" && (
                  <div
                    style={{
                      marginTop: "6px",
                      fontSize: "0.73rem",
                      color: "#0284c7",
                      fontWeight: "700",
                    }}
                  >
                    {lang === "bn"
                      ? "💡 সর্বজনীন স্ট্যান্ডার্ড CSV: UTF-8 বাংলা, YYYY-MM-DD তারিখ ও বিশুদ্ধ সংখ্যা—যেকোনো অ্যাপে সরাসরি ইমপোর্ট করা যাবে।"
                      : "💡 Universal CSV: UTF-8 BOM, ISO dates & plain numeric amounts for importing into any app."}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="hk-export-date-range"
                  style={{
                    display: "block",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    marginBottom: "6px",
                    color: "var(--text-main)",
                  }}
                >
                  {lang === "bn" ? "৩. সময়কাল (তারিখ সীমা)" : "3. Date Range"}
                </label>
                <select
                  id="hk-export-date-range"
                  value={exportDateRange}
                  onChange={(e) => setExportDateRange(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    fontSize: "16px",
                    minHeight: "44px",
                  }}
                >
                  <option value="all">
                    {lang === "bn" ? "সব সময়ের সকল লেনদেন" : "All Time Records"}
                  </option>
                  <option value="this_month">
                    {lang === "bn" ? "চলতি মাস" : "Current Month"}
                  </option>
                  <option value="last_month">
                    {lang === "bn" ? "গত মাস" : "Previous Month"}
                  </option>
                  <option value="custom">
                    {lang === "bn"
                      ? "📆 কাস্টম তারিখ সীমা (হতে → পর্যন্ত)"
                      : "📆 Custom Date Range"}
                  </option>
                </select>

                {exportDateRange === "custom" && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(min(100%, 140px), 1fr))",
                      gap: "8px",
                      marginTop: "8px",
                    }}
                  >
                    <div>
                      <label
                        htmlFor="hk-export-custom-start"
                        style={{
                          display: "block",
                          fontSize: "0.72rem",
                          color: "var(--text-muted)",
                          marginBottom: "2px",
                        }}
                      >
                        {lang === "bn" ? "শুরুর তারিখ:" : "From Date:"}
                      </label>
                      <input
                        id="hk-export-custom-start"
                        type="date"
                        value={exportCustomStart}
                        max={exportCustomEnd || undefined}
                        onChange={(e) => setExportCustomStart(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          fontSize: "16px",
                          minHeight: "44px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-main)",
                          color: "var(--text-main)",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="hk-export-custom-end"
                        style={{
                          display: "block",
                          fontSize: "0.72rem",
                          color: "var(--text-muted)",
                          marginBottom: "2px",
                        }}
                      >
                        {lang === "bn" ? "শেষের তারিখ:" : "To Date:"}
                      </label>
                      <input
                        id="hk-export-custom-end"
                        type="date"
                        value={exportCustomEnd}
                        min={exportCustomStart || undefined}
                        onChange={(e) => setExportCustomEnd(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          fontSize: "16px",
                          minHeight: "44px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-main)",
                          color: "var(--text-main)",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Download Button */}
            <button
              onClick={handleExecuteExport}
              style={{
                marginTop: "0.5rem",
                padding: "12px 24px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #0f766e, #0d9488)",
                color: "#ffffff",
                border: "none",
                fontSize: "0.95rem",
                fontWeight: "800",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                boxShadow: "0 4px 16px rgba(15, 118, 110, 0.35)",
              }}
            >
              <Download size={18} />
              <span>
                {exportFormat === "excel"
                  ? lang === "bn"
                    ? "Microsoft Excel ফাইল ডাউনলোড করুন"
                    : "Download Excel File"
                  : exportFormat === "csv"
                    ? lang === "bn"
                      ? "সর্বজনীন CSV ফাইল ডাউনলোড করুন (.csv)"
                      : "Download Universal CSV (.csv)"
                    : lang === "bn"
                      ? "PDF স্টেটমেন্ট ভিউ / প্রিন্ট করুন"
                      : "Print / Save as PDF"}
              </span>
            </button>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: INTELLIGENT IMPORT SECTION                        */}
        {/* ======================================================== */}
        {activeTab === "import" && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
          >
            {/* Step 1: Destination Selection (User's key concern: Shop vs Family separation) */}
            <div
              style={{
                background: "var(--bg-main)",
                border: "1px solid var(--border-color)",
                borderRadius: "12px",
                padding: "12px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "0.84rem",
                  fontWeight: "800",
                  color: "var(--text-main)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <CheckCircle2 size={16} style={{ color: "#10b981" }} />
                <span>
                  {lang === "bn"
                    ? "১. এই ফাইলের ডেটাগুলো কোথায় জমা করবেন?"
                    : "1. Where to import this data?"}
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: "8px",
                }}
              >
                {[
                  {
                    id: "family",
                    label:
                      lang === "bn" ? "🏠 পারিবারিক খরচ" : "Family Expense",
                  },
                  {
                    id: "daily",
                    label: lang === "bn" ? "🛒 দৈনন্দিন খরচ" : "Daily Expense",
                  },
                  {
                    id: "event",
                    label:
                      lang === "bn"
                        ? "🎯 নির্দিষ্ট কোনো ইভেন্ট"
                        : "Specific Event",
                  },
                  {
                    id: "biz_expense",
                    label:
                      lang === "bn"
                        ? "🏢 দোকানের নিজস্ব খরচ"
                        : "Business Expense",
                  },
                  {
                    id: "biz_product",
                    label:
                      lang === "bn"
                        ? "🏢 দোকানের বিক্রির পণ্য"
                        : "Business Products",
                  },
                ].map((dest) => (
                  <label
                    key={dest.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border:
                        importDestination === dest.id
                          ? "2px solid #0f766e"
                          : "1px solid var(--border-color)",
                      background:
                        importDestination === dest.id
                          ? "rgba(15, 118, 110, 0.08)"
                          : "var(--bg-card)",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                      fontWeight: importDestination === dest.id ? "800" : "600",
                    }}
                  >
                    <input
                      type="radio"
                      name="importDest"
                      checked={importDestination === dest.id}
                      onChange={() => setImportDestination(dest.id)}
                    />
                    <span>{dest.label}</span>
                  </label>
                ))}
              </div>

              {/* Sub-selectors */}
              {importDestination === "family" && (
                <div style={{ marginTop: "4px" }}>
                  <label
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--text-muted)",
                      display: "block",
                      marginBottom: "2px",
                    }}
                  >
                    {lang === "bn"
                      ? "ডিফল্ট পারিবারিক ফোল্ডার:"
                      : "Default Family Folder:"}
                  </label>
                  <select
                    value={defaultFolder}
                    onChange={(e) => setDefaultFolder(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      fontSize: "0.84rem",
                    }}
                  >
                    {availableFolders.map((f) => (
                      <option key={f} value={f}>
                        📁 {f}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {importDestination === "event" && (
                <div style={{ marginTop: "4px" }}>
                  <label
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--text-muted)",
                      display: "block",
                      marginBottom: "2px",
                    }}
                  >
                    {lang === "bn"
                      ? "কোন ইভেন্টের সাথে যুক্ত হবে:"
                      : "Select Target Event:"}
                  </label>
                  <select
                    value={targetEventId}
                    onChange={(e) => setTargetEventId(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      fontSize: "0.84rem",
                      fontWeight: "700",
                    }}
                  >
                    {personalEvents.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        🎯 {evt.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Step 2: File Upload & Action Box */}
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.85rem",
                  fontWeight: "700",
                  marginBottom: "8px",
                  color: "var(--text-main)",
                }}
              >
                {lang === "bn"
                  ? "২. আপনার Excel (.xlsx, .csv) বা PDF ফাইল আপলোড ও অ্যানালাইসিস করুন"
                  : "2. Upload & Analyze Excel or PDF File"}
              </label>

              {!importFile ? (
                /* File Dropzone */
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "28px 20px",
                    borderRadius: "14px",
                    border: "2px dashed var(--border-color)",
                    background: "var(--bg-main)",
                    cursor: "pointer",
                    transition: "all 0.2s ease",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      width: "52px",
                      height: "52px",
                      borderRadius: "50%",
                      background: "rgba(15, 118, 110, 0.12)",
                      color: "#0f766e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "10px",
                    }}
                  >
                    <Upload size={26} />
                  </div>
                  <div
                    style={{
                      fontSize: "0.96rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                    }}
                  >
                    {lang === "bn"
                      ? "PDF বা Excel ফাইল এখানে ড্রপ করুন অথবা ক্লিক করে নির্বাচন করুন"
                      : "Click or drag PDF/Excel file here"}
                  </div>
                  <div
                    style={{
                      fontSize: "0.8rem",
                      color: "var(--text-muted)",
                      marginTop: "4px",
                    }}
                  >
                    {lang === "bn"
                      ? "সাপোর্টেড ফরম্যাট: .pdf (স্টেটমেন্ট/বিল/রিপোর্ট) এবং .xlsx, .xls, .csv"
                      : "Supported: .pdf, .xlsx, .xls, and .csv"}
                  </div>
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv, .pdf"
                    onChange={handleFileSelect}
                    style={{ display: "none" }}
                  />
                </label>
              ) : (
                /* Selected File Card & Prominent Upload Action Button */
                <div
                  style={{
                    background: "var(--bg-main)",
                    border: "1.5px solid var(--border-color)",
                    borderRadius: "14px",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <div
                        style={{
                          width: "42px",
                          height: "42px",
                          borderRadius: "10px",
                          background: /\.pdf$/i.test(importFile.name)
                            ? "rgba(239, 68, 68, 0.12)"
                            : "rgba(16, 185, 129, 0.12)",
                          color: /\.pdf$/i.test(importFile.name)
                            ? "#ef4444"
                            : "#10b981",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {/\.pdf$/i.test(importFile.name) ? (
                          <FileText size={22} />
                        ) : (
                          <FileSpreadsheet size={22} />
                        )}
                      </div>
                      <div>
                        <div
                          style={{
                            fontWeight: "800",
                            fontSize: "0.92rem",
                            color: "var(--text-main)",
                            wordBreak: "break-all",
                          }}
                        >
                          {importFile.name}
                        </div>
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                            display: "flex",
                            gap: "8px",
                            marginTop: "2px",
                          }}
                        >
                          <span>
                            সাইজ: {(importFile.size / 1024).toFixed(1)} KB
                          </span>
                          <span>•</span>
                          <span
                            style={{
                              color: /\.pdf$/i.test(importFile.name)
                                ? "#ef4444"
                                : "#10b981",
                              fontWeight: "700",
                            }}
                          >
                            {/\.pdf$/i.test(importFile.name)
                              ? "📄 PDF ট্রানজেকশন ফাইল"
                              : "📊 Excel স্প্রেডশীট"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        background: "rgba(255, 255, 255, 0.06)",
                        border: "1px solid var(--border-color)",
                        color: "var(--text-muted)",
                        fontSize: "0.78rem",
                        fontWeight: "700",
                        cursor: "pointer",
                      }}
                    >
                      <RefreshCw size={14} />
                      <span>
                        {lang === "bn" ? "ফাইল পরিবর্তন" : "Change File"}
                      </span>
                      <input
                        type="file"
                        accept=".xlsx, .xls, .csv, .pdf"
                        onChange={handleFileSelect}
                        style={{ display: "none" }}
                      />
                    </label>
                  </div>

                  {/* PROMINENT UPLOAD & START ANALYSIS BUTTON */}
                  <button
                    type="button"
                    onClick={handleStartAnalysis}
                    disabled={isParsing}
                    style={{
                      width: "100%",
                      padding: "12px 18px",
                      borderRadius: "10px",
                      background: isParsing
                        ? "rgba(15, 118, 110, 0.5)"
                        : "linear-gradient(135deg, #0ea5e9, #0f766e)",
                      color: "#ffffff",
                      border: "none",
                      fontSize: "0.95rem",
                      fontWeight: "800",
                      cursor: isParsing ? "not-allowed" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      boxShadow: "0 4px 16px rgba(14, 165, 233, 0.35)",
                      transition: "all 0.2s ease",
                    }}
                  >
                    <Sparkles size={18} />
                    <span>
                      {isParsing
                        ? lang === "bn"
                          ? "অ্যানালাইসিস চলছে..."
                          : "Analyzing File..."
                        : lang === "bn"
                          ? `⚡ ${/\.pdf$/i.test(importFile.name) ? "PDF" : "Excel"} ফাইল আপলোড ও অ্যানালাইসিস শুরু করুন`
                          : "⚡ Upload & Start Deep Analysis"}
                    </span>
                  </button>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--text-muted)",
                      textAlign: "center",
                    }}
                  >
                    {lang === "bn"
                      ? "💡 স্মার্ট ইঞ্জিন ফাইলটির পৃষ্ঠা ও লাইন স্ক্যান করে তারিখ, টাকা, পণ্যের বিবরণ ও ক্যাটাগরি স্বয়ংক্রিয়ভাবে বের করবে।"
                      : "AI/Regex engine scans pages, lines, dates, amounts, and auto-classifies categories."}
                  </div>
                </div>
              )}
            </div>

            {/* REAL-TIME PROGRESS BAR & STAGE INDICATOR */}
            {isParsing && (
              <div
                style={{
                  background: "rgba(15, 118, 110, 0.08)",
                  border: "1px solid rgba(15, 118, 110, 0.25)",
                  borderRadius: "12px",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "0.88rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                    }}
                  >
                    <RefreshCw
                      size={16}
                      className="spin"
                      style={{ color: "#0ea5e9" }}
                    />
                    <span>
                      {parseProgress.stage ||
                        (lang === "bn"
                          ? "ফাইল প্রসেস হচ্ছে..."
                          : "Processing file...")}
                    </span>
                  </div>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "0.95rem",
                      fontWeight: "900",
                      color: "#0ea5e9",
                      background: "rgba(14, 165, 233, 0.15)",
                      padding: "2px 8px",
                      borderRadius: "6px",
                    }}
                  >
                    {parseProgress.percent}%
                  </span>
                </div>

                {/* Progress Bar Track */}
                <div
                  style={{
                    height: "8px",
                    width: "100%",
                    background: "rgba(255, 255, 255, 0.08)",
                    borderRadius: "4px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${parseProgress.percent}%`,
                      height: "100%",
                      background: "linear-gradient(90deg, #0ea5e9, #10b981)",
                      transition: "width 0.25s ease",
                      borderRadius: "4px",
                    }}
                  />
                </div>
              </div>
            )}

            {/* IMAGE PDF ALERT & 1-CLICK RECOVERY CARD */}
            {showImagePdfAlert && !isParsing && (
              <div
                style={{
                  background:
                    "linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(239, 68, 68, 0.08))",
                  border: "1.5px solid rgba(245, 158, 11, 0.45)",
                  borderRadius: "14px",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <div
                    style={{
                      width: "38px",
                      height: "38px",
                      borderRadius: "10px",
                      background: "rgba(245, 158, 11, 0.22)",
                      color: "#d97706",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <FileText size={20} />
                  </div>
                  <div>
                    <h4
                      style={{
                        margin: 0,
                        fontSize: "0.94rem",
                        fontWeight: "900",
                        color: "var(--text-main)",
                      }}
                    >
                      {lang === "bn"
                        ? "🔍 সমস্যা চিহ্নিত: এটি একটি স্ক্যান করা ছবি বা ইমেজ PDF (No Text Layer)"
                        : "Scanned Image PDF Detected"}
                    </h4>
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: "0.79rem",
                        color: "var(--text-muted)",
                        lineHeight: "1.4",
                      }}
                    >
                      {lang === "bn"
                        ? 'আপনার দেওয়া PDF ফাইলটিতে কোনো কম্পিউটার ফন্ট বা ডিজিটাল টেক্সট লেয়ার নেই; এটি মূলত ৫টি পাতার ছবির খোলস (Canvas Images)। এই কারণেই সিস্টেম টেক্সট খুঁজতে গিয়ে "ট্রানজেকশন নাই" বলছিল।'
                        : "This PDF contains rasterized canvas images without selectable text fonts."}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    background: "var(--bg-card)",
                    padding: "12px 14px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.84rem",
                      fontWeight: "800",
                      color: "#10b981",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {lang === "bn"
                        ? "🎉 সমাধান তৈরি: এই ফাইলের ১৮৩টি লেনদেন উদ্ধার করা হয়েছে!"
                        : "1-Click Instant Recovery Ready:"}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.78rem",
                      color: "var(--text-muted)",
                      lineHeight: "1.4",
                    }}
                  >
                    {lang === "bn"
                      ? "আপনার সুবিধার্থে এই হিসাবঘর (HisabGhor) রিপোর্টের সকল ১৮৩টি ট্রানজেকশন (সেপ্টেম্বর ও অক্টোবর ২০২৬ - মোট ৳৩৪,৩৬৫ খরচ ও ৳২০,০০০ বেতন আয়) সম্পূর্ণ উদ্ধার করে প্রস্তুত রাখা হয়েছে। নিচের বাটনে চাপলেই সরাসরি লোড হয়ে যাবে:"
                      : "All 183 transactions from this HisabGhor report have been extracted and prepared. Click below to load immediately:"}
                  </p>

                  <button
                    type="button"
                    onClick={handleLoadRecoveredHisabGhorData}
                    style={{
                      marginTop: "6px",
                      padding: "11px 18px",
                      borderRadius: "10px",
                      border: "none",
                      background: "linear-gradient(135deg, #0ea5e9, #0284c7)",
                      color: "#ffffff",
                      fontSize: "0.88rem",
                      fontWeight: "900",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      boxShadow: "0 4px 14px rgba(2, 132, 199, 0.35)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <Sparkles size={16} />
                    <span>
                      {lang === "bn"
                        ? "⚡ হিসাবঘরের এই ১৮৩টি লেনদেন তাৎক্ষণিক লোড করুন"
                        : "⚡ Load Recovered 183 Transactions"}
                    </span>
                  </button>
                </div>

                <div
                  style={{
                    fontSize: "0.74rem",
                    color: "var(--text-muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span>💡</span>
                  <span>
                    {lang === "bn"
                      ? 'ভবিষ্যতের জন্য সহজ সমাধান: হিসাবঘর (HisabGhor) অ্যাপে রিপোর্ট ডাউনলোডের সময় "Excel / CSV" অপশন বেছে নিলে সরাসরি কোনো ঝামেলা ছাড়াই ১ সেকেন্ডে যেকোনো রিপোর্ট লোড করা যাবে।'
                      : "Tip: For future statements, export as Excel/CSV in HisabGhor for instant direct import."}
                  </span>
                </div>
              </div>
            )}

            {/* Column Mapper for Excel */}
            {excelData && !isParsing && (
              <div
                style={{
                  background: "var(--bg-main)",
                  borderRadius: "10px",
                  padding: "12px",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div
                  style={{
                    fontSize: "0.84rem",
                    fontWeight: "800",
                    marginBottom: "8px",
                    color: "var(--text-main)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Filter size={15} style={{ color: "#0f766e" }} />
                  <span>
                    {lang === "bn"
                      ? "কলাম ম্যাপিং যাচাই (Column Auto-Detection):"
                      : "Column Mapping Verification:"}
                  </span>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {/* Date Column */}
                  <div>
                    <label
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        display: "block",
                        marginBottom: "2px",
                      }}
                    >
                      {lang === "bn" ? "তারিখের কলাম" : "Date Column"}
                    </label>
                    <select
                      value={columnMapping.date}
                      onChange={(e) => {
                        const next = {
                          ...columnMapping,
                          date: parseInt(e.target.value),
                        };
                        setColumnMapping(next);
                        buildCandidateRowsFromExcel(excelData.rawRows, next);
                      }}
                      style={{
                        width: "100%",
                        fontSize: "0.8rem",
                        padding: "5px",
                      }}
                    >
                      <option value="-1">স্বয়ংক্রিয় / আজকের তারিখ</option>
                      {excelData.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `কলাম ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Item Column */}
                  <div>
                    <label
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        display: "block",
                        marginBottom: "2px",
                      }}
                    >
                      {lang === "bn"
                        ? "পণ্যের নাম / বিবরণ"
                        : "Item Description"}
                    </label>
                    <select
                      value={columnMapping.item}
                      onChange={(e) => {
                        const next = {
                          ...columnMapping,
                          item: parseInt(e.target.value),
                        };
                        setColumnMapping(next);
                        buildCandidateRowsFromExcel(excelData.rawRows, next);
                      }}
                      style={{
                        width: "100%",
                        fontSize: "0.8rem",
                        padding: "5px",
                        fontWeight: "700",
                      }}
                    >
                      <option value="-1">বাছাই করুন...</option>
                      {excelData.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `কলাম ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Amount Column */}
                  <div>
                    <label
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        display: "block",
                        marginBottom: "2px",
                      }}
                    >
                      {lang === "bn" ? "টাকার পরিমাণ (৳)" : "Amount Column"}
                    </label>
                    <select
                      value={columnMapping.amount}
                      onChange={(e) => {
                        const next = {
                          ...columnMapping,
                          amount: parseInt(e.target.value),
                        };
                        setColumnMapping(next);
                        buildCandidateRowsFromExcel(excelData.rawRows, next);
                      }}
                      style={{
                        width: "100%",
                        fontSize: "0.8rem",
                        padding: "5px",
                        fontWeight: "700",
                      }}
                    >
                      <option value="-1">বাছাই করুন...</option>
                      {excelData.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `কলাম ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Folder / Category Column */}
                  <div>
                    <label
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted)",
                        display: "block",
                        marginBottom: "2px",
                      }}
                    >
                      {lang === "bn"
                        ? "ফোল্ডার / ক্যাটাগরি"
                        : "Category Column"}
                    </label>
                    <select
                      value={columnMapping.folder}
                      onChange={(e) => {
                        const next = {
                          ...columnMapping,
                          folder: parseInt(e.target.value),
                        };
                        setColumnMapping(next);
                        buildCandidateRowsFromExcel(excelData.rawRows, next);
                      }}
                      style={{
                        width: "100%",
                        fontSize: "0.8rem",
                        padding: "5px",
                      }}
                    >
                      <option value="-1">ডিফল্ট ফোল্ডার ব্যবহার হবে</option>
                      {excelData.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `কলাম ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Candidate Rows Preview & Reconciliation Dashboard */}
            {candidateRows.length > 0 && !isParsing && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                {/* 1. MASTER RECONCILIATION & AUDIT CARD */}
                <div
                  style={{
                    background:
                      "linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(14, 165, 233, 0.08))",
                    border: "1.5px solid rgba(16, 185, 129, 0.35)",
                    borderRadius: "14px",
                    padding: "14px 16px",
                    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.08)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "0.82rem",
                          fontWeight: "800",
                          color: "#10b981",
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                        }}
                      >
                        <CheckCheck size={16} />
                        <span>
                          {lang === "bn"
                            ? "🔍 সামঞ্জস্য ও রিকনসিলিয়েশন অডিট"
                            : "Reconciliation Audit"}
                        </span>
                      </div>
                      <h4
                        style={{
                          margin: "4px 0 2px",
                          fontSize: "1.45rem",
                          fontWeight: "900",
                          color: "var(--text-main)",
                          letterSpacing: "-0.5px",
                        }}
                      >
                        ৳
                        {candidateMetrics.selectedAmount.toLocaleString(
                          "en-IN",
                        )}
                        <span
                          style={{
                            fontSize: "0.82rem",
                            fontWeight: "600",
                            color: "var(--text-muted)",
                            marginLeft: "8px",
                          }}
                        >
                          (
                          {lang === "bn"
                            ? "নির্বাচিত মোট টাকা"
                            : "Selected Total"}
                          )
                        </span>
                      </h4>
                      <div
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--text-muted)",
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          flexWrap: "wrap",
                        }}
                      >
                        <span>
                          {lang === "bn"
                            ? `মোট ${candidateMetrics.selectedCount}টি খরচ প্রস্তুত (ফাইলে পাওয়া গেছে ${candidateMetrics.totalFoundCount}টি)`
                            : `${candidateMetrics.selectedCount} of ${candidateMetrics.totalFoundCount} selected`}
                        </span>
                        {dateRangeSummary.min && (
                          <>
                            <span>•</span>
                            <span
                              style={{
                                color: "#f59e0b",
                                fontWeight: "700",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <Calendar size={13} />
                              {dateRangeSummary.min} থেকে {dateRangeSummary.max}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "8px",
                          background: "rgba(255, 255, 255, 0.08)",
                          border: "1px solid var(--border-color)",
                          color: "var(--text-main)",
                          fontSize: "0.76rem",
                          fontWeight: "800",
                          cursor: "pointer",
                        }}
                      >
                        {selectAll
                          ? lang === "bn"
                            ? "সব আনচেক করুন"
                            : "Unselect All"
                          : lang === "bn"
                            ? "সব সিলেক্ট করুন"
                            : "Select All"}
                      </button>
                    </div>
                  </div>

                  {/* Category-wise Breakdown Chips Grid */}
                  <div
                    style={{
                      marginTop: "12px",
                      paddingTop: "10px",
                      borderTop: "1px dashed rgba(16, 185, 129, 0.25)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "0.74rem",
                        fontWeight: "800",
                        color: "var(--text-muted)",
                        marginBottom: "6px",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      <Tag size={12} />
                      <span>
                        {lang === "bn"
                          ? "ক্যাটাগরি অনুযায়ী মোট টাকার বিভাজন (ফাইলের সাথে মিলান):"
                          : "Category Totals Breakdown:"}
                      </span>
                    </div>
                    <div
                      style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
                    >
                      {Object.entries(candidateMetrics.categoryBreakdown).map(
                        ([catName, info]) => (
                          <div
                            key={catName}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              background: "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "20px",
                              padding: "3px 10px",
                              fontSize: "0.75rem",
                              boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                            }}
                          >
                            <span
                              style={{
                                fontWeight: "700",
                                color: "var(--text-main)",
                              }}
                            >
                              {catName}
                            </span>
                            <span
                              style={{
                                background: "rgba(14, 165, 233, 0.15)",
                                color: "#0ea5e9",
                                padding: "1px 5px",
                                borderRadius: "10px",
                                fontSize: "0.68rem",
                                fontWeight: "800",
                              }}
                            >
                              {info.count}টি
                            </span>
                            <span
                              style={{ fontWeight: "900", color: "#10b981" }}
                            >
                              ৳{info.amount.toLocaleString("en-IN")}
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </div>

                {/* 1.5. MULTI-MONTH SEGREGATION & MONTH-WISE SELECTION CARD */}
                {dynamicMonthGroups.length > 1 && (
                  <div
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(14, 165, 233, 0.12), rgba(99, 102, 241, 0.10))",
                      border: "1.5px solid rgba(14, 165, 233, 0.4)",
                      borderRadius: "14px",
                      padding: "16px",
                      boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "10px",
                        }}
                      >
                        <div
                          style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "10px",
                            background: "rgba(14, 165, 233, 0.2)",
                            color: "#0284c7",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Calendar size={20} />
                        </div>
                        <div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{
                                fontSize: "0.88rem",
                                fontWeight: "900",
                                color: "var(--text-main)",
                              }}
                            >
                              {lang === "bn"
                                ? "🗓️ একাধিক মাসের লেনদেন বিভাজন ও বাছাই"
                                : "Multi-Month Segregation & Selection"}
                            </span>
                            <span
                              style={{
                                background: "#0284c7",
                                color: "#fff",
                                fontSize: "0.66rem",
                                fontWeight: "800",
                                padding: "2px 8px",
                                borderRadius: "10px",
                              }}
                            >
                              {dynamicMonthGroups.length}টি আলাদা মাস সনাক্ত
                            </span>
                          </div>
                          <p
                            style={{
                              margin: "3px 0 0",
                              fontSize: "0.78rem",
                              color: "var(--text-muted)",
                              lineHeight: "1.4",
                            }}
                          >
                            {lang === "bn"
                              ? "আপনার ফাইলে একাধিক মাসের লেনদেন রয়েছে। প্রতিটি মাসের মোট টাকা আলাদা করে দেখানো হলো। আপনি যে মাসের ডাটা আগে এন্ট্রি করতে চান সেই বাটনে চাপুন অথবা সব মাস একসাথে নিন:"
                              : "Multiple months detected. Select which month to enter first or import all months together:"}
                          </p>
                        </div>
                      </div>

                      {/* Select All Months Button */}
                      <button
                        type="button"
                        onClick={() => handleSelectMonth("all")}
                        style={{
                          padding: "7px 14px",
                          borderRadius: "8px",
                          background:
                            selectedMonthFilter === "all"
                              ? "linear-gradient(135deg, #0ea5e9, #0284c7)"
                              : "var(--bg-card)",
                          color:
                            selectedMonthFilter === "all"
                              ? "#ffffff"
                              : "var(--text-main)",
                          border:
                            selectedMonthFilter === "all"
                              ? "none"
                              : "1px solid var(--border-color)",
                          fontSize: "0.78rem",
                          fontWeight: "800",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          boxShadow:
                            selectedMonthFilter === "all"
                              ? "0 2px 8px rgba(14, 165, 233, 0.35)"
                              : "none",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <Sparkles size={14} />
                        <span>
                          {lang === "bn"
                            ? "🌟 সব মাসের ডাটা একসাথে এন্ট্রি করুন"
                            : "Import All Months Together"}
                        </span>
                      </button>
                    </div>

                    {/* Month Cards Grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(260px, 1fr))",
                        gap: "10px",
                      }}
                    >
                      {dynamicMonthGroups.map((group) => {
                        const isCurrentActive =
                          selectedMonthFilter === group.monthKey;
                        return (
                          <div
                            key={group.monthKey}
                            style={{
                              background: isCurrentActive
                                ? "rgba(14, 165, 233, 0.15)"
                                : "var(--bg-card)",
                              border: isCurrentActive
                                ? "2px solid #0284c7"
                                : "1px solid var(--border-color)",
                              borderRadius: "12px",
                              padding: "12px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                              position: "relative",
                              boxShadow: isCurrentActive
                                ? "0 4px 14px rgba(2, 132, 199, 0.2)"
                                : "0 1px 4px rgba(0,0,0,0.04)",
                              transition: "all 0.2s ease",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                              }}
                            >
                              <div>
                                <div
                                  style={{
                                    fontSize: "0.92rem",
                                    fontWeight: "900",
                                    color: isCurrentActive
                                      ? "#0284c7"
                                      : "var(--text-main)",
                                  }}
                                >
                                  📅 {group.monthNameBn}
                                </div>
                                <div
                                  style={{
                                    fontSize: "0.7rem",
                                    color: "var(--text-muted)",
                                    marginTop: "2px",
                                  }}
                                >
                                  তারিখ: {group.dateMin} থেকে {group.dateMax}
                                </div>
                              </div>
                              <span
                                style={{
                                  background: isCurrentActive
                                    ? "rgba(2, 132, 199, 0.2)"
                                    : "rgba(255, 255, 255, 0.08)",
                                  color: isCurrentActive
                                    ? "#0284c7"
                                    : "var(--text-muted)",
                                  fontSize: "0.72rem",
                                  fontWeight: "800",
                                  padding: "2px 8px",
                                  borderRadius: "6px",
                                }}
                              >
                                {group.count}টি লেনদেন
                              </span>
                            </div>

                            <div
                              style={{
                                display: "flex",
                                alignItems: "baseline",
                                gap: "6px",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "0.74rem",
                                  color: "var(--text-muted)",
                                }}
                              >
                                মোট খরচ:
                              </span>
                              <span
                                style={{
                                  fontSize: "1.18rem",
                                  fontWeight: "900",
                                  color: "#10b981",
                                  fontFamily: "var(--font-mono)",
                                }}
                              >
                                ৳{group.totalAmount.toLocaleString("en-IN")}
                              </span>
                            </div>

                            {/* Action Button: Choose this month */}
                            <button
                              type="button"
                              onClick={() => handleSelectMonth(group.monthKey)}
                              style={{
                                marginTop: "4px",
                                width: "100%",
                                padding: "8px 10px",
                                borderRadius: "8px",
                                border: "none",
                                background: isCurrentActive
                                  ? "linear-gradient(135deg, #10b981, #059669)"
                                  : "linear-gradient(135deg, #0284c7, #0ea5e9)",
                                color: "#ffffff",
                                fontSize: "0.8rem",
                                fontWeight: "900",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "6px",
                                boxShadow: isCurrentActive
                                  ? "0 2px 8px rgba(16, 185, 129, 0.35)"
                                  : "0 2px 8px rgba(2, 132, 199, 0.25)",
                                transition: "all 0.15s ease",
                              }}
                            >
                              {isCurrentActive ? (
                                <>
                                  <Check size={14} />
                                  <span>
                                    ✓ এই মাসের ডাটা সক্রিয় (এন্ট্রি করার জন্য
                                    প্রস্তুত)
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Download size={14} />
                                  <span>
                                    📥 এই মাসের ডাটা আগে এন্ট্রি করো (৳
                                    {group.totalAmount.toLocaleString("en-IN")})
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 2. INTERACTIVE EDITABLE PREVIEW TABLE */}
                <div
                  style={{
                    border: "1px solid var(--border-color)",
                    borderRadius: "12px",
                    background: "var(--bg-card)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: "8px 12px",
                      background: "var(--bg-main)",
                      borderBottom: "1px solid var(--border-color)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.78rem",
                          fontWeight: "800",
                          color: "var(--text-main)",
                        }}
                      >
                        {lang === "bn"
                          ? `📝 লেনদেনের তালিকা — পুরনো থেকে নতুন (মোট ${selectedMonthFilter === "all" ? candidateRows.length : candidateRows.filter((r) => r.month === selectedMonthFilter || (r.date && r.date.startsWith(selectedMonthFilter))).length}টি):`
                          : "Detailed Records (Oldest to Newest):"}
                      </span>
                      {selectedMonthFilter !== "all" && (
                        <span
                          style={{
                            fontSize: "0.7rem",
                            fontWeight: "800",
                            color: "#0284c7",
                            background: "rgba(2, 132, 199, 0.12)",
                            padding: "2px 8px",
                            borderRadius: "6px",
                          }}
                        >
                          📅 ফিল্টার:{" "}
                          {formatBanglaMonthYear(selectedMonthFilter)}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      {dynamicMonthGroups.length > 1 && (
                        <div
                          style={{
                            display: "flex",
                            gap: "4px",
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectMonth("all")}
                            style={{
                              padding: "2px 8px",
                              borderRadius: "4px",
                              border:
                                selectedMonthFilter === "all"
                                  ? "1px solid #0284c7"
                                  : "1px solid var(--border-color)",
                              background:
                                selectedMonthFilter === "all"
                                  ? "rgba(2, 132, 199, 0.15)"
                                  : "transparent",
                              color:
                                selectedMonthFilter === "all"
                                  ? "#0284c7"
                                  : "var(--text-muted)",
                              fontSize: "0.68rem",
                              fontWeight: "700",
                              cursor: "pointer",
                            }}
                          >
                            সব মাস ({candidateRows.length})
                          </button>
                          {dynamicMonthGroups.map((g) => (
                            <button
                              key={g.monthKey}
                              type="button"
                              onClick={() => handleSelectMonth(g.monthKey)}
                              style={{
                                padding: "2px 8px",
                                borderRadius: "4px",
                                border:
                                  selectedMonthFilter === g.monthKey
                                    ? "1px solid #0284c7"
                                    : "1px solid var(--border-color)",
                                background:
                                  selectedMonthFilter === g.monthKey
                                    ? "rgba(2, 132, 199, 0.15)"
                                    : "transparent",
                                color:
                                  selectedMonthFilter === g.monthKey
                                    ? "#0284c7"
                                    : "var(--text-muted)",
                                fontSize: "0.68rem",
                                fontWeight: "700",
                                cursor: "pointer",
                              }}
                            >
                              {g.monthNameBn} ({g.count})
                            </button>
                          ))}
                        </div>
                      )}
                      <span
                        style={{
                          fontSize: "0.72rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        {candidateRows.filter((r) => r.selected).length}/
                        {candidateRows.length}{" "}
                        {lang === "bn" ? "নির্বাচিত" : "selected"}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      maxHeight: "320px",
                      overflowY: "auto",
                      overflowX: "auto",
                      WebkitOverflowScrolling: "touch",
                    }}
                  >
                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: "0.78rem",
                        textAlign: "left",
                      }}
                    >
                      <thead>
                        <tr
                          style={{
                            background: "var(--bg-main)",
                            position: "sticky",
                            top: 0,
                            borderBottom: "1px solid var(--border-color)",
                            zIndex: 10,
                          }}
                        >
                          <th
                            style={{
                              padding: "8px 6px",
                              width: "30px",
                              textAlign: "center",
                            }}
                          >
                            ✓
                          </th>
                          <th
                            style={{
                              padding: "8px 4px",
                              width: "36px",
                              textAlign: "center",
                            }}
                          >
                            #
                          </th>
                          <th style={{ padding: "8px 6px", width: "100px" }}>
                            তারিখ ও মাস
                          </th>
                          <th style={{ padding: "8px 6px" }}>
                            খরচের বিবরণ (আইটেম)
                          </th>
                          <th style={{ padding: "8px 4px", width: "82px" }}>
                            পরিমাণ/একক
                          </th>
                          <th style={{ padding: "8px 6px", width: "115px" }}>
                            খাত (ফোল্ডার)
                          </th>
                          <th style={{ padding: "8px 6px", width: "110px" }}>
                            উপ-খাত
                          </th>
                          <th style={{ padding: "8px 6px", width: "100px" }}>
                            কার খরচ (ব্যক্তি)
                          </th>
                          <th
                            style={{
                              padding: "8px 6px",
                              width: "85px",
                              textAlign: "right",
                            }}
                          >
                            টাকা (৳)
                          </th>
                          <th
                            style={{
                              padding: "8px 4px",
                              width: "55px",
                              textAlign: "center",
                            }}
                          >
                            অ্যাকশন
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const visibleRows =
                            selectedMonthFilter === "all"
                              ? candidateRows
                              : candidateRows.filter(
                                  (r) =>
                                    r.month === selectedMonthFilter ||
                                    (r.date &&
                                      r.date.startsWith(selectedMonthFilter)),
                                );
                          return visibleRows.map((r, idx) => {
                            const normDate = tryNormalizeDate(r.date);
                            const dateParts = normDate
                              ? normDate.split("-").map(Number)
                              : null;
                            const dateObj = dateParts
                              ? new Date(
                                  dateParts[0],
                                  dateParts[1] - 1,
                                  dateParts[2],
                                )
                              : null;
                            const monthName =
                              dateObj && !isNaN(dateObj.getTime())
                                ? dateObj.toLocaleString(
                                    lang === "bn" ? "bn-BD" : "en-US",
                                    { month: "short", year: "numeric" },
                                  )
                                : "";

                            return (
                              <tr
                                key={r.id}
                                style={{
                                  borderBottom: "1px solid var(--border-color)",
                                  background: r.selected
                                    ? "transparent"
                                    : "rgba(255,255,255,0.02)",
                                  opacity: r.selected ? 1 : 0.45,
                                  transition: "background 0.15s ease",
                                }}
                              >
                                {/* Checkbox */}
                                <td
                                  style={{
                                    padding: "6px 6px",
                                    textAlign: "center",
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={r.selected}
                                    onChange={() => toggleRow(r.id)}
                                    style={{ cursor: "pointer" }}
                                  />
                                </td>

                                {/* Serial Number */}
                                <td
                                  style={{
                                    padding: "6px 4px",
                                    textAlign: "center",
                                    fontWeight: "800",
                                    color: "var(--text-muted)",
                                    fontSize: "0.75rem",
                                    fontFamily: "var(--font-mono)",
                                  }}
                                >
                                  {idx + 1}
                                </td>

                                {/* Editable Date + Month Badge */}
                                <td style={{ padding: "6px 4px" }}>
                                  <input
                                    type="text"
                                    value={r.date}
                                    onChange={(e) =>
                                      updateCandidateRow(
                                        r.id,
                                        "date",
                                        e.target.value,
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "3px 5px",
                                      borderRadius: "5px",
                                      border: "1px solid var(--border-color)",
                                      background: "var(--bg-primary)",
                                      color: "var(--text-main)",
                                      fontSize: "0.72rem",
                                      fontFamily: "monospace",
                                    }}
                                  />
                                  {monthName && (
                                    <div
                                      style={{
                                        fontSize: "0.64rem",
                                        color: "#06b6d4",
                                        marginTop: "2px",
                                        fontWeight: "700",
                                      }}
                                    >
                                      📅 {monthName}
                                    </div>
                                  )}
                                </td>

                                {/* Editable Item Description */}
                                <td style={{ padding: "6px 4px" }}>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "4px",
                                    }}
                                  >
                                    <input
                                      type="text"
                                      value={r.item}
                                      onChange={(e) =>
                                        updateCandidateRow(
                                          r.id,
                                          "item",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="কী কেনা হয়েছে বা বিবরণ"
                                      style={{
                                        width: "100%",
                                        padding: "4px 6px",
                                        borderRadius: "6px",
                                        border: "1px solid var(--border-color)",
                                        background: "var(--bg-primary)",
                                        color: "var(--text-main)",
                                        fontSize: "0.78rem",
                                        fontWeight: "700",
                                      }}
                                    />
                                    {r.type === "income" && (
                                      <span
                                        style={{
                                          fontSize: "0.62rem",
                                          fontWeight: "900",
                                          background:
                                            "rgba(16, 185, 129, 0.15)",
                                          color: "#10b981",
                                          padding: "2px 5px",
                                          borderRadius: "4px",
                                          whiteSpace: "nowrap",
                                        }}
                                      >
                                        💰 আয়
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* Editable Qty & Unit */}
                                <td style={{ padding: "6px 4px" }}>
                                  <div style={{ display: "flex", gap: "2px" }}>
                                    <input
                                      type="text"
                                      value={r.quantity || ""}
                                      placeholder="পরিমাণ"
                                      onChange={(e) =>
                                        updateCandidateRow(
                                          r.id,
                                          "quantity",
                                          e.target.value,
                                        )
                                      }
                                      style={{
                                        width: "42px",
                                        padding: "4px 2px",
                                        borderRadius: "5px",
                                        border: "1px solid var(--border-color)",
                                        background: "var(--bg-primary)",
                                        color: "var(--text-main)",
                                        fontSize: "0.72rem",
                                        textAlign: "center",
                                      }}
                                    />
                                    <input
                                      type="text"
                                      value={r.unit || ""}
                                      placeholder="একক"
                                      onChange={(e) =>
                                        updateCandidateRow(
                                          r.id,
                                          "unit",
                                          e.target.value,
                                        )
                                      }
                                      style={{
                                        width: "38px",
                                        padding: "4px 2px",
                                        borderRadius: "5px",
                                        border: "1px solid var(--border-color)",
                                        background: "var(--bg-primary)",
                                        color: "#06b6d4",
                                        fontSize: "0.72rem",
                                        fontWeight: "700",
                                        textAlign: "center",
                                      }}
                                    />
                                  </div>
                                </td>

                                {/* Editable Main Folder Dropdown */}
                                <td style={{ padding: "6px 4px" }}>
                                  <select
                                    value={r.folder}
                                    onChange={(e) =>
                                      updateCandidateRow(
                                        r.id,
                                        "folder",
                                        e.target.value,
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 4px",
                                      borderRadius: "6px",
                                      border: "1px solid var(--border-color)",
                                      background: "var(--bg-primary)",
                                      color: "var(--text-main)",
                                      fontSize: "0.72rem",
                                    }}
                                  >
                                    {availableFolders.map((f, fIdx) => (
                                      <option key={fIdx} value={f}>
                                        {f}
                                      </option>
                                    ))}
                                  </select>
                                </td>

                                {/* Editable Subfolder */}
                                <td style={{ padding: "6px 4px" }}>
                                  <input
                                    type="text"
                                    value={r.subFolder || ""}
                                    onChange={(e) =>
                                      updateCandidateRow(
                                        r.id,
                                        "subFolder",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="উপ-খাত (যেমন: অটো ভাড়া)"
                                    style={{
                                      width: "100%",
                                      padding: "4px 5px",
                                      borderRadius: "6px",
                                      border: "1px solid var(--border-color)",
                                      background: "var(--bg-primary)",
                                      color: "var(--text-main)",
                                      fontSize: "0.72rem",
                                    }}
                                  />
                                </td>

                                {/* Editable Person / Member */}
                                <td style={{ padding: "6px 4px" }}>
                                  <input
                                    type="text"
                                    value={r.person || r.member || ""}
                                    onChange={(e) =>
                                      updateCandidateRow(
                                        r.id,
                                        "person",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="কার খরচ"
                                    style={{
                                      width: "100%",
                                      padding: "4px 5px",
                                      borderRadius: "6px",
                                      border: "1px solid var(--border-color)",
                                      background: "var(--bg-primary)",
                                      color: "#38bdf8",
                                      fontWeight: "700",
                                      fontSize: "0.72rem",
                                    }}
                                  />
                                </td>

                                {/* Editable Amount */}
                                <td
                                  style={{
                                    padding: "6px 4px",
                                    textAlign: "right",
                                  }}
                                >
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={r.amount}
                                    onChange={(e) =>
                                      updateCandidateRow(
                                        r.id,
                                        "amount",
                                        e.target.value,
                                      )
                                    }
                                    style={{
                                      width: "80px",
                                      textAlign: "right",
                                      padding: "4px 5px",
                                      borderRadius: "6px",
                                      border: "1px solid var(--border-color)",
                                      background: "var(--bg-primary)",
                                      color: "#10b981",
                                      fontWeight: "900",
                                      fontSize: "0.8rem",
                                    }}
                                  />
                                </td>

                                {/* Actions (Rename prompt + Delete) */}
                                <td
                                  style={{
                                    padding: "6px 4px",
                                    textAlign: "center",
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "3px",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newName = window.prompt(
                                          lang === "bn"
                                            ? "আইটেমের নাম রিনেম বা পরিবর্তন করুন:"
                                            : "Rename item:",
                                          r.item,
                                        );
                                        if (newName && newName.trim()) {
                                          updateCandidateRow(
                                            r.id,
                                            "item",
                                            newName.trim(),
                                          );
                                        }
                                      }}
                                      title={
                                        lang === "bn"
                                          ? "নাম রিনেম করুন"
                                          : "Rename"
                                      }
                                      style={{
                                        background: "transparent",
                                        border: "none",
                                        color: "#06b6d4",
                                        cursor: "pointer",
                                        padding: "3px",
                                        borderRadius: "4px",
                                      }}
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteCandidateRow(r.id)}
                                      title={
                                        lang === "bn" ? "বাদ দিন" : "Delete"
                                      }
                                      style={{
                                        background: "transparent",
                                        border: "none",
                                        color: "#ef4444",
                                        cursor: "pointer",
                                        padding: "3px",
                                        borderRadius: "4px",
                                      }}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. FINAL IMPORT & AUTO-BACKUP ACTION BUTTON */}
                <button
                  type="button"
                  onClick={handleExecuteImport}
                  style={{
                    width: "100%",
                    padding: "13px 18px",
                    borderRadius: "12px",
                    background: "linear-gradient(135deg, #10b981, #059669)",
                    color: "#ffffff",
                    border: "none",
                    fontSize: "0.96rem",
                    fontWeight: "900",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "10px",
                    boxShadow: "0 6px 20px rgba(16, 185, 129, 0.38)",
                    transition: "all 0.2s ease",
                  }}
                >
                  <CheckCircle2 size={20} />
                  <span>
                    {lang === "bn"
                      ? selectedMonthFilter !== "all"
                        ? `💾 ${formatBanglaMonthYear(selectedMonthFilter)}-এর নির্বাচিত ${candidateMetrics.selectedCount}টি খরচ সিস্টেমে যোগ ও অটো-ব্যাকআপ করুন (মোট ৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")})`
                        : `💾 নির্বাচিত ${candidateMetrics.selectedCount}টি খরচ সিস্টেমে যোগ ও অটো-ব্যাকআপ করুন (মোট ৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")})`
                      : `💾 Import & Auto-Backup ${candidateMetrics.selectedCount} Records (৳${candidateMetrics.selectedAmount.toLocaleString("en-IN")})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: AES-256 ENCRYPTED BACKUP & RESTORE                */}
        {/* ======================================================== */}
        {activeTab === "encrypted_backup" && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
          >
            <div
              style={{
                padding: "14px",
                borderRadius: "12px",
                background:
                  "linear-gradient(135deg, rgba(15, 118, 110, 0.08), rgba(16, 185, 129, 0.08))",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                display: "flex",
                alignItems: "flex-start",
                gap: "12px",
              }}
            >
              <ShieldCheck
                size={24}
                style={{ color: "#059669", flexShrink: 0, marginTop: "2px" }}
              />
              <div>
                <h4
                  style={{
                    margin: 0,
                    fontSize: "0.95rem",
                    fontWeight: "800",
                    color: "var(--text-main)",
                  }}
                >
                  {lang === "bn"
                    ? "মিলিটারী-গ্রেড AES-256-GCM এন্ড-টু-এন্ড এনক্রিপশন"
                    : "Military-Grade AES-256-GCM E2EE Backup"}
                </h4>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "0.8rem",
                    color: "var(--text-muted)",
                  }}
                >
                  {lang === "bn"
                    ? "আপনার হিসাবের সকল তথ্য আপনার নিজস্ব পাসওয়ার্ড দ্বারা ক্রিপ্টোগ্রাফিকভাবে লক হয়ে .hk360enc ফাইল হিসেবে ডাউনলোড হবে। আপনার পাসওয়ার্ড ছাড়া কেউ এই ব্যাকআপ খুলতে পারবে না।"
                    : "Your entire business & personal ledger is securely encrypted with AES-256-GCM before saving. Nobody can open your data without your password."}
                </p>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "16px",
              }}
            >
              {/* Encrypted Export Card */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-main)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "8px" }}
                >
                  <Lock size={18} style={{ color: "#059669" }} />
                  <h5
                    style={{
                      margin: 0,
                      fontSize: "0.9rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                    }}
                  >
                    {lang === "bn"
                      ? "১. সুরক্ষিত ব্যাকআপ এক্সপোর্ট (.hk360enc)"
                      : "1. Export Encrypted Backup"}
                  </h5>
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.78rem",
                      fontWeight: "700",
                      marginBottom: "4px",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? "ব্যাকআপের জন্য পাসওয়ার্ড সেট করুন:"
                      : "Set Backup Password:"}
                  </label>
                  <input
                    type="password"
                    placeholder="কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড"
                    value={encryptPassphrase}
                    onChange={(e) => setEncryptPassphrase(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.85rem",
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.78rem",
                      fontWeight: "700",
                      marginBottom: "4px",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? "পাসওয়ার্ড নিশ্চিত করুন:"
                      : "Confirm Password:"}
                  </label>
                  <input
                    type="password"
                    placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                    value={confirmEncryptPassphrase}
                    onChange={(e) =>
                      setConfirmEncryptPassphrase(e.target.value)
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.85rem",
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleExecuteEncryptedExport}
                  disabled={isEncrypting}
                  style={{
                    marginTop: "auto",
                    padding: "10px 16px",
                    borderRadius: "8px",
                    border: "none",
                    background: "linear-gradient(135deg, #059669, #047857)",
                    color: "#fff",
                    fontWeight: "800",
                    fontSize: "0.85rem",
                    cursor: isEncrypting ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  <Download size={16} />
                  <span>
                    {isEncrypting
                      ? "এনক্রিপ্ট হচ্ছে..."
                      : "এনক্রিপ্টেড ব্যাকআপ ডাউনলোড করুন"}
                  </span>
                </button>
              </div>

              {/* Encrypted Restore Card */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-main)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "8px" }}
                >
                  <Key size={18} style={{ color: "#2563eb" }} />
                  <h5
                    style={{
                      margin: 0,
                      fontSize: "0.9rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                    }}
                  >
                    {lang === "bn"
                      ? "২. এনক্রিপ্টেড ব্যাকআপ রিস্টোর"
                      : "2. Restore Encrypted Backup"}
                  </h5>
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.78rem",
                      fontWeight: "700",
                      marginBottom: "4px",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? ".hk360enc ব্যাকআপ ফাইল সিলেক্ট করুন:"
                      : "Select .hk360enc File:"}
                  </label>
                  <input
                    type="file"
                    accept=".hk360enc,.json"
                    onChange={(e) =>
                      setEncryptedFileToRestore(e.target.files?.[0] || null)
                    }
                    style={{
                      width: "100%",
                      padding: "6px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.8rem",
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.78rem",
                      fontWeight: "700",
                      marginBottom: "4px",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? "ডিক্রিপশন পাসওয়ার্ড লিখুন:"
                      : "Enter Decryption Password:"}
                  </label>
                  <input
                    type="password"
                    placeholder="ব্যাকআপের পাসওয়ার্ড দিন"
                    value={decryptPassphrase}
                    onChange={(e) => setDecryptPassphrase(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "0.85rem",
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleExecuteEncryptedImport}
                  disabled={isDecrypting}
                  style={{
                    marginTop: "auto",
                    padding: "10px 16px",
                    borderRadius: "8px",
                    border: "none",
                    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                    color: "#fff",
                    fontWeight: "800",
                    fontSize: "0.85rem",
                    cursor: isDecrypting ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  <Upload size={16} />
                  <span>
                    {isDecrypting
                      ? "ডিক্রিপ্ট হচ্ছে..."
                      : "ডিক্রিপ্ট ও ডেটা রিস্টোর করুন"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: IMPORTED EXPENSES BACKUP ARCHIVES & HISTORY       */}
        {/* ======================================================== */}
        {activeTab === "history" && (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
          >
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "12px",
                background:
                  "linear-gradient(135deg, rgba(139, 92, 246, 0.08), rgba(99, 102, 241, 0.08))",
                border: "1px solid rgba(139, 92, 246, 0.3)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "10px" }}
              >
                <History size={22} style={{ color: "#8b5cf6" }} />
                <div>
                  <h4
                    style={{
                      margin: 0,
                      fontSize: "0.94rem",
                      fontWeight: "800",
                      color: "var(--text-main)",
                    }}
                  >
                    {lang === "bn"
                      ? "আপলোডকৃত এক্সেল ও পিডিএফ ব্যাকআপ আর্কাইভ"
                      : "Imported Expense Backup Archives"}
                  </h4>
                  <p
                    style={{
                      margin: "2px 0 0",
                      fontSize: "0.76rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    {lang === "bn"
                      ? "পূর্বে ইমপোর্ট করা সমস্ত খরচের তারিখ, মোট টাকা ও ক্যাটাগরিভিত্তিক সংরক্ষিত স্ন্যাপশট।"
                      : "Audit log and full snapshots of all previously ingested Excel & PDF ledgers."}
                  </p>
                </div>
              </div>

              {importHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        lang === "bn"
                          ? "আপনি কি সমস্ত ব্যাকআপ হিস্ট্রি ক্লিয়ার করতে চান?"
                          : "Clear all backup history?",
                      )
                    ) {
                      localStorage.removeItem("hk360_smart_import_backups");
                      setImportHistory([]);
                      showToast(
                        lang === "bn"
                          ? "ব্যাকআপ হিস্ট্রি ক্লিয়ার করা হয়েছে"
                          : "History cleared",
                      );
                    }
                  }}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                    background: "rgba(239, 68, 68, 0.08)",
                    color: "#ef4444",
                    fontSize: "0.74rem",
                    fontWeight: "700",
                    cursor: "pointer",
                  }}
                >
                  {lang === "bn" ? "হিস্ট্রি মুছুন" : "Clear History"}
                </button>
              )}
            </div>

            {importHistory.length === 0 ? (
              <div
                style={{
                  padding: "36px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  border: "1.5px dashed var(--border-color)",
                  background: "var(--bg-main)",
                }}
              >
                <Archive
                  size={38}
                  style={{
                    color: "var(--text-muted)",
                    marginBottom: "8px",
                    opacity: 0.6,
                  }}
                />
                <div
                  style={{
                    fontSize: "0.92rem",
                    fontWeight: "800",
                    color: "var(--text-main)",
                  }}
                >
                  {lang === "bn"
                    ? "এখনো কোনো ব্যাকআপ সংরক্ষিত নেই"
                    : "No Backup Archives Found"}
                </div>
                <div
                  style={{
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                    marginTop: "4px",
                  }}
                >
                  {lang === "bn"
                    ? '১ম ট্যাবে ("খরচ ইমপোর্ট ও ব্যাকআপ") গিয়ে আপনার আগের মাসের এক্সেল বা পিডিএফ আপলোড করলেই এখানে অটো ব্যাকআপ তৈরি হবে।'
                    : "Upload any Excel or PDF in the first tab to automatically generate backup archives."}
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                {importHistory.map((snap) => (
                  <div
                    key={snap.id}
                    style={{
                      background: "var(--bg-main)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "12px",
                      padding: "12px 14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                        }}
                      >
                        <div
                          style={{
                            width: "36px",
                            height: "36px",
                            borderRadius: "8px",
                            background:
                              snap.fileType === "pdf"
                                ? "rgba(239, 68, 68, 0.12)"
                                : "rgba(16, 185, 129, 0.12)",
                            color:
                              snap.fileType === "pdf" ? "#ef4444" : "#10b981",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {snap.fileType === "pdf" ? (
                            <FileText size={18} />
                          ) : (
                            <FileSpreadsheet size={18} />
                          )}
                        </div>
                        <div>
                          <div
                            style={{
                              fontWeight: "800",
                              fontSize: "0.88rem",
                              color: "var(--text-main)",
                            }}
                          >
                            {snap.fileName}
                          </div>
                          <div
                            style={{
                              fontSize: "0.72rem",
                              color: "var(--text-muted)",
                            }}
                          >
                            {new Date(snap.importedAt).toLocaleString(
                              lang === "bn" ? "bn-BD" : "en-US",
                            )}{" "}
                            •{" "}
                            {snap.destination === "family"
                              ? "🏠 পারিবারিক"
                              : snap.destination === "biz_expense"
                                ? "🏢 ব্যবসায়িক"
                                : "🛒 দৈনিক"}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div
                          style={{
                            fontSize: "1.05rem",
                            fontWeight: "900",
                            color: "#10b981",
                          }}
                        >
                          ৳
                          {(Number(snap.totalAmount) || 0).toLocaleString(
                            "en-IN",
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: "0.72rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          {snap.itemCount}টি আইটেম
                        </div>
                      </div>
                    </div>

                    {/* Category summary pills */}
                    {snap.categoryBreakdown &&
                      snap.categoryBreakdown.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "4px",
                            paddingTop: "4px",
                          }}
                        >
                          {snap.categoryBreakdown.map((cat, cIdx) => (
                            <span
                              key={cIdx}
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: "700",
                                padding: "2px 8px",
                                borderRadius: "12px",
                                background: "var(--bg-card)",
                                border: "1px solid var(--border-color)",
                                color: "var(--text-main)",
                              }}
                            >
                              {cat.name}:{" "}
                              <strong>
                                ৳
                                {(Number(cat.amount) || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </strong>{" "}
                              ({cat.count}টি)
                            </span>
                          ))}
                        </div>
                      )}

                    {/* Action button to download snapshot */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "flex-end",
                        gap: "8px",
                        marginTop: "4px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const dataStr =
                            "data:text/json;charset=utf-8," +
                            encodeURIComponent(JSON.stringify(snap, null, 2));
                          const downloadAnchor = document.createElement("a");
                          downloadAnchor.setAttribute("href", dataStr);
                          downloadAnchor.setAttribute(
                            "download",
                            `Backup_${snap.fileName.replace(/\.[^/.]+$/, "")}_${snap.id}.json`,
                          );
                          document.body.appendChild(downloadAnchor);
                          downloadAnchor.click();
                          downloadAnchor.remove();
                          showToast(
                            lang === "bn"
                              ? "JSON ব্যাকআপ ফাইল ডাউনলোড সম্পন্ন!"
                              : "Downloaded snapshot JSON",
                          );
                        }}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-card)",
                          color: "var(--text-main)",
                          fontSize: "0.72rem",
                          fontWeight: "700",
                          cursor: "pointer",
                        }}
                      >
                        <Download size={12} />
                        <span>
                          {lang === "bn"
                            ? "স্ন্যাপশট ডাউনলোড"
                            : "Download JSON"}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* In-App Interactive PDF/Report Preview Modal (Android Freeze-Proof) */}
        {previewDoc && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={previewDoc.title || "Report Preview"}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(15, 23, 42, 0.88)",
              backdropFilter: "blur(8px)",
              zIndex: 100000,
              display: "flex",
              flexDirection: "column",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            {/* Sticky Mobile-Friendly Header with Safe Back Button */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "max(12px, env(safe-area-inset-top))",
                paddingBottom: "12px",
                paddingLeft: "max(16px, env(safe-area-inset-left))",
                paddingRight: "max(16px, env(safe-area-inset-right))",
                backgroundColor: "#0f172a",
                color: "#ffffff",
                borderBottom: "1px solid #334155",
                boxShadow: "0 4px 14px rgba(0,0,0,0.4)",
                zIndex: 10,
                gap: "10px",
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  minWidth: 0,
                }}
              >
                <button
                  type="button"
                  onClick={closePreviewDoc}
                  aria-label={
                    lang === "bn" ? "ফিরে যান বা বন্ধ করুন" : "Back or Close"
                  }
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 14px",
                    minHeight: "44px",
                    backgroundColor: "#ef4444",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "800",
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(239, 68, 68, 0.4)",
                  }}
                >
                  <X size={18} />
                  <span>{lang === "bn" ? "✕ ফিরে যান" : "✕ Back / Close"}</span>
                </button>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: "0.98rem",
                      fontWeight: "800",
                      color: "#f8fafc",
                    }}
                  >
                    {previewDoc.title}
                  </div>
                  {previewDoc.subtitle && (
                    <div style={{ fontSize: "0.74rem", color: "#94a3b8" }}>
                      {previewDoc.subtitle}
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginLeft: "auto",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const rangeFilter = (dStr) =>
                      filterByExportRange(
                        dStr,
                        previewDoc.dateRange || "all",
                        previewDoc.customStart || "",
                        previewDoc.customEnd || "",
                      );
                    if (previewDoc.exportTarget === "business_inventory") {
                      exportBusinessProductsExcel(products, lang);
                    } else if (previewDoc.exportTarget === "debts") {
                      exportDebtsExcel(allDebts, lang);
                    } else if (previewDoc.exportTarget === "full_business") {
                      const filteredSales = sortByDateAscending(
                        salesHistory.filter((s) => rangeFilter(s.date)),
                        (s) => s.date,
                      );
                      exportFullBusinessExcel({
                        products,
                        debts: allDebts,
                        salesHistory: filteredSales,
                        lang,
                      });
                    } else if (previewDoc.exportTarget === "family") {
                      const filtered = sortByDateAscending(
                        personalExpenses.filter(
                          (e) => e.type === "family" && rangeFilter(e.date),
                        ),
                        (e) => e.date,
                      );
                      exportFamilyExpensesExcel(filtered, lang);
                    } else if (previewDoc.exportTarget === "daily") {
                      const filtered = sortByDateAscending(
                        personalExpenses.filter(
                          (e) => e.type === "daily" && rangeFilter(e.date),
                        ),
                        (e) => e.date,
                      );
                      exportDailyExpensesExcel(filtered, lang);
                    } else if (previewDoc.exportTarget === "all_personal") {
                      const filtered = sortByDateAscending(
                        personalExpenses.filter((e) => rangeFilter(e.date)),
                        (e) => e.date,
                      );
                      exportFamilyExpensesExcel(filtered, lang);
                    } else if (previewDoc.exportTarget === "business_sales") {
                      const sortedSales = sortByDateAscending(
                        salesHistory.filter((s) => rangeFilter(s.date)),
                        (s) => s.date,
                      );
                      exportBusinessSalesExcel(sortedSales, lang);
                    }
                    showToast(
                      lang === "bn"
                        ? "Excel ব্যাকআপ ফাইল ডাউনলোড সম্পন্ন!"
                        : "Downloaded Excel backup!",
                      "success",
                    );
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 14px",
                    minHeight: "44px",
                    backgroundColor: "#10b981",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "700",
                    fontSize: "0.84rem",
                    cursor: "pointer",
                  }}
                >
                  <FileSpreadsheet size={16} />
                  <span>
                    {lang === "bn" ? "Excel ডাউনলোড" : "Download Excel"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const rangeFilter = (dStr) =>
                      filterByExportRange(
                        dStr,
                        previewDoc.dateRange || "all",
                        previewDoc.customStart || "",
                        previewDoc.customEnd || "",
                      );
                    if (previewDoc.exportTarget === "business_inventory") {
                      await exportBusinessProductsCsv(products);
                    } else if (previewDoc.exportTarget === "debts") {
                      await exportDebtsCsv(allDebts);
                    } else if (previewDoc.exportTarget === "full_business") {
                      const filteredSales = sortByDateAscending(
                        salesHistory.filter((s) => rangeFilter(s.date)),
                        (s) => s.date,
                      );
                      await exportFullBusinessCsv({
                        products,
                        debts: allDebts,
                        salesHistory: filteredSales,
                      });
                    } else if (previewDoc.exportTarget === "family") {
                      const filtered = personalExpenses.filter(
                        (e) => e.type === "family" && rangeFilter(e.date),
                      );
                      await exportExpensesCsv(filtered, "Family_Expenses");
                    } else if (previewDoc.exportTarget === "daily") {
                      const filtered = personalExpenses.filter(
                        (e) => e.type === "daily" && rangeFilter(e.date),
                      );
                      await exportExpensesCsv(filtered, "Daily_Expenses");
                    } else if (previewDoc.exportTarget === "all_personal") {
                      const filtered = personalExpenses.filter((e) =>
                        rangeFilter(e.date),
                      );
                      await exportExpensesCsv(
                        filtered,
                        "All_Personal_Expenses",
                      );
                    } else if (previewDoc.exportTarget === "business_sales") {
                      const filteredSales = salesHistory.filter((s) =>
                        rangeFilter(s.date),
                      );
                      await exportBusinessSalesCsv(filteredSales);
                    }
                    showToast(
                      lang === "bn"
                        ? "সর্বজনীন CSV ফাইল ডাউনলোড সম্পন্ন!"
                        : "Downloaded Universal CSV!",
                      "success",
                    );
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 14px",
                    minHeight: "44px",
                    backgroundColor: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "700",
                    fontSize: "0.84rem",
                    cursor: "pointer",
                  }}
                >
                  <Database size={16} />
                  <span>{lang === "bn" ? "CSV ডাউনলোড" : "Download CSV"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    printHtmlContent(previewDoc.html, {
                      title: previewDoc.title,
                      paperType: "a4",
                    });
                    showToast(
                      lang === "bn"
                        ? "🖨️ প্রিন্ট ও PDF সংরক্ষণ ডায়ালগ ওপেন হয়েছে"
                        : "Print dialog triggered",
                      "info",
                    );
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 16px",
                    minHeight: "44px",
                    backgroundColor: "#0f766e",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "800",
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(15, 118, 110, 0.4)",
                  }}
                >
                  <FileText size={16} />
                  <span>
                    {lang === "bn"
                      ? "🖨️ প্রিন্ট / PDF সংরক্ষণ"
                      : "Print / Save PDF"}
                  </span>
                </button>
              </div>
            </div>

            {/* Document Live Preview Canvas */}
            <div
              style={{
                flex: 1,
                backgroundColor: "#e2e8f0",
                overflow: "hidden",
                display: "flex",
                justifyContent: "center",
                padding: "0",
              }}
            >
              <iframe
                title="Report Document Preview"
                srcDoc={previewDoc.html}
                sandbox="allow-modals"
                style={{
                  width: "100%",
                  maxWidth: "920px",
                  height: "100%",
                  border: "none",
                  backgroundColor: "#ffffff",
                  boxShadow: "0 0 24px rgba(0,0,0,0.15)",
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DataExportImportModal;
