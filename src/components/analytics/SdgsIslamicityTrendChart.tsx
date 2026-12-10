import React, { useMemo, useState } from 'react';
import { Activity, TrendingUp, CalendarRange } from 'lucide-react';
import { BranchPerformance } from '../../types';
import { BranchExportOptions } from '../../services/exportService';
import {
  buildSdgsIslamicityHistoricalTrend,
  SdgsIslamicityYearlyPoint,
} from '../../services/sdgsKaffahAnalysis';

interface SdgsIslamicityTrendChartProps {
  branches: BranchPerformance[];
  exportOptions: BranchExportOptions;
  selectedProvince: string;
}

type SeriesKey = 'islamicityIndex' | 'sdgIndex' | 'maqashidScore' | 'governanceScore';

interface SeriesConfig {
  key: SeriesKey;
  label: string;
  shortLabel: string;
  stroke: string;
  dotClass: string;
  textClass: string;
  dashed?: boolean;
  areaGradientId?: string;
}

const SERIES_CONFIGS: SeriesConfig[] = [
  {
    key: 'islamicityIndex',
    label: 'Islamicity Kaffah Index',
    shortLabel: 'Islamicity',
    stroke: '#059669',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    areaGradientId: 'trendGradIslamicity',
  },
  {
    key: 'sdgIndex',
    label: 'Indeks Keberlanjutan SDGs',
    shortLabel: 'SDGs Index',
    stroke: '#0284c7',
    dotClass: 'bg-sky-600',
    textClass: 'text-sky-700 dark:text-sky-400',
    areaGradientId: 'trendGradSdg',
  },
  {
    key: 'maqashidScore',
    label: 'Skor 6 Maqashid Syariah',
    shortLabel: 'Maqashid',
    stroke: '#0d9488',
    dotClass: 'bg-teal-600',
    textClass: 'text-teal-700 dark:text-teal-400',
  },
  {
    key: 'governanceScore',
    label: 'Tata Kelola Syariah (G)',
    shortLabel: 'Governance',
    stroke: '#d97706',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700 dark:text-amber-400',
    dashed: true,
  },
];

interface PointXY {
  x: number;
  y: number;
}

