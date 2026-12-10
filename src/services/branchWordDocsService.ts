import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { BranchPerformance } from '../types';
import { BranchExportOptions, BranchPeriodMode } from './exportService';
import {
  BranchPdfSignatoryConfig,
  BranchSignedPdfOptions,
  DEFAULT_BRANCH_PDF_SIGNATORY,
  computeDocumentSignatureHash,
} from './branchPdfService';
import { buildIslamicityKaffahChapter } from './sdgsKaffahAnalysis';

interface CanvasPngAsset {
  dataUrl: string;
  bytes: Uint8Array;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPeriodModeLabel(mode: BranchPeriodMode): string {
  if (mode === 'weekly') return 'Mingguan';
  if (mode === 'monthly') return 'Bulanan';
  if (mode === 'yearly') return 'Tahunan';
  return 'Rentang Tanggal Kustom';
}

function formatRupiahShort(val: number): string {
  if (val >= 1_000_000_000) {
    return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  }
  return `Rp ${(val / 1_000_000).toFixed(0)} Jt`;
}

function formatRupiahFull(val: number): string {
  return `Rp ${val.toLocaleString('id-ID')}`;
}

/**
 * Renders the 12-ray Muhammadiyah emblem onto a crisp Canvas PNG for Word & Google Docs headers.
 */
function renderMuhammadiyahEmblemPng(): CanvasPngAsset {
  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.44;
    const innerR = size * 0.25;

    ctx.clearRect(0, 0, size, size);

    // 12 Solar Rays
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const angle = (i * 30 * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * (innerR + 6), cy + Math.sin(angle) * (innerR + 6));
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.stroke();
    }

    // Inner Medallion Circle
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#047857';
    ctx.stroke();

    // Bold M Monogram
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M', cx, cy + 4);
  }

  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, bytes: dataUrlToUint8Array(dataUrl) };
}

/**
 * Renders an official circular Muhammadiyah stamp onto a crisp Canvas PNG.
 */
function renderOfficialStampPng(yearStr: string): CanvasPngAsset {
  const size = 280;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.42;

    ctx.clearRect(0, 0, size, size);
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = '#065f46';
    ctx.fillStyle = '#065f46';

    // Outer thick ring
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Outer thin ring
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 9, 0, Math.PI * 2);
    ctx.stroke();

    // Inner circle
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 38, 0, Math.PI * 2);
    ctx.stroke();

    // Center banner
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx - 72, cy - 24, 144, 48);
    ctx.strokeRect(cx - 72, cy - 24, 144, 48);

    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAH & RESMI', cx, cy - 7);

    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`VERIFIED · ${yearStr}`, cx, cy + 12);

    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('PP MUHAMMADIYAH', cx, cy - 58);
    ctx.fillText('SIMA & LAZISMU', cx, cy + 60);
  }

  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, bytes: dataUrlToUint8Array(dataUrl) };
}

/**
 * Renders a smooth handwritten digital signature onto a transparent Canvas PNG.
 */
function renderSignaturePng(variant: 'primary' | 'secondary'): CanvasPngAsset {
  const width = 280;
  const height = 96;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = '#0f2942';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (variant === 'primary') {
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(34, 62);
      ctx.bezierCurveTo(54, 16, 78, 18, 66, 52);
      ctx.bezierCurveTo(56, 72, 98, 22, 130, 36);
      ctx.bezierCurveTo(150, 46, 144, 62, 174, 42);
      ctx.bezierCurveTo(196, 28, 220, 44, 246, 36);
      ctx.stroke();

      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(28, 76);
      ctx.quadraticCurveTo(140, 66, 250, 74);
      ctx.stroke();
    } else {
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(40, 56);
      ctx.bezierCurveTo(60, 18, 86, 20, 76, 48);
      ctx.bezierCurveTo(68, 66, 114, 26, 142, 34);
      ctx.bezierCurveTo(164, 40, 188, 52, 228, 38);
      ctx.stroke();

      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(36, 72);
      ctx.quadraticCurveTo(136, 62, 232, 70);
      ctx.stroke();
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, bytes: dataUrlToUint8Array(dataUrl) };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}

interface ResolvedDocumentContext {
  sig: BranchPdfSignatoryConfig;
  scopeLabel: string;
  periodModeLabel: string;
  dateID: string;
  dateTimeID: string;
  totalMembers: number;
  totalActivities: number;
  totalZakat: number;
  avgScore: string;
  avgAttendance: string;
  signatureHash: string;
  kaffahChapter: ReturnType<typeof buildIslamicityKaffahChapter>;
  sortedBranches: BranchPerformance[];
  comparisonRows: {
    label: string;
    valA: string;
    valB: string;
    leaderLabel: string;
  }[];
  emblemPng: CanvasPngAsset;
  stampPng: CanvasPngAsset;
  primarySigPng: CanvasPngAsset;
  secondarySigPng: CanvasPngAsset;
  provinceSlug: string;
  rangeSlug: string;
}

