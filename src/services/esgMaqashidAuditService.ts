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
import { buildSdgsMaqashidSummary, getSdgsPeriodModeLabel } from './sdgsKaffahAnalysis';

export type EsgPillarKey = 'E' | 'S' | 'G';
export type AuditVerificationStatus =
  | 'Terverifikasi'
  | 'Dalam Observasi'
  | 'Perlu Perbaikan';

export interface EsgAuditOverride {
  score?: number;
  status?: AuditVerificationStatus;
  note?: string;
}

export type BranchAuditOverrideMap = Record<string, Record<string, EsgAuditOverride>>;

export interface EsgMaqashidIndicatorResult {
  code: string;
  pillar: EsgPillarKey;
  pillarLabel: string;
  title: string;
  maqashidDimension: string;
  sdgTargets: string;
  baselineScore: number;
  score: number;
  status: AuditVerificationStatus;
  evidenceMetric: string;
  note: string;
  recommendation: string;
  isOverridden: boolean;
}

export interface BranchEsgAuditSummary {
  branch: BranchPerformance;
  environmentalScore: number;
  socialScore: number;
  governanceScore: number;
  compositeScore: number;
  ratingCode: 'AAA' | 'AA' | 'A' | 'BBB';
  ratingLabel: string;
  verifiedCount: number;
  totalIndicators: number;
  indicators: EsgMaqashidIndicatorResult[];
  maqashidScores: {
    key: 'din' | 'nafs' | 'aql' | 'nasl' | 'mal' | 'biah';
    label: string;
    shortLabel: string;
    score: number;
    benchmark: number;
  }[];
}

const STORAGE_KEY = 'sima_esg_maqashid_audits_v1';

export function loadEsgAuditOverrides(): BranchAuditOverrideMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as BranchAuditOverrideMap) : {};
  } catch {
    return {};
  }
}

