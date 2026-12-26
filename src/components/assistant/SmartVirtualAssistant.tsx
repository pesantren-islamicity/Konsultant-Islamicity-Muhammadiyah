import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  Maximize2,
  Minimize2,
  Globe,
  Mic,
  MicOff,
  Copy,
  Check,
  Volume2,
  Square,
  ExternalLink,
  ArrowUpRight,
  Calculator,
  Compass,
  FileText,
  ShieldCheck,
  CreditCard,
  Loader2,
  AlertCircle,
  BookOpen,
  Building2,
  Clock,
  Landmark,
  Calendar,
  TrendingUp
} from 'lucide-react';
import { Language } from '../../types';

export interface AssistantUiAction {
  type: 'navigate' | 'open_payment' | 'open_executive_pdf' | 'open_security';
  label: string;
  tab?: string;
  program?: string;
  amount?: number;
  autoExecute?: boolean;
}

export interface AssistantResultCard {
  type: 'zakat' | 'prayer' | 'overview' | 'branches' | 'waqf' | 'events' | 'transactions';
  title: string;
  subtitle?: string;
  rows: Array<{ label: string; value: string; highlight?: boolean }>;
}

export interface AssistantSource {
  url: string;
  title?: string;
}

export interface AssistantAppContext {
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

type ThinkingMode = 'low' | 'medium' | 'high';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  thinkingLevel?: ThinkingMode;
  usedWebSearch?: boolean;
  sources?: AssistantSource[];
  uiActions?: AssistantUiAction[];
  cards?: AssistantResultCard[];
  autoExecutedLabels?: string[];
  error?: boolean;
  failedPrompt?: string;
}

