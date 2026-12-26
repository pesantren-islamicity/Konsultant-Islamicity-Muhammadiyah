import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Download,
  X,
  Check,
  Building2,
  MapPin,
  Calendar,
  Users,
  Wallet,
  ChevronRight,
  LayoutGrid,
  List,
  RotateCcw,
  ClipboardList,
  Send
} from 'lucide-react';
import {
  WaqfDevelopmentProject,
  WaqfDevelopmentStage,
  WaqfAssetDevCategory,
  Language
} from '../../types';
import {
  WAQF_STAGE_ORDER,
  WAQF_STAGE_LABELS,
  WAQF_REGIONS,
  computeProjectProgress
} from '../../data/mockWaqfDevelopment';
import { HealthFacilityProgressChart } from './HealthFacilityProgressChart';

interface AssetDevelopmentTrackerProps {
  projects: WaqfDevelopmentProject[];
  onProjectsChange: (projects: WaqfDevelopmentProject[]) => void;
  onNotify?: (title: string, body: string) => void;
  language: Language;
}

type SortKey = 'progress_desc' | 'progress_asc' | 'budget_desc' | 'beneficiaries_desc';

const CATEGORY_OPTIONS: WaqfAssetDevCategory[] = [
  'Rumah Sakit PKU',
  'Klinik Pratama/Utama',
  'Pendidikan & Pesantren',
  'Agribisnis & Ritel',
];

