import { jsPDF, GState } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { BranchPerformance } from '../types';
import { BranchExportOptions } from './exportService';
import {
  DEFAULT_BRANCH_PDF_SIGNATORY,
  BranchPdfSignatoryConfig,
  computeDocumentSignatureHash
} from './branchPdfService';
import {
  MaqashidSdgDimensionSummary,
  BranchSdgAlignmentRow,
  SdgsMaqashidReportSummary,
  IslamicityGovernancePillar,
  IslamicityKaffahChapterData,
  buildSdgsMaqashidSummary,
  buildIslamicityKaffahChapter,
  getSdgsPeriodModeLabel,
  formatSdgsRupiahShort
} from './sdgsKaffahAnalysis';

export type {
  MaqashidSdgDimensionSummary,
  BranchSdgAlignmentRow,
  SdgsMaqashidReportSummary,
  IslamicityGovernancePillar,
  IslamicityKaffahChapterData
};
export { buildSdgsMaqashidSummary, buildIslamicityKaffahChapter };

function drawMuhammadiyahBadge(doc: jsPDF, cx: number, cy: number, radius: number): void {
  doc.saveGraphicsState();
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.35);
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
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, radius * 0.55, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(6, radius * 1.15));
  doc.setTextColor(4, 120, 87);
  doc.text('M', cx, cy + radius * 0.16, { align: 'center' });
  doc.restoreGraphicsState();
}

function drawStampRing(doc: jsPDF, cx: number, cy: number, yearStr: string): void {
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.84 }));
  const r = 16.5;
  doc.setDrawColor(6, 95, 70);
  doc.setTextColor(6, 95, 70);
  doc.setLineWidth(0.85);
  doc.circle(cx, cy, r, 'S');
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, r - 1.2, 'S');
  doc.setLineWidth(0.4);
  doc.circle(cx, cy, r - 5.6, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.6);
  doc.text('PIMPINAN PUSAT MUHAMMADIYAH', cx, cy - 7.8, { align: 'center' });
  doc.text('ISLAMICITY × SDGs INDEX', cx, cy + 8.6, { align: 'center' });

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cx - 10.5, cy - 3.4, 21, 6.8, 1.1, 1.1, 'FD');
  doc.setFontSize(5.8);
  doc.text('SAH & SELARAS', cx, cy - 0.3, { align: 'center' });
  doc.setFontSize(4.6);
  doc.text(`MAQASHID · ${yearStr}`, cx, cy + 2.2, { align: 'center' });
  doc.restoreGraphicsState();
}

function drawSignatureStrokes(doc: jsPDF, x: number, y: number): void {
  doc.saveGraphicsState();
  doc.setDrawColor(15, 41, 66);
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.setLineWidth(0.55);
  doc.lines(
    [
      [3, -6, 6, -9, 9, -2],
      [2, 5, -2, 8, -5, 5],
      [-2, -2, 6, -8, 12, -5],
      [4, 2, 3, 6, 7, 2],
      [5, -5, 9, -4, 12, 1],
    ],
    x - 14,
    y + 4,
    [1, 1],
    'S',
    false
  );
  doc.setLineWidth(0.35);
  doc.lines([[14, -1.5, 26, -2, 36, -0.5]], x - 16, y + 8, [1, 1], 'S', false);
  doc.restoreGraphicsState();
}

