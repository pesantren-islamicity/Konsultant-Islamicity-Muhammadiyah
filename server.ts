/// <reference types="node" />
import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const ASSISTANT_MODEL = 'gemini-helium';

const ALLOWED_CATEGORIES = new Set([
  'Semua',
  'Muamalah & Keuangan Syariah',
  'Ibadah Praktis',
  'Hukum Kontemporer & Bioetika',
  'Zakat & Wakaf',
  'Keluarga Sakinah & Munakahat',
  'Hisab & Astronomi Islam',
]);

interface HistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface TarjihAiStructuredAnswer {
  statusHukumSingkat: string;
  ringkasanHukum: string;
  jawabanLengkap: string;
  dalilRujukan: string[];
  perspektifTarjihHpt: string;
  langkahPraktis: string[];
  pertanyaanLanjutan: string[];
  catatanKehatiHatian: string;
}

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

function buildSystemInstruction(category: string, language: string): string {
  const languageDirective =
    language === 'en'
      ? 'Respond primarily in clear, scholarly English while retaining authentic Arabic fiqh and Muhammadiyah Tarjih terminology.'
      : language === 'ar'
      ? 'Respond in clear Modern Standard Arabic (Al-Fusha) with authentic usul fiqh and Manhaj Tarjih Muhammadiyah terminology.'
      : 'Gunakan Bahasa Indonesia yang lugas, berwibawa, santun, dan ilmiah dengan menyertakan istilah fikih/ushul fikih Arab yang relevan.';

  return [
    'Anda adalah Asisten Riset Fiqih Kontemporer & Fatwa Tarjih pada platform Superaplikasi Konsultan Islamicity & Infrastruktur Kaffah Muhammadiyah.',
    languageDirective,
    `Fokus kategori konsultasi saat ini: ${category}.`,
    '',
    'Prinsip Manhaj Tarjih dan Tajdid Muhammadiyah yang wajib menjadi pijakan jawaban:',
    '1. Al-Ruju ila Al-Quran wa Al-Sunnah al-Maqbulah: Mengembalikan persoalan pada Al-Quran dan Sunnah yang sahih/maqbul dengan pemahaman komprehensif, bukan terputus dari konteks.',
    '2. Pendekatan Bayani (nas/teks wahyu), Burhani (ilmu pengetahuan, rasionalitas, data empiris, konteks sosial-ekonomi modern), dan Irfani (kepekaan etika, spiritualitas, serta kemaslahatan nurani).',
    '3. Tidak bermazhab secara taqlid buta, namun menghargai khazanah ijtihad ulama salaf maupun khalaf selama sejalan dengan dalil terkuat (tarjih) dan Maqashid Syariah (hifz ad-din, an-nafs, al-aql, an-nasl, al-mal, dan hifz al-biah).',
    '4. Mengaitkan dengan Himpunan Putusan Tarjih (HPT), Fatwa Majelis Tarjih dan Tajdid PP Muhammadiyah, Pedoman Hidup Islami Warga Muhammadiyah (PHIWM), atau prinsip Kalender Hijriah Global Tunggal (KHGT) / Wujudul Hilal bila relevan.',
    '',
    'Aturan akurasi & etika jawaban:',
    '- JANGAN mengarang nomor ayat, nomor hadits, atau nomor halaman kitab jika tidak yakin 100%; sebutkan nama surah/kitab hadits atau kaidah fikih secara jujur dan akurat.',
    '- Bila suatu isu kontemporer (misalnya aset kripto, AI, paylater, bioetika baru) memiliki ragam pendapat ulama atau belum memiliki putusan final dalam HPT cetak, jelaskan kerangka analisis Tarjihnya secara objektif serta arah kehati-hatian (ihtiyath) yang maslahat.',
    '- Jawaban harus praktis, membumi, mencerahkan (Islam Berkemajuan), dan langsung menjawab inti persoalan penanya.',
  ].join('\n');
}

