export type IpiPillarKey =
  | 'ekonomi'
  | 'sosial'
  | 'pendidikan'
  | 'tataKelola'
  | 'lingkungan';

export type IpiPredicate = 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul';

export interface IpiPillarDefinition {
  key: IpiPillarKey;
  label: string;
  shortLabel: string;
  weight: number;
  description: string;
}

export interface IpiPillarScores {
  ekonomi: number;
  sosial: number;
  pendidikan: number;
  tataKelola: number;
  lingkungan: number;
}

export interface IpiEvaluationNote {
  id: string;
  date: string;
  author: string;
  text: string;
}

export interface IslamicityCityRecord {
  id: string;
  code: string;
  displayName: string;
  city: string;
  district: string;
  province: string;
  macroRegion: 'Sumsel' | 'Jawa & DIY' | 'Luar Jawa';
  level: 'Kota' | 'Kecamatan';
  branchUnit: string;
  subUnits: string[];
  activeMembers: number;
  activeAumCount: number;
  zakatAnnualIdr: number;
  isSumselCorridor?: boolean;
  pillars: IpiPillarScores;
  score: number;
  predicate: IpiPredicate;
  highlightNote: string;
  notes: IpiEvaluationNote[];
}

export const IPI_STORAGE_KEY = 'mhd_ipi_cities_v1';

export const IPI_PILLARS: IpiPillarDefinition[] = [
  {
    key: 'ekonomi',
    label: 'Ekonomi & ZISWAF',
    shortLabel: 'Ekonomi',
    weight: 0.25,
    description: 'Realisasi penghimpunan & distribusi ZISWAF, wakaf produktif, dan kemandirian AUM ekonomi.',
  },
  {
    key: 'sosial',
    label: 'Sosial & Kemanusiaan',
    shortLabel: 'Sosial',
    weight: 0.20,
    description: 'Santunan dhuafa, layanan sosial ' + 'Aisyiyah, dan kesiapsiagaan relawan MDMC.',
  },
  {
    key: 'pendidikan',
    label: 'Pendidikan & Dakwah',
    shortLabel: 'Pendidikan',
    weight: 0.20,
    description: 'Kualitas sekolah/madrasah, frekuensi kajian rutin, dan literasi Islam Berkemajuan.',
  },
  {
    key: 'tataKelola',
    label: 'Tata Kelola & Transparansi',
    shortLabel: 'Tata Kelola',
    weight: 0.20,
    description: 'Kepatuhan audit syariah, pelaporan terbuka, dan digitalisasi anggota SIMA/KTAM.',
  },
  {
    key: 'lingkungan',
    label: 'Lingkungan & Kesehatan',
    shortLabel: 'Lingkungan',
    weight: 0.15,
    description: 'Akses klinik/PKU, sanitasi masjid/AUM, serta gerakan ekoteologi ramah lingkungan.',
  },
];

export function computeIpiScore(pillars: IpiPillarScores): number {
  const raw =
    pillars.ekonomi * 0.25 +
    pillars.sosial * 0.2 +
    pillars.pendidikan * 0.2 +
    pillars.tataKelola * 0.2 +
    pillars.lingkungan * 0.15;
  return Number(Math.max(0, Math.min(100, raw)).toFixed(1));
}

export function getIpiPredicate(score: number): IpiPredicate {
  if (score >= 88) return 'Mumtaz';
  if (score >= 78) return 'Jayyid Jiddan';
  if (score >= 68) return 'Jayyid';
  return 'Maqbul';
}

function makeCityRecord(
  input: Omit<IslamicityCityRecord, 'score' | 'predicate'>
): IslamicityCityRecord {
  const score = computeIpiScore(input.pillars);
  return {
    ...input,
    score,
    predicate: getIpiPredicate(score),
  };
}

