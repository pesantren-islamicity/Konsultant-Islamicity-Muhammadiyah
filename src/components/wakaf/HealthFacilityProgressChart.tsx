import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
  LabelList
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { WaqfDevelopmentProject, WaqfDevelopmentStage } from '../../types';
import { WAQF_REGIONS, WAQF_STAGE_LABELS } from '../../data/mockWaqfDevelopment';

interface HealthFacilityProgressChartProps {
  projects: WaqfDevelopmentProject[];
  activeRegionFilter: string;
  onSelectProject: (projectId: string) => void;
  onSelectRegion: (region: string) => void;
}

type ChartGroupMode = 'facility' | 'region';
type ChartMetricMode = 'progress' | 'compare';

interface ChartDatum {
  id: string;
  shortLabel: string;
  fullName: string;
  subtitle: string;
  progressPct: number;
  budgetPct: number;
  budgetRealized: number;
  budgetTotal: number;
  stage?: WaqfDevelopmentStage;
  stageLabel: string;
  milestonesLabel?: string;
  count?: number;
  region: string;
}

const STAGE_COLORS: Record<WaqfDevelopmentStage, string> = {
  operasional: '#059669',
  pengadaan_alat: '#0d9488',
  konstruksi: '#d97706',
  perizinan: '#0284c7',
  perencanaan: '#64748b',
};

function formatShortFacilityName(name: string): string {
  const cleaned = name
    .replace('Muhammadiyah ', '')
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .trim();
  if (cleaned.length <= 22) return cleaned;
  return `${cleaned.slice(0, 20).trim()}…`;
}