interface SmartVirtualAssistantProps {
  language: Language;
  appContext: AssistantAppContext;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onExecuteAction: (action: AssistantUiAction) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const STORAGE_KEY = 'mhd_va_messages_v1';
const MAX_STORED_MESSAGES = 40;
const MAX_INPUT_LENGTH = 2500;

const UI_COPY: Record<
  Language,
  {
    launcher: string;
    title: string;
    subtitle: string;
    newChat: string;
    expand: string;
    shrink: string;
    close: string;
    modeLabel: string;
    modes: Record<ThinkingMode, string>;
    webSearch: string;
    webSearchHint: string;
    placeholder: string;
    send: string;
    thinking: string;
    thinkingSearch: string;
    emptyHeading: string;
    emptySub: string;
    copy: string;
    copied: string;
    readAloud: string;
    stopReading: string;
    sourcesLabel: string;
    actionsLabel: string;
    autoDoneLabel: string;
    retry: string;
    voiceStart: string;
    voiceStop: string;
    voiceLang: string;
    prompts: Array<{ label: string; text: string }>;
  }
> = {
  id: {
    launcher: 'Asisten AI',
    title: 'Asisten Cerdas Islamicity',
    subtitle: 'Navigasi · Kalkulator Zakat · SDGs & Tarjih',
    newChat: 'Percakapan Baru',
    expand: 'Perlebar panel',
    shrink: 'Ringkas panel',
    close: 'Tutup asisten',
    modeLabel: 'Kedalaman',
    modes: {
      low: 'Cepat',
      medium: 'Seimbang',
      high: 'Mendalam',
    },
    webSearch: 'Riset Web',
    webSearchHint: 'Aktifkan penelusuran sumber web terbaru',
    placeholder: 'Tanya zakat, jadwal shalat, SDGs cabang, Tarjih, atau perintah navigasi...',
    send: 'Kirim',
    thinking: 'Menyusun jawaban dan memeriksa data Superapp...',
    thinkingSearch: 'Menelusuri sumber web & memeriksa data Superapp...',
    emptyHeading: 'Ada yang bisa saya bantu hari ini?',
    emptySub:
      'Hitung zakat secara otomatis, tinjau kinerja cabang & SDGs, cek jadwal shalat hisab, pelajari fatwa Tarjih, atau jalankan fitur langsung.',
    copy: 'Salin',
    copied: 'Tersalin',
    readAloud: 'Bacakan',
    stopReading: 'Hentikan',
    sourcesLabel: 'Sumber Web Terverifikasi',
    actionsLabel: 'Tindakan Cepat',
    autoDoneLabel: 'Dijalankan otomatis',
    retry: 'Coba lagi',
    voiceStart: 'Input suara',
    voiceStop: 'Hentikan rekam suara',
    voiceLang: 'id-ID',
    prompts: [
      {
        label: 'Kalkulator Zakat Profesi',
        text: 'Hitung zakat profesi saya dengan gaji bersih 15 juta per bulan dan siapkan tombol pembayarannya.',
      },
      {
        label: 'Ringkasan Superapp & Cabang',
        text: 'Tampilkan ringkasan eksekutif Superapp, penghimpunan zakat nasional, dan peringkat cabang terbaik.',
      },
      {
        label: 'Jadwal Shalat & Agenda',
        text: 'Tampilkan jadwal shalat hari ini dan agenda Hijriah terdekat di kalender Muhammadiyah.',
      },
      {
        label: 'Strategi Wakaf Produktif',
        text: 'Ringkas capaian WakafHub saat ini dan sarankan strategi pengembangan wakaf produktif berkelanjutan.',
      },
      {
        label: 'Ekspor PDF Eksekutif',
        text: 'Buka jendela ekspor laporan ringkasan eksekutif PDF bertanda tangan digital ketua.',
      },
      {
        label: 'Konsultasi Manhaj Tarjih',
        text: 'Jelaskan secara ringkas prinsip Hisab Hakiki Wujudul Hilal dan metode Bayani-Burhani-Irfani Muhammadiyah.',
      },
    ],
  },
  en: {
    launcher: 'AI Assistant',
    title: 'Islamicity Smart Assistant',
    subtitle: 'Navigation · Zakat Calculator · SDGs & Tarjih',
    newChat: 'New Chat',
    expand: 'Expand panel',
    shrink: 'Collapse panel',
    close: 'Close assistant',
    modeLabel: 'Depth',
    modes: {
      low: 'Fast',
      medium: 'Balanced',
      high: 'Deep',
    },
    webSearch: 'Web Research',
    webSearchHint: 'Ground answers with latest web sources',
    placeholder: 'Ask about zakat, prayer times, branch SDGs, Tarjih, or navigate...',
    send: 'Send',
    thinking: 'Preparing response and checking Superapp data...',
    thinkingSearch: 'Searching web sources & checking Superapp data...',
    emptyHeading: 'How can I assist you today?',
    emptySub:
      'Calculate zakat accurately, review branch & SDG analytics, check prayer times, explore Tarjih rulings, or open modules directly.',
    copy: 'Copy',
    copied: 'Copied',
    readAloud: 'Read aloud',
    stopReading: 'Stop',
    sourcesLabel: 'Verified Web Sources',
    actionsLabel: 'Quick Actions',
    autoDoneLabel: 'Executed automatically',
    retry: 'Retry',
    voiceStart: 'Voice input',
    voiceStop: 'Stop voice input',
    voiceLang: 'en-US',
    prompts: [
      {
        label: 'Income Zakat Calculator',
        text: 'Calculate my monthly income zakat for a net salary of IDR 15 million and prepare the payment shortcut.',
      },
      {
        label: 'Superapp & Branch Summary',
        text: 'Show the executive overview, total zakat collected, and top-performing branches.',
      },
      {
        label: 'Prayer Times & Calendar',
        text: 'Show today’s prayer schedule and upcoming Islamic calendar events.',
      },
      {
        label: 'Productive Waqf Overview',
        text: 'Summarize current WakafHub metrics and suggest sustainable productive waqf strategies.',
      },
      {
        label: 'Export Executive PDF',
        text: 'Open the executive summary PDF export with chairman digital signature.',
      },
      {
        label: 'Tarjih Methodology',
        text: 'Briefly explain Muhammadiyah’s Bayani-Burhani-Irfani approach and astronomical prayer calculation.',
      },
    ],
  },
  ar: {
    launcher: 'المساعد الذكي',
    title: 'المساعد الذكي للجمعية',
    subtitle: 'التنقل · حاسبة الزكاة · التنمية المستدامة والترجيح',
    newChat: 'محادثة جديدة',
    expand: 'توسيع اللوحة',
    shrink: 'تصغير اللوحة',
    close: 'إغلاق المساعد',
    modeLabel: 'العمق',
    modes: {
      low: 'سريع',
      medium: 'متوازن',
      high: 'معمّق',
    },
    webSearch: 'بحث الويب',
    webSearchHint: 'توثيق الإجابات بمصادر الويب الحديثة',
    placeholder: 'اسأل عن الزكاة، مواقيت الصلاة، أداء الفروع، فقه الترجيح، أو التنقل...',
    send: 'إرسال',
    thinking: 'جارٍ إعداد الإجابة ومراجعة بيانات التطبيق...',
    thinkingSearch: 'جارٍ البحث في الويب ومراجعة بيانات التطبيق...',
    emptyHeading: 'كيف يمكنني مساعدتك اليوم؟',
    emptySub:
      'احسب الزكاة بدقة، راجع مؤشرات الفروع والتنمية المستدامة، اطّلع على مواقيت الصلاة، واستكشف منهج الترجيح أو افتح الوحدات مباشرة.',
    copy: 'نسخ',
    copied: 'تم النسخ',
    readAloud: 'قراءة',
    stopReading: 'إيقاف',
    sourcesLabel: 'مصادر الويب الموثقة',
    actionsLabel: 'إجراءات سريعة',
    autoDoneLabel: 'تم التنفيذ تلقائيًا',
    retry: 'إعادة المحاولة',
    voiceStart: 'إدخال صوتي',
    voiceStop: 'إيقاف التسجيل الصوتي',
    voiceLang: 'ar-SA',
    prompts: [
      {
        label: 'حساب زكاة الدخل',
        text: 'احسب زكاة راتبي الشهري الصافي البالغ 15 مليون روبية وجهّز زر الدفع.',
      },
      {
        label: 'ملخص الأداء والفروع',
        text: 'اعرض الملخص التنفيذي للتطبيق وإجمالي الزكاة وأفضل الفروع أداءً.',
      },
      {
        label: 'مواقيت الصلاة والأحداث',
        text: 'اعرض مواقيت الصلاة اليوم وأقرب المناسبات في التقويم الهجري.',
      },
      {
        label: 'ملخص الوقف الإنتاجي',
        text: 'لخّص مؤشرات الوقف الحالية واقترح استراتيجيات لتطوير الوقف الإنتاجي المستدام.',
      },
      {
        label: 'تصدير تقرير PDF التنفيذي',
        text: 'افتح نافذة تصدير الملخص التنفيذي بصيغة PDF مع التوقيع الرقمي.',
      },
      {
        label: 'منهج الترجيح',
        text: 'اشرح باختصار منهج البياني والبرهاني والعرفاني لدى الجمعية المحمدية.',
      },
    ],
  },
};

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${partIdx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-emerald-800 dark:text-emerald-300 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${partIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedAssistantText({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const nodes: React.ReactNode[] = [];
    let bulletBuffer: string[] = [];
    let orderedBuffer: string[] = [];
    let blockIdx = 0;

    const flushBullets = () => {
      if (bulletBuffer.length === 0) return;
      nodes.push(
        <ul key={`ul-${blockIdx++}`} className="list-disc ps-5 space-y-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
          {bulletBuffer.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `ul-${blockIdx}-${idx}`)}</li>
          ))}
        </ul>
      );
      bulletBuffer = [];
    };

