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
    });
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
