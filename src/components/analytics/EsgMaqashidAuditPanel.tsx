import React, { useMemo, useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileCheck2,
  FileSpreadsheet,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Eye
} from 'lucide-react';
import { BranchPerformance } from '../../types';
import { BranchExportOptions, ExportService } from '../../services/exportService';
import { BranchPdfSignatoryConfig } from '../../services/branchPdfService';
import {
  AuditVerificationStatus,
  BranchAuditOverrideMap,
  EsgPillarKey,
  buildAllBranchEsgAudits,
  loadEsgAuditOverrides,
  saveEsgAuditOverrides
} from '../../services/esgMaqashidAuditService';

interface EsgMaqashidAuditPanelProps {
  branches: BranchPerformance[];
  exportOptions: BranchExportOptions;
  signatory: BranchPdfSignatoryConfig;
  scopeLabel: string;
  onNotify: (message: string) => void;
}

export const EsgMaqashidAuditPanel: React.FC<EsgMaqashidAuditPanelProps> = ({
  branches,
  exportOptions,
  signatory,
  scopeLabel,
  onNotify,
}) => {
  const [selectedBranchId, setSelectedBranchId] = useState<string>(branches[0]?.id || 'pwm-diy');
  const [activePillarFilter, setActivePillarFilter] = useState<'ALL' | EsgPillarKey>('ALL');
  const [viewTab, setViewTab] = useState<'worksheet' | 'ranking'>('worksheet');
  const [overrides, setOverrides] = useState<BranchAuditOverrideMap>(() => loadEsgAuditOverrides());
  const [exportingKind, setExportingKind] = useState<'pdf' | 'xlsx' | null>(null);
  const [hoveredDimKey, setHoveredDimKey] = useState<string | null>(null);

  useEffect(() => {
    if (branches.length > 0 && !branches.some(b => b.id === selectedBranchId)) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches, selectedBranchId]);

  const { audits, networkAverage } = useMemo(
    () => buildAllBranchEsgAudits(branches, exportOptions, overrides),
    [branches, exportOptions, overrides]
  );

  const selectedAudit = useMemo(
    () => audits.find(a => a.branch.id === selectedBranchId) || audits[0],
    [audits, selectedBranchId]
  );

  if (!selectedAudit) return null;

  const updateOverride = (
    branchId: string,
    indicatorCode: string,
    patch: { score?: number; status?: AuditVerificationStatus; note?: string }
  ) => {
    setOverrides(prev => {
      const next: BranchAuditOverrideMap = {
        ...prev,
        [branchId]: {
          ...(prev[branchId] || {}),
          [indicatorCode]: {
            ...(prev[branchId]?.[indicatorCode] || {}),
            ...patch,
          },
        },
      };
      saveEsgAuditOverrides(next);
      return next;
    });
  };

  const resetBranchOverrides = () => {
    setOverrides(prev => {
      const next = { ...prev };
      delete next[selectedAudit.branch.id];
      saveEsgAuditOverrides(next);
      return next;
    });
    onNotify(`Skor audit ${selectedAudit.branch.name} dikembalikan ke nilai baseline real-time.`);
  };

  const hasBranchOverrides = Object.keys(overrides[selectedAudit.branch.id] || {}).length > 0;

  const visibleIndicators = selectedAudit.indicators.filter(
    ind => activePillarFilter === 'ALL' || ind.pillar === activePillarFilter
  );

  const handleDownloadAuditPDF = () => {
    try {
      setExportingKind('pdf');
      const filename = ExportService.exportBranchEsgAuditPDF({
        selectedAudit,
        allAudits: audits,
        exportOptions,
        signatory,
      });
      onNotify(`Berita Acara Audit ESG & Maqashid (.pdf) diunduh: ${filename}`);
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadAuditXLSX = () => {
    try {
      setExportingKind('xlsx');
      const filename = ExportService.exportBranchEsgAuditXLSX({
        selectedAudit,
        allAudits: audits,
        exportOptions,
      });
      onNotify(`Kertas Kerja Audit ESG & Maqashid (.xlsx) diunduh: ${filename}`);
    } finally {
      setExportingKind(null);
    }
  };

  const activeDim =
    selectedAudit.maqashidScores.find(d => d.key === hoveredDimKey) ||
    selectedAudit.maqashidScores[0];

  return (
    <section
      id="esg-maqashid-audit-module"
      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
    >
      {/* Header & Direct Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Modul Audit Terpadu ESG &amp; Maqashid Syariah
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {scopeLabel} · {exportOptions.periodLabel} · Unit Diaudit:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {selectedAudit.branch.name}
            </span>{' '}
            · Peringkat{' '}
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {selectedAudit.ratingCode} ({selectedAudit.ratingLabel})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadAuditPDF}
            disabled={!!exportingKind}
            className="px-3.5 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {exportingKind === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileCheck2 className="w-3.5 h-3.5" />
            )}
            <span>Unduh Berita Acara Audit (.pdf)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAuditXLSX}
            disabled={!!exportingKind}
            className="px-3.5 py-2 text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {exportingKind === 'xlsx' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>Unduh Kertas Kerja (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Controls Bar: Audited Branch Selector, View Mode Switch, Pillar Filter */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="esg-audit-branch-select"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              Cabang Diaudit:
            </label>
            <select
              id="esg-audit-branch-select"
              value={selectedAudit.branch.id}
              onChange={e => setSelectedBranchId(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            >
              {audits.map(a => (
                <option key={a.branch.id} value={a.branch.id}>
                  {a.branch.name} ({a.ratingCode} · {a.compositeScore.toFixed(1)})
                </option>
              ))}
            </select>
          </div>

          {hasBranchOverrides && (
            <button
              type="button"
              onClick={resetBranchOverrides}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Skor Baseline</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewTab('worksheet')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === 'worksheet'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Kertas Kerja Audit (9 Indikator)
            </button>
            <button
              type="button"
              onClick={() => setViewTab('ranking')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === 'ranking'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Peringkat ESG Seluruh Cabang
            </button>
          </div>

          {/* Pillar Filter (active in Worksheet view) */}
          {viewTab === 'worksheet' && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'E', label: 'E · Ekologi' },
                  { id: 'S', label: 'S · Sosial' },
                  { id: 'G', label: 'G · Tata Kelola' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePillarFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePillarFilter === tab.id
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top 4-Column ESG x Maqashid Audit Scorecard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Skor Audit Terpadu (ESG × Maqashid)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {selectedAudit.compositeScore.toFixed(1)}{' '}
            <span className="text-xs font-normal text-slate-500">/ 100</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Rerata jaringan: {networkAverage.composite.toFixed(1)} · {selectedAudit.verifiedCount}/
            {selectedAudit.totalIndicators} terverifikasi
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            E · Ekologi (Hifz Al-Bi&apos;ah)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {selectedAudit.environmentalScore.toFixed(1)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Rerata: {networkAverage.environmental.toFixed(1)} · SDG 6, 7, 11, 12, 13
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            S · Sosial &amp; Umat (Nafs, &apos;Aql, Nasl, Mal)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {selectedAudit.socialScore.toFixed(1)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Rerata: {networkAverage.social.toFixed(1)} · SDG 1, 2, 3, 4, 5, 8, 10
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            G · Tata Kelola Syariah (Ad-Din)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {selectedAudit.governanceScore.toFixed(1)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Rerata: {networkAverage.governance.toFixed(1)} · SDG 16 &amp; SDG 17
          </div>
        </div>
      </div>

      {viewTab === 'worksheet' ? (
        <div className="space-y-5">
          {/* Interactive 6-Maqashid Benchmark Strip */}
          <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                Profil Skor 6 Maqashid Syariah ({selectedAudit.branch.code} vs Rerata Wilayah)
              </span>
              {activeDim && (
                <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                  {activeDim.label}:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {activeDim.score.toFixed(1)}
                  </strong>{' '}
                  vs Rerata {activeDim.benchmark.toFixed(1)} (
                  {activeDim.score >= activeDim.benchmark ? '+' : ''}
                  {(activeDim.score - activeDim.benchmark).toFixed(1)})
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {selectedAudit.maqashidScores.map((dim, idx) => {
                const isDimActive = hoveredDimKey === dim.key;
                return (
                  <button
                    key={dim.key}
                    type="button"
                    onMouseEnter={() => setHoveredDimKey(dim.key)}
                    onFocus={() => setHoveredDimKey(dim.key)}
                    className={`group text-left py-2 px-2.5 rounded-lg border transition-all duration-150 cursor-pointer ${
                      isDimActive
                        ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {dim.shortLabel}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {dim.score.toFixed(1)}
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden relative flex transition-transform duration-150 ${
                        isDimActive ? 'scale-y-125' : 'group-hover:scale-y-115'
                      }`}
                    >
                      <div
                        key={`${dim.key}-${selectedAudit.branch.id}`}
                        className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full animate-branch-bar-x"
                        style={{
                          width: `${Math.min(100, dim.score)}%`,
                          animationDelay: `${idx * 55}ms`
                        }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Bench {dim.benchmark.toFixed(1)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive 9-Indicator ESG & Maqashid Audit Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Kode</th>
                  <th className="py-2.5 px-3">Indikator Audit, Maqashid &amp; SDGs</th>
                  <th className="py-2.5 px-3 w-44">Skor Audit (0–100)</th>
                  <th className="py-2.5 px-3">Status Verifikasi</th>
                  <th className="py-2.5 pl-3">Catatan Lapangan Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {visibleIndicators.map(ind => (
                  <tr
                    key={ind.code}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors align-top"
                  >
                    <td className="py-3 pr-3 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {ind.code}
                      <div className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
                        {ind.pillarLabel}
                      </div>
                    </td>

                    <td className="py-3 px-3 space-y-1 min-w-[240px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {ind.title}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                        {ind.maqashidDimension} · {ind.sdgTargets}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bukti: {ind.evidenceMetric}
                      </div>
                    </td>

                    <td className="py-3 px-3 min-w-[165px]">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={55}
                          max={100}
                          step={0.5}
                          aria-label={`Skor audit ${ind.code}`}
                          value={ind.score}
                          onChange={e =>
                            updateOverride(selectedAudit.branch.id, ind.code, {
                              score: Number(e.target.value),
                            })
                          }
                          className="w-24 accent-emerald-600 cursor-pointer"
                        />
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white w-10 text-right">
                          {ind.score.toFixed(1)}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        Baseline {ind.baselineScore.toFixed(1)}
                        {ind.isOverridden ? ' · Disesuaikan' : ''}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {ind.status === 'Terverifikasi' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : ind.status === 'Dalam Observasi' ? (
                          <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <select
                          aria-label={`Status verifikasi ${ind.code}`}
                          value={ind.status}
                          onChange={e =>
                            updateOverride(selectedAudit.branch.id, ind.code, {
                              status: e.target.value as AuditVerificationStatus,
                            })
                          }
                          className="px-2 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                        >
                          <option value="Terverifikasi">Terverifikasi</option>
                          <option value="Dalam Observasi">Dalam Observasi</option>
                          <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                        </select>
                      </div>
                    </td>

                    <td className="py-3 pl-3 min-w-[220px] space-y-1">
                      <input
                        type="text"
                        value={ind.note}
                        onChange={e =>
                          updateOverride(selectedAudit.branch.id, ind.code, {
                            note: e.target.value,
                          })
                        }
                        placeholder="Tambah temuan / bukti audit cabang..."
                        aria-label={`Catatan auditor ${ind.code}`}
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                      />
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Arahan: {ind.recommendation}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cross-Branch ESG Sustainability Ranking Table */
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3">Peringkat</th>
                <th className="py-2.5 px-3">Cabang / Wilayah</th>
                <th className="py-2.5 px-3 text-right">E (Ekologi)</th>
                <th className="py-2.5 px-3 text-right">S (Sosial)</th>
                <th className="py-2.5 px-3 text-right">G (Tata Kelola)</th>
                <th className="py-2.5 px-3 text-right">Skor ESG</th>
                <th className="py-2.5 px-3 text-center">Rating</th>
                <th className="py-2.5 px-3 text-center">Verifikasi</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {audits.map((a, idx) => {
                const isSelected = a.branch.id === selectedAudit.branch.id;
                return (
                  <tr
                    key={a.branch.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 pr-3 font-mono font-bold text-slate-500 dark:text-slate-400">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {a.branch.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {a.branch.code} · {a.branch.province}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.environmentalScore.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.socialScore.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.governanceScore.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {a.compositeScore.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-900 dark:text-white">
                      {a.ratingCode}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {a.verifiedCount}/{a.totalIndicators}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBranchId(a.branch.id);
                          setViewTab('worksheet');
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Audit Cabang
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