export function exportBranchSdgsMaqashidPDF(params: {
  branches: BranchPerformance[];
  exportOptions: BranchExportOptions;
  signatory?: Partial<BranchPdfSignatoryConfig>;
}): string {
  const { branches, exportOptions, signatory } = params;
  const sig: BranchPdfSignatoryConfig = {
    ...DEFAULT_BRANCH_PDF_SIGNATORY,
    ...(signatory || {}),
    documentNumber:
      signatory?.documentNumber ||
      `LAP-SDGs/PPM/${new Date().getFullYear()}/MQS-0912`,
  };

  const chapter = buildIslamicityKaffahChapter(branches, exportOptions);
  const summary = chapter.summary;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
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
  const periodModeLabel = getSdgsPeriodModeLabel(exportOptions.periodMode);
  const signatureHash = computeDocumentSignatureHash(
    `SDGs|${sig.documentNumber}|${exportOptions.startDate}|${exportOptions.endDate}|${scopeLabel}|${summary.overallScore}|${chapter.islamicityKaffahIndex}|${branches.length}`
  );

  // Header & Letterhead
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 4, 'F');
  drawMuhammadiyahBadge(doc, marginX + 9, 17, 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(4, 120, 87);
  doc.text('PIMPINAN PUSAT MUHAMMADIYAH', marginX + 21, 13.5);

  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'LAPORAN RINGKASAN KESELARASAN SDGs & MAQASHID SYARIAH',
    marginX + 21,
    18.2
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Harmonisasi 6 Maqashid Syariah × 17 Global SDGs · Superaplikasi Konsultan Islamicity Nasional',
    marginX + 21,
    22.4
  );

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.3);
  doc.roundedRect(pageWidth - marginX - 44, 10, 44, 12.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(4, 120, 87);
  doc.text('AUDIT SDGs × MAQASHID', pageWidth - marginX - 22, 14.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.documentNumber.slice(0, 25), pageWidth - marginX - 22, 19.2, { align: 'center' });

  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.8);
  doc.line(marginX, 26.5, pageWidth - marginX, 26.5);
  doc.setLineWidth(0.25);
  doc.line(marginX, 27.6, pageWidth - marginX, 27.6);

  // Metadata Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('RINGKASAN EKSEKUTIF KESELARASAN SDGs & MAQASHID CABANG', marginX, 34);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, 37, contentWidth, 15.5, 1.5, 1.5, 'FD');

  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Periode Laporan:', marginX + 3, 42);
  doc.text('Cakupan Wilayah:', marginX + 3, 46.5);
  doc.text('Klasifikasi Indeks:', marginX + 3, 51);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${periodModeLabel} · ${exportOptions.periodLabel} (${exportOptions.startDate} s.d. ${exportOptions.endDate})`,
    marginX + 33,
    42
  );
  doc.text(`${scopeLabel} · ${branches.length} Unit Wilayah Teranalisis`, marginX + 33, 46.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text(
    `${summary.overallScore} / 100 · ${summary.overallTier} (Dicetak ${dateTimeID} WIB)`,
    marginX + 33,
    51
  );

  // 4 Executive KPI Cards
  const kpiY = 56;
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const cards = [
    {
      label: 'INDEKS SDGs × MAQASHID',
      value: `${summary.overallScore} / 100`,
      sub: 'Rerata 6 Dimensi Utama',
    },
    {
      label: 'TATA KELOLA ISLAMICITY',
      value: `${chapter.islamicityKaffahIndex} / 100`,
      sub: `${chapter.highAlignmentBranchCount}/${branches.length} Cabang >=88`,
    },
    {
      label: 'KEBERLANJUTAN SDGs',
      value: `${chapter.sdgSustainabilityIndex} / 100`,
      sub: `Terkuat: ${summary.strongestDimension.sdgCodes}`,
    },
    {
      label: 'DAMPAK ZISWAF (SDG 1,8,10)',
      value: formatSdgsRupiahShort(summary.totalZiswaf),
      sub: `${summary.totalMembers.toLocaleString('id-ID')} Kader`,
    },
  ];

  cards.forEach((c, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, 17, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x + 3, kpiY + 4.8);

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(idx === 0 || idx === 3 ? 4 : 15, idx === 0 || idx === 3 ? 120 : 23, idx === 0 || idx === 3 ? 87 : 42);
    doc.text(c.value, x + 3, kpiY + 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(c.sub, x + 3, kpiY + 14.9);
  });

  // Section A: 6 Maqashid x SDGs Dimension Matrix
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('A. Capaian Agregat 6 Dimensi Maqashid Syariah & Pemetaan Global SDGs', marginX, 79.5);

  let cursorY = 82;
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Dimensi Maqashid Syariah', 'SDGs Terkait', 'Fokus Strategis', 'Capaian Terukur', 'Skor', 'Status']],
    body: summary.dimensions.map(d => [
      d.maqashidTitle,
      d.sdgCodes,
      d.pillarFocus,
      d.measurableMetric,
      d.avgScore.toFixed(1),
      d.status,
    ]),
    theme: 'striped',
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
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
      0: { fontStyle: 'bold', cellWidth: 42 },
      1: { font: 'courier', fontStyle: 'bold', cellWidth: 25, textColor: [4, 120, 87] },
      2: { cellWidth: 53 },
      3: { font: 'courier', cellWidth: 28 },
      4: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 13 },
      5: { halign: 'center', cellWidth: 21 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const tableAFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof tableAFinalY === 'number') cursorY = tableAFinalY;

  // Section B: Per-Branch Alignment Matrix
  if (cursorY + 45 > pageHeight - 25) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 6.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('B. Pemetaan Keselarasan SDGs–Maqashid per Cabang / Wilayah', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [
      ['No', 'Kode', 'Nama Cabang / Wilayah', 'SDG 16 (Din)', 'SDG 4·9 (Aql)', 'SDG 1·8 (Mal)', 'SDG 7·13 (Biah)', 'Indeks', 'Predikat'],
    ],
    body: summary.branchRows.map((r, i) => [
      String(i + 1),
      r.branch.code,
      r.branch.name,
      r.dinScore.toFixed(1),
      r.aqlScore.toFixed(1),
      r.malScore.toFixed(1),
      r.biahScore.toFixed(1),
      r.compositeScore.toFixed(1),
      r.tier,
    ]),
    theme: 'striped',
    styles: {
      fontSize: 7.1,
      cellPadding: 1.9,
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
      0: { halign: 'center', cellWidth: 7 },
      1: { font: 'courier', cellWidth: 20, fontSize: 6.7 },
      2: { fontStyle: 'bold', cellWidth: 46 },
      3: { halign: 'right', font: 'courier', cellWidth: 18 },
      4: { halign: 'right', font: 'courier', cellWidth: 18 },
      5: { halign: 'right', font: 'courier', cellWidth: 18 },
      6: { halign: 'right', font: 'courier', cellWidth: 19 },
      7: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 14, textColor: [4, 120, 87] },
      8: { halign: 'center', cellWidth: 22 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const tableBFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof tableBFinalY === 'number') cursorY = tableBFinalY;

  // Section C: Bab Khusus Analisis Keberlanjutan SDGs & Tata Kelola Islamicity Kaffah
  if (cursorY + 62 > pageHeight - 25) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 7;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(4, 120, 87);
  doc.text('C. Bab Khusus: Analisis Keberlanjutan SDGs & Tata Kelola Islamicity Kaffah', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Pilar Tata Kelola Kaffah', 'SDGs & Maqashid', 'Indikator Terukur', 'Skor', 'Arahan Tata Kelola']],
    body: chapter.pillars.map(p => [
      `${p.code}: ${p.pillarName}`,
      `${p.sdgAlignment} (${p.maqashidAnchor})`,
      p.keyIndicator,
      p.score.toFixed(1),
      p.strategicDirective,
    ]),
    theme: 'grid',
    styles: {
      fontSize: 6.9,
      cellPadding: 1.9,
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
      0: { fontStyle: 'bold', cellWidth: 38 },
      1: { font: 'courier', cellWidth: 28, textColor: [4, 120, 87] },
      2: { cellWidth: 34 },
      3: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 12 },
      4: { cellWidth: 70 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const tableCFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof tableCFinalY === 'number') cursorY = tableCFinalY;

  // Authorization & Digital Signature / Stamp Footer Block
  if (cursorY + 54 > pageHeight - 16) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 7;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, contentWidth, 14.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(4, 120, 87);
  doc.text('VERIFIKASI ELEKTRONIK KESELARASAN SDGs × MAQASHID (SHA-256)', marginX + 3, cursorY + 5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  doc.text(`Hash Audit : ${signatureHash}`, marginX + 3, cursorY + 9.2);
  doc.text(
    `Rekomendasi Utama : Akselerasi ${summary.priorityDimension.maqashidTitle} (${summary.priorityDimension.sdgCodes}) di wilayah berkembang.`,
    marginX + 3,
    cursorY + 12.8
  );

  const sigY = cursorY + 19;
  const rightX = pageWidth - marginX - 44;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`${sig.citySigned}, ${dateID}`, rightX, sigY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.signerRole, rightX, sigY + 4, { align: 'center' });

  drawSignatureStrokes(doc, rightX + 6, sigY + 14.5);
  drawStampRing(doc, rightX - 19, sigY + 16, String(now.getFullYear()));

  doc.setDrawColor(148, 163, 184);
  doc.line(rightX - 34, sigY + 25.5, rightX + 34, sigY + 25.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(sig.signerName, rightX, sigY + 29.8, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(4, 120, 87);
  doc.text(`NBM: ${sig.signerNbm} · TTE Sah`, rightX, sigY + 33.4, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Laporan Keselarasan SDGs & Maqashid Syariah · ${sig.documentNumber}`,
      marginX,
      pageHeight - 7
    );
    doc.setFont('courier', 'bold');
    doc.text(`Hal. ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const provinceSlug =
    exportOptions.provinceFilter === 'all'
      ? 'Nasional'
      : exportOptions.provinceFilter.replace(/\s+/g, '_');
  const filename = `Laporan_Ringkasan_SDGs_Maqashid_${provinceSlug}_${exportOptions.startDate}_sd_${exportOptions.endDate}.pdf`;
  doc.save(filename);
  return filename;
}

export function exportBranchSdgsMaqashidXLSX(params: {
  branches: BranchPerformance[];
  exportOptions: BranchExportOptions;
}): string {
  const { branches, exportOptions } = params;
  const chapter = buildIslamicityKaffahChapter(branches, exportOptions);
  const summary = chapter.summary;
  const wb = XLSX.utils.book_new();
  const scopeLabel =
    exportOptions.provinceFilter === 'all' ? 'Nasional (38 Provinsi)' : exportOptions.provinceFilter;

  const sheet1 = XLSX.utils.aoa_to_sheet([
    ['LAPORAN RINGKASAN KESELARASAN SDGs, MAQASHID SYARIAH & TATA KELOLA ISLAMICITY KAFFAH'],
    ['Superaplikasi Konsultan Islamicity & Infrastruktur Kaffah Nasional · PP Muhammadiyah'],
    [],
    ['Periode Pelaporan', `${getSdgsPeriodModeLabel(exportOptions.periodMode)} · ${exportOptions.periodLabel}`],
    ['Rentang Tanggal', `${exportOptions.startDate} s.d. ${exportOptions.endDate} (${exportOptions.daysCount} hari)`],
    ['Cakupan Wilayah', scopeLabel],
    ['Skor Keselarasan SDGs × Maqashid', `${summary.overallScore} / 100 (${summary.overallTier})`],
    ['Indeks Tata Kelola Islamicity Kaffah', `${chapter.islamicityKaffahIndex} / 100 (${chapter.governanceTierLabel})`],
    ['Indeks Keberlanjutan SDGs', `${chapter.sdgSustainabilityIndex} / 100`],
    ['Dimensi Terkuat', `${summary.strongestDimension.maqashidTitle} (${summary.strongestDimension.sdgCodes}) — ${summary.strongestDimension.avgScore}`],
    ['Prioritas Peningkatan', `${summary.priorityDimension.maqashidTitle} (${summary.priorityDimension.sdgCodes}) — ${summary.priorityDimension.avgScore}`],
    [],
    ['MATRIKS CAPAIAN 6 MAQASHID SYARIAH × GLOBAL SDGs'],
    ['Dimensi Maqashid', 'Pemetaan SDGs', 'Fokus Strategis', 'Capaian Terukur', 'Skor (0-100)', 'Status'],
    ...summary.dimensions.map(d => [
      d.maqashidTitle,
      d.sdgCodes,
      d.pillarFocus,
      d.measurableMetric,
      d.avgScore,
      d.status,
    ]),
  ]);
  sheet1['!cols'] = [
    { wch: 34 },
    { wch: 22 },
    { wch: 46 },
    { wch: 26 },
    { wch: 14 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, sheet1, 'Ringkasan SDGs-Maqashid');

  const sheet2 = XLSX.utils.aoa_to_sheet([
    ['SKOR KESELARASAN SDGs & MAQASHID PER CABANG / WILAYAH'],
    [`Periode: ${exportOptions.periodLabel} | Wilayah: ${scopeLabel}`],
    [],
    [
      'No',
      'Kode Cabang',
      'Nama Cabang / Wilayah',
      'Provinsi',
      'Hifz Ad-Din (SDG 16·17)',
      'Hifz An-Nafs (SDG 2·3·6)',
      "Hifz Al-'Aql (SDG 4·9)",
      'Hifz An-Nasl (SDG 5·11)',
      'Hifz Al-Mal (SDG 1·8·10)',
      "Hifz Al-Bi'ah (SDG 7·12·13)",
      'Skor Gabungan',
      'Skor Tata Kelola',
      'SDG Dominan',
      'Predikat',
      'Rekomendasi Strategis',
    ],
    ...summary.branchRows.map((r, i) => [
      i + 1,
      r.branch.code,
      r.branch.name,
      r.branch.province,
      r.dinScore,
      r.nafsScore,
      r.aqlScore,
      r.naslScore,
      r.malScore,
      r.biahScore,
      r.compositeScore,
      r.governanceScore,
      r.dominantSdg,
      r.tier,
      r.recommendation,
    ]),
  ]);
  sheet2['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 30 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
    { wch: 48 },
  ];
  XLSX.utils.book_append_sheet(wb, sheet2, 'Skor Cabang per SDG');

  const sheet3 = XLSX.utils.aoa_to_sheet([
    ['BAB KHUSUS: ANALISIS KEBERLANJUTAN SDGs & TATA KELOLA ISLAMICITY KAFFAH'],
    [`Periode: ${exportOptions.periodLabel} | Wilayah: ${scopeLabel}`],
    [],
    ['Kesimpulan Eksekutif', chapter.executiveConclusion],
    ['Tingkat Kesiapan Tata Kelola', chapter.governanceTierLabel],
    ['Cabang Selaras Tinggi (>=88)', `${chapter.highAlignmentBranchCount} dari ${summary.branchRows.length} unit (${chapter.highAlignmentPercentage}%)`],
    [],
    ['Kode', 'Pilar Tata Kelola Islamicity Kaffah', 'SDGs Terkait', 'Jangkar Maqashid', 'Skor', 'Predikat', 'Indikator Terukur', 'Temuan Analisis Keberlanjutan', 'Arahan Tata Kelola'],
    ...chapter.pillars.map(p => [
      p.code,
      p.pillarName,
      p.sdgAlignment,
      p.maqashidAnchor,
      p.score,
      p.rating,
      p.keyIndicator,
      p.analyticalFinding,
      p.strategicDirective,
    ]),
    [],
    ['PRIORITAS AKSI TATA KELOLA KAFFAH'],
    ...chapter.actionPriorities.map((act, idx) => [`Prioritas ${idx + 1}`, act]),
  ]);
  sheet3['!cols'] = [
    { wch: 12 },
    { wch: 38 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 20 },
    { wch: 30 },
    { wch: 46 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, sheet3, 'Tata Kelola Islamicity Kaffah');

  const provinceSlug =
    exportOptions.provinceFilter === 'all'
      ? 'Nasional'
      : exportOptions.provinceFilter.replace(/\s+/g, '_');
  const filename = `Laporan_Ringkasan_SDGs_Maqashid_${provinceSlug}_${exportOptions.startDate}_sd_${exportOptions.endDate}.xlsx`;
  const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbOut], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
