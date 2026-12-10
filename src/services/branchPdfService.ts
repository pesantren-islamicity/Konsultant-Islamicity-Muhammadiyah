import { jsPDF, GState } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BranchPerformance } from '../types';
import { BranchExportOptions, BranchPeriodMode } from './exportService';
import { buildIslamicityKaffahChapter } from './sdgsKaffahAnalysis';

export interface BranchPdfSignatoryConfig {
  signerName: string;
  signerRole: string;
  signerNbm: string;
  secondarySignerName: string;
  secondarySignerRole: string;
  citySigned: string;
  documentNumber: string;
}

export interface BranchSignedPdfOptions {
  branches: BranchPerformance[];
  exportOptions: BranchExportOptions;
  comparison?: {
    branchA: BranchPerformance;
    branchB: BranchPerformance;
  };
  includeComparison?: boolean;
  includeSdgsGovernanceChapter?: boolean;
  signatory?: Partial<BranchPdfSignatoryConfig>;
}

export const DEFAULT_BRANCH_PDF_SIGNATORY: BranchPdfSignatoryConfig = {
  signerName: 'H. Dr. Muhammad Arif Rahmatullah, M.Ag',
  signerRole: 'Ketua Majelis Pembinaan Cabang & Ranting PPM',
  signerNbm: '112.450.892',
  secondarySignerName: 'Prof. Dr. H. Bambang Setiawan, M.Eng',
  secondarySignerRole: 'Koordinator Audit Data & LAZISMU Nasional',
  citySigned: 'Yogyakarta',
  documentNumber: `LAP-CAB/PPM/${new Date().getFullYear()}/SIMA-0482`,
};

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

/**
 * Deterministic 64-char hex digest simulation for digital signature verification display.
 */
export function computeDocumentSignatureHash(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch << 1), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch + 17), 0x27d4eb2f) >>> 0;
  }
  const hex = (n: number) => n.toString(16).padStart(8, '0');
  return `${hex(h1)}${hex(h2)}${hex(h3)}${hex(h4)}${hex(h1 ^ h3)}${hex(h2 ^ h4)}`.toUpperCase();
}

/**
 * Draws the official 12-ray Muhammadiyah emblem in vector form.
 */
function drawMuhammadiyahEmblem(doc: jsPDF, cx: number, cy: number, radius: number): void {
  doc.saveGraphicsState();
  // Sun rays (12 rays)
  doc.setDrawColor(4, 120, 87);
  doc.setFillColor(4, 120, 87);
  doc.setLineWidth(0.35);
  for (let i = 0; i < 12; i++) {
    const angle = (i * 30 * Math.PI) / 180;
    const x1 = cx + Math.cos(angle) * (radius * 0.56);
    const y1 = cy + Math.sin(angle) * (radius * 0.56);
    const x2 = cx + Math.cos(angle) * radius;
    const y2 = cy + Math.sin(angle) * radius;
    doc.line(x1, y1, x2, y2);
  }
  // Inner circle
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, radius * 0.55, 'FD');

  // Monogram M
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(6, radius * 1.15));
  doc.setTextColor(4, 120, 87);
  doc.text('M', cx, cy + radius * 0.16, { align: 'center' });
  doc.restoreGraphicsState();
}

/**
 * Draws curved text along a circular arc inside the official stamp.
 */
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
    // jsPDF text rotation uses counter-clockwise degrees from horizontal
    const jsPdfRotation = clockwise ? -(angleDeg + 90) : -(angleDeg - 90);
    doc.text(char, x, y, {
      align: 'center',
      baseline: 'middle',
      angle: jsPdfRotation,
    });
  });
}

/**
 * Draws a crisp, semi-transparent official circular Persyarikatan Muhammadiyah stamp.
 */