    const flushOrdered = () => {
      if (orderedBuffer.length === 0) return;
      nodes.push(
        <ol key={`ol-${blockIdx++}`} className="list-decimal ps-5 space-y-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
          {orderedBuffer.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `ol-${blockIdx}-${idx}`)}</li>
          ))}
        </ol>
      );
      orderedBuffer = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushBullets();
        flushOrdered();
        continue;
      }

      const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
      if (headingMatch) {
        flushBullets();
        flushOrdered();
        nodes.push(
          <h4
            key={`h-${blockIdx++}`}
            className="text-[13px] font-semibold text-slate-900 dark:text-white pt-1"
          >
            {renderInlineMarkdown(headingMatch[2], `h-${blockIdx}`)}
          </h4>
        );
        continue;
      }

      const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
      if (bulletMatch) {
        flushOrdered();
        bulletBuffer.push(bulletMatch[1]);
        continue;
      }

      const orderedMatch = /^\d+[.)]\s+(.*)$/.exec(line);
      if (orderedMatch) {
        flushBullets();
        orderedBuffer.push(orderedMatch[1]);
        continue;
      }

      flushBullets();
      flushOrdered();
      nodes.push(
        <p key={`p-${blockIdx++}`} className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
          {renderInlineMarkdown(line, `p-${blockIdx}`)}
        </p>
      );
    }

    flushBullets();
    flushOrdered();
    return nodes;
  }, [text]);

  return <div className="space-y-2">{blocks}</div>;
}

