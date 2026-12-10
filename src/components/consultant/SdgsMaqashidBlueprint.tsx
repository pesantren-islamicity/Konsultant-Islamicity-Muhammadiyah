import React, { useState, useMemo } from 'react';
import {
  Globe,
  Leaf,
  Scale,
  Handshake,
  Layers,
  ShieldCheck,
  Maximize2,
  X,
  ArrowUpRight,
  SlidersHorizontal,
  Calendar
} from 'lucide-react';

interface SdgsMaqashidBlueprintProps {
  onBookConsultation: (topic: string) => void;
}

interface PillarSpec {
  id: string;
  numberLabel: string;
  title: string;
  sdgFocus: string;
  sdgTags: string[];
  maqashidPair: string;
  summary: string;
  components: { name: string; detail: string }[];
  superappIntegration: string;
}

const STRATEGIC_PILLARS: PillarSpec[] = [
  {
    id: 'pillar-1',
    numberLabel: 'Pilar 01',
    title: 'Modul & Fitur Layanan Terpadu',
    sdgFocus: 'SDG 1, 3, 4, 5, 8, 10',
    sdgTags: ['SDG 1 Tanpa Kemiskinan', 'SDG 3 Kesehatan', 'SDG 4 Pendidikan', 'SDG 5 Kesetaraan Gender', 'SDG 8 Ekonomi Layak', 'SDG 10 Kurangi Kesenjangan'],
    maqashidPair: 'Hifz Al-Mal, Hifz Al-Aql, Hifz An-Nasl, Hifz An-Nafs',
    summary:
      'Menerjemahkan prinsip pengentasan kemiskinan, literasi, ketahanan keluarga sakinah, dan layanan kesehatan umat ke dalam modul operasional superaplikasi.',
    components: [
      {
        name: 'ZISWAF & Ekonomi Halal',
        detail: 'Konsultasi UMKM halal, pembiayaan mikro syariah, kalkulasi zakat otomatis, dan manajemen wakaf produktif transparan.',
      },
      {
        name: 'EdTech & Sertifikasi Profesi',
        detail: 'Pendampingan kurikulum integratif sains-Islam, akreditasi lembaga pendidikan, serta uji kompetensi auditor halal.',
      },
      {
        name: 'Ketahanan Keluarga & Kesehatan',
        detail: 'Konsultasi keluarga sakinah, penguatan peran perempuan dan pemuda, serta layanan kesehatan berbasis thibbun nabawi modern.',
      },
    ],
    superappIntegration: 'Terhubung dengan ZakatHub, WakafHub, DakwahHub & SIMA Kader.',
  },
  {
    id: 'pillar-2',
    numberLabel: 'Pilar 02',
    title: 'Infrastruktur Hijau & Khalifah fil Ardh',
    sdgFocus: 'SDG 6, 7, 11, 12, 13',
    sdgTags: ['SDG 6 Air Bersih', 'SDG 7 Energi Bersih', 'SDG 11 Kota Berkelanjutan', 'SDG 12 Konsumsi Bertanggung Jawab', 'SDG 13 Aksi Iklim'],
    maqashidPair: "Hifz Al-Bi'ah (Pelestarian Lingkungan & Ekosistem)",
    summary:
      'Mengawal transisi masjid, pesantren, rumah sakit, dan kawasan industri halal menuju kemandirian energi terbarukan serta tata kelola lingkungan.',
    components: [
      {
        name: 'Solar Mosque & Eco-Pesantren',
        detail: 'Audit efisiensi panel surya atap untuk masjid dan asrama pesantren guna menekan emisi karbon dan biaya operasional.',
      },
      {
        name: 'Manajemen Air & Limbah Syariah',
        detail: 'Sistem daur ulang air wudhu, akses sanitasi layak, dan pengelolaan limbah organik bebas pencemaran.',
      },
      {
        name: 'Rantai Pasok Halal Berkelanjutan',
        detail: 'Jaminan produk halal dan thayyib yang memprioritaskan kemasan ramah lingkungan serta keterlacakan sumber bahan baku.',
      },
    ],
    superappIntegration: 'Terhubung dengan Portofolio Aset Wakaf Produktif & Audit Energi AUM.',
  },
  {
    id: 'pillar-3',
    numberLabel: 'Pilar 03',
    title: 'Konsultasi & Islamicity Index Berbasis Data',
    sdgFocus: 'SDG 9, 16',
    sdgTags: ['SDG 9 Inovasi & Infrastruktur Digital', 'SDG 16 Tata Kelola Transparan & Akuntabel'],
    maqashidPair: 'Hifz Ad-Din & Tata Kelola Amanah (Governance)',
    summary:
      'Menyatukan standar kepatuhan fikih syariah dengan metrik keberlanjutan ESG/SDGs sehingga hasil konsultasi dapat diaudit secara kuantitatif.',
    components: [
      {
        name: 'Audit Kepatuhan Maqashid + ESG',
        detail: 'Instrumen evaluasi gabungan yang mengukur kesesuaian akad syariah sekaligus dampak sosial dan ekologis lembaga.',
      },
      {
        name: 'Dasbor Pemetaan Kesenjangan 3T',
        detail: 'Analitik geospasial antar-wilayah untuk memetakan kebutuhan mendesak infrastruktur sosial-keagamaan hingga daerah 3T.',
      },
      {
        name: 'Tata Kelola Digital & Keamanan Data',
        detail: 'Penerapan prinsip Green IT, arsip bertanda tangan elektronik (TTE), dan tata kelola data terenkripsi AES-256.',
      },
    ],
    superappIntegration: 'Terhubung dengan Analitik Cabang, TTE PDF Audit & Islamicity Index.',
  },
  {
    id: 'pillar-4',
    numberLabel: 'Pilar 04',
    title: 'Kemitraan & Interoperabilitas Global',
    sdgFocus: 'SDG 17',
    sdgTags: ['SDG 17 Kemitraan untuk Mencapai Tujuan'],
    maqashidPair: 'Ta’awun Nasional & Kolaborasi Peradaban Global',
    summary:
      'Menjadikan kerangka SDGs sebagai bahasa bersama (common language) untuk mengorkestrasi sinergi pemerintah, perbankan syariah, filantropi, dan investor global.',
    components: [
      {
        name: 'Jembatan Regulasi & Bappenas',
        detail: 'Sinkronisasi format pelaporan dampak program keagamaan dengan indikator Rencana Aksi Nasional/Daerah SDGs.',
      },
      {
        name: 'Interoperabilitas Ekosistem Keuangan',
        detail: 'Integrasi terbuka API antara lembaga zakat/wakaf, perbankan syariah, kementerian, dan otoritas sertifikasi halal.',
      },
      {
        name: 'Akses Global Impact Investing',
        detail: 'Membuka pembiayaan Green Sukuk dan dana filantropi internasional yang mensyaratkan pelaporan SDGs terverifikasi.',
      },
    ],
    superappIntegration: 'Terhubung dengan Pusat Kemitraan PCIM 30+ Negara & Pelaporan Excel/PDF.',
  },
];

