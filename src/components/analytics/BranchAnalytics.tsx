import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Award,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Table,
  Copy,
  FileText,
  X,
  Loader2,
  Calendar,
  RotateCcw,
  ArrowLeftRight,
  BarChart3,
  Scale
} from 'lucide-react';
import { BranchPerformance, Language } from '../../types';
import { branchPerformanceData } from '../../data/mockData';
import { translations } from '../../services/i18n';
import { ExportService, BranchPeriodMode } from '../../services/exportService';

interface BranchAnalyticsProps {
  language: Language;
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const SHORT_MONTH_NAMES_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatYMD(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function formatReadableID(ymd: string): string {
  const d = parseYMD(ymd);
  return `${d.getDate()} ${SHORT_MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function getISOWeekStartEnd(weekStr: string): { start: string; end: string } {
  const match = weekStr.match(/^(\d{4})-W(\d{2})$/);
  const year = match ? Number(match[1]) : 2026;
  const week = match ? Number(match[2]) : 47;

  // Jan 4 is always in ISO week 1
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7; // Mon=1 .. Sun=7
  const mondayWeek1 = new Date(year, 0, 4 - (jan4Day - 1));
  const targetMonday = new Date(mondayWeek1);
  targetMonday.setDate(mondayWeek1.getDate() + (week - 1) * 7);

  const targetSunday = new Date(targetMonday);
  targetSunday.setDate(targetMonday.getDate() + 6);

  return {
    start: formatYMD(targetMonday),
    end: formatYMD(targetSunday)
  };
}

function shiftISOWeek(weekStr: string, deltaWeeks: number): string {
  const { start } = getISOWeekStartEnd(weekStr);
  const d = parseYMD(start);
  d.setDate(d.getDate() + deltaWeeks * 7);

  // Compute ISO week number of Thursday in that week
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + 3);
  const isoYear = thursday.getFullYear();
  const jan4 = new Date(isoYear, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const mondayWeek1 = new Date(isoYear, 0, 4 - (jan4Day - 1));
  const diffDays = Math.round((d.getTime() - mondayWeek1.getTime()) / 86400000);
  const weekNum = Math.floor(diffDays / 7) + 1;

  return `${isoYear}-W${pad2(Math.max(1, Math.min(53, weekNum)))}`;
}

function shiftMonthStr(monthStr: string, deltaMonths: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y || 2026, (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export const BranchAnalytics: React.FC<BranchAnalyticsProps> = ({ language }) => {
  const t = translations[language];
  const [selectedProvince, setSelectedProvince] = useState<string>('all');

  // Date Filter State: Mingguan / Bulanan / Tahunan / Kustom
  const [periodMode, setPeriodMode] = useState<BranchPeriodMode>('yearly');
  const [selectedWeek, setSelectedWeek] = useState<string>('2026-W47'); // 16-22 Nov 2026
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-11'); // Nov 2026
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [customStartDate, setCustomStartDate] = useState<string>('2026-11-01');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-11-22');

  // Branch Comparison State
  const [compareBranchAId, setCompareBranchAId] = useState<string>('pwm-diy');
  const [compareBranchBId, setCompareBranchBId] = useState<string>('pwm-jatim');
  const [compareViewMode, setCompareViewMode] = useState<'chart' | 'table'>('chart');
  const [hoveredMetricKey, setHoveredMetricKey] = useState<string | null>(null);

  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(null);
    }, 4000);
  };

  // Resolve exact startDate, endDate, daysCount, and human-readable periodLabel
  const resolvedPeriod = useMemo(() => {
    let startDate = '2026-01-01';
    let endDate = '2026-11-22';
    let periodLabel = 'Tahun 2026 (YTD)';

    if (periodMode === 'weekly') {
      const bounds = getISOWeekStartEnd(selectedWeek);
      startDate = bounds.start;
      endDate = bounds.end;
      const weekNum = selectedWeek.split('-W')[1] || '47';
      periodLabel = `Minggu ke-${Number(weekNum)} (${formatReadableID(startDate)} – ${formatReadableID(endDate)})`;
    } else if (periodMode === 'monthly') {
      const [y, m] = selectedMonth.split('-').map(Number);
      const year = y || 2026;
      const monthIdx = (m || 1) - 1;
      const lastDay = new Date(year, monthIdx + 1, 0).getDate();
      startDate = `${year}-${pad2(monthIdx + 1)}-01`;
      endDate = `${year}-${pad2(monthIdx + 1)}-${pad2(lastDay)}`;
      periodLabel = `${MONTH_NAMES_ID[monthIdx]} ${year}`;
    } else if (periodMode === 'yearly') {
      startDate = `${selectedYear}-01-01`;
      endDate = selectedYear === 2026 ? '2026-11-22' : `${selectedYear}-12-31`;
      periodLabel = selectedYear === 2026 ? 'Tahun 2026 (Berjalan YTD)' : `Tahun Penuh ${selectedYear}`;
    } else {
      const s = parseYMD(customStartDate);
      const e = parseYMD(customEndDate);
      if (s <= e) {
        startDate = customStartDate;
        endDate = customEndDate;
      } else {
        startDate = customEndDate;
        endDate = customStartDate;
      }
      periodLabel = `${formatReadableID(startDate)} – ${formatReadableID(endDate)}`;
    }

    const sDateObj = parseYMD(startDate);
    const eDateObj = parseYMD(endDate);
    const daysCount = Math.max(1, Math.round((eDateObj.getTime() - sDateObj.getTime()) / 86400000) + 1);

    return {
      startDate,
      endDate,
      daysCount,
      periodLabel,
      endMonth: eDateObj.getMonth() + 1,
      endYear: eDateObj.getFullYear()
    };
  }, [periodMode, selectedWeek, selectedMonth, selectedYear, customStartDate, customEndDate]);

  // Compute deterministic branch metrics adapted to the selected date range across all branches
  const allScaledBranches: BranchPerformance[] = useMemo(() => {
    const { daysCount, endMonth, endYear } = resolvedPeriod;

    // Year-over-year institutional growth baseline relative to 2026
    const yearMultiplier = endYear <= 2024 ? 0.78 : endYear === 2025 ? 0.89 : 1.0;

    // Seasonal ZISWAF & activity factor (e.g., Ramadan/Q1 & year-end Q4 surge)
    const seasonalFactor =
      endMonth === 3 || endMonth === 4
        ? 1.18
        : endMonth === 11 || endMonth === 12
        ? 1.12
        : endMonth === 7 || endMonth === 8
        ? 0.94
        : 1.0;

    // Pro-rata fraction of full-year baseline (~326 YTD days in Nov 2026)
    const timeFraction = Math.min(1.15, daysCount / 326);

    return branchPerformanceData.map((b, idx) => {
      // Small deterministic per-branch modulation based on selected date parameters
      const branchVariance = 0.96 + (((idx + endMonth + endYear) % 5) * 0.02);
      const scaledActivities = Math.max(
        1,
        Math.round(b.activeActivitiesCount * timeFraction * yearMultiplier * seasonalFactor * branchVariance)
      );
      const scaledZakat = Math.max(
        50000000,
        Math.round(b.zakatCollectedYTD * timeFraction * yearMultiplier * seasonalFactor * branchVariance)
      );

      const scoreShift =
        endYear < 2026
          ? -(2026 - endYear) * 1.1 + (((idx + endMonth) % 3) - 1) * 0.3
          : (((idx + endMonth + daysCount) % 3) - 1) * 0.25;
      const adjustedScore = Number(Math.min(99.6, Math.max(76.0, b.performanceScore + scoreShift)).toFixed(1));
      const adjustedAttendance = Number(
        Math.min(98.5, Math.max(74.0, b.attendanceRate + scoreShift * 0.8)).toFixed(1)
      );

      const adjustedStatus: BranchPerformance['status'] =
        adjustedScore >= 93.5 ? 'Unggul' : adjustedScore >= 87 ? 'Berkembang' : 'Perlu Pembinaan';

      return {
        ...b,
        totalMembers: Math.round(b.totalMembers * (endYear <= 2024 ? 0.92 : endYear === 2025 ? 0.96 : 1)),
        activeActivitiesCount: scaledActivities,
        zakatCollectedYTD: scaledZakat,
        performanceScore: adjustedScore,
        attendanceRate: adjustedAttendance,
        status: adjustedStatus
      };
    });
  }, [resolvedPeriod]);

  const filteredBranches: BranchPerformance[] = useMemo(() => {
    return allScaledBranches.filter(b => selectedProvince === 'all' || b.province === selectedProvince);
  }, [allScaledBranches, selectedProvince]);

  const totalMembersFiltered = filteredBranches.reduce((s, b) => s + b.totalMembers, 0);
  const totalActivitiesFiltered = filteredBranches.reduce((s, b) => s + b.activeActivitiesCount, 0);
  const totalZakatFiltered = filteredBranches.reduce((s, b) => s + b.zakatCollectedYTD, 0);
  const avgPerformance = (
    filteredBranches.reduce((s, b) => s + b.performanceScore, 0) / (filteredBranches.length || 1)
  ).toFixed(1);

  const maxZakatScale = useMemo(() => {
    const maxVal = filteredBranches.reduce((max, b) => Math.max(max, b.zakatCollectedYTD), 0);
    return maxVal > 0 ? maxVal * 1.05 : 1000000000;
  }, [filteredBranches]);

  // Comparison branches & computed comparative metrics
  const compareBranchA = useMemo(
    () => allScaledBranches.find(b => b.id === compareBranchAId) || allScaledBranches[0],
    [allScaledBranches, compareBranchAId]
  );

  const compareBranchB = useMemo(
    () => allScaledBranches.find(b => b.id === compareBranchBId) || allScaledBranches[1] || allScaledBranches[0],
    [allScaledBranches, compareBranchBId]
  );

  const handleSelectCompareA = (newId: string) => {
    if (newId === compareBranchBId) {
      setCompareBranchBId(compareBranchAId);
    }
    setCompareBranchAId(newId);
  };

  const handleSelectCompareB = (newId: string) => {
    if (newId === compareBranchAId) {
      setCompareBranchAId(compareBranchBId);
    }
    setCompareBranchBId(newId);
  };

  const handleSwapCompareBranches = () => {
    setCompareBranchAId(compareBranchBId);
    setCompareBranchBId(compareBranchAId);
  };

  const formatRupiahCompact = (val: number) =>
    val >= 1_000_000_000
      ? `Rp ${(val / 1_000_000_000).toFixed(2)} M`
      : `Rp ${(val / 1_000_000).toFixed(0)} Jt`;

  const formatMembersCompact = (val: number) =>
    val >= 1_000_000
      ? `${(val / 1_000_000).toFixed(2)} Jt`
      : `${Math.round(val / 1_000).toLocaleString('id-ID')} Rb`;

  const comparisonMetrics = useMemo(() => {
    if (!compareBranchA || !compareBranchB) return [];

    const aZiswafPerMember = compareBranchA.zakatCollectedYTD / (compareBranchA.totalMembers || 1);
    const bZiswafPerMember = compareBranchB.zakatCollectedYTD / (compareBranchB.totalMembers || 1);

    const buildRow = (
      key: string,
      label: string,
      shortLabel: string,
      valA: number,
      valB: number,
      formatFull: (v: number) => string,
      formatBar: (v: number) => string,
      scaleMode: 'relative' | 'hundred',
      includeInChart: boolean
    ) => {
      const maxVal = scaleMode === 'hundred' ? 100 : Math.max(valA, valB, 1);
      const pctA = Math.min(100, Math.max(4, Math.round((valA / maxVal) * 100)));
      const pctB = Math.min(100, Math.max(4, Math.round((valB / maxVal) * 100)));
      const diff = valA - valB;
      const pctDiff = valB !== 0 ? ((valA - valB) / valB) * 100 : 0;
      const leader: 'A' | 'B' | 'tie' =
        Math.abs(diff) < 0.001 ? 'tie' : diff > 0 ? 'A' : 'B';

      return {
        key,
        label,
        shortLabel,
        valA,
        valB,
        pctA,
        pctB,
        diff,
        pctDiff,
        leader,
        formatFull,
        formatBar,
        scaleMode,
        includeInChart
      };
    };

    return [
      buildRow(
        'members',
        'Total Anggota Terdaftar (NBM)',
        'Anggota',
        compareBranchA.totalMembers,
        compareBranchB.totalMembers,
        v => v.toLocaleString('id-ID'),
        formatMembersCompact,
        'relative',
        true
      ),
      buildRow(
        'activities',
        'Kegiatan Terlaksana',
        'Kegiatan',
        compareBranchA.activeActivitiesCount,
        compareBranchB.activeActivitiesCount,
        v => `${v.toLocaleString('id-ID')} agenda`,
        v => v.toLocaleString('id-ID'),
        'relative',
        true
      ),
      buildRow(
        'zakat',
        'Realisasi Himpunan ZISWAF',
        'ZISWAF',
        compareBranchA.zakatCollectedYTD,
        compareBranchB.zakatCollectedYTD,
        formatRupiahCompact,
        formatRupiahCompact,
        'relative',
        true
      ),
      buildRow(
        'score',
        'Indeks Skor Keunggulan',
        'Skor Kinerja',
        compareBranchA.performanceScore,
        compareBranchB.performanceScore,
        v => `${v.toFixed(1)} / 100`,
        v => v.toFixed(1),
        'hundred',
        true
      ),
      buildRow(
        'attendance',
        'Tingkat Kehadiran Rapat & Kajian',
        'Kehadiran',
        compareBranchA.attendanceRate,
        compareBranchB.attendanceRate,
        v => `${v.toFixed(1)}%`,
        v => `${v.toFixed(1)}%`,
        'hundred',
        true
      ),
      buildRow(
        'ziswafPerMember',
        'Rasio ZISWAF per Anggota',
        'ZISWAF / Anggota',
        aZiswafPerMember,
        bZiswafPerMember,
        v => `Rp ${Math.round(v).toLocaleString('id-ID')}`,
        v => `Rp ${Math.round(v / 1000)} Rb`,
        'relative',
        false
      )
    ];
  }, [compareBranchA, compareBranchB]);

  const chartMetrics = useMemo(
    () => comparisonMetrics.filter(m => m.includeInChart),
    [comparisonMetrics]
  );

  const branchALeadCount = comparisonMetrics.filter(m => m.leader === 'A').length;
  const branchBLeadCount = comparisonMetrics.filter(m => m.leader === 'B').length;

  const exportOptions = {
    provinceFilter: selectedProvince,
    periodMode,
    periodLabel: resolvedPeriod.periodLabel,
    startDate: resolvedPeriod.startDate,
    endDate: resolvedPeriod.endDate,
    daysCount: resolvedPeriod.daysCount,
    language,
  };

  const handleResetFilters = () => {
    setSelectedProvince('all');
    setPeriodMode('yearly');
    setSelectedYear(2026);
    setSelectedMonth('2026-11');
    setSelectedWeek('2026-W47');
    setCustomStartDate('2026-11-01');
    setCustomEndDate('2026-11-22');
    showToast('Filter tanggal dan wilayah dikembalikan ke standar Tahun 2026 (Nasional).');
  };

  const isDefaultFilter = selectedProvince === 'all' && periodMode === 'yearly' && selectedYear === 2026;

  const handleExportXLSX = () => {
    try {
      setIsExporting('xlsx');
      const filename = ExportService.exportBranchAnalyticsToXLSX(filteredBranches, exportOptions);
      setExportMenuOpen(false);
      showToast(`File Excel (.xlsx) berhasil diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportGoogleSpreadsheetODS = () => {
    try {
      setIsExporting('ods');
      const filename = ExportService.exportBranchAnalyticsToGoogleSpreadsheetODS(filteredBranches, exportOptions);
      setExportMenuOpen(false);
      showToast(`File Google Spreadsheet (.ods) berhasil diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportGoogleSheetsCSV = () => {
    try {
      setIsExporting('csv');
      const filename = ExportService.exportBranchAnalyticsToGoogleSheetsCSV(filteredBranches, exportOptions);
      setExportMenuOpen(false);
      showToast(`File CSV siap impor Google Sheets berhasil diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyGoogleSheets = () => {
    ExportService.copyBranchAnalyticsToGoogleSheetsClipboard(filteredBranches, exportOptions);
    setExportMenuOpen(false);
    showToast('Tabel analitik cabang disalin ke clipboard (siap tempel langsung di Google Sheets).');
  };

  const periodModeBadge =
    periodMode === 'weekly'
      ? 'Mingguan'
      : periodMode === 'monthly'
      ? 'Bulanan'
      : periodMode === 'yearly'
      ? 'Tahunan'
      : 'Rentang Kustom';

  return (
    <div className="space-y-6 relative">

      {/* Toast Feedback Banner */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 dark:bg-emerald-950 text-white border border-emerald-500/50 shadow-2xl text-xs font-medium max-w-md animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white ml-1 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      
      {/* Header Title & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.analytics.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.analytics.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Province Filter */}
          <select
            value={selectedProvince}
            onChange={e => setSelectedProvince(e.target.value)}
            aria-label={t.analytics.filterProvince}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none dark:text-white"
          >
            <option value="all">{t.analytics.allProvinces}</option>
            <option value="DI Yogyakarta">DI Yogyakarta</option>
            <option value="Jawa Tengah">Jawa Tengah</option>
            <option value="Jawa Timur">Jawa Timur</option>
            <option value="DKI Jakarta">DKI Jakarta</option>
            <option value="Jawa Barat">Jawa Barat</option>
            <option value="Sumatera Barat">Sumatera Barat</option>
            <option value="Sulawesi Selatan">Sulawesi Selatan</option>
            <option value="Kalimantan Selatan">Kalimantan Selatan</option>
          </select>

          {/* Administrative Export Dropdown (Excel .xlsx & Google Spreadsheet) */}
          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => setExportMenuOpen(prev => !prev)}
              disabled={!!isExporting || filteredBranches.length === 0}
              className="px-3.5 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh Laporan Administratif</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 sm:w-88 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-40 text-xs space-y-1">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span>Ekspor Periode {periodModeBadge} ({filteredBranches.length} Cabang)</span>
                  <button
                    onClick={() => setExportMenuOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Option 1: Microsoft Excel (.xlsx) */}
                <button
                  onClick={handleExportXLSX}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                        Unduh Microsoft Excel (.xlsx)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Workbook multi-sheet: Ringkasan, Data Cabang & Peringkat
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-bold shrink-0">
                    .XLSX
                  </span>
                </button>

                {/* Option 2: Google Spreadsheet (.ods OpenDocument) */}
                <button
                  onClick={handleExportGoogleSpreadsheetODS}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <Table className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300">
                        Unduh Google Spreadsheet (.ods)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Format OpenDocument multi-sheet kompatibel Google Sheets
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 font-bold shrink-0">
                    .ODS
                  </span>
                </button>

                {/* Option 3: Google Sheets Import Ready (.csv UTF-8) */}
                <button
                  onClick={handleExportGoogleSheetsCSV}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-300">
                        Unduh CSV Impor Google Sheets
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Format tabular UTF-8 siap impor ke Google Spreadsheet
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900 text-sky-800 dark:text-sky-200 font-bold shrink-0">
                    .CSV
                  </span>
                </button>

                {/* Option 4: Copy for Direct Paste into Google Sheets */}
                <button
                  onClick={handleCopyGoogleSheets}
                  className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer border-t border-slate-100 dark:border-slate-800 pt-2.5 mt-1"
                >
                  <div className="flex items-center gap-2">
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Salin Tabel (Tempel Instan ke Google Sheets)
                    </span>
                  </div>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    TSV
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Date Filter Control Panel (Mingguan / Bulanan / Tahunan / Rentang Kustom) */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          
          {/* Left: Granularity Mode Selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>Filter Rentang Waktu:</span>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  { id: 'weekly', label: 'Mingguan' },
                  { id: 'monthly', label: 'Bulanan' },
                  { id: 'yearly', label: 'Tahunan' },
                  { id: 'custom', label: 'Rentang Tanggal' }
                ] as const
              ).map(mode => (
                <button
                  key={mode.id}
                  onClick={() => setPeriodMode(mode.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    periodMode === mode.id
                      ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Contextual Date Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {periodMode === 'weekly' && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setSelectedWeek(prev => shiftISOWeek(prev, -1))}
                  title="Minggu Sebelumnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <input
                  type="week"
                  value={selectedWeek}
                  onChange={e => e.target.value && setSelectedWeek(e.target.value)}
                  aria-label="Pilih Minggu"
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 dark:text-white"
                />
                <button
                  onClick={() => setSelectedWeek(prev => shiftISOWeek(prev, 1))}
                  title="Minggu Berikutnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {periodMode === 'monthly' && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setSelectedMonth(prev => shiftMonthStr(prev, -1))}
                  title="Bulan Sebelumnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={e => e.target.value && setSelectedMonth(e.target.value)}
                  aria-label="Pilih Bulan"
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 dark:text-white"
                />
                <button
                  onClick={() => setSelectedMonth(prev => shiftMonthStr(prev, 1))}
                  title="Bulan Berikutnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {periodMode === 'yearly' && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setSelectedYear(prev => Math.max(2022, prev - 1))}
                  title="Tahun Sebelumnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  value={selectedYear}
                  onChange={e => setSelectedYear(Number(e.target.value))}
                  aria-label="Pilih Tahun"
                  className="px-3 py-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 dark:text-white"
                >
                  <option value={2024}>Tahun 2024</option>
                  <option value={2025}>Tahun 2025</option>
                  <option value={2026}>Tahun 2026 (Aktif)</option>
                </select>
                <button
                  onClick={() => setSelectedYear(prev => Math.min(2026, prev + 1))}
                  disabled={selectedYear >= 2026}
                  title="Tahun Berikutnya"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {periodMode === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Dari:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate}
                    onChange={e => e.target.value && setCustomStartDate(e.target.value)}
                    aria-label="Tanggal Mulai"
                    className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Sampai:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate}
                    onChange={e => e.target.value && setCustomEndDate(e.target.value)}
                    aria-label="Tanggal Akhir"
                    className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-500 dark:text-white"
                  />
                </div>
              </div>
            )}

            {!isDefaultFilter && (
              <button
                onClick={handleResetFilters}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                title="Reset Filter"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Period Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold font-mono">
              Mode {periodModeBadge}
            </span>
            <span className="font-semibold text-slate-800 dark:text-white">
              {resolvedPeriod.periodLabel}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {formatReadableID(resolvedPeriod.startDate)} – {formatReadableID(resolvedPeriod.endDate)} ({resolvedPeriod.daysCount} hari)
            </span>
          </div>

          <div className="text-slate-500 dark:text-slate-400 font-mono">
            Wilayah: <strong className="text-slate-700 dark:text-slate-200">{selectedProvince === 'all' ? 'Nasional (38 Provinsi)' : selectedProvince}</strong>
          </div>
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Anggota Terpantau</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {totalMembersFiltered.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            Terverifikasi NBM ({resolvedPeriod.endYear})
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Kegiatan ({periodModeBadge})</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {totalActivitiesFiltered.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Kajian, Sosial, MDMC ({resolvedPeriod.daysCount} hari)
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Realisasi ZISWAF ({periodModeBadge})</div>
          <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {totalZakatFiltered >= 1000000000
              ? `Rp ${(totalZakatFiltered / 1000000000).toFixed(2)} M`
              : `Rp ${(totalZakatFiltered / 1000000).toFixed(0)} Jt`}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">LAZISMU Terverifikasi</div>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Rerata Indeks Keunggulan</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {avgPerformance} / 100
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            Status {Number(avgPerformance) >= 92 ? 'Sangat Unggul' : 'Unggul'}
          </div>
        </div>
      </div>

      {/* Visual Analytics Grid: Heatmap Bar Chart (Left 7 Cols) & Excellence Ranking (Right 5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Activity and Zakat Realization Distribution */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Distribusi Partisipasi & Realisasi ZISWAF Antar Wilayah
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Periode: {resolvedPeriod.periodLabel} · Sinkronisasi cloud SIMA & Lazismu
              </span>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>

          <div className="space-y-4">
            {filteredBranches.map(branch => {
              const widthPct = Math.min(100, Math.round((branch.zakatCollectedYTD / maxZakatScale) * 100));

              return (
                <div key={branch.id} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">{branch.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500 text-[11px]">{branch.activeActivitiesCount} kegiatan</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {branch.zakatCollectedYTD >= 1000000000
                          ? `Rp ${(branch.zakatCollectedYTD / 1000000000).toFixed(2)} M`
                          : `Rp ${(branch.zakatCollectedYTD / 1000000).toFixed(0)} Jt`}
                      </span>
                    </div>
                  </div>
                  
                  <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                    <div
                      className="bg-emerald-600 h-full rounded-full transition-all duration-700"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Branch Ranking & Excellence Matrix */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t.analytics.branchRanking}
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Evaluasi periode {periodModeBadge.toLowerCase()}
              </span>
            </div>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>

          <div className="space-y-3">
            {[...filteredBranches]
              .sort((a, b) => b.performanceScore - a.performanceScore)
              .map((b, idx) => (
                <div
                  key={b.id}
                  className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{b.name}</div>
                      <div className="text-[10px] text-slate-500">Kehadiran: {b.attendanceRate}%</div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono font-bold text-xs text-slate-900 dark:text-white tabular-nums">
                      {b.performanceScore}
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {b.status}
                    </span>
                  </div>
                </div>
              ))}
          </div>

          <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
            <strong>Penilaian Cabang Unggul:</strong> Ditentukan dari 4 pilar utama: Keaktifan Ranting, Akuntabilitas Dana LAZISMU, Frekuensi Pengajian Rutin, dan Jumlah Kader Baru.
          </div>
        </div>

      </div>

      {/* Head-to-Head Branch Performance Comparison Section */}
      {compareBranchA && compareBranchB && (
        <section
          aria-labelledby="branch-comparison-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
        >
          {/* Section Header & Format Toggle */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3
                  id="branch-comparison-heading"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Perbandingan Kinerja Antar Cabang
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bandingkan dua wilayah/cabang secara berdampingan · Periode {resolvedPeriod.periodLabel}
              </p>
            </div>

            {/* Segmented Mode Toggle: Side-by-Side Bar Chart vs Comparative Table */}
            <div
              role="tablist"
              aria-label="Format tampilan perbandingan cabang"
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start lg:self-auto"
            >
              <button
                role="tab"
                aria-selected={compareViewMode === 'chart'}
                onClick={() => setCompareViewMode('chart')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  compareViewMode === 'chart'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Grafik Batang Berdampingan</span>
              </button>
              <button
                role="tab"
                aria-selected={compareViewMode === 'table'}
                onClick={() => setCompareViewMode('table')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  compareViewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>Tabel Komparatif</span>
              </button>
            </div>
          </div>

          {/* Branch A & Branch B Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-end gap-3">
            {/* Branch A Picker */}
            <div className="space-y-1.5">
              <label
                htmlFor="compare-branch-a"
                className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block shrink-0" />
                <span>Cabang Pertama (A)</span>
              </label>
              <select
                id="compare-branch-a"
                value={compareBranchA.id}
                onChange={e => handleSelectCompareA(e.target.value)}
                className="w-full px-3 py-2.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              >
                {allScaledBranches.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono">{compareBranchA.code}</span>
                <span aria-hidden="true">·</span>
                <span>{compareBranchA.province}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {compareBranchA.status}
                </span>
              </div>
            </div>

            {/* Swap Button */}
            <div className="flex justify-center md:pb-5">
              <button
                type="button"
                onClick={handleSwapCompareBranches}
                title="Tukar posisi Cabang A dan Cabang B"
                aria-label="Tukar posisi Cabang A dan Cabang B"
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span className="md:hidden">Tukar Cabang</span>
              </button>
            </div>

            {/* Branch B Picker */}
            <div className="space-y-1.5">
              <label
                htmlFor="compare-branch-b"
                className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 dark:bg-sky-500 inline-block shrink-0" />
                <span>Cabang Pembanding (B)</span>
              </label>
              <select
                id="compare-branch-b"
                value={compareBranchB.id}
                onChange={e => handleSelectCompareB(e.target.value)}
                className="w-full px-3 py-2.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-sky-600"
              >
                {allScaledBranches.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono">{compareBranchB.code}</span>
                <span aria-hidden="true">·</span>
                <span>{compareBranchB.province}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-sky-700 dark:text-sky-400">
                  {compareBranchB.status}
                </span>
              </div>
            </div>
          </div>

          {/* Quantitative Comparison Summary Line */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 text-xs">
            <div className="text-slate-700 dark:text-slate-300">
              <strong className="text-emerald-700 dark:text-emerald-400">{compareBranchA.name}</strong> unggul pada{' '}
              <span className="font-mono font-bold tabular-nums">{branchALeadCount}</span> metrik
              <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
              <strong className="text-sky-700 dark:text-sky-400">{compareBranchB.name}</strong> unggul pada{' '}
              <span className="font-mono font-bold tabular-nums">{branchBLeadCount}</span> metrik
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Selisih Skor Indeks:{' '}
              <strong className="text-slate-900 dark:text-white">
                {compareBranchA.performanceScore - compareBranchB.performanceScore >= 0 ? '+' : ''}
                {(compareBranchA.performanceScore - compareBranchB.performanceScore).toFixed(1)} poin
              </strong>
            </div>
          </div>

          {/* VIEW 1: Side-by-Side Bar Chart */}
          {compareViewMode === 'chart' && (
            <div className="space-y-4">
              {/* Chart Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {compareBranchA.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-xs bg-sky-600 dark:bg-sky-500 inline-block" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {compareBranchB.name}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Arahkan kursor ke kelompok metrik untuk rincian selisih
                </span>
              </div>

              {/* Grouped Side-by-Side Column Chart Canvas */}
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[620px] pt-6 pb-2 px-2 relative">
                  {/* Horizontal Grid Reference Lines */}
                  <div className="relative h-64 border-b border-slate-200 dark:border-slate-700 flex items-end justify-around gap-4 pl-10 pr-2">
                    {[100, 75, 50, 25, 0].map(tick => (
                      <div
                        key={tick}
                        className="absolute left-0 right-0 flex items-center pointer-events-none"
                        style={{ bottom: `${tick}%` }}
                      >
                        <span className="w-8 text-right pr-2 text-[10px] font-mono tabular-nums text-slate-400 -translate-y-1/2">
                          {tick}%
                        </span>
                        <div
                          className={`flex-1 ${
                            tick === 0
                              ? 'border-b border-slate-300 dark:border-slate-600'
                              : 'border-b border-dashed border-slate-200 dark:border-slate-800'
                          }`}
                        />
                      </div>
                    ))}

                    {/* Grouped Bar Pairs per Metric */}
                    {chartMetrics.map(metric => {
                      const isHovered = hoveredMetricKey === metric.key;

                      return (
                        <div
                          key={metric.key}
                          role="button"
                          tabIndex={0}
                          onMouseEnter={() => setHoveredMetricKey(metric.key)}
                          onMouseLeave={() => setHoveredMetricKey(null)}
                          onFocus={() => setHoveredMetricKey(metric.key)}
                          onBlur={() => setHoveredMetricKey(null)}
                          onClick={() =>
                            setHoveredMetricKey(prev => (prev === metric.key ? null : metric.key))
                          }
                          aria-label={`${metric.label}: ${compareBranchA.name} ${metric.formatFull(metric.valA)}, ${compareBranchB.name} ${metric.formatFull(metric.valB)}`}
                          className={`relative z-10 flex-1 max-w-[140px] h-full flex flex-col justify-end items-center rounded-t-lg transition-colors px-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                            isHovered ? 'bg-slate-100/80 dark:bg-slate-800/60' : ''
                          }`}
                        >
                          {/* Paired Side-by-Side Bars */}
                          <div className="w-full h-full flex items-end justify-center gap-2.5 pt-6">
                            {/* Bar A */}
                            <div className="flex-1 max-w-[40px] h-full flex flex-col justify-end items-center">
                              <span className="text-[10px] font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mb-1 whitespace-nowrap">
                                {metric.formatBar(metric.valA)}
                              </span>
                              <div
                                className="w-full rounded-t-md bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                                style={{ height: `${metric.pctA}%` }}
                              />
                            </div>

                            {/* Bar B */}
                            <div className="flex-1 max-w-[40px] h-full flex flex-col justify-end items-center">
                              <span className="text-[10px] font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400 mb-1 whitespace-nowrap">
                                {metric.formatBar(metric.valB)}
                              </span>
                              <div
                                className="w-full rounded-t-md bg-sky-600 dark:bg-sky-500 transition-all duration-300"
                                style={{ height: `${metric.pctB}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* X-Axis Labels & Delta Row */}
                  <div className="flex items-start justify-around gap-4 pl-10 pr-2 pt-3">
                    {chartMetrics.map(metric => {
                      const diffSign = metric.diff > 0 ? '+' : '';
                      const leadBranchCode =
                        metric.leader === 'tie'
                          ? 'Seimbang'
                          : metric.leader === 'A'
                          ? `A ${diffSign}${metric.pctDiff.toFixed(1)}%`
                          : `B +${Math.abs(metric.pctDiff).toFixed(1)}%`;

                      return (
                        <div key={metric.key} className="flex-1 max-w-[140px] text-center space-y-0.5">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {metric.shortLabel}
                          </div>
                          <div
                            className={`text-[10px] font-mono tabular-nums font-semibold ${
                              metric.leader === 'A'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : metric.leader === 'B'
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {leadBranchCode}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Non-clipping Interactive Metric Detail Readout */}
              {(() => {
                const activeMetric =
                  chartMetrics.find(m => m.key === hoveredMetricKey) ||
                  chartMetrics.find(m => m.key === 'zakat') ||
                  chartMetrics[0];
                if (!activeMetric) return null;
                const diffPrefix = activeMetric.diff > 0 ? '+' : activeMetric.diff < 0 ? '−' : '';
                const absDiff = Math.abs(activeMetric.diff);
                const formattedDiff =
                  activeMetric.key === 'score' || activeMetric.key === 'attendance'
                    ? `${diffPrefix}${absDiff.toFixed(1)}`
                    : `${diffPrefix}${activeMetric.formatFull(absDiff)}`;

                return (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 text-xs">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {hoveredMetricKey ? 'Sorotan Metrik:' : 'Fokus Metrik:'}{' '}
                      <span className="text-slate-900 dark:text-white">{activeMetric.label}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {compareBranchA.code}: {activeMetric.formatFull(activeMetric.valA)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-sky-700 dark:text-sky-400 font-semibold">
                        {compareBranchB.code}: {activeMetric.formatFull(activeMetric.valB)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-700 dark:text-slate-200 font-bold">
                        Selisih: {formattedDiff} ({activeMetric.diff >= 0 ? '+' : ''}{activeMetric.pctDiff.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                );
              })()}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                Catatan skala: Batang Anggota, Kegiatan, dan ZISWAF dinormalisasi relatif terhadap nilai tertinggi antara kedua cabang (100%); Skor Kinerja dan Kehadiran memakai skala absolut 0–100.
              </p>
            </div>
          )}

          {/* VIEW 2: Comparative Table */}
          {compareViewMode === 'table' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4">Metrik Kinerja</th>
                    <th className="py-3 px-4 text-right">
                      <span className="inline-flex items-center justify-end gap-1.5 text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-xs bg-emerald-600 inline-block" />
                        <span>{compareBranchA.name}</span>
                      </span>
                    </th>
                    <th className="py-3 px-4 text-right">
                      <span className="inline-flex items-center justify-end gap-1.5 text-sky-700 dark:text-sky-400">
                        <span className="w-2 h-2 rounded-xs bg-sky-600 inline-block" />
                        <span>{compareBranchB.name}</span>
                      </span>
                    </th>
                    <th className="py-3 px-4 text-right">Selisih (A − B)</th>
                    <th className="py-3 pl-4 text-right">Unggul</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {comparisonMetrics.map(metric => {
                    const diffPrefix = metric.diff > 0 ? '+' : metric.diff < 0 ? '−' : '';
                    const absDiff = Math.abs(metric.diff);
                    const formattedDiff =
                      metric.key === 'score' || metric.key === 'attendance'
                        ? `${diffPrefix}${absDiff.toFixed(1)}`
                        : `${diffPrefix}${metric.formatFull(absDiff)}`;

                    const pctText =
                      metric.valB !== 0
                        ? `(${metric.diff >= 0 ? '+' : ''}${metric.pctDiff.toFixed(1)}%)`
                        : '';

                    return (
                      <tr
                        key={metric.key}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 pr-4 font-semibold text-slate-800 dark:text-slate-100">
                          {metric.label}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                            metric.leader === 'A'
                              ? 'font-bold text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {metric.formatFull(metric.valA)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                            metric.leader === 'B'
                              ? 'font-bold text-sky-700 dark:text-sky-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {metric.formatFull(metric.valB)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <span>{formattedDiff}</span>{' '}
                          <span className="text-[11px] text-slate-400">{pctText}</span>
                        </td>
                        <td className="py-3.5 pl-4 text-right font-semibold whitespace-nowrap">
                          {metric.leader === 'A' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {compareBranchA.code} (A)
                            </span>
                          ) : metric.leader === 'B' ? (
                            <span className="text-sky-700 dark:text-sky-400">
                              {compareBranchB.code} (B)
                            </span>
                          ) : (
                            <span className="text-slate-500">Seimbang</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Categorical Status Row */}
                  <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 pr-4 font-semibold text-slate-800 dark:text-slate-100">
                      Kategori Kinerja Wilayah
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {compareBranchA.status}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-sky-700 dark:text-sky-400">
                      {compareBranchB.status}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-400">—</td>
                    <td className="py-3.5 pl-4 text-right font-semibold text-slate-600 dark:text-slate-300">
                      {compareBranchA.status === compareBranchB.status
                        ? 'Setara'
                        : compareBranchA.performanceScore > compareBranchB.performanceScore
                        ? `${compareBranchA.code} (A)`
                        : `${compareBranchB.code} (B)`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

    </div>
  );
};
