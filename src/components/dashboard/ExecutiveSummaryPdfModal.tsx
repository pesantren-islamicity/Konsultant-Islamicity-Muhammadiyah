import React, { useState, useMemo } from 'react';
import {
  X,
  ShieldCheck,
  Download,
  Loader2,
  Stamp
} from 'lucide-react';
import {
  BranchPerformance,
  CashWaqfProgram,
  IslamicEvent,
  ProductiveWaqfAsset,
  UserProfile,
  ZakatTransaction
} from '../../types';
import {
  DEFAULT_EXECUTIVE_SIGNATORY,
  ExecutiveSignatoryConfig,
  generateExecutiveSummarySignedPDF
} from '../../services/executiveSummaryPdfService';
import { computeDocumentSignatureHash } from '../../services/branchPdfService';
import { buildIslamicityKaffahChapter } from '../../services/sdgsKaffahAnalysis';
import { branchPerformanceData } from '../../data/mockData';

interface ExecutiveSummaryPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: ZakatTransaction[];
  members: UserProfile[];
  events: IslamicEvent[];
  cashWaqfPrograms?: CashWaqfProgram[];
  productiveWaqfAssets?: ProductiveWaqfAsset[];
  branches?: BranchPerformance[];
  onDownloaded?: (filename: string) => void;
}