function prepareDocumentContext(options: BranchSignedPdfOptions): ResolvedDocumentContext {
  const {
    branches,
    exportOptions,
    comparison,
    includeComparison = true,
    signatory,
  } = options;

  const sig: BranchPdfSignatoryConfig = {
    ...DEFAULT_BRANCH_PDF_SIGNATORY,
    ...(signatory || {}),
  };

  const now = new Date();
  const dateID = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dateTimeID = now.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const scopeLabel =
    exportOptions.provinceFilter === 'all'
      ? 'Nasional (Seluruh Provinsi)'
      : exportOptions.provinceFilter;
  const periodModeLabel = getPeriodModeLabel(exportOptions.periodMode);

  const totalMembers = branches.reduce((s, b) => s + b.totalMembers, 0);
  const totalActivities = branches.reduce((s, b) => s + b.activeActivitiesCount, 0);
  const totalZakat = branches.reduce((s, b) => s + b.zakatCollectedYTD, 0);
  const avgScore = branches.length
    ? (branches.reduce((s, b) => s + b.performanceScore, 0) / branches.length).toFixed(1)
    : '0.0';
  const avgAttendance = branches.length
    ? (branches.reduce((s, b) => s + b.attendanceRate, 0) / branches.length).toFixed(1)
    : '0.0';

  const hashSeed = `${sig.documentNumber}|${exportOptions.startDate}|${exportOptions.endDate}|${scopeLabel}|${totalZakat}|${sig.signerNbm}|${branches.length}`;
  const signatureHash = computeDocumentSignatureHash(hashSeed);

  const kaffahChapter = buildIslamicityKaffahChapter(branches, exportOptions);
  const sortedBranches = [...branches].sort((a, b) => b.performanceScore - a.performanceScore);

  const comparisonRows: ResolvedDocumentContext['comparisonRows'] = [];
  if (includeComparison && comparison && comparison.branchA && comparison.branchB) {
    const a = comparison.branchA;
    const b = comparison.branchB;
    const buildMetric = (
      label: string,
      numA: number,
      numB: number,
      fmt: (n: number) => string
    ) => ({
      label,
      valA: fmt(numA),
      valB: fmt(numB),
      leaderLabel: Math.abs(numA - numB) < 0.01 ? 'Seimbang' : numA > numB ? a.code : b.code,
    });

    comparisonRows.push(
      buildMetric('Skor Indeks Keunggulan', a.performanceScore, b.performanceScore, n => `${n.toFixed(1)} / 100`),
      buildMetric('Realisasi ZISWAF LAZISMU', a.zakatCollectedYTD, b.zakatCollectedYTD, formatRupiahShort),
      buildMetric('Total Anggota Terdata (NBM)', a.totalMembers, b.totalMembers, n => `${n.toLocaleString('id-ID')} jiwa`),
      buildMetric('Kegiatan Aktif Berjalan', a.activeActivitiesCount, b.activeActivitiesCount, n => `${n} kegiatan`),
      buildMetric('Tingkat Kehadiran Kegiatan', a.attendanceRate, b.attendanceRate, n => `${n.toFixed(1)}%`)
    );
  }

  const provinceSlug =
    exportOptions.provinceFilter === 'all'
      ? 'Nasional'
      : exportOptions.provinceFilter.replace(/\s+/g, '_');
  const rangeSlug = `${exportOptions.startDate}_sd_${exportOptions.endDate}`;

  return {
    sig,
    scopeLabel,
    periodModeLabel,
    dateID,
    dateTimeID,
    totalMembers,
    totalActivities,
    totalZakat,
    avgScore,
    avgAttendance,
    signatureHash,
    kaffahChapter,
    sortedBranches,
    comparisonRows,
    emblemPng: renderMuhammadiyahEmblemPng(),
    stampPng: renderOfficialStampPng(String(now.getFullYear())),
    primarySigPng: renderSignaturePng('primary'),
    secondarySigPng: renderSignaturePng('secondary'),
    provinceSlug,
    rangeSlug,
  };
}

function makeWordCell(
  text: string,
  opts?: {
    bold?: boolean;
    color?: string;
    fill?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    fontSizeHalfPt?: number;
    widthPct?: number;
    font?: string;
  }
): TableCell {
  const align = opts?.align ?? AlignmentType.LEFT;
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts?.fill
      ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill }
      : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: [
      new Paragraph({
        alignment: align,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text,
            bold: opts?.bold ?? false,
            color: opts?.color ?? '0F172A',
            size: opts?.fontSizeHalfPt ?? 18,
            font: opts?.font ?? 'Calibri',
          }),
        ],
      }),
    ],
  });
}

const STANDARD_TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
} as const;

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
} as const;

/**
 * Exports Branch Analytics as an authentic Microsoft Word (.docx) document
 * with the official Persyarikatan Muhammadiyah letterhead (Kop Resmi), tables,
 * SDGs & Maqashid Syariah governance chapter, and digital signature + stamp block.
 */