export function saveEsgAuditOverrides(map: BranchAuditOverrideMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function clampAuditScore(val: number): number {
  return Number(Math.min(100, Math.max(50, val)).toFixed(1));
}

function getRatingForScore(score: number): {
  code: BranchEsgAuditSummary['ratingCode'];
  label: string;
} {
  if (score >= 92) return { code: 'AAA', label: 'Kaffah Paripurna' };
  if (score >= 87) return { code: 'AA', label: 'Unggul Berkelanjutan' };
  if (score >= 81) return { code: 'A', label: 'Selaras Baik' };
  return { code: 'BBB', label: 'Transisi Terarah' };
}

function formatRupiahShort(val: number): string {
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  return `Rp ${(val / 1_000_000).toFixed(0)} Jt`;
}

export function buildAllBranchEsgAudits(
  branches: BranchPerformance[],
  exportOptions: BranchExportOptions,
  overrides: BranchAuditOverrideMap = {}
): {
  audits: BranchEsgAuditSummary[];
  networkAverage: {
    composite: number;
    environmental: number;
    social: number;
    governance: number;
  };
} {
  const sdgSummary = buildSdgsMaqashidSummary(branches, exportOptions);
  const sdgById = new Map(sdgSummary.branchRows.map(r => [r.branch.id, r]));
  const dimBench = Object.fromEntries(sdgSummary.dimensions.map(d => [d.key, d.avgScore]));

  const audits: BranchEsgAuditSummary[] = branches
    .map((branch, idx) => {
      const sdgRow = sdgById.get(branch.id);
      const dinBase = sdgRow ? sdgRow.dinScore : branch.performanceScore;
      const nafsBase = sdgRow ? sdgRow.nafsScore : branch.attendanceRate;
      const aqlBase = sdgRow ? sdgRow.aqlScore : branch.attendanceRate;
      const naslBase = sdgRow ? sdgRow.naslScore : branch.attendanceRate;
      const malBase = sdgRow ? sdgRow.malScore : branch.performanceScore;
      const biahBase = sdgRow ? sdgRow.biahScore : branch.performanceScore - 3;

      const branchOverrides = overrides[branch.id] || {};
      const ziswafPerMember = Math.round(branch.zakatCollectedYTD / Math.max(1, branch.totalMembers));

      const rawSpecs: Omit<
        EsgMaqashidIndicatorResult,
        'score' | 'status' | 'note' | 'isOverridden'
      >[] = [
        {
          code: 'E1',
          pillar: 'E',
          pillarLabel: 'Environmental',
          title: 'Efisiensi Energi, Solar Mosque & Eco-Pesantren',
          maqashidDimension: "Hifz Al-Bi'ah",
          sdgTargets: 'SDG 7 · SDG 13',
          baselineScore: clampAuditScore(biahBase + 0.8),
          evidenceMetric: `${branch.activeActivitiesCount} unit giat · Audit Energi Hijau`,
          recommendation: 'Pasang panel surya atap masjid/AUM serta pencatatan emisi operasional bulanan.',
        },
        {
          code: 'E2',
          pillar: 'E',
          pillarLabel: 'Environmental',
          title: 'Konservasi Air Bersih, Sanitasi & Pengelolaan Limbah',
          maqashidDimension: "Hifz Al-Bi'ah & An-Nafs",
          sdgTargets: 'SDG 6 · SDG 11',
          baselineScore: clampAuditScore((biahBase + nafsBase) / 2 - 0.5),
          evidenceMetric: `Kesiapan sanitasi cabang ${branch.code}`,
          recommendation: 'Sediakan daur ulang air wudhu & pemilahan sampah terpadu di seluruh ranting.',
        },
        {
          code: 'E3',
          pillar: 'E',
          pillarLabel: 'Environmental',
          title: 'Rantai Pasok Halal Berkelanjutan & Green Procurement',
          maqashidDimension: "Hifz Al-Bi'ah & Al-Mal",
          sdgTargets: 'SDG 12 · SDG 13',
          baselineScore: clampAuditScore(biahBase - 1.2 + (idx % 3) * 0.9),
          evidenceMetric: `${exportOptions.daysCount} hari siklus pemantauan`,
          recommendation: 'Prioritaskan vendor UMKM halal lokal berstandar kemasan ramah lingkungan.',
        },
        {
          code: 'S1',
          pillar: 'S',
          pillarLabel: 'Social',
          title: 'Dampak ZISWAF Produktif & Pemberdayaan Ekonomi Mikro',
          maqashidDimension: 'Hifz Al-Mal',
          sdgTargets: 'SDG 1 · SDG 8 · SDG 10',
          baselineScore: clampAuditScore(malBase),
          evidenceMetric: `${formatRupiahShort(branch.zakatCollectedYTD)} (Rp ${ziswafPerMember.toLocaleString('id-ID')}/kader)`,
          recommendation: 'Arahkan porsi dana produktif ke klaster usaha binaan cabang & inkubasi mustahik.',
        },
        {
          code: 'S2',
          pillar: 'S',
          pillarLabel: 'Social',
          title: 'Layanan Kesehatan PKU, Gizi & Ketangguhan Bencana MDMC',
          maqashidDimension: 'Hifz An-Nafs',
          sdgTargets: 'SDG 2 · SDG 3',
          baselineScore: clampAuditScore(nafsBase),
          evidenceMetric: `${branch.activeActivitiesCount.toLocaleString('id-ID')} aksi sosial & PKU`,
          recommendation: 'Perluas pos layanan kesehatan keliling & respons tanggap darurat berbasis ranting.',
        },
        {
          code: 'S3',
          pillar: 'S',
          pillarLabel: 'Social',
          title: 'Pendidikan Integratif, Inklusi 3T & Keluarga Sakinah',
          maqashidDimension: "Hifz Al-'Aql & An-Nasl",
          sdgTargets: 'SDG 4 · SDG 5 · SDG 9',
          baselineScore: clampAuditScore((aqlBase + naslBase) / 2),
          evidenceMetric: `Kehadiran ${branch.attendanceRate.toFixed(1)}% · ${(branch.totalMembers / 1000).toFixed(1)} rb kader`,
          recommendation: 'Tingkatkan literasi digital kader muda & konseling ketahanan keluarga sakinah.',
        },
        {
          code: 'G1',
          pillar: 'G',
          pillarLabel: 'Governance',
          title: 'Kepatuhan Syariah, Transparansi LAZISMU & Audit E2EE',
          maqashidDimension: 'Hifz Ad-Din & Al-Mal',
          sdgTargets: 'SDG 16',
          baselineScore: clampAuditScore(dinBase + 0.6),
          evidenceMetric: `Skor Kinerja ${branch.performanceScore.toFixed(1)} · Status ${branch.status}`,
          recommendation: 'Terbitkan laporan publik bulanan ZISWAF dengan validasi audit syariah berjenjang.',
        },
        {
          code: 'G2',
          pillar: 'G',
          pillarLabel: 'Governance',
          title: 'Tata Kelola Musyawarah Pimpinan & Konsolidasi Ranting',
          maqashidDimension: 'Hifz Ad-Din',
          sdgTargets: 'SDG 16',
          baselineScore: clampAuditScore(branch.performanceScore * 0.55 + branch.attendanceRate * 0.45),
          evidenceMetric: `${branch.level} ${branch.province} · Partisipasi ${branch.attendanceRate.toFixed(1)}%`,
          recommendation: 'Disiplinkan rapat kerja berkala dan digitalisasi arsip keputusan ranting.',
        },
        {
          code: 'G3',
          pillar: 'G',
          pillarLabel: 'Governance',
          title: 'Interoperabilitas Kemitraan SDGs (Pemda, Perbankan & Filantropi)',
          maqashidDimension: 'Hifz Ad-Din & Al-Mal',
          sdgTargets: 'SDG 17',
          baselineScore: clampAuditScore((dinBase + malBase) / 2 - 0.8),
          evidenceMetric: `Indeks Kolaborasi ${branch.code}`,
          recommendation: 'Sematkan indikator SDGs dalam proposal kemitraan program AUM dan pemerintah daerah.',
        },
      ];

      const indicators: EsgMaqashidIndicatorResult[] = rawSpecs.map(spec => {
        const ov = branchOverrides[spec.code];
        const score =
          typeof ov?.score === 'number' ? clampAuditScore(ov.score) : spec.baselineScore;
        const defaultStatus: AuditVerificationStatus =
          score >= 88
            ? 'Terverifikasi'
            : score >= 80
            ? 'Dalam Observasi'
            : 'Perlu Perbaikan';
        const status = ov?.status || defaultStatus;
        const note = ov?.note || '';
        const isOverridden =
          typeof ov?.score === 'number' || Boolean(ov?.status) || Boolean(ov?.note?.trim());

        return {
          ...spec,
          score,
          status,
          note,
          isOverridden,
        };
      });

      const avgPillar = (p: EsgPillarKey) => {
        const list = indicators.filter(i => i.pillar === p);
        return Number((list.reduce((s, i) => s + i.score, 0) / (list.length || 1)).toFixed(1));
      };

      const environmentalScore = avgPillar('E');
      const socialScore = avgPillar('S');
      const governanceScore = avgPillar('G');
      const compositeScore = Number(
        (environmentalScore * 0.3 + socialScore * 0.35 + governanceScore * 0.35).toFixed(1)
      );
      const rating = getRatingForScore(compositeScore);
      const verifiedCount = indicators.filter(i => i.status === 'Terverifikasi').length;

      const maqashidScores: BranchEsgAuditSummary['maqashidScores'] = [
        {
          key: 'din',
          label: 'Hifz Ad-Din',
          shortLabel: 'Ad-Din',
          score: Number(((indicators[6].score + indicators[7].score) / 2).toFixed(1)),
          benchmark: dimBench.din || 90,
        },
        {
          key: 'nafs',
          label: 'Hifz An-Nafs',
          shortLabel: 'An-Nafs',
          score: indicators[4].score,
          benchmark: dimBench.nafs || 88,
        },
        {
          key: 'aql',
          label: "Hifz Al-'Aql",
          shortLabel: "Al-'Aql",
          score: indicators[5].score,
          benchmark: dimBench.aql || 88,
        },
        {
          key: 'nasl',
          label: 'Hifz An-Nasl',
          shortLabel: 'An-Nasl',
          score: clampAuditScore((indicators[5].score + naslBase) / 2),
          benchmark: dimBench.nasl || 87,
        },
        {
          key: 'mal',
          label: 'Hifz Al-Mal',
          shortLabel: 'Al-Mal',
          score: Number(((indicators[3].score + indicators[8].score) / 2).toFixed(1)),
          benchmark: dimBench.mal || 89,
        },
        {
          key: 'biah',
          label: "Hifz Al-Bi'ah",
          shortLabel: "Al-Bi'ah",
          score: Number(
            ((indicators[0].score + indicators[1].score + indicators[2].score) / 3).toFixed(1)
          ),
          benchmark: dimBench.biah || 85,
        },
      ];

      return {
        branch,
        environmentalScore,
        socialScore,
        governanceScore,
        compositeScore,
        ratingCode: rating.code,
        ratingLabel: rating.label,
        verifiedCount,
        totalIndicators: indicators.length,
        indicators,
        maqashidScores,
      };
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);

  const avgOf = (fn: (a: BranchEsgAuditSummary) => number) =>
    audits.length
      ? Number((audits.reduce((s, a) => s + fn(a), 0) / audits.length).toFixed(1))
      : 0;

  return {
    audits,
    networkAverage: {
      composite: avgOf(a => a.compositeScore),
      environmental: avgOf(a => a.environmentalScore),
      social: avgOf(a => a.socialScore),
      governance: avgOf(a => a.governanceScore),
    },
  };
}

function drawBadge(doc: jsPDF, cx: number, cy: number, radius: number): void {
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

function drawAuditStamp(doc: jsPDF, cx: number, cy: number, yearStr: string): void {
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.85 }));
  const r = 16;
  doc.setDrawColor(6, 95, 70);
  doc.setTextColor(6, 95, 70);
  doc.setLineWidth(0.85);
  doc.circle(cx, cy, r, 'S');
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, r - 1.2, 'S');
  doc.setLineWidth(0.4);
  doc.circle(cx, cy, r - 5.2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.5);
  doc.text('AUDIT ESG × MAQASHID', cx, cy - 7.4, { align: 'center' });
  doc.text('PP MUHAMMADIYAH', cx, cy + 8.1, { align: 'center' });

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cx - 10, cy - 3.2, 20, 6.4, 1, 1, 'FD');
  doc.setFontSize(5.5);
  doc.text('TERAUDIT SAH', cx, cy - 0.3, { align: 'center' });
  doc.setFontSize(4.4);
  doc.text(`BERKELANJUTAN · ${yearStr}`, cx, cy + 2.1, { align: 'center' });
  doc.restoreGraphicsState();
}

