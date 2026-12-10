import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  BookOpen,
  Scale,
  CheckCircle2,
  Copy,
  Check,
  BookmarkPlus,
  BookmarkCheck,
  RotateCcw,
  AlertTriangle,
  Loader2,
  ArrowRight,
  ScrollText,
  Compass
} from 'lucide-react';
import { ConsultationQuestion, Language } from '../../types';

export interface TarjihAiStructuredResponse {
  statusHukumSingkat: string;
  ringkasanHukum: string;
  jawabanLengkap: string;
  dalilRujukan: string[];
  perspektifTarjihHpt: string;
  langkahPraktis: string[];
  pertanyaanLanjutan: string[];
  catatanKehatiHatian: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  category: string;
  timestamp: string;
  text: string;
  structured?: TarjihAiStructuredResponse;
  savedToArchive?: boolean;
}

interface TarjihAiAssistantProps {
  language: Language;
  onSaveToArchive?: (consultation: ConsultationQuestion) => void;
  compactHeader?: boolean;
}

const TARJIH_CATEGORIES = [
  'Semua',
  'Muamalah & Keuangan Syariah',
  'Ibadah Praktis',
  'Hukum Kontemporer & Bioetika',
  'Zakat & Wakaf',
  'Keluarga Sakinah & Munakahat',
  'Hisab & Astronomi Islam',
] as const;

const PRESET_QUESTIONS: Array<{ label: string; category: string; question: string }> = [
  {
    label: 'Kripto & Blockchain Syariah',
    category: 'Muamalah & Keuangan Syariah',
    question:
      'Bagaimana pandangan Manhaj Tarjih terhadap hukum investasi aset kripto, token utilitas, dan transaksi berbasis blockchain di era keuangan digital?',
  },
  {
    label: 'PayLater & QRIS',
    category: 'Muamalah & Keuangan Syariah',
    question:
      'Apa hukum menggunakan fitur PayLater pada marketplace serta bagaimana adab transaksi QRIS menurut kaidah fikih muamalah Muhammadiyah?',
  },
  {
    label: 'Bioetika & Medis Modern',
    category: 'Hukum Kontemporer & Bioetika',
    question:
      'Bagaimana prinsip Tarjih dalam menyikapi isu bioetika medis modern seperti vaksinasi berbahan khusus, donor organ, dan terapi sel punca?',
  },
  {
    label: 'KHGT & Wujudul Hilal',
    category: 'Hisab & Astronomi Islam',
    question:
      'Apa perbedaan metodologis dan urgensi Kalender Hijriah Global Tunggal (KHGT) Muhammadiyah dibandingkan kriteria Wujudul Hilal lokal?',
  },
  {
    label: 'Zakat Saham & Profesi',
    category: 'Zakat & Wakaf',
    question:
      'Bagaimana ketentuan perhitungan zakat penghasilan profesi dan zakat portofolio saham atau reksa dana syariah menurut Himpunan Putusan Tarjih?',
  },
  {
    label: 'Wakaf Hijau & Masjid',
    category: 'Zakat & Wakaf',
    question:
      'Apakah dana wakaf uang produktif dapat dikelola untuk pemasangan panel surya (green infrastructure) di masjid dan pesantren Muhammadiyah?',
  },
];

function mapCategoryToConsultation(
  aiCategory: string
): ConsultationQuestion['category'] {
  switch (aiCategory) {
    case 'Ibadah Praktis':
    case 'Hisab & Astronomi Islam':
      return 'Ibadah';
    case 'Muamalah & Keuangan Syariah':
      return 'Muamalah';
    case 'Keluarga Sakinah & Munakahat':
      return 'Keluarga Sakinah';
    case 'Zakat & Wakaf':
      return 'Zakat & Wakaf';
    default:
      return 'Hukum Kontemporer';
  }
}

