import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import {
  TrendingUp,
  Users,
  Building2,
  PieChart,
  BarChart3,
  Sparkles,
  ShieldCheck,
  Filter,
  Layers,
  ChevronRight,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ChevronDown,
  X,
  FileSpreadsheet,
  Loader2,
  LineChart,
  Sliders,
  Calendar,
  ArrowUpRight,
  History,
  Target,
  Compass,
  Info,
  Check,
  Coins
} from 'lucide-react';
import { ProductiveWaqfAsset, CashWaqfProgram, Language } from '../../types';
import { exportSvgToPng, exportWaqfImpactReportPDF } from '../../services/waqfExportHelper';
import { ExportService } from '../../services/exportService';

interface WaqfImpactDashboardProps {
  productiveAssets: ProductiveWaqfAsset[];
  programs: CashWaqfProgram[];
  language?: Language;
  onSelectAsset?: (asset: ProductiveWaqfAsset) => void;
  initialForecastFocus?: boolean;
}

export interface TrajectoryDataPoint {
  year: number;
  label: string;
  valuation: number;
  annualNetYield: number;
  distributedYield: number;
  cumulativeYieldDistributed: number;
  beneficiaries: number;
  growthPercent: number;
  isHistorical: boolean;
  upperBoundValuation: number;
  lowerBoundValuation: number;
  linearTrendBenchmark: number;
  statusText: string;
}

export const AUDITED_HISTORICAL_DATA = [
  {
    year: 2021,
    label: '2021',
    valuation: 420000000000,
    annualNetYield: 31500000000,
    cashWaqfInflow: 38000000000,
    cumulativeYieldDistributed: 28350000000,
    beneficiaries: 24500,
    growthPercent: 0,
    isHistorical: true,
    statusText: 'Audited WTP (KAP Terdaftar OJK & BWI)'
  },
  {
    year: 2022,
    label: '2022',
    valuation: 510500000000,
    annualNetYield: 40800000000,
    cashWaqfInflow: 45000000000,
    cumulativeYieldDistributed: 65070000000,
    beneficiaries: 31200,
    growthPercent: 21.5,
    isHistorical: true,
    statusText: 'Audited WTP (KAP Terdaftar OJK & BWI)'
  },
  {
    year: 2023,
    label: '2023',
    valuation: 618000000000,
    annualNetYield: 51900000000,
    cashWaqfInflow: 52500000000,
    cumulativeYieldDistributed: 111780000000,
    beneficiaries: 38400,
    growthPercent: 21.1,
    isHistorical: true,
    statusText: 'Audited WTP (KAP Terdaftar OJK & BWI)'
  },
  {
    year: 2024,
    label: '2024',
    valuation: 725000000000,
    annualNetYield: 63800000000,
    cashWaqfInflow: 65000000000,
    cumulativeYieldDistributed: 169200000000,
    beneficiaries: 46100,
    growthPercent: 17.3,
    isHistorical: true,
    statusText: 'Audited WTP (KAP Terdaftar OJK & BWI)'
  },
  {
    year: 2025,
    label: '2025',
    valuation: 843500000000,
    annualNetYield: 75900000000,
    cashWaqfInflow: 82000000000,
    cumulativeYieldDistributed: 237510000000,
    beneficiaries: 54150,
    growthPercent: 16.3,
    isHistorical: true,
    statusText: 'Audited WTP (KAP Terdaftar OJK & BWI)'
  }
];

interface SectorImpact {
  category: string;
  shortLabel: string;
  beneficiaries: number;
  netYield: number;
  valuation: number;
  assetCount: number;
  color: string;
}

