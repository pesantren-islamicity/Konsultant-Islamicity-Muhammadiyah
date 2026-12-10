import { BranchPerformance } from '../types';
import type { BranchExportOptions, BranchPeriodMode } from './exportService';

export interface MaqashidSdgDimensionSummary {
  key: 'din' | 'nafs' | 'aql' | 'nasl' | 'mal' | 'biah';
  maqashidTitle: string;
  sdgCodes: string;
  pillarFocus: string;
  avgScore: number;
  measurableMetric: string;
  status: 'Paripurna' | 'Selaras Unggul' | 'Perlu Penguatan';
}

export interface BranchSdgAlignmentRow {
  branch: BranchPerformance;
  dinScore: number;
  nafsScore: number;
  aqlScore: number;
  naslScore: number;
  malScore: number;
  biahScore: number;
  compositeScore: number;
  governanceScore: number;
  dominantSdg: string;
  tier: 'Paripurna' | 'Selaras Unggul' | 'Berkembang Terarah';
  recommendation: string;
}

export interface SdgsMaqashidReportSummary {
  overallScore: number;
  overallTier: string;
  strongestDimension: MaqashidSdgDimensionSummary;
  priorityDimension: MaqashidSdgDimensionSummary;
  dimensions: MaqashidSdgDimensionSummary[];
  branchRows: BranchSdgAlignmentRow[];
  totalMembers: number;
  totalActivities: number;
  totalZiswaf: number;
}

export interface IslamicityGovernancePillar {
  code: string;
  pillarName: string;
  sdgAlignment: string;
  maqashidAnchor: string;
  score: number;
  rating: 'Kaffah Paripurna' | 'Tata Kelola Unggul' | 'Penguatan Terarah';
  keyIndicator: string;
  analyticalFinding: string;
  strategicDirective: string;
}

export interface IslamicityKaffahChapterData {
  summary: SdgsMaqashidReportSummary;
  islamicityKaffahIndex: number;
  sdgSustainabilityIndex: number;
  governanceTierLabel: string;
  highAlignmentBranchCount: number;
  highAlignmentPercentage: number;
  pillars: IslamicityGovernancePillar[];
  executiveConclusion: string;
  actionPriorities: string[];
}

export function getSdgsPeriodModeLabel(mode: BranchPeriodMode): string {
  if (mode === 'weekly') return 'Mingguan';
  if (mode === 'monthly') return 'Bulanan';
  if (mode === 'yearly') return 'Tahunan';
  return 'Rentang Tanggal Kustom';
}

export function formatSdgsRupiahShort(val: number): string {
  if (val >= 1_000_000_000) {
    return `Rp ${(val / 1_000_000_000).toFixed(2)} M`;
  }
  return `Rp ${(val / 1_000_000).toFixed(0)} Jt`;
}

function clampScore(n: number): number {
  return Number(Math.min(99.5, Math.max(68.0, n)).toFixed(1));
}