const MAQASHID_SDG_MATRIX = [
  {
    maqashid: 'Hifz Ad-Din (Penjagaan Agama)',
    sdgs: 'SDG 16 · SDG 17',
    focus: 'Tata kelola keagamaan bersih, inklusif, transparan, dan kolaboratif lintas lembaga',
    module: 'Dewan Tarjih Advisory, TTE & Audit Kepatuhan',
  },
  {
    maqashid: 'Hifz An-Nafs (Penjagaan Jiwa)',
    sdgs: 'SDG 2 · SDG 3 · SDG 6',
    focus: 'Ketahanan pangan mustahik, layanan kesehatan RS PKU, sanitasi dan air bersih',
    module: 'Aksi Relawan MDMC, Kesehatan Thibbun Nabawi',
  },
  {
    maqashid: "Hifz Al-'Aql (Penjagaan Akal)",
    sdgs: 'SDG 4 · SDG 9',
    focus: 'Akses pendidikan berkualitas, riset sains-Islam, dan inklusi digital wilayah 3T',
    module: 'Konsultasi Pendidikan & Repositori Pengetahuan',
  },
  {
    maqashid: 'Hifz An-Nasl (Penjagaan Keturunan)',
    sdgs: 'SDG 5 · SDG 11',
    focus: 'Ketahanan keluarga sakinah, pemberdayaan perempuan, dan ruang publik ramah keluarga',
    module: 'Konsultasi Keluarga, Wisata Ramah Muslim',
  },
  {
    maqashid: 'Hifz Al-Mal (Penjagaan Harta)',
    sdgs: 'SDG 1 · SDG 8 · SDG 10',
    focus: 'Pengentasan kemiskinan, ekonomi halal produktif, ZISWAF, dan kewirausahaan sosial',
    module: 'ZakatHub, WakafHub & Sukuk Advisory',
  },
  {
    maqashid: "Hifz Al-Bi'ah (Penjagaan Lingkungan)",
    sdgs: 'SDG 7 · SDG 12 · SDG 13',
    focus: 'Solar Mosque, Eco-Pesantren, efisiensi energi, dan rantai pasok halal berkelanjutan',
    module: 'Audit Infrastruktur Hijau & Aset Produktif',
  },
];