export const TarjihAiAssistant: React.FC<TarjihAiAssistantProps> = ({
  language,
  onSaveToArchive,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [questionInput, setQuestionInput] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    lastQuestion: string;
    lastCategory: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length > 0) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, isLoading]);

  const submitConsultation = async (rawQuestion: string, overrideCategory?: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    const effectiveCategory = overrideCategory || selectedCategory;
    const nowTime = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      category: effectiveCategory,
      timestamp: nowTime,
      text: trimmed,
    };

    const historyPayload = messages.slice(-8).map(m => ({
      role: m.role,
      text:
        m.role === 'assistant' && m.structured
          ? `${m.structured.statusHukumSingkat}: ${m.structured.ringkasanHukum}\n${m.structured.jawabanLengkap}`
          : m.text,
    }));

    setMessages(prev => [...prev, userMsg]);
    setQuestionInput('');
    setErrorState(null);
    setIsLoading(true);

    try {
      const res = await fetch('/api/tarjih-ai/consult', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question: trimmed,
          category: effectiveCategory,
          language,
          history: historyPayload,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        data?: TarjihAiStructuredResponse;
        error?: string;
      };

      if (!res.ok || !payload.data) {
        throw new Error(
          payload.error ||
            `Permintaan gagal diproses (kode ${res.status}). Silakan coba beberapa saat lagi.`
        );
      }

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        category: effectiveCategory,
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        text: payload.data.jawabanLengkap,
        structured: payload.data,
        savedToArchive: false,
      };

      setMessages(prev => [...prev, aiMsg]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke layanan Asisten AI Tarjih. Pastikan server aktif.';
      setErrorState({
        message: msg,
        lastQuestion: trimmed,
        lastCategory: effectiveCategory,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitConsultation(questionInput);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitConsultation(questionInput);
    }
  };

  const handleCopyAnswer = async (msg: ChatMessage) => {
    if (!msg.structured) return;
    const s = msg.structured;
    const formatted = [
      `[${s.statusHukumSingkat}]`,
      `Ringkasan: ${s.ringkasanHukum}`,
      '',
      s.jawabanLengkap,
      '',
      `Landasan Dalil:\n${s.dalilRujukan.map(d => `- ${d}`).join('\n')}`,
      '',
      `Perspektif Manhaj Tarjih & HPT:\n${s.perspektifTarjihHpt}`,
      '',
      `Langkah Praktis:\n${s.langkahPraktis.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
      '',
      `Catatan: ${s.catatanKehatiHatian}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(prev => (prev === msg.id ? null : prev)), 2500);
    } catch {
      // Clipboard blocked silently
    }
  };

  const handleSaveArchive = (msgIndex: number) => {
    if (!onSaveToArchive) return;
    const aiMsg = messages[msgIndex];
    if (!aiMsg || aiMsg.role !== 'assistant' || !aiMsg.structured || aiMsg.savedToArchive) return;

    // Find preceding user question
    let questionText = 'Pertanyaan Konsultasi Fiqih Kontemporer';
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        questionText = messages[i].text;
        break;
      }
    }

    const s = aiMsg.structured;
    const newEntry: ConsultationQuestion = {
      id: `cst-ai-${Date.now()}`,
      authorName: 'Konsultasi Instan Warga',
      authorBranch: 'Portal Asisten AI Tarjih',
      question: questionText,
      category: mapCategoryToConsultation(aiMsg.category),
      date: new Date().toISOString().slice(0, 10),
      status: 'answered',
      answer: {
        consultantName: 'Asisten Riset AI Tarjih (Gemini)',
        consultantTitle: `Rujukan Manhaj Tarjih & HPT · ${s.statusHukumSingkat}`,
        answerText: `${s.ringkasanHukum}\n\n${s.jawabanLengkap}`,
        hptDalil:
          s.dalilRujukan.length > 0
            ? `${s.dalilRujukan.join(' | ')} — ${s.perspektifTarjihHpt}`
            : s.perspektifTarjihHpt,
        dateAnswered: new Date().toISOString().slice(0, 10),
      },
    };

    onSaveToArchive(newEntry);
    setMessages(prev =>
      prev.map((m, idx) => (idx === msgIndex ? { ...m, savedToArchive: true } : m))
    );
  };

  const handleResetSession = () => {
    setMessages([]);
    setErrorState(null);
    setQuestionInput('');
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
      {/* Top Bar */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-950 via-emerald-900 to-slate-900 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Asisten AI Fiqih Kontemporer & Fatwa Tarjih</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">
              Konsultasi Instan Berbasis Manhaj Tarjih Muhammadiyah
            </h3>
            <p className="text-xs text-emerald-100/90 max-w-2xl leading-relaxed">
              Ditenagai Gemini dengan pendekatan <em>Bayani, Burhani, Irfani</em> serta kerangka Himpunan Putusan Tarjih (HPT) dan Maqashid Syariah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              aria-label="Pilih kategori topik fiqih"
              className="px-3 py-2 text-xs font-semibold bg-emerald-950/70 border border-emerald-700/70 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
            >
              {TARJIH_CATEGORIES.map(cat => (
                <option key={cat} value={cat} className="bg-slate-900 text-white">
                  Topik: {cat}
                </option>
              ))}
            </select>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetSession}
                className="px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Topik Baru</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Conversation Body */}
      <div className="p-5 sm:p-6 space-y-6 bg-slate-50/50 dark:bg-slate-950/40">
        {/* Empty State / Quick Start Prompts */}
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Topik Fiqih Kontemporer Populer
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Pilih salah satu pertanyaan pemantik di bawah atau ketik persoalan syariah Anda sendiri.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {PRESET_QUESTIONS.map(preset => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setSelectedCategory(preset.category);
                    submitConsultation(preset.question, preset.category);
                  }}
                  className="text-left p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 transition-all group shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <span>{preset.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2 leading-relaxed">
                    {preset.question}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages Thread */}
        {messages.length > 0 && (
          <div className="space-y-5 max-h-[620px] overflow-y-auto pr-1">
            {messages.map((msg, idx) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-2xl bg-emerald-800 text-white rounded-2xl rounded-tr-xs px-4 py-3 shadow-xs space-y-1">
                      <div className="flex items-center justify-between gap-4 text-[10px] text-emerald-200">
                        <span className="font-semibold">{msg.category}</span>
                        <span className="font-mono tabular-nums">{msg.timestamp}</span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                );
              }

              const s = msg.structured;
              return (
                <div
                  key={msg.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4"
                >
                  {/* Structured Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Scale className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Telaah Fikih Tarjih Muhammadiyah
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {msg.timestamp} · {msg.category}
                        </div>
                      </div>
                      {s?.statusHukumSingkat && (
                        <span className="ml-0 sm:ml-2 px-2.5 py-0.5 text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-md">
                          {s.statusHukumSingkat}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyAnswer(msg)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>

                      {onSaveToArchive && (
                        <button
                          type="button"
                          disabled={msg.savedToArchive}
                          onClick={() => handleSaveArchive(idx)}
                          className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                            msg.savedToArchive
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 cursor-default'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          }`}
                        >
                          {msg.savedToArchive ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              <span>Tersimpan di Arsip</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              <span>Simpan ke Arsip</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {s ? (
                    <div className="space-y-4">
                      {/* Executive Summary */}
                      <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border-l-4 border-emerald-600 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                        {s.ringkasanHukum}
                      </div>

                      {/* Detailed Analysis */}
                      <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {s.jawabanLengkap
                          .split(/\n{2,}/)
                          .filter(Boolean)
                          .map((paragraph, pIdx) => (
                            <p key={pIdx} className="whitespace-pre-line">
                              {paragraph}
                            </p>
                          ))}
                      </div>

                      {/* Dalil & Tarjih HPT */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                        {s.dalilRujukan.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Landasan Dalil & Kaidah Fikih</span>
                            </div>
                            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                              {s.dalilRujukan.map((dalil, dIdx) => (
                                <li key={dIdx}>{dalil}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            <Compass className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Perspektif Manhaj Tarjih & HPT</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {s.perspektifTarjihHpt}
                          </p>
                        </div>
                      </div>

                      {/* Practical Steps */}
                      {s.langkahPraktis.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Langkah Praktis Penerapan</span>
                          </div>
                          <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4 leading-relaxed">
                            {s.langkahPraktis.map((step, sIdx) => (
                              <li key={sIdx}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Follow-up Suggestions */}
                      {s.pertanyaanLanjutan.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Pertanyaan Lanjutan:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {s.pertanyaanLanjutan.map((followUp, fIdx) => (
                              <button
                                key={fIdx}
                                type="button"
                                disabled={isLoading}
                                onClick={() => submitConsultation(followUp, msg.category)}
                                className="text-left px-3 py-1.5 text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {followUp}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Institutional Disclaimer */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <ScrollText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                        <span>{s.catatanKehatiHatian}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {msg.text}
                    </p>
                  )}
                </div>
              );
            })}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                <span>
                  Sedang menelaah dalil Al-Qur'an, Hadits Maqbulah, dan rujukan Manhaj Tarjih...
                </span>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>
        )}

        {/* Loading indicator when first prompt submitted before messages rendered (edge safety) */}
        {messages.length === 0 && isLoading && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
            <span>Menyiapkan telaah fikih kontemporer...</span>
          </div>
        )}

        {/* Honest Error Banner */}
        {errorState && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="space-y-0.5">
                <div className="font-bold">Konsultasi AI Belum Dapat Diproses</div>
                <p>{errorState.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                submitConsultation(errorState.lastQuestion, errorState.lastCategory)
              }
              className="px-3.5 py-1.5 text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Composer Form */}
        <form onSubmit={handleFormSubmit} className="space-y-2.5">
          <div className="relative bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus-within:ring-2 focus-within:ring-emerald-600 focus-within:border-emerald-600 transition-all shadow-2xs">
            <textarea
              rows={2}
              maxLength={2000}
              value={questionInput}
              onChange={e => setQuestionInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              placeholder="Ajukan pertanyaan konsultasi fikih kontemporer, muamalah digital, ibadah, atau fatwa Tarjih..."
              className="w-full px-4 pt-3 pb-12 text-xs sm:text-sm bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
            />
            <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {questionInput.length}/2000 · Tekan Enter untuk kirim
              </span>
              <button
                type="submit"
                disabled={isLoading || questionInput.trim().length < 3}
                className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menelaah...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Tanya Tarjih AI</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
