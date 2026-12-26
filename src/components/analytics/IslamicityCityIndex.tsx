import React, { useState, useMemo } from 'react';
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
  LabelList,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';
import {
  Search,
  Download,
  Plus,
  X,
  RotateCcw,
  MapPin,
  Award,
  TrendingUp,
  Users,
  Wallet,
  SlidersHorizontal,
  Send,
  Scale,
  Building2,
  Check
} from 'lucide-react';
import {
  IslamicityCityRecord,
  IpiPillarKey,
  IpiPillarScores,
  IpiPredicate,
  IPI_PILLARS,
  INITIAL_ISLAMICITY_CITIES,
  computeIpiScore,
  getIpiPredicate,
  loadIslamicityCities,
  saveIslamicityCities
} from '../../data/islamicityCityData';

interface IslamicityCityIndexProps {
  onToast?: (message: string) => void;
}

type RegionTab = 'all' | 'Sumsel' | 'Jawa & DIY' | 'Luar Jawa';
type SortOption = 'score_desc' | 'score_asc' | 'zakat_desc' | 'members_desc';

const COMPARE_COLORS = ['#059669', '#0284c7', '#d97706'];
const SUMSEL_DEFAULT_COMPARE = [
  'sematang-borang-city',
  'palembang-ilir-timur-1',
  'pagar-alam-utara',
];