interface AuditDimension {
  key: 'din' | 'nafs' | 'aql' | 'nasl' | 'mal' | 'biah';
  label: string;
  sdgRef: string;
  defaultScore: number;
}

const AUDIT_DIMENSIONS: AuditDimension[] = [
  { key: 'din', label: 'Hifz Ad-Din (Tata Kelola & Syariah)', sdgRef: 'SDG 16', defaultScore: 92 },
  { key: 'nafs', label: 'Hifz An-Nafs (Kesehatan & Air Bersih)', sdgRef: 'SDG 3, 6', defaultScore: 86 },
  { key: 'aql', label: "Hifz Al-'Aql (Pendidikan & Inovasi 3T)", sdgRef: 'SDG 4, 9', defaultScore: 88 },
  { key: 'nasl', label: 'Hifz An-Nasl (Ketahanan Keluarga)', sdgRef: 'SDG 5, 11', defaultScore: 84 },
  { key: 'mal', label: 'Hifz Al-Mal (ZISWAF & Ekonomi Halal)', sdgRef: 'SDG 1, 8, 10', defaultScore: 94 },
  { key: 'biah', label: "Hifz Al-Bi'ah (Energi Hijau & Iklim)", sdgRef: 'SDG 7, 12, 13', defaultScore: 79 },
];