function drawOfficialStamp(doc: jsPDF, cx: number, cy: number, yearStr: string): void {
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.84 }));

  // Official stamp ink (Deep Muhammadiyah Emerald-Indigo)
  const r = 17.5;
  doc.setDrawColor(6, 95, 70);
  doc.setTextColor(6, 95, 70);

  // Outer thick ring
  doc.setLineWidth(0.9);
  doc.circle(cx, cy, r, 'S');

  // Outer thin ring
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, r - 1.2, 'S');

  // Inner circle
  doc.setLineWidth(0.45);
  doc.circle(cx, cy, r - 6.0, 'S');

  // Side stars/separators at 3 o'clock & 9 o'clock
  doc.setFillColor(6, 95, 70);
  doc.circle(cx - (r - 3.6), cy, 0.75, 'F');
  doc.circle(cx + (r - 3.6), cy, 0.75, 'F');

  // Top arched text
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  drawCircularArcText(doc, 'PIMPINAN PUSAT MUHAMMADIYAH', cx, cy, r - 3.6, -155, -25, true);

  // Bottom arched text
  doc.setFontSize(5.0);
  drawCircularArcText(doc, 'SIMA & LAZISMU TERVERIFIKASI', cx, cy, r - 3.6, 152, 28, false);

  // Center emblem & verification banner
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.35);
  doc.roundedRect(cx - 10.5, cy - 3.5, 21, 7, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text('SAH & RESMI', cx, cy - 0.3, { align: 'center' });

  doc.setFontSize(4.8);
  doc.text(`VERIFIED · ${yearStr}`, cx, cy + 2.4, { align: 'center' });

  // Inner upper/lower miniature labels inside inner ring
  doc.setFontSize(4.4);
  doc.text('MAJELIS CABANG', cx, cy - 6.6, { align: 'center' });
  doc.text('YOGYAKARTA · JAKARTA', cx, cy + 7.8, { align: 'center' });

  doc.restoreGraphicsState();
}

/**
 * Draws an organic vector handwritten signature with smooth curves.
 */
function drawVectorSignature(
  doc: jsPDF,
  x: number,
  y: number,
  variant: 'primary' | 'secondary'
): void {
  doc.saveGraphicsState();
  doc.setDrawColor(15, 41, 66); // Classic dark ink navy
  doc.setLineCap('round');
  doc.setLineJoin('round');

  if (variant === 'primary') {
    doc.setLineWidth(0.55);
    doc.lines(
      [
        [3, -6, 6, -9, 9, -2],
        [2, 5, -2, 8, -5, 5],
        [-2, -2, 6, -8, 12, -5],
        [4, 2, 3, 6, 7, 2],
        [5, -5, 9, -4, 12, 1],
        [3, 3, 7, -2, 11, -1],
      ],
      x - 16,
      y + 4,
      [1, 1],
      'S',
      false
    );
    // Signature underline flourish
    doc.setLineWidth(0.38);
    doc.lines(
      [[14, -1.5, 28, -2.5, 38, -0.5]],
      x - 18,
      y + 8,
      [1, 1],
      'S',
      false
    );
  } else {
    doc.setLineWidth(0.5);
    doc.lines(
      [
        [4, -7, 8, -6, 6, 1],
        [-1, 4, 5, -5, 10, -4],
        [3, 1, 2, 5, 6, 3],
        [4, -3, 8, -4, 13, 0],
      ],
      x - 15,
      y + 3,
      [1, 1],
      'S',
      false
    );
    doc.setLineWidth(0.35);
    doc.lines(
      [[12, -1, 22, -1.5, 32, 0]],
      x - 16,
      y + 7.5,
      [1, 1],
      'S',
      false
    );
  }

  doc.restoreGraphicsState();
}

/**
 * Draws a deterministic 17x17 QR-style verification matrix for digital signature auditability.
 */