function buildSmoothCurvePath(points: PointXY[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    // Gentle tension factor (0.18) prevents curve overshoot past y=100
    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function estimatePathLength(points: PointXY[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    len += Math.sqrt(dx * dx + dy * dy);
  }
  return Math.max(200, Math.round(len * 1.15));
}

export const SdgsIslamicityTrendChart: React.FC<SdgsIslamicityTrendChartProps> = ({
  branches,
  exportOptions,
  selectedProvince,
}) => {
  const [focusBranchId, setFocusBranchId] = useState<string>('all');
  const [yearWindow, setYearWindow] = useState<'5y' | '3y'>('5y');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    islamicityIndex: true,
    sdgIndex: true,
    maqashidScore: true,
    governanceScore: true,
  });
  const [hoveredSeriesKey, setHoveredSeriesKey] = useState<SeriesKey | null>(null);
  const [hoveredYearIdx, setHoveredYearIdx] = useState<number | null>(null);
  const [pinnedYearIdx, setPinnedYearIdx] = useState<number | null>(null);

  const effectiveFocusBranchId = useMemo(() => {
    if (focusBranchId === 'all') return 'all';
    return branches.some(b => b.id === focusBranchId) ? focusBranchId : 'all';
  }, [focusBranchId, branches]);

  const fullSeries = useMemo(
    () => buildSdgsIslamicityHistoricalTrend(branches, exportOptions, effectiveFocusBranchId),
    [branches, exportOptions, effectiveFocusBranchId]
  );

  const displayedPoints: SdgsIslamicityYearlyPoint[] = useMemo(() => {
    if (yearWindow === '3y') {
      return fullSeries.slice(-3);
    }
    return fullSeries;
  }, [fullSeries, yearWindow]);

  const activeYearIdx = useMemo(() => {
    const candidate = hoveredYearIdx ?? pinnedYearIdx;
    if (candidate !== null && candidate >= 0 && candidate < displayedPoints.length) {
      return candidate;
    }
    return displayedPoints.length - 1;
  }, [hoveredYearIdx, pinnedYearIdx, displayedPoints.length]);

  const activePoint = displayedPoints[activeYearIdx] || displayedPoints[displayedPoints.length - 1];

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries(prev => {
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && activeCount <= 1) {
        return prev; // Keep at least one visible series
      }
      return { ...prev, [key]: !prev[key] };
    });
  };

  // SVG Coordinate System
  const svgW = 760;
  const svgH = 264;
  const padL = 44;
  const padR = 28;
  const padT = 22;
  const padB = 46;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { yMin, yMax, yTicks } = useMemo(() => {
    let minScore = 100;
    let maxScore = 70;
    for (const pt of displayedPoints) {
      for (const s of SERIES_CONFIGS) {
        if (!visibleSeries[s.key]) continue;
        const v = pt[s.key];
        if (v < minScore) minScore = v;
        if (v > maxScore) maxScore = v;
      }
    }
    const floored = Math.max(60, Math.floor((minScore - 3) / 5) * 5);
    const ceiled = Math.min(100, Math.max(floored + 15, Math.ceil((maxScore + 1.5) / 2) * 2));
    const ticks: number[] = [];
    const step = (ceiled - floored) / 4;
    for (let i = 0; i <= 4; i++) {
      ticks.push(Number((floored + step * i).toFixed(0)));
    }
    return { yMin: floored, yMax: ceiled, yTicks: ticks };
  }, [displayedPoints, visibleSeries]);

  const mapX = (idx: number) => {
    if (displayedPoints.length <= 1) return padL + plotW / 2;
    return padL + (idx / (displayedPoints.length - 1)) * plotW;
  };

  const mapY = (val: number) => {
    const ratio = (val - yMin) / Math.max(1, yMax - yMin);
    return padT + plotH - ratio * plotH;
  };

  const chartAnimKey = `${selectedProvince}-${effectiveFocusBranchId}-${yearWindow}-${exportOptions.endDate}`;

  const growthSummary = useMemo(() => {
    if (displayedPoints.length < 2) {
      return {
        islamicityDelta: 0,
        sdgDelta: 0,
        peakYear: displayedPoints[0]?.year || 2026,
        peakGain: 0,
      };
    }
    const first = displayedPoints[0];
    const last = displayedPoints[displayedPoints.length - 1];
    let peakYear = last.year;
    let peakGain = 0;
    for (const pt of displayedPoints) {
      const gain = ((pt.yoyIslamicityDelta ?? 0) + (pt.yoySdgDelta ?? 0)) / 2;
      if (gain > peakGain) {
        peakGain = gain;
        peakYear = pt.year;
      }
    }

    return {
      islamicityDelta: Number((last.islamicityIndex - first.islamicityIndex).toFixed(1)),
      sdgDelta: Number((last.sdgIndex - first.sdgIndex).toFixed(1)),
      peakYear,
      peakGain: Number(peakGain.toFixed(1)),
    };
  }, [displayedPoints]);

  if (branches.length === 0 || displayedPoints.length === 0) {
    return null;
  }

  const focusBranchName =
    effectiveFocusBranchId === 'all'
      ? selectedProvince === 'all'
        ? 'Nasional (Seluruh Wilayah)'
        : selectedProvince
      : branches.find(b => b.id === effectiveFocusBranchId)?.name || 'Wilayah Terpilih';

  const latestPoint = displayedPoints[displayedPoints.length - 1];
  const firstPoint = displayedPoints[0];

  return (
    <section
      aria-labelledby="sdgs-islamicity-trend-heading"
      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-xs"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3
              id="sdgs-islamicity-trend-heading"
              className="text-base font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Tren Historis Pencapaian SDGs &amp; Islamicity Index (Tahun ke Tahun)
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cakupan: <strong className="text-slate-700 dark:text-slate-200">{focusBranchName}</strong> · Rentang {firstPoint.year}–{latestPoint.year} · Arahkan kursor pada grafik untuk rincian tahunan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Focus Branch / Scope Dropdown */}
          <select
            value={effectiveFocusBranchId}
            onChange={e => setFocusBranchId(e.target.value)}
            aria-label="Pilih cakupan wilayah atau cabang untuk tren historis"
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
          >
            <option value="all">
              Rerata {selectedProvince === 'all' ? 'Nasional' : selectedProvince} ({branches.length} Unit)
            </option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {/* Horizon Toggle: 5 Tahun vs 3 Tahun */}
          <div
            role="tablist"
            aria-label="Rentang tahun tren historis"
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={yearWindow === '5y'}
              onClick={() => setYearWindow('5y')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                yearWindow === '5y'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarRange className="w-3 h-3" />
              <span>5 Tahun</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={yearWindow === '3y'}
              onClick={() => setYearWindow('3y')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                yearWindow === '3y'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              3 Tahun
            </button>
          </div>
        </div>
      </div>

      {/* 4 Summary Trajectory Metrics (Flat Typography-First Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pertumbuhan Islamicity ({firstPoint.year}–{latestPoint.year})
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {growthSummary.islamicityDelta >= 0 ? '+' : ''}
            {growthSummary.islamicityDelta.toFixed(1)} poin
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {firstPoint.islamicityIndex.toFixed(1)} → {latestPoint.islamicityIndex.toFixed(1)}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Akselerasi Indeks SDGs ({firstPoint.year}–{latestPoint.year})
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {growthSummary.sdgDelta >= 0 ? '+' : ''}
            {growthSummary.sdgDelta.toFixed(1)} poin
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {firstPoint.sdgIndex.toFixed(1)} → {latestPoint.sdgIndex.toFixed(1)}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Skor 6 Maqashid ({latestPoint.year})
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {latestPoint.maqashidScore.toFixed(1)} <span className="text-xs font-normal text-slate-500">/ 100</span>
          </div>
          <div className="text-[11px] text-teal-700 dark:text-teal-400 font-medium">
            Tata Kelola Syariah: {latestPoint.governanceScore.toFixed(1)}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Puncak Akselerasi Tahunan (YoY)
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>{growthSummary.peakYear}</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            +{growthSummary.peakGain.toFixed(1)} poin/tahun
          </div>
        </div>
      </div>

      {/* Interactive Series Toggle Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {SERIES_CONFIGS.map(series => {
            const isVisible = visibleSeries[series.key];
            const isSpotlit = hoveredSeriesKey === series.key;

            return (
              <button
                key={series.key}
                type="button"
                onClick={() => toggleSeries(series.key)}
                onMouseEnter={() => setHoveredSeriesKey(series.key)}
                onMouseLeave={() => setHoveredSeriesKey(null)}
                aria-pressed={isVisible}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  isVisible
                    ? isSpotlit
                      ? 'bg-slate-50 dark:bg-slate-800 border-emerald-400 dark:border-emerald-600 shadow-xs text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60'
                }`}
              >
                <span
                  className={`w-3 h-0.5 rounded-full inline-block ${
                    series.dashed ? 'border-b-2 border-dashed bg-transparent' : series.dotClass
                  }`}
                  style={series.dashed ? { borderColor: series.stroke } : undefined}
                />
                <span>{series.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Klik legenda untuk menyaring garis metrik
        </span>
      </div>

      {/* SVG Line Chart Canvas */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[580px]">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto select-none overflow-visible"
            role="img"
            aria-label={`Grafik garis tren historis SDGs dan Islamicity Index dari ${firstPoint.year} hingga ${latestPoint.year}`}
          >
            <defs>
              <linearGradient id="trendGradIslamicity" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#059669" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#059669" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="trendGradSdg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0284c7" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y-Axis Ticks */}
            {yTicks.map(tick => {
              const y = mapY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray={tick === yTicks[0] ? undefined : '4 4'}
                    strokeWidth={tick === yTicks[0] ? 1.2 : 1}
                    className={
                      tick === yTicks[0]
                        ? 'text-slate-300 dark:text-slate-700'
                        : 'text-slate-200 dark:text-slate-800'
                    }
                  />
                  <text
                    x={padL - 10}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10.5"
                    className="fill-slate-400 dark:fill-slate-500 font-mono"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Vertical Crosshair Guide for Active Year */}
            {activePoint && (
              <line
                x1={mapX(activeYearIdx)}
                y1={padT}
                x2={mapX(activeYearIdx)}
                y2={padT + plotH}
                stroke="#059669"
                strokeWidth="1.25"
                strokeDasharray="3 3"
                strokeOpacity="0.55"
              />
            )}

            {/* Area Fills + Smooth Animated Curves */}
            {SERIES_CONFIGS.map((series, sIdx) => {
              if (!visibleSeries[series.key]) return null;
              const pts: PointXY[] = displayedPoints.map((pt, idx) => ({
                x: mapX(idx),
                y: mapY(pt[series.key]),
              }));
              const linePath = buildSmoothCurvePath(pts);
              const lineLen = estimatePathLength(pts);
              const firstPt = pts[0];
              const lastPt = pts[pts.length - 1];
              const baselineY = padT + plotH;
              const areaPath =
                series.areaGradientId && pts.length >= 2
                  ? `${linePath} L ${lastPt.x.toFixed(1)} ${baselineY.toFixed(1)} L ${firstPt.x.toFixed(1)} ${baselineY.toFixed(1)} Z`
                  : null;

              const isSpotlit = hoveredSeriesKey === series.key;
              const isDimmed = hoveredSeriesKey !== null && !isSpotlit;

              return (
                <g
                  key={`${series.key}-${chartAnimKey}`}
                  style={{ opacity: isDimmed ? 0.22 : 1, transition: 'opacity 180ms ease' }}
                >
                  {areaPath && (
                    <path
                      d={areaPath}
                      fill={`url(#${series.areaGradientId})`}
                      className="pointer-events-none"
                    />
                  )}

                  <path
                    d={linePath}
                    fill="none"
                    stroke={series.stroke}
                    strokeWidth={isSpotlit ? 3.8 : 2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={series.dashed ? '6 5' : `${lineLen}`}
                    className={series.dashed ? 'transition-all duration-200' : 'animate-trend-line'}
                    style={
                      series.dashed
                        ? undefined
                        : {
                            ['--line-length' as string]: `${lineLen}`,
                            animationDelay: `${sIdx * 90}ms`,
                          }
                    }
                  />

                  {/* Data Nodes */}
                  {pts.map((ptXY, idx) => {
                    const isYearActive = idx === activeYearIdx;
                    const val = displayedPoints[idx][series.key];
                    return (
                      <g key={`${series.key}-node-${displayedPoints[idx].year}`}>
                        {isYearActive && (
                          <circle
                            cx={ptXY.x}
                            cy={ptXY.y}
                            r={8}
                            fill={series.stroke}
                            fillOpacity={0.18}
                            className="pointer-events-none"
                          />
                        )}
                        <circle
                          cx={ptXY.x}
                          cy={ptXY.y}
                          r={isYearActive ? 4.8 : 3.4}
                          fill="#ffffff"
                          stroke={series.stroke}
                          strokeWidth={isYearActive ? 2.8 : 2.2}
                          className="transition-all duration-150 pointer-events-none"
                        />
                        {isSpotlit && (
                          <text
                            x={ptXY.x}
                            y={ptXY.y - 11}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="700"
                            fill={series.stroke}
                            className="font-mono pointer-events-none"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {val.toFixed(1)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Floating Crosshair Summary Card inside SVG on Hover */}
            {hoveredYearIdx !== null && activePoint && !hoveredSeriesKey && (() => {
              const activeVisibleSeries = SERIES_CONFIGS.filter(s => visibleSeries[s.key]);
              const boxW = 166;
              const boxH = 26 + activeVisibleSeries.length * 16;
              const anchorX = mapX(activeYearIdx);
              const boxX =
                anchorX + 14 + boxW > svgW - padR
                  ? Math.max(padL + 6, anchorX - boxW - 14)
                  : anchorX + 14;
              const boxY = padT + 4;

              return (
                <g className="pointer-events-none">
                  <rect
                    x={boxX}
                    y={boxY}
                    width={boxW}
                    height={boxH}
                    rx={8}
                    className="fill-slate-900/95 dark:fill-slate-950/95 stroke-emerald-500/40"
                    strokeWidth={1}
                  />
                  <text
                    x={boxX + 10}
                    y={boxY + 15}
                    fontSize="10"
                    fontWeight="700"
                    className="fill-white font-mono"
                  >
                    {activePoint.year} · {activePoint.phaseLabel}
                  </text>
                  {activeVisibleSeries.map((s, rIdx) => (
                    <g key={`tip-row-${s.key}`}>
                      <circle
                        cx={boxX + 13}
                        cy={boxY + 29 + rIdx * 16}
                        r={3}
                        fill={s.stroke}
                      />
                      <text
                        x={boxX + 21}
                        y={boxY + 32.5 + rIdx * 16}
                        fontSize="9.5"
                        className="fill-slate-300"
                      >
                        {s.shortLabel}
                      </text>
                      <text
                        x={boxX + boxW - 10}
                        y={boxY + 32.5 + rIdx * 16}
                        textAnchor="end"
                        fontSize="10"
                        fontWeight="700"
                        className="fill-white font-mono"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {activePoint[s.key].toFixed(1)}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })()}

            {/* X-Axis Year Labels & Interactive Column Hit Zones */}
            {displayedPoints.map((pt, idx) => {
              const cx = mapX(idx);
              const isYearActive = idx === activeYearIdx;
              const colWidth =
                displayedPoints.length > 1 ? plotW / (displayedPoints.length - 1) : plotW;

              return (
                <g key={`x-col-${pt.year}`}>
                  {/* X-Axis Year & Phase Caption */}
                  <text
                    x={cx}
                    y={padT + plotH + 19}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight={isYearActive ? '800' : '600'}
                    className={`font-mono transition-colors ${
                      isYearActive
                        ? 'fill-emerald-700 dark:fill-emerald-400'
                        : 'fill-slate-700 dark:fill-slate-300'
                    }`}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {pt.year}
                  </text>
                  <text
                    x={cx}
                    y={padT + plotH + 34}
                    textAnchor="middle"
                    fontSize="9.5"
                    className={
                      isYearActive
                        ? 'fill-emerald-700 dark:fill-emerald-400 font-semibold'
                        : 'fill-slate-400 dark:fill-slate-500'
                    }
                  >
                    {pt.phaseLabel}
                  </text>

                  {/* Full-Height Interactive Hover / Focus Hit Column */}
                  <rect
                    x={cx - colWidth / 2}
                    y={padT}
                    width={colWidth}
                    height={plotH + 38}
                    fill="transparent"
                    tabIndex={0}
                    role="button"
                    aria-label={`Tahun ${pt.year} (${pt.phaseLabel}): Islamicity Index ${pt.islamicityIndex.toFixed(1)}, SDGs Index ${pt.sdgIndex.toFixed(1)}`}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredYearIdx(idx)}
                    onMouseLeave={() => setHoveredYearIdx(null)}
                    onFocus={() => setHoveredYearIdx(idx)}
                    onBlur={() => setHoveredYearIdx(null)}
                    onClick={() => setPinnedYearIdx(prev => (prev === idx ? null : idx))}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPinnedYearIdx(prev => (prev === idx ? null : idx));
                      }
                    }}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Non-Clipping Year Snapshot & Milestone Callout */}
      {activePoint && (
        <div
          key={`trend-snapshot-${activePoint.year}`}
          className="animate-branch-tooltip p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                Tahun {activePoint.year}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Fase {activePoint.phaseLabel}
              </span>
              {activePoint.yoyIslamicityDelta !== null && (
                <>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                    YoY Islamicity: +{activePoint.yoyIslamicityDelta.toFixed(1)} · SDGs: +
                    {(activePoint.yoySdgDelta ?? 0).toFixed(1)}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums">
              {SERIES_CONFIGS.filter(s => visibleSeries[s.key]).map(s => (
                <span key={s.key} className={`font-bold ${s.textClass}`}>
                  {s.shortLabel}: {activePoint[s.key].toFixed(1)}
                </span>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong>Capaian Strategis {activePoint.year}:</strong> {activePoint.milestoneNote}
          </p>
        </div>
      )}
    </section>
  );
};