export const SdgsMaqashidBlueprint: React.FC<SdgsMaqashidBlueprintProps> = ({
  onBookConsultation,
}) => {
  const [selectedPillarId, setSelectedPillarId] = useState<string>('pillar-1');
  const [isInfographicZoomOpen, setIsInfographicZoomOpen] = useState<boolean>(false);
  const [infographicError, setInfographicError] = useState<boolean>(false);

  const [auditScores, setAuditScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    AUDIT_DIMENSIONS.forEach(d => {
      initial[d.key] = d.defaultScore;
    });
    return initial;
  });

  const selectedPillar =
    STRATEGIC_PILLARS.find(p => p.id === selectedPillarId) || STRATEGIC_PILLARS[0];

  const compositeIndex = useMemo(() => {
    const total = AUDIT_DIMENSIONS.reduce((sum, d) => sum + (auditScores[d.key] ?? d.defaultScore), 0);
    return Number((total / AUDIT_DIMENSIONS.length).toFixed(1));
  }, [auditScores]);

  const lowestDimension = useMemo(() => {
    return [...AUDIT_DIMENSIONS].sort(
      (a, b) => (auditScores[a.key] ?? a.defaultScore) - (auditScores[b.key] ?? b.defaultScore)
    )[0];
  }, [auditScores]);

  const indexCategory =
    compositeIndex >= 90
      ? 'Kaffah Paripurna (Global Benchmark)'
      : compositeIndex >= 80
      ? 'Unggul Berkelanjutan'
      : compositeIndex >= 70
      ? 'Berkembang Terarah'
      : 'Perlu Pendampingan Prioritas';

  return (
    <div className="space-y-8">
      {/* Top Split: Strategic Narrative + Official Infographic Blueprint */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Architectural Role & Maqashid-SDGs Summary */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              <Globe className="w-4 h-4 shrink-0" />
              <span>Arsitektur Dampak · Harmonisasi 6 Maqashid Syariah × 17 SDGs</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight text-balance">
              Peranan SDGs dalam Superaplikasi Konsultan Islamicity & Infrastruktur Kaffah Nasional
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Integrasi Sustainable Development Goals (SDGs) menjembatani nilai universal Maqashid Syariah dengan standar tata kelola pembangunan global modern—berfungsi sebagai kompas arsitektur modul, metrik konsultasi Islamicity Index, dan bahasa legitimasi lintas pemerintah, filantropi, serta investor global.
            </p>
          </div>

          {/* 3 Architectural Functions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Kompas Modul</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                17 tujuan terukur diterjemahkan langsung menjadi fitur ZISWAF, EdTech, Kesehatan, & Eco-Pesantren.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Scale className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Islamicity Index</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Audit kepatuhan fikih sekaligus dampak sosial-ekologis (ESG) & pemetaan wilayah 3T.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Handshake className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Legitimasi SDG 17</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Bahasa standar untuk kemitraan Bappenas, perbankan syariah, & Global Impact Investing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="text-slate-500 dark:text-slate-400">
              Prinsip Digital: <strong className="text-slate-800 dark:text-slate-200">Green IT (SDG 9) · Inklusi Akses 3T · Transparansi Publik (SDG 16)</strong>
            </div>
            <button
              type="button"
              onClick={() =>
                onBookConsultation(
                  'Perancangan Audit Islamicity Index & Integrasi Indikator SDGs Nasional'
                )
              }
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Konsultasi Roadmap SDGs</span>
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Official Infographic Blueprint Asset */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white">
                Infografis Arsitektur 4 Pilar SDGs
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Cetak Biru Harmonisasi Maqashid × SDGs
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsInfographicZoomOpen(true)}
              className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Perbesar</span>
            </button>
          </div>

          {!infographicError ? (
            <button
              type="button"
              onClick={() => setIsInfographicZoomOpen(true)}
              className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex-1 flex items-center justify-center group cursor-pointer"
              aria-label="Perbesar infografis Peran Strategis SDGs"
            >
              <img
                src="/assets/aistudio/image_45d296e5.png"
                alt="Infografis Peran Strategis SDGs dalam Pengembangan Superaplikasi Konsultan Islamicity dan Infrastruktur Kaffah Nasional"
                referrerPolicy="no-referrer"
                onError={() => setInfographicError(true)}
                className="w-full h-80 lg:h-full max-h-[380px] object-contain transition-transform duration-200 group-hover:scale-[1.01]"
              />
            </button>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-emerald-950/10 p-6 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
              <Leaf className="w-8 h-8 text-emerald-600" />
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                4 Pilar Harmonisasi Maqashid Syariah × 17 SDGs
              </div>
              <p className="text-[11px] text-slate-500 max-w-xs">
                Modul Layanan · Infrastruktur Hijau · Islamicity Index · Kemitraan Global SDG 17
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 4 Interactive SDGs Pillars Section */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Eksplorasi 4 Pilar Strategis SDGs & Implementasi Modul
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pilih pilar di bawah untuk meninjau cakupan SDGs, keterhubungan Maqashid, dan modul teknis dalam sistem.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Pilih pilar strategis SDGs"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
          >
            {STRATEGIC_PILLARS.map(pillar => (
              <button
                key={pillar.id}
                role="tab"
                aria-selected={selectedPillarId === pillar.id}
                onClick={() => setSelectedPillarId(pillar.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedPillarId === pillar.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {pillar.numberLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Selected Pillar Overview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {selectedPillar.numberLabel} · {selectedPillar.sdgFocus}
              </div>
              <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {selectedPillar.title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedPillar.summary}
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Korelasi Maqashid:{' '}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {selectedPillar.maqashidPair}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Target SDGs:{' '}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {selectedPillar.sdgTags.join(' · ')}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Integrasi Superaplikasi:{' '}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {selectedPillar.superappIntegration}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onBookConsultation(`Implementasi ${selectedPillar.title} (${selectedPillar.sdgFocus})`)}
              className="px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Jadwalkan Pendampingan {selectedPillar.numberLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 3 Operational Components of the Selected Pillar */}
          <div className="lg:col-span-7 grid grid-cols-1 gap-3">
            {selectedPillar.components.map((comp, idx) => (
              <div
                key={comp.name}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    0{idx + 1}.
                  </span>
                  <span>{comp.name}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                  {comp.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Split: Maqashid x SDGs Matrix (7 cols) + Interactive Islamicity-SDG Audit Simulator (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Harmonization Matrix */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Matriks Harmonisasi 6 Maqashid Syariah × Global SDGs
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pemetaan langsung dimensi maqashid dengan target pembangunan berkelanjutan dan modul layanan.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Dimensi Maqashid</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Pemetaan SDGs</th>
                  <th className="py-2.5 px-3">Fokus Dampak</th>
                  <th className="py-2.5 pl-3">Modul Terhubung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {MAQASHID_SDG_MATRIX.map(row => (
                  <tr
                    key={row.maqashid}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white">
                      {row.maqashid}
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {row.sdgs}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                      {row.focus}
                    </td>
                    <td className="py-3 pl-3 text-slate-500 dark:text-slate-400">
                      {row.module}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 5 Cols: Interactive Islamicity Index & SDGs Audit Evaluator */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Simulasi Audit Mandiri (Pilar 3)</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                Kalkulator Islamicity × SDGs Index
              </h3>
            </div>

            <div className="text-right shrink-0">
              <div className="text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {compositeIndex}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">dari 100</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 text-xs flex items-center justify-between gap-2">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Klasifikasi Tata Kelola: </span>
              <strong className="text-slate-900 dark:text-white">{indexCategory}</strong>
            </div>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          <div className="space-y-3">
            {AUDIT_DIMENSIONS.map(dim => {
              const value = auditScores[dim.key] ?? dim.defaultScore;
              return (
                <div key={dim.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">
                      {dim.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[10px] text-slate-400">{dim.sdgRef}</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400 w-7 text-right">
                        {value}
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    value={value}
                    onChange={e =>
                      setAuditScores(prev => ({
                        ...prev,
                        [dim.key]: Number(e.target.value),
                      }))
                    }
                    aria-label={dim.label}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="text-slate-600 dark:text-slate-300">
              Prioritas Peningkatan:{' '}
              <strong className="text-slate-900 dark:text-white">
                {lowestDimension.label}
              </strong>{' '}
              ({lowestDimension.sdgRef} · skor {auditScores[lowestDimension.key]})
            </div>
            <button
              type="button"
              onClick={() =>
                onBookConsultation(
                  `Pendampingan Audit Islamicity Index (Skor ${compositeIndex}/100) — Fokus Penguatan ${lowestDimension.label} (${lowestDimension.sdgRef})`
                )
              }
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              Ajukan Audit & Rekomendasi Konsultan
            </button>
          </div>
        </div>
      </div>

      {/* Infographic Zoom Modal */}
      {isInfographicZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Infografis Peran Strategis SDGs"
          onClick={() => setIsInfographicZoomOpen(false)}
        >
          <div
            className="relative max-w-3xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Infografis Peran Strategis SDGs — Superaplikasi Konsultan Islamicity
              </div>
              <button
                type="button"
                onClick={() => setIsInfographicZoomOpen(false)}
                aria-label="Tutup infografis"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[82vh] overflow-y-auto flex justify-center bg-slate-50 dark:bg-slate-950">
              <img
                src="/assets/aistudio/image_45d296e5.png"
                alt="Infografis Peran Strategis SDGs dalam Pengembangan Superaplikasi Konsultan Islamicity"
                referrerPolicy="no-referrer"
                className="max-w-full h-auto rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