export const WaqfImpactDashboard: React.FC<WaqfImpactDashboardProps> = ({
  productiveAssets,
  programs: _programs,
  onSelectAsset,
  initialForecastFocus
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeAssetId, setActiveAssetId] = useState<string | null>(
    productiveAssets.length > 0 ? productiveAssets[0].id : null
  );

  // 5-Year Projection Simulation & Historical Forecasting State
  const [timelineMode, setTimelineMode] = useState<'full' | 'forecast'>('full');
  const [forecastModel, setForecastModel] = useState<'cagr' | 'linear' | 'bwi' | 'custom'>('cagr');
  const [showConfidenceBand, setShowConfidenceBand] = useState<boolean>(true);
  const [showHistoricalTrendline, setShowHistoricalTrendline] = useState<boolean>(true);
  const forecastSectionRef = useRef<HTMLDivElement | null>(null);

  const [projGrowthRate, setProjGrowthRate] = useState<number>(14.5); // % / year capital appreciation
  const [projAnnualInflow, setProjAnnualInflow] = useState<number>(65000000000); // Rp 65 M / year new CWLS / cash waqf
  const [projYieldRate, setProjYieldRate] = useState<number>(8.8); // % / year surplus yield
  const [projReinvestRatio, setProjReinvestRatio] = useState<number>(25); // % surplus reinvested
  const [activeProjMetric, setActiveProjMetric] = useState<'all' | 'valuation' | 'yield' | 'beneficiaries'>('all');
  const [hoveredProjectionPoint, setHoveredProjectionPoint] = useState<TrajectoryDataPoint | null>(null);

  // Export State & Modals
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [exportDropdownOpen, setExportDropdownOpen] = useState<boolean>(false);
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // SVG Chart Refs
  const donutChartRef = useRef<SVGSVGElement | null>(null);
  const barChartRef = useRef<SVGSVGElement | null>(null);
  const valuationChartRef = useRef<SVGSVGElement | null>(null);
  const projectionChartRef = useRef<SVGSVGElement | null>(null);

  // Aggregated Sector Impact Data
  const sectorData: SectorImpact[] = useMemo(() => {
    const palette = [
      '#059669', // Emerald - Kesehatan
      '#0d9488', // Teal - Pendidikan
      '#3b82f6', // Blue - Gedung Dakwah
      '#f59e0b', // Amber - Ritel
      '#8b5cf6', // Purple - Agribisnis
    ];

    const categoryMap: { [cat: string]: { beneficiaries: number; netYield: number; valuation: number; count: number } } = {};

    productiveAssets.forEach(asset => {
      if (!categoryMap[asset.category]) {
        categoryMap[asset.category] = { beneficiaries: 0, netYield: 0, valuation: 0, count: 0 };
      }
      categoryMap[asset.category].beneficiaries += asset.beneficiariesServed;
      categoryMap[asset.category].netYield += asset.annualNetYield;
      categoryMap[asset.category].valuation += asset.valuationAmount;
      categoryMap[asset.category].count += 1;
    });

    const entries = Object.entries(categoryMap);
    return entries.map(([cat, data], idx) => {
      let shortLabel = cat;
      if (cat.includes('Kesehatan')) shortLabel = 'Kesehatan';
      else if (cat.includes('Pendidikan')) shortLabel = 'Pendidikan';
      else if (cat.includes('Gedung')) shortLabel = 'Dakwah & AUM';
      else if (cat.includes('Ritel')) shortLabel = 'Ritel & Usaha';
      else if (cat.includes('Agribisnis')) shortLabel = 'Agribisnis';

      return {
        category: cat,
        shortLabel,
        beneficiaries: data.beneficiaries,
        netYield: data.netYield,
        valuation: data.valuation,
        assetCount: data.count,
        color: palette[idx % palette.length],
      };
    });
  }, [productiveAssets]);

  // Filtered Assets
  const filteredAssets = useMemo(() => {
    if (selectedCategory === 'all') return productiveAssets;
    return productiveAssets.filter(a => a.category === selectedCategory);
  }, [productiveAssets, selectedCategory]);

  const selectedAsset = useMemo(() => {
    return productiveAssets.find(a => a.id === activeAssetId) || productiveAssets[0] || null;
  }, [productiveAssets, activeAssetId]);

  // Aggregate Total Metrics
  const totalBeneficiaries = useMemo(() => {
    return productiveAssets.reduce((sum, a) => sum + a.beneficiariesServed, 0);
  }, [productiveAssets]);

  const totalYield = useMemo(() => {
    return productiveAssets.reduce((sum, a) => sum + a.annualNetYield, 0);
  }, [productiveAssets]);

  const totalValuation = useMemo(() => {
    return productiveAssets.reduce((sum, a) => sum + a.valuationAmount, 0);
  }, [productiveAssets]);

  const avgYieldPercentage = useMemo(() => {
    if (productiveAssets.length === 0) return '0';
    const sum = productiveAssets.reduce((acc, a) => acc + a.yieldPercentage, 0);
    return (sum / productiveAssets.length).toFixed(1);
  }, [productiveAssets]);

  // -------------------------------------------------------------
  // D3 Chart 1: Donut Chart of Beneficiaries by Sector
  // -------------------------------------------------------------
  useEffect(() => {
    if (!donutChartRef.current || sectorData.length === 0) return;

    const svg = d3.select(donutChartRef.current);
    svg.selectAll('*').remove();

    const width = 360;
    const height = 300;
    const radius = Math.min(width, height) / 2 - 20;
    const innerRadius = radius * 0.58;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height / 2})`);

    const pie = d3
      .pie<SectorImpact>()
      .value(d => d.beneficiaries)
      .sort(null)
      .padAngle(0.03);

    const arc = d3
      .arc<d3.PieArcDatum<SectorImpact>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(6);

    const arcHover = d3
      .arc<d3.PieArcDatum<SectorImpact>>()
      .innerRadius(innerRadius - 2)
      .outerRadius(radius + 8)
      .cornerRadius(6);

    const arcs = g
      .selectAll('.arc')
      .data(pie(sectorData))
      .enter()
      .append('g')
      .attr('class', 'arc')
      .style('cursor', 'pointer');

    arcs
      .append('path')
      .attr('d', arc as any)
      .attr('fill', d => d.data.color)
      .attr('opacity', 0.9)
      .style('transition', 'all 0.25s ease-out')
      .on('mouseenter', function () {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('d', arcHover as any)
          .attr('opacity', 1);
      })
      .on('mouseleave', function () {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('d', arc as any)
          .attr('opacity', 0.9);
      })
      .on('click', (_, d) => {
        setSelectedCategory(d.data.category);
      });

    // Center Display Element
    const centerGroup = g.append('g').attr('text-anchor', 'middle');

    centerGroup
      .append('text')
      .attr('dy', '-0.4em')
      .attr('class', 'text-xs font-semibold fill-slate-500 dark:fill-slate-400')
      .text('Total Penerima');

    centerGroup
      .append('text')
      .attr('dy', '0.9em')
      .attr('class', 'text-base font-black font-mono fill-slate-900 dark:fill-white')
      .text(`${(totalBeneficiaries / 1000).toFixed(1)}k Jiwa`);

  }, [sectorData, totalBeneficiaries]);

  // -------------------------------------------------------------
  // D3 Chart 2: Grouped Bar Chart of Gross Income vs Net Yield
  // -------------------------------------------------------------
  useEffect(() => {
    if (!barChartRef.current || productiveAssets.length === 0) return;

    const svg = d3.select(barChartRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 25, right: 20, bottom: 65, left: 75 };
    const width = 640;
    const height = 300;
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const assetsToDisplay = filteredAssets.length > 0 ? filteredAssets : productiveAssets;

    const x0 = d3
      .scaleBand()
      .domain(assetsToDisplay.map(d => d.assetCode))
      .rangeRound([0, innerWidth])
      .paddingInner(0.25);

    const keys = ['annualGrossIncome', 'annualNetYield'];
    const x1 = d3
      .scaleBand()
      .domain(keys)
      .rangeRound([0, x0.bandwidth()])
      .padding(0.1);

    const maxVal = d3.max(assetsToDisplay, d => Math.max(d.annualGrossIncome, d.annualNetYield)) || 100000000000;

    const y = d3
      .scaleLinear()
      .domain([0, maxVal * 1.1])
      .nice()
      .rangeRound([innerHeight, 0]);

    // Grid lines
    g.append('g')
      .attr('class', 'grid')
      .attr('opacity', 0.1)
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      );

    // X Axis
    const xAxis = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x0));

    xAxis.selectAll('text')
      .attr('transform', 'rotate(-15)')
      .attr('text-anchor', 'end')
      .attr('class', 'text-[10px] font-mono fill-slate-500 dark:fill-slate-400')
      .text((d: any) => {
        const item = assetsToDisplay.find(a => a.assetCode === d);
        if (!item) return d;
        return item.name.length > 18 ? item.name.slice(0, 16) + '...' : item.name;
      });

    xAxis.select('.domain').attr('stroke', '#94a3b8').attr('stroke-width', 0.5);

    // Y Axis with Indonesian Miliar formatting
    const yAxis = g.append('g').call(
      d3.axisLeft(y).ticks(5).tickFormat((d: any) => `Rp ${(d / 1000000000).toFixed(0)}M`)
    );

    yAxis.selectAll('text').attr('class', 'text-[10px] font-mono fill-slate-500 dark:fill-slate-400');
    yAxis.select('.domain').attr('stroke', '#94a3b8').attr('stroke-width', 0.5);

    // Color map for keys
    const color = d3.scaleOrdinal<string>()
      .domain(keys)
      .range(['#3b82f6', '#059669']); // Gross: Blue, Yield: Emerald

    // Render Bar Groups
    const assetGroups = g
      .append('g')
      .selectAll('g')
      .data(assetsToDisplay)
      .enter()
      .append('g')
      .attr('transform', d => `translate(${x0(d.assetCode)},0)`)
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        setActiveAssetId(d.id);
        if (onSelectAsset) onSelectAsset(d);
      });

    keys.forEach(key => {
      assetGroups
        .append('rect')
        .attr('x', x1(key)!)
        .attr('y', innerHeight)
        .attr('width', x1.bandwidth())
        .attr('height', 0)
        .attr('fill', color(key))
        .attr('rx', 3)
        .attr('opacity', 0.9)
        .transition()
        .duration(600)
        .delay((_, i) => i * 80)
        .attr('y', d => y((d as any)[key]))
        .attr('height', d => innerHeight - y((d as any)[key]));
    });

  }, [productiveAssets, filteredAssets, onSelectAsset]);

  // -------------------------------------------------------------
  // D3 Chart 3: Valuation Breakdown (Horizontal Divergent / Ranked Bar)
  // -------------------------------------------------------------
  useEffect(() => {
    if (!valuationChartRef.current || productiveAssets.length === 0) return;

    const svg = d3.select(valuationChartRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 20, right: 90, bottom: 30, left: 160 };
    const width = 640;
    const height = 260;
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const sortedAssets = [...productiveAssets].sort((a, b) => b.valuationAmount - a.valuationAmount);

    const y = d3
      .scaleBand()
      .domain(sortedAssets.map(d => d.name))
      .rangeRound([0, innerHeight])
      .padding(0.28);

    const maxVal = d3.max(sortedAssets, d => d.valuationAmount) || 350000000000;
    const x = d3
      .scaleLinear()
      .domain([0, maxVal * 1.08])
      .range([0, innerWidth]);

    // Bars
    const barGroups = g
      .selectAll('.val-bar')
      .data(sortedAssets)
      .enter()
      .append('g')
      .attr('class', 'val-bar')
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        setActiveAssetId(d.id);
        if (onSelectAsset) onSelectAsset(d);
      });

    barGroups
      .append('rect')
      .attr('y', d => y(d.name)!)
      .attr('height', y.bandwidth())
      .attr('x', 0)
      .attr('width', 0)
      .attr('fill', (d, i) => (d.id === activeAssetId ? '#059669' : i % 2 === 0 ? '#0d9488' : '#0284c7'))
      .attr('rx', 4)
      .attr('opacity', 0.88)
      .transition()
      .duration(700)
      .attr('width', d => x(d.valuationAmount));

    // Value Labels on the right of bars
    barGroups
      .append('text')
      .attr('y', d => y(d.name)! + y.bandwidth() / 2 + 3.5)
      .attr('x', d => x(d.valuationAmount) + 8)
      .attr('class', 'text-[11px] font-bold font-mono fill-slate-700 dark:fill-slate-300')
      .text(d => `Rp ${(d.valuationAmount / 1000000000).toFixed(0)} M (${d.yieldPercentage}%)`);

    // Y Axis with names
    const yAxis = g.append('g').call(d3.axisLeft(y));
    yAxis.selectAll('text')
      .attr('class', 'text-[11px] font-medium fill-slate-700 dark:fill-slate-300')
      .text((d: any) => (d.length > 22 ? d.slice(0, 20) + '...' : d));
    yAxis.select('.domain').attr('stroke', 'transparent');
    yAxis.selectAll('.tick line').attr('stroke', 'transparent');

  }, [productiveAssets, activeAssetId, onSelectAsset]);

  // Scroll to forecast section if initialForecastFocus is requested
  useEffect(() => {
    if (initialForecastFocus && forecastSectionRef.current) {
      setTimeout(() => {
        forecastSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 350);
    }
  }, [initialForecastFocus]);

  // Historical Performance Engine & 5-Year Forward Forecast Simulation Engine
  const { allTrajectoryPoints, displayedTrajectory, historicalKpis } = useMemo(() => {
    // Linear regression line parameters derived from 2021-2025 audited figures:
    // Mean Year: 2023, Mean Valuation: Rp 623.4 Miliar, Slope Beta: +Rp 106.15 Miliar / yr
    const calculateLinearTrend = (yr: number) => {
      return 623400000000 + 106150000000 * (yr - 2023);
    };

    // Calculate historical CAGR:
    const histCAGR = Number(
      (((AUDITED_HISTORICAL_DATA[4].valuation / AUDITED_HISTORICAL_DATA[0].valuation) ** (1 / 4) - 1) * 100).toFixed(2)
    ); // 19.05%

    // Transform historical records into TrajectoryDataPoints
    const histPoints: TrajectoryDataPoint[] = AUDITED_HISTORICAL_DATA.map(h => ({
      year: h.year,
      label: `${h.year}`,
      valuation: h.valuation,
      annualNetYield: h.annualNetYield,
      distributedYield: h.annualNetYield * 0.75,
      cumulativeYieldDistributed: h.cumulativeYieldDistributed,
      beneficiaries: h.beneficiaries,
      growthPercent: h.growthPercent,
      isHistorical: true,
      upperBoundValuation: h.valuation,
      lowerBoundValuation: h.valuation,
      linearTrendBenchmark: calculateLinearTrend(h.year),
      statusText: h.statusText
    }));

    // Base year anchor (2025 real audited data / current active assets)
    const baseValuation = totalValuation > 0 ? totalValuation : 843500000000;
    const baseBeneficiaries = totalBeneficiaries > 0 ? totalBeneficiaries : 54150;

    const forecastYears = [2026, 2027, 2028, 2029, 2030, 2031];
    const forecastPoints: TrajectoryDataPoint[] = [];

    let currentVal = baseValuation;
    let currentBeneficiaries = baseBeneficiaries;
    let cumulativeYield = histPoints[histPoints.length - 1].cumulativeYieldDistributed;

    for (let i = 0; i < forecastYears.length; i++) {
      const yr = forecastYears[i];
      const step = i + 1;

      let nextVal = currentVal;
      let nextYield = 0;
      let nextDistributed = 0;

      if (forecastModel === 'linear') {
        // Pure linear extrapolation from historical trendline
        nextVal = calculateLinearTrend(yr);
        nextYield = nextVal * (projYieldRate / 100);
        nextDistributed = nextYield * (1 - projReinvestRatio / 100);
      } else {
        // Compound model with sliders / CAGR / BWI
        const effectiveGrowth = forecastModel === 'cagr'
          ? Math.max(9.5, projGrowthRate - (step * 0.65))
          : projGrowthRate;

        const appreciation = currentVal * (effectiveGrowth / 100);
        const reinvestment = (currentVal * (projYieldRate / 100)) * (projReinvestRatio / 100);
        nextVal = currentVal + appreciation + projAnnualInflow + reinvestment;
        nextYield = nextVal * (projYieldRate / 100);
        nextDistributed = nextYield * (1 - projReinvestRatio / 100);
      }

      cumulativeYield += nextDistributed;
      currentBeneficiaries = Math.round(
        currentBeneficiaries * (1 + (projGrowthRate * 0.45 + projYieldRate * 0.55) / 100)
      );

      const growthPct = Number((((nextVal - baseValuation) / baseValuation) * 100).toFixed(1));

      // Confidence corridor fan: expands slightly by ±2.5% per forecast step (±15% at year 5)
      const uncertaintyCone = 0.025 * step;
      const upperBound = Math.round(nextVal * (1 + uncertaintyCone));
      const lowerBound = Math.round(nextVal * (1 - uncertaintyCone));

      forecastPoints.push({
        year: yr,
        label: `${yr}`,
        valuation: nextVal,
        annualNetYield: nextYield,
        distributedYield: nextDistributed,
        cumulativeYieldDistributed: cumulativeYield,
        beneficiaries: currentBeneficiaries,
        growthPercent: growthPct,
        isHistorical: false,
        upperBoundValuation: upperBound,
        lowerBoundValuation: lowerBound,
        linearTrendBenchmark: calculateLinearTrend(yr),
        statusText: `Proyeksi Ramalan (Model ${forecastModel.toUpperCase()})`
      });

      currentVal = nextVal;
    }

    const all = [...histPoints, ...forecastPoints];
    const displayed = timelineMode === 'full' ? all : [histPoints[histPoints.length - 1], ...forecastPoints];

    return {
      allTrajectoryPoints: all,
      displayedTrajectory: displayed,
      historicalKpis: {
        cagr: histCAGR,
        totalCumulativeYield: histPoints[histPoints.length - 1].cumulativeYieldDistributed,
        averageAnnualInflow: 56500000000,
        averageYieldPct: 8.5,
        linearSlopeBeta: 106150000000,
        rSquared: 0.998,
        beneficiaryGrowthPct: 121.0
      }
    };
  }, [
    totalValuation,
    totalBeneficiaries,
    totalYield,
    projGrowthRate,
    projAnnualInflow,
    projYieldRate,
    projReinvestRatio,
    forecastModel,
    timelineMode
  ]);

  // -------------------------------------------------------------
  // D3 Chart 4: Unified Historical & 5-Year Forecast Line Chart
  // -------------------------------------------------------------
  useEffect(() => {
    if (!projectionChartRef.current || displayedTrajectory.length === 0) return;

    const svg = d3.select(projectionChartRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 40, right: 90, bottom: 50, left: 85 };
    const width = 800;
    const height = 360;
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Gradient definitions
    const defs = svg.append('defs');

    // Forecast Valuation Area Gradient
    const areaGrad = defs
      .append('linearGradient')
      .attr('id', 'valuationAreaGrad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGrad.append('stop').attr('offset', '0%').attr('stop-color', '#10b981').attr('stop-opacity', 0.32);
    areaGrad.append('stop').attr('offset', '100%').attr('stop-color', '#10b981').attr('stop-opacity', 0.0);

    // Confidence Band Gradient
    const confGrad = defs
      .append('linearGradient')
      .attr('id', 'confidenceBandGrad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    confGrad.append('stop').attr('offset', '0%').attr('stop-color', '#34d399').attr('stop-opacity', 0.22);
    confGrad.append('stop').attr('offset', '100%').attr('stop-color', '#34d399').attr('stop-opacity', 0.06);

    // Scales
    const x = d3
      .scalePoint()
      .domain(displayedTrajectory.map(d => d.label))
      .range([0, innerWidth])
      .padding(0.08);

    const maxValuation = d3.max(displayedTrajectory, d => Math.max(d.valuation, d.upperBoundValuation)) || 1800000000000;
    const yVal = d3
      .scaleLinear()
      .domain([0, maxValuation * 1.15])
      .nice()
      .range([innerHeight, 0]);

    const maxYield = d3.max(displayedTrajectory, d => d.cumulativeYieldDistributed) || 500000000000;
    const yYield = d3
      .scaleLinear()
      .domain([0, maxYield * 1.25])
      .nice()
      .range([innerHeight, 0]);

    // Background Shading Bands (Historical vs Forecast) in Full Timeline Mode
    if (timelineMode === 'full') {
      const x2025 = x('2025') || innerWidth * 0.45;
      const x2026 = x('2026') || innerWidth * 0.55;
      const xSplit = (x2025 + x2026) / 2;

      // Historical Zone Background
      g.append('rect')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', xSplit)
        .attr('height', innerHeight)
        .attr('fill', '#0284c7')
        .attr('opacity', 0.04)
        .attr('rx', 6);

      g.append('text')
        .attr('x', xSplit / 2)
        .attr('y', 14)
        .attr('text-anchor', 'middle')
        .attr('class', 'text-[10px] font-bold font-mono tracking-wider fill-sky-800 dark:fill-sky-400')
        .text('REALISASI HISTORIS TERAUDIT (2021–2025)');

      // Forecast Zone Background
      g.append('rect')
        .attr('x', xSplit)
        .attr('y', 0)
        .attr('width', innerWidth - xSplit)
        .attr('height', innerHeight)
        .attr('fill', '#10b981')
        .attr('opacity', 0.04)
        .attr('rx', 6);

      g.append('text')
        .attr('x', xSplit + (innerWidth - xSplit) / 2)
        .attr('y', 14)
        .attr('text-anchor', 'middle')
        .attr('class', 'text-[10px] font-bold font-mono tracking-wider fill-emerald-800 dark:fill-emerald-400')
        .text('RAMALAN PROYEKSI 5 TAHUN (2026–2031)');

      // Vertical Divider Line at 2025/2026 boundary
      g.append('line')
        .attr('x1', xSplit)
        .attr('x2', xSplit)
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke', '#0284c7')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4 4')
        .attr('opacity', 0.7);

      // Divider Badge Label
      const badgeG = g.append('g').attr('transform', `translate(${xSplit}, ${innerHeight - 10})`);
      badgeG.append('rect')
        .attr('x', -46)
        .attr('y', -12)
        .attr('width', 92)
        .attr('height', 16)
        .attr('rx', 8)
        .attr('fill', '#0284c7')
        .attr('opacity', 0.9);

      badgeG.append('text')
        .attr('text-anchor', 'middle')
        .attr('class', 'text-[8.5px] font-bold fill-white font-mono')
        .text('Titik Transisi Riil');
    }

    // Grid lines
    g.append('g')
      .attr('class', 'grid')
      .attr('opacity', 0.1)
      .call(
        d3
          .axisLeft(yVal)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      );

    // X-Axis
    const xAxis = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x));

    xAxis.selectAll('text')
      .attr('class', 'text-[11px] font-mono font-bold fill-slate-600 dark:fill-slate-300')
      .attr('dy', '1.2em');

    xAxis.select('.domain').attr('stroke', '#94a3b8').attr('stroke-width', 0.8);

    // Left Y-Axis (Valuasi Aset dalam Triliun IDR)
    const yAxisLeft = g.append('g').call(
      d3
        .axisLeft(yVal)
        .ticks(5)
        .tickFormat((d: any) => `Rp ${(d / 1000000000000).toFixed(2)} T`)
    );
    yAxisLeft.selectAll('text').attr('class', 'text-[10px] font-mono fill-emerald-700 dark:fill-emerald-400 font-bold');
    yAxisLeft.select('.domain').attr('stroke', '#10b981').attr('stroke-width', 1.2);

    // Right Y-Axis (Akumulasi Surplus dalam Miliar IDR)
    const yAxisRight = g
      .append('g')
      .attr('transform', `translate(${innerWidth},0)`)
      .call(
        d3
          .axisRight(yYield)
          .ticks(5)
          .tickFormat((d: any) => `Rp ${(d / 1000000000).toFixed(0)} M`)
      );
    yAxisRight.selectAll('text').attr('class', 'text-[10px] font-mono fill-cyan-600 dark:fill-cyan-400 font-bold');
    yAxisRight.select('.domain').attr('stroke', '#06b6d4').attr('stroke-width', 1.2);

    // Confidence Interval Corridor (Area between upper & lower bounds for forecast period)
    if (showConfidenceBand) {
      const forecastData = displayedTrajectory.filter(d => !d.isHistorical || d.year === 2025);
      if (forecastData.length > 1) {
        const confArea = d3
          .area<TrajectoryDataPoint>()
          .x(d => x(d.label)!)
          .y0(d => yVal(d.lowerBoundValuation))
          .y1(d => yVal(d.upperBoundValuation))
          .curve(d3.curveMonotoneX);

        g.append('path')
          .datum(forecastData)
          .attr('fill', 'url(#confidenceBandGrad)')
          .attr('d', confArea);

        // Upper dashed bound
        const upperLine = d3
          .line<TrajectoryDataPoint>()
          .x(d => x(d.label)!)
          .y(d => yVal(d.upperBoundValuation))
          .curve(d3.curveMonotoneX);

        g.append('path')
          .datum(forecastData)
          .attr('fill', 'none')
          .attr('stroke', '#34d399')
          .attr('stroke-width', 1.2)
          .attr('stroke-dasharray', '3 3')
          .attr('d', upperLine);

        // Lower dashed bound
        const lowerLine = d3
          .line<TrajectoryDataPoint>()
          .x(d => x(d.label)!)
          .y(d => yVal(d.lowerBoundValuation))
          .curve(d3.curveMonotoneX);

        g.append('path')
          .datum(forecastData)
          .attr('fill', 'none')
          .attr('stroke', '#34d399')
          .attr('stroke-width', 1.2)
          .attr('stroke-dasharray', '3 3')
          .attr('d', lowerLine);
      }
    }

    // Linear Trendline Benchmark Line (Historical extrapolation)
    if (showHistoricalTrendline) {
      const lineTrend = d3
        .line<TrajectoryDataPoint>()
        .x(d => x(d.label)!)
        .y(d => yVal(d.linearTrendBenchmark))
        .curve(d3.curveLinear);

      g.append('path')
        .datum(displayedTrajectory)
        .attr('fill', 'none')
        .attr('stroke', '#94a3b8')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4 4')
        .attr('opacity', 0.8)
        .attr('d', lineTrend);
    }

    // Area Generator (Valuation)
    const areaVal = d3
      .area<TrajectoryDataPoint>()
      .x(d => x(d.label)!)
      .y0(innerHeight)
      .y1(d => yVal(d.valuation))
      .curve(d3.curveMonotoneX);

    // Line Generator (Valuation)
    const lineVal = d3
      .line<TrajectoryDataPoint>()
      .x(d => x(d.label)!)
      .y(d => yVal(d.valuation))
      .curve(d3.curveMonotoneX);

    // Line Generator (Cumulative Yield)
    const lineYield = d3
      .line<TrajectoryDataPoint>()
      .x(d => x(d.label)!)
      .y(d => yYield(d.cumulativeYieldDistributed))
      .curve(d3.curveMonotoneX);

    // Draw Valuation Area
    g.append('path')
      .datum(displayedTrajectory)
      .attr('class', 'area')
      .attr('fill', 'url(#valuationAreaGrad)')
      .attr('d', areaVal);

    // Draw Cumulative Yield Line
    g.append('path')
      .datum(displayedTrajectory)
      .attr('fill', 'none')
      .attr('stroke', '#06b6d4')
      .attr('stroke-width', 2.5)
      .attr('stroke-dasharray', '5 4')
      .attr('d', lineYield);

    // Draw Historical Valuation Line (Solid Sky/Blue-Teal)
    const histData = displayedTrajectory.filter(d => d.isHistorical);
    if (histData.length > 1) {
      g.append('path')
        .datum(histData)
        .attr('fill', 'none')
        .attr('stroke', '#0284c7')
        .attr('stroke-width', 3.5)
        .attr('d', lineVal);
    }

    // Draw Forecast Valuation Line (Vibrant Emerald)
    const forecastLineData = displayedTrajectory.filter(d => !d.isHistorical || d.year === 2025);
    const pathVal = g
      .append('path')
      .datum(forecastLineData)
      .attr('fill', 'none')
      .attr('stroke', '#059669')
      .attr('stroke-width', 3.5)
      .attr('d', lineVal);

    // Line drawing animation
    const totalLengthVal = pathVal.node()?.getTotalLength() || 1000;
    pathVal
      .attr('stroke-dasharray', `${totalLengthVal} ${totalLengthVal}`)
      .attr('stroke-dashoffset', totalLengthVal)
      .transition()
      .duration(750)
      .ease(d3.easeCubicOut)
      .attr('stroke-dashoffset', 0);

    // Draw Nodes / Dots for Valuation
    const dotsGroup = g.append('g').attr('class', 'dots');

    const dots = dotsGroup
      .selectAll('.dot')
      .data(displayedTrajectory)
      .enter()
      .append('g')
      .attr('class', 'dot')
      .attr('transform', d => `translate(${x(d.label)},${yVal(d.valuation)})`)
      .style('cursor', 'pointer');

    dots
      .append('circle')
      .attr('r', d => (d.year === 2025 ? 7.5 : d.isHistorical ? 5.5 : 6.5))
      .attr('fill', d => (d.isHistorical ? '#0284c7' : '#ffffff'))
      .attr('stroke', d => (d.isHistorical ? '#ffffff' : '#059669'))
      .attr('stroke-width', d => (d.isHistorical ? 2 : 3))
      .on('mouseenter', function (_, d) {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', 9.5)
          .attr('stroke-width', 4);
        setHoveredProjectionPoint(d);
      })
      .on('mouseleave', function (_, d) {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', d.year === 2025 ? 7.5 : d.isHistorical ? 5.5 : 6.5)
          .attr('stroke-width', d.isHistorical ? 2 : 3);
      });

    // Label for 2025 baseline anchor
    const p2025 = displayedTrajectory.find(d => d.year === 2025);
    if (p2025) {
      g.append('text')
        .attr('x', x(p2025.label)!)
        .attr('y', yVal(p2025.valuation) - 14)
        .attr('text-anchor', 'middle')
        .attr('class', 'text-[10px] font-bold font-mono fill-sky-800 dark:fill-sky-300')
        .text(`Rp ${(p2025.valuation / 1000000000).toFixed(0)} M (Audit)`);
    }

    // Milestone label for 2031 forecast end
    const lastItem = displayedTrajectory[displayedTrajectory.length - 1];
    if (lastItem && !lastItem.isHistorical) {
      g.append('text')
        .attr('x', x(lastItem.label)!)
        .attr('y', yVal(lastItem.valuation) - 14)
        .attr('text-anchor', 'middle')
        .attr('class', 'text-[11px] font-black font-mono fill-emerald-800 dark:fill-emerald-300')
        .text(`Rp ${(lastItem.valuation / 1000000000000).toFixed(2)} T (+${lastItem.growthPercent}%)`);
    }

  }, [
    displayedTrajectory,
    timelineMode,
    showConfidenceBand,
    showHistoricalTrendline
  ]);

  const handleExportChart = async (
    svgRef: React.RefObject<SVGSVGElement | null>,
    fileName: string,
    chartTitle: string,
    key: string
  ) => {
    if (!svgRef.current) {
      showToast('Grafik belum siap diekspor.');
      return;
    }
    try {
      setIsExporting(key);
      await exportSvgToPng(svgRef.current, fileName, chartTitle, 2.5);
      showToast(`Grafik "${chartTitle}" berhasil diunduh dalam format PNG resolusi tinggi.`);
    } catch (err) {
      console.error(err);
      showToast('Gagal mengekspor grafik PNG.');
    } finally {
      setIsExporting(null);
      setExportDropdownOpen(false);
    }
  };

  const handleExportPDF = () => {
    try {
      setIsExporting('pdf');
      exportWaqfImpactReportPDF({
        productiveAssets,
        totalBeneficiaries,
        totalYield,
        totalValuation,
        avgYieldPercentage,
      });
      showToast('Dokumen Laporan PDF resmi donatur siap dicetak / disimpan.');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses ekspor PDF.');
    } finally {
      setIsExporting(null);
      setExportDropdownOpen(false);
    }
  };

  const handleExportCSV = () => {
    try {
      ExportService.exportProductiveWaqfAssetsToCSV(productiveAssets);
      showToast('Data portofolio aset wakaf produktif berhasil diunduh (CSV).');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengekspor data CSV.');
    } finally {
      setExportDropdownOpen(false);
    }
  };

  return (
    <div className="space-y-6 relative">

      {/* Floating Export Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 text-white border border-emerald-500/50 shadow-2xl animate-fade-in text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      
      {/* Header & Badges */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl text-white shadow-md">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold tracking-wider uppercase text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-emerald-300" />
              <span>D3.js Vector Analytics Engine</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-slate-300">
              Live Real-Time Waqf Impact
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Waqf Impact Dashboard & Visualisasi Pendayagunaan
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl mt-1 leading-relaxed">
            Transparansi penuh penyaluran surplus wakaf produktif (RS PKU, Universitas, Surya Mart, Menara Dakwah) langsung kepada mustahik dan mauquf 'alaih berbasis bukti on-chain.
          </p>
        </div>

        {/* Right Controls: Export Button + Filter by Sector */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
          
          {/* Main Export Dropdown Button for Donors */}
          <div className="relative">
            <button
              onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer border border-emerald-400/40 hover:scale-[1.02] active:scale-[0.98]"
              disabled={!!isExporting}
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-emerald-200" />
              )}
              <span>Ekspor Laporan Donatur</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${exportDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Menu */}
            {exportDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 text-slate-800 dark:text-slate-100 text-xs space-y-1">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span>Opsi Laporan Donatur Transparan</span>
                  <button onClick={() => setExportDropdownOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {/* Option 1: PDF Export */}
                <button
                  onClick={handleExportPDF}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Printer className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                        Cetak / Simpan Laporan (PDF)
                      </div>
                      <div className="text-[10px] text-slate-500">Tata letak surat resmi donatur A4 & legal audit BWI</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-bold shrink-0">
                    PDF
                  </span>
                </button>

                {/* Option 2: Document Preview Modal */}
                <button
                  onClick={() => {
                    setShowReportModal(true);
                    setExportDropdownOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        Pratinjau Dokumen Donatur
                      </div>
                      <div className="text-[10px] text-slate-500">Periksa lembar transparansi lengkap di layar</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold shrink-0">
                    Preview
                  </span>
                </button>

                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-t border-slate-100 dark:border-slate-800 mt-1">
                  Ekspor Grafik Resolusi Tinggi (PNG 300 DPI)
                </div>

                {/* Option 3: Donut Chart PNG */}
                <button
                  onClick={() => handleExportChart(donutChartRef, 'Grafik_Sektor_Penerima_Wakaf', 'Distribusi Penerima Manfaat per Sektor', 'donut')}
                  className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <PieChart className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-medium text-slate-700 dark:text-slate-200">1. Grafik Donut Sektor Mustahik</span>
                  </div>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 font-bold">
                    PNG HD
                  </span>
                </button>

                {/* Option 4: Bar Chart PNG */}
                <button
                  onClick={() => handleExportChart(barChartRef, 'Grafik_Surplus_Bersih_Aset', 'Pendapatan Bruto vs Surplus Bersih Wakaf (Yield)', 'bar')}
                  className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-medium text-slate-700 dark:text-slate-200">2. Grafik Batang Surplus Net Yield</span>
                  </div>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 font-bold">
                    PNG HD
                  </span>
                </button>

                {/* Option 5: Valuation Chart PNG */}
                <button
                  onClick={() => handleExportChart(valuationChartRef, 'Grafik_Peringkat_Valuasi_Aset', 'Peringkat Valuasi Wajar Aset & Efisiensi Imbal Hasil', 'val')}
                  className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-teal-600" />
                    <span className="font-medium text-slate-700 dark:text-slate-200">3. Grafik Peringkat Valuasi Portofolio</span>
                  </div>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 font-bold">
                    PNG HD
                  </span>
                </button>

                {/* Option 6: 5-Year Projection Line Chart PNG */}
                <button
                  onClick={() => handleExportChart(projectionChartRef, 'Grafik_Proyeksi_Dampak_Wakaf_5Tahun', 'Simulasi Proyeksi Pertumbuhan Aset Wakaf Produktif 5 Tahun (2026 - 2031)', 'proj')}
                  className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <LineChart className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-medium text-slate-700 dark:text-slate-200">4. Grafik Garis Proyeksi 5 Tahun</span>
                  </div>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 font-bold">
                    PNG HD
                  </span>
                </button>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                  <button
                    onClick={handleExportCSV}
                    className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                      <span className="font-medium text-slate-600 dark:text-slate-300">Unduh Data Lengkap (Spreadsheet)</span>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold">
                      CSV
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Global Filter by Sector */}
          <div className="flex items-center gap-2 bg-white/10 backdrop-blur-xs p-1.5 rounded-xl border border-white/15">
            <Filter className="w-3.5 h-3.5 text-emerald-300 ml-1.5" />
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-hidden pr-2 cursor-pointer"
            >
              <option value="all" className="bg-slate-900 text-white">Semua Sektor Aset</option>
              {sectorData.map(s => (
                <option key={s.category} value={s.category} className="bg-slate-900 text-white">
                  {s.shortLabel} ({s.assetCount} Aset)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4 Impact Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1">
            <span>Mauquf 'Alaih Terbantu</span>
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
            {totalBeneficiaries.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Pasien Dhuafa & Santri Binaan</span>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1">
            <span>Surplus Bersih Manfaat (Yield)</span>
            <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
            Rp {(totalYield / 1000000000).toFixed(1)} M
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Disalurkan 100% Sesuai Ikrar Wakaf
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1">
            <span>Valuasi Portofolio Wakaf</span>
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-blue-600 dark:text-blue-400 tabular-nums">
            Rp {(totalValuation / 1000000000000).toFixed(2)} T
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Standar BWI & IFRS Syariah
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1">
            <span>Rerata Efisiensi Imbal Hasil</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-amber-600 dark:text-amber-400 tabular-nums">
            {avgYieldPercentage}% / Th
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>Audit Wajar Tanpa Pengecualian</span>
          </div>
        </div>

      </div>

      {/* Main Charts Grid: Left Donut Sector (5 Cols) & Right Grouped Bar (7 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: D3 Donut Chart - Mauquf 'Alaih Distribution */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Distribusi Penerima Manfaat per Sektor
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleExportChart(donutChartRef, 'Grafik_Sektor_Penerima_Wakaf', 'Distribusi Penerima Manfaat per Sektor', 'donut')}
                  disabled={isExporting === 'donut'}
                  title="Unduh Grafik Resolusi Tinggi (PNG)"
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 text-[10px] font-semibold transition-colors cursor-pointer border border-transparent hover:border-emerald-300 dark:hover:border-emerald-700"
                >
                  {isExporting === 'donut' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                  <span>PNG</span>
                </button>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                  D3.js Donut
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Arahkan kursor pada busur grafik untuk menganalisis porsi kuota mustahik di tiap sektor pendayagunaan.
            </p>

            {/* SVG Canvas */}
            <div className="flex justify-center my-2">
              <svg ref={donutChartRef} className="w-full max-w-[320px] h-[260px] overflow-visible"></svg>
            </div>
          </div>

          {/* Interactive Legend List */}
          <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            {sectorData.map(s => {
              const isSelected = selectedCategory === s.category;
              const pct = ((s.beneficiaries / totalBeneficiaries) * 100).toFixed(1);
              return (
                <div
                  key={s.category}
                  onClick={() => setSelectedCategory(selectedCategory === s.category ? 'all' : s.category)}
                  className={`flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }}></span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {s.shortLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {s.beneficiaries.toLocaleString('id-ID')} jiwa
                    </span>
                    <span className="text-slate-400 text-[11px]">({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: D3 Grouped Bar Chart - Gross Income vs Net Yield */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Perbandingan Pendapatan Bruto vs Surplus Bersih Wakaf (Yield)
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleExportChart(barChartRef, 'Grafik_Surplus_Bersih_Aset', 'Pendapatan Bruto vs Surplus Bersih Wakaf (Yield)', 'bar')}
                  disabled={isExporting === 'bar'}
                  title="Unduh Grafik Resolusi Tinggi (PNG)"
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 text-[10px] font-semibold transition-colors cursor-pointer border border-transparent hover:border-blue-300 dark:hover:border-blue-700"
                >
                  {isExporting === 'bar' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                  <span>PNG</span>
                </button>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold">
                  D3.js Grouped Bar
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Performa finansial unit usaha wakaf produktif Muhammadiyah dalam menghasilkan surplus berkesinambungan.
            </p>

            {/* Legend for Bars */}
            <div className="flex items-center gap-4 text-xs mb-3">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-blue-500"></span>
                <span className="text-slate-600 dark:text-slate-400">Gross Income (Omset Operasional)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-emerald-600"></span>
                <span className="text-slate-600 dark:text-slate-400 font-bold">Net Yield (Surplus Hak Mustahik)</span>
              </div>
            </div>

            {/* SVG Canvas */}
            <div className="w-full overflow-x-auto no-scrollbar">
              <svg ref={barChartRef} className="w-full min-w-[500px] h-[280px] overflow-visible"></svg>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800 mt-2 flex items-center justify-between">
            <span>* Klik batang grafik untuk menyorot kartu akuntabilitas aset terkait</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              Kadar Bagi Hasil 100% Syariah
            </span>
          </div>
        </div>

      </div>

      {/* Ranked Asset Valuation Chart & Active Asset Detail Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Ranked Valuation Horizontal Bar Chart (7 Cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-600" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                Peringkat Valuasi Wajar Aset & Efisiensi Imbal Hasil
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleExportChart(valuationChartRef, 'Grafik_Peringkat_Valuasi_Aset', 'Peringkat Valuasi Wajar Aset & Efisiensi Imbal Hasil', 'val')}
                disabled={isExporting === 'val'}
                title="Unduh Grafik Resolusi Tinggi (PNG)"
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 text-[10px] font-semibold transition-colors cursor-pointer border border-transparent hover:border-teal-300 dark:hover:border-teal-700"
              >
                {isExporting === 'val' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-teal-600" />
                ) : (
                  <Download className="w-3 h-3" />
                )}
                <span>PNG</span>
              </button>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-semibold">
                D3.js Horizontal Bar
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Akumulasi nilai kapital aset wakaf tanah dan bangunan di bawah naungan BPH & Majelis Pendayagunaan Wakaf.
          </p>

          <div className="w-full overflow-x-auto no-scrollbar">
            <svg ref={valuationChartRef} className="w-full min-w-[480px] h-[250px] overflow-visible"></svg>
          </div>
        </div>

        {/* Right: Selected Asset Transparency Card (5 Cols) */}
        {selectedAsset && (
          <div className="lg:col-span-5 bg-gradient-to-br from-white via-slate-50 to-emerald-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                  {selectedAsset.assetCode}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                  {selectedAsset.status.toUpperCase()}
                </span>
              </div>

              <h4 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                {selectedAsset.name}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {selectedAsset.location} · {selectedAsset.branchPwm}
              </p>

              {/* Asset Highlight Stats */}
              <div className="grid grid-cols-2 gap-2.5 my-4">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Nilai Valuasi Aset</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    Rp {(selectedAsset.valuationAmount / 1000000000).toFixed(1)} Miliar
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Surplus Net Yield / Th</div>
                  <div className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Rp {(selectedAsset.annualNetYield / 1000000000).toFixed(2)} Miliar
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Penerima Manfaat Langsung</div>
                  <div className="text-sm font-bold font-mono text-indigo-700 dark:text-indigo-400 mt-0.5">
                    {selectedAsset.beneficiariesServed.toLocaleString('id-ID')} Jiwa
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Tingkat Imbal Hasil</div>
                  <div className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                    {selectedAsset.yieldPercentage}% / Tahun
                  </div>
                </div>
              </div>

              {/* Nazhir & Blockchain Proof Tag */}
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Nazhir Resmi Terverifikasi BWI</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {selectedAsset.nazhirName} ({selectedAsset.nazhirRegistrationNo})
                </div>
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate pt-1 border-t border-emerald-200/60 dark:border-emerald-800/40">
                  Blok M-Chain: #{selectedAsset.blockchainRecord.blockNumber} · {selectedAsset.blockchainRecord.qrHash}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 text-[11px]">Luas Tanah: {selectedAsset.landAreaM2.toLocaleString('id-ID')} m²</span>
              <button
                onClick={() => onSelectAsset && onSelectAsset(selectedAsset)}
                className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1"
              >
                <span>Lihat Sertifikat Wakaf</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      </div>

      {/* ------------------------------------------------------------------ */}
      {/* 5-Year Waqf Impact Projection & Historical Forecasting Simulation   */}
      {/* ------------------------------------------------------------------ */}
      <div ref={forecastSectionRef} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
        
        {/* Header of Projection Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] font-bold flex items-center gap-1.5">
                <LineChart className="w-3 h-3 text-emerald-600" />
                <span>Simulasi & Ramalan Tren Pertumbuhan (D3.js)</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-mono text-[10px] font-bold flex items-center gap-1">
                <History className="w-3 h-3 text-sky-600" />
                <span>Berbasis Data Kinerja Historis 2021–2025 (Audited WTP)</span>
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Simulasi & Peramalan Pertumbuhan Aset Produktif Berbasis Kinerja Historis
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
              Model aktuaria syariah memproyeksikan trajektori 5 tahun (2026–2031) yang dikalibrasi terhadap data riil audited 2021–2025 (CAGR 19.1% & regresi linear R²=0.998).
            </p>
          </div>

          {/* Quick Action: Export Projection Chart */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleExportChart(projectionChartRef, 'Grafik_Peramalan_Tren_Aset_Wakaf', 'Simulasi Peramalan Pertumbuhan Aset Wakaf Produktif Berbasis Historis (2021 - 2031)', 'proj')}
              disabled={isExporting === 'proj'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-all cursor-pointer"
            >
              {isExporting === 'proj' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh Grafik Garis HD (PNG)</span>
            </button>
          </div>
        </div>

        {/* Audited Historical Performance Baseline Scorecard (2021–2025) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-sky-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Tolok Ukur Kinerja Historis Nyata (2021–2025 Teraudit KAP OJK & BWI):
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Basis Kalibrasi Peramalan
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            
            <div className="p-3 bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/40 dark:to-slate-900 border border-sky-200 dark:border-sky-800/60 rounded-2xl">
              <div className="flex items-center justify-between text-[11px] text-sky-800 dark:text-sky-300 font-semibold mb-1">
                <span>CAGR Historis (2021-2025)</span>
                <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-sky-900 dark:text-white">
                +{historicalKpis.cagr}% / tahun
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Valuasi naik dari Rp 420 M ke Rp 843.5 M
              </div>
            </div>

            <div className="p-3 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-slate-900 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl">
              <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold mb-1">
                <span>Total Surplus Tersalurkan</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-emerald-900 dark:text-white">
                Rp {(historicalKpis.totalCumulativeYield / 1000000000).toFixed(1)} Miliar
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Surplus riil diserap mustahik & santri
              </div>
            </div>

            <div className="p-3 bg-gradient-to-br from-teal-50 to-white dark:from-teal-950/40 dark:to-slate-900 border border-teal-200 dark:border-teal-800/60 rounded-2xl">
              <div className="flex items-center justify-between text-[11px] text-teal-800 dark:text-teal-300 font-semibold mb-1">
                <span>Rerata Inflow Wakaf Tunai</span>
                <Coins className="w-3.5 h-3.5 text-teal-600" />
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-teal-900 dark:text-white">
                Rp {(historicalKpis.averageAnnualInflow / 1000000000).toFixed(1)} M / th
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Kecepatan penghimpunan CWLS & sukuk
              </div>
            </div>

            <div className="p-3 bg-gradient-to-br from-blue-50 to-white dark:from-blue-950/40 dark:to-slate-900 border border-blue-200 dark:border-blue-800/60 rounded-2xl">
              <div className="flex items-center justify-between text-[11px] text-blue-800 dark:text-blue-300 font-semibold mb-1">
                <span>Regresi Linear Tren (Slope)</span>
                <Target className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-blue-900 dark:text-white">
                +Rp {(historicalKpis.linearSlopeBeta / 1000000000).toFixed(1)} M / th
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Koefisien determinasi R² = {historicalKpis.rSquared} (Sangat Kuat)
              </div>
            </div>

          </div>
        </div>

        {/* View Mode & Model Selectors Bar */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3.5">
          
          {/* Row 1: Timeline Mode & Chart Overlays */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Compass className="w-4 h-4 text-emerald-600" />
              <span>Rentang Waktu Tampilan:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setTimelineMode('full')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  timelineMode === 'full'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <span>Garis Waktu Lengkap (10 Tahun: 2021–2031)</span>
              </button>
              
              <button
                onClick={() => setTimelineMode('forecast')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  timelineMode === 'forecast'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <span>Fokus Horizon 5 Tahun (2026–2031)</span>
              </button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden md:block"></div>

              {/* Toggles */}
              <button
                onClick={() => setShowConfidenceBand(!showConfidenceBand)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  showConfidenceBand
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${showConfidenceBand ? 'bg-emerald-600' : 'bg-slate-300'}`}></span>
                <span>Pita Koridor Keyakinan (±12%)</span>
              </button>

              <button
                onClick={() => setShowHistoricalTrendline(!showHistoricalTrendline)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  showHistoricalTrendline
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${showHistoricalTrendline ? 'bg-blue-600' : 'bg-slate-300'}`}></span>
                <span>Garis Tren Linear Historis</span>
              </button>
            </div>
          </div>

          {/* Row 2: Forecasting Model Selection based on History */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Sliders className="w-4 h-4 text-emerald-600" />
              <span>Model Peramalan Berbasis Historis:</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'cagr',
                  label: 'CAGR Historis Murni (19.1% p.a.)',
                  desc: 'Ekstrapolasi pertumbuhan historis 5 tahun dengan faktor moderasi skala'
                },
                {
                  id: 'linear',
                  label: 'Regresi Linear Historis (+106 M/th)',
                  desc: 'Garis tren linear kuadrat terkecil berbasis realisasi 2021-2025'
                },
                {
                  id: 'bwi',
                  label: 'Target Moderat BWI',
                  desc: 'Apresiasi 8.5% p.a. + Inflow tahunan Rp 50 Miliar'
                },
                {
                  id: 'custom',
                  label: 'Simulasi Kustom Dinamis',
                  desc: 'Atur 4 parameter slider aktuaria secara mandiri'
                }
              ].map(model => {
                const isActive = forecastModel === model.id;
                return (
                  <button
                    key={model.id}
                    onClick={() => {
                      setForecastModel(model.id as any);
                      if (model.id === 'cagr') {
                        setProjGrowthRate(14.5);
                        setProjAnnualInflow(65000000000);
                        setProjYieldRate(8.8);
                        setProjReinvestRatio(25);
                        showToast('Model CAGR Historis (19.1% termoderasi) diterapkan.');
                      } else if (model.id === 'linear') {
                        setProjGrowthRate(10.5);
                        setProjAnnualInflow(55000000000);
                        setProjYieldRate(8.5);
                        setProjReinvestRatio(25);
                        showToast('Model Regresi Linear Historis (+Rp 106.1 M/th) diterapkan.');
                      } else if (model.id === 'bwi') {
                        setProjGrowthRate(8.5);
                        setProjAnnualInflow(50000000000);
                        setProjYieldRate(8.4);
                        setProjReinvestRatio(20);
                        showToast('Model Target Moderat BWI diterapkan.');
                      } else {
                        showToast('Mode Simulasi Kustom Dinamis aktif.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600 ring-2 ring-emerald-400/30'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                    }`}
                  >
                    <span>{model.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

        </div>

        {/* 4 Parameter Sliders with Historical Benchmark Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Slider 1: Capital Appreciation */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Apresiasi Nilai Aset</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                {projGrowthRate}% / th
              </span>
            </div>
            <input
              type="range"
              min="3"
              max="22"
              step="0.5"
              value={projGrowthRate}
              onChange={e => {
                setProjGrowthRate(Number(e.target.value));
                if (forecastModel !== 'custom') setForecastModel('custom');
              }}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>Kenaikan nilai wajar properti</span>
              <span className="font-mono font-bold text-sky-700 dark:text-sky-400">Hist: 19.1%</span>
            </div>
          </div>

          {/* Slider 2: Annual Waqf Inflow */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Inflow Wakaf Tunai/CWLS</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                Rp {(projAnnualInflow / 1000000000).toFixed(0)} M / th
              </span>
            </div>
            <input
              type="range"
              min="10000000000"
              max="200000000000"
              step="5000000000"
              value={projAnnualInflow}
              onChange={e => {
                setProjAnnualInflow(Number(e.target.value));
                if (forecastModel !== 'custom') setForecastModel('custom');
              }}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>Penghimpunan dana sukuk baru</span>
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">Hist: Rp 56.5 M</span>
            </div>
          </div>

          {/* Slider 3: Surplus Net Yield */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Imbal Hasil Surplus (Yield)</span>
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                {projYieldRate}% / th
              </span>
            </div>
            <input
              type="range"
              min="4"
              max="16"
              step="0.1"
              value={projYieldRate}
              onChange={e => {
                setProjYieldRate(Number(e.target.value));
                if (forecastModel !== 'custom') setForecastModel('custom');
              }}
              className="w-full accent-teal-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>Rerata surplus operasional unit usaha</span>
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">Hist: 8.5%</span>
            </div>
          </div>

          {/* Slider 4: Reinvestment Ratio */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Porsi Reinvestasi Aset</span>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                {projReinvestRatio}% ({100 - projReinvestRatio}% Santunan)
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="50"
              step="5"
              value={projReinvestRatio}
              onChange={e => {
                setProjReinvestRatio(Number(e.target.value));
                if (forecastModel !== 'custom') setForecastModel('custom');
              }}
              className="w-full accent-blue-600 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>Pemupukan pokok modal aset</span>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-400">BWI: 20-30%</span>
            </div>
          </div>

        </div>

        {/* D3.js Vector Line Canvas & Legend */}
        <div className="p-4 bg-slate-50/50 dark:bg-slate-950/40 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
          
          {/* Canvas Header Legend */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border-b border-slate-200/70 dark:border-slate-800 pb-2.5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-1.5 rounded-full bg-sky-600"></span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Garis Biru: Realisasi Historis Teraudit (2021–2025)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-1.5 rounded-full bg-emerald-600"></span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Garis Hijau: Proyeksi Ramalan 5 Tahun (2026–2031)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-1.5 border-b-2 border-dashed border-cyan-500"></span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Cyan Putus-putus: Akumulasi Surplus Disalurkan
                </span>
              </div>
              {showHistoricalTrendline && (
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-1.5 border-b-2 border-dashed border-slate-400"></span>
                  <span className="text-slate-500 text-[11px]">
                    Abu-abu: Tren Regresi Linear Historis
                  </span>
                </div>
              )}
            </div>

            <span className="text-[10px] font-mono text-slate-500">
              * Arahkan kursor ke node titik untuk info audit / proyeksi
            </span>
          </div>

          {/* SVG Canvas for D3 Line Chart */}
          <div className="w-full overflow-x-auto no-scrollbar">
            <svg
              ref={projectionChartRef}
              className="w-full min-w-[720px] h-[360px] overflow-visible"
            ></svg>
          </div>

          {/* Live Hover Detail Card if hovered */}
          {hoveredProjectionPoint && (
            <div className={`p-3.5 rounded-2xl border shadow-md flex flex-wrap items-center justify-between gap-3 text-xs animate-fade-in ${
              hoveredProjectionPoint.isHistorical
                ? 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-400 dark:border-sky-600'
                : 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600'
            }`}>
              <div className="flex items-center gap-2">
                <span className={`w-3 h-3 rounded-full ${hoveredProjectionPoint.isHistorical ? 'bg-sky-600' : 'bg-emerald-600'}`}></span>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Tahun {hoveredProjectionPoint.year}:</span>
                    <span className={`px-2 py-0.2 rounded text-[10px] font-mono font-bold ${
                      hoveredProjectionPoint.isHistorical
                        ? 'bg-sky-200 dark:bg-sky-800 text-sky-900 dark:text-sky-200'
                        : 'bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-200'
                    }`}>
                      {hoveredProjectionPoint.isHistorical ? 'Data Historis Teraudit WTP' : 'Proyeksi Berdasarkan Tren Historis'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {hoveredProjectionPoint.statusText}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono">
                <div>
                  <span className="text-slate-500 text-[10px]">Valuasi Aset: </span>
                  <span className={`font-bold ${hoveredProjectionPoint.isHistorical ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    Rp {(hoveredProjectionPoint.valuation / 1000000000000).toFixed(2)} Triliun
                  </span>
                </div>
                {!hoveredProjectionPoint.isHistorical && showConfidenceBand && (
                  <div>
                    <span className="text-slate-500 text-[10px]">Rentang Koridor: </span>
                    <span className="text-slate-700 dark:text-slate-300 font-bold text-[11px]">
                      Rp {(hoveredProjectionPoint.lowerBoundValuation / 1000000000000).toFixed(2)}T – Rp {(hoveredProjectionPoint.upperBoundValuation / 1000000000000).toFixed(2)}T
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 text-[10px]">Surplus Net: </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Rp {(hoveredProjectionPoint.annualNetYield / 1000000000).toFixed(1)} M
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px]">Akumulasi Surplus: </span>
                  <span className="font-bold text-cyan-600 dark:text-cyan-400">
                    Rp {(hoveredProjectionPoint.cumulativeYieldDistributed / 1000000000).toFixed(1)} M
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 text-[10px]">Penerima Manfaat: </span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {hoveredProjectionPoint.beneficiaries.toLocaleString('id-ID')} Jiwa
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Milestone Breakdown Cards (Unified Timeline) */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>Trajektori Milestone Perkembangan ({timelineMode === 'full' ? '10 Tahun: 2021–2031' : '6 Titik: 2025–2031'}):</span>
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {displayedTrajectory.length} Periode Tercatat
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {displayedTrajectory.map((item) => {
              const isAnchor2025 = item.year === 2025;
              const isTarget2031 = item.year === 2031;

              return (
                <div
                  key={item.year}
                  className={`p-3 rounded-2xl border transition-all ${
                    isAnchor2025
                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 ring-2 ring-sky-400/40'
                      : isTarget2031
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 ring-2 ring-emerald-400/40'
                      : item.isHistorical
                      ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-bold text-slate-900 dark:text-white">{item.year}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold ${
                      item.isHistorical
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300'
                    }`}>
                      {item.isHistorical ? 'Audit Riil' : `+${item.growthPercent}%`}
                    </span>
                  </div>

                  <div className="font-mono font-bold text-xs text-slate-900 dark:text-white mt-1">
                    Rp {(item.valuation / 1000000000000).toFixed(2)} T
                  </div>

                  <div className={`text-[10px] font-mono mt-0.5 ${item.isHistorical ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    Surplus: Rp {(item.annualNetYield / 1000000000).toFixed(1)} M
                  </div>

                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {item.beneficiaries.toLocaleString('id-ID')} jiwa
                  </div>

                  {isAnchor2025 && (
                    <div className="mt-1.5 pt-1 border-t border-sky-200 dark:border-sky-800/60 text-[9px] font-bold text-sky-700 dark:text-sky-300 uppercase tracking-wider">
                      Titik Acuan Realisasi
                    </div>
                  )}

                  {isTarget2031 && (
                    <div className="mt-1.5 pt-1 border-t border-emerald-200 dark:border-emerald-800/60 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                      Target 5 Tahun
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Strategic Impact Highlights */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span className="font-bold text-xs uppercase tracking-wider text-emerald-300">
                Pencapaian Horizon 5 Tahun (2026–2031 Berbasis Kinerja Historis)
              </span>
            </div>
            <p className="text-xs text-slate-300 max-w-xl">
              Melanjutkan trajektori riil 2021–2025 (CAGR 19.1%), portofolio wakaf produktif Muhammadiyah diproyeksikan bertumbuh dari <strong>Rp 843.5 Miliar (2025)</strong> menjadi <strong>Rp {(allTrajectoryPoints[allTrajectoryPoints.length - 1].valuation / 1000000000000).toFixed(2)} Triliun (+{allTrajectoryPoints[allTrajectoryPoints.length - 1].growthPercent}%)</strong> di tahun 2031 dengan akumulasi surplus <strong>Rp {(allTrajectoryPoints[allTrajectoryPoints.length - 1].cumulativeYieldDistributed / 1000000000).toFixed(0)} Miliar</strong> untuk kemaslahatan umat.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleExportChart(projectionChartRef, 'Grafik_Peramalan_Tren_Aset_Wakaf', 'Simulasi Peramalan Pertumbuhan Aset Wakaf Produktif Berbasis Historis (2021 - 2031)', 'proj')}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Simpan Laporan Proyeksi</span>
            </button>
          </div>
        </div>

      </div>

      {/* Modal: Interactive Donor Transparency Report Preview & Instant Export */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Pratinjau Dokumen Laporan Donatur Transparan
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Akuntabilitas Pendayagunaan Surplus & Mauquf 'Alaih Portofolio Wakaf Produktif
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowReportModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Document Body (Paper-like view) */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 dark:text-slate-300">
              
              {/* Paper View Container */}
              <div className="p-6 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-5">
                
                {/* Letterhead */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b-2 border-emerald-600 pb-4 gap-3">
                  <div>
                    <div className="text-base font-black text-emerald-800 dark:text-emerald-400 uppercase tracking-wide">
                      Persyarikatan Muhammadiyah
                    </div>
                    <div className="font-bold text-xs text-slate-800 dark:text-slate-200">
                      Majelis Pendayagunaan Wakaf & Badan Pembina Harian
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Terakreditasi BWI: BWI-REG-3.3.00001/NAZ-MHD
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                      OFFICIAL REPORT
                    </span>
                    <div className="text-slate-500 mt-1">No: LAP-WKF/MUH/2026/AUDIT-Q4</div>
                    <div className="text-slate-400 text-[10px]">{new Date().toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
                  </div>
                </div>

                {/* KPI Highlights in Report */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-[10px] text-slate-500">Penerima Manfaat</div>
                    <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {totalBeneficiaries.toLocaleString('id-ID')}
                    </div>
                    <div className="text-[9px] text-emerald-600">Pasien & Santri Dhuafa</div>
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-[10px] text-slate-500">Net Surplus / Th</div>
                    <div className="text-base font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Rp {(totalYield / 1000000000).toFixed(1)} M
                    </div>
                    <div className="text-[9px] text-slate-400">100% Hak Mauquf 'Alaih</div>
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-[10px] text-slate-500">Valuasi Portofolio</div>
                    <div className="text-base font-mono font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                      Rp {(totalValuation / 1000000000000).toFixed(2)} T
                    </div>
                    <div className="text-[9px] text-slate-400">38 PWM Se-Indonesia</div>
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-[10px] text-slate-500">Rerata Imbal Hasil</div>
                    <div className="text-base font-mono font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                      {avgYieldPercentage}% / Th
                    </div>
                    <div className="text-[9px] text-emerald-600 font-semibold">Audit Wajar WTP</div>
                  </div>
                </div>

                {/* Sector Allocation Table */}
                <div>
                  <h5 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2">
                    Rincian Alokasi Penyaluran Berdasarkan Sektor Pendayagunaan:
                  </h5>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold">
                        <tr>
                          <th className="p-2.5">Sektor</th>
                          <th className="p-2.5 text-right">Penerima Manfaat</th>
                          <th className="p-2.5 text-right">Surplus Net Yield</th>
                          <th className="p-2.5 text-right">Valuasi Aset</th>
                          <th className="p-2.5 text-center">Jumlah Aset</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                        {sectorData.map(s => (
                          <tr key={s.category} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40">
                            <td className="p-2.5 font-sans font-medium flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }}></span>
                              <span>{s.shortLabel}</span>
                            </td>
                            <td className="p-2.5 text-right font-bold">{s.beneficiaries.toLocaleString('id-ID')} jiwa</td>
                            <td className="p-2.5 text-right text-emerald-700 dark:text-emerald-400">Rp {(s.netYield / 1000000000).toFixed(2)} M</td>
                            <td className="p-2.5 text-right">Rp {(s.valuation / 1000000000).toFixed(1)} M</td>
                            <td className="p-2.5 text-center">{s.assetCount} Unit</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Blockchain Proof Footnote */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] space-y-1 text-slate-500">
                  <div className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>BUKTI INTEGRITAS BLOCKCHAIN (M-CHAIN SHARIA LEDGER):</span>
                  </div>
                  <div>Konsorsium Validasi : 38 Node Pimpinan Wilayah Muhammadiyah Se-Indonesia</div>
                  <div>Status Kepatuhan Syariah: Terverifikasi Sesuai Fatwa DSN-MUI & Putusan Tarjih PPM</div>
                </div>

              </div>

            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                Pilih format ekspor yang dibutuhkan donatur:
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    handleExportChart(donutChartRef, 'Grafik_Sektor_Penerima_Wakaf', 'Distribusi Penerima Manfaat per Sektor', 'donut');
                  }}
                  disabled={!!isExporting}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Grafik PNG (HD)</span>
                </button>

                <button
                  onClick={handleExportPDF}
                  disabled={!!isExporting}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer hover:scale-[1.02]"
                >
                  {isExporting === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Printer className="w-3.5 h-3.5" />
                  )}
                  <span>Cetak / Simpan PDF Resmi</span>
                </button>

                <button
                  onClick={() => setShowReportModal(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-xs transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