export async function exportBranchAnalyticsToDOCX(
  options: BranchSignedPdfOptions
): Promise<string> {
  const ctx = prepareDocumentContext(options);
  const { exportOptions, comparison, includeSdgsGovernanceChapter = true } = options;
  const rowById = new Map(ctx.kaffahChapter.summary.branchRows.map(r => [r.branch.id, r]));

  // Official Muhammadiyah Kop Resmi Letterhead Table
  const kopResmiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.DOUBLE, size: 18, color: '047857' },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 16, type: WidthType.PERCENTAGE },
            margins: { top: 40, bottom: 140, left: 40, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 20 },
                children: [
                  new ImageRun({
                    type: 'png',
                    data: ctx.emblemPng.bytes,
                    transformation: { width: 64, height: 64 },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 84, type: WidthType.PERCENTAGE },
            margins: { top: 20, bottom: 140, left: 60, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
                    bold: true,
                    size: 24,
                    color: '047857',
                    font: 'Traditional Arabic',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: 'PIMPINAN PUSAT MUHAMMADIYAH',
                    bold: true,
                    size: 30,
                    color: '047857',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 30 },
                children: [
                  new TextRun({
                    text: 'SISTEM INFORMASI MANAJEMEN ANGGOTA (SIMA) & LAZISMU NASIONAL',
                    bold: true,
                    size: 20,
                    color: '1E293B',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: 'Gedung Dakwah PP Muhammadiyah · Jl. Cik Ditiro 23 Yogyakarta & Jl. Menteng Raya 62 Jakarta Pusat',
                    size: 17,
                    color: '475569',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `Laman: www.muhammadiyah.or.id · Surel: sima@muhammadiyah.or.id · Dokumen Resmi No: ${ctx.sig.documentNumber}`,
                    bold: true,
                    size: 16,
                    color: '047857',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Document Metadata Table
  const metadataTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: STANDARD_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          makeWordCell('Nomor Dokumen Resmi', { bold: true, fill: 'ECFDF5', color: '065F46', widthPct: 26 }),
          makeWordCell(ctx.sig.documentNumber, { bold: true, widthPct: 24, font: 'Courier New' }),
          makeWordCell('Mode & Periode', { bold: true, fill: 'ECFDF5', color: '065F46', widthPct: 22 }),
          makeWordCell(`${ctx.periodModeLabel} · ${exportOptions.periodLabel}`, { widthPct: 28 }),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Cakupan Wilayah', { bold: true, fill: 'ECFDF5', color: '065F46' }),
          makeWordCell(`${ctx.scopeLabel} (${ctx.sortedBranches.length} Unit)`),
          makeWordCell('Rentang Tanggal', { bold: true, fill: 'ECFDF5', color: '065F46' }),
          makeWordCell(`${exportOptions.startDate} s.d. ${exportOptions.endDate} (${exportOptions.daysCount} hari)`),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Waktu Penerbitan', { bold: true, fill: 'ECFDF5', color: '065F46' }),
          makeWordCell(`${ctx.dateTimeID} WIB`),
          makeWordCell('Verifikasi Integritas', { bold: true, fill: 'ECFDF5', color: '065F46' }),
          makeWordCell(`TTE SHA-256: ${ctx.signatureHash.slice(0, 20)}...`, { font: 'Courier New', fontSizeHalfPt: 16 }),
        ],
      }),
    ],
  });

  // KPI Summary Table
  const kpiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: STANDARD_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeWordCell('Indikator Kinerja Utama (KPI Agregat)', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 50 }),
          makeWordCell('Capaian Terukur', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 25 }),
          makeWordCell('Keterangan / Standar', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 25 }),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Total Anggota Terverifikasi NBM', { bold: true }),
          makeWordCell(`${ctx.totalMembers.toLocaleString('id-ID')} jiwa`, { bold: true, align: AlignmentType.RIGHT }),
          makeWordCell('Database SIMA Pusat'),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Total Kegiatan Aktif Berjalan', { bold: true, fill: 'F8FAFC' }),
          makeWordCell(`${ctx.totalActivities.toLocaleString('id-ID')} kegiatan`, { bold: true, fill: 'F8FAFC', align: AlignmentType.RIGHT }),
          makeWordCell('Kajian, Sosial & MDMC', { fill: 'F8FAFC' }),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Total Realisasi ZISWAF LAZISMU', { bold: true }),
          makeWordCell(formatRupiahFull(ctx.totalZakat), { bold: true, color: '047857', align: AlignmentType.RIGHT }),
          makeWordCell('Akuntabilitas Terverifikasi'),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Rerata Indeks Keunggulan & Kehadiran', { bold: true, fill: 'F8FAFC' }),
          makeWordCell(`${ctx.avgScore} / 100 (${ctx.avgAttendance}%)`, { bold: true, fill: 'F8FAFC', align: AlignmentType.RIGHT }),
          makeWordCell(Number(ctx.avgScore) >= 92 ? 'Status Sangat Unggul' : 'Status Unggul', { fill: 'F8FAFC' }),
        ],
      }),
      new TableRow({
        children: [
          makeWordCell('Indeks Islamicity Kaffah × SDGs', { bold: true }),
          makeWordCell(`${ctx.kaffahChapter.islamicityKaffahIndex.toFixed(1)} / 100`, { bold: true, color: '047857', align: AlignmentType.RIGHT }),
          makeWordCell(ctx.kaffahChapter.governanceTierLabel),
        ],
      }),
    ],
  });

  // Branch Detail Performance Table
  const branchTableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        makeWordCell('No', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.CENTER, widthPct: 5 }),
        makeWordCell('Cabang / Wilayah', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 24 }),
        makeWordCell('Anggota', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 12 }),
        makeWordCell('Giat', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 8 }),
        makeWordCell('Realisasi ZISWAF', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 16 }),
        makeWordCell('Hadir', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 9 }),
        makeWordCell('Skor', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 8 }),
        makeWordCell('SDG Dominan & Status', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 18 }),
      ],
    }),
    ...ctx.sortedBranches.map((b, idx) => {
      const sdgRow = rowById.get(b.id);
      const fill = idx % 2 === 1 ? 'F8FAFC' : undefined;
      return new TableRow({
        children: [
          makeWordCell(String(idx + 1), { fill, align: AlignmentType.CENTER, fontSizeHalfPt: 17 }),
          makeWordCell(`${b.name} (${b.code})`, { bold: true, fill, fontSizeHalfPt: 17 }),
          makeWordCell(b.totalMembers.toLocaleString('id-ID'), { fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
          makeWordCell(String(b.activeActivitiesCount), { fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
          makeWordCell(formatRupiahShort(b.zakatCollectedYTD), { bold: true, color: '047857', fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
          makeWordCell(`${b.attendanceRate}%`, { fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
          makeWordCell(String(b.performanceScore), { bold: true, fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
          makeWordCell(`${b.status} · ${sdgRow ? sdgRow.dominantSdg : '-'}`, { fill, fontSizeHalfPt: 16 }),
        ],
      });
    }),
  ];

  const branchDetailTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: STANDARD_TABLE_BORDERS,
    rows: branchTableRows,
  });

  // Document children assembly
  const docChildren: (Paragraph | Table)[] = [
    kopResmiTable,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 60 },
      children: [
        new TextRun({
          text: 'LAPORAN ANALITIK KINERJA CABANG & WILAYAH NASIONAL',
          bold: true,
          size: 28,
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 200 },
      children: [
        new TextRun({
          text: `Evaluasi Kinerja Organisasi, Realisasi ZISWAF & Keselarasan SDGs · Periode ${exportOptions.periodLabel}`,
          italics: true,
          size: 19,
          color: '475569',
        }),
      ],
    }),
    metadataTable,
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 120 },
      children: [
        new TextRun({
          text: 'I. RINGKASAN EKSEKUTIF & INDIKATOR KINERJA UTAMA (KPI)',
          bold: true,
          size: 22,
          color: '047857',
        }),
      ],
    }),
    kpiTable,
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 120 },
      children: [
        new TextRun({
          text: 'II. DATA RINCIAN KINERJA CABANG & PERINGKAT KEUNGGULAN',
          bold: true,
          size: 22,
          color: '047857',
        }),
      ],
    }),
    branchDetailTable,
  ];

  // Optional Section III: Head-to-Head Comparison
  if (ctx.comparisonRows.length > 0 && comparison?.branchA && comparison?.branchB) {
    docChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 260, after: 120 },
        children: [
          new TextRun({
            text: `III. KOMPARASI KINERJA CABANG (${comparison.branchA.code} VS ${comparison.branchB.code})`,
            bold: true,
            size: 22,
            color: '047857',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: STANDARD_TABLE_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeWordCell('Metrik Perbandingan', { bold: true, fill: '0F172A', color: 'FFFFFF', widthPct: 36 }),
              makeWordCell(comparison.branchA.name, { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 24 }),
              makeWordCell(comparison.branchB.name, { bold: true, fill: '0284C7', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 24 }),
              makeWordCell('Unggul', { bold: true, fill: '0F172A', color: 'FFFFFF', align: AlignmentType.CENTER, widthPct: 16 }),
            ],
          }),
          ...ctx.comparisonRows.map((row, idx) => {
            const fill = idx % 2 === 1 ? 'F8FAFC' : undefined;
            return new TableRow({
              children: [
                makeWordCell(row.label, { bold: true, fill }),
                makeWordCell(row.valA, { fill, align: AlignmentType.RIGHT }),
                makeWordCell(row.valB, { fill, align: AlignmentType.RIGHT }),
                makeWordCell(row.leaderLabel, { bold: true, color: '047857', fill, align: AlignmentType.CENTER }),
              ],
            });
          }),
        ],
      })
    );
  }

  // Optional Section IV: Dedicated SDGs & Islamicity Kaffah Governance Chapter
  if (includeSdgsGovernanceChapter) {
    docChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 60, after: 100 },
        children: [
          new TextRun({
            text: 'BAB KHUSUS: ANALISIS KEBERLANJUTAN SDGs & TATA KELOLA ISLAMICITY KAFFAH',
            bold: true,
            size: 23,
            color: '047857',
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: 140 },
        children: [
          new TextRun({
            text: ctx.kaffahChapter.executiveConclusion,
            size: 19,
            color: '334155',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: STANDARD_TABLE_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeWordCell('Kode', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 10 }),
              makeWordCell('Pilar Tata Kelola Kaffah', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 26 }),
              makeWordCell('SDGs & Maqashid', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 20 }),
              makeWordCell('Skor', { bold: true, fill: '047857', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 10 }),
              makeWordCell('Temuan & Arahan Tata Kelola', { bold: true, fill: '047857', color: 'FFFFFF', widthPct: 34 }),
            ],
          }),
          ...ctx.kaffahChapter.pillars.map((p, idx) => {
            const fill = idx % 2 === 1 ? 'F8FAFC' : undefined;
            return new TableRow({
              children: [
                makeWordCell(p.code, { bold: true, color: '047857', fill, fontSizeHalfPt: 17 }),
                makeWordCell(p.pillarName, { bold: true, fill, fontSizeHalfPt: 17 }),
                makeWordCell(`${p.sdgAlignment} · ${p.maqashidAnchor}`, { fill, fontSizeHalfPt: 16 }),
                makeWordCell(`${p.score.toFixed(1)}`, { bold: true, fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
                makeWordCell(`${p.analyticalFinding} Arahan: ${p.strategicDirective}`, { fill, fontSizeHalfPt: 16 }),
              ],
            });
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: 'Matriks 6 Dimensi Maqashid Syariah × Global SDGs:',
            bold: true,
            size: 20,
            color: '0F172A',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: STANDARD_TABLE_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeWordCell('Dimensi Maqashid Syariah', { bold: true, fill: '065F46', color: 'FFFFFF', widthPct: 30 }),
              makeWordCell('Pemetaan SDGs', { bold: true, fill: '065F46', color: 'FFFFFF', widthPct: 20 }),
              makeWordCell('Capaian Terukur', { bold: true, fill: '065F46', color: 'FFFFFF', widthPct: 28 }),
              makeWordCell('Skor', { bold: true, fill: '065F46', color: 'FFFFFF', align: AlignmentType.RIGHT, widthPct: 10 }),
              makeWordCell('Status', { bold: true, fill: '065F46', color: 'FFFFFF', widthPct: 12 }),
            ],
          }),
          ...ctx.kaffahChapter.summary.dimensions.map((d, idx) => {
            const fill = idx % 2 === 1 ? 'F8FAFC' : undefined;
            return new TableRow({
              children: [
                makeWordCell(d.maqashidTitle, { bold: true, fill, fontSizeHalfPt: 17 }),
                makeWordCell(d.sdgCodes, { fill, fontSizeHalfPt: 17 }),
                makeWordCell(d.measurableMetric, { fill, fontSizeHalfPt: 16 }),
                makeWordCell(d.avgScore.toFixed(1), { bold: true, fill, align: AlignmentType.RIGHT, fontSizeHalfPt: 17 }),
                makeWordCell(d.status, { bold: true, color: '047857', fill, fontSizeHalfPt: 16 }),
              ],
            });
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: 'Prioritas Tindak Lanjut Tata Kelola & Keberlanjutan:',
            bold: true,
            size: 20,
            color: '0F172A',
          }),
        ],
      }),
      ...ctx.kaffahChapter.actionPriorities.map(
        (act, idx) =>
          new Paragraph({
            spacing: { before: 30, after: 40 },
            children: [
              new TextRun({
                text: `${idx + 1}. ${act}`,
                size: 18,
                color: '334155',
              }),
            ],
          })
      )
    );
  }

  // Official Signatory, Digital Signature & Muhammadiyah Stamp Block
  docChildren.push(
    new Paragraph({
      spacing: { before: 260, after: 120 },
      children: [
        new TextRun({
          text: 'PENGESAHAN ADMINISTRATIF, TANDA TANGAN DIGITAL & STEMPEL RESMI',
          bold: true,
          size: 20,
          color: '047857',
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 48, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: 'Mengetahui & Memverifikasi,', size: 18, color: '475569' }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 60 },
                  children: [
                    new TextRun({
                      text: ctx.sig.secondarySignerRole,
                      bold: true,
                      size: 18,
                      color: '0F172A',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new ImageRun({
                      type: 'png',
                      data: ctx.secondarySigPng.bytes,
                      transformation: { width: 135, height: 46 },
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 60 },
                  children: [
                    new TextRun({
                      text: ctx.sig.secondarySignerName,
                      bold: true,
                      underline: {},
                      size: 19,
                      color: '0F172A',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: 'Audit Data & Akuntabilitas SIMA-LAZISMU',
                      size: 16,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 52, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: `${ctx.sig.citySigned}, ${ctx.dateID}`,
                      size: 18,
                      color: '475569',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 60 },
                  children: [
                    new TextRun({
                      text: ctx.sig.signerRole,
                      bold: true,
                      size: 18,
                      color: '0F172A',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new ImageRun({
                      type: 'png',
                      data: ctx.stampPng.bytes,
                      transformation: { width: 74, height: 74 },
                    }),
                    new TextRun({ text: '  ' }),
                    new ImageRun({
                      type: 'png',
                      data: ctx.primarySigPng.bytes,
                      transformation: { width: 130, height: 46 },
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40 },
                  children: [
                    new TextRun({
                      text: ctx.sig.signerName,
                      bold: true,
                      underline: {},
                      size: 19,
                      color: '0F172A',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: `NBM: ${ctx.sig.signerNbm} · TTE Terverifikasi Sah`,
                      bold: true,
                      size: 16,
                      color: '047857',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 140, after: 0 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
      children: [
        new TextRun({
          text: `Sidik Jari Digital (SHA-256): ${ctx.signatureHash} · Dicetak melalui Platform Infrastruktur Cloud Islamicity Muhammadiyah`,
          font: 'Courier New',
          size: 15,
          color: '065F46',
        }),
      ],
    })
  );

  const doc = new Document({
    title: `Laporan Analitik Cabang Muhammadiyah - ${ctx.scopeLabel}`,
    subject: 'Laporan Analitik Kinerja Cabang, SDGs & Maqashid Syariah',
    creator: 'SIMA & LAZISMU Pimpinan Pusat Muhammadiyah',
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              right: 1000,
              bottom: 1000,
              left: 1000,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Pimpinan Pusat Muhammadiyah · ${ctx.sig.documentNumber}`,
                    size: 15,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Dokumen Resmi Persyarikatan Muhammadiyah · Halaman ',
                    size: 15,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 15,
                    color: '047857',
                    bold: true,
                  }),
                  new TextRun({
                    text: ' dari ',
                    size: 15,
                    color: '64748B',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 15,
                    color: '047857',
                    bold: true,
                  }),
                ],
              }),
            ],
          }),
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const filename = `Laporan_Analitik_Cabang_Muhammadiyah_${ctx.provinceSlug}_${ctx.rangeSlug}.docx`;
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Builds self-contained HTML with the official Muhammadiyah Kop Resmi, inline CSS,
 * and embedded PNG graphics compatible with Google Docs upload & rich clipboard paste.
 */
function buildGoogleDocsOfficialHtml(options: BranchSignedPdfOptions): {
  html: string;
  plainText: string;
  ctx: ResolvedDocumentContext;
} {
  const ctx = prepareDocumentContext(options);
  const { exportOptions, comparison, includeSdgsGovernanceChapter = true } = options;
  const rowById = new Map(ctx.kaffahChapter.summary.branchRows.map(r => [r.branch.id, r]));

  const branchRowsHtml = ctx.sortedBranches
    .map((b, idx) => {
      const sdgRow = rowById.get(b.id);
      const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
      return `
        <tr style="background:${bg};">
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">${escapeHtml(b.name)} (${escapeHtml(b.code)})</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${b.totalMembers.toLocaleString('id-ID')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${b.activeActivitiesCount}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;color:#047857;">${escapeHtml(formatRupiahShort(b.zakatCollectedYTD))}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${b.attendanceRate}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${b.performanceScore}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(b.status)} · ${escapeHtml(sdgRow ? sdgRow.dominantSdg : '-')}</td>
        </tr>
      `;
    })
    .join('');

  const comparisonHtml =
    ctx.comparisonRows.length > 0 && comparison?.branchA && comparison?.branchB
      ? `
      <h2 style="color:#047857;font-size:15px;margin:22px 0 8px 0;border-left:4px solid #047857;padding-left:8px;">
        III. KOMPARASI KINERJA CABANG (${escapeHtml(comparison.branchA.code)} VS ${escapeHtml(comparison.branchB.code)})
      </h2>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr>
            <th style="background:#0f172a;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:left;">Metrik Perbandingan</th>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">${escapeHtml(comparison.branchA.name)}</th>
            <th style="background:#0284c7;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">${escapeHtml(comparison.branchB.name)}</th>
            <th style="background:#0f172a;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:center;">Unggul</th>
          </tr>
        </thead>
        <tbody>
          ${ctx.comparisonRows
            .map(
              (r, idx) => `
              <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">${escapeHtml(r.label)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${escapeHtml(r.valA)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${escapeHtml(r.valB)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;font-weight:700;color:#047857;">${escapeHtml(r.leaderLabel)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `
      : '';

  const sdgsChapterHtml = includeSdgsGovernanceChapter
    ? `
      <h2 style="color:#047857;font-size:15px;margin:24px 0 8px 0;border-left:4px solid #047857;padding-left:8px;">
        BAB KHUSUS: ANALISIS KEBERLANJUTAN SDGs & TATA KELOLA ISLAMICITY KAFFAH
      </h2>
      <p style="font-size:12.5px;line-height:1.6;color:#334155;margin:0 0 12px 0;">
        ${escapeHtml(ctx.kaffahChapter.executiveConclusion)}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px;">
        <thead>
          <tr>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Kode</th>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Pilar Tata Kelola Kaffah</th>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">SDGs & Maqashid</th>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Skor</th>
            <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Temuan & Arahan Tata Kelola</th>
          </tr>
        </thead>
        <tbody>
          ${ctx.kaffahChapter.pillars
            .map(
              (p, idx) => `
              <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;color:#047857;">${escapeHtml(p.code)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">${escapeHtml(p.pillarName)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(p.sdgAlignment)} · ${escapeHtml(p.maqashidAnchor)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${p.score.toFixed(1)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(p.analyticalFinding)} <strong>Arahan:</strong> ${escapeHtml(p.strategicDirective)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:12px;">
        <thead>
          <tr>
            <th style="background:#065f46;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Dimensi Maqashid Syariah</th>
            <th style="background:#065f46;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Pemetaan SDGs</th>
            <th style="background:#065f46;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Capaian Terukur</th>
            <th style="background:#065f46;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Skor</th>
            <th style="background:#065f46;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${ctx.kaffahChapter.summary.dimensions
            .map(
              (d, idx) => `
              <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">${escapeHtml(d.maqashidTitle)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(d.sdgCodes)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(d.measurableMetric)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${d.avgScore.toFixed(1)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;color:#047857;">${escapeHtml(d.status)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <p style="font-size:12px;font-weight:700;margin:10px 0 4px 0;color:#0f172a;">Prioritas Tindak Lanjut Tata Kelola &amp; Keberlanjutan:</p>
      <ol style="font-size:12px;color:#334155;margin:0 0 12px 18px;padding:0;line-height:1.55;">
        ${ctx.kaffahChapter.actionPriorities.map(act => `<li>${escapeHtml(act)}</li>`).join('')}
      </ol>
    `
    : '';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Analitik Cabang Muhammadiyah - ${escapeHtml(ctx.scopeLabel)}</title>
</head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;max-width:820px;margin:24px auto;padding:24px 32px;background:#ffffff;">
  <!-- KOP RESMI PERSYARIKATAN MUHAMMADIYAH -->
  <table style="width:100%;border-collapse:collapse;border-bottom:4px double #047857;margin-bottom:18px;">
    <tr>
      <td style="width:88px;padding:4px 12px 12px 4px;vertical-align:middle;text-align:center;">
        <img src="${ctx.emblemPng.dataUrl}" alt="Lambang Muhammadiyah" width="68" height="68" />
      </td>
      <td style="padding:2px 4px 12px 4px;text-align:center;vertical-align:middle;">
        <div style="font-size:18px;color:#047857;font-weight:700;margin-bottom:2px;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
        <div style="font-size:19px;font-weight:800;color:#047857;letter-spacing:0.6px;">PIMPINAN PUSAT MUHAMMADIYAH</div>
        <div style="font-size:12px;font-weight:700;color:#1e293b;margin-top:2px;">SISTEM INFORMASI MANAJEMEN ANGGOTA (SIMA) &amp; LAZISMU NASIONAL</div>
        <div style="font-size:11px;color:#475569;margin-top:3px;">Gedung Dakwah PP Muhammadiyah · Jl. Cik Ditiro 23 Yogyakarta &amp; Jl. Menteng Raya 62 Jakarta Pusat</div>
        <div style="font-size:10.5px;color:#047857;font-weight:700;margin-top:2px;">Laman: www.muhammadiyah.or.id · Surel: sima@muhammadiyah.or.id · No. Dokumen: ${escapeHtml(ctx.sig.documentNumber)}</div>
      </td>
    </tr>
  </table>

  <div style="text-align:center;margin-bottom:16px;">
    <h1 style="font-size:17px;margin:0 0 4px 0;color:#0f172a;">LAPORAN ANALITIK KINERJA CABANG &amp; WILAYAH NASIONAL</h1>
    <div style="font-size:12px;font-style:italic;color:#475569;">Evaluasi Kinerja Organisasi, Realisasi ZISWAF &amp; Keselarasan SDGs · Periode ${escapeHtml(exportOptions.periodLabel)}</div>
  </div>

  <!-- METADATA PELAPORAN -->
  <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:18px;">
    <tr>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;width:24%;">Nomor Dokumen Resmi</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:monospace;font-weight:700;width:26%;">${escapeHtml(ctx.sig.documentNumber)}</td>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;width:22%;">Mode &amp; Periode</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;width:28%;">${escapeHtml(ctx.periodModeLabel)} · ${escapeHtml(exportOptions.periodLabel)}</td>
    </tr>
    <tr>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;">Cakupan Wilayah</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(ctx.scopeLabel)} (${ctx.sortedBranches.length} Unit)</td>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;">Rentang Tanggal</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(exportOptions.startDate)} s.d. ${escapeHtml(exportOptions.endDate)} (${exportOptions.daysCount} hari)</td>
    </tr>
    <tr>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;">Waktu Penerbitan</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(ctx.dateTimeID)} WIB</td>
      <td style="border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;padding:6px 8px;">Verifikasi TTE SHA-256</td>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:monospace;font-size:10.5px;">${escapeHtml(ctx.signatureHash.slice(0, 22))}...</td>
    </tr>
  </table>

  <h2 style="color:#047857;font-size:15px;margin:18px 0 8px 0;border-left:4px solid #047857;padding-left:8px;">
    I. RINGKASAN EKSEKUTIF &amp; INDIKATOR KINERJA UTAMA (KPI)
  </h2>
  <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;">
    <thead>
      <tr>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:left;">Indikator Kinerja Utama</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">Capaian Terukur</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:7px 8px;text-align:left;">Keterangan / Standar</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">Total Anggota Terverifikasi NBM</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${ctx.totalMembers.toLocaleString('id-ID')} jiwa</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;">Database SIMA Pusat</td>
      </tr>
      <tr style="background:#f8fafc;">
        <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">Total Kegiatan Aktif Berjalan</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${ctx.totalActivities.toLocaleString('id-ID')} kegiatan</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;">Kajian, Sosial &amp; MDMC</td>
      </tr>
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">Total Realisasi ZISWAF LAZISMU</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;color:#047857;">${escapeHtml(formatRupiahFull(ctx.totalZakat))}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;">Akuntabilitas Terverifikasi</td>
      </tr>
      <tr style="background:#f8fafc;">
        <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">Rerata Indeks Keunggulan &amp; Kehadiran</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;">${ctx.avgScore} / 100 (${ctx.avgAttendance}%)</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;">${Number(ctx.avgScore) >= 92 ? 'Status Sangat Unggul' : 'Status Unggul'}</td>
      </tr>
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">Indeks Islamicity Kaffah × SDGs</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:700;color:#047857;">${ctx.kaffahChapter.islamicityKaffahIndex.toFixed(1)} / 100</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(ctx.kaffahChapter.governanceTierLabel)}</td>
      </tr>
    </tbody>
  </table>

  <h2 style="color:#047857;font-size:15px;margin:18px 0 8px 0;border-left:4px solid #047857;padding-left:8px;">
    II. DATA RINCIAN KINERJA CABANG &amp; PERINGKAT KEUNGGULAN
  </h2>
  <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:18px;">
    <thead>
      <tr>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">No</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Cabang / Wilayah</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Anggota</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Giat</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Realisasi ZISWAF</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Hadir</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">Skor</th>
        <th style="background:#047857;color:#ffffff;border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">SDG Dominan &amp; Status</th>
      </tr>
    </thead>
    <tbody>
      ${branchRowsHtml}
    </tbody>
  </table>

  ${comparisonHtml}
  ${sdgsChapterHtml}

  <!-- PENGESAHAN, TANDA TANGAN DIGITAL & STEMPEL -->
  <table style="width:100%;border-collapse:collapse;margin-top:26px;">
    <tr>
      <td style="width:48%;text-align:center;vertical-align:top;padding:8px;">
        <div style="font-size:11.5px;color:#475569;">Mengetahui &amp; Memverifikasi,</div>
        <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-bottom:8px;">${escapeHtml(ctx.sig.secondarySignerRole)}</div>
        <img src="${ctx.secondarySigPng.dataUrl}" alt="Tanda tangan pemeriksa" width="135" height="46" />
        <div style="font-size:12px;font-weight:700;text-decoration:underline;margin-top:6px;">${escapeHtml(ctx.sig.secondarySignerName)}</div>
        <div style="font-size:10.5px;color:#64748b;">Audit Data &amp; Akuntabilitas SIMA-LAZISMU</div>
      </td>
      <td style="width:52%;text-align:center;vertical-align:top;padding:8px;">
        <div style="font-size:11.5px;color:#475569;">${escapeHtml(ctx.sig.citySigned)}, ${escapeHtml(ctx.dateID)}</div>
        <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-bottom:8px;">${escapeHtml(ctx.sig.signerRole)}</div>
        <div>
          <img src="${ctx.stampPng.dataUrl}" alt="Stempel Resmi Muhammadiyah" width="74" height="74" style="vertical-align:middle;margin-right:6px;" />
          <img src="${ctx.primarySigPng.dataUrl}" alt="Tanda tangan digital pengesah" width="130" height="46" style="vertical-align:middle;" />
        </div>
        <div style="font-size:12px;font-weight:700;text-decoration:underline;margin-top:4px;">${escapeHtml(ctx.sig.signerName)}</div>
        <div style="font-size:10.5px;font-weight:700;color:#047857;">NBM: ${escapeHtml(ctx.sig.signerNbm)} · TTE Terverifikasi Sah</div>
      </td>
    </tr>
  </table>

  <div style="margin-top:16px;padding:8px 12px;background:#ecfdf5;border:1px solid #a7f3d0;font-family:monospace;font-size:10.5px;color:#065f46;">
    Sidik Jari Digital (SHA-256): ${escapeHtml(ctx.signatureHash)} · Dokumen Resmi Persyarikatan Muhammadiyah
  </div>
</body>
</html>`;

  const plainText = [
    'PIMPINAN PUSAT MUHAMMADIYAH',
    'SISTEM INFORMASI MANAJEMEN ANGGOTA (SIMA) & LAZISMU NASIONAL',
    'Gedung Dakwah PP Muhammadiyah · Jl. Cik Ditiro 23 Yogyakarta & Jl. Menteng Raya 62 Jakarta Pusat',
    `Nomor Dokumen: ${ctx.sig.documentNumber}`,
    '========================================================================',
    'LAPORAN ANALITIK KINERJA CABANG & WILAYAH NASIONAL',
    `Periode: ${exportOptions.periodLabel} (${exportOptions.startDate} s.d. ${exportOptions.endDate})`,
    `Cakupan: ${ctx.scopeLabel} (${ctx.sortedBranches.length} Unit)`,
    '',
    'I. RINGKASAN EKSEKUTIF:',
    `- Total Anggota NBM: ${ctx.totalMembers.toLocaleString('id-ID')} jiwa`,
    `- Total Kegiatan Aktif: ${ctx.totalActivities.toLocaleString('id-ID')} kegiatan`,
    `- Total Realisasi ZISWAF: ${formatRupiahFull(ctx.totalZakat)}`,
    `- Rerata Indeks Keunggulan: ${ctx.avgScore} / 100 (Kehadiran ${ctx.avgAttendance}%)`,
    `- Indeks Islamicity Kaffah × SDGs: ${ctx.kaffahChapter.islamicityKaffahIndex.toFixed(1)} / 100`,
    '',
    'II. DATA RINCIAN CABANG:',
    ...ctx.sortedBranches.map(
      (b, i) =>
        `${i + 1}. ${b.name} (${b.code}) | Anggota: ${b.totalMembers.toLocaleString('id-ID')} | Giat: ${b.activeActivitiesCount} | ZISWAF: ${formatRupiahShort(b.zakatCollectedYTD)} | Skor: ${b.performanceScore} (${b.status})`
    ),
    '',
    `Disahkan di ${ctx.sig.citySigned}, ${ctx.dateID} oleh ${ctx.sig.signerName} (NBM: ${ctx.sig.signerNbm})`,
    `SHA-256 E-Sign: ${ctx.signatureHash}`,
  ].join('\n');

  return { html, plainText, ctx };
}

/**
 * Downloads a self-contained HTML document styled with the official Muhammadiyah letterhead,
 * ready to open directly in Google Docs ("File -> Open -> Upload" or Google Drive -> "Open with Google Docs").
 */
export function exportBranchAnalyticsToGoogleDocsHTML(
  options: BranchSignedPdfOptions
): string {
  const { html, ctx } = buildGoogleDocsOfficialHtml(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const filename = `Google_Docs_Laporan_Cabang_Muhammadiyah_${ctx.provinceSlug}_${ctx.rangeSlug}.html`;
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Copies the formatted official Muhammadiyah letterhead document (rich text HTML + plain text fallback)
 * to the clipboard so users can paste directly into Google Docs (Ctrl+V / Cmd+V).
 */
export async function copyBranchAnalyticsToGoogleDocsClipboard(
  options: BranchSignedPdfOptions
): Promise<void> {
  const { html, plainText } = buildGoogleDocsOfficialHtml(options);
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const htmlBlob = new Blob([html], { type: 'text/html' });
    const textBlob = new Blob([plainText], { type: 'text/plain' });
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob,
      }),
    ]);
  } else if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(plainText);
  }
}