function formatBillion(amount: number): string {
  const m = amount / 1_000_000_000;
  return `Rp ${m.toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
}

function getPredicateColor(predicate: IpiPredicate): string {
  switch (predicate) {
    case 'Mumtaz':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Jayyid Jiddan':
      return 'text-teal-700 dark:text-teal-400';
    case 'Jayyid':
      return 'text-amber-700 dark:text-amber-400';
    case 'Maqbul':
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

function getScoreBarHex(record: IslamicityCityRecord, isPinned: boolean): string {
  if (isPinned) return '#059669';
  if (record.isSumselCorridor) return '#0d9488';
  if (record.score >= 88) return '#3b82f6';
  return '#64748b';
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCitiesCsv(records: IslamicityCityRecord[]) {
  const headers = [
    'Kode',
    'Nama Wilayah',
    'Kota',
    'Kecamatan',
    'Provinsi',
    'Level',
    'Unit Cabang',
    'Skor IPI',
    'Predikat',
    'Ekonomi & ZISWAF',
    'Sosial & Kemanusiaan',
    'Pendidikan & Dakwah',
    'Tata Kelola',
    'Lingkungan & Kesehatan',
    'ZISWAF Tahunan (Rp)',
    'Anggota Aktif',
    'Jumlah AUM',
  ];
  const rows = records.map(r => [
    r.code,
    r.displayName,
    r.city,
    r.district,
    r.province,
    r.level,
    r.branchUnit,
    r.score.toFixed(1),
    r.predicate,
    r.pillars.ekonomi,
    r.pillars.sosial,
    r.pillars.pendidikan,
    r.pillars.tataKelola,
    r.pillars.lingkungan,
    r.zakatAnnualIdr,
    r.activeMembers,
    r.activeAumCount,
  ]);
  const csv =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map(row => row.map(escapeCsvCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'islamicity-performance-index-kota-kecamatan.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: IslamicityCityRecord }>;
}

const IpiBarTooltip: React.FC<BarTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const r = payload[0].payload;
  return (
    <div className="max-w-xs p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs space-y-2">
      <div>
        <div className="font-bold text-slate-900 dark:text-white">{r.displayName}</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          {r.district} · {r.city} · {r.province}
        </div>
      </div>
      <div className="space-y-1 pt-1.5 border-t border-slate-100 dark:border-slate-800">
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Skor IPI</span>
          <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {r.score.toFixed(1)} ({r.predicate})
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">ZISWAF / Th</span>
          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
            {formatBillion(r.zakatAnnualIdr)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Anggota & AUM</span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {r.activeMembers.toLocaleString('id-ID')} · {r.activeAumCount} AUM
          </span>
        </div>
      </div>
      <div className="text-[10px] text-slate-400">Klik batang untuk membuka detail & simulasi skor</div>
    </div>
  );
};

export const IslamicityCityIndex: React.FC<IslamicityCityIndexProps> = ({ onToast }) => {
  const [cities, setCities] = useState<IslamicityCityRecord[]>(() => loadIslamicityCities());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [regionTab, setRegionTab] = useState<RegionTab>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | 'Kota' | 'Kecamatan'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('score_desc');
  const [pinnedIds, setPinnedIds] = useState<string[]>(SUMSEL_DEFAULT_COMPARE);
  const [showNationalAvgInRadar, setShowNationalAvgInRadar] = useState<boolean>(true);

  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [pillarDraft, setPillarDraft] = useState<IpiPillarScores | null>(null);
  const [noteAuthor, setNoteAuthor] = useState<string>('');
  const [noteText, setNoteText] = useState<string>('');

  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newCity, setNewCity] = useState<string>('Kota Palembang');
  const [newDistrict, setNewDistrict] = useState<string>('');
  const [newProvince, setNewProvince] = useState<string>('Sumatera Selatan');
  const [newMacroRegion, setNewMacroRegion] = useState<IslamicityCityRecord['macroRegion']>('Sumsel');
  const [newLevel, setNewLevel] = useState<'Kota' | 'Kecamatan'>('Kecamatan');
  const [newBranchUnit, setNewBranchUnit] = useState<string>('');
  const [newMembers, setNewMembers] = useState<string>('1800');
  const [newAum, setNewAum] = useState<string>('10');
  const [newZakatBillion, setNewZakatBillion] = useState<string>('1.4');
  const [newFormError, setNewFormError] = useState<string | null>(null);

  const persistCities = (updated: IslamicityCityRecord[]) => {
    setCities(updated);
    saveIslamicityCities(updated);
  };

  // Global national ranking map
  const rankById = useMemo(() => {
    const sorted = [...cities].sort((a, b) => b.score - a.score);
    const map = new Map<string, number>();
    sorted.forEach((c, idx) => map.set(c.id, idx + 1));
    return map;
  }, [cities]);

  // National pillar averages
  const nationalAvgPillars = useMemo<IpiPillarScores>(() => {
    const n = cities.length || 1;
    return {
      ekonomi: Number((cities.reduce((s, c) => s + c.pillars.ekonomi, 0) / n).toFixed(1)),
      sosial: Number((cities.reduce((s, c) => s + c.pillars.sosial, 0) / n).toFixed(1)),
      pendidikan: Number((cities.reduce((s, c) => s + c.pillars.pendidikan, 0) / n).toFixed(1)),
      tataKelola: Number((cities.reduce((s, c) => s + c.pillars.tataKelola, 0) / n).toFixed(1)),
      lingkungan: Number((cities.reduce((s, c) => s + c.pillars.lingkungan, 0) / n).toFixed(1)),
    };
  }, [cities]);

  // Sumsel Spotlight Summaries
  const spotlightData = useMemo(() => {
    const sbc = cities.find(c => c.id === 'sematang-borang-city') ?? null;
    const plgList = cities.filter(c => c.city.toLowerCase().includes('palembang'));
    const pgaList = cities.filter(c => c.city.toLowerCase().includes('pagar alam'));

    const plgAvg =
      plgList.length > 0
        ? Number((plgList.reduce((s, c) => s + c.score, 0) / plgList.length).toFixed(1))
        : 0;
    const pgaAvg =
      pgaList.length > 0
        ? Number((pgaList.reduce((s, c) => s + c.score, 0) / pgaList.length).toFixed(1))
        : 0;

    return {
      sbc,
      plgCount: plgList.length,
      plgAvg,
      plgZakat: plgList.reduce((s, c) => s + c.zakatAnnualIdr, 0),
      pgaCount: pgaList.length,
      pgaAvg,
      pgaZakat: pgaList.reduce((s, c) => s + c.zakatAnnualIdr, 0),
    };
  }, [cities]);

  // Filtered & sorted list
  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cities.filter(c => {
      const matchSearch =
        !q ||
        c.displayName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.province.toLowerCase().includes(q) ||
        c.branchUnit.toLowerCase().includes(q) ||
        c.subUnits.some(u => u.toLowerCase().includes(q));
      const matchRegion = regionTab === 'all' || c.macroRegion === regionTab;
      const matchLevel = levelFilter === 'all' || c.level === levelFilter;
      return matchSearch && matchRegion && matchLevel;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'score_asc':
          return a.score - b.score;
        case 'zakat_desc':
          return b.zakatAnnualIdr - a.zakatAnnualIdr;
        case 'members_desc':
          return b.activeMembers - a.activeMembers;
        case 'score_desc':
        default:
          return b.score - a.score;
      }
    });
  }, [cities, searchQuery, regionTab, levelFilter, sortBy]);

  // Filtered KPIs
  const kpis = useMemo(() => {
    const n = filteredCities.length;
    const avg = n > 0 ? filteredCities.reduce((s, c) => s + c.score, 0) / n : 0;
    const top = n > 0 ? [...filteredCities].sort((a, b) => b.score - a.score)[0] : null;
    const totalZakat = filteredCities.reduce((s, c) => s + c.zakatAnnualIdr, 0);
    const totalMembers = filteredCities.reduce((s, c) => s + c.activeMembers, 0);
    const totalAum = filteredCities.reduce((s, c) => s + c.activeAumCount, 0);
    return { n, avg: Number(avg.toFixed(1)), top, totalZakat, totalMembers, totalAum };
  }, [filteredCities]);

  // Pinned records for radar comparison
  const pinnedRecords = useMemo(() => {
    return pinnedIds
      .map(id => cities.find(c => c.id === id))
      .filter((c): c is IslamicityCityRecord => Boolean(c));
  }, [pinnedIds, cities]);

  const radarData = useMemo(() => {
    return IPI_PILLARS.map(pillar => {
      const row: Record<string, string | number> = {
        pillar: pillar.shortLabel,
        fullLabel: pillar.label,
        national: nationalAvgPillars[pillar.key],
      };
      pinnedRecords.forEach((rec, idx) => {
        row[`c${idx}`] = rec.pillars[pillar.key];
      });
      return row;
    });
  }, [pinnedRecords, nationalAvgPillars]);

  const selectedCity = useMemo(
    () => cities.find(c => c.id === selectedCityId) ?? null,
    [cities, selectedCityId]
  );

  const selectedDrawerRadar = useMemo(() => {
    if (!selectedCity || !pillarDraft) return [];
    return IPI_PILLARS.map(p => ({
      pillar: p.shortLabel,
      wilayah: pillarDraft[p.key],
      nasional: nationalAvgPillars[p.key],
    }));
  }, [selectedCity, pillarDraft, nationalAvgPillars]);

  const draftScore = pillarDraft ? computeIpiScore(pillarDraft) : 0;
  const draftPredicate = getIpiPredicate(draftScore);

  const handleOpenCity = (city: IslamicityCityRecord) => {
    setSelectedCityId(city.id);
    setPillarDraft({ ...city.pillars });
    setNoteAuthor('');
    setNoteText('');
  };

  const handleTogglePin = (id: string) => {
    setPinnedIds(prev => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter(x => x !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleCompareSumsel = () => {
    const valid = SUMSEL_DEFAULT_COMPARE.filter(id => cities.some(c => c.id === id));
    if (valid.length > 0) {
      setPinnedIds(valid);
      setRegionTab('Sumsel');
      onToast?.('Perbandingan Koridor Sumsel aktif: SematangBorangCity, Palembang & Pagar Alam.');
    }
  };

  const handleSavePillars = () => {
    if (!selectedCity || !pillarDraft) return;
    const nextScore = computeIpiScore(pillarDraft);
    const nextPredicate = getIpiPredicate(nextScore);
    const updated = cities.map(c =>
      c.id === selectedCity.id
        ? { ...c, pillars: { ...pillarDraft }, score: nextScore, predicate: nextPredicate }
        : c
    );
    persistCities(updated);
    onToast?.(
      `Skor IPI ${selectedCity.displayName} disimpan: ${nextScore.toFixed(1)} (${nextPredicate}).`
    );
  };

  const handleResetCityPillars = () => {
    if (!selectedCity) return;
    const baseline = INITIAL_ISLAMICITY_CITIES.find(c => c.id === selectedCity.id);
    if (!baseline) return;
    setPillarDraft({ ...baseline.pillars });
    const updated = cities.map(c =>
      c.id === selectedCity.id
        ? {
            ...c,
            pillars: { ...baseline.pillars },
            score: baseline.score,
            predicate: baseline.predicate,
          }
        : c
    );
    persistCities(updated);
    onToast?.(`Skor ${selectedCity.displayName} dikembalikan ke nilai awal (${baseline.score.toFixed(1)}).`);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCity || !noteText.trim()) return;
    const newNote = {
      id: `note-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      author: noteAuthor.trim() || selectedCity.branchUnit,
      text: noteText.trim(),
    };
    const updated = cities.map(c =>
      c.id === selectedCity.id ? { ...c, notes: [newNote, ...c.notes] } : c
    );
    persistCities(updated);
    setNoteText('');
    onToast?.(`Catatan evaluasi untuk ${selectedCity.displayName} ditambahkan.`);
  };

  const handleCreateCity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCity.trim() || !newDistrict.trim()) {
      setNewFormError('Nama wilayah tampilan, kota, dan kecamatan wajib diisi.');
      return;
    }
    const pillars: IpiPillarScores = {
      ekonomi: 80,
      sosial: 82,
      pendidikan: 81,
      tataKelola: 79,
      lingkungan: 80,
    };
    const score = computeIpiScore(pillars);
    const zakatVal = Math.max(0, Number(newZakatBillion.replace(',', '.')) || 0) * 1_000_000_000;
    const isSumsel =
      newMacroRegion === 'Sumsel' || newProvince.toLowerCase().includes('sumatera selatan');

    const record: IslamicityCityRecord = {
      id: `city-${Date.now()}`,
      code: `IPI-${String(cities.length + 1).padStart(3, '0')}`,
      displayName: newName.trim(),
      city: newCity.trim(),
      district: newDistrict.trim(),
      province: newProvince.trim() || 'Sumatera Selatan',
      macroRegion: newMacroRegion,
      level: newLevel,
      branchUnit: newBranchUnit.trim() || `PCM ${newDistrict.trim()}`,
      subUnits: [],
      activeMembers: Math.max(50, Math.round(Number(newMembers) || 1000)),
      activeAumCount: Math.max(1, Math.round(Number(newAum) || 5)),
      zakatAnnualIdr: Math.round(zakatVal),
      isSumselCorridor: isSumsel,
      pillars,
      score,
      predicate: getIpiPredicate(score),
      highlightNote: 'Wilayah baru ditambahkan untuk pemantauan dan pembaruan skor Islamicity Performance Index.',
      notes: [
        {
          id: `n-${Date.now()}`,
          date: new Date().toISOString().slice(0, 10),
          author: newBranchUnit.trim() || 'Admin Wilayah',
          text: 'Entitas kota/kecamatan terdaftar. Sesuaikan nilai 5 pilar melalui panel simulasi skor.',
        },
      ],
    };

    const updated = [record, ...cities];
    persistCities(updated);
    setIsAddModalOpen(false);
    setNewName('');
    setNewDistrict('');
    setNewBranchUnit('');
    setNewFormError(null);
    onToast?.(`${record.displayName} berhasil ditambahkan ke Islamicity Performance Index.`);
  };

  const chartHeight = Math.max(300, Math.min(560, filteredCities.length * 36));

  return (
    <div className="space-y-6">
      {/* Spotlight Corridor: SematangBorangCity, Palembang & Pagar Alam */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-emerald-200">
              Sorotan Koridor Sumatera Selatan · Indeks Kota & Kecamatan
            </div>
            <h3 className="text-lg font-bold tracking-tight">
              Islamicity Performance Index: SematangBorangCity, Palembang & Pagar Alam
            </h3>
            <p className="text-xs text-emerald-100/85 max-w-2xl">
              Pemantauan capaian 5 pilar (Ekonomi & ZISWAF, Sosial, Pendidikan & Dakwah, Tata Kelola, serta Lingkungan & Kesehatan) di tingkat kota hingga kecamatan/ranting.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCompareSumsel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Bandingkan 3 Wilayah Sumsel</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* SematangBorangCity */}
          {spotlightData.sbc && (
            <button
              type="button"
              onClick={() => handleOpenCity(spotlightData.sbc!)}
              className="text-start p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition-colors space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-200">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  Kec. Sematang Borang
                </span>
                <span className="font-mono tabular-nums">
                  Peringkat #{rankById.get(spotlightData.sbc.id) ?? '-'}
                </span>
              </div>
              <div className="text-base font-bold">SematangBorangCity</div>
              <div className="flex items-baseline justify-between gap-2 pt-1">
                <span className="text-2xl font-black font-mono tabular-nums">
                  {spotlightData.sbc.score.toFixed(1)}
                </span>
                <span className="text-[11px] text-emerald-100">
                  {spotlightData.sbc.predicate} · {formatBillion(spotlightData.sbc.zakatAnnualIdr)}
                </span>
              </div>
            </button>
          )}

          {/* Kota Palembang */}
          <button
            type="button"
            onClick={() => {
              setSearchQuery('Palembang');
              setRegionTab('Sumsel');
            }}
            className="text-start p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-200">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                Sumatera Selatan
              </span>
              <span className="tabular-nums">{spotlightData.plgCount} kecamatan</span>
            </div>
            <div className="text-base font-bold">Kota Palembang</div>
            <div className="flex items-baseline justify-between gap-2 pt-1">
              <span className="text-2xl font-black font-mono tabular-nums">
                {spotlightData.plgAvg.toFixed(1)}
              </span>
              <span className="text-[11px] text-emerald-100">
                Rerata Kota · {formatBillion(spotlightData.plgZakat)}
              </span>
            </div>
          </button>

          {/* Kota Pagar Alam */}
          <button
            type="button"
            onClick={() => {
              setSearchQuery('Pagar Alam');
              setRegionTab('Sumsel');
            }}
            className="text-start p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition-colors space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-200">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                Dataran Tinggi Besemah
              </span>
              <span className="tabular-nums">{spotlightData.pgaCount} kecamatan</span>
            </div>
            <div className="text-base font-bold">Kota Pagar Alam</div>
            <div className="flex items-baseline justify-between gap-2 pt-1">
              <span className="text-2xl font-black font-mono tabular-nums">
                {spotlightData.pgaAvg.toFixed(1)}
              </span>
              <span className="text-[11px] text-emerald-100">
                Rerata Kota · {formatBillion(spotlightData.pgaZakat)}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rata-rata Skor IPI</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {kpis.avg.toFixed(1)}
            <span className="text-xs font-normal text-slate-400"> / 100</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Dari {kpis.n} kota & kecamatan terfilter
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Skor Tertinggi</span>
            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpis.top ? kpis.top.score.toFixed(1) : '-'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {kpis.top ? `${kpis.top.displayName} (${kpis.top.predicate})` : '-'}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total ZISWAF Tahunan</span>
            <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBillion(kpis.totalZakat)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Akumulasi penghimpunan wilayah terfilter
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Anggota Aktif & AUM</span>
            <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {kpis.totalMembers.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.totalAum} Amal Usaha Muhammadiyah
          </div>
        </div>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari SematangBorangCity, Palembang, Pagar Alam..."
              className="w-full ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(
              [
                ['all', 'Semua'],
                ['Sumsel', 'Koridor Sumsel'],
                ['Jawa & DIY', 'Jawa & DIY'],
                ['Luar Jawa', 'Luar Jawa'],
              ] as Array<[RegionTab, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRegionTab(val)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  regionTab === val
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={levelFilter}
            onChange={e => setLevelFilter(e.target.value as 'all' | 'Kota' | 'Kecamatan')}
            aria-label="Filter level wilayah"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Kota & Kecamatan</option>
            <option value="Kota">Tingkat Kota (PDM)</option>
            <option value="Kecamatan">Tingkat Kecamatan (PCM)</option>
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortOption)}
            aria-label="Urutkan wilayah"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="score_desc">Skor IPI Tertinggi</option>
            <option value="score_asc">Skor IPI Terendah</option>
            <option value="zakat_desc">ZISWAF Terbesar</option>
            <option value="members_desc">Anggota Terbanyak</option>
          </select>

          {(searchQuery || regionTab !== 'all' || levelFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRegionTab('all');
                setLevelFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadCitiesCsv(filteredCities)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Wilayah</span>
          </button>
        </div>
      </div>

      {/* Dual Recharts Visualizations: Bar Chart + 5-Pillar Radar Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Bar Chart */}
        <div className="lg:col-span-7 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Peringkat Skor Islamicity Performance Index
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Klik batang wilayah untuk membuka rincian & simulasi skor 5 pilar.
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
              Rerata {kpis.avg.toFixed(1)}
            </span>
          </div>

          <div className="w-full" style={{ height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={filteredCities}
                layout="vertical"
                margin={{ top: 6, right: 42, left: 4, bottom: 6 }}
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
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.35 }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="displayName"
                  width={168}
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#059669', fillOpacity: 0.06 }}
                  content={<IpiBarTooltip />}
                />
                <ReferenceLine
                  x={kpis.avg}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Bar
                  dataKey="score"
                  name="Skor IPI"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                  isAnimationActive={true}
                  animationDuration={600}
                  onClick={entry => {
                    if (entry && entry.payload) {
                      handleOpenCity(entry.payload as IslamicityCityRecord);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {filteredCities.map(rec => (
                    <Cell
                      key={rec.id}
                      fill={getScoreBarHex(rec, pinnedIds.includes(rec.id))}
                    />
                  ))}
                  <LabelList
                    dataKey="score"
                    position="right"
                    formatter={(val: unknown) => Number(val).toFixed(1)}
                    style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
              Dipilih di Komparasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-teal-600" />
              Koridor Sumsel
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
              Benchmark Nasional
            </span>
          </div>
        </div>

        {/* Radar Chart Comparison */}
        <div className="lg:col-span-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Profil Komparasi 5 Pilar
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pilih hingga 3 wilayah pada tabel di bawah untuk dibandingkan.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={showNationalAvgInRadar}
                onChange={e => setShowNationalAvgInRadar(e.target.checked)}
                className="accent-emerald-600"
              />
              Rerata Nas.
            </label>
          </div>

          <div className="w-full h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="#94a3b8" strokeOpacity={0.35} />
                <PolarAngleAxis
                  dataKey="pillar"
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
                />
                <PolarRadiusAxis
                  domain={[50, 100]}
                  tick={{ fontSize: 9, fill: '#94a3b8' }}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '11px',
                  }}
                />
                {showNationalAvgInRadar && (
                  <Radar
                    name="Rata-rata Nasional"
                    dataKey="national"
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    fill="#64748b"
                    fillOpacity={0.08}
                  />
                )}
                {pinnedRecords.map((rec, idx) => (
                  <Radar
                    key={rec.id}
                    name={rec.displayName}
                    dataKey={`c${idx}`}
                    stroke={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                    fill={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Active Compare Legend */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            {pinnedRecords.map((rec, idx) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-center gap-2 min-w-0 truncate text-slate-700 dark:text-slate-200">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                  />
                  <span className="truncate font-medium">{rec.displayName}</span>
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                  {rec.score.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Tabel Indeks Kinerja Kota & Kecamatan
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Centang hingga 3 baris untuk membandingkan pada grafik radar · Klik Detail untuk simulasi skor.
            </p>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredCities.length} wilayah ditampilkan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold text-start w-10">Pilih</th>
                <th className="py-3 px-3 font-semibold text-center w-12">#</th>
                <th className="py-3 px-3 font-semibold text-start">Kota / Kecamatan & Cabang</th>
                <th className="py-3 px-3 font-semibold text-end">Eko</th>
                <th className="py-3 px-3 font-semibold text-end">Sos</th>
                <th className="py-3 px-3 font-semibold text-end">Pnd</th>
                <th className="py-3 px-3 font-semibold text-end">Kel</th>
                <th className="py-3 px-3 font-semibold text-end">Lkg</th>
                <th className="py-3 px-3 font-semibold text-end">Skor IPI</th>
                <th className="py-3 px-3 font-semibold text-end">ZISWAF/Th</th>
                <th className="py-3 px-4 font-semibold text-end">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCities.map(city => {
                const isPinned = pinnedIds.includes(city.id);
                const rank = rankById.get(city.id) ?? '-';
                return (
                  <tr
                    key={city.id}
                    className={`transition-colors ${
                      isPinned
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(city.id)}
                        aria-label={`Bandingkan ${city.displayName}`}
                        className={`w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                          isPinned
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isPinned && <Check className="w-3 h-3" />}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      {rank}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{city.displayName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {city.branchUnit} · {city.province} · {city.level}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {city.pillars.ekonomi}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {city.pillars.sosial}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {city.pillars.pendidikan}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {city.pillars.tataKelola}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {city.pillars.lingkungan}
                    </td>
                    <td className="py-3 px-3 text-end whitespace-nowrap">
                      <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {city.score.toFixed(1)}
                      </div>
                      <div className={`text-[10px] font-semibold ${getPredicateColor(city.predicate)}`}>
                        {city.predicate}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatBillion(city.zakatAnnualIdr)}
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenCity(city)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail & Interactive Score Simulator Drawer */}
      {selectedCity && pillarDraft && (
        <>
          <div
            onClick={() => setSelectedCityId(null)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]"
          />
          <aside
            role="dialog"
            aria-label={`Detail IPI ${selectedCity.displayName}`}
            className="fixed inset-y-0 right-0 z-50 w-full sm:w-[540px] bg-white dark:bg-slate-900 border-s border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {selectedCity.code}
                  </span>
                  {' · '}
                  {selectedCity.level}
                  {' · '}
                  Peringkat #{rankById.get(selectedCity.id) ?? '-'} Nasional
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedCity.displayName}
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedCity.district} · {selectedCity.city} · {selectedCity.province}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCityId(null)}
                aria-label="Tutup panel"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Summary Highlight */}
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    Simulasi Skor Komposit IPI
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedCity.highlightNote}
                  </p>
                </div>
                <div className="text-end shrink-0">
                  <div className="text-3xl font-black font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                    {draftScore.toFixed(1)}
                  </div>
                  <div className={`text-xs font-semibold ${getPredicateColor(draftPredicate)}`}>
                    {draftPredicate}
                  </div>
                </div>
              </div>

              {/* Sub-Units / Ranting */}
              {selectedCity.subUnits.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Ranting / Cakupan:
                  </span>{' '}
                  {selectedCity.subUnits.join(' · ')}
                </div>
              )}

              {/* Mini Radar */}
              <div className="w-full h-[220px] border border-slate-200 dark:border-slate-800 rounded-xl p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={selectedDrawerRadar} outerRadius="72%">
                    <PolarGrid stroke="#94a3b8" strokeOpacity={0.3} />
                    <PolarAngleAxis
                      dataKey="pillar"
                      tick={{ fontSize: 10, fill: '#475569' }}
                    />
                    <PolarRadiusAxis domain={[50, 100]} tick={false} axisLine={false} />
                    <Radar
                      name="Rerata Nasional"
                      dataKey="nasional"
                      stroke="#64748b"
                      strokeDasharray="4 4"
                      fill="#64748b"
                      fillOpacity={0.08}
                    />
                    <Radar
                      name={selectedCity.displayName}
                      dataKey="wilayah"
                      stroke="#059669"
                      fill="#059669"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* 5 Interactive Pillar Sliders */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Simulasi & Pembaruan Skor 5 Pilar
                  </h4>
                  {INITIAL_ISLAMICITY_CITIES.some(c => c.id === selectedCity.id) && (
                    <button
                      type="button"
                      onClick={handleResetCityPillars}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Awal
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {IPI_PILLARS.map(pillar => {
                    const val = pillarDraft[pillar.key];
                    return (
                      <div key={pillar.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {pillar.label}{' '}
                            <span className="text-[10px] text-slate-400">
                              (bobot {Math.round(pillar.weight * 100)}%)
                            </span>
                          </span>
                          <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {val}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={val}
                          onChange={e =>
                            setPillarDraft(prev =>
                              prev
                                ? { ...prev, [pillar.key as IpiPillarKey]: Number(e.target.value) }
                                : prev
                            )
                          }
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                        <p className="text-[10px] text-slate-400">{pillar.description}</p>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSavePillars}
                  className="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Simpan Perubahan Skor IPI
                </button>
              </div>

              {/* Evaluation Notes */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Catatan Evaluasi Cabang / Daerah
                </h4>
                <form onSubmit={handleAddNote} className="space-y-2">
                  <input
                    type="text"
                    value={noteAuthor}
                    onChange={e => setNoteAuthor(e.target.value)}
                    placeholder={`Pelapor (default: ${selectedCity.branchUnit})`}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={noteText}
                      onChange={e => setNoteText(e.target.value)}
                      placeholder="Tambahkan temuan atau rencana tindak lanjut..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={!noteText.trim()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Catat</span>
                    </button>
                  </div>
                </form>

                {selectedCity.notes.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Belum ada catatan evaluasi untuk wilayah ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedCity.notes.map(note => (
                      <div
                        key={note.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {note.author}
                          </span>
                          <span className="font-mono tabular-nums">{note.date}</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200">{note.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Add City/Kecamatan Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleCreateCity}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tambahkan Kota / Kecamatan Baru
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
              {newFormError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                  {newFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Tampilan Wilayah
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="Contoh: Palembang · Alang-Alang Lebar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kota / Kabupaten
                  </label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={e => setNewCity(e.target.value)}
                    placeholder="Kota Palembang"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kecamatan
                  </label>
                  <input
                    type="text"
                    value={newDistrict}
                    onChange={e => setNewDistrict(e.target.value)}
                    placeholder="Kec. Alang-Alang Lebar"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Provinsi
                  </label>
                  <input
                    type="text"
                    value={newProvince}
                    onChange={e => setNewProvince(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kawasan
                  </label>
                  <select
                    value={newMacroRegion}
                    onChange={e =>
                      setNewMacroRegion(e.target.value as IslamicityCityRecord['macroRegion'])
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Sumsel">Sumsel</option>
                    <option value="Jawa & DIY">Jawa & DIY</option>
                    <option value="Luar Jawa">Luar Jawa</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Level
                  </label>
                  <select
                    value={newLevel}
                    onChange={e => setNewLevel(e.target.value as 'Kota' | 'Kecamatan')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Kecamatan">Kecamatan</option>
                    <option value="Kota">Kota</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Unit Cabang / Daerah
                </label>
                <input
                  type="text"
                  value={newBranchUnit}
                  onChange={e => setNewBranchUnit(e.target.value)}
                  placeholder="PCM Alang-Alang Lebar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Anggota Aktif
                  </label>
                  <input
                    type="number"
                    min="10"
                    value={newMembers}
                    onChange={e => setNewMembers(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah AUM
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newAum}
                    onChange={e => setNewAum(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ZISWAF (Rp M)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={newZakatBillion}
                    onChange={e => setNewZakatBillion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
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
                Simpan Wilayah
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