function drawAuditSignature(doc: jsPDF, x: number, y: number): void {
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

export function exportBranchEsgAuditPDF(params: {
  selectedAudit: BranchEsgAuditSummary;
  allAudits: BranchEsgAuditSummary[];
  exportOptions: BranchExportOptions;
  signatory?: Partial<BranchPdfSignatoryConfig>;
}): string {
  const { selectedAudit, allAudits, exportOptions, signatory } = params;
  const sig: BranchPdfSignatoryConfig = {
    ...DEFAULT_BRANCH_PDF_SIGNATORY,
    ...(signatory || {}),
    documentNumber:
      signatory?.documentNumber?.replace('LAP-CAB/', 'AUD-ESG/') ||
      `AUD-ESG/PPM/${new Date().getFullYear()}/${selectedAudit.branch.code}`,
  };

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

  const sigHash = computeDocumentSignatureHash(
    `ESG|${sig.documentNumber}|${selectedAudit.branch.code}|${selectedAudit.compositeScore}|${exportOptions.startDate}|${exportOptions.endDate}`
  );

  // Header
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 4, 'F');
  drawBadge(doc, marginX + 9, 17, 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(4, 120, 87);
  doc.text('PIMPINAN PUSAT MUHAMMADIYAH', marginX + 21, 13.5);

  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.text('BERITA ACARA AUDIT ESG & MAQASHID SYARIAH TERPADU', marginX + 21, 18.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Evaluasi Keberlanjutan Cabang: ${selectedAudit.branch.name} (${selectedAudit.branch.code}) · ${selectedAudit.branch.province}`,
    marginX + 21,
    22.4
  );

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(pageWidth - marginX - 44, 10, 44, 12.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(4, 120, 87);
  doc.text('AUDIT ESG × MAQASHID', pageWidth - marginX - 22, 14.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(15, 23, 42);
  doc.text(sig.documentNumber.slice(0, 24), pageWidth - marginX - 22, 19.2, { align: 'center' });

  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.8);
  doc.line(marginX, 26.5, pageWidth - marginX, 26.5);
  doc.setLineWidth(0.25);
  doc.line(marginX, 27.6, pageWidth - marginX, 27.6);

  // Meta
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, 31, contentWidth, 14.5, 1.5, 1.5, 'FD');
  doc.setFontSize(7.4);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Unit Terperiksa:', marginX + 3, 36);
  doc.text('Periode Audit:', marginX + 3, 40.2);
  doc.text('Peringkat Keberlanjutan:', marginX + 3, 44.3);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(`${selectedAudit.branch.name} (${selectedAudit.branch.level} · ${selectedAudit.branch.province})`, marginX + 36, 36);
  doc.text(
    `${getSdgsPeriodModeLabel(exportOptions.periodMode)} · ${exportOptions.periodLabel} (${exportOptions.startDate} s.d. ${exportOptions.endDate})`,
    marginX + 36,
    40.2
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text(
    `Rating ${selectedAudit.ratingCode} (${selectedAudit.ratingLabel}) · ${selectedAudit.verifiedCount}/${selectedAudit.totalIndicators} Indikator Terverifikasi`,
    marginX + 36,
    44.3
  );

  // 4 Score Cards
  const kpiY = 49;
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const cards = [
    { label: 'SKOR AUDIT TERPADU', val: `${selectedAudit.compositeScore.toFixed(1)} / 100`, sub: `Rating ${selectedAudit.ratingCode}` },
    { label: "E · EKOLOGI (BI'AH)", val: `${selectedAudit.environmentalScore.toFixed(1)}`, sub: 'SDG 6, 7, 11, 12, 13' },
    { label: 'S · SOSIAL & UMAT', val: `${selectedAudit.socialScore.toFixed(1)}`, sub: "Nafs, 'Aql, Nasl, Mal" },
    { label: 'G · TATA KELOLA', val: `${selectedAudit.governanceScore.toFixed(1)}`, sub: 'Ad-Din · SDG 16, 17' },
  ];

  cards.forEach((c, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, kpiY, kpiW, 16, 1.4, 1.4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x + 2.8, kpiY + 4.5);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(idx === 0 ? 4 : 15, idx === 0 ? 120 : 23, idx === 0 ? 87 : 42);
    doc.text(c.val, x + 2.8, kpiY + 10.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(c.sub, x + 2.8, kpiY + 14.2);
  });

  // Table 1: 9 Audit Indicators
  let cursorY = 71;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('A. Lembar Kertas Kerja Audit 9 Indikator ESG × Maqashid Syariah', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.2,
    margin: { left: marginX, right: marginX },
    head: [['Kode', 'Pilar', 'Indikator Audit & Maqashid', 'Bukti Terukur / Catatan', 'Skor', 'Status']],
    body: selectedAudit.indicators.map(ind => [
      ind.code,
      ind.pillarLabel,
      `${ind.title}\n(${ind.maqashidDimension} · ${ind.sdgTargets})`,
      ind.note ? `${ind.evidenceMetric}\nCatatan: ${ind.note}` : ind.evidenceMetric,
      ind.score.toFixed(1),
      ind.status,
    ]),
    theme: 'grid',
    styles: { fontSize: 6.9, cellPadding: 1.9, textColor: [30, 41, 59], lineColor: [226, 232, 240], lineWidth: 0.15 },
    headStyles: { fillColor: [4, 120, 87], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.9 },
    columnStyles: {
      0: { halign: 'center', font: 'courier', fontStyle: 'bold', cellWidth: 11 },
      1: { cellWidth: 22 },
      2: { cellWidth: 58 },
      3: { cellWidth: 52 },
      4: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 13 },
      5: { halign: 'center', cellWidth: 26 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const t1Final = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof t1Final === 'number') cursorY = t1Final;

  // Table 2: Comparative ESG Audit Ranking across filtered branches
  if (cursorY + 50 > pageHeight - 25) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 6.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('B. Pemeringkatan Evaluasi Keberlanjutan ESG Antar Cabang', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.2,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Kode', 'Nama Cabang', 'E (Ekologi)', 'S (Sosial)', 'G (Tata Kelola)', 'Skor ESG', 'Rating', 'Verifikasi']],
    body: allAudits.map((a, idx) => [
      String(idx + 1),
      a.branch.code,
      a.branch.name,
      a.environmentalScore.toFixed(1),
      a.socialScore.toFixed(1),
      a.governanceScore.toFixed(1),
      a.compositeScore.toFixed(1),
      a.ratingCode,
      `${a.verifiedCount}/${a.totalIndicators}`,
    ]),
    theme: 'striped',
    styles: { fontSize: 6.9, cellPadding: 1.8, textColor: [30, 41, 59], lineColor: [226, 232, 240], lineWidth: 0.15 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { font: 'courier', cellWidth: 20 },
      2: { fontStyle: 'bold', cellWidth: 50 },
      3: { halign: 'right', font: 'courier', cellWidth: 19 },
      4: { halign: 'right', font: 'courier', cellWidth: 18 },
      5: { halign: 'right', font: 'courier', cellWidth: 22 },
      6: { halign: 'right', font: 'courier', fontStyle: 'bold', cellWidth: 16, textColor: [4, 120, 87] },
      7: { halign: 'center', font: 'courier', fontStyle: 'bold', cellWidth: 13 },
      8: { halign: 'center', font: 'courier', cellWidth: 16 },
    },
    didDrawPage: data => {
      if (data.cursor) cursorY = data.cursor.y;
    },
  });

  const t2Final = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  if (typeof t2Final === 'number') cursorY = t2Final;

  // Signature block
  if (cursorY + 50 > pageHeight - 16) {
    doc.addPage();
    cursorY = 18;
  } else {
    cursorY += 7;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, cursorY, contentWidth, 12, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(4, 120, 87);
  doc.text('VERIFIKASI ELEKTRONIK AUDIT ESG & MAQASHID (SHA-256)', marginX + 3, cursorY + 4.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Hash Berita Acara : ${sigHash}`, marginX + 3, cursorY + 9);

  const sigY = cursorY + 17;
  const rightX = pageWidth - marginX - 44;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${sig.citySigned}, ${dateID}`, rightX, sigY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sig.signerRole, rightX, sigY + 4, { align: 'center' });
  drawAuditSignature(doc, rightX + 6, sigY + 14);
  drawAuditStamp(doc, rightX - 19, sigY + 15.5, String(now.getFullYear()));
  doc.setDrawColor(148, 163, 184);
  doc.line(rightX - 34, sigY + 25, rightX + 34, sigY + 25);
  doc.setFontSize(7.8);
  doc.text(sig.signerName, rightX, sigY + 29, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.7);
  doc.setTextColor(4, 120, 87);
  doc.text(`NBM: ${sig.signerNbm} · TTE Audit Sah`, rightX, sigY + 32.5, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(`Audit ESG & Maqashid Syariah Terpadu · ${sig.documentNumber}`, marginX, pageHeight - 7);
    doc.setFont('courier', 'bold');
    doc.text(`Hal. ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const filename = `Audit_ESG_Maqashid_${selectedAudit.branch.code}_${exportOptions.startDate}_sd_${exportOptions.endDate}.pdf`;
  doc.save(filename);
  return filename;
}

export function exportBranchEsgAuditXLSX(params: {
  selectedAudit: BranchEsgAuditSummary;
  allAudits: BranchEsgAuditSummary[];
  exportOptions: BranchExportOptions;
}): string {
  const { selectedAudit, allAudits, exportOptions } = params;
  const wb = XLSX.utils.book_new();

  const sheet1 = XLSX.utils.aoa_to_sheet([
    ['KERTAS KERJA AUDIT ESG & MAQASHID SYARIAH TERPADU'],
    [`Unit: ${selectedAudit.branch.name} (${selectedAudit.branch.code}) | Provinsi: ${selectedAudit.branch.province}`],
    [`Periode: ${exportOptions.periodLabel} (${exportOptions.startDate} s.d. ${exportOptions.endDate})`],
    [],
    ['Skor Audit Terpadu', selectedAudit.compositeScore, `Rating ${selectedAudit.ratingCode} (${selectedAudit.ratingLabel})`],
    ['Environmental (E)', selectedAudit.environmentalScore, "Hifz Al-Bi'ah"],
    ['Social (S)', selectedAudit.socialScore, "Hifz An-Nafs, Al-'Aql, An-Nasl, Al-Mal"],
    ['Governance (G)', selectedAudit.governanceScore, 'Hifz Ad-Din · SDG 16 & 17'],
    ['Status Verifikasi', `${selectedAudit.verifiedCount} / ${selectedAudit.totalIndicators} Indikator Terverifikasi`, ''],
    [],
    ['Kode', 'Pilar ESG', 'Indikator Audit', 'Dimensi Maqashid', 'Target SDGs', 'Skor Baseline', 'Skor Audit', 'Status Verifikasi', 'Bukti Terukur', 'Catatan Auditor', 'Rekomendasi Tindak Lanjut'],
    ...selectedAudit.indicators.map(ind => [
      ind.code,
      ind.pillarLabel,
      ind.title,
      ind.maqashidDimension,
      ind.sdgTargets,
      ind.baselineScore,
      ind.score,
      ind.status,
      ind.evidenceMetric,
      ind.note || '-',
      ind.recommendation,
    ]),
  ]);
  sheet1['!cols'] = [
    { wch: 8 },
    { wch: 16 },
    { wch: 38 },
    { wch: 24 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 32 },
    { wch: 28 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, sheet1, 'Kertas Kerja Audit');

  const sheet2 = XLSX.utils.aoa_to_sheet([
    ['PERINGKAT AUDIT ESG & MAQASHID SYARIAH ANTAR CABANG'],
    [`Periode: ${exportOptions.periodLabel}`],
    [],
    ['Peringkat', 'Kode Cabang', 'Nama Cabang', 'Provinsi', 'E (Ekologi)', 'S (Sosial)', 'G (Tata Kelola)', 'Skor Terpadu', 'Rating', 'Terverifikasi'],
    ...allAudits.map((a, idx) => [
      idx + 1,
      a.branch.code,
      a.branch.name,
      a.branch.province,
      a.environmentalScore,
      a.socialScore,
      a.governanceScore,
      a.compositeScore,
      `${a.ratingCode} (${a.ratingLabel})`,
      `${a.verifiedCount}/${a.totalIndicators}`,
    ]),
  ]);
  sheet2['!cols'] = [
    { wch: 10 },
    { wch: 14 },
    { wch: 30 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, sheet2, 'Peringkat ESG Cabang');

  const filename = `Audit_ESG_Maqashid_${selectedAudit.branch.code}_${exportOptions.startDate}_sd_${exportOptions.endDate}.xlsx`;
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