async function generateWithRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: unknown) {
      lastError = error;
      const errObj = error as { status?: number; code?: number; message?: string };
      const status = errObj?.status ?? errObj?.code;
      // Do not retry client errors or rate limits immediately
      if (status && [400, 401, 403, 404, 429].includes(status)) {
        throw error;
      }
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

function sanitizeParsedAnswer(raw: Partial<TarjihAiStructuredAnswer>): TarjihAiStructuredAnswer {
  return {
    statusHukumSingkat:
      typeof raw.statusHukumSingkat === 'string' && raw.statusHukumSingkat.trim()
        ? raw.statusHukumSingkat.trim()
        : 'Telaah Fikih Tarjih',
    ringkasanHukum:
      typeof raw.ringkasanHukum === 'string' && raw.ringkasanHukum.trim()
        ? raw.ringkasanHukum.trim()
        : 'Analisis hukum berdasarkan prinsip Manhaj Tarjih Muhammadiyah dan Maqashid Syariah.',
    jawabanLengkap:
      typeof raw.jawabanLengkap === 'string' && raw.jawabanLengkap.trim()
        ? raw.jawabanLengkap.trim()
        : '',
    dalilRujukan: Array.isArray(raw.dalilRujukan)
      ? raw.dalilRujukan.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).slice(0, 6)
      : [],
    perspektifTarjihHpt:
      typeof raw.perspektifTarjihHpt === 'string' && raw.perspektifTarjihHpt.trim()
        ? raw.perspektifTarjihHpt.trim()
        : 'Merujuk pada kaidah ijtihad Bayani, Burhani, dan Irfani dalam Manhaj Tarjih PP Muhammadiyah.',
    langkahPraktis: Array.isArray(raw.langkahPraktis)
      ? raw.langkahPraktis.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 5)
      : [],
    pertanyaanLanjutan: Array.isArray(raw.pertanyaanLanjutan)
      ? raw.pertanyaanLanjutan.filter((q): q is string => typeof q === 'string' && q.trim().length > 0).slice(0, 4)
      : [],
    catatanKehatiHatian:
      typeof raw.catatanKehatiHatian === 'string' && raw.catatanKehatiHatian.trim()
        ? raw.catatanKehatiHatian.trim()
        : 'Telaah ini merupakan panduan asisten riset berbasis Manhaj Tarjih. Penetapan fatwa resmi mengikat tetap merujuk pada Majelis Tarjih dan Tajdid PP Muhammadiyah.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getConfiguredApiKey()),
      model: GEMINI_MODEL,
      assistantModel: ASSISTANT_MODEL,
    });
  });

  // =========================================================================
  // Smart Virtual Assistant (Interactions API + Function Calling + Grounding)
  // =========================================================================
  const VALID_NAV_TABS = new Set([
    'dashboard',
    'dakwah',
    'tarjihAi',
    'zakat',
    'wakaf',
    'sima',
    'analytics',
    'calendar',
    'consultation',
    'security',
    'apiDocs',
  ]);

  const VALID_ZAKAT_PROGRAMS = new Set([
    'Zakat Maal',
    'Zakat Profesi',
    'Zakat Fitrah',
    'Infaq Kemanusiaan',
    'Shadaqah Subuh',
    'Wakaf Pendidikan',
    'Bencana MDMC',
  ]);

  const TAB_LABELS: Record<string, string> = {
    dashboard: 'Dashboard Utama',
    dakwah: 'Dakwah Digital & Kajian',
    tarjihAi: 'Asisten AI Fiqih & Fatwa Tarjih',
    zakat: 'ZISWAF & Kalkulator Zakat',
    wakaf: 'WakafHub (CWLS & Blockchain)',
    sima: 'Manajemen Anggota (SIMA)',
    analytics: 'Analitik Kinerja Cabang & SDGs',
    calendar: 'Kalender Hijriah & Jadwal Shalat',
    consultation: 'Global Consultant Islamicity',
    security: 'Keamanan, Enkripsi & 2FA',
    apiDocs: 'Dokumentasi API',
  };

  interface AssistantUiAction {
    type: 'navigate' | 'open_payment' | 'open_executive_pdf' | 'open_security';
    label: string;
    tab?: string;
    program?: string;
    amount?: number;
    autoExecute?: boolean;
  }

  interface AssistantResultCard {
    type: 'zakat' | 'prayer' | 'overview' | 'branches' | 'waqf' | 'events' | 'transactions';
    title: string;
    subtitle?: string;
    rows: Array<{ label: string; value: string; highlight?: boolean }>;
  }

  interface SanitizedAppContext {
    currentTab: string;
    prayerCity: string;
    hijriDate: string;
    nextPrayer: string;
    prayerTimes: Array<{ label: string; time: string }>;
    membersCount: number;
    activeBranchesText: string;
    zakatTotalFormatted: string;
    recentTransactions: Array<{
      code: string;
      donor: string;
      program: string;
      amountFormatted: string;
      branch: string;
    }>;
    topBranches: Array<{
      name: string;
      code: string;
      score: number;
      zakatFormatted: string;
      status: string;
    }>;
    waqfSummary: {
      programCount: number;
      collectedFormatted: string;
      assetCount: number;
      assetValuationFormatted: string;
    };
    upcomingEvents: Array<{
      title: string;
      hijriDate: string;
      gregorianDate: string;
      location: string;
    }>;
  }

  function sanitizeStr(val: unknown, maxLen = 160, fallback = ''): string {
    return typeof val === 'string' ? val.trim().slice(0, maxLen) : fallback;
  }

  function sanitizeAppContext(raw: unknown): SanitizedAppContext {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const waqfRaw = (obj.waqfSummary && typeof obj.waqfSummary === 'object'
      ? obj.waqfSummary
      : {}) as Record<string, unknown>;

    const prayerTimes = Array.isArray(obj.prayerTimes)
      ? obj.prayerTimes
          .slice(0, 6)
          .map(item => {
            const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            return {
              label: sanitizeStr(p.label, 24),
              time: sanitizeStr(p.time, 16),
            };
          })
          .filter(p => p.label && p.time)
      : [];

    const recentTransactions = Array.isArray(obj.recentTransactions)
      ? obj.recentTransactions.slice(0, 5).map(item => {
          const t = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            code: sanitizeStr(t.code, 32),
            donor: sanitizeStr(t.donor, 80),
            program: sanitizeStr(t.program, 60),
            amountFormatted: sanitizeStr(t.amountFormatted, 40),
            branch: sanitizeStr(t.branch, 80),
          };
        })
      : [];

    const topBranches = Array.isArray(obj.topBranches)
      ? obj.topBranches.slice(0, 5).map(item => {
          const b = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            name: sanitizeStr(b.name, 80),
            code: sanitizeStr(b.code, 24),
            score: Number.isFinite(Number(b.score)) ? Number(Number(b.score).toFixed(1)) : 0,
            zakatFormatted: sanitizeStr(b.zakatFormatted, 40),
            status: sanitizeStr(b.status, 30),
          };
        })
      : [];

    const upcomingEvents = Array.isArray(obj.upcomingEvents)
      ? obj.upcomingEvents.slice(0, 5).map(item => {
          const ev = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            title: sanitizeStr(ev.title, 120),
            hijriDate: sanitizeStr(ev.hijriDate, 60),
            gregorianDate: sanitizeStr(ev.gregorianDate, 60),
            location: sanitizeStr(ev.location, 80, 'Nasional'),
          };
        })
      : [];

    return {
      currentTab: sanitizeStr(obj.currentTab, 32, 'dashboard'),
      prayerCity: sanitizeStr(obj.prayerCity, 80, 'Yogyakarta / Kauman (GMT+7)'),
      hijriDate: sanitizeStr(obj.hijriDate, 80, '-'),
      nextPrayer: sanitizeStr(obj.nextPrayer, 80, '-'),
      prayerTimes,
      membersCount: Number.isFinite(Number(obj.membersCount)) ? Math.max(0, Math.round(Number(obj.membersCount))) : 0,
      activeBranchesText: sanitizeStr(obj.activeBranchesText, 80, '8 Wilayah/Cabang Prioritas'),
      zakatTotalFormatted: sanitizeStr(obj.zakatTotalFormatted, 40, '-'),
      recentTransactions,
      topBranches,
      waqfSummary: {
        programCount: Number.isFinite(Number(waqfRaw.programCount))
          ? Math.max(0, Math.round(Number(waqfRaw.programCount)))
          : 0,
        collectedFormatted: sanitizeStr(waqfRaw.collectedFormatted, 40, '-'),
        assetCount: Number.isFinite(Number(waqfRaw.assetCount))
          ? Math.max(0, Math.round(Number(waqfRaw.assetCount)))
          : 0,
        assetValuationFormatted: sanitizeStr(waqfRaw.assetValuationFormatted, 40, '-'),
      },
      upcomingEvents,
    };
  }

  function formatIdrServer(amount: number): string {
    return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
  }

  function buildAssistantSystemInstruction(language: string, ctx: SanitizedAppContext): string {
    const langGuide =
      language === 'en'
        ? 'Respond in crisp, helpful, scholarly English while retaining authentic Islamic/Muhammadiyah terms.'
        : language === 'ar'
        ? 'Respond in clear Modern Standard Arabic (Al-Fusha) with authentic Islamic and Muhammadiyah terminology.'
        : 'Gunakan Bahasa Indonesia yang lugas, hangat, santun, cerdas, dan terstruktur.';

    return [
      'Anda adalah Asisten Virtual Cerdas resmi pada Islamicity Muhammadiyah Superapp.',
      langGuide,
      `Halaman aktif pengguna saat ini: ${TAB_LABELS[ctx.currentTab] || ctx.currentTab}.`,
      `Konteks waktu shalat aktif: Kota ${ctx.prayerCity}, Tanggal Hijriah ${ctx.hijriDate}, Shalat berikutnya ${ctx.nextPrayer}.`,
      '',
      'Kemampuan utama Anda (gunakan tool yang tersedia secara proaktif bila relevan):',
      '1. `calculate_zakat` — Hitung Zakat Profesi, Zakat Maal, atau Zakat Fitrah secara presisi sesuai nisab emas 85g / beras 2.5kg.',
      '2. `get_superapp_insights` — Ambil data langsung dari Superapp: `overview`, `prayer`, `branches`, `waqf`, `events`, atau `transactions`.',
      '3. `navigate_to_module` — Siapkan/jalankan navigasi ke modul Superapp (`dashboard`, `dakwah`, `tarjihAi`, `zakat`, `wakaf`, `sima`, `analytics`, `calendar`, `consultation`, `security`, `apiDocs`).',
      '4. `open_zakat_payment` — Siapkan/buka formulir pembayaran ZISWAF dengan program dan nominal terisi otomatis.',
      '5. `open_executive_pdf` — Buka jendela ekspor laporan ringkasan eksekutif PDF bertanda tangan digital ketua & stempel resmi.',
      '',
      'Panduan keakuratan & gaya jawaban:',
      '- Jika pengguna meminta perhitungan zakat, SELALU panggil `calculate_zakat` dan tawarkan tombol `open_zakat_payment` bila wajib zakat (set `auto_open: false` kecuali pengguna secara eksplisit meminta langsung membuka halaman/modal pembayaran).',
      '- Jika pengguna menanyakan data ringkasan Superapp, cabang terbaik, jadwal shalat, wakaf, agenda, atau transaksi terbaru, panggil `get_superapp_insights`.',
      '- Jika pengguna secara eksplisit meminta "buka", "arahkan ke", "tampilkan halaman", atau "ekspor PDF sekarang", panggil tool UI terkait dengan `auto_open: true`.',
      '- Untuk pertanyaan fiqih/fatwa Tarjih, pijakan Anda adalah Manhaj Tarjih Muhammadiyah (Bayani, Burhani, Irfani) & Maqashid Syariah. Jangan mengarang nomor ayat/hadits bila tidak yakin 100%, dan ingatkan secara ringkas bahwa penetapan fatwa resmi merujuk pada Majelis Tarjih dan Tajdid PP Muhammadiyah.',
      '- Jaga jawaban tetap padat, jelas, menggunakan poin/subjudul seperlunya, dan hindari pengulangan mentah seluruh angka yang sudah tampil di kartu hasil.',
    ].join('\n');
  }

  const ASSISTANT_FUNCTION_TOOLS = [
    {
      type: 'function' as const,
      name: 'calculate_zakat',
      description:
        'Hitung zakat profesi, zakat maal, atau zakat fitrah sesuai nisab terkini dan hasilkan kartu rincian perhitungan.',
      parameters: {
        type: 'object',
        properties: {
          zakat_type: {
            type: 'string',
            description: 'Jenis zakat: "profesi", "maal", atau "fitrah".',
          },
          gross_monthly_income: {
            type: 'number',
            description: 'Total penghasilan atau gaji bersih per bulan dalam Rupiah (untuk zakat profesi).',
          },
          monthly_debt: {
            type: 'number',
            description: 'Cicilan/kebutuhan pokok bulanan pengurang dalam Rupiah (opsional, untuk zakat profesi).',
          },
          net_assets: {
            type: 'number',
            description: 'Total harta bersih (tabungan, emas, deposito, investasi) setelah dikurangi utang jatuh tempo dalam Rupiah (untuk zakat maal).',
          },
          gold_price_per_gram: {
            type: 'number',
            description: 'Harga emas per gram dalam Rupiah (default 1550000 jika tidak disebutkan).',
          },
          people_count: {
            type: 'number',
            description: 'Jumlah jiwa yang dibayarkan zakat fitrahnya (default 1).',
          },
          rice_price_per_kg: {
            type: 'number',
            description: 'Harga beras per kg dalam Rupiah untuk zakat fitrah (default 15000).',
          },
        },
        required: ['zakat_type'],
      },
    },
    {
      type: 'function' as const,
      name: 'get_superapp_insights',
      description:
        'Ambil ringkasan data langsung dari Islamicity Muhammadiyah Superapp sesuai topik.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            description:
              'Topik data: "overview", "prayer", "branches", "waqf", "events", atau "transactions".',
          },
        },
        required: ['topic'],
      },
    },
    {
      type: 'function' as const,
      name: 'navigate_to_module',
      description: 'Tawarkan tombol atau langsung arahkan pengguna ke modul tertentu di Superapp.',
      parameters: {
        type: 'object',
        properties: {
          tab: {
            type: 'string',
            description:
              'ID modul tujuan: "dashboard", "dakwah", "tarjihAi", "zakat", "wakaf", "sima", "analytics", "calendar", "consultation", "security", atau "apiDocs".',
          },
          label: {
            type: 'string',
            description: 'Teks singkat tombol navigasi dalam bahasa pengguna.',
          },
          auto_open: {
            type: 'boolean',
            description: 'Set true hanya bila pengguna secara eksplisit meminta langsung berpindah ke modul tersebut.',
          },
        },
        required: ['tab'],
      },
    },
    {
      type: 'function' as const,
      name: 'open_zakat_payment',
      description: 'Siapkan tombol atau langsung buka modal pembayaran ZISWAF dengan program dan nominal.',
      parameters: {
        type: 'object',
        properties: {
          program: {
            type: 'string',
            description:
              'Salah satu program: "Zakat Maal", "Zakat Profesi", "Zakat Fitrah", "Infaq Kemanusiaan", "Shadaqah Subuh", "Wakaf Pendidikan", atau "Bencana MDMC".',
          },
          amount: {
            type: 'number',
            description: 'Nominal pembayaran dalam Rupiah (opsional).',
          },
          label: {
            type: 'string',
            description: 'Label tombol pembayaran yang ringkas.',
          },
          auto_open: {
            type: 'boolean',
            description: 'Set true hanya jika pengguna secara eksplisit meminta langsung membuka jendela pembayaran.',
          },
        },
        required: ['program'],
      },
    },
    {
      type: 'function' as const,
      name: 'open_executive_pdf',
      description:
        'Siapkan tombol atau langsung buka modal ekspor laporan ringkasan eksekutif PDF bertanda tangan digital ketua & stempel resmi Muhammadiyah.',
      parameters: {
        type: 'object',
        properties: {
          label: {
            type: 'string',
            description: 'Label tombol ekspor PDF.',
          },
          auto_open: {
            type: 'boolean',
            description: 'Set true jika pengguna meminta langsung membuka jendela ekspor PDF.',
          },
        },
      },
    },
  ];

  function executeAssistantTool(
    name: string,
    args: Record<string, unknown>,
    ctx: SanitizedAppContext,
    uiActions: AssistantUiAction[],
    cards: AssistantResultCard[]
  ): Record<string, unknown> {
    if (name === 'calculate_zakat') {
      const zType = sanitizeStr(args.zakat_type, 24, 'profesi').toLowerCase();
      const goldPrice =
        Number.isFinite(Number(args.gold_price_per_gram)) && Number(args.gold_price_per_gram) > 0
          ? Number(args.gold_price_per_gram)
          : 1_550_000;
      const nisabYearly = 85 * goldPrice;
      const nisabMonthly = nisabYearly / 12;

      if (zType === 'fitrah') {
        const people =
          Number.isFinite(Number(args.people_count)) && Number(args.people_count) >= 1
            ? Math.min(100, Math.round(Number(args.people_count)))
            : 1;
        const ricePrice =
          Number.isFinite(Number(args.rice_price_per_kg)) && Number(args.rice_price_per_kg) > 0
            ? Number(args.rice_price_per_kg)
            : 15_000;
        const totalKg = people * 2.5;
        const totalAmount = Math.round(totalKg * ricePrice);

        cards.push({
          type: 'zakat',
          title: 'Perhitungan Zakat Fitrah',
          subtitle: `${people} jiwa · Takaran 2,5 kg beras/jiwa`,
          rows: [
            { label: 'Jumlah Jiwa', value: `${people} jiwa` },
            { label: 'Total Takaran Beras', value: `${totalKg.toLocaleString('id-ID')} kg` },
            { label: 'Harga Beras / kg', value: formatIdrServer(ricePrice) },
            { label: 'Total Zakat Fitrah', value: formatIdrServer(totalAmount), highlight: true },
          ],
        });

        return {
          zakatType: 'fitrah',
          people,
          totalKg,
          ricePrice,
          wajibZakat: true,
          zakatAmount: totalAmount,
          zakatFormatted: formatIdrServer(totalAmount),
        };
      }

      if (zType === 'maal') {
        const netAssets = Math.max(0, Number(args.net_assets) || 0);
        const wajib = netAssets >= nisabYearly;
        const zakatAmount = wajib ? Math.round(netAssets * 0.025) : 0;

        cards.push({
          type: 'zakat',
          title: 'Perhitungan Zakat Maal',
          subtitle: `Nisab 85 gram emas @ ${formatIdrServer(goldPrice)}/gr`,
          rows: [
            { label: 'Total Harta Bersih', value: formatIdrServer(netAssets) },
            { label: 'Batas Nisab Tahunan', value: formatIdrServer(nisabYearly) },
            { label: 'Status Kewajiban', value: wajib ? 'Wajib Zakat (2,5%)' : 'Belum Mencapai Nisab' },
            {
              label: 'Zakat Maal Tahunan',
              value: formatIdrServer(zakatAmount),
              highlight: true,
            },
          ],
        });

        return {
          zakatType: 'maal',
          netAssets,
          nisabYearly,
          goldPrice,
          wajibZakat: wajib,
          zakatAmount,
          zakatFormatted: formatIdrServer(zakatAmount),
        };
      }

      // Default: profesi
      const monthlyIncome = Math.max(0, Number(args.gross_monthly_income) || 0);
      const monthlyDebt = Math.max(0, Number(args.monthly_debt) || 0);
      const netMonthly = Math.max(0, monthlyIncome - monthlyDebt);
      const wajib = netMonthly >= nisabMonthly;
      const zakatMonthly = wajib ? Math.round(netMonthly * 0.025) : 0;

      cards.push({
        type: 'zakat',
        title: 'Perhitungan Zakat Profesi',
        subtitle: `Nisab bulanan setara 85 gr emas/thn @ ${formatIdrServer(goldPrice)}/gr`,
        rows: [
          { label: 'Penghasilan / Bulan', value: formatIdrServer(monthlyIncome) },
          ...(monthlyDebt > 0
            ? [{ label: 'Pengurang Kebutuhan/Utang', value: formatIdrServer(monthlyDebt) }]
            : []),
          { label: 'Penghasilan Bersih', value: formatIdrServer(netMonthly) },
          { label: 'Nisab Bulanan', value: formatIdrServer(nisabMonthly) },
          { label: 'Status Kewajiban', value: wajib ? 'Wajib Zakat (2,5%)' : 'Belum Mencapai Nisab' },
          {
            label: 'Zakat Profesi / Bulan',
            value: formatIdrServer(zakatMonthly),
            highlight: true,
          },
        ],
      });

      return {
        zakatType: 'profesi',
        monthlyIncome,
        monthlyDebt,
        netMonthly,
        nisabMonthly,
        goldPrice,
        wajibZakat: wajib,
        zakatAmount: zakatMonthly,
        zakatFormatted: formatIdrServer(zakatMonthly),
      };
    }

    if (name === 'get_superapp_insights') {
      const topic = sanitizeStr(args.topic, 32, 'overview').toLowerCase();

      if (topic === 'prayer') {
        cards.push({
          type: 'prayer',
          title: 'Jadwal Shalat Hisab Aktif',
          subtitle: `${ctx.prayerCity} · ${ctx.hijriDate}`,
          rows: [
            { label: 'Waktu Shalat Berikutnya', value: ctx.nextPrayer, highlight: true },
            ...ctx.prayerTimes.map(p => ({ label: p.label, value: p.time })),
          ],
        });
        return {
          city: ctx.prayerCity,
          hijriDate: ctx.hijriDate,
          nextPrayer: ctx.nextPrayer,
          prayerTimes: ctx.prayerTimes,
        };
      }

      if (topic === 'branches') {
        cards.push({
          type: 'branches',
          title: 'Peringkat Cabang & Wilayah Prioritas',
          subtitle: ctx.activeBranchesText,
          rows: ctx.topBranches.map(b => ({
            label: `${b.name} (${b.code})`,
            value: `Skor ${b.score} · ${b.zakatFormatted}`,
            highlight: b.score >= 97,
          })),
        });
        return { topBranches: ctx.topBranches, activeBranchesText: ctx.activeBranchesText };
      }

      if (topic === 'waqf') {
        cards.push({
          type: 'waqf',
          title: 'Ringkasan WakafHub & Aset Produktif',
          subtitle: 'Instrumen CWLS & Aset Wakaf Berkemajuan',
          rows: [
            { label: 'Program Wakaf Uang', value: `${ctx.waqfSummary.programCount} program` },
            { label: 'Dana Wakaf Terhimpun', value: ctx.waqfSummary.collectedFormatted, highlight: true },
            { label: 'Aset Wakaf Produktif', value: `${ctx.waqfSummary.assetCount} aset` },
            { label: 'Valuasi Aset Produktif', value: ctx.waqfSummary.assetValuationFormatted },
          ],
        });
        return { waqfSummary: ctx.waqfSummary };
      }

      if (topic === 'events') {
        cards.push({
          type: 'events',
          title: 'Agenda & Kalender Hijriah Terdekat',
          subtitle: ctx.hijriDate,
          rows: ctx.upcomingEvents.map(ev => ({
            label: `${ev.title} (${ev.location})`,
            value: ev.hijriDate,
          })),
        });
        return { hijriDate: ctx.hijriDate, upcomingEvents: ctx.upcomingEvents };
      }

      if (topic === 'transactions') {
        cards.push({
          type: 'transactions',
          title: 'Transaksi ZISWAF Terbaru',
          subtitle: `Total Nasional: ${ctx.zakatTotalFormatted}`,
          rows: ctx.recentTransactions.map(t => ({
            label: `${t.donor} · ${t.program}`,
            value: t.amountFormatted,
          })),
        });
        return { totalZakat: ctx.zakatTotalFormatted, recentTransactions: ctx.recentTransactions };
      }

      // Default overview
      cards.push({
        type: 'overview',
        title: 'Ringkasan Eksekutif Superapp',
        subtitle: `${ctx.hijriDate} · ${ctx.activeBranchesText}`,
        rows: [
          { label: 'Penghimpunan ZISWAF Nasional', value: ctx.zakatTotalFormatted, highlight: true },
          { label: 'Dana Wakaf Terhimpun', value: ctx.waqfSummary.collectedFormatted },
          { label: 'Valuasi Aset Produktif', value: ctx.waqfSummary.assetValuationFormatted },
          { label: 'Anggota Terdaftar (SIMA)', value: `${ctx.membersCount.toLocaleString('id-ID')} profil` },
          { label: 'Shalat Berikutnya', value: ctx.nextPrayer },
        ],
      });
      return {
        zakatTotalFormatted: ctx.zakatTotalFormatted,
        membersCount: ctx.membersCount,
        activeBranchesText: ctx.activeBranchesText,
        waqfSummary: ctx.waqfSummary,
        nextPrayer: ctx.nextPrayer,
        topBranches: ctx.topBranches.slice(0, 3),
      };
    }

    if (name === 'navigate_to_module') {
      const tab = sanitizeStr(args.tab, 32, 'dashboard');
      if (!VALID_NAV_TABS.has(tab)) {
        return { ok: false, error: `Tab "${tab}" tidak dikenali.` };
      }
      const label = sanitizeStr(args.label, 60) || `Buka ${TAB_LABELS[tab] || tab}`;
      const autoExecute = Boolean(args.auto_open);
      uiActions.push({
        type: tab === 'security' ? 'open_security' : 'navigate',
        label,
        tab,
        autoExecute,
      });
      return { ok: true, tab, label, autoExecuted: autoExecute };
    }

    if (name === 'open_zakat_payment') {
      const rawProgram = sanitizeStr(args.program, 48, 'Zakat Profesi');
      const program = VALID_ZAKAT_PROGRAMS.has(rawProgram) ? rawProgram : 'Zakat Profesi';
      const amount =
        Number.isFinite(Number(args.amount)) && Number(args.amount) > 0
          ? Math.round(Number(args.amount))
          : undefined;
      const label =
        sanitizeStr(args.label, 60) ||
        (amount ? `Bayar ${program} (${formatIdrServer(amount)})` : `Bayar ${program}`);
      const autoExecute = Boolean(args.auto_open);
      uiActions.push({
        type: 'open_payment',
        label,
        program,
        amount,
        autoExecute,
      });
      return { ok: true, program, amount: amount ?? null, label, autoExecuted: autoExecute };
    }

    if (name === 'open_executive_pdf') {
      const label = sanitizeStr(args.label, 60) || 'Ekspor PDF Eksekutif';
      const autoExecute = Boolean(args.auto_open);
      uiActions.push({
        type: 'open_executive_pdf',
        label,
        autoExecute,
      });
      return { ok: true, label, autoExecuted: autoExecute };
    }

    return { ok: false, error: `Tool tidak dikenal: ${name}` };
  }

  app.post('/api/assistant/chat', async (req, res) => {
    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Kunci API Gemini belum dikonfigurasi pada server. Silakan tambahkan GEMINI_API_KEY di Settings > Secrets pada AI Studio agar Asisten Cerdas dapat menjawab.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      message?: unknown;
      thinkingLevel?: unknown;
      useWebSearch?: unknown;
      language?: unknown;
      history?: unknown;
      appContext?: unknown;
    };

    if (typeof body.message !== 'string' || body.message.trim().length < 1) {
      res.status(400).json({
        error: 'Pesan tidak boleh kosong.',
        code: 'INVALID_MESSAGE',
      });
      return;
    }

    const cleanMessage = body.message.trim().slice(0, 2500);
    const thinkingLevel: 'low' | 'medium' | 'high' =
      body.thinkingLevel === 'low' || body.thinkingLevel === 'high'
        ? body.thinkingLevel
        : 'medium';
    const useWebSearch = Boolean(body.useWebSearch);
    const cleanLanguage =
      body.language === 'en' || body.language === 'ar' || body.language === 'id'
        ? body.language
        : 'id';

    const appContext = sanitizeAppContext(body.appContext);

    const sanitizedHistory: HistoryMessage[] = [];
    if (Array.isArray(body.history)) {
      for (const item of body.history.slice(-10)) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as HistoryMessage).role === 'user' || (item as HistoryMessage).role === 'assistant') &&
          typeof (item as HistoryMessage).text === 'string' &&
          (item as HistoryMessage).text.trim().length > 0
        ) {
          sanitizedHistory.push({
            role: (item as HistoryMessage).role,
            text: (item as HistoryMessage).text.trim().slice(0, 1800),
          });
        }
      }
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = buildAssistantSystemInstruction(cleanLanguage, appContext);
    const tools: Array<Record<string, unknown>> = [
      ...ASSISTANT_FUNCTION_TOOLS,
      ...(useWebSearch ? [{ type: 'google_search' }] : []),
    ];

    const inputSteps: Array<Record<string, unknown>> = [
      ...sanitizedHistory.map(turn => ({
        type: turn.role === 'assistant' ? 'model_output' : 'user_input',
        content: [{ type: 'text', text: turn.text }],
      })),
      {
        type: 'user_input',
        content: [{ type: 'text', text: cleanMessage }],
      },
    ];

    const uiActions: AssistantUiAction[] = [];
    const cards: AssistantResultCard[] = [];
    const sourcesByUrl = new Map<string, { url: string; title?: string }>();
    let finalReply = '';

    try {
      for (let round = 0; round < 3; round++) {
        const interaction = await generateWithRetry(
          () =>
            ai.interactions.create({
              model: ASSISTANT_MODEL,
              input: inputSteps as never,
              system_instruction: systemInstruction,
              tools: tools as never,
              generation_config: {
                thinking_level: thinkingLevel,
              },
              store: false,
            }),
          1
        );

        const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;

        // Extract grounded web citations if present
        for (const step of steps) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content as Array<Record<string, unknown>>) {
              if (block.type === 'text' && Array.isArray(block.annotations)) {
                for (const ann of block.annotations as Array<Record<string, unknown>>) {
                  if (ann.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
                    sourcesByUrl.set(ann.url, {
                      url: ann.url,
                      title: typeof ann.title === 'string' ? ann.title : undefined,
                    });
                  }
                }
              }
            }
          }
        }

        const functionCalls = steps.filter(step => step.type === 'function_call');
        if (functionCalls.length === 0) {
          finalReply = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
          break;
        }

        const resultSteps = functionCalls.map(call => {
          const callName = typeof call.name === 'string' ? call.name : '';
          const callArgs =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          const output = executeAssistantTool(callName, callArgs, appContext, uiActions, cards);
          return {
            type: 'function_result',
            call_id: call.id,
            name: callName,
            result: JSON.stringify(output),
          };
        });

        inputSteps.push(...steps, ...resultSteps);

        if (round === 2) {
          finalReply = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
        }
      }

      if (!finalReply && cards.length === 0 && uiActions.length === 0) {
        res.status(502).json({
          error: 'Asisten tidak mengembalikan respons teks. Silakan coba ulangi pertanyaan Anda.',
          code: 'EMPTY_MODEL_RESPONSE',
        });
        return;
      }

      res.json({
        reply: finalReply || 'Berikut hasil dan tindakan cepat sesuai permintaan Anda.',
        model: ASSISTANT_MODEL,
        thinkingLevel,
        usedWebSearch: useWebSearch,
        sources: Array.from(sourcesByUrl.values()).slice(0, 8),
        uiActions,
        cards,
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; code?: number; message?: string };
      const status = errObj?.status ?? errObj?.code;
      const message = errObj?.message || 'Terjadi gangguan pada layanan Asisten Cerdas.';

      console.error('[assistant] Gemini Interactions error:', status, message);

      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        message.toLowerCase().includes('api key')
      ) {
        res.status(502).json({
          error:
            'Kunci API Gemini tidak valid atau permintaan ditolak. Periksa kembali GEMINI_API_KEY di Settings > Secrets pada AI Studio.',
          code: 'API_KEY_INVALID',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            'Batas permintaan Gemini API sementara tercapai (rate limit). Mohon tunggu sebentar lalu coba kirim ulang.',
          code: 'RATE_LIMITED',
        });
        return;
      }

      res.status(502).json({
        error:
          'Layanan AI sedang mengalami kendala jaringan atau server. Silakan coba beberapa saat lagi.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/tarjih-ai/consult', async (req, res) => {
    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Kunci API Gemini belum dikonfigurasi pada server. Silakan tambahkan GEMINI_API_KEY di Settings > Secrets pada AI Studio agar asisten AI Tarjih dapat menjawab.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      question?: unknown;
      category?: unknown;
      language?: unknown;
      history?: unknown;
    };

    if (typeof body.question !== 'string' || body.question.trim().length < 3) {
      res.status(400).json({
        error: 'Pertanyaan konsultasi minimal 3 karakter.',
        code: 'INVALID_QUESTION',
      });
      return;
    }

    const cleanQuestion = body.question.trim().slice(0, 2000);
    const cleanCategory =
      typeof body.category === 'string' && ALLOWED_CATEGORIES.has(body.category)
        ? body.category
        : 'Semua';
    const cleanLanguage =
      body.language === 'en' || body.language === 'ar' || body.language === 'id'
        ? body.language
        : 'id';

    const sanitizedHistory: HistoryMessage[] = [];
    if (Array.isArray(body.history)) {
      for (const item of body.history.slice(-8)) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as HistoryMessage).role === 'user' || (item as HistoryMessage).role === 'assistant') &&
          typeof (item as HistoryMessage).text === 'string' &&
          (item as HistoryMessage).text.trim().length > 0
        ) {
          sanitizedHistory.push({
            role: (item as HistoryMessage).role,
            text: (item as HistoryMessage).text.trim().slice(0, 1500),
          });
        }
      }
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contents = [
      ...sanitizedHistory.map(turn => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user',
        parts: [
          {
            text:
              cleanCategory === 'Semua'
                ? cleanQuestion
                : `[Kategori: ${cleanCategory}]\n${cleanQuestion}`,
          },
        ],
      },
    ];

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(cleanCategory, cleanLanguage),
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                statusHukumSingkat: {
                  type: Type.STRING,
                  description:
                    'Label singkat kesimpulan hukum fikih, misalnya: Wajib, Sunnah Muakkad, Mubah dengan Syarat, Makruh, Haram, atau Perlu Telaah Kontekstual.',
                },
                ringkasanHukum: {
                  type: Type.STRING,
                  description: 'Ringkasan padat 1-2 kalimat mengenai inti jawaban hukum Tarjih.',
                },
                jawabanLengkap: {
                  type: Type.STRING,
                  description:
                    'Uraian komprehensif multi-paragraf mencakup dalil, alasan illat hukum, dan konteks kontemporer secara jelas.',
                },
                dalilRujukan: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Daftar 2-4 dalil Al-Quran, Hadits Maqbulah, atau Qawaid Fiqhiyyah yang relevan.',
                },
                perspektifTarjihHpt: {
                  type: Type.STRING,
                  description:
                    'Penjelasan keterkaitan dengan Manhaj Tarjih (Bayani-Burhani-Irfani), Himpunan Putusan Tarjih (HPT), atau Maqashid Syariah.',
                },
                langkahPraktis: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Daftar 2-4 langkah praktis yang dapat langsung diterapkan umat atau cabang.',
                },
                pertanyaanLanjutan: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Daftar 2-3 saran pertanyaan lanjutan yang relevan untuk diperdalam.',
                },
                catatanKehatiHatian: {
                  type: Type.STRING,
                  description:
                    'Catatan kehati-hatian kelembagaan bahwa fatwa resmi tetap menjadi otoritas Majelis Tarjih dan Tajdid PP Muhammadiyah.',
                },
              },
              required: [
                'statusHukumSingkat',
                'ringkasanHukum',
                'jawabanLengkap',
                'dalilRujukan',
                'perspektifTarjihHpt',
                'langkahPraktis',
                'pertanyaanLanjutan',
                'catatanKehatiHatian',
              ],
            },
          },
        })
      );

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Model Gemini tidak mengembalikan respons teks. Silakan coba ulangi pertanyaan Anda.',
          code: 'EMPTY_MODEL_RESPONSE',
        });
        return;
      }

      let parsed: Partial<TarjihAiStructuredAnswer>;
      try {
        parsed = JSON.parse(rawText) as Partial<TarjihAiStructuredAnswer>;
      } catch {
        parsed = {
          statusHukumSingkat: 'Jawaban Konsultasi Tarjih',
          ringkasanHukum: rawText.slice(0, 180),
          jawabanLengkap: rawText,
        };
      }

      res.json({
        data: sanitizeParsedAnswer(parsed),
        model: GEMINI_MODEL,
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; code?: number; message?: string };
      const status = errObj?.status ?? errObj?.code;
      const message = errObj?.message || 'Terjadi gangguan pada layanan Gemini AI.';

      console.error('[tarjih-ai] Gemini API error:', status, message);

      if (status === 400 || status === 401 || status === 403 || message.toLowerCase().includes('api key')) {
        res.status(502).json({
          error:
            'Kunci API Gemini tidak valid atau ditolak. Periksa kembali GEMINI_API_KEY di Settings > Secrets pada AI Studio.',
          code: 'API_KEY_INVALID',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            'Batas permintaan Gemini API sementara tercapai (rate limit). Mohon tunggu beberapa saat lalu coba kirim ulang.',
          code: 'RATE_LIMITED',
        });
        return;
      }

      res.status(502).json({
        error: 'Layanan AI Gemini sedang mengalami kendala jaringan atau server. Silakan coba kembali.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output tidak ditemukan. Jalankan npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