function formatBillionIdr(amount: number): string {
  const m = amount / 1_000_000_000;
  if (m >= 1) {
    return `Rp ${m.toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  }
  const jt = amount / 1_000_000;
  return `Rp ${jt.toLocaleString('id-ID', { maximumFractionDigits: 0 })} Jt`;
}

function getProgressColorByPct(pct: number): string {
  if (pct >= 80) return '#059669';
  if (pct >= 55) return '#0d9488';
  if (pct >= 30) return '#d97706';
  return '#64748b';
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  groupMode: ChartGroupMode;
  metricMode: ChartMetricMode;
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  groupMode,
  metricMode,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0].payload;

  return (
    <div className="max-w-xs p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs space-y-2">
      <div>
        <div className="font-bold text-slate-900 dark:text-white leading-snug">
          {data.fullName}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {data.subtitle}
        </div>
      </div>

      <div className="space-y-1 pt-1.5 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            {groupMode === 'facility' ? 'Progres Fisik' : 'Rerata Progres'}
          </span>
          <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {data.progressPct}%
          </span>
        </div>

        {(metricMode === 'compare' || data.budgetTotal > 0) && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Serapan Dana</span>
            <span className="font-mono font-semibold tabular-nums text-sky-700 dark:text-sky-400">
              {data.budgetPct}% ({formatBillionIdr(data.budgetRealized)})
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            {groupMode === 'facility' ? 'Tahap Aktif' : 'Jumlah Proyek'}
          </span>
          <span className="font-medium text-slate-800 dark:text-slate-200">
            {groupMode === 'facility' ? data.stageLabel : `${data.count ?? 0} fasilitas`}
          </span>
        </div>

        {data.milestonesLabel && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">Milestone</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {data.milestonesLabel}
            </span>
          </div>
        )}
      </div>

      <div className="text-[10px] text-slate-400 pt-1">
        {groupMode === 'facility'
          ? 'Klik batang untuk membuka checklist milestone'
          : 'Klik batang untuk memfilter kawasan ini'}
      </div>
    </div>
  );
};

export const HealthFacilityProgressChart: React.FC<HealthFacilityProgressChartProps> = ({
  projects,
  activeRegionFilter,
  onSelectProject,
  onSelectRegion,
}) => {
  const [groupMode, setGroupMode] = useState<ChartGroupMode>('facility');
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('progress');

  const healthProjects = useMemo(() => {
    const filtered = projects.filter(
      p => p.category === 'Rumah Sakit PKU' || p.category === 'Klinik Pratama/Utama'
    );
    return filtered.length > 0 ? filtered : projects;
  }, [projects]);

  const chartData = useMemo<ChartDatum[]>(() => {
    if (groupMode === 'region') {
      return WAQF_REGIONS.map(region => {
        const list = healthProjects.filter(p => p.region === region);
        const avgProgress =
          list.length > 0
            ? Math.round(list.reduce((sum, p) => sum + p.progressPct, 0) / list.length)
            : 0;
        const budgetTotal = list.reduce((sum, p) => sum + p.budgetTotal, 0);
        const budgetRealized = list.reduce((sum, p) => sum + p.budgetRealized, 0);
        const budgetPct = budgetTotal > 0 ? Math.round((budgetRealized / budgetTotal) * 100) : 0;

        return {
          id: region,
          shortLabel: region,
          fullName: `Kawasan ${region}`,
          subtitle: `${list.length} fasilitas kesehatan wakaf · Pagu ${formatBillionIdr(budgetTotal)}`,
          progressPct: avgProgress,
          budgetPct,
          budgetRealized,
          budgetTotal,
          stageLabel: `${avgProgress}% rata-rata`,
          count: list.length,
          region,
        };
      });
    }

    return [...healthProjects]
      .sort((a, b) => b.progressPct - a.progressPct)
      .map(p => {
        const budgetPct =
          p.budgetTotal > 0 ? Math.min(100, Math.round((p.budgetRealized / p.budgetTotal) * 100)) : 0;
        const doneCount = p.milestones.filter(m => m.completed).length;

        return {
          id: p.id,
          shortLabel: formatShortFacilityName(p.name),
          fullName: p.name,
          subtitle: `${p.code} · ${p.pwm} · ${p.city}`,
          progressPct: p.progressPct,
          budgetPct,
          budgetRealized: p.budgetRealized,
          budgetTotal: p.budgetTotal,
          stage: p.stage,
          stageLabel: WAQF_STAGE_LABELS[p.stage],
          milestonesLabel: `${doneCount}/${p.milestones.length} selesai`,
          region: p.region,
        };
      });
  }, [groupMode, healthProjects]);

  const averagePct = useMemo(() => {
    const active = groupMode === 'region' ? chartData.filter(d => (d.count ?? 0) > 0) : chartData;
    if (active.length === 0) return 0;
    return Math.round(active.reduce((sum, d) => sum + d.progressPct, 0) / active.length);
  }, [chartData, groupMode]);

  const chartHeight = groupMode === 'facility' ? Math.max(280, chartData.length * 46) : 290;

  const handleBarClick = (entry: ChartDatum) => {
    if (groupMode === 'facility') {
      onSelectProject(entry.id);
    } else {
      onSelectRegion(activeRegionFilter === entry.region ? 'all' : entry.region);
    }
  };

  return (
    <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Visualisasi Penyelesaian Fasilitas Kesehatan Wakaf
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Persentase progres pembangunan {healthProjects.length} RS PKU & klinik Muhammadiyah · Garis putus menunjukkan rata-rata {averagePct}%.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setGroupMode('facility')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                groupMode === 'facility'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Per Fasilitas
            </button>
            <button
              type="button"
              onClick={() => setGroupMode('region')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                groupMode === 'region'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Per Kawasan
            </button>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMetricMode('progress')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metricMode === 'progress'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Progres Fisik
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('compare')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metricMode === 'compare'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Vs Serapan Dana
            </button>
          </div>
        </div>
      </div>

      {/* Recharts Bar Chart */}
      <div className="w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 10, right: 44, left: 8, bottom: 8 }}
            barGap={4}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
              stroke="#94a3b8"
              strokeOpacity={0.22}
            />
            <XAxis
              type="number"
              domain={[0, 100]}
              unit="%"
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.35 }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="shortLabel"
              width={groupMode === 'facility' ? 168 : 112}
              tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: '#059669', fillOpacity: 0.06 }}
              content={
                <CustomChartTooltip groupMode={groupMode} metricMode={metricMode} />
              }
            />
            <ReferenceLine
              x={averagePct}
              stroke="#059669"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Rata-rata ${averagePct}%`,
                position: 'insideTopRight',
                fill: '#059669',
                fontSize: 10,
                fontWeight: 600,
              }}
            />

            <Bar
              dataKey="progressPct"
              name="Progres Fisik (%)"
              radius={[0, 6, 6, 0]}
              barSize={metricMode === 'compare' ? 12 : 20}
              isAnimationActive={true}
              animationDuration={650}
              onClick={entry => {
                if (entry && entry.payload) {
                  handleBarClick(entry.payload as ChartDatum);
                }
              }}
              className="cursor-pointer"
            >
              {chartData.map(entry => {
                const isDimmed =
                  activeRegionFilter !== 'all' && entry.region !== activeRegionFilter;
                const fillColor =
                  groupMode === 'facility' && entry.stage
                    ? STAGE_COLORS[entry.stage]
                    : getProgressColorByPct(entry.progressPct);
                return (
                  <Cell
                    key={entry.id}
                    fill={fillColor}
                    fillOpacity={isDimmed ? 0.3 : 1}
                  />
                );
              })}
              <LabelList
                dataKey="progressPct"
                position="right"
                formatter={(val: unknown) => `${val}%`}
                style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
              />
            </Bar>

            {metricMode === 'compare' && (
              <Bar
                dataKey="budgetPct"
                name="Serapan Dana (%)"
                fill="#0284c7"
                radius={[0, 6, 6, 0]}
                barSize={12}
                isAnimationActive={true}
                animationDuration={750}
                onClick={entry => {
                  if (entry && entry.payload) {
                    handleBarClick(entry.payload as ChartDatum);
                  }
                }}
                className="cursor-pointer"
              >
                {chartData.map(entry => {
                  const isDimmed =
                    activeRegionFilter !== 'all' && entry.region !== activeRegionFilter;
                  return (
                    <Cell
                      key={`${entry.id}-budget`}
                      fill="#0284c7"
                      fillOpacity={isDimmed ? 0.25 : 0.85}
                    />
                  );
                })}
                <LabelList
                  dataKey="budgetPct"
                  position="right"
                  formatter={(val: unknown) => `${val}%`}
                  style={{ fontSize: 10, fontWeight: 600, fill: '#0284c7' }}
                />
              </Bar>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Compact Legend */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        {metricMode === 'compare' ? (
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
              Progres Fisik (%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" />
              Serapan Dana (%)
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3.5">
            {(
              [
                ['operasional', 'Operasional'],
                ['pengadaan_alat', 'Pengadaan Alat'],
                ['konstruksi', 'Konstruksi'],
                ['perizinan', 'Perizinan'],
                ['perencanaan', 'Perencanaan'],
              ] as Array<[WaqfDevelopmentStage, string]>
            ).map(([stage, label]) => (
              <span key={stage} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: STAGE_COLORS[stage] }}
                />
                {label}
              </span>
            ))}
          </div>
        )}
        <span className="text-[10px]">
          {groupMode === 'facility'
            ? 'Klik batang fasilitas untuk memperbarui milestone'
            : 'Klik batang kawasan untuk memfilter daftar'}
        </span>
      </div>
    </div>
  );
};
