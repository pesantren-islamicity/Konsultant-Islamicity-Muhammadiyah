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
  PieChart,
  Scale,
  FileCheck2,
  ShieldCheck,
  Stamp,
  Leaf,
  Building2
} from 'lucide-react';
import { BranchPerformance, Language } from '../../types';
import { branchPerformanceData } from '../../data/mockData';
import { translations } from '../../services/i18n';
import { ExportService, BranchPeriodMode, BranchExportOptions } from '../../services/exportService';
import {
  BranchPdfSignatoryConfig,
  DEFAULT_BRANCH_PDF_SIGNATORY,
  computeDocumentSignatureHash
} from '../../services/branchPdfService';
import { buildIslamicityKaffahChapter } from '../../services/sdgsKaffahAnalysis';
import { EsgMaqashidAuditPanel } from './EsgMaqashidAuditPanel';
import { SdgsIslamicityTrendChart } from './SdgsIslamicityTrendChart';
import { IslamicityCityIndex } from './IslamicityCityIndex';

interface BranchAnalyticsProps {
  language: Language;
  initialView?: 'pwm' | 'city_ipi';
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

export const BranchAnalytics: React.FC<BranchAnalyticsProps> = ({ language, initialView = 'pwm' }) => {
  const t = translations[language];
  const [selectedProvince, setSelectedProvince] = useState<string>('all');

  // Date Filter State: Mingguan / Bulanan / Tahunan / Kustom
  const [periodMode, setPeriodMode] = useState<BranchPeriodMode>('yearly');
  const [selectedWeek, setSelectedWeek] = useState<string>('2026-W47'); // 16-22 Nov 2026
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-11'); // Nov 2026
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [customStartDate, setCustomStartDate] = useState<string>('2026-11-01');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-11-22');

  // Branch Comparison & Chart Interaction State
  const [compareBranchAId, setCompareBranchAId] = useState<string>('pwm-diy');
  const [compareBranchBId, setCompareBranchBId] = useState<string>('pwm-jatim');
  const [compareViewMode, setCompareViewMode] = useState<'chart' | 'table'>('chart');
  const [hoveredMetricKey, setHoveredMetricKey] = useState<string | null>(null);
  const [hoveredBarSide, setHoveredBarSide] = useState<'A' | 'B' | null>(null);
  const [analyticsView, setAnalyticsView] = useState<'pwm' | 'city_ipi'>(initialView);
  const [activeChartBranchId, setActiveChartBranchId] = useState<string | null>(null);
  const [pinnedChartBranchId, setPinnedChartBranchId] = useState<string | null>(null);
  const [donutMetricMode, setDonutMetricMode] = useState<'zakat' | 'members' | 'activities'>('zakat');

  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Official Signed PDF Modal & Signatory Config State
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState<boolean>(false);
  const [includeComparisonInPdf, setIncludeComparisonInPdf] = useState<boolean>(true);
  const [includeSdgsGovernanceInPdf, setIncludeSdgsGovernanceInPdf] = useState<boolean>(true);
  const [pdfSignatory, setPdfSignatory] = useState<BranchPdfSignatoryConfig>(DEFAULT_BRANCH_PDF_SIGNATORY);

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

  const highlightedBranchId = useMemo(() => {
    const candidate = activeChartBranchId || pinnedChartBranchId;
    if (!candidate) return null;
    return filteredBranches.some(b => b.id === candidate) ? candidate : null;
  }, [activeChartBranchId, pinnedChartBranchId, filteredBranches]);

  const chartAnimKey = `${resolvedPeriod.startDate}-${resolvedPeriod.endDate}-${selectedProvince}`;
  const compareAnimKey = `${compareBranchAId}-${compareBranchBId}-${resolvedPeriod.startDate}-${resolvedPeriod.endDate}-${compareViewMode}`;

  const donutChartData = useMemo(() => {
    const paletteList = [
      { stroke: '#059669', bgClass: 'bg-emerald-600', textClass: 'text-emerald-700 dark:text-emerald-400' },
      { stroke: '#0284c7', bgClass: 'bg-sky-600', textClass: 'text-sky-700 dark:text-sky-400' },
      { stroke: '#0d9488', bgClass: 'bg-teal-600', textClass: 'text-teal-700 dark:text-teal-400' },
      { stroke: '#d97706', bgClass: 'bg-amber-600', textClass: 'text-amber-700 dark:text-amber-400' },
      { stroke: '#6366f1', bgClass: 'bg-indigo-600', textClass: 'text-indigo-700 dark:text-indigo-400' },
      { stroke: '#e11d48', bgClass: 'bg-rose-600', textClass: 'text-rose-700 dark:text-rose-400' }
    ];

    const radius = 74;
    const circumference = 2 * Math.PI * radius;

    const getMetricValue = (b: BranchPerformance) =>
      donutMetricMode === 'zakat'
        ? b.zakatCollectedYTD
        : donutMetricMode === 'members'
        ? b.totalMembers
        : b.activeActivitiesCount;

    const sorted = [...filteredBranches].sort((a, b) => getMetricValue(b) - getMetricValue(a));
    const total = sorted.reduce((sum, b) => sum + getMetricValue(b), 0);
    const gap = sorted.length > 1 ? 3.5 : 0;
    let cumulativeAngle = -90;

    const slices = sorted.map((b, idx) => {
      const value = getMetricValue(b);
      const share = total > 0 ? value / total : 0;
      const rawArcLen = share * circumference;
      const segmentLen = Math.max(2, rawArcLen - gap);
      const targetOffset = circumference - segmentLen;
      const startAngle = cumulativeAngle;
      cumulativeAngle += share * 360;
      const palette = paletteList[idx % paletteList.length];

      return {
        branch: b,
        value,
        sharePct: share * 100,
        circumference,
        segmentLen,
        targetOffset,
        startAngle,
        palette
      };
    });

    return { total, radius, circumference, slices };
  }, [filteredBranches, donutMetricMode]);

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

  const exportOptions: BranchExportOptions = useMemo(
    () => ({
      provinceFilter: selectedProvince,
      periodMode,
      periodLabel: resolvedPeriod.periodLabel,
      startDate: resolvedPeriod.startDate,
      endDate: resolvedPeriod.endDate,
      daysCount: resolvedPeriod.daysCount,
      language,
    }),
    [
      selectedProvince,
      periodMode,
      resolvedPeriod.periodLabel,
      resolvedPeriod.startDate,
      resolvedPeriod.endDate,
      resolvedPeriod.daysCount,
      language,
    ]
  );

  const kaffahChapter = useMemo(
    () => buildIslamicityKaffahChapter(filteredBranches, exportOptions),
    [filteredBranches, exportOptions]
  );
  const sdgsAlignmentSummary = kaffahChapter.summary;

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

  const handleExportSignedPDF = () => {
    try {
      setIsExporting('pdf');
      const filename = ExportService.exportBranchAnalyticsToSignedPDF({
        branches: filteredBranches,
        exportOptions,
        comparison:
          compareBranchA && compareBranchB
            ? { branchA: compareBranchA, branchB: compareBranchB }
            : undefined,
        includeComparison: includeComparisonInPdf,
        includeSdgsGovernanceChapter: includeSdgsGovernanceInPdf,
        signatory: pdfSignatory,
      });
      setExportMenuOpen(false);
      setIsPdfPreviewOpen(false);
      showToast(`Laporan PDF bertanda tangan digital & stempel resmi diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportExecutiveSummaryPDF = () => {
    try {
      setIsExporting('exec-pdf');
      const execDocNum = pdfSignatory.documentNumber.startsWith('LAP-CAB/')
        ? pdfSignatory.documentNumber.replace('LAP-CAB/', 'REK-EKS/')
        : pdfSignatory.documentNumber;
      const filename = ExportService.exportExecutiveSummaryPDF({
        branches: filteredBranches,
        exportOptions,
        signatory: {
          chairmanName: pdfSignatory.signerName,
          chairmanTitle: pdfSignatory.signerRole,
          chairmanNbm: pdfSignatory.signerNbm,
          secretaryName: pdfSignatory.secondarySignerName,
          secretaryTitle: pdfSignatory.secondarySignerRole,
          citySigned: pdfSignatory.citySigned,
          documentNumber: execDocNum,
        },
      });
      setExportMenuOpen(false);
      setIsPdfPreviewOpen(false);
      showToast(`Ringkasan Eksekutif PDF bertanda tangan digital Ketua & stempel resmi diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const buildOfficialDocumentPayload = () => ({
    branches: filteredBranches,
    exportOptions,
    comparison:
      compareBranchA && compareBranchB
        ? { branchA: compareBranchA, branchB: compareBranchB }
        : undefined,
    includeComparison: includeComparisonInPdf,
    includeSdgsGovernanceChapter: includeSdgsGovernanceInPdf,
    signatory: pdfSignatory,
  });

  const handleExportWordDOCX = async () => {
    try {
      setIsExporting('docx');
      const filename = await ExportService.exportBranchAnalyticsToDOCX(
        buildOfficialDocumentPayload()
      );
      setExportMenuOpen(false);
      setIsPdfPreviewOpen(false);
      showToast(`Dokumen Word (.docx) Kop Resmi Muhammadiyah diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportGoogleDocsHTML = () => {
    try {
      setIsExporting('gdocs');
      const filename = ExportService.exportBranchAnalyticsToGoogleDocsHTML(
        buildOfficialDocumentPayload()
      );
      setExportMenuOpen(false);
      showToast(`Dokumen siap impor Google Docs (.html) Kop Resmi diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyGoogleDocsDocument = async () => {
    try {
      setIsExporting('gdocs-copy');
      await ExportService.copyBranchAnalyticsToGoogleDocsClipboard(
        buildOfficialDocumentPayload()
      );
      setExportMenuOpen(false);
      showToast('Dokumen ber-Kop Resmi Muhammadiyah disalin! Buka Google Docs lalu tekan Ctrl+V / Cmd+V.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportSdgsPDF = () => {
    try {
      setIsExporting('sdgs-pdf');
      const sdgsDocNum = pdfSignatory.documentNumber.startsWith('LAP-CAB/')
        ? pdfSignatory.documentNumber.replace('LAP-CAB/', 'LAP-SDGs/')
        : pdfSignatory.documentNumber;
      const filename = ExportService.exportBranchSdgsMaqashidPDF({
        branches: filteredBranches,
        exportOptions,
        signatory: {
          ...pdfSignatory,
          documentNumber: sdgsDocNum,
        },
      });
      setExportMenuOpen(false);
      showToast(`Laporan Ringkasan SDGs & Maqashid (.pdf) berhasil diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportSdgsXLSX = () => {
    try {
      setIsExporting('sdgs-xlsx');
      const filename = ExportService.exportBranchSdgsMaqashidXLSX({
        branches: filteredBranches,
        exportOptions,
      });
      setExportMenuOpen(false);
      showToast(`Matriks Keselarasan SDGs & Maqashid (.xlsx) berhasil diunduh: ${filename}`);
    } finally {
      setIsExporting(null);
    }
  };

  const pdfSignatureHash = useMemo(() => {
    const scopeLabel =
      selectedProvince === 'all' ? 'Nasional (Seluruh Provinsi)' : selectedProvince;
    const seed = `${pdfSignatory.documentNumber}|${resolvedPeriod.startDate}|${resolvedPeriod.endDate}|${scopeLabel}|${totalZakatFiltered}|${pdfSignatory.signerNbm}|${filteredBranches.length}`;
    return computeDocumentSignatureHash(seed);
  }, [
    pdfSignatory.documentNumber,
    pdfSignatory.signerNbm,
    resolvedPeriod.startDate,
    resolvedPeriod.endDate,
    selectedProvince,
    totalZakatFiltered,
    filteredBranches.length,
  ]);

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
      
      {/* Top-Level Module Switcher: PWM Analytics vs City & District IPI */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setAnalyticsView('pwm')}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial ${
              analyticsView === 'pwm'
                ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analitik Wilayah (PWM)</span>
          </button>
          <button
            type="button"
            onClick={() => setAnalyticsView('city_ipi')}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial ${
              analyticsView === 'city_ipi'
                ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Islamicity Index Kota &amp; Kecamatan</span>
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 px-2">
          {analyticsView === 'city_ipi'
            ? 'SematangBorangCity, Kota Palembang, Kota Pagar Alam & Wilayah Nusantara'
            : 'Pantau performa cabang, SDGs & ekspor laporan resmi bertanda tangan'}
        </p>
      </div>

      {analyticsView === 'city_ipi' ? (
        <IslamicityCityIndex onToast={showToast} />
      ) : (
        <>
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

          {/* Direct Official Signed & Stamped PDF Trigger */}
          <button
            type="button"
            onClick={() => {
              setExportMenuOpen(false);
              setIsPdfPreviewOpen(true);
            }}
            disabled={!!isExporting || filteredBranches.length === 0}
            className="px-3.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-emerald-800 dark:text-emerald-300 border border-emerald-600/40 dark:border-emerald-500/40 rounded-lg flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>PDF Bertanda Tangan & Stempel</span>
          </button>

          {/* Administrative Export Dropdown (PDF, Excel .xlsx & Google Spreadsheet) */}
          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => setExportMenuOpen(prev => !prev)}
              disabled={!!isExporting || filteredBranches.length === 0}
              className="px-3.5 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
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

                {/* Option 0: Official Signed & Stamped PDF (.pdf) */}
                <button
                  onClick={handleExportSignedPDF}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-rose-700 dark:group-hover:text-rose-300">
                        Unduh Laporan Resmi PDF (TTE &amp; Stempel)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Termasuk Bab Analisis SDGs &amp; Tata Kelola Islamicity Kaffah
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900 text-rose-800 dark:text-rose-200 font-bold shrink-0">
                    .PDF
                  </span>
                </button>

                {/* Option 0-exec: Ringkasan Eksekutif PDF (TTE Ketua & Stempel Resmi) */}
                <button
                  onClick={handleExportExecutiveSummaryPDF}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/35 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Stamp className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                        Unduh Ringkasan Eksekutif (.pdf)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Ikhtisar Padat, Tanda Tangan Digital Ketua &amp; Stempel Resmi
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-bold shrink-0">
                    EXEC
                  </span>
                </button>

                {/* Preview & Customize Signer before PDF / Word download */}
                <button
                  onClick={() => {
                    setExportMenuOpen(false);
                    setIsPdfPreviewOpen(true);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer text-[11px]"
                >
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-semibold">
                    <Stamp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Pratinjau Kop Resmi, Bab SDGs &amp; Stempel...</span>
                  </div>
                </button>

                {/* Option 0b & 0c: Microsoft Word (.docx) & Google Docs (Kop Resmi Muhammadiyah) */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 mt-1 space-y-1">
                  <div className="px-2.5 pt-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
                    Dokumen Word &amp; Google Docs (Kop Resmi)
                  </div>

                  <button
                    onClick={handleExportWordDOCX}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-950/35 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-300">
                          Unduh Dokumen Word (.docx)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Kop Resmi Muhammadiyah, Bab SDGs, TTE &amp; Stempel
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-bold shrink-0">
                      .DOCX
                    </span>
                  </button>

                  <button
                    onClick={handleExportGoogleDocsHTML}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/35 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                          Unduh Dokumen Siap Google Docs
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Buka langsung di Google Docs lengkap Kop Resmi &amp; tabel
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 font-bold shrink-0">
                      GDOCS
                    </span>
                  </button>

                  <button
                    onClick={handleCopyGoogleDocsDocument}
                    className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Copy className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Salin Kop Resmi (Tempel Instan ke Google Docs)
                      </span>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                      HTML
                    </span>
                  </button>
                </div>

                {/* Option 1: Microsoft Excel (.xlsx) */}
                <button
                  onClick={handleExportXLSX}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors text-left cursor-pointer group border-t border-slate-100 dark:border-slate-800 pt-2.5"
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
                        4 Sheet lengkap metrik SDGs, Maqashid &amp; Tata Kelola Kaffah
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
                        4 Sheet siap Google Sheets lengkap metrik SDGs &amp; Maqashid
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
                        Format tabular UTF-8 memuat skor SDGs &amp; Maqashid cabang
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900 text-sky-800 dark:text-sky-200 font-bold shrink-0">
                    .CSV
                  </span>
                </button>

                {/* Option 3b: SDGs & Maqashid Syariah Alignment Summary (.pdf & .xlsx) */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 mt-1 space-y-1">
                  <div className="px-2.5 pt-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    Ringkasan SDGs &amp; Maqashid Syariah
                  </div>
                  <button
                    onClick={handleExportSdgsPDF}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Leaf className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                          Unduh Ringkasan SDGs &amp; Maqashid (.pdf)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Skor 6 Maqashid × 17 SDGs per cabang, TTE &amp; stempel
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-bold shrink-0">
                      .PDF
                    </span>
                  </button>

                  <button
                    onClick={handleExportSdgsXLSX}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <FileSpreadsheet className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300">
                          Unduh Matriks SDGs &amp; Maqashid (.xlsx)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Workbook 2 sheet: Matriks 6 Dimensi &amp; Skor Cabang
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 font-bold shrink-0">
                      .XLSX
                    </span>
                  </button>
                </div>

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

      {/* Visual Analytics Grid: Horizontal Bar Chart (Left 7 Cols) & Interactive Donut Chart (Right 5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Activity and Zakat Realization Distribution Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Distribusi Partisipasi & Realisasi ZISWAF Antar Wilayah
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Periode: {resolvedPeriod.periodLabel} · Arahkan kursor atau klik batang untuk inspeksi
              </span>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
          </div>

          <div className="space-y-3">
            {filteredBranches.map((branch, idx) => {
              const widthPct = Math.min(100, Math.round((branch.zakatCollectedYTD / maxZakatScale) * 100));
              const sharePct = totalZakatFiltered > 0
                ? (branch.zakatCollectedYTD / totalZakatFiltered) * 100
                : 0;
              const isHighlighted = highlightedBranchId === branch.id;
              const isDimmed = highlightedBranchId !== null && !isHighlighted;
              const isPinned = pinnedChartBranchId === branch.id;

              return (
                <div
                  key={branch.id}
                  role="button"
                  tabIndex={0}
                  onMouseEnter={() => setActiveChartBranchId(branch.id)}
                  onMouseLeave={() => setActiveChartBranchId(null)}
                  onFocus={() => setActiveChartBranchId(branch.id)}
                  onBlur={() => setActiveChartBranchId(null)}
                  onClick={() =>
                    setPinnedChartBranchId(prev => (prev === branch.id ? null : branch.id))
                  }
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPinnedChartBranchId(prev => (prev === branch.id ? null : branch.id));
                    }
                  }}
                  aria-pressed={isPinned}
                  className={`group p-2.5 -mx-2.5 rounded-xl border transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isHighlighted
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 shadow-xs'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                >
                  <div className="flex justify-between items-center gap-2 text-xs mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[10px] font-bold text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {branch.code}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {branch.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono tabular-nums">
                        {sharePct.toFixed(1)}%
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatRupiahCompact(branch.zakatCollectedYTD)}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`w-full h-3.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex transition-transform duration-200 ease-out ${
                      isHighlighted ? 'scale-y-115 ring-2 ring-emerald-500/25' : ''
                    }`}
                  >
                    <div
                      key={`${branch.id}-${chartAnimKey}`}
                      className={`h-full rounded-full animate-branch-bar-x transition-colors duration-200 ${
                        isHighlighted
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-500 dark:from-emerald-500 dark:to-teal-400'
                          : 'bg-emerald-600 dark:bg-emerald-500'
                      }`}
                      style={{
                        width: `${widthPct}%`,
                        animationDelay: `${idx * 55}ms`
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Interactive Readout Footer */}
          {(() => {
            const activeBranch =
              filteredBranches.find(b => b.id === highlightedBranchId) ||
              [...filteredBranches].sort((a, b) => b.zakatCollectedYTD - a.zakatCollectedYTD)[0];
            if (!activeBranch) return null;
            const share = totalZakatFiltered > 0
              ? ((activeBranch.zakatCollectedYTD / totalZakatFiltered) * 100).toFixed(1)
              : '0.0';

            return (
              <div
                key={`bar-readout-${activeBranch.id}`}
                className="animate-branch-tooltip px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {highlightedBranchId ? 'Inspeksi Cabang:' : 'Realisasi Tertinggi:'}{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">{activeBranch.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Porsi {share}%</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span>{activeBranch.activeActivitiesCount} kegiatan</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span>{activeBranch.totalMembers.toLocaleString('id-ID')} anggota</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span>Hadir {activeBranch.attendanceRate}%</span>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right: Interactive Circular Donut Chart (Diagram Lingkaran) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Proporsi Kontribusi Wilayah
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Diagram lingkaran interaktif tersinkronisasi
              </span>
            </div>

            {/* Metric Switcher */}
            <div
              role="tablist"
              aria-label="Pilih metrik diagram lingkaran"
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              {(
                [
                  { id: 'zakat', label: 'ZISWAF' },
                  { id: 'members', label: 'Anggota' },
                  { id: 'activities', label: 'Kegiatan' }
                ] as const
              ).map(mode => (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={donutMetricMode === mode.id}
                  onClick={() => setDonutMetricMode(mode.id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    donutMetricMode === mode.id
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* SVG Animated Donut Graphic with Center Dynamic Readout */}
          {(() => {
            const activeSlice = donutChartData.slices.find(
              s => s.branch.id === highlightedBranchId
            );
            const formatDonutVal = (val: number) =>
              donutMetricMode === 'zakat'
                ? formatRupiahCompact(val)
                : donutMetricMode === 'members'
                ? formatMembersCompact(val)
                : `${val.toLocaleString('id-ID')}`;
            const unitLabel =
              donutMetricMode === 'zakat'
                ? 'Total ZISWAF'
                : donutMetricMode === 'members'
                ? 'Total NBM'
                : 'Total Kegiatan';

            return (
              <div className="flex flex-col items-center gap-4">
                <div className="relative w-52 h-52 flex items-center justify-center">
                  <svg
                    viewBox="0 0 220 220"
                    className="w-full h-full overflow-visible"
                    role="img"
                    aria-label="Diagram lingkaran proporsi kontribusi antar wilayah cabang"
                  >
                    {/* Subtle base track ring */}
                    <circle
                      cx="110"
                      cy="110"
                      r={donutChartData.radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="22"
                      className="text-slate-100 dark:text-slate-800"
                    />

                    {/* Animated Interactive Slices */}
                    {donutChartData.slices.map((slice, idx) => {
                      const isActive = highlightedBranchId === slice.branch.id;
                      const isDimmed = highlightedBranchId !== null && !isActive;

                      return (
                        <g
                          key={`${slice.branch.id}-${chartAnimKey}-${donutMetricMode}`}
                          style={{
                            transform: isActive ? 'scale(1.06)' : 'scale(1)',
                            transformOrigin: '110px 110px',
                            opacity: isDimmed ? 0.35 : 1,
                            transition:
                              'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease'
                          }}
                          className="cursor-pointer focus:outline-none"
                          tabIndex={0}
                          role="button"
                          aria-label={`${slice.branch.name}: ${slice.sharePct.toFixed(1)}% (${formatDonutVal(slice.value)})`}
                          onMouseEnter={() => setActiveChartBranchId(slice.branch.id)}
                          onMouseLeave={() => setActiveChartBranchId(null)}
                          onFocus={() => setActiveChartBranchId(slice.branch.id)}
                          onBlur={() => setActiveChartBranchId(null)}
                          onClick={() =>
                            setPinnedChartBranchId(prev =>
                              prev === slice.branch.id ? null : slice.branch.id
                            )
                          }
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPinnedChartBranchId(prev =>
                                prev === slice.branch.id ? null : slice.branch.id
                              );
                            }
                          }}
                        >
                          <circle
                            cx="110"
                            cy="110"
                            r={donutChartData.radius}
                            fill="none"
                            stroke={slice.palette.stroke}
                            strokeWidth={isActive ? 28 : 23}
                            strokeLinecap="butt"
                            strokeDasharray={`${slice.circumference} ${slice.circumference}`}
                            strokeDashoffset={slice.targetOffset}
                            transform={`rotate(${slice.startAngle} 110 110)`}
                            className="animate-branch-donut-arc"
                            style={{
                              ['--donut-circumference' as string]: `${slice.circumference}`,
                              ['--donut-target-offset' as string]: `${slice.targetOffset}`,
                              animationDelay: `${idx * 65}ms`,
                              filter: isActive
                                ? 'drop-shadow(0 4px 10px rgba(15, 23, 42, 0.22))'
                                : 'none'
                            }}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Center Readout */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-7">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {activeSlice ? activeSlice.branch.code : unitLabel}
                    </span>
                    <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
                      {activeSlice
                        ? `${activeSlice.sharePct.toFixed(1)}%`
                        : formatDonutVal(donutChartData.total)}
                    </span>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5 truncate max-w-[116px]">
                      {activeSlice
                        ? formatDonutVal(activeSlice.value)
                        : `${donutChartData.slices.length} Wilayah`}
                    </span>
                  </div>
                </div>

                {/* Synchronized Interactive Legend */}
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {donutChartData.slices.map(slice => {
                    const isActive = highlightedBranchId === slice.branch.id;
                    const isDimmed = highlightedBranchId !== null && !isActive;

                    return (
                      <button
                        key={slice.branch.id}
                        type="button"
                        onMouseEnter={() => setActiveChartBranchId(slice.branch.id)}
                        onMouseLeave={() => setActiveChartBranchId(null)}
                        onFocus={() => setActiveChartBranchId(slice.branch.id)}
                        onBlur={() => setActiveChartBranchId(null)}
                        onClick={() =>
                          setPinnedChartBranchId(prev =>
                            prev === slice.branch.id ? null : slice.branch.id
                          )
                        }
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all duration-150 cursor-pointer ${
                          isActive
                            ? 'bg-slate-50 dark:bg-slate-800 border-emerald-300 dark:border-emerald-700 shadow-xs'
                            : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-xs shrink-0 ${slice.palette.bgClass}`}
                          />
                          <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {slice.branch.code}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono font-bold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {slice.sharePct.toFixed(1)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Full-Width Branch Excellence Ranking Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.analytics.branchRanking}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Evaluasi periode {periodModeBadge.toLowerCase()} · Klik kartu untuk mengunci sorotan grafik
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            <Award className="w-4 h-4 shrink-0" />
            <span>Indeks Terbobot 4 Pilar Keunggulan</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...filteredBranches]
            .sort((a, b) => b.performanceScore - a.performanceScore)
            .map((b, idx) => {
              const isHighlighted = highlightedBranchId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onMouseEnter={() => setActiveChartBranchId(b.id)}
                  onMouseLeave={() => setActiveChartBranchId(null)}
                  onFocus={() => setActiveChartBranchId(b.id)}
                  onBlur={() => setActiveChartBranchId(null)}
                  onClick={() =>
                    setPinnedChartBranchId(prev => (prev === b.id ? null : b.id))
                  }
                  className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer ${
                    isHighlighted
                      ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 shadow-xs'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {b.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Hadir {b.attendanceRate}% · {b.activeActivitiesCount} kegiatan
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                      {b.performanceScore}
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {b.status}
                    </span>
                  </div>
                </button>
              );
            })}
        </div>

        <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
          <strong>Penilaian Cabang Unggul:</strong> Ditentukan dari 4 pilar utama: Keaktifan Ranting, Akuntabilitas Dana LAZISMU, Frekuensi Pengajian Rutin, dan Jumlah Kader Baru.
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
                    {chartMetrics.map((metric, idx) => {
                      const isHovered = hoveredMetricKey === metric.key;
                      const isGroupDimmed = hoveredMetricKey !== null && !isHovered;

                      return (
                        <div
                          key={metric.key}
                          role="button"
                          tabIndex={0}
                          onMouseEnter={() => setHoveredMetricKey(metric.key)}
                          onMouseLeave={() => {
                            setHoveredMetricKey(null);
                            setHoveredBarSide(null);
                          }}
                          onFocus={() => setHoveredMetricKey(metric.key)}
                          onBlur={() => {
                            setHoveredMetricKey(null);
                            setHoveredBarSide(null);
                          }}
                          onClick={() =>
                            setHoveredMetricKey(prev => (prev === metric.key ? null : metric.key))
                          }
                          aria-label={`${metric.label}: ${compareBranchA.name} ${metric.formatFull(metric.valA)}, ${compareBranchB.name} ${metric.formatFull(metric.valB)}`}
                          className={`relative z-10 flex-1 max-w-[140px] h-full flex flex-col justify-end items-center rounded-t-xl transition-all duration-200 px-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                            isHovered ? 'bg-slate-100/90 dark:bg-slate-800/75 shadow-xs' : ''
                          } ${isGroupDimmed ? 'opacity-45' : 'opacity-100'}`}
                        >
                          {/* Floating Animated Delta Tooltip */}
                          {isHovered && (
                            <div className="animate-branch-tooltip absolute -top-2 z-20 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-mono font-bold tabular-nums whitespace-nowrap shadow-md pointer-events-none">
                              {metric.leader === 'tie'
                                ? 'Seimbang'
                                : metric.leader === 'A'
                                ? `${compareBranchA.code} +${Math.abs(metric.pctDiff).toFixed(1)}%`
                                : `${compareBranchB.code} +${Math.abs(metric.pctDiff).toFixed(1)}%`}
                            </div>
                          )}

                          {/* Paired Side-by-Side Bars */}
                          <div className="w-full h-full flex items-end justify-center gap-2.5 pt-6">
                            {/* Bar A */}
                            <div
                              onMouseEnter={() => setHoveredBarSide('A')}
                              onMouseLeave={() => setHoveredBarSide(null)}
                              className="flex-1 max-w-[42px] h-full flex flex-col justify-end items-center"
                            >
                              <span
                                className={`text-[10px] font-mono font-bold tabular-nums mb-1 whitespace-nowrap transition-transform duration-150 ${
                                  isHovered && hoveredBarSide === 'A'
                                    ? 'text-emerald-600 dark:text-emerald-300 -translate-y-0.5 scale-105'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {metric.formatBar(metric.valA)}
                              </span>
                              <div className="w-full flex-1 flex items-end min-h-0">
                                <div
                                  className="w-full flex items-end"
                                  style={{ height: `${metric.pctA}%` }}
                                >
                                  <div
                                    key={`${metric.key}-A-${compareAnimKey}`}
                                    className={`w-full h-full rounded-t-md bg-emerald-600 dark:bg-emerald-500 animate-branch-bar-y transition-all duration-200 ${
                                      isHovered && hoveredBarSide === 'A'
                                        ? 'brightness-110 shadow-md ring-2 ring-emerald-400/50 scale-x-105'
                                        : isHovered && hoveredBarSide === 'B'
                                        ? 'opacity-60'
                                        : isHovered
                                        ? 'brightness-105'
                                        : ''
                                    }`}
                                    style={{ animationDelay: `${idx * 65}ms` }}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Bar B */}
                            <div
                              onMouseEnter={() => setHoveredBarSide('B')}
                              onMouseLeave={() => setHoveredBarSide(null)}
                              className="flex-1 max-w-[42px] h-full flex flex-col justify-end items-center"
                            >
                              <span
                                className={`text-[10px] font-mono font-bold tabular-nums mb-1 whitespace-nowrap transition-transform duration-150 ${
                                  isHovered && hoveredBarSide === 'B'
                                    ? 'text-sky-600 dark:text-sky-300 -translate-y-0.5 scale-105'
                                    : 'text-sky-700 dark:text-sky-400'
                                }`}
                              >
                                {metric.formatBar(metric.valB)}
                              </span>
                              <div className="w-full flex-1 flex items-end min-h-0">
                                <div
                                  className="w-full flex items-end"
                                  style={{ height: `${metric.pctB}%` }}
                                >
                                  <div
                                    key={`${metric.key}-B-${compareAnimKey}`}
                                    className={`w-full h-full rounded-t-md bg-sky-600 dark:bg-sky-500 animate-branch-bar-y transition-all duration-200 ${
                                      isHovered && hoveredBarSide === 'B'
                                        ? 'brightness-110 shadow-md ring-2 ring-sky-400/50 scale-x-105'
                                        : isHovered && hoveredBarSide === 'A'
                                        ? 'opacity-60'
                                        : isHovered
                                        ? 'brightness-105'
                                        : ''
                                    }`}
                                    style={{ animationDelay: `${idx * 65 + 45}ms` }}
                                  />
                                </div>
                              </div>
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

      {/* Historical Year-over-Year Line Chart: SDGs & Islamicity Index */}
      {filteredBranches.length > 0 && (
        <SdgsIslamicityTrendChart
          branches={filteredBranches}
          exportOptions={exportOptions}
          selectedProvince={selectedProvince}
        />
      )}

      {/* SDGs & Maqashid Syariah Alignment Summary & Report Export Section */}
      {filteredBranches.length > 0 && (
        <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Ringkasan Keselarasan SDGs &amp; Maqashid Syariah
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedProvince === 'all' ? 'Nasional (Seluruh Provinsi)' : selectedProvince} · {resolvedPeriod.periodLabel} · {filteredBranches.length} Unit Wilayah · <span className="font-semibold text-emerald-700 dark:text-emerald-400">{sdgsAlignmentSummary.overallTier}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportSdgsPDF}
                disabled={!!isExporting}
                className="px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isExporting === 'sdgs-pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileCheck2 className="w-3.5 h-3.5" />
                )}
                <span>Unduh Ringkasan SDGs (PDF)</span>
              </button>
              <button
                type="button"
                onClick={handleExportGoogleSpreadsheetODS}
                disabled={!!isExporting}
                className="px-3.5 py-2 text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isExporting === 'ods' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Table className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                )}
                <span>Ekspor Google Spreadsheet (.ods)</span>
              </button>
              <button
                type="button"
                onClick={handleExportSdgsXLSX}
                disabled={!!isExporting}
                className="px-3.5 py-2 text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isExporting === 'sdgs-xlsx' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>Unduh Excel SDGs (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* 4 Compact Summary Metrics (Flat Typography-First Grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Indeks Tata Kelola Islamicity Kaffah
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {kaffahChapter.islamicityKaffahIndex.toFixed(1)} <span className="text-xs font-normal text-slate-500">/ 100</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {kaffahChapter.highAlignmentBranchCount}/{filteredBranches.length} unit selaras tinggi ({kaffahChapter.highAlignmentPercentage}%)
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Indeks Keberlanjutan SDGs
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {kaffahChapter.sdgSustainabilityIndex.toFixed(1)} <span className="text-xs font-normal text-slate-500">/ 100</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Skor 6 Maqashid: {sdgsAlignmentSummary.overallScore.toFixed(1)} / 100
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Dimensi Tertinggi
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {sdgsAlignmentSummary.strongestDimension.maqashidTitle}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                {sdgsAlignmentSummary.strongestDimension.avgScore.toFixed(1)} · {sdgsAlignmentSummary.strongestDimension.sdgCodes}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Prioritas Penguatan
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {sdgsAlignmentSummary.priorityDimension.maqashidTitle}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                {sdgsAlignmentSummary.priorityDimension.avgScore.toFixed(1)} · {sdgsAlignmentSummary.priorityDimension.sdgCodes}
              </div>
            </div>
          </div>

          {/* 4 Pillars of Islamicity Kaffah Governance (Flat Grid with Hairline Dividers) */}
          <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Bab Analisis 4 Pilar Tata Kelola Islamicity Kaffah &amp; Keberlanjutan SDGs
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Disertakan otomatis pada unduhan PDF Resmi, Excel (.xlsx) &amp; Google Spreadsheet (.ods)
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 pt-1">
              {kaffahChapter.pillars.map(pillar => (
                <div
                  key={pillar.code}
                  className="py-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {pillar.code}. {pillar.pillarName}
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {pillar.score.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {pillar.sdgAlignment} · {pillar.maqashidAnchor} · {pillar.keyIndicator}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pillar.strategicDirective}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Maqashid x SDGs Dimension Matrix */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Dimensi Maqashid Syariah</th>
                  <th className="py-2.5 px-3">Pemetaan SDGs</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Fokus Strategis</th>
                  <th className="py-2.5 px-3 text-right">Capaian Terukur</th>
                  <th className="py-2.5 px-3 text-right">Skor</th>
                  <th className="py-2.5 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {sdgsAlignmentSummary.dimensions.map(dim => (
                  <tr
                    key={dim.key}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                      {dim.maqashidTitle}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {dim.sdgCodes}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                      {dim.pillarFocus}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {dim.measurableMetric}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {dim.avgScore.toFixed(1)}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-semibold whitespace-nowrap ${
                        dim.status === 'Paripurna'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : dim.status === 'Selaras Unggul'
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {dim.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Integrated ESG & Maqashid Syariah Audit Module */}
      {filteredBranches.length > 0 && (
        <EsgMaqashidAuditPanel
          branches={filteredBranches}
          exportOptions={exportOptions}
          signatory={pdfSignatory}
          scopeLabel={selectedProvince === 'all' ? 'Nasional (Seluruh Provinsi)' : selectedProvince}
          onNotify={showToast}
        />
      )}

      {/* Official Signed & Stamped PDF Preview and Signatory Modal */}
      {isPdfPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-preview-modal-title"
        >
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <h3
                    id="pdf-preview-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Pengesahan & Unduh Laporan PDF Resmi (TTE + Stempel)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Periode {resolvedPeriod.periodLabel} · {filteredBranches.length} Unit Wilayah
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPdfPreviewOpen(false)}
                aria-label="Tutup pratinjau PDF"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content: Left Signatory Controls + Right Live Official Document Sheet Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 max-h-[78vh] overflow-y-auto">
              {/* Left 5 Cols: Signatory Configuration */}
              <div className="lg:col-span-5 space-y-4">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                  Data Otoritas Penandatangan & Dokumen
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Nomor Dokumen Resmi
                    </label>
                    <input
                      type="text"
                      value={pdfSignatory.documentNumber}
                      onChange={e =>
                        setPdfSignatory(prev => ({ ...prev, documentNumber: e.target.value }))
                      }
                      className="w-full px-3 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Pejabat Pengesah Utama (Tanda Tangan + Stempel)
                    </label>
                    <input
                      type="text"
                      value={pdfSignatory.signerName}
                      onChange={e =>
                        setPdfSignatory(prev => ({ ...prev, signerName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        NBM Penandatangan
                      </label>
                      <input
                        type="text"
                        value={pdfSignatory.signerNbm}
                        onChange={e =>
                          setPdfSignatory(prev => ({ ...prev, signerNbm: e.target.value }))
                        }
                        className="w-full px-3 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Kota Pengesahan
                      </label>
                      <input
                        type="text"
                        value={pdfSignatory.citySigned}
                        onChange={e =>
                          setPdfSignatory(prev => ({ ...prev, citySigned: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Jabatan Struktural
                    </label>
                    <input
                      type="text"
                      value={pdfSignatory.signerRole}
                      onChange={e =>
                        setPdfSignatory(prev => ({ ...prev, signerRole: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Pejabat Pemeriksa / Koordinator Audit
                    </label>
                    <input
                      type="text"
                      value={pdfSignatory.secondarySignerName}
                      onChange={e =>
                        setPdfSignatory(prev => ({ ...prev, secondarySignerName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  {compareBranchA && compareBranchB && (
                    <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeComparisonInPdf}
                        onChange={e => setIncludeComparisonInPdf(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                      <span className="text-xs text-slate-700 dark:text-slate-300">
                        Sertakan lampiran komparasi ({compareBranchA.code} vs {compareBranchB.code})
                      </span>
                    </label>
                  )}

                  <label className="flex items-start gap-2 pt-0.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeSdgsGovernanceInPdf}
                      onChange={e => setIncludeSdgsGovernanceInPdf(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      Sertakan Bab Khusus Analisis Keberlanjutan SDGs &amp; Tata Kelola Islamicity Kaffah
                    </span>
                  </label>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Sidik Jari Digital (SHA-256 E-Sign)
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">
                    {pdfSignatureHash}
                  </div>
                </div>
              </div>

              {/* Right 7 Cols: Visual Paper Preview of Official Letterhead, Signature & Stamp */}
              <div className="lg:col-span-7">
                <div className="bg-white text-slate-900 border border-slate-300 rounded-xl p-5 shadow-inner space-y-4 text-[11px]">
                  {/* Simulated Official Letterhead */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-emerald-700">
                    <div className="flex items-center gap-2.5">
                      <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
                        <circle cx="24" cy="24" r="13" fill="#ecfdf5" stroke="#047857" strokeWidth="1.8" />
                        {Array.from({ length: 12 }).map((_, i) => {
                          const angle = (i * 30 * Math.PI) / 180;
                          const x1 = 24 + Math.cos(angle) * 14;
                          const y1 = 24 + Math.sin(angle) * 14;
                          const x2 = 24 + Math.cos(angle) * 21;
                          const y2 = 24 + Math.sin(angle) * 21;
                          return (
                            <line
                              key={i}
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#047857"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                            />
                          );
                        })}
                        <text
                          x="24"
                          y="28"
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="800"
                          fill="#047857"
                        >
                          M
                        </text>
                      </svg>
                      <div>
                        <div className="text-xs font-extrabold text-emerald-800 tracking-wide">
                          PIMPINAN PUSAT MUHAMMADIYAH
                        </div>
                        <div className="text-[10px] font-bold text-slate-700">
                          SIMA & LAZISMU NASIONAL · LAPORAN ANALITIK CABANG
                        </div>
                        <div className="text-[9px] text-slate-500">
                          Jl. Cik Ditiro 23 Yogyakarta · Jl. Menteng Raya 62 Jakarta
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[9px] font-bold text-emerald-700 font-mono">
                        {pdfSignatory.documentNumber}
                      </div>
                      <div className="text-[9px] text-slate-500">
                        {resolvedPeriod.startDate} s.d. {resolvedPeriod.endDate}
                      </div>
                    </div>
                  </div>

                  {/* Mini Summary Strip */}
                  <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div>
                      <div className="text-[9px] text-slate-500">Unit Terdata</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {filteredBranches.length} Wilayah
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">Realisasi ZISWAF</div>
                      <div className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatRupiahCompact(totalZakatFiltered)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">Rerata Skor</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {avgPerformance} / 100
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">Indeks Kaffah</div>
                      <div className="font-mono font-bold text-emerald-700 tabular-nums">
                        {kaffahChapter.islamicityKaffahIndex.toFixed(1)}
                      </div>
                    </div>
                  </div>

                  {/* Verification Audit Strip */}
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                    <div className="w-11 h-11 bg-white border border-slate-300 rounded p-1 grid grid-cols-4 gap-0.5 shrink-0">
                      {Array.from({ length: 16 }).map((_, idx) => (
                        <span
                          key={idx}
                          className={
                            (pdfSignatureHash.charCodeAt(idx) + idx) % 2 === 0
                              ? 'bg-slate-900 rounded-[1px]'
                              : 'bg-emerald-600/20 rounded-[1px]'
                          }
                        />
                      ))}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[10px] font-bold text-emerald-800">
                        Sertifikat Tanda Tangan Elektronik (TTE) Aktif
                      </div>
                      <div className="font-mono text-[9px] text-slate-600 truncate">
                        SHA-256: {pdfSignatureHash}
                      </div>
                      <div className="text-[9px] text-slate-500">
                        Menyertakan tabel {filteredBranches.length} cabang{includeComparisonInPdf ? ', komparasi cabang' : ''}{includeSdgsGovernanceInPdf ? ' & Bab Analisis SDGs–Islamicity Kaffah' : ''}.
                      </div>
                    </div>
                  </div>

                  {/* Signature & Official Stamp Live Visual */}
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    {/* Secondary Signer */}
                    <div className="text-center flex flex-col items-center justify-between pt-2">
                      <div className="text-[9px] text-slate-500">
                        Mengetahui & Memverifikasi,
                        <div className="font-bold text-slate-800">{pdfSignatory.secondarySignerRole}</div>
                      </div>
                      <svg viewBox="0 0 140 50" className="w-28 h-12 my-1" aria-label="Tanda tangan pemeriksa">
                        <path
                          d="M22 34 C 32 10, 44 12, 38 30 C 34 40, 56 14, 68 20 C 78 24, 72 34, 86 26 C 98 18, 108 24, 120 22"
                          fill="none"
                          stroke="#0f2942"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                        <path
                          d="M20 41 Q 70 36 116 40"
                          fill="none"
                          stroke="#0f2942"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="w-40 border-t border-slate-400 pt-1">
                        <div className="text-[10px] font-bold text-slate-900 truncate">
                          {pdfSignatory.secondarySignerName}
                        </div>
                        <div className="text-[8px] text-slate-500">Signed Electronically</div>
                      </div>
                    </div>

                    {/* Primary Signer + Official Circular Stamp */}
                    <div className="text-center flex flex-col items-center justify-between pt-2 relative">
                      <div className="text-[9px] text-slate-500">
                        {pdfSignatory.citySigned},{' '}
                        {new Date().toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                        <div className="font-bold text-slate-800">{pdfSignatory.signerRole}</div>
                      </div>

                      <div className="relative flex items-center justify-center w-44 h-16 my-1">
                        {/* Official Circular Stamp SVG */}
                        <svg
                          viewBox="0 0 120 120"
                          className="w-20 h-20 absolute left-1 -top-2 opacity-85 -rotate-6 pointer-events-none"
                          aria-label="Stempel Resmi Muhammadiyah"
                        >
                          <defs>
                            <path id="stampTopArc" d="M 18,60 A 42,42 0 1,1 102,60" />
                            <path id="stampBottomArc" d="M 102,62 A 42,42 0 1,1 18,62" />
                          </defs>
                          <circle cx="60" cy="60" r="54" fill="none" stroke="#065f46" strokeWidth="3" />
                          <circle cx="60" cy="60" r="49" fill="none" stroke="#065f46" strokeWidth="1" />
                          <circle cx="60" cy="60" r="33" fill="none" stroke="#065f46" strokeWidth="1.4" />
                          <text fontSize="7.4" fontWeight="800" fill="#065f46" letterSpacing="1">
                            <textPath href="#stampTopArc" startOffset="50%" textAnchor="middle">
                              PIMPINAN PUSAT MUHAMMADIYAH
                            </textPath>
                          </text>
                          <text fontSize="6.6" fontWeight="700" fill="#065f46" letterSpacing="0.8">
                            <textPath href="#stampBottomArc" startOffset="50%" textAnchor="middle">
                              SIMA · LAZISMU TERVERIFIKASI
                            </textPath>
                          </text>
                          <rect
                            x="24"
                            y="49"
                            width="72"
                            height="22"
                            rx="3"
                            fill="#ffffff"
                            fillOpacity="0.92"
                            stroke="#065f46"
                            strokeWidth="1.2"
                          />
                          <text x="60" y="59" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#065f46">
                            SAH & RESMI
                          </text>
                          <text x="60" y="67.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#047857">
                            VERIFIED · {new Date().getFullYear()}
                          </text>
                        </svg>

                        {/* Handwritten Digital Signature SVG */}
                        <svg viewBox="0 0 150 55" className="w-32 h-14 ml-8 relative z-10" aria-label="Tanda tangan digital pejabat">
                          <path
                            d="M18 38 C 28 8, 44 10, 36 32 C 30 46, 54 12, 72 22 C 84 28, 80 38, 94 28 C 106 18, 118 28, 134 22"
                            fill="none"
                            stroke="#0f2942"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M14 45 Q 76 38 138 43"
                            fill="none"
                            stroke="#0f2942"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>

                      <div className="w-44 border-t border-slate-400 pt-1">
                        <div className="text-[10px] font-bold text-slate-900 truncate">
                          {pdfSignatory.signerName}
                        </div>
                        <div className="text-[8px] font-mono font-bold text-emerald-700">
                          NBM: {pdfSignatory.signerNbm} · TTE Sah
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Unduh langsung sebagai <span className="font-mono font-semibold">.PDF</span> atau dokumen Word <span className="font-mono font-semibold">.DOCX</span> ber-Kop Resmi Muhammadiyah.
              </div>
              <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setIsPdfPreviewOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleExportWordDOCX}
                  disabled={!!isExporting}
                  className="px-3.5 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-600 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isExporting === 'docx' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Unduh Word (.docx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSignedPDF}
                  disabled={!!isExporting}
                  className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isExporting === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Unduh PDF Bertanda Tangan & Stempel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}

    </div>
  );
};