export const ExecutiveSummaryPdfModal: React.FC<ExecutiveSummaryPdfModalProps> = ({
  isOpen,
  onClose,
  transactions,
  members,
  events,
  cashWaqfPrograms,
  productiveWaqfAssets,
  branches = branchPerformanceData,
  onDownloaded,
}) => {
  const [signatory, setSignatory] = useState<ExecutiveSignatoryConfig>(DEFAULT_EXECUTIVE_SIGNATORY);
  const [includeRecentTransactions, setIncludeRecentTransactions] = useState<boolean>(true);
  const [includeSdgsPillars, setIncludeSdgsPillars] = useState<boolean>(true);
  const [includeAgendaAndWaqf, setIncludeAgendaAndWaqf] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const totalZakatNational = useMemo(
    () => transactions.reduce((acc, curr) => acc + curr.amount, 586_240_000_000),
    [transactions]
  );

  const kaffahChapter = useMemo(
    () =>
      buildIslamicityKaffahChapter(branches, {
        provinceFilter: 'all',
        periodMode: 'yearly',
        periodLabel: 'Tahun 2026 (Berjalan YTD)',
        startDate: '2026-01-01',
        endDate: '2026-11-22',
        daysCount: 326,
      }),
    [branches]
  );

  const signatureHash = useMemo(() => {
    const seed = `EXEC|${signatory.documentNumber}|${signatory.chairmanNbm}|2026-01-01|2026-11-22|${totalZakatNational}|${kaffahChapter.islamicityKaffahIndex}|${branches.length}`;
    return computeDocumentSignatureHash(seed);
  }, [
    signatory.documentNumber,
    signatory.chairmanNbm,
    totalZakatNational,
    kaffahChapter.islamicityKaffahIndex,
    branches.length,
  ]);

  if (!isOpen) return null;

  const handleDownload = () => {
    try {
      setIsGenerating(true);
      const filename = generateExecutiveSummarySignedPDF({
        branches,
        transactions,
        members,
        events,
        cashWaqfPrograms,
        productiveWaqfAssets,
        includeRecentTransactions,
        includeSdgsPillars,
        includeAgendaAndWaqf,
        signatory,
      });
      onDownloaded?.(filename);
      onClose();
    } finally {
      setIsGenerating(false);
    }
  };

  const formatRupiahCompact = (val: number) =>
    val >= 1_000_000_000
      ? `Rp ${(val / 1_000_000_000).toFixed(1)} M`
      : `Rp ${(val / 1_000_000).toFixed(0)} Jt`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exec-pdf-modal-title"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h3 id="exec-pdf-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Ekspor Laporan Ringkasan Eksekutif (PDF Bertanda Tangan Digital &amp; Stempel)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Rekapitulasi Nasional SIMA, LAZISMU, Wakaf Produktif &amp; SDGs Maqashid Syariah
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ekspor ringkasan eksekutif"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 max-h-[78vh] overflow-y-auto">
          {/* Left 5 cols: Chairman Signatory & Options */}
          <div className="lg:col-span-5 space-y-4">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
              <Stamp className="w-3.5 h-3.5 text-emerald-600" />
              <span>Otoritas Tanda Tangan Digital Ketua</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nomor Dokumen Resmi
                </label>
                <input
                  type="text"
                  value={signatory.documentNumber}
                  onChange={e => setSignatory(prev => ({ ...prev, documentNumber: e.target.value }))}
                  className="w-full px-3 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nama Ketua Penandatangan Utama
                </label>
                <input
                  type="text"
                  value={signatory.chairmanName}
                  onChange={e => setSignatory(prev => ({ ...prev, chairmanName: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Jabatan Ketua
                </label>
                <input
                  type="text"
                  value={signatory.chairmanTitle}
                  onChange={e => setSignatory(prev => ({ ...prev, chairmanTitle: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    NBM Ketua
                  </label>
                  <input
                    type="text"
                    value={signatory.chairmanNbm}
                    onChange={e => setSignatory(prev => ({ ...prev, chairmanNbm: e.target.value }))}
                    className="w-full px-3 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Kota Pengesahan
                  </label>
                  <input
                    type="text"
                    value={signatory.citySigned}
                    onChange={e => setSignatory(prev => ({ ...prev, citySigned: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Sekretaris / Pendamping Pengesahan
                </label>
                <input
                  type="text"
                  value={signatory.secretaryName}
                  onChange={e => setSignatory(prev => ({ ...prev, secretaryName: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSdgsPillars}
                    onChange={e => setIncludeSdgsPillars(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    Sertakan 4 Pilar Tata Kelola Islamicity &amp; SDGs
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeRecentTransactions}
                    onChange={e => setIncludeRecentTransactions(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    Sertakan Audit Ringkas Transaksi ZISWAF Terkini
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAgendaAndWaqf}
                    onChange={e => setIncludeAgendaAndWaqf(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    Sertakan Portofolio Wakaf Produktif &amp; Agenda Prioritas
                  </span>
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Sidik Jari Digital (SHA-256 E-Sign Ketua)
              </div>
              <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">
                {signatureHash}
              </div>
            </div>
          </div>

          {/* Right 7 cols: Live Document Preview */}
          <div className="lg:col-span-7">
            <div className="bg-white text-slate-900 border border-slate-300 rounded-xl p-5 shadow-inner space-y-4 text-[11px]">
              {/* Official Letterhead */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-emerald-700">
                <div className="flex items-center gap-2.5">
                  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
                    <circle cx="24" cy="24" r="13" fill="#ecfdf5" stroke="#047857" strokeWidth="1.8" />
                    {Array.from({ length: 12 }).map((_, i) => {
                      const angle = (i * 30 * Math.PI) / 180;
                      return (
                        <line
                          key={i}
                          x1={24 + Math.cos(angle) * 14}
                          y1={24 + Math.sin(angle) * 14}
                          x2={24 + Math.cos(angle) * 21}
                          y2={24 + Math.sin(angle) * 21}
                          stroke="#047857"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      );
                    })}
                    <text x="24" y="28" textAnchor="middle" fontSize="13" fontWeight="800" fill="#047857">
                      M
                    </text>
                  </svg>
                  <div>
                    <div className="text-xs font-extrabold text-emerald-800 tracking-wide">
                      PIMPINAN PUSAT MUHAMMADIYAH
                    </div>
                    <div className="text-[10px] font-bold text-slate-700">
                      LAPORAN RINGKASAN EKSEKUTIF NASIONAL
                    </div>
                    <div className="text-[9px] text-slate-500">
                      Jl. Cik Ditiro 23 Yogyakarta · Jl. Menteng Raya 62 Jakarta Pusat
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[9px] font-bold text-emerald-700 font-mono">
                    {signatory.documentNumber}
                  </div>
                  <div className="text-[9px] text-slate-500">Tahun 2026 (YTD)</div>
                </div>
              </div>

              {/* Mini KPI Summary */}
              <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div>
                  <div className="text-[9px] text-slate-500">Jaringan</div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums">14.825 Unit</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500">Himpunan ZISWAF</div>
                  <div className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatRupiahCompact(totalZakatNational)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500">Islamicity Index</div>
                  <div className="font-mono font-bold text-emerald-700 tabular-nums">
                    {kaffahChapter.islamicityKaffahIndex.toFixed(1)} / 100
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500">Skor SDGs</div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                    {kaffahChapter.sdgSustainabilityIndex.toFixed(1)} / 100
                  </div>
                </div>
              </div>

              {/* Verification Strip */}
              <div className="flex items-center gap-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="w-11 h-11 bg-white border border-slate-300 rounded p-1 grid grid-cols-4 gap-0.5 shrink-0">
                  {Array.from({ length: 16 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={
                        (signatureHash.charCodeAt(idx) + idx) % 2 === 0
                          ? 'bg-slate-900 rounded-[1px]'
                          : 'bg-emerald-600/20 rounded-[1px]'
                      }
                    />
                  ))}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[10px] font-bold text-emerald-800">
                    Tanda Tangan Digital Ketua (TTE) &amp; Stempel Resmi Aktif
                  </div>
                  <div className="font-mono text-[9px] text-slate-600 truncate">
                    SHA-256: {signatureHash}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Mencakup {branches.length} unit cabang utama, {transactions.length} transaksi tercatat &amp; {events.length} agenda persyarikatan.
                  </div>
                </div>
              </div>

              {/* Dual Signatory & Official Circular Muhammadiyah Stamp */}
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="text-center flex flex-col items-center justify-between pt-2">
                  <div className="text-[9px] text-slate-500">
                    Mengetahui,
                    <div className="font-bold text-slate-800">{signatory.secretaryTitle}</div>
                  </div>
                  <svg viewBox="0 0 140 50" className="w-28 h-12 my-1" aria-label="Tanda tangan sekretaris">
                    <path
                      d="M22 34 C 32 10, 44 12, 38 30 C 34 40, 56 14, 68 20 C 78 24, 72 34, 86 26 C 98 18, 108 24, 120 22"
                      fill="none"
                      stroke="#0f2942"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                    <path
                      d="M20 41 Q 70 36 116 40"
                      fill="none"
                      stroke="#0f2942"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="w-44 border-t border-slate-400 pt-1">
                    <div className="text-[10px] font-bold text-slate-900 truncate">
                      {signatory.secretaryName}
                    </div>
                    <div className="text-[8px] font-mono text-slate-500">
                      NBM: {signatory.secretaryNbm}
                    </div>
                  </div>
                </div>

                <div className="text-center flex flex-col items-center justify-between pt-2 relative">
                  <div className="text-[9px] text-slate-500">
                    {signatory.citySigned},{' '}
                    {new Date().toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                    <div className="font-bold text-slate-800">{signatory.chairmanTitle}</div>
                  </div>

                  <div className="relative flex items-center justify-center w-44 h-16 my-1">
                    <svg
                      viewBox="0 0 120 120"
                      className="w-20 h-20 absolute left-1 -top-2 opacity-85 -rotate-6 pointer-events-none"
                      aria-label="Stempel Resmi Muhammadiyah"
                    >
                      <defs>
                        <path id="execStampTop" d="M 18,60 A 42,42 0 1,1 102,60" />
                        <path id="execStampBot" d="M 102,62 A 42,42 0 1,1 18,62" />
                      </defs>
                      <circle cx="60" cy="60" r="54" fill="none" stroke="#065f46" strokeWidth="3" />
                      <circle cx="60" cy="60" r="49" fill="none" stroke="#065f46" strokeWidth="1" />
                      <circle cx="60" cy="60" r="33" fill="none" stroke="#065f46" strokeWidth="1.4" />
                      <text fontSize="7.4" fontWeight="800" fill="#065f46" letterSpacing="1">
                        <textPath href="#execStampTop" startOffset="50%" textAnchor="middle">
                          PIMPINAN PUSAT MUHAMMADIYAH
                        </textPath>
                      </text>
                      <text fontSize="6.1" fontWeight="700" fill="#065f46" letterSpacing="0.7">
                        <textPath href="#execStampBot" startOffset="50%" textAnchor="middle">
                          ISLAMICITY &amp; KAFFAH NASIONAL
                        </textPath>
                      </text>
                      <rect
                        x="24"
                        y="49"
                        width="72"
                        height="22"
                        rx="3"
                        fill="#ffffff"
                        fillOpacity="0.92"
                        stroke="#065f46"
                        strokeWidth="1.2"
                      />
                      <text x="60" y="59" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#065f46">
                        SAH &amp; RESMI
                      </text>
                      <text x="60" y="67.5" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#047857">
                        TTE KETUA · {new Date().getFullYear()}
                      </text>
                    </svg>

                    <svg
                      viewBox="0 0 150 55"
                      className="w-32 h-14 ml-8 relative z-10"
                      aria-label="Tanda tangan digital ketua"
                    >
                      <path
                        d="M18 38 C 28 8, 44 10, 36 32 C 30 46, 54 12, 72 22 C 84 28, 80 38, 94 28 C 106 18, 118 28, 134 22"
                        fill="none"
                        stroke="#0f2942"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M14 45 Q 76 38 138 43"
                        fill="none"
                        stroke="#0f2942"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="w-44 border-t border-slate-400 pt-1">
                    <div className="text-[10px] font-bold text-slate-900 truncate">
                      {signatory.chairmanName}
                    </div>
                    <div className="text-[8px] font-mono font-bold text-emerald-700">
                      NBM: {signatory.chairmanNbm} · TTE Sah
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Dokumen PDF A4 lengkap Kop Resmi, Tanda Tangan Digital Ketua &amp; Stempel Muhammadiyah.
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating}
              className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh Ringkasan Eksekutif (.PDF)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
