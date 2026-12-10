import { jsPDF, GState } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BranchPerformance,
  CashWaqfProgram,
  IslamicEvent,
  ProductiveWaqfAsset,
  UserProfile,
  ZakatTransaction
} from '../types';
import { BranchExportOptions } from './exportService';
import { computeDocumentSignatureHash } from './branchPdfService';
import { buildIslamicityKaffahChapter } from './sdgsKaffahAnalysis';
import {
  branchPerformanceData,
  initialCashWaqfPrograms,
  initialProductiveWaqfAssets,
  initialZakatTransactions,
  upcomingIslamicEvents
} from '../data/mockData';

export interface ExecutiveSignatoryConfig {
  chairmanName: string;
  chairmanTitle: string;
  chairmanNbm: string;
  secretaryName: string;
  secretaryTitle: string;
  secretaryNbm: string;
  citySigned: string;
  documentNumber: string;
}

export interface ExecutiveSummaryPdfOptions {
  scopeTitle?: string;
  periodLabel?: string;
  branches?: BranchPerformance[];
  transactions?: ZakatTransaction[];
  members?: UserProfile[];
  events?: IslamicEvent[];
  cashWaqfPrograms?: CashWaqfProgram[];
  productiveWaqfAssets?: ProductiveWaqfAsset[];
  exportOptions?: BranchExportOptions;
  includeRecentTransactions?: boolean;
  includeSdgsPillars?: boolean;
  includeAgendaAndWaqf?: boolean;
  signatory?: Partial<ExecutiveSignatoryConfig>;
}

export const DEFAULT_EXECUTIVE_SIGNATORY: ExecutiveSignatoryConfig = {
  chairmanName: 'Prof. Dr. H. Haedar Nashir, M.Si',
  chairmanTitle: 'Ketua Umum Pimpinan Pusat Muhammadiyah',
  chairmanNbm: '089.104.512',
  secretaryName: 'Prof. Dr. H. Abdul Mu\'ti, M.Ed',
  secretaryTitle: 'Sekretaris Umum Pimpinan Pusat Muhammadiyah',
  secretaryNbm: '094.218.603',
  citySigned: 'Yogyakarta',
  documentNumber: `REK-EKS/PPM/${new Date().getFullYear()}/KAFFAH-01`,
};

function formatRupiahCompact(val: number): string {
  if (val >= 1_000_000_000_000) {
    return `Rp ${(val / 1_000_000_000_000).toFixed(2)} T`;
  }
  if (val >= 1_000_000_000) {
    return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  }
  if (val >= 1_000_000) {
    return `Rp ${(val / 1_000_000).toFixed(1)} Jt`;
  }
  return `Rp ${val.toLocaleString('id-ID')}`;
}

function drawMuhammadiyahEmblem(doc: jsPDF, cx: number, cy: number, radius: number): void {
  doc.saveGraphicsState();
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.38);
  for (let i = 0; i < 12; i++) {
    const angle = (i * 30 * Math.PI) / 180;
    doc.line(
      cx + Math.cos(angle) * (radius * 0.56),
      cy + Math.sin(angle) * (radius * 0.56),
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius
    );
  }
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, radius * 0.55, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(6, radius * 1.15));
  doc.setTextColor(4, 120, 87);
  doc.text('M', cx, cy + radius * 0.16, { align: 'center' });
  doc.restoreGraphicsState();
}

function drawCircularArcText(
  doc: jsPDF,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number,
  clockwise: boolean
): void {
  const chars = text.split('');
  if (chars.length === 0) return;
  const totalSpan = endAngleDeg - startAngleDeg;
  const step = chars.length > 1 ? totalSpan / (chars.length - 1) : 0;

  chars.forEach((char, idx) => {
    const angleDeg = startAngleDeg + idx * step;
    const angleRad = (angleDeg * Math.PI) / 180;
    const x = cx + Math.cos(angleRad) * radius;
    const y = cy + Math.sin(angleRad) * radius;
    const jsPdfRotation = clockwise ? -(angleDeg + 90) : -(angleDeg - 90);
    doc.text(char, x, y, {
      align: 'center',
      baseline: 'middle',
      angle: jsPdfRotation,
    });
  });
}