function formatBillionIdr(amount: number): string {
  const m = amount / 1_000_000_000;
  if (m >= 1) {
    return `Rp ${m.toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  }
  const jt = amount / 1_000_000;
  return `Rp ${jt.toLocaleString('id-ID', { maximumFractionDigits: 0 })} Jt`;
}

function getStageTextColor(stage: WaqfDevelopmentStage): string {
  switch (stage) {
    case 'operasional':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'pengadaan_alat':
      return 'text-teal-700 dark:text-teal-400';
    case 'konstruksi':
      return 'text-amber-700 dark:text-amber-400';
    case 'perizinan':
      return 'text-sky-700 dark:text-sky-400';
    case 'perencanaan':
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

function getStageBarColor(stage: WaqfDevelopmentStage): string {
  switch (stage) {
    case 'operasional':
      return 'bg-emerald-600';
    case 'pengadaan_alat':
      return 'bg-teal-600';
    case 'konstruksi':
      return 'bg-amber-500';
    case 'perizinan':
      return 'bg-sky-500';
    case 'perencanaan':
    default:
      return 'bg-slate-400';
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map(r => r.map(escapeCsvCell).join(','))].join(
      '\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const AssetDevelopmentTracker: React.FC<AssetDevelopmentTrackerProps> = ({
  projects,
  onProjectsChange,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('progress_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  // Detail drawer state
  const [budgetDraftBillion, setBudgetDraftBillion] = useState<string>('');
  const [logAuthor, setLogAuthor] = useState<string>('');
  const [logSummary, setLogSummary] = useState<string>('');

  // Add project form state
  const [formName, setFormName] = useState<string>('');
  const [formCategory, setFormCategory] = useState<WaqfAssetDevCategory>('Klinik Pratama/Utama');
  const [formRegion, setFormRegion] = useState<WaqfDevelopmentProject['region']>('Sumatera');
  const [formPwm, setFormPwm] = useState<string>('');
  const [formCity, setFormCity] = useState<string>('');
  const [formBudgetBillion, setFormBudgetBillion] = useState<string>('8.5');
  const [formTargetQuarter, setFormTargetQuarter] = useState<string>('Q4 2027');
  const [formPicName, setFormPicName] = useState<string>('');
  const [formCapacity, setFormCapacity] = useState<string>('');
  const [formBeneficiaries, setFormBeneficiaries] = useState<string>('5000');
  const [formError, setFormError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find(p => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  // Summary metrics
  const metrics = useMemo(() => {
    const count = projects.length;
    const avgProgress =
      count > 0 ? Math.round(projects.reduce((sum, p) => sum + p.progressPct, 0) / count) : 0;
    const totalBudget = projects.reduce((sum, p) => sum + p.budgetTotal, 0);
    const totalRealized = projects.reduce((sum, p) => sum + p.budgetRealized, 0);
    const budgetPct = totalBudget > 0 ? Math.round((totalRealized / totalBudget) * 100) : 0;
    const readyCount = projects.filter(
      p => p.stage === 'operasional' || p.stage === 'pengadaan_alat'
    ).length;
    const totalBeneficiaries = projects.reduce((sum, p) => sum + p.beneficiariesTarget, 0);
    return { count, avgProgress, totalBudget, totalRealized, budgetPct, readyCount, totalBeneficiaries };
  }, [projects]);

  // Regional stats
  const regionalStats = useMemo(() => {
    return WAQF_REGIONS.map(region => {
      const list = projects.filter(p => p.region === region);
      const avg =
        list.length > 0
          ? Math.round(list.reduce((sum, p) => sum + p.progressPct, 0) / list.length)
          : 0;
      const budget = list.reduce((sum, p) => sum + p.budgetTotal, 0);
      return { region, count: list.length, avg, budget };
    });
  }, [projects]);

  // Stage counts
  const stageStats = useMemo(() => {
    return WAQF_STAGE_ORDER.map(stage => ({
      stage,
      label: WAQF_STAGE_LABELS[stage],
      count: projects.filter(p => p.stage === stage).length,
    }));
  }, [projects]);

  // Filtered & sorted list
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter(p => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.pwm.toLowerCase().includes(q) ||
        p.picName.toLowerCase().includes(q);
      const matchesRegion = regionFilter === 'all' || p.region === regionFilter;
      const matchesStage = stageFilter === 'all' || p.stage === stageFilter;
      const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
      return matchesSearch && matchesRegion && matchesStage && matchesCategory;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'progress_asc':
          return a.progressPct - b.progressPct;
        case 'budget_desc':
          return b.budgetTotal - a.budgetTotal;
        case 'beneficiaries_desc':
          return b.beneficiariesTarget - a.beneficiariesTarget;
        case 'progress_desc':
        default:
          return b.progressPct - a.progressPct;
      }
    });
  }, [projects, searchQuery, regionFilter, stageFilter, categoryFilter, sortBy]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    regionFilter !== 'all' ||
    stageFilter !== 'all' ||
    categoryFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setRegionFilter('all');
    setStageFilter('all');
    setCategoryFilter('all');
  };

  const handleOpenProject = (project: WaqfDevelopmentProject) => {
    setSelectedProjectId(project.id);
    setBudgetDraftBillion((project.budgetRealized / 1_000_000_000).toFixed(2));
    setLogAuthor('');
    setLogSummary('');
  };

  const handleToggleMilestone = (projectId: string, milestoneId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const updated = projects.map(project => {
      if (project.id !== projectId) return project;
      const milestones = project.milestones.map(m => {
        if (m.id !== milestoneId) return m;
        const nextCompleted = !m.completed;
        return {
          ...m,
          completed: nextCompleted,
          completedDate: nextCompleted ? today : undefined,
        };
      });
      const { progressPct, stage } = computeProjectProgress(milestones);
      return {
        ...project,
        milestones,
        progressPct,
        stage,
      };
    });
    onProjectsChange(updated);
    const changed = updated.find(p => p.id === projectId);
    if (changed && onNotify) {
      onNotify(
        'Progres Aset Diperbarui',
        `${changed.name} kini berada pada progres ${changed.progressPct}% (${WAQF_STAGE_LABELS[changed.stage]}).`
      );
    }
  };

  const handleUpdateBudget = () => {
    if (!selectedProject) return;
    const parsedBillion = Number(budgetDraftBillion.replace(',', '.'));
    if (!Number.isFinite(parsedBillion) || parsedBillion < 0) return;
    const nextRealized = Math.round(parsedBillion * 1_000_000_000);
    const updated = projects.map(p =>
      p.id === selectedProject.id
        ? { ...p, budgetRealized: Math.min(nextRealized, p.budgetTotal * 1.2) }
        : p
    );
    onProjectsChange(updated);
    if (onNotify) {
      onNotify(
        'Realisasi Anggaran Disimpan',
        `Realisasi anggaran ${selectedProject.name} diperbarui menjadi ${formatBillionIdr(nextRealized)}.`
      );
    }
  };

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !logSummary.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const author = logAuthor.trim() || selectedProject.picName;
    const newLog = {
      id: `log-${Date.now()}`,
      date: today,
      author,
      summary: logSummary.trim(),
    };
    const updated = projects.map(p =>
      p.id === selectedProject.id ? { ...p, logs: [newLog, ...p.logs] } : p
    );
    onProjectsChange(updated);
    setLogSummary('');
    if (onNotify) {
      onNotify(
        'Catatan Lapangan Ditambahkan',
        `Laporan progres terbaru untuk ${selectedProject.code} telah tersimpan.`
      );
    }
  };

  const handleExportAllCsv = () => {
    const headers = [
      'Kode',
      'Nama Aset',
      'Kategori',
      'Wilayah',
      'PWM',
      'Kota',
      'Tahap',
      'Progres (%)',
      'Total Anggaran (Rp)',
      'Realisasi (Rp)',
      'Target Selesai',
      'PIC/Nazhir',
      'Target Penerima Manfaat/Th',
    ];
    const rows = filteredProjects.map(p => [
      p.code,
      p.name,
      p.category,
      p.region,
      p.pwm,
      p.city,
      WAQF_STAGE_LABELS[p.stage],
      p.progressPct,
      p.budgetTotal,
      p.budgetRealized,
      p.targetCompletion,
      p.picName,
      p.beneficiariesTarget,
    ]);
    downloadCsvFile('progres-pengembangan-aset-wakaf.csv', headers, rows);
  };

  const handleExportProjectCsv = (project: WaqfDevelopmentProject) => {
    const headers = ['No', 'Tahap', 'Milestone', 'Target Tanggal', 'Status', 'Tanggal Selesai', 'Penanggung Jawab'];
    const rows = project.milestones.map((m, idx) => [
      idx + 1,
      WAQF_STAGE_LABELS[m.phase],
      m.title,
      m.targetDate,
      m.completed ? 'Selesai' : 'Berjalan/Tertunda',
      m.completedDate || '-',
      m.owner,
    ]);
    downloadCsvFile(`milestone-${project.code.toLowerCase()}.csv`, headers, rows);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPwm.trim() || !formCity.trim()) {
      setFormError('Nama aset, wilayah PWM, dan kota wajib diisi.');
      return;
    }
    const parsedBudget = Number(formBudgetBillion.replace(',', '.'));
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setFormError('Total anggaran harus berupa angka lebih dari 0.');
      return;
    }
    const parsedBeneficiaries = Math.max(100, Math.round(Number(formBeneficiaries) || 2500));
    const nextNum = String(projects.length + 1).padStart(3, '0');
    const today = new Date().toISOString().slice(0, 10);

    const newProject: WaqfDevelopmentProject = {
      id: `wdev-${Date.now()}`,
      code: `WKF-DEV-${nextNum}`,
      name: formName.trim(),
      category: formCategory,
      region: formRegion,
      pwm: formPwm.trim(),
      city: formCity.trim(),
      stage: 'perencanaan',
      progressPct: 0,
      budgetTotal: Math.round(parsedBudget * 1_000_000_000),
      budgetRealized: 0,
      targetCompletion: formTargetQuarter.trim() || 'Q4 2027',
      startedAt: today,
      picName: formPicName.trim() || `MPKU ${formPwm.trim()}`,
      capacitySummary: formCapacity.trim() || 'Fasilitas layanan kesehatan/AUM wakaf produktif',
      beneficiariesTarget: parsedBeneficiaries,
      milestones: [
        {
          id: `m-${Date.now()}-1`,
          title: 'Studi kelayakan & perencanaan teknis (DED)',
          phase: 'perencanaan',
          targetDate: today,
          completed: false,
          owner: formPwm.trim(),
        },
        {
          id: `m-${Date.now()}-2`,
          title: 'Pengesahan Akta Ikrar Wakaf & PBG',
          phase: 'perizinan',
          targetDate: today,
          completed: false,
          owner: 'Majelis Pendayagunaan Wakaf',
        },
        {
          id: `m-${Date.now()}-3`,
          title: 'Konstruksi fisik struktur & interior utama',
          phase: 'konstruksi',
          targetDate: today,
          completed: false,
          owner: 'Tim Teknis Proyek',
        },
        {
          id: `m-${Date.now()}-4`,
          title: 'Pengadaan peralatan & kalibrasi standar',
          phase: 'pengadaan_alat',
          targetDate: today,
          completed: false,
          owner: 'Divisi Pengadaan',
        },
        {
          id: `m-${Date.now()}-5`,
          title: 'Izin operasional & pembukaan layanan umat',
          phase: 'operasional',
          targetDate: today,
          completed: false,
          owner: formPicName.trim() || formPwm.trim(),
        },
      ],
      logs: [
        {
          id: `l-${Date.now()}`,
          date: today,
          author: formPicName.trim() || formPwm.trim(),
          summary: 'Proyek pengembangan aset wakaf produktif baru didaftarkan pada sistem pemantauan.',
        },
      ],
    };

    onProjectsChange([newProject, ...projects]);
    setIsAddModalOpen(false);
    setFormName('');
    setFormPwm('');
    setFormCity('');
    setFormPicName('');
    setFormCapacity('');
    setFormError(null);
    if (onNotify) {
      onNotify(
        'Proyek Aset Wakaf Ditambahkan',
        `${newProject.name} (${newProject.code}) berhasil didaftarkan di wilayah ${newProject.region}.`
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rata-rata Progres Fisik</span>
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.avgProgress}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.count} proyek aktif di {WAQF_REGIONS.length} kawasan
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Realisasi Anggaran</span>
            <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatBillionIdr(metrics.totalRealized)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.budgetPct}% dari pagu {formatBillionIdr(metrics.totalBudget)}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Siap / Beroperasi</span>
            <ClipboardList className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.readyCount} / {metrics.count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Tahap pengadaan alat & operasional
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Target Penerima Manfaat</span>
            <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.totalBeneficiaries.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Estimasi pasien & penerima per tahun
          </div>
        </div>
      </div>

      {/* Interactive Recharts Completion Bar Chart for Healthcare Waqf Facilities */}
      <HealthFacilityProgressChart
        projects={projects}
        activeRegionFilter={regionFilter}
        onSelectProject={projectId => {
          const target = projects.find(p => p.id === projectId);
          if (target) handleOpenProject(target);
        }}
        onSelectRegion={region => setRegionFilter(region)}
      />

      {/* Interactive Regional Distribution & Stage Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Regional Progress Bars */}
        <div className="lg:col-span-7 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sebaran Progres Pengembangan per Kawasan
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Klik salah satu kawasan untuk memfilter daftar proyek RS PKU & klinik.
              </p>
            </div>
            {regionFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setRegionFilter('all')}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tampilkan semua
              </button>
            )}
          </div>

          <div className="space-y-3">
            {regionalStats.map(stat => {
              const isSelected = regionFilter === stat.region;
              return (
                <button
                  key={stat.region}
                  type="button"
                  onClick={() => setRegionFilter(isSelected ? 'all' : stat.region)}
                  className={`w-full text-start p-2.5 -mx-1 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      {stat.region}
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        · {stat.count} proyek
                      </span>
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {stat.avg}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        stat.avg >= 80
                          ? 'bg-emerald-600'
                          : stat.avg >= 50
                          ? 'bg-teal-600'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${stat.avg}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage Pipeline Filter */}
        <div className="lg:col-span-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tahapan Pengembangan
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Distribusi aset dari perencanaan hingga layanan aktif.
              </p>
            </div>
            {stageFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStageFilter('all')}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stageStats.map((item, idx) => {
              const isSelected = stageFilter === item.stage;
              const widthPct = metrics.count > 0 ? Math.round((item.count / metrics.count) * 100) : 0;
              return (
                <button
                  key={item.stage}
                  type="button"
                  onClick={() => setStageFilter(isSelected ? 'all' : item.stage)}
                  className={`w-full py-2.5 px-2.5 flex items-center justify-between gap-3 text-start transition-colors rounded-lg cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold ${getStageTextColor(item.stage)}`}>
                        {item.label}
                      </div>
                      <div className="mt-1 w-28 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getStageBarColor(item.stage)}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Controls & Toolbar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari RS PKU, klinik, kota, PWM..."
              className="w-full ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori aset"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Semua Kategori</option>
            {CATEGORY_OPTIONS.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortKey)}
            aria-label="Urutkan proyek"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="progress_desc">Progres Tertinggi</option>
            <option value="progress_asc">Progres Terendah</option>
            <option value="budget_desc">Anggaran Terbesar</option>
            <option value="beneficiaries_desc">Penerima Terbanyak</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Tampilan kartu"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Tampilan tabel"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportAllCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Proyek</span>
          </button>
        </div>
      </div>

      {/* Empty Filter Result */}
      {filteredProjects.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
          <Building2 className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Tidak ada proyek yang sesuai filter saat ini
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ubah kata kunci pencarian atau reset filter kawasan dan tahapan untuk menampilkan seluruh aset.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredProjects.map(project => {
            const doneCount = project.milestones.filter(m => m.completed).length;
            const nextMilestone = project.milestones.find(m => !m.completed);
            const budgetRatio =
              project.budgetTotal > 0
                ? Math.min(100, Math.round((project.budgetRealized / project.budgetTotal) * 100))
                : 0;

            return (
              <div
                key={project.id}
                onClick={() => handleOpenProject(project)}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenProject(project);
                  }
                }}
                className="group text-start p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 rounded-2xl transition-colors space-y-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {project.code}
                      </span>
                      {' · '}
                      {project.category}
                      {' · '}
                      {project.region}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                      {project.name}
                    </h4>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {project.pwm} · {project.city}
                    </div>
                  </div>
                  <span className={`text-[11px] font-semibold shrink-0 ${getStageTextColor(project.stage)}`}>
                    {WAQF_STAGE_LABELS[project.stage]}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      Milestone {doneCount}/{project.milestones.length} selesai
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {project.progressPct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${getStageBarColor(project.stage)}`}
                      style={{ width: `${project.progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Quiet Metrics Row */}
                <div className="grid grid-cols-3 gap-3 pt-1 text-[11px]">
                  <div>
                    <div className="text-slate-400">Realisasi Dana</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatBillionIdr(project.budgetRealized)}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {budgetRatio}% dari {formatBillionIdr(project.budgetTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Target Selesai</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                      {project.targetCompletion}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Mulai {project.startedAt.slice(0, 4)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Manfaat/Th</div>
                    <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      {project.beneficiariesTarget.toLocaleString('id-ID')} jiwa
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">{project.capacitySummary}</div>
                  </div>
                </div>

                {/* Footer Next Milestone */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    {nextMilestone
                      ? `Berikutnya: ${nextMilestone.title}`
                      : 'Seluruh milestone selesai dan aset beroperasi'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                    Kelola
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">Aset & Wilayah</th>
                  <th className="py-3 px-4 font-semibold text-start">Kategori</th>
                  <th className="py-3 px-4 font-semibold text-start">Tahap</th>
                  <th className="py-3 px-4 font-semibold text-end">Progres</th>
                  <th className="py-3 px-4 font-semibold text-end">Realisasi / Pagu</th>
                  <th className="py-3 px-4 font-semibold text-start">Target</th>
                  <th className="py-3 px-4 font-semibold text-end">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProjects.map(project => (
                  <tr
                    key={project.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {project.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{project.code}</span> · {project.pwm} ·{' '}
                        {project.city}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {project.category}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`font-semibold ${getStageTextColor(project.stage)}`}>
                        {WAQF_STAGE_LABELS[project.stage]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {project.progressPct}%
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-900 dark:text-white">
                        {formatBillionIdr(project.budgetRealized)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        / {formatBillionIdr(project.budgetTotal)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {project.targetCompletion}
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenProject(project)}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Slide-over Drawer */}
      {selectedProject && (
        <>
          <div
            onClick={() => setSelectedProjectId(null)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]"
          />
          <aside
            role="dialog"
            aria-label={`Detail ${selectedProject.name}`}
            className="fixed inset-y-0 right-0 z-50 w-full sm:w-[540px] bg-white dark:bg-slate-900 border-s border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {selectedProject.code}
                  </span>
                  {' · '}
                  {selectedProject.category}
                  {' · '}
                  {selectedProject.region}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {selectedProject.name}
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedProject.pwm} · {selectedProject.city} · PIC: {selectedProject.picName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                aria-label="Tutup detail"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              {/* 5-Stage Horizontal Stepper */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Tahapan & Progres Keseluruhan
                  </span>
                  <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {selectedProject.progressPct}%
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {WAQF_STAGE_ORDER.map((stage, idx) => {
                    const currentIdx = WAQF_STAGE_ORDER.indexOf(selectedProject.stage);
                    const done =
                      selectedProject.progressPct === 100 || idx < currentIdx;
                    const active = selectedProject.progressPct < 100 && idx === currentIdx;
                    return (
                      <div key={stage} className="space-y-1">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            done
                              ? 'bg-emerald-600'
                              : active
                              ? 'bg-amber-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                        <div
                          className={`text-[10px] leading-tight truncate ${
                            done
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : active
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-400'
                          }`}
                        >
                          {WAQF_STAGE_LABELS[stage]}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Kapasitas: {selectedProject.capacitySummary} · Target manfaat{' '}
                  {selectedProject.beneficiariesTarget.toLocaleString('id-ID')} jiwa/tahun
                </p>
              </div>

              {/* Budget Realization Quick Editor */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Realisasi Anggaran (Pagu {formatBillionIdr(selectedProject.budgetTotal)})
                  </span>
                  <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatBillionIdr(selectedProject.budgetRealized)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={budgetDraftBillion}
                      onChange={e => setBudgetDraftBillion(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <span className="absolute end-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                      Rp Miliar
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleUpdateBudget}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Simpan Realisasi
                  </button>
                </div>
              </div>

              {/* Interactive Milestone Checklist */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Checklist Milestone (Klik untuk perbarui progres)
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleExportProjectCsv(selectedProject)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Ekspor CSV
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {selectedProject.milestones.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleMilestone(selectedProject.id, m.id)}
                      className="w-full p-3 flex items-start gap-3 text-start bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          m.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {m.completed && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium ${
                            m.completed
                              ? 'text-slate-500 dark:text-slate-400 line-through'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {m.title}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {WAQF_STAGE_LABELS[m.phase]} · {m.owner} · Target {m.targetDate}
                          {m.completedDate ? ` · Selesai ${m.completedDate}` : ''}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Field Progress Logs */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Catatan Progres Lapangan
                </h4>

                <form onSubmit={handleAddLog} className="space-y-2">
                  <input
                    type="text"
                    value={logAuthor}
                    onChange={e => setLogAuthor(e.target.value)}
                    placeholder={`Nama pelapor (default: ${selectedProject.picName})`}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={logSummary}
                      onChange={e => setLogSummary(e.target.value)}
                      placeholder="Tulis laporan perkembangan terbaru di lokasi..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={!logSummary.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Catat</span>
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  {selectedProject.logs.map(log => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {log.author}
                        </span>
                        <span className="font-mono tabular-nums">{log.date}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {log.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Add New Project Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Daftarkan Proyek Aset Wakaf Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {formError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Rumah Sakit / Klinik / Aset
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Contoh: Klinik Utama PKU Muhammadiyah Jayapura"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori Aset
                  </label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value as WaqfAssetDevCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {CATEGORY_OPTIONS.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kawasan
                  </label>
                  <select
                    value={formRegion}
                    onChange={e =>
                      setFormRegion(e.target.value as WaqfDevelopmentProject['region'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {WAQF_REGIONS.map(reg => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Wilayah PWM
                  </label>
                  <input
                    type="text"
                    value={formPwm}
                    onChange={e => setFormPwm(e.target.value)}
                    placeholder="PWM Papua"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kota / Kabupaten
                  </label>
                  <input
                    type="text"
                    value={formCity}
                    onChange={e => setFormCity(e.target.value)}
                    placeholder="Kota Jayapura"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Anggaran (Rp M)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={formBudgetBillion}
                    onChange={e => setFormBudgetBillion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Selesai
                  </label>
                  <input
                    type="text"
                    value={formTargetQuarter}
                    onChange={e => setFormTargetQuarter(e.target.value)}
                    placeholder="Q4 2027"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Manfaat
                  </label>
                  <input
                    type="number"
                    min="100"
                    value={formBeneficiaries}
                    onChange={e => setFormBeneficiaries(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Penanggung Jawab / PIC
                  </label>
                  <input
                    type="text"
                    value={formPicName}
                    onChange={e => setFormPicName(e.target.value)}
                    placeholder="Nama pimpinan proyek"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ringkasan Kapasitas
                  </label>
                  <input
                    type="text"
                    value={formCapacity}
                    onChange={e => setFormCapacity(e.target.value)}
                    placeholder="Misal: 40 bed · IGD 24 jam"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Proyek
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