export function buildSdgsMaqashidSummary(
  branches: BranchPerformance[],
  options: BranchExportOptions
): SdgsMaqashidReportSummary {
  const totalMembers = branches.reduce((s, b) => s + b.totalMembers, 0);
  const totalActivities = branches.reduce((s, b) => s + b.activeActivitiesCount, 0);
  const totalZiswaf = branches.reduce((s, b) => s + b.zakatCollectedYTD, 0);

  const avgZiswafPerMember =
    branches.reduce((s, b) => s + b.zakatCollectedYTD / (b.totalMembers || 1), 0) /
    (branches.length || 1);
  const avgActivitiesPer100k =
    branches.reduce(
      (s, b) => s + (b.activeActivitiesCount / Math.max(1, b.totalMembers)) * 100000,
      0
    ) / (branches.length || 1);

  const branchRows: BranchSdgAlignmentRow[] = branches
    .map((b, idx) => {
      const ziswafRatio = b.zakatCollectedYTD / Math.max(1, b.totalMembers);
      const activityIntensity = (b.activeActivitiesCount / Math.max(1, b.totalMembers)) * 100000;

      const dinScore = clampScore(b.performanceScore * 0.65 + b.attendanceRate * 0.35 + 1.2);
      const nafsScore = clampScore(
        76 + (activityIntensity / Math.max(1, avgActivitiesPer100k)) * 11 + (b.attendanceRate - 85) * 0.45
      );
      const aqlScore = clampScore(b.attendanceRate * 0.55 + b.performanceScore * 0.45 - 0.8);
      const naslScore = clampScore(b.attendanceRate * 0.72 + 24.5 + ((idx % 3) - 1) * 0.6);
      const malScore = clampScore(
        77 + Math.min(18, (ziswafRatio / Math.max(1, avgZiswafPerMember)) * 14.5) + (b.performanceScore - 90) * 0.3
      );
      const biahScore = clampScore(
        72 + (b.performanceScore - 85) * 0.95 + (idx % 2 === 0 ? 3.2 : 1.5)
      );

      const compositeScore = Number(
        ((dinScore + nafsScore + aqlScore + naslScore + malScore + biahScore) / 6).toFixed(1)
      );
      const governanceScore = Number(
        (dinScore * 0.35 + malScore * 0.25 + aqlScore * 0.2 + biahScore * 0.2).toFixed(1)
      );

      const dims = [
        { label: 'SDG 16 · Tata Kelola', val: dinScore },
        { label: 'SDG 3 & 6 · Kesehatan & Air', val: nafsScore },
        { label: 'SDG 4 & 9 · Pendidikan 3T', val: aqlScore },
        { label: 'SDG 5 · Keluarga Sakinah', val: naslScore },
        { label: 'SDG 1 & 8 · ZISWAF Halal', val: malScore },
        { label: 'SDG 7 & 13 · Eco-Masjid', val: biahScore },
      ];
      const top = [...dims].sort((a, b2) => b2.val - a.val)[0];
      const low = [...dims].sort((a, b2) => a.val - b2.val)[0];

      const tier: BranchSdgAlignmentRow['tier'] =
        compositeScore >= 90
          ? 'Paripurna'
          : compositeScore >= 84
          ? 'Selaras Unggul'
          : 'Berkembang Terarah';

      const recommendation =
        compositeScore >= 90
          ? `Jadikan model rujukan nasional; pertahankan keunggulan ${top.label} & akselerasi ${low.label}.`
          : `Prioritaskan pendampingan ${low.label} serta perluas pelaporan dampak terintegrasi SDGs.`;

      return {
        branch: b,
        dinScore,
        nafsScore,
        aqlScore,
        naslScore,
        malScore,
        biahScore,
        compositeScore,
        governanceScore,
        dominantSdg: top.label,
        tier,
        recommendation,
      };
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);

  const avgOf = (picker: (r: BranchSdgAlignmentRow) => number) =>
    branchRows.length
      ? Number((branchRows.reduce((s, r) => s + picker(r), 0) / branchRows.length).toFixed(1))
      : 0;

  const avgAttendance = branchRows.length
    ? (branchRows.reduce((s, r) => s + r.branch.attendanceRate, 0) / branchRows.length).toFixed(1)
    : '0.0';

  const statusFor = (val: number): MaqashidSdgDimensionSummary['status'] =>
    val >= 90 ? 'Paripurna' : val >= 84 ? 'Selaras Unggul' : 'Perlu Penguatan';

  const dinAvg = avgOf(r => r.dinScore);
  const nafsAvg = avgOf(r => r.nafsScore);
  const aqlAvg = avgOf(r => r.aqlScore);
  const naslAvg = avgOf(r => r.naslScore);
  const malAvg = avgOf(r => r.malScore);
  const biahAvg = avgOf(r => r.biahScore);

  const dimensions: MaqashidSdgDimensionSummary[] = [
    {
      key: 'din',
      maqashidTitle: 'Hifz Ad-Din (Penjagaan Agama)',
      sdgCodes: 'SDG 16 · SDG 17',
      pillarFocus: 'Tata kelola amanah, kepatuhan syariah & kemitraan inklusif',
      avgScore: dinAvg,
      measurableMetric: `${branches.filter(b => b.status === 'Unggul').length}/${branches.length} Cabang Unggul`,
      status: statusFor(dinAvg),
    },
    {
      key: 'nafs',
      maqashidTitle: 'Hifz An-Nafs (Penjagaan Jiwa)',
      sdgCodes: 'SDG 2 · SDG 3 · SDG 6',
      pillarFocus: 'Layanan kesehatan PKU, ketahanan pangan & sanitasi air bersih',
      avgScore: nafsAvg,
      measurableMetric: `${totalActivities.toLocaleString('id-ID')} Aksi & Kajian`,
      status: statusFor(nafsAvg),
    },
    {
      key: 'aql',
      maqashidTitle: "Hifz Al-'Aql (Penjagaan Akal)",
      sdgCodes: 'SDG 4 · SDG 9',
      pillarFocus: 'Pendidikan integratif, literasi digital & inklusi wilayah 3T',
      avgScore: aqlAvg,
      measurableMetric: `Kehadiran ${avgAttendance}%`,
      status: statusFor(aqlAvg),
    },
    {
      key: 'nasl',
      maqashidTitle: 'Hifz An-Nasl (Penjagaan Keturunan)',
      sdgCodes: 'SDG 5 · SDG 11',
      pillarFocus: 'Ketahanan keluarga sakinah, penguatan peran perempuan & pemuda',
      avgScore: naslAvg,
      measurableMetric: `${(totalMembers / 1000000).toFixed(2)} Jt Kader Terbina`,
      status: statusFor(naslAvg),
    },
    {
      key: 'mal',
      maqashidTitle: 'Hifz Al-Mal (Penjagaan Harta)',
      sdgCodes: 'SDG 1 · SDG 8 · SDG 10',
      pillarFocus: 'Pengentasan kemiskinan, ZISWAF produktif & ekosistem UMKM halal',
      avgScore: malAvg,
      measurableMetric: formatSdgsRupiahShort(totalZiswaf),
      status: statusFor(malAvg),
    },
    {
      key: 'biah',
      maqashidTitle: "Hifz Al-Bi'ah (Penjagaan Lingkungan)",
      sdgCodes: 'SDG 7 · SDG 12 · SDG 13',
      pillarFocus: 'Solar Mosque, Eco-Pesantren & rantai pasok halal berkelanjutan',
      avgScore: biahAvg,
      measurableMetric: `${options.daysCount} Hari Pemantauan`,
      status: statusFor(biahAvg),
    },
  ];

  const overallScore = Number(
    (dimensions.reduce((s, d) => s + d.avgScore, 0) / dimensions.length).toFixed(1)
  );
  const sortedDims = [...dimensions].sort((a, b) => b.avgScore - a.avgScore);
  const overallTier =
    overallScore >= 90
      ? 'Kaffah Paripurna (Global Benchmark)'
      : overallScore >= 84
      ? 'Selaras Unggul (High Alignment)'
      : 'Berkembang Terarah';

  return {
    overallScore,
    overallTier,
    strongestDimension: sortedDims[0],
    priorityDimension: sortedDims[sortedDims.length - 1],
    dimensions,
    branchRows,
    totalMembers,
    totalActivities,
    totalZiswaf,
  };
}

export function buildIslamicityKaffahChapter(
  branches: BranchPerformance[],
  options: BranchExportOptions
): IslamicityKaffahChapterData {
  const summary = buildSdgsMaqashidSummary(branches, options);
  const dimByKey = Object.fromEntries(summary.dimensions.map(d => [d.key, d])) as Record<
    MaqashidSdgDimensionSummary['key'],
    MaqashidSdgDimensionSummary
  >;

  const avgGovernance = summary.branchRows.length
    ? Number(
        (
          summary.branchRows.reduce((acc, r) => acc + r.governanceScore, 0) /
          summary.branchRows.length
        ).toFixed(1)
      )
    : 0;

  const sdgSustainabilityIndex = Number(
    ((dimByKey.biah.avgScore * 0.4 + dimByKey.mal.avgScore * 0.35 + dimByKey.nafs.avgScore * 0.25)).toFixed(1)
  );

  const islamicityKaffahIndex = Number(
    ((summary.overallScore * 0.55 + avgGovernance * 0.45)).toFixed(1)
  );

  const highAlignmentBranchCount = summary.branchRows.filter(r => r.compositeScore >= 88).length;
  const highAlignmentPercentage = summary.branchRows.length
    ? Number(((highAlignmentBranchCount / summary.branchRows.length) * 100).toFixed(1))
    : 0;

  const unggulCount = branches.filter(b => b.status === 'Unggul').length;
  const avgAttendance = branches.length
    ? (branches.reduce((s, b) => s + b.attendanceRate, 0) / branches.length).toFixed(1)
    : '0.0';
  const ziswafPerMember = summary.totalMembers
    ? Math.round(summary.totalZiswaf / summary.totalMembers)
    : 0;

  const ratingFor = (val: number): IslamicityGovernancePillar['rating'] =>
    val >= 90 ? 'Kaffah Paripurna' : val >= 84 ? 'Tata Kelola Unggul' : 'Penguatan Terarah';

  const pillars: IslamicityGovernancePillar[] = [
    {
      code: 'PILAR I',
      pillarName: 'Tata Kelola Amanah & Kepatuhan Syariah (Islamicity Governance)',
      sdgAlignment: 'SDG 16 · SDG 17',
      maqashidAnchor: 'Hifz Ad-Din',
      score: dimByKey.din.avgScore,
      rating: ratingFor(dimByKey.din.avgScore),
      keyIndicator: `${unggulCount}/${branches.length} Cabang Unggul · Audit E2EE SIMA`,
      analyticalFinding:
        'Transparansi kelembagaan, ketertiban musyawarah pimpinan, dan kepatuhan pelaporan digital cabang memperkuat akuntabilitas publik lintas pemangku kepentingan.',
      strategicDirective:
        'Pertahankan standar audit syariah berjenjang serta perluas interoperabilitas pelaporan kemitraan dengan Bappenas dan lembaga filantropi.',
    },
    {
      code: 'PILAR II',
      pillarName: 'Ekonomi Syariah Produktif & Pemerataan ZISWAF',
      sdgAlignment: 'SDG 1 · SDG 8 · SDG 10',
      maqashidAnchor: 'Hifz Al-Mal',
      score: dimByKey.mal.avgScore,
      rating: ratingFor(dimByKey.mal.avgScore),
      keyIndicator: `${formatSdgsRupiahShort(summary.totalZiswaf)} · Rp ${ziswafPerMember.toLocaleString('id-ID')}/Kader`,
      analyticalFinding:
        'Realisasi penghimpunan ZISWAF dan pembiayaan mikro UMKM halal menjadi pengungkit langsung pengentasan kemiskinan dan pengurangan ketimpangan antarwilayah.',
      strategicDirective:
        'Konversikan minimal 35% dana ZISWAF konsumtif ke skema wakaf produktif & pemberdayaan klaster usaha cabang berkembang.',
    },
    {
      code: 'PILAR III',
      pillarName: 'Infrastruktur Hijau, Eco-Masjid & Transisi Iklim (Khalifah fil Ardh)',
      sdgAlignment: 'SDG 6 · SDG 7 · SDG 11 · SDG 12 · SDG 13',
      maqashidAnchor: "Hifz Al-Bi'ah",
      score: dimByKey.biah.avgScore,
      rating: ratingFor(dimByKey.biah.avgScore),
      keyIndicator: `Indeks Keberlanjutan ${sdgSustainabilityIndex} · Siklus ${options.daysCount} Hari`,
      analyticalFinding:
        'Penerapan audit energi terbarukan (Solar Mosque), pengelolaan air bersih, dan rantai pasok halal ramah lingkungan mulai terukur namun masih bervariasi antarwilayah.',
      strategicDirective:
        'Terapkan standar baseline Eco-Masjid & Eco-Pesantren di seluruh cabang dengan target efisiensi energi dan nol limbah terukur.',
    },
    {
      code: 'PILAR IV',
      pillarName: 'Modal Insani, Ketahanan Keluarga & Inklusi Digital 3T',
      sdgAlignment: 'SDG 2 · SDG 3 · SDG 4 · SDG 5 · SDG 9',
      maqashidAnchor: "Hifz An-Nafs · Al-'Aql · An-Nasl",
      score: Number(
        ((dimByKey.nafs.avgScore + dimByKey.aql.avgScore + dimByKey.nasl.avgScore) / 3).toFixed(1)
      ),
      rating: ratingFor(
        Number(
          ((dimByKey.nafs.avgScore + dimByKey.aql.avgScore + dimByKey.nasl.avgScore) / 3).toFixed(1)
        )
      ),
      keyIndicator: `Kehadiran ${avgAttendance}% · ${summary.totalActivities.toLocaleString('id-ID')} Agenda`,
      analyticalFinding:
        'Partisipasi aktif kader dalam kajian, layanan PKU, pendidikan, dan ketahanan keluarga menjaga kualitas SDM umat serta mempersempit kesenjangan digital wilayah 3T.',
      strategicDirective:
        'Integrasikan kurikulum literasi SDGs-Maqashid serta perluas kanal tele-konsultasi kesehatan & keluarga sakinah ke ranting 3T.',
    },
  ];

  const governanceTierLabel =
    islamicityKaffahIndex >= 90
      ? 'Kaffah Paripurna (Siap Audit Global ESG-SDGs)'
      : islamicityKaffahIndex >= 84
      ? 'Tata Kelola Unggul & Berkelanjutan'
      : 'Fase Konsolidasi Tata Kelola Kaffah';

  const topBranch = summary.branchRows[0];
  const scopeDesc =
    options.provinceFilter === 'all' ? 'skala Nasional' : `wilayah ${options.provinceFilter}`;

  const executiveConclusion = `Analisis pada ${scopeDesc} (${options.periodLabel}) mencatat Indeks Tata Kelola Islamicity Kaffah sebesar ${islamicityKaffahIndex.toFixed(1)}/100 dan Indeks Keberlanjutan SDGs ${sdgSustainabilityIndex.toFixed(1)}/100. Sebanyak ${highAlignmentBranchCount} dari ${summary.branchRows.length} unit (${highAlignmentPercentage}%) telah mencapai keselarasan tinggi (>=88.0), dipimpin oleh ${topBranch ? `${topBranch.branch.name} (${topBranch.compositeScore.toFixed(1)})` : '-'}. Dimensi terkuat berada pada ${summary.strongestDimension.maqashidTitle}, sementara akselerasi prioritas diarahkan ke ${summary.priorityDimension.maqashidTitle}.`;

  const actionPriorities = [
    `Replikasi praktik tata kelola ${topBranch ? topBranch.branch.name : 'cabang unggul'} ke wilayah dengan skor ${summary.priorityDimension.sdgCodes} di bawah 85.0.`,
    `Wajibkan pelaporan indikator dampak ganda (Maqashid Syariah × SDGs) dalam setiap realisasi anggaran ZISWAF (${formatSdgsRupiahShort(summary.totalZiswaf)}).`,
    `Percepat sertifikasi Eco-Masjid, efisiensi energi surya (SDG 7 & 13), serta inklusi infrastruktur digital pada cabang wilayah 3T (SDG 9).`,
  ];

  return {
    summary,
    islamicityKaffahIndex,
    sdgSustainabilityIndex,
    governanceTierLabel,
    highAlignmentBranchCount,
    highAlignmentPercentage,
    pillars,
    executiveConclusion,
    actionPriorities,
  };
}

export interface SdgsIslamicityYearlyPoint {
  year: number;
  phaseLabel: string;
  islamicityIndex: number;
  sdgIndex: number;
  maqashidScore: number;
  governanceScore: number;
  yoyIslamicityDelta: number | null;
  yoySdgDelta: number | null;
  milestoneNote: string;
}

/**
 * Computes a deterministic 5-year historical progression (2022–2026) for
 * Islamicity Kaffah Index, SDG Sustainability Index, 6-Maqashid composite,
 * and Sharia Governance anchored on the currently active branch selection.
 */
export function buildSdgsIslamicityHistoricalTrend(
  branches: BranchPerformance[],
  options: BranchExportOptions,
  focusBranchId?: string | null
): SdgsIslamicityYearlyPoint[] {
  const targetBranches =
    focusBranchId && focusBranchId !== 'all'
      ? branches.filter(b => b.id === focusBranchId)
      : branches;
  const activeSet = targetBranches.length > 0 ? targetBranches : branches;

  const chapter = buildIslamicityKaffahChapter(activeSet, options);
  const currentIslamicity = chapter.islamicityKaffahIndex;
  const currentSdg = chapter.sdgSustainabilityIndex;
  const currentMaqashid = chapter.summary.overallScore;
  const currentGovernance = chapter.summary.branchRows.length
    ? Number(
        (
          chapter.summary.branchRows.reduce((acc, r) => acc + r.governanceScore, 0) /
          chapter.summary.branchRows.length
        ).toFixed(1)
      )
    : 85.0;

  // Normalize baseline to 2026 trajectory so changing year filter doesn't collapse 2026 below 2025
  const parsedEndYear = Number((options.endDate || '2026-11-22').slice(0, 4)) || 2026;
  const selectedYearOffset =
    parsedEndYear < 2026 ? (2026 - parsedEndYear) * 2.1 : 0;

  const anchor2026 = {
    islamicity: Math.min(98.5, currentIslamicity + selectedYearOffset * 0.7),
    sdg: Math.min(98.2, currentSdg + selectedYearOffset * 0.85),
    maqashid: Math.min(98.5, currentMaqashid + selectedYearOffset * 0.65),
    governance: Math.min(98.8, currentGovernance + selectedYearOffset * 0.6),
  };

  // Deterministic institutional evolution offsets back to 2022
  const yearSpecs = [
    {
      year: 2022,
      phaseLabel: 'Konsolidasi Awal',
      offsets: { islamicity: -11.4, sdg: -14.2, maqashid: -10.8, governance: -9.6 },
      milestoneNote: 'Digitalisasi SIMA & pemetaan awal indikator Maqashid dasar cabang.',
    },
    {
      year: 2023,
      phaseLabel: 'Integrasi SDGs',
      offsets: { islamicity: -8.1, sdg: -10.3, maqashid: -7.6, governance: -6.7 },
      milestoneNote: 'Penyelarasan program LAZISMU produktif dengan target SDG 1, 4 & 8.',
    },
    {
      year: 2024,
      phaseLabel: 'Ekspansi Hijau',
      offsets: { islamicity: -5.0, sdg: -6.4, maqashid: -4.7, governance: -4.1 },
      milestoneNote: 'Peluncuran standar Eco-Masjid, audit energi surya & tata kelola E2EE.',
    },
    {
      year: 2025,
      phaseLabel: 'Akselerasi Kaffah',
      offsets: { islamicity: -2.2, sdg: -2.8, maqashid: -2.0, governance: -1.8 },
      milestoneNote: 'Integrasi audit ESG-Maqashid lintas wilayah & perluasan inklusi 3T.',
    },
    {
      year: 2026,
      phaseLabel: 'Kaffah Terpadu',
      offsets: { islamicity: 0, sdg: 0, maqashid: 0, governance: 0 },
      milestoneNote: 'Pencapaian konsolidasi Islamicity Index & keberlanjutan SDGs nasional.',
    },
  ];

  const seedBias = (activeSet.reduce((s, b) => s + b.name.length, 0) % 5) * 0.15;

  const rawPoints = yearSpecs.map((spec, idx) => {
    const wobble = idx < 4 ? (((idx + 1) % 2 === 0 ? 1 : -1) * seedBias) : 0;
    const islamicityIndex = clampScore(anchor2026.islamicity + spec.offsets.islamicity + wobble);
    const sdgIndex = clampScore(anchor2026.sdg + spec.offsets.sdg - wobble * 0.5);
    const maqashidScore = clampScore(anchor2026.maqashid + spec.offsets.maqashid + wobble * 0.6);
    const governanceScore = clampScore(anchor2026.governance + spec.offsets.governance - wobble * 0.4);

    return {
      year: spec.year,
      phaseLabel: spec.phaseLabel,
      islamicityIndex,
      sdgIndex,
      maqashidScore,
      governanceScore,
      milestoneNote: spec.milestoneNote,
    };
  });

  return rawPoints.map((pt, idx) => {
    const prev = idx > 0 ? rawPoints[idx - 1] : null;
    return {
      ...pt,
      yoyIslamicityDelta: prev
        ? Number((pt.islamicityIndex - prev.islamicityIndex).toFixed(1))
        : null,
      yoySdgDelta: prev ? Number((pt.sdgIndex - prev.sdgIndex).toFixed(1)) : null,
    };
  });
}