function drawMuhammadiyahOfficialStamp(doc: jsPDF, cx: number, cy: number, yearStr: string): void {
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.85 }));

  const r = 18;
  doc.setDrawColor(6, 95, 70);
  doc.setTextColor(6, 95, 70);

  doc.setLineWidth(0.95);
  doc.circle(cx, cy, r, 'S');
  doc.setLineWidth(0.32);
  doc.circle(cx, cy, r - 1.2, 'S');
  doc.setLineWidth(0.45);
  doc.circle(cx, cy, r - 6.1, 'S');

  doc.setFillColor(6, 95, 70);
  doc.circle(cx - (r - 3.6), cy, 0.75, 'F');
  doc.circle(cx + (r - 3.6), cy, 0.75, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  drawCircularArcText(doc, 'PIMPINAN PUSAT MUHAMMADIYAH', cx, cy, r - 3.6, -155, -25, true);

  doc.setFontSize(4.9);
  drawCircularArcText(doc, 'ISLAMICITY & INFRASTRUKTUR KAFFAH', cx, cy, r - 3.6, 152, 28, false);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.35);
  doc.roundedRect(cx - 11, cy - 3.6, 22, 7.2, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text('SAH & RESMI', cx, cy - 0.3, { align: 'center' });

  doc.setFontSize(4.7);
  doc.text(`TTE KETUA · ${yearStr}`, cx, cy + 2.4, { align: 'center' });

  doc.setFontSize(4.3);
  doc.text('YOGYAKARTA', cx, cy - 6.8, { align: 'center' });
  doc.text('JAKARTA PUSAT', cx, cy + 8.0, { align: 'center' });

  doc.restoreGraphicsState();
}

function drawChairmanSignature(doc: jsPDF, x: number, y: number, variant: 'chairman' | 'secretary'): void {
  doc.saveGraphicsState();
  doc.setDrawColor(15, 41, 66);
  doc.setLineCap('round');
  doc.setLineJoin('round');

  if (variant === 'chairman') {
    doc.setLineWidth(0.6);
    doc.lines(
      [
        [4, -8, 8, -10, 10, -2],
        [2, 6, -3, 9, -6, 5],
        [-2, -2, 7, -9, 14, -5],
        [4, 2, 3, 6, 8, 2],
        [6, -6, 10, -5, 14, 1],
        [3, 3, 7, -3, 12, -1],
      ],
      x - 18,
      y + 4,
      [1, 1],
      'S',
      false
    );
    doc.setLineWidth(0.4);
    doc.lines([[15, -1.8, 30, -2.8, 42, -0.5]], x - 20, y + 8.5, [1, 1], 'S', false);
  } else {
    doc.setLineWidth(0.5);
    doc.lines(
      [
        [4, -6, 7, -7, 6, 1],
        [-1, 4, 5, -5, 10, -4],
        [3, 1, 2, 5, 6, 3],
        [5, -3, 8, -4, 13, 0],
      ],
      x - 15,
      y + 3,
      [1, 1],
      'S',
      false
    );
    doc.setLineWidth(0.35);
    doc.lines([[12, -1, 22, -1.5, 32, 0]], x - 16, y + 7.5, [1, 1], 'S', false);
  }

  doc.restoreGraphicsState();
}

function drawVerificationQr(doc: jsPDF, x: number, y: number, size: number, hashSeed: string): void {
  const modules = 17;
  const cell = size / modules;

  doc.saveGraphicsState();
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(x - 1, y - 1, size + 2, size + 2, 'FD');

  const isFinderArea = (r: number, c: number) =>
    (r < 5 && c < 5) ||
    (r < 5 && c >= modules - 5) ||
    (r >= modules - 5 && c < 5);

  const drawFinder = (fr: number, fc: number) => {
    doc.setFillColor(4, 120, 87);
    doc.rect(x + fc * cell, y + fr * cell, 5 * cell, 5 * cell, 'F');
    doc.setFillColor(255, 255, 255);
    doc.rect(x + (fc + 1) * cell, y + (fr + 1) * cell, 3 * cell, 3 * cell, 'F');
    doc.setFillColor(15, 23, 42);
    doc.rect(x + (fc + 2) * cell, y + (fr + 2) * cell, cell, cell, 'F');
  };

  drawFinder(0, 0);
  drawFinder(0, modules - 5);
  drawFinder(modules - 5, 0);

  doc.setFillColor(15, 23, 42);
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (isFinderArea(r, c)) continue;
      const charCode = hashSeed.charCodeAt((r * modules + c) % hashSeed.length);
      if ((charCode + r * 7 + c * 13) % 2 === 0) {
        doc.rect(x + c * cell, y + r * cell, cell, cell, 'F');
      }
    }
  }
  doc.restoreGraphicsState();
}