function getCardIcon(type: AssistantResultCard['type']) {
  switch (type) {
    case 'zakat':
      return Calculator;
    case 'prayer':
      return Clock;
    case 'overview':
      return TrendingUp;
    case 'branches':
      return Building2;
    case 'waqf':
      return Landmark;
    case 'events':
      return Calendar;
    case 'transactions':
      return BookOpen;
    default:
      return Sparkles;
  }
}

function getActionIcon(type: AssistantUiAction['type']) {
  switch (type) {
    case 'open_payment':
      return CreditCard;
    case 'open_executive_pdf':
      return FileText;
    case 'open_security':
      return ShieldCheck;
    case 'navigate':
    default:
      return Compass;
  }
}

function formatMessageTime(date = new Date()): string {
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function loadSavedMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is ChatMessage =>
          m &&
          typeof m === 'object' &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string'
      )
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

export const SmartVirtualAssistant: React.FC<SmartVirtualAssistantProps> = ({
  language,
  appContext,
  isOpen,
  onOpenChange,
  onExecuteAction,
}) => {
  const copy = UI_COPY[language] || UI_COPY.id;

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedMessages());
  const [inputValue, setInputValue] = useState<string>('');
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>('medium');
  const [useWebSearch, setUseWebSearch] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const supportsSpeechRecognition = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  const supportsSpeechSynthesis = useMemo(() => {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)));
    } catch {
      // Ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        inputRef.current?.focus();
      }, 120);
    }
  }, [isOpen, messages.length, isLoading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleResetChat = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setMessages([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    inputRef.current?.focus();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId(curr => (curr === id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleToggleSpeak = (id: string, text: string) => {
    if (!supportsSpeechSynthesis) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*#`]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = copy.voiceLang;
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoiceInput = () => {
    if (!supportsSpeechRecognition) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.lang = copy.voiceLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = event => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInputValue(prev => (prev ? `${prev} ${transcript}` : transcript).slice(0, MAX_INPUT_LENGTH));
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim().slice(0, MAX_INPUT_LENGTH);
      if (!text || isLoading) return;

      const userMsg: ChatMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        text,
        timestamp: formatMessageTime(),
      };

      const historyPayload = messages
        .filter(m => !m.error && m.text.trim().length > 0)
        .slice(-10)
        .map(m => ({ role: m.role, text: m.text }));

      setMessages(prev => [...prev, userMsg]);
      setInputValue('');
      setIsLoading(true);

      try {
        const response = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            thinkingLevel: thinkingMode,
            useWebSearch,
            language,
            history: historyPayload,
            appContext,
          }),
        });

        let data: Record<string, unknown> = {};
        try {
          data = (await response.json()) as Record<string, unknown>;
        } catch {
          data = {};
        }

        if (!response.ok) {
          const errMessage =
            typeof data.error === 'string' && data.error.trim().length > 0
              ? data.error
              : `Gagal memproses permintaan (HTTP ${response.status}).`;
          throw new Error(errMessage);
        }

        const uiActions = Array.isArray(data.uiActions)
          ? (data.uiActions as AssistantUiAction[])
          : [];
        const cards = Array.isArray(data.cards)
          ? (data.cards as AssistantResultCard[])
          : [];
        const sources = Array.isArray(data.sources)
          ? (data.sources as AssistantSource[])
          : [];
        const autoExecutedLabels: string[] = [];

        for (const action of uiActions) {
          if (action.autoExecute) {
            onExecuteAction(action);
            autoExecutedLabels.push(action.label);
          }
        }

        const assistantMsg: ChatMessage = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          text:
            typeof data.reply === 'string' && data.reply.trim().length > 0
              ? data.reply
              : 'Permintaan Anda telah diproses.',
          timestamp: formatMessageTime(),
          thinkingLevel:
            data.thinkingLevel === 'low' ||
            data.thinkingLevel === 'medium' ||
            data.thinkingLevel === 'high'
              ? data.thinkingLevel
              : thinkingMode,
          usedWebSearch: Boolean(data.usedWebSearch),
          sources,
          uiActions,
          cards,
          autoExecutedLabels,
        };

        setMessages(prev => [...prev, assistantMsg]);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Koneksi ke Asisten Cerdas terputus. Silakan coba kembali.';
        setMessages(prev => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: message,
            timestamp: formatMessageTime(),
            error: true,
            failedPrompt: text,
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [appContext, isLoading, language, messages, onExecuteAction, thinkingMode, useWebSearch]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label={copy.title}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-xs font-semibold shadow-lg shadow-emerald-900/20 border border-emerald-600/60 transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>{copy.launcher}</span>
      </button>
    );
  }

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-slate-950/40 sm:bg-slate-950/15 backdrop-blur-[1px] transition-opacity"
      />

      {/* Slide-over Workspace Drawer */}
      <aside
        role="dialog"
        aria-label={copy.title}
        className={`fixed inset-y-0 right-0 z-50 flex flex-col bg-white dark:bg-slate-900 border-s border-slate-200 dark:border-slate-800 shadow-2xl transition-all duration-200 w-full ${
          isExpanded ? 'sm:w-[760px]' : 'sm:w-[440px]'
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {copy.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {copy.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              title={copy.newChat}
              aria-label={copy.newChat}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copy.newChat}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(prev => !prev)}
              title={isExpanded ? copy.shrink : copy.expand}
              aria-label={isExpanded ? copy.shrink : copy.expand}
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              title={copy.close}
              aria-label={copy.close}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode & Search Toolbar */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {copy.modeLabel}
            </span>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80">
              {(['low', 'medium', 'high'] as ThinkingMode[]).map(mode => {
                const active = thinkingMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setThinkingMode(mode)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {copy.modes[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setUseWebSearch(prev => !prev)}
            title={copy.webSearchHint}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              useWebSearch
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{copy.webSearch}</span>
          </button>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-center py-4 space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {copy.emptyHeading}
                </h3>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {copy.emptySub}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {copy.prompts.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void sendMessage(item.text)}
                    className="group text-start p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300">
                        {item.label}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {item.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map(msg => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-1">
                    <div className="max-w-[88%] px-3.5 py-2.5 rounded-2xl rounded-ee-sm bg-emerald-700 text-white text-[13px] leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-slate-400 tabular-nums px-1">
                      {msg.timestamp}
                    </span>
                  </div>
                );
              }

              if (msg.error) {
                return (
                  <div
                    key={msg.id}
                    className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 space-y-2.5"
                  >
                    <div className="flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                    {msg.failedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(msg.failedPrompt!)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{copy.retry}</span>
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col items-start gap-2">
                  <div className="w-full p-3.5 rounded-2xl rounded-es-sm border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                    <FormattedAssistantText text={msg.text} />

                    {/* Structured Result Cards */}
                    {msg.cards && msg.cards.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        {msg.cards.map((card, cIdx) => {
                          const CardIcon = getCardIcon(card.type);
                          return (
                            <div
                              key={cIdx}
                              className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden"
                            >
                              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                                <CardIcon className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {card.title}
                                  </div>
                                  {card.subtitle && (
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {card.subtitle}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {card.rows.map((row, rIdx) => (
                                  <div
                                    key={rIdx}
                                    className={`px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] ${
                                      row.highlight
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-semibold text-emerald-900 dark:text-emerald-200'
                                        : 'text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    <span className="text-slate-500 dark:text-slate-400 min-w-0 truncate">
                                      {row.label}
                                    </span>
                                    <span className="font-mono tabular-nums text-end shrink-0">
                                      {row.value}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Quick UI Action Buttons */}
                    {msg.uiActions && msg.uiActions.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {copy.actionsLabel}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.uiActions.map((action, aIdx) => {
                            const ActionIcon = getActionIcon(action.type);
                            const wasAutoDone = Boolean(msg.autoExecutedLabels?.includes(action.label));
                            return (
                              <button
                                key={aIdx}
                                type="button"
                                onClick={() => onExecuteAction(action)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  wasAutoDone
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                }`}
                              >
                                {wasAutoDone ? (
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{action.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        {msg.autoExecutedLabels && msg.autoExecutedLabels.length > 0 && (
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                            {copy.autoDoneLabel}: {msg.autoExecutedLabels.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Grounded Web Sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {copy.sourcesLabel}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src, sIdx) => (
                            <a
                              key={sIdx}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] text-slate-600 dark:text-slate-300 hover:border-emerald-400 dark:hover:border-emerald-600 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors max-w-full"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[200px]">
                                {src.title || getHostname(src.url)}
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quiet Footer Metadata & Message Tools */}
                  <div className="w-full px-1 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="tabular-nums truncate">
                      {msg.timestamp}
                      {msg.thinkingLevel ? ` · ${copy.modes[msg.thinkingLevel]}` : ''}
                      {msg.usedWebSearch ? ` · ${copy.webSearch}` : ''}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-700 dark:text-emerald-400">{copy.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{copy.copy}</span>
                          </>
                        )}
                      </button>

                      {supportsSpeechSynthesis && (
                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {speakingId === msg.id ? (
                            <>
                              <Square className="w-2.5 h-2.5 fill-current text-emerald-600 dark:text-emerald-400" />
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {copy.stopReading}
                              </span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>{copy.readAloud}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {isLoading && (
            <div className="p-3.5 rounded-2xl rounded-es-sm border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>{useWebSearch ? copy.thinkingSearch : copy.thinking}</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-end gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 focus-within:border-emerald-600 dark:focus-within:border-emerald-500 transition-colors">
            <textarea
              ref={inputRef}
              rows={2}
              value={inputValue}
              maxLength={MAX_INPUT_LENGTH}
              onChange={e => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={copy.placeholder}
              disabled={isLoading}
              className="flex-1 bg-transparent resize-none text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed max-h-32"
            />
            <div className="flex items-center gap-1 shrink-0">
              {supportsSpeechRecognition && (
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  title={isListening ? copy.voiceStop : copy.voiceStart}
                  aria-label={isListening ? copy.voiceStop : copy.voiceStart}
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors shrink-0 cursor-pointer ${
                    isListening
                      ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => void sendMessage(inputValue)}
                disabled={isLoading || inputValue.trim().length === 0}
                aria-label={copy.send}
                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copy.send}</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