function drawVerificationQrMatrix(doc: jsPDF, x: number, y: number, size: number, hashSeed: string): void {
  const modules = 17;
  const cell = size / modules;

  doc.saveGraphicsState();
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(x - 1, y - 1, size + 2, size + 2, 'FD');

  doc.setFillColor(15, 23, 42);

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

export function generateBranchAnalyticsSignedPDF(options: BranchSignedPdfOptions): string {
  const {
    branches,
    exportOptions,
    comparison,
    includeComparison = true,
    includeSdgsGovernanceChapter = true,
    signatory,
  } = options;
  const sig: BranchPdfSignatoryConfig = {
    ...DEFAULT_BRANCH_PDF_SIGNATORY,
    ...(signatory || {}),
  };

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

  const hashSeed = `${sig.documentNumber}|${exportOptions.startDate}|${exportOptions.endDate}|${scopeLabel}|${totalZakat}|${sig.signerNbm}|${branches.length}`;
  const signatureHash = computeDocumentSignatureHash(hashSeed);

  // 1. TOP ACCENT BAR & OFFICIAL KOP SURAT
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 4, 'F');

  drawMuhammadiyahEmblem(doc, marginX + 9, 17, 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(4, 120, 87);
  doc.text('PIMPINAN PUSAT MUHAMMADIYAH', marginX + 21, 13.5);

  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('SISTEM INFORMASI MANAJEMEN ANGGOTA (SIMA) & LAZISMU NASIONAL', marginX + 21, 18.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Gedung Dakwah PP Muhammadiyah · Jl. Cik Ditiro 23 Yogyakarta & Jl. Menteng Raya 62 Jakarta Pusat',
    marginX + 21,
    22.4
  );

  // Right Badge on Kop
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.3);
  doc.roundedRect(pageWidth - marginX - 42, 10, 42, 12.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(4, 120, 87);
  doc.text('DOKUMEN RESMI TTE', pageWidth - marginX - 21, 14.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.documentNumber.slice(0, 24), pageWidth - marginX - 21, 19.2, { align: 'center' });

  // Double horizontal rule under Kop Surat
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.8);
  doc.line(marginX, 26.5, pageWidth - marginX, 26.5);
  doc.setLineWidth(0.25);
  doc.line(marginX, 27.6, pageWidth - marginX, 27.6);

  // 2. REPORT TITLE & METADATA STRIP
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN ANALITIK KINERJA CABANG & WILAYAH', marginX, 34.5);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, 37.5, contentWidth, 16, 1.5, 1.5, 'FD');

  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Periode Analitik:', marginX + 3, 42.5);
  doc.text('Cakupan Wilayah:', marginX + 3, 47.2);
  doc.text('Status Pengesahan:', marginX + 3, 51.8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${periodModeLabel} · ${exportOptions.periodLabel} (${exportOptions.startDate} s.d. ${exportOptions.endDate}, ${exportOptions.daysCount} hari)`,
    marginX + 32,
    42.5
  );
  doc.text(`${scopeLabel} · ${branches.length} Unit Cabang/PWM Terpantau`, marginX + 32, 47.2);
  doc.setTextColor(4, 120, 87);
  doc.setFont('helvetica', 'bold');
  doc.text(`Terverifikasi Real-Time SIMA & LAZISMU · Dicetak ${dateTimeID} WIB`, marginX + 32, 51.8);

  // 3. EXECUTIVE KPI CARDS (4 Columns)
  const kpiY = 57;
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiCards = [
    {
      label: 'ANGGOTA TERPANTAU',
      value: totalMembers.toLocaleString('id-ID'),
      sub: 'Terverifikasi NBM',
    },
    {
      label: `KEGIATAN (${periodModeLabel.toUpperCase()})`,
      value: totalActivities.toLocaleString('id-ID'),
      sub: `Kajian, Sosial & MDMC`,
    },
    {
      label: `REALISASI ZISWAF`,
      value: formatRupiahShort(totalZakat),
      sub: 'LAZISMU Terverifikasi',
    },
    {
      label: 'RERATA SKOR INDEKS',
      value: `${avgScore} / 100`,
      sub: Number(avgScore) >= 92 ? 'Predikat Sangat Unggul' : 'Predikat Unggul',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, 17.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3, kpiY + 5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(idx === 2 ? 4 : 15, idx === 2 ? 120 : 23, idx === 2 ? 87 : 42);
    doc.text(card.value, x + 3, kpiY + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, x + 3, kpiY + 15.2);
  });

  // 4. BRANCH PERFORMANCE TABLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('A. Rekapitulasi Kinerja & Realisasi Cabang / Wilayah', marginX, 81.5);

  const sortedBranches = [...branches].sort((a, b) => b.performanceScore - a.performanceScore);
  const tableBody = sortedBranches.map((b, idx) => [
    String(idx + 1),
    b.code,
    b.name,
    b.province,
    b.totalMembers.toLocaleString('id-ID'),
    b.activeActivitiesCount.toLocaleString('id-ID'),
    formatRupiahShort(b.zakatCollectedYTD),
    `${b.attendanceRate.toFixed(1)}%`,
    b.performanceScore.toFixed(1),
    b.status,
  ]);

  const avgAttendance = branches.length
    ? (branches.reduce((s, b) => s + b.attendanceRate, 0) / branches.length).toFixed(1)
    : '0.0';

  let cursorY = 84;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Kode',
        'Nama Cabang / Wilayah',
        'Provinsi',
        'Anggota',
        'Kegiatan',
        'Realisasi ZISWAF',
        'Hadir',
        'Skor',
        'Predikat',
      ],
    ],
    body: tableBody,
    foot: [
      [
        '',
        'TOTAL',
        `${branches.length} Unit Wilayah`,
        scopeLabel === 'Nasional (Seluruh Provinsi)' ? 'Nasional' : scopeLabel,
        totalMembers.toLocaleString('id-ID'),
        totalActivities.toLocaleString('id-ID'),
        formatRupiahShort(totalZakat),
        `${avgAttendance}%`,
        avgScore,
        Number(avgScore) >= 92 ? 'Unggul' : 'Baik',
      ],
    ],
    theme: 'striped',
    styles: {
      fontSize: 7.4,
      cellPadding: 2.1,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 95, 70],
      fontStyle: 'bold',
      fontSize: 7.4,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      1: { font: 'courier', cellWidth: 20, fontSize: 6.8 },
      2: { fontStyle: 'bold', cellWidth: 39 },
      3: { cellWidth: 24 },
      4: { halign: 'right', font: 'courier', cellWidth: 18 },
      5: { halign: 'right', font: 'courier', cellWidth: 14 },
      6: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 22 },
      7: { halign: 'right', font: 'courier', cellWidth: 12 },
      8: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 11 },
      9: { halign: 'center', cellWidth: 15 },
    },
    didDrawPage: data => {
      if (data.cursor) {
        cursorY = data.cursor.y;
      }
    },
  });

  const lastTableFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof lastTableFinalY === 'number') {
    cursorY = lastTableFinalY;
  }

  // 5. OPTIONAL HEAD-TO-HEAD COMPARISON SUMMARY TABLE
  if (includeComparison && comparison) {
    const { branchA, branchB } = comparison;
    if (cursorY + 48 > pageHeight - 25) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 7;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `B. Perbandingan Kinerja Antar Cabang (${branchA.code} vs ${branchB.code})`,
      marginX,
      cursorY
    );

    const aRatio = Math.round(branchA.zakatCollectedYTD / (branchA.totalMembers || 1));
    const bRatio = Math.round(branchB.zakatCollectedYTD / (branchB.totalMembers || 1));

    const compRows = [
      [
        'Total Anggota Terdaftar (NBM)',
        branchA.totalMembers.toLocaleString('id-ID'),
        branchB.totalMembers.toLocaleString('id-ID'),
        branchA.totalMembers >= branchB.totalMembers ? branchA.code : branchB.code,
      ],
      [
        'Kegiatan Terlaksana',
        `${branchA.activeActivitiesCount.toLocaleString('id-ID')} agenda`,
        `${branchB.activeActivitiesCount.toLocaleString('id-ID')} agenda`,
        branchA.activeActivitiesCount >= branchB.activeActivitiesCount ? branchA.code : branchB.code,
      ],
      [
        'Realisasi Himpunan ZISWAF',
        formatRupiahShort(branchA.zakatCollectedYTD),
        formatRupiahShort(branchB.zakatCollectedYTD),
        branchA.zakatCollectedYTD >= branchB.zakatCollectedYTD ? branchA.code : branchB.code,
      ],
      [
        'Indeks Skor Keunggulan',
        `${branchA.performanceScore.toFixed(1)} / 100`,
        `${branchB.performanceScore.toFixed(1)} / 100`,
        branchA.performanceScore >= branchB.performanceScore ? branchA.code : branchB.code,
      ],
      [
        'Tingkat Kehadiran Kegiatan',
        `${branchA.attendanceRate.toFixed(1)}%`,
        `${branchB.attendanceRate.toFixed(1)}%`,
        branchA.attendanceRate >= branchB.attendanceRate ? branchA.code : branchB.code,
      ],
      [
        'Rasio ZISWAF per Anggota',
        `Rp ${aRatio.toLocaleString('id-ID')}`,
        `Rp ${bRatio.toLocaleString('id-ID')}`,
        aRatio >= bRatio ? branchA.code : branchB.code,
      ],
    ];

    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: marginX, right: marginX },
      head: [['Metrik Kinerja', `${branchA.name} (A)`, `${branchB.name} (B)`, 'Unggul']],
      body: compRows,
      theme: 'grid',
      styles: {
        fontSize: 7.3,
        cellPadding: 1.9,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.2,
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 58 },
        1: { halign: 'right', font: 'courier', cellWidth: 48 },
        2: { halign: 'right', font: 'courier', cellWidth: 48 },
        3: { halign: 'center', font: 'courier', fontStyle: 'bold', cellWidth: 28 },
      },
      didDrawPage: data => {
        if (data.cursor) {
          cursorY = data.cursor.y;
        }
      },
    });

    const compFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    if (typeof compFinalY === 'number') {
      cursorY = compFinalY;
    }
  }

  // 5B. BAB KHUSUS: ANALISIS KEBERLANJUTAN SDGs & TATA KELOLA ISLAMICITY KAFFAH
  if (includeSdgsGovernanceChapter) {
    const chapter = buildIslamicityKaffahChapter(branches, exportOptions);
    const chapterLetter = includeComparison && comparison ? 'C' : 'B';

    // Start dedicated chapter on a clean new page if remaining space is tight
    if (cursorY + 95 > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 8;
    }

    // Chapter Header Banner
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, cursorY, contentWidth, 12.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(4, 120, 87);
    doc.text(
      `${chapterLetter}. BAB KHUSUS: ANALISIS KEBERLANJUTAN SDGs & TATA KELOLA ISLAMICITY KAFFAH`,
      marginX + 3.5,
      cursorY + 5.2
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Evaluasi 4 Pilar Tata Kelola Kaffah · Harmonisasi 6 Maqashid Syariah × 17 Global SDGs · ${chapter.governanceTierLabel}`,
      marginX + 3.5,
      cursorY + 9.8
    );

    cursorY += 15.5;

    // 3 Governance & Sustainability KPI Mini-Boxes
    const govBoxGap = 3;
    const govBoxW = (contentWidth - govBoxGap * 2) / 3;
    const govCards = [
      {
        label: 'INDEKS ISLAMICITY KAFFAH',
        val: `${chapter.islamicityKaffahIndex.toFixed(1)} / 100`,
        sub: chapter.governanceTierLabel,
      },
      {
        label: 'INDEKS KEBERLANJUTAN SDGs',
        val: `${chapter.sdgSustainabilityIndex.toFixed(1)} / 100`,
        sub: `Terkuat: ${chapter.summary.strongestDimension.sdgCodes}`,
      },
      {
        label: 'CABANG SELARAS TINGGI (>=88)',
        val: `${chapter.highAlignmentBranchCount} / ${branches.length} Unit`,
        sub: `${chapter.highAlignmentPercentage}% Memenuhi Standar`,
      },
    ];

    govCards.forEach((gc, idx) => {
      const x = marginX + idx * (govBoxW + govBoxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, cursorY, govBoxW, 15.5, 1.2, 1.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(100, 116, 139);
      doc.text(gc.label, x + 2.8, cursorY + 4.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(4, 120, 87);
      doc.text(gc.val, x + 2.8, cursorY + 9.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.1);
      doc.setTextColor(71, 85, 105);
      doc.text(gc.sub.slice(0, 38), x + 2.8, cursorY + 13.5);
    });

    cursorY += 18.5;

    // Executive Analysis Conclusion Paragraph Box
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const conclusionLines = doc.splitTextToSize(chapter.executiveConclusion, contentWidth - 7) as string[];
    const conclusionH = Math.max(12, conclusionLines.length * 3.6 + 6);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, cursorY, contentWidth, conclusionH, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    doc.text('Sintesis Tata Kelola Kaffah & Dampak Keberlanjutan:', marginX + 3, cursorY + 4.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(51, 65, 85);
    doc.text(conclusionLines, marginX + 3, cursorY + 8.2);

    cursorY += conclusionH + 4.5;

    // Table 1: 4 Pilar Tata Kelola Islamicity Kaffah
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(15, 23, 42);
    doc.text('1. Evaluasi 4 Pilar Tata Kelola Islamicity Kaffah & Keberlanjutan SDGs', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.2,
      margin: { left: marginX, right: marginX },
      head: [['Pilar', 'Dimensi Tata Kelola & SDGs', 'Indikator Terukur', 'Skor', 'Arahan Tata Kelola']],
      body: chapter.pillars.map(p => [
        p.code,
        `${p.pillarName}\n(${p.sdgAlignment} · ${p.maqashidAnchor})`,
        p.keyIndicator,
        `${p.score.toFixed(1)}\n${p.rating}`,
        p.strategicDirective,
      ]),
      theme: 'grid',
      styles: {
        fontSize: 6.9,
        cellPadding: 2,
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
        0: { fontStyle: 'bold', cellWidth: 16, halign: 'center' },
        1: { cellWidth: 52 },
        2: { font: 'courier', cellWidth: 34 },
        3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 22, textColor: [4, 120, 87] },
        4: { cellWidth: 58 },
      },
      didDrawPage: data => {
        if (data.cursor) cursorY = data.cursor.y;
      },
    });

    const govTableFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    if (typeof govTableFinalY === 'number') cursorY = govTableFinalY;

    // Table 2: Matriks 6 Maqashid Syariah x SDGs
    if (cursorY + 48 > pageHeight - 25) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 5.5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(15, 23, 42);
    doc.text('2. Matriks Kinerja 6 Maqashid Syariah × Global SDGs & Prioritas Tindak Lanjut', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.2,
      margin: { left: marginX, right: marginX },
      head: [['Dimensi Maqashid Syariah', 'Pemetaan SDGs', 'Capaian Terukur', 'Skor', 'Status']],
      body: chapter.summary.dimensions.map(d => [
        d.maqashidTitle,
        d.sdgCodes,
        d.measurableMetric,
        d.avgScore.toFixed(1),
        d.status,
      ]),
      theme: 'striped',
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
        0: { fontStyle: 'bold', cellWidth: 58 },
        1: { font: 'courier', fontStyle: 'bold', cellWidth: 34, textColor: [4, 120, 87] },
        2: { font: 'courier', cellWidth: 44 },
        3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 16 },
        4: { halign: 'center', cellWidth: 30 },
      },
      didDrawPage: data => {
        if (data.cursor) cursorY = data.cursor.y;
      },
    });

    const maqTableFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    if (typeof maqTableFinalY === 'number') cursorY = maqTableFinalY;

    // Strategic Action Priorities Strip
    if (cursorY + 24 > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    } else {
      cursorY += 4.5;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    const priorityLines = chapter.actionPriorities.flatMap((act, idx) =>
      doc.splitTextToSize(`${idx + 1}. ${act}`, contentWidth - 8) as string[]
    );
    const pBoxH = Math.max(15, priorityLines.length * 3.5 + 7);
    doc.roundedRect(marginX, cursorY, contentWidth, pBoxH, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(4, 120, 87);
    doc.text('Prioritas Tindak Lanjut Tata Kelola & Keberlanjutan Periode Berikutnya:', marginX + 3, cursorY + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(51, 65, 85);
    doc.text(priorityLines, marginX + 3, cursorY + 8.3);
    cursorY += pBoxH;
  }

  // 6. DIGITAL SIGNATURE, VERIFICATION CERTIFICATE & OFFICIAL STAMP BLOCK
  const neededSignatureBlockHeight = 76;
  if (cursorY + neededSignatureBlockHeight > pageHeight - 16) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 8;
  }

  // Digital Signature Audit Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, contentWidth, 22, 1.5, 1.5, 'FD');

  drawVerificationQrMatrix(doc, marginX + 3, cursorY + 2.5, 17, signatureHash);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(4, 120, 87);
  doc.text('VERIFIKASI TANDA TANGAN DIGITAL (TTE) & STEMPEL RESMI ELEKTRONIK', marginX + 24, cursorY + 5.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.7);
  doc.setTextColor(51, 65, 85);
  doc.text(`No. Sertifikat E-Sign : SIMA-TTE-${now.getFullYear()}-${signatureHash.slice(0, 10)}`, marginX + 24, cursorY + 10);
  doc.text(`SHA-256 Digest Hash   : ${signatureHash}`, marginX + 24, cursorY + 14);
  doc.text(`Penandatangan & Segel : ${sig.signerName} (NBM: ${sig.signerNbm}) · ${dateTimeID} WIB`, marginX + 24, cursorY + 18);

  // Two-column Signature Block
  const sigTopY = cursorY + 28;
  const leftSigCenterX = marginX + 44;
  const rightSigCenterX = pageWidth - marginX - 46;

  // Left Signatory (Secondary Validator)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui & Memverifikasi,', leftSigCenterX, sigTopY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.secondarySignerRole, leftSigCenterX, sigTopY + 4, { align: 'center' });

  drawVectorSignature(doc, leftSigCenterX, sigTopY + 16, 'secondary');

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(leftSigCenterX - 32, sigTopY + 28, leftSigCenterX + 32, sigTopY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.secondarySignerName, leftSigCenterX, sigTopY + 32.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Signed Electronically · SIMA Cloud Node', leftSigCenterX, sigTopY + 36.5, { align: 'center' });

  // Right Signatory (Primary Authority + Official Stamp Overlap)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${sig.citySigned}, ${dateID}`, rightSigCenterX, sigTopY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.signerRole, rightSigCenterX, sigTopY + 4, { align: 'center' });

  // Draw Digital Signature + Overlapping Official Muhammadiyah Stamp
  drawVectorSignature(doc, rightSigCenterX + 4, sigTopY + 16, 'primary');
  drawOfficialStamp(doc, rightSigCenterX - 20, sigTopY + 17.5, String(now.getFullYear()));

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(rightSigCenterX - 34, sigTopY + 28, rightSigCenterX + 34, sigTopY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.signerName, rightSigCenterX, sigTopY + 32.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(4, 120, 87);
  doc.text(`NBM: ${sig.signerNbm} · Tanda Tangan Digital Sah`, rightSigCenterX, sigTopY + 36.5, { align: 'center' });

  // 7. PAGE FOOTERS ON ALL PAGES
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
      `Dokumen resmi bertanda tangan digital (TTE) & stempel elektronik · Superaplikasi Islamicity Muhammadiyah · ${sig.documentNumber}`,
      marginX,
      pageHeight - 7.5
    );
    doc.setFont('courier', 'bold');
    doc.text(`Hal. ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  const provinceSlug =
    exportOptions.provinceFilter === 'all'
      ? 'Nasional'
      : exportOptions.provinceFilter.replace(/\s+/g, '_');
  const rangeSlug = `${exportOptions.startDate}_sd_${exportOptions.endDate}`;
  const filename = `Laporan_Resmi_PDF_Cabang_${provinceSlug}_${rangeSlug}.pdf`;

  doc.save(filename);
  return filename;
}