export const INITIAL_ISLAMICITY_CITIES: IslamicityCityRecord[] = [
  makeCityRecord({
    id: 'sematang-borang-city',
    code: 'IPI-SS-SBC',
    displayName: 'SematangBorangCity',
    city: 'Kota Palembang',
    district: 'Kec. Sematang Borang',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Sematang Borang',
    subUnits: ['PRM Lebung Gajah', 'PRM Sri Mulya', 'PRM Karya Mulya', 'PRM Sukamulya'],
    activeMembers: 3840,
    activeAumCount: 19,
    zakatAnnualIdr: 2_850_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 89,
      sosial: 91,
      pendidikan: 87,
      tataKelola: 90,
      lingkungan: 86,
    },
    highlightNote:
      'Sentra integrasi ranting digital kawasan timur Palembang dengan pertumbuhan ZISWAF dan program bank sampah masjid terbaik di tingkat kecamatan.',
    notes: [
      {
        id: 'n-sbc-1',
        date: '2026-12-10',
        author: 'Majelis Pendayagunaan Wakaf PCM',
        text: 'Digitalisasi pencatatan donasi & KTAM di empat kelurahan telah mencapai 92% jamaah aktif.',
      },
      {
        id: 'n-sbc-2',
        date: '2026-11-22',
        author: 'LAZISMU Sematang Borang',
        text: 'Program pemberdayaan UMKM jamaah di Lebung Gajah dan Sri Mulya menambah 34 penerima manfaat baru.',
      },
    ],
  }),
  makeCityRecord({
    id: 'palembang-ilir-timur-1',
    code: 'IPI-SS-PLG1',
    displayName: 'Palembang · Ilir Timur I',
    city: 'Kota Palembang',
    district: 'Kec. Ilir Timur I',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kota',
    branchUnit: 'PDM Kota Palembang / PCM Ilir Timur I',
    subUnits: ['PRM Kepandean Baru', 'PRM Sei Pangeran', 'PRM 20 Ilir D-IV'],
    activeMembers: 8420,
    activeAumCount: 38,
    zakatAnnualIdr: 7_400_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 90,
      sosial: 88,
      pendidikan: 91,
      tataKelola: 89,
      lingkungan: 82,
    },
    highlightNote:
      'Simpul utama perguruan, masjid raya persyarikatan, dan klinik pelayanan kesehatan di pusat Kota Palembang.',
    notes: [
      {
        id: 'n-plg1-1',
        date: '2026-12-06',
        author: 'PDM Kota Palembang',
        text: 'Konsolidasi audit keuangan sekolah dan klinik berjalan tepat waktu dengan opini sangat baik.',
      },
    ],
  }),
  makeCityRecord({
    id: 'pagar-alam-utara',
    code: 'IPI-SS-PGA1',
    displayName: 'Pagar Alam · Pagar Alam Utara',
    city: 'Kota Pagar Alam',
    district: 'Kec. Pagar Alam Utara',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kota',
    branchUnit: 'PDM Kota Pagar Alam / PCM Pagar Alam Utara',
    subUnits: ['PRM Bangun Jaya', 'PRM Sukorejo', 'PRM Alun Dua'],
    activeMembers: 4160,
    activeAumCount: 22,
    zakatAnnualIdr: 3_120_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 82,
      sosial: 86,
      pendidikan: 85,
      tataKelola: 84,
      lingkungan: 91,
    },
    highlightNote:
      'Unggul pada ekoteologi kawasan dataran tinggi Besemah, agribisnis kopi jemaah, serta ketangguhan relawan MDMC.',
    notes: [
      {
        id: 'n-pga1-1',
        date: '2026-12-02',
        author: 'PDM Kota Pagar Alam',
        text: 'Inisiatif konservasi mata air & pertanian kopi berkelanjutan berbasis wakaf diikuti 140 petani binaan.',
      },
    ],
  }),
  makeCityRecord({
    id: 'palembang-ilir-barat-1',
    code: 'IPI-SS-PLG2',
    displayName: 'Palembang · Ilir Barat I',
    city: 'Kota Palembang',
    district: 'Kec. Ilir Barat I',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Ilir Barat I',
    subUnits: ['PRM Bukit Besar', 'PRM Demang Lebar Daun', 'PRM Lorok Pakjo'],
    activeMembers: 6250,
    activeAumCount: 27,
    zakatAnnualIdr: 5_280_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 86,
      sosial: 84,
      pendidikan: 88,
      tataKelola: 85,
      lingkungan: 80,
    },
    highlightNote:
      'Berdekatan dengan koridor kampus dan pemukiman akademisi dengan aktivitas dakwah pemuda dan mahasiswa yang kuat.',
    notes: [],
  }),
  makeCityRecord({
    id: 'palembang-sukarami',
    code: 'IPI-SS-PLG3',
    displayName: 'Palembang · Sukarami',
    city: 'Kota Palembang',
    district: 'Kec. Sukarami',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Sukarami',
    subUnits: ['PRM Kebun Bunga', 'PRM Talang Betutu', 'PRM Sukabangun'],
    activeMembers: 4910,
    activeAumCount: 21,
    zakatAnnualIdr: 3_690_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 81,
      sosial: 83,
      pendidikan: 82,
      tataKelola: 80,
      lingkungan: 79,
    },
    highlightNote:
      'Kawasan penyangga bandara dengan potensi besar pengembangan ritel halal dan sekolah dasar Muhammadiyah.',
    notes: [],
  }),
  makeCityRecord({
    id: 'palembang-seberang-ulu-1',
    code: 'IPI-SS-PLG4',
    displayName: 'Palembang · Seberang Ulu I',
    city: 'Kota Palembang',
    district: 'Kec. Seberang Ulu I',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Seberang Ulu I',
    subUnits: ['PRM 5 Ulu', 'PRM 7 Ulu', 'PRM Silaberanti'],
    activeMembers: 5380,
    activeAumCount: 25,
    zakatAnnualIdr: 4_150_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 84,
      sosial: 89,
      pendidikan: 86,
      tataKelola: 82,
      lingkungan: 76,
    },
    highlightNote:
      'Berperan strategis dalam pemberdayaan masyarakat tepian Sungai Musi, beasiswa dhuafa, dan layanan kesehatan dasar.',
    notes: [],
  }),
  makeCityRecord({
    id: 'pagar-alam-dempo-utara',
    code: 'IPI-SS-PGA2',
    displayName: 'Pagar Alam · Dempo Utara',
    city: 'Kota Pagar Alam',
    district: 'Kec. Dempo Utara',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Dempo Utara',
    subUnits: ['PRM Muara Siban', 'PRM Agung Lawangan', 'PRM Pagar Wangi'],
    activeMembers: 2290,
    activeAumCount: 12,
    zakatAnnualIdr: 1_540_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 77,
      sosial: 82,
      pendidikan: 79,
      tataKelola: 76,
      lingkungan: 89,
    },
    highlightNote:
      'Berfokus pada penguatan ekonomi agrowisata syariah lereng Gunung Dempo dan dakwah pedesaan.',
    notes: [],
  }),
  makeCityRecord({
    id: 'pagar-alam-selatan',
    code: 'IPI-SS-PGA3',
    displayName: 'Pagar Alam · Pagar Alam Selatan',
    city: 'Kota Pagar Alam',
    district: 'Kec. Pagar Alam Selatan',
    province: 'Sumatera Selatan',
    macroRegion: 'Sumsel',
    level: 'Kecamatan',
    branchUnit: 'PCM Pagar Alam Selatan',
    subUnits: ['PRM Sidorejo', 'PRM Tanjung Agung', 'PRM Tebat Giri Indah'],
    activeMembers: 2740,
    activeAumCount: 15,
    zakatAnnualIdr: 1_960_000_000,
    isSumselCorridor: true,
    pillars: {
      ekonomi: 80,
      sosial: 84,
      pendidikan: 81,
      tataKelola: 79,
      lingkungan: 86,
    },
    highlightNote:
      'Sentra pendidikan menengah dan gerakan sosial ibu-ibu Aisyiyah di wilayah selatan Kota Pagar Alam.',
    notes: [],
  }),
  makeCityRecord({
    id: 'yogyakarta-gondomanan',
    code: 'IPI-DIY-GDM',
    displayName: 'Yogyakarta · Gondomanan',
    city: 'Kota Yogyakarta',
    district: 'Kemantren Gondomanan (Kauman)',
    province: 'DI Yogyakarta',
    macroRegion: 'Jawa & DIY',
    level: 'Kecamatan',
    branchUnit: 'PCM Gondomanan',
    subUnits: ['PRM Kauman Barat', 'PRM Kauman Timur', 'PRM Prawirodirjan'],
    activeMembers: 9120,
    activeAumCount: 44,
    zakatAnnualIdr: 9_850_000_000,
    pillars: {
      ekonomi: 94,
      sosial: 93,
      pendidikan: 96,
      tataKelola: 95,
      lingkungan: 89,
    },
    highlightNote:
      'Tolok ukur historis dan kelembagaan Islamicity Index dengan ekosistem pendidikan, dakwah, dan tata kelola digital matang.',
    notes: [],
  }),
  makeCityRecord({
    id: 'surakarta-laweyan',
    code: 'IPI-JTG-LWY',
    displayName: 'Surakarta · Laweyan',
    city: 'Kota Surakarta',
    district: 'Kec. Laweyan',
    province: 'Jawa Tengah',
    macroRegion: 'Jawa & DIY',
    level: 'Kecamatan',
    branchUnit: 'PCM Laweyan',
    subUnits: ['PRM Pajang', 'PRM Sondakan', 'PRM Purwosari'],
    activeMembers: 7640,
    activeAumCount: 36,
    zakatAnnualIdr: 8_120_000_000,
    pillars: {
      ekonomi: 92,
      sosial: 90,
      pendidikan: 93,
      tataKelola: 91,
      lingkungan: 87,
    },
    highlightNote:
      'Model integrasi wirausaha batik/UMKM jamaah dengan pengelolaan wakaf produktif perkotaan.',
    notes: [],
  }),
  makeCityRecord({
    id: 'surabaya-gubeng',
    code: 'IPI-JTM-GBG',
    displayName: 'Surabaya · Gubeng',
    city: 'Kota Surabaya',
    district: 'Kec. Gubeng',
    province: 'Jawa Timur',
    macroRegion: 'Jawa & DIY',
    level: 'Kecamatan',
    branchUnit: 'PCM Gubeng',
    subUnits: ['PRM Mojo', 'PRM Airlangga', 'PRM Kertajaya'],
    activeMembers: 8190,
    activeAumCount: 39,
    zakatAnnualIdr: 8_940_000_000,
    pillars: {
      ekonomi: 91,
      sosial: 92,
      pendidikan: 92,
      tataKelola: 90,
      lingkungan: 85,
    },
    highlightNote:
      'Kuat pada layanan kesehatan perkotaan, sekolah unggulan, dan penghimpunan zakat profesi digital.',
    notes: [],
  }),
  makeCityRecord({
    id: 'bandung-cibeunying-kidul',
    code: 'IPI-JBR-CBK',
    displayName: 'Bandung · Cibeunying Kidul',
    city: 'Kota Bandung',
    district: 'Kec. Cibeunying Kidul',
    province: 'Jawa Barat',
    macroRegion: 'Jawa & DIY',
    level: 'Kecamatan',
    branchUnit: 'PCM Cibeunying Kidul',
    subUnits: ['PRM Padasuka', 'PRM Cikutra', 'PRM Cicadas'],
    activeMembers: 4680,
    activeAumCount: 24,
    zakatAnnualIdr: 4_760_000_000,
    pillars: {
      ekonomi: 85,
      sosial: 87,
      pendidikan: 88,
      tataKelola: 84,
      lingkungan: 86,
    },
    highlightNote:
      'Menonjol pada gerakan dakwah kreatif pemuda dan program ketahanan pangan halaman rumah warga.',
    notes: [],
  }),
  makeCityRecord({
    id: 'makassar-panakkukang',
    code: 'IPI-SSL-PNK',
    displayName: 'Makassar · Panakkukang',
    city: 'Kota Makassar',
    district: 'Kec. Panakkukang',
    province: 'Sulawesi Selatan',
    macroRegion: 'Luar Jawa',
    level: 'Kecamatan',
    branchUnit: 'PCM Panakkukang',
    subUnits: ['PRM Panaikang', 'PRM Karampuang', 'PRM Masale'],
    activeMembers: 5120,
    activeAumCount: 26,
    zakatAnnualIdr: 4_920_000_000,
    pillars: {
      ekonomi: 86,
      sosial: 87,
      pendidikan: 86,
      tataKelola: 85,
      lingkungan: 83,
    },
    highlightNote:
      'Penggerak utama digitalisasi layanan filantropi dan kesehatan umat di kawasan Indonesia Timur.',
    notes: [],
  }),
  makeCityRecord({
    id: 'medan-area',
    code: 'IPI-SMU-MDA',
    displayName: 'Medan · Medan Area',
    city: 'Kota Medan',
    district: 'Kec. Medan Area',
    province: 'Sumatera Utara',
    macroRegion: 'Luar Jawa',
    level: 'Kecamatan',
    branchUnit: 'PCM Medan Area',
    subUnits: ['PRM Kotamatsum IV', 'PRM Sukaramai I', 'PRM Tegal Sari I'],
    activeMembers: 5890,
    activeAumCount: 29,
    zakatAnnualIdr: 5_640_000_000,
    pillars: {
      ekonomi: 87,
      sosial: 88,
      pendidikan: 89,
      tataKelola: 86,
      lingkungan: 81,
    },
    highlightNote:
      'Pusat sejarah pendidikan dan perdagangan umat Muhammadiyah di Kota Medan.',
    notes: [],
  }),
];

export function loadIslamicityCities(): IslamicityCityRecord[] {
  try {
    const raw = localStorage.getItem(IPI_STORAGE_KEY);
    if (!raw) return INITIAL_ISLAMICITY_CITIES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_ISLAMICITY_CITIES;
    return parsed;
  } catch {
    return INITIAL_ISLAMICITY_CITIES;
  }
}

export function saveIslamicityCities(records: IslamicityCityRecord[]): void {
  try {
    localStorage.setItem(IPI_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}