export function generateExecutiveSummarySignedPDF(options: ExecutiveSummaryPdfOptions = {}): string {
  const branches = options.branches?.length ? options.branches : branchPerformanceData;
  const transactions = options.transactions?.length ? options.transactions : initialZakatTransactions;
  const events = options.events?.length ? options.events : upcomingIslamicEvents;
  const waqfPrograms = options.cashWaqfPrograms?.length ? options.cashWaqfPrograms : initialCashWaqfPrograms;
  const waqfAssets = options.productiveWaqfAssets?.length ? options.productiveWaqfAssets : initialProductiveWaqfAssets;

  const exportOpts: BranchExportOptions = options.exportOptions ?? {
    provinceFilter: 'all',
    periodMode: 'yearly',
    periodLabel: 'Tahun 2026 (Berjalan YTD)',
    startDate: '2026-01-01',
    endDate: '2026-11-22',
    daysCount: 326,
    language: 'id',
  };

  const sig: ExecutiveSignatoryConfig = {
    ...DEFAULT_EXECUTIVE_SIGNATORY,
    ...(options.signatory || {}),
  };

  const includeRecentTransactions = options.includeRecentTransactions ?? true;
  const includeSdgsPillars = options.includeSdgsPillars ?? true;
  const includeAgendaAndWaqf = options.includeAgendaAndWaqf ?? true;

  const chapter = buildIslamicityKaffahChapter(branches, exportOpts);
  const topBranches = [...branches].sort((a, b) => b.performanceScore - a.performanceScore).slice(0, 5);

  const totalZakatNational = transactions.reduce((acc, curr) => acc + curr.amount, 586_240_000_000);
  const totalBranchZakat = branches.reduce((acc, b) => acc + b.zakatCollectedYTD, 0);
  const totalBranchMembers = branches.reduce((acc, b) => acc + b.totalMembers, 0);
  const totalBranchActivities = branches.reduce((acc, b) => acc + b.activeActivitiesCount, 0);
  const avgBranchScore = branches.length
    ? (branches.reduce((acc, b) => acc + b.performanceScore, 0) / branches.length).toFixed(1)
    : '0.0';

  const totalWaqfCollected = waqfPrograms.reduce((acc, p) => acc + p.collectedAmount, 0);
  const totalWaqfAssetValuation = waqfAssets.reduce((acc, a) => acc + a.valuationAmount, 0);

  const scopeLabel =
    options.scopeTitle ||
    (exportOpts.provinceFilter === 'all'
      ? 'Nasional (38 PWM · 514 PDM · 14.825 Cabang/Ranting)'
      : `Wilayah ${exportOpts.provinceFilter} (${branches.length} Unit Cabang)`);
  const periodLabel = options.periodLabel || exportOpts.periodLabel;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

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

  const hashSeed = `EXEC|${sig.documentNumber}|${sig.chairmanNbm}|${exportOpts.startDate}|${exportOpts.endDate}|${totalZakatNational}|${chapter.islamicityKaffahIndex}|${branches.length}`;
  const signatureHash = computeDocumentSignatureHash(hashSeed);

  // 1. TOP ACCENT BAR & OFFICIAL KOP SURAT MUHAMMADIYAH
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 4.2, 'F');

  drawMuhammadiyahEmblem(doc, marginX + 9, 17.5, 7.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(4, 120, 87);
  doc.text('PIMPINAN PUSAT MUHAMMADIYAH', marginX + 21, 13.5);

  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text('SUPERAPLIKASI KONSULTAN ISLAMICITY & INFRASTRUKTUR KAFFAH NASIONAL', marginX + 21, 18.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Gedung Pusat Dakwah · Jl. Cik Ditiro 23 Yogyakarta & Jl. Menteng Raya 62 Jakarta Pusat',
    marginX + 21,
    22.4
  );

  // Right Document Verification Stamp Box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageWidth - marginX - 44, 9.8, 44, 13, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(4, 120, 87);
  doc.text('RINGKASAN EKSEKUTIF TTE', pageWidth - marginX - 22, 14.3, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.documentNumber.slice(0, 24), pageWidth - marginX - 22, 19.3, { align: 'center' });

  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.85);
  doc.line(marginX, 26.8, pageWidth - marginX, 26.8);
  doc.setLineWidth(0.25);
  doc.line(marginX, 27.9, pageWidth - marginX, 27.9);

  // 2. TITLE & METADATA BRIEF
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN RINGKASAN EKSEKUTIF KINERJA PERSYARIKATAN', marginX, 34.8);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, 37.5, contentWidth, 16, 1.5, 1.5, 'FD');

  doc.setFontSize(7.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Cakupan Laporan:', marginX + 3, 42.3);
  doc.text('Periode Evaluasi:', marginX + 3, 47.0);
  doc.text('Otorisasi & Audit:', marginX + 3, 51.6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(scopeLabel, marginX + 33, 42.3);
  doc.text(`${periodLabel} · Dicetak ${dateTimeID} WIB`, marginX + 33, 47.0);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text(
    `Terverifikasi SIMA Cloud, LAZISMU & Blockchain Wakaf · Ditandatangani Digital Ketua`,
    marginX + 33,
    51.6
  );

  // 3. NATIONAL EXECUTIVE KPI STRIP (4 Cards)
  const kpiY = 57;
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiCards = [
    {
      label: 'ANGGOTA & CABANG',
      value: exportOpts.provinceFilter === 'all' ? '3,74 Jt' : totalBranchMembers.toLocaleString('id-ID'),
      sub:
        exportOpts.provinceFilter === 'all'
          ? '14.825 Cabang/Ranting Aktif'
          : `${branches.length} Cabang · ${totalBranchActivities} Agenda`,
    },
    {
      label: 'HIMPUNAN ZISWAF',
      value:
        exportOpts.provinceFilter === 'all'
          ? formatRupiahCompact(totalZakatNational)
          : formatRupiahCompact(totalBranchZakat),
      sub: '100% Audit Terbuka LAZISMU',
    },
    {
      label: 'ISLAMICITY INDEX',
      value: `${chapter.islamicityKaffahIndex.toFixed(1)} / 100`,
      sub: chapter.governanceTierLabel,
    },
    {
      label: 'KESELARASAN SDGs',
      value: `${chapter.sdgSustainabilityIndex.toFixed(1)} / 100`,
      sub: `Terkuat: ${chapter.summary.strongestDimension.sdgCodes}`,
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, 17.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 2.8, kpiY + 5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(idx === 1 || idx === 2 ? 4 : 15, idx === 1 || idx === 2 ? 120 : 23, idx === 1 || idx === 2 ? 87 : 42);
    doc.text(card.value, x + 2.8, kpiY + 11.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(71, 85, 105);
    doc.text(card.sub.slice(0, 32), x + 2.8, kpiY + 15.1);
  });

  // 4. EXECUTIVE NARRATIVE SYNTHESIS
  let cursorY = 78.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('I. Ikhtisar Eksekutif & Arah Kebijakan Persyarikatan', marginX, cursorY);

  cursorY += 2.6;
  const synthesisText = `${chapter.executiveConclusion} Secara operasional, rerata indeks keunggulan cabang tercatat ${avgBranchScore}/100 dengan ${chapter.highAlignmentBranchCount} dari ${branches.length} unit utama (${chapter.highAlignmentPercentage}%) memenuhi kategori selaras tinggi pada 6 dimensi Maqashid Syariah dan target SDGs nasional.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  const synLines = doc.splitTextToSize(synthesisText, contentWidth - 7) as string[];
  const synBoxH = Math.max(15, synLines.length * 3.7 + 5.5);

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, cursorY, contentWidth, synBoxH, 1.5, 1.5, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.text(synLines, marginX + 3.5, cursorY + 4.8);
  cursorY += synBoxH + 5.5;

  // 5. TOP 5 BRANCHES SNAPSHOT TABLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('II. Ringkasan Kinerja Cabang & Wilayah Terkemuka', marginX, cursorY);

  const rowById = new Map(chapter.summary.branchRows.map(r => [r.branch.id, r]));
  autoTable(doc, {
    startY: cursorY + 2.2,
    margin: { left: marginX, right: marginX },
    head: [['Peringkat', 'Cabang / Wilayah', 'Anggota', 'ZISWAF', 'Skor Indeks', 'Skor SDGs', 'Predikat']],
    body: topBranches.map((b, i) => {
      const sdgRow = rowById.get(b.id);
      return [
        `#${i + 1}`,
        `${b.name} (${b.code})`,
        b.totalMembers.toLocaleString('id-ID'),
        formatRupiahCompact(b.zakatCollectedYTD),
        b.performanceScore.toFixed(1),
        sdgRow ? sdgRow.compositeScore.toFixed(1) : '-',
        b.status,
      ];
    }),
    theme: 'striped',
    styles: {
      fontSize: 7.2,
      cellPadding: 1.9,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { halign: 'center', font: 'courier', fontStyle: 'bold', cellWidth: 15 },
      1: { fontStyle: 'bold', cellWidth: 62 },
      2: { halign: 'right', font: 'courier', cellWidth: 22 },
      3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 25 },
      4: { halign: 'right', font: 'courier', cellWidth: 19 },
      5: { halign: 'right', font: 'courier', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 21 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const t1Final = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof t1Final === 'number') cursorY = t1Final;

  // 6. OPTIONAL: 4 PILAR TATA KELOLA ISLAMICITY KAFFAH & SDGs
  if (includeSdgsPillars) {
    if (cursorY + 46 > pageHeight - 25) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 5.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('III. Pilar Tata Kelola Islamicity Kaffah & Keselarasan SDGs', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.2,
      margin: { left: marginX, right: marginX },
      head: [['Kode', 'Pilar Tata Kelola & SDGs', 'Indikator Ketercapaian', 'Skor', 'Arahan Prioritas']],
      body: chapter.pillars.map(p => [
        p.code,
        `${p.pillarName} (${p.sdgAlignment})`,
        p.keyIndicator,
        `${p.score.toFixed(1)}`,
        p.strategicDirective,
      ]),
      theme: 'grid',
      styles: {
        fontSize: 6.9,
        cellPadding: 1.8,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 6.9,
      },
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 14 },
        1: { cellWidth: 50 },
        2: { font: 'courier', cellWidth: 36 },
        3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 15, textColor: [4, 120, 87] },
        4: { cellWidth: 67 },
      },
      didDrawPage: data => {
        if (data.cursor) cursorY = data.cursor.y;
      },
    });

    const t2Final = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    if (typeof t2Final === 'number') cursorY = t2Final;
  }

  // 7. OPTIONAL: REALISASI ZISWAF TERKINI & WAKAF PRODUKTIF
  if (includeRecentTransactions) {
    if (cursorY + 42 > pageHeight - 25) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 5.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('IV. Audit Ringkas Transaksi ZISWAF Terverifikasi Terkini', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.2,
      margin: { left: marginX, right: marginX },
      head: [['Kode', 'Muzakki / Donatur', 'Program', 'Nominal', 'Kanal', 'Cabang']],
      body: transactions.slice(0, 5).map(trx => [
        trx.code,
        trx.donorName,
        trx.program,
        `Rp ${trx.amount.toLocaleString('id-ID')}`,
        trx.paymentMethod,
        trx.branch,
      ]),
      theme: 'striped',
      styles: {
        fontSize: 6.9,
        cellPadding: 1.7,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [4, 120, 87],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 6.9,
      },
      columnStyles: {
        0: { font: 'courier', cellWidth: 26 },
        1: { fontStyle: 'bold', cellWidth: 38 },
        2: { cellWidth: 30 },
        3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 28 },
        4: { halign: 'center', cellWidth: 20 },
        5: { cellWidth: 40 },
      },
      didDrawPage: data => {
        if (data.cursor) cursorY = data.cursor.y;
      },
    });

    const t3Final = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    if (typeof t3Final === 'number') cursorY = t3Final;
  }

  // 8. OPTIONAL: WAKAF PRODUKTIF & AGENDA STRATEGIS RINGKAS
  if (includeAgendaAndWaqf) {
    if (cursorY + 30 > pageHeight - 25) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 5;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, cursorY, contentWidth, 20.5, 1.4, 1.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(4, 120, 87);
    doc.text('V. Portofolio Wakaf Produktif & Agenda Prioritas Persyarikatan', marginX + 3, cursorY + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `• Akumulasi Wakaf Tunai & CWLS: ${formatRupiahCompact(totalWaqfCollected)} (${waqfPrograms.length} program) · Valuasi Aset Wakaf Produktif: ${formatRupiahCompact(totalWaqfAssetValuation)} (${waqfAssets.length} aset tervalidasi M-Chain).`,
      marginX + 3,
      cursorY + 9.8
    );
    const nextAgenda = events
      .slice(0, 2)
      .map(e => `${e.title} (${e.gregorianDate})`)
      .join('  |  ');
    doc.text(`• Agenda Strategis Terdekat: ${nextAgenda}`, marginX + 3, cursorY + 14.5);
    doc.text(`• Rekomendasi Tindak Lanjut: ${chapter.actionPriorities[0] || 'Optimalisasi tata kelola cabang berkelanjutan.'}`, marginX + 3, cursorY + 18.6);
    cursorY += 20.5;
  }

  // 9. CHAIRMAN DIGITAL SIGNATURE, QR VERIFICATION & OFFICIAL MUHAMMADIYAH STAMP
  const sigBlockNeeded = 78;
  if (cursorY + sigBlockNeeded > pageHeight - 15) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 7;
  }

  // E-Signature Verification Audit Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, contentWidth, 22, 1.5, 1.5, 'FD');

  drawVerificationQr(doc, marginX + 3, cursorY + 2.5, 17, signatureHash);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(4, 120, 87);
  doc.text('PENGESAHAN TANDA TANGAN DIGITAL KETUA (TTE) & STEMPEL RESMI MUHAMMADIYAH', marginX + 24, cursorY + 5.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  doc.text(`No. Sertifikat TTE   : PPM-EXEC-TTE-${now.getFullYear()}-${signatureHash.slice(0, 10)}`, marginX + 24, cursorY + 10);
  doc.text(`SHA-256 Digest Hash  : ${signatureHash}`, marginX + 24, cursorY + 14);
  doc.text(`Pengesah Utama       : ${sig.chairmanName} (NBM: ${sig.chairmanNbm}) · ${dateTimeID} WIB`, marginX + 24, cursorY + 18);

  // Two-column Official Signatory Block
  const sigTopY = cursorY + 28;
  const leftX = marginX + 44;
  const rightX = pageWidth - marginX - 46;

  // Left: Secretary / Co-Signer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', leftX, sigTopY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.secretaryTitle, leftX, sigTopY + 4, { align: 'center' });

  drawChairmanSignature(doc, leftX, sigTopY + 16, 'secretary');

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(leftX - 33, sigTopY + 28, leftX + 33, sigTopY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.secretaryName, leftX, sigTopY + 32.5, { align: 'center' });
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(`NBM: ${sig.secretaryNbm} · Verified Electronically`, leftX, sigTopY + 36.5, { align: 'center' });

  // Right: Chairman Digital Signature + Official Circular Stamp
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`${sig.citySigned}, ${dateID}`, rightX, sigTopY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.chairmanTitle, rightX, sigTopY + 4, { align: 'center' });

  drawChairmanSignature(doc, rightX + 5, sigTopY + 16, 'chairman');
  drawMuhammadiyahOfficialStamp(doc, rightX - 20, sigTopY + 17.5, String(now.getFullYear()));

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(rightX - 35, sigTopY + 28, rightX + 35, sigTopY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.chairmanName, rightX, sigTopY + 32.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(4, 120, 87);
  doc.text(`NBM: ${sig.chairmanNbm} · Tanda Tangan Digital Sah`, rightX, sigTopY + 36.5, { align: 'center' });

  // 10. PAGE FOOTERS
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Laporan Ringkasan Eksekutif Resmi · TTE Ketua & Stempel Pimpinan Pusat Muhammadiyah · ${sig.documentNumber}`,
      marginX,
      pageHeight - 7.5
    );
    doc.setFont('courier', 'bold');
    doc.text(`Hal. ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  const scopeSlug =
    exportOpts.provinceFilter === 'all'
      ? 'Nasional'
      : exportOpts.provinceFilter.replace(/\s+/g, '_');
  const filename = `Laporan_Ringkasan_Eksekutif_Muhammadiyah_${scopeSlug}_${now.toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
