/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Header } from './components/layout/Header';
import { NavigationSubBar } from './components/layout/NavigationSubBar';
import { OverviewDashboard } from './components/dashboard/OverviewDashboard';
import { DakwahHub } from './components/dakwah/DakwahHub';
import { ZakatHub } from './components/zakat/ZakatHub';
import { MemberManagement } from './components/members/MemberManagement';
import { BranchAnalytics } from './components/analytics/BranchAnalytics';
import { IslamicCalendar } from './components/calendar/IslamicCalendar';
import { PaymentGatewayModal } from './components/zakat/PaymentGatewayModal';
import { SecurityModal } from './components/security/SecurityModal';
import { NotificationDrawer } from './components/notifications/NotificationDrawer';
import { ApiDocsModal } from './components/api/ApiDocsModal';
import { GlobalConsultantHub } from './components/consultant/GlobalConsultantHub';
import { WakafHub } from './components/wakaf/WakafHub';
import { ExecutiveSummaryPdfModal } from './components/dashboard/ExecutiveSummaryPdfModal';
import {
  SmartVirtualAssistant,
  AssistantAppContext,
  AssistantUiAction
} from './components/assistant/SmartVirtualAssistant';

import {
  Language,
  Theme,
  ZakatTransaction,
  UserProfile,
  DakwahItem,
  ConsultationQuestion,
  PushNotification,
  VolunteerProject,
  VolunteerRegistration,
  ServiceHourLog,
  ConsultantExpert,
  ConsultationBooking,
  StrategicKnowledgeItem,
  CashWaqfProgram,
  ProductiveWaqfAsset,
  WaqfBlockchainTransaction,
  WaqfBlockchainBlock,
  WaqfPledgeRecord
} from './types';
import { StorageService } from './services/storage';
import {
  initialDakwahList,
  upcomingIslamicEvents,
  branchPerformanceData
} from './data/mockData';
import { ExportService } from './services/exportService';
import { GpsPrayerLocation, formatUtcOffsetAbbr } from './hooks/useRealTimePrayer';
import {
  INDONESIAN_CITY_PRESETS,
  getRealTimePrayerSnapshot
} from './services/prayerTimeService';

export default function App() {
  // Theme state
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('mhd_theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Language state
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('mhd_lang') as Language;
      if (saved === 'id' || saved === 'en' || saved === 'ar') return saved;
      // auto detect from browser
      const navLang = navigator.language.toLowerCase();
      if (navLang.startsWith('ar')) return 'ar';
      if (navLang.startsWith('en')) return 'en';
      return 'id';
    } catch {
      return 'id';
    }
  });

  // Online / Offline State
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync dark class on document
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('mhd_theme', theme);
  }, [theme]);

  // Sync language
  useEffect(() => {
    localStorage.setItem('mhd_lang', language);
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Tab state
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [dakwahSubTab, setDakwahSubTab] = useState<'kajian' | 'consultation'>('kajian');

  const handleNavigateTab = (tab: string) => {
    if (tab === 'tarjihAi') {
      setDakwahSubTab('consultation');
      setCurrentTab('dakwah');
      return;
    }
    if (tab === 'dakwah') {
      setDakwahSubTab('kajian');
    }
    setCurrentTab(tab);
  };

  // Application Data States
  const [transactions, setTransactions] = useState<ZakatTransaction[]>(() => StorageService.getZakatTransactions());
  const [members, setMembers] = useState<UserProfile[]>(() => StorageService.getMembers());
  const [consultations, setConsultations] = useState<ConsultationQuestion[]>(() => StorageService.getConsultations());
  const [notifications, setNotifications] = useState<PushNotification[]>(() => StorageService.getNotifications());
  const [volunteerProjects, setVolunteerProjects] = useState<VolunteerProject[]>(() => StorageService.getVolunteerProjects());
  const [volunteerRegistrations, setVolunteerRegistrations] = useState<VolunteerRegistration[]>(() => StorageService.getVolunteerRegistrations());
  const [serviceLogs, setServiceLogs] = useState<ServiceHourLog[]>(() => StorageService.getServiceHourLogs());
  const [consultantExperts, setConsultantExperts] = useState<ConsultantExpert[]>(() => StorageService.getConsultantExperts());
  const [consultationBookings, setConsultationBookings] = useState<ConsultationBooking[]>(() => StorageService.getConsultationBookings());
  const [strategicKnowledge, setStrategicKnowledge] = useState<StrategicKnowledgeItem[]>(() => StorageService.getStrategicKnowledge());
  const [cashWaqfPrograms, setCashWaqfPrograms] = useState<CashWaqfProgram[]>(() => StorageService.getCashWaqfPrograms());
  const [productiveWaqfAssets, setProductiveWaqfAssets] = useState<ProductiveWaqfAsset[]>(() => StorageService.getProductiveWaqfAssets());
  const [waqfBlockchainTransactions, setWaqfBlockchainTransactions] = useState<WaqfBlockchainTransaction[]>(() => StorageService.getWaqfBlockchainTransactions());
  const [waqfBlockchainBlocks, setWaqfBlockchainBlocks] = useState<WaqfBlockchainBlock[]>(() => StorageService.getWaqfBlockchainBlocks());
  const [waqfPledges, setWaqfPledges] = useState<WaqfPledgeRecord[]>(() => StorageService.getWaqfPledges());
  const dakwahList = initialDakwahList;

  // Real-time Prayer Location State
  const [selectedPrayerCityId, setSelectedPrayerCityId] = useState<string>('yogyakarta');
  const [gpsPrayerLocation, setGpsPrayerLocation] = useState<GpsPrayerLocation | null>(null);
  const [isDetectingPrayerGps, setIsDetectingPrayerGps] = useState<boolean>(false);
  const [prayerGpsError, setPrayerGpsError] = useState<string | null>(null);

  const handleDetectPrayerGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPrayerGpsError('Geolokasi browser tidak tersedia pada perangkat ini.');
      return;
    }
    setIsDetectingPrayerGps(true);
    setPrayerGpsError(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude } = pos.coords;
        const tzOffsetHours = -new Date().getTimezoneOffset() / 60;
        const tzAbbr = formatUtcOffsetAbbr(tzOffsetHours);
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        setGpsPrayerLocation({
          latitude,
          longitude,
          tzOffsetHours,
          timeZone,
          tzAbbr,
          cityDisplay: `Lokasi GPS (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}° · ${tzAbbr})`,
        });
        setSelectedPrayerCityId('gps');
        setIsDetectingPrayerGps(false);
      },
      () => {
        setPrayerGpsError('Izin lokasi ditolak atau gagal dideteksi. Menggunakan jadwal kota terpilih.');
        setIsDetectingPrayerGps(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  // Modals state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);
  const [paymentPreset, setPaymentPreset] = useState<{ program?: string; amount?: number }>({});
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState<boolean>(false);
  const [isApiDocsOpen, setIsApiDocsOpen] = useState<boolean>(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(false);
  const [isExecPdfModalOpen, setIsExecPdfModalOpen] = useState<boolean>(false);

  // Refresh assistant prayer context every 30s so App.tsx avoids re-rendering every second
  const [assistantClockNow, setAssistantClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setAssistantClockNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const prayerSnapshot = useMemo(() => {
    if (selectedPrayerCityId === 'gps' && gpsPrayerLocation) {
      return getRealTimePrayerSnapshot({
        now: assistantClockNow,
        latitude: gpsPrayerLocation.latitude,
        longitude: gpsPrayerLocation.longitude,
        tzOffsetHours: gpsPrayerLocation.tzOffsetHours,
        timeZone: gpsPrayerLocation.timeZone,
        cityDisplay: gpsPrayerLocation.cityDisplay,
        tzAbbr: gpsPrayerLocation.tzAbbr,
      });
    }
    const preset =
      INDONESIAN_CITY_PRESETS.find(c => c.id === selectedPrayerCityId) ||
      INDONESIAN_CITY_PRESETS[0];
    return getRealTimePrayerSnapshot({
      now: assistantClockNow,
      latitude: preset.latitude,
      longitude: preset.longitude,
      tzOffsetHours: preset.tzOffsetHours,
      timeZone: preset.timeZone,
      cityDisplay: preset.cityDisplay,
      tzAbbr: preset.tzAbbr,
    });
  }, [assistantClockNow, selectedPrayerCityId, gpsPrayerLocation]);

  // Handlers
  const handleToggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleOpenPayment = (program?: string, amount?: number) => {
    setPaymentPreset({ program, amount });
    setIsPaymentModalOpen(true);
  };

  const handlePaymentSuccess = (newTrx: ZakatTransaction) => {
    const updated = StorageService.addZakatTransaction(newTrx);
    setTransactions(updated);
    
    // Add real-time push notification
    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Pembayaran Zakat Terverifikasi Sah',
      body: `Setoran ${newTrx.program} sebesar Rp ${newTrx.amount.toLocaleString('id-ID')} (${newTrx.code}) telah tercatat dalam buku besar publik LAZISMU.`,
      category: 'zakat',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleSaveMember = (newMember: UserProfile) => {
    const updated = StorageService.saveMember(newMember);
    setMembers(updated);

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Penerbitan KTAM Digital Baru',
      body: `Kartu Tanda Anggota Muhammadiyah untuk ${newMember.name} (NBM: ${newMember.nbm}) telah dienkripsi dan aktif di cloud SIMA.`,
      category: 'persyarikatan',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleAddConsultation = (q: ConsultationQuestion) => {
    const updated = StorageService.addConsultation(q);
    setConsultations(updated);

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Pertanyaan Konsultasi Dikirimkan',
      body: `Pertanyaan kategori ${q.category} Anda telah diterima sekretariat Majelis Tarjih untuk ditelaah.`,
      category: 'dakwah',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleMarkNotifAsRead = (id: string) => {
    const updated = StorageService.markNotificationAsRead(id);
    setNotifications(updated);
  };

  const handleSendNewNotification = (notif: PushNotification) => {
    const updated = StorageService.addNotification(notif);
    setNotifications(updated);
  };

  const handleRegisterVolunteer = (reg: VolunteerRegistration) => {
    const { registrations, projects } = StorageService.addVolunteerRegistration(reg);
    setVolunteerRegistrations(registrations);
    setVolunteerProjects(projects);

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Pendaftaran Relawan Berhasil',
      body: `Relawan ${reg.memberName} berhasil terdaftar untuk tugas "${reg.roleAssigned}" pada misi ${reg.projectTitle}.`,
      category: 'emergency',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleAddServiceLog = (log: ServiceHourLog) => {
    const updated = StorageService.addServiceHourLog(log);
    setServiceLogs(updated);

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Jam Khidmat Terverifikasi',
      body: `Pencatatan ${log.hours} jam pengabdian oleh ${log.memberName} pada ${log.projectTitle} telah disetujui supervisor lapangan.`,
      category: 'persyarikatan',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleApproveLog = (id: string) => {
    const updated = StorageService.updateServiceHourLogStatus(id, 'approved');
    setServiceLogs(updated);
  };

  const handleCreateConsultationBooking = (booking: ConsultationBooking) => {
    const updated = StorageService.addConsultationBooking(booking);
    setConsultationBookings(updated);

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Jadwal Konsultasi Syariah Dikonfirmasi',
      body: `Konsultasi dengan ${booking.expertName} (${booking.pillar}) pada ${booking.date} pukul ${booking.timeSlot} telah terjadwal. Ruang virtual siap diakses.`,
      category: 'dakwah',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const handleAddWaqfPledge = (pledge: WaqfPledgeRecord) => {
    const result = StorageService.addWaqfPledge(pledge);
    setWaqfPledges(result.pledges);
    setCashWaqfPrograms(result.programs);
    setWaqfBlockchainTransactions(result.transactions);
    setTransactions(StorageService.getZakatTransactions());

    const newNotif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: 'Akta Ikrar Wakaf Terbit & Sah di M-Chain',
      body: `Wakaf uang Rp ${pledge.amount.toLocaleString('id-ID')} untuk "${pledge.programTitle}" telah divalidasi ke Block #${pledge.blockNumber} M-Chain dengan TxHash ${pledge.txHash.slice(0, 14)}...`,
      category: 'zakat',
      timestamp: 'Baru saja',
      read: false,
    };
    const updatedNotifs = StorageService.addNotification(newNotif);
    setNotifications(updatedNotifs);
  };

  const unreadNotifsCount = notifications.filter(n => !n.read).length;

  const formatRupiahCompact = (amount: number): string => {
    if (amount >= 1_000_000_000) {
      return `Rp ${(amount / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
    }
    return `Rp ${amount.toLocaleString('id-ID')}`;
  };

  const assistantAppContext = useMemo<AssistantAppContext>(() => {
    const totalZakatNational = transactions.reduce((acc, curr) => acc + curr.amount, 586_240_000_000);
    const totalWaqfCollected = cashWaqfPrograms.reduce((acc, p) => acc + p.collectedAmount, 0);
    const totalWaqfValuation = productiveWaqfAssets.reduce((acc, a) => acc + a.valuationAmount, 0);
    const topBranches = [...branchPerformanceData]
      .sort((a, b) => b.performanceScore - a.performanceScore)
      .slice(0, 5)
      .map(b => ({
        name: b.name,
        code: b.code,
        score: b.performanceScore,
        zakatFormatted: formatRupiahCompact(b.zakatCollectedYTD),
        status: b.status,
      }));

    return {
      currentTab,
      prayerCity: prayerSnapshot.prayerData.city,
      hijriDate: prayerSnapshot.prayerData.hijriDateStr,
      nextPrayer: `${prayerSnapshot.nextLabel} ${prayerSnapshot.nextTime} (${prayerSnapshot.countdownFormatted})`,
      prayerTimes: prayerSnapshot.items.map(item => ({
        label: item.label,
        time: item.time,
      })),
      membersCount: members.length,
      activeBranchesText: `${branchPerformanceData.length} Wilayah/Cabang Prioritas`,
      zakatTotalFormatted: formatRupiahCompact(totalZakatNational),
      recentTransactions: transactions.slice(0, 5).map(trx => ({
        code: trx.code,
        donor: trx.donorName,
        program: trx.program,
        amountFormatted: `Rp ${trx.amount.toLocaleString('id-ID')}`,
        branch: trx.branch,
      })),
      topBranches,
      waqfSummary: {
        programCount: cashWaqfPrograms.length,
        collectedFormatted: formatRupiahCompact(totalWaqfCollected),
        assetCount: productiveWaqfAssets.length,
        assetValuationFormatted: formatRupiahCompact(totalWaqfValuation),
      },
      upcomingEvents: upcomingIslamicEvents.slice(0, 5).map(ev => ({
        title: ev.title,
        hijriDate: ev.hijriDate,
        gregorianDate: ev.gregorianDate,
        location: ev.location || 'Nasional',
      })),
    };
  }, [
    currentTab,
    prayerSnapshot,
    transactions,
    members.length,
    cashWaqfPrograms,
    productiveWaqfAssets,
  ]);

  const handleExecuteAssistantAction = useCallback((action: AssistantUiAction) => {
    switch (action.type) {
      case 'navigate':
        if (action.tab === 'security') {
          setIsSecurityModalOpen(true);
        } else if (action.tab === 'apiDocs') {
          setIsApiDocsOpen(true);
        } else if (action.tab) {
          handleNavigateTab(action.tab);
        }
        break;
      case 'open_payment':
        handleOpenPayment(action.program, action.amount);
        break;
      case 'open_executive_pdf':
        setIsExecPdfModalOpen(true);
        break;
      case 'open_security':
        setIsSecurityModalOpen(true);
        break;
      default:
        break;
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      
      {/* Top Bar Header (Adheres to Top Bar Contract) */}
      <Header
        currentTab={currentTab}
        onSelectTab={tab => {
          if (tab === 'security') setIsSecurityModalOpen(true);
          else if (tab === 'apiDocs') setIsApiDocsOpen(true);
          else setCurrentTab(tab);
        }}
        language={language}
        onLanguageChange={setLanguage}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        isOnline={isOnline}
        unreadNotifsCount={unreadNotifsCount}
        onOpenNotifications={() => setIsNotificationDrawerOpen(true)}
        onOpenSecurity={() => setIsSecurityModalOpen(true)}
        onOpenPaymentModal={() => handleOpenPayment()}
      />

      {/* Sub Navigation Bar for Deep Feature Navigation */}
      <NavigationSubBar
        currentTab={currentTab}
        onSelectTab={tab => {
          if (tab === 'security') setIsSecurityModalOpen(true);
          else if (tab === 'apiDocs') setIsApiDocsOpen(true);
          else setCurrentTab(tab);
        }}
        language={language}
        onOpenAssistant={() => setIsAssistantOpen(true)}
      />

      {/* Main Viewport Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        
        {/* Offline Warning Banner if connection drops */}
        {!isOnline && (
          <div className="mb-6 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between text-xs text-amber-700 dark:text-amber-300">
            <div>
              <strong>Mode Offline Aktif:</strong> Anda sedang menjelajahi salinan lokal cache. Transaksi dan data baru akan otomatis disinkronkan saat koneksi internet kembali pulih.
            </div>
            <span className="font-semibold text-[10px] bg-amber-200 dark:bg-amber-900/60 px-2 py-0.5 rounded">
              Local Storage Mode
            </span>
          </div>
        )}

        {/* View Switcher */}
        {currentTab === 'dashboard' && (
          <OverviewDashboard
            transactions={transactions}
            members={members}
            events={upcomingIslamicEvents}
            selectedPrayerCityId={selectedPrayerCityId}
            gpsPrayerLocation={gpsPrayerLocation}
            isDetectingPrayerGps={isDetectingPrayerGps}
            prayerGpsError={prayerGpsError}
            onSelectPrayerCity={id => {
              setPrayerGpsError(null);
              if (id === 'gps' && !gpsPrayerLocation) {
                handleDetectPrayerGps();
              } else {
                setSelectedPrayerCityId(id);
              }
            }}
            onDetectPrayerGps={handleDetectPrayerGps}
            language={language}
            onOpenPaymentModal={() => handleOpenPayment()}
            onNavigateTab={handleNavigateTab}
            onPrintReceipt={ExportService.printReceiptPDF}
            cashWaqfPrograms={cashWaqfPrograms}
            productiveWaqfAssets={productiveWaqfAssets}
          />
        )}

        {currentTab === 'dakwah' && (
          <DakwahHub
            dakwahList={dakwahList}
            consultations={consultations}
            onAddConsultation={handleAddConsultation}
            language={language}
            initialSubTab={dakwahSubTab}
          />
        )}

        {currentTab === 'zakat' && (
          <ZakatHub
            transactions={transactions}
            onOpenPaymentModal={handleOpenPayment}
            onPrintReceipt={ExportService.printReceiptPDF}
            language={language}
            onNavigateTab={setCurrentTab}
          />
        )}

        {currentTab === 'wakaf' && (
          <WakafHub
            programs={cashWaqfPrograms}
            productiveAssets={productiveWaqfAssets}
            blockchainTransactions={waqfBlockchainTransactions}
            blockchainBlocks={waqfBlockchainBlocks}
            pledges={waqfPledges}
            onAddPledge={handleAddWaqfPledge}
            onNavigateTab={setCurrentTab}
            language={language}
          />
        )}

        {currentTab === 'sima' && (
          <MemberManagement
            members={members}
            onSaveMember={handleSaveMember}
            language={language}
            volunteerProjects={volunteerProjects}
            volunteerRegistrations={volunteerRegistrations}
            serviceLogs={serviceLogs}
            onRegisterVolunteer={handleRegisterVolunteer}
            onAddServiceLog={handleAddServiceLog}
            onApproveLog={handleApproveLog}
          />
        )}

        {currentTab === 'analytics' && (
          <BranchAnalytics language={language} />
        )}

        {currentTab === 'calendar' && (
          <IslamicCalendar
            language={language}
            selectedPrayerCityId={selectedPrayerCityId}
            gpsPrayerLocation={gpsPrayerLocation}
            isDetectingPrayerGps={isDetectingPrayerGps}
            prayerGpsError={prayerGpsError}
            onSelectPrayerCity={id => {
              setPrayerGpsError(null);
              if (id === 'gps' && !gpsPrayerLocation) {
                handleDetectPrayerGps();
              } else {
                setSelectedPrayerCityId(id);
              }
            }}
            onDetectPrayerGps={handleDetectPrayerGps}
          />
        )}

        {currentTab === 'consultation' && (
          <GlobalConsultantHub
            experts={consultantExperts}
            bookings={consultationBookings}
            knowledgeItems={strategicKnowledge}
            onAddBooking={handleCreateConsultationBooking}
            onAddConsultation={handleAddConsultation}
            language={language}
          />
        )}

      </main>

      {/* Professional Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-8 mt-12 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
          
          <div className="space-y-1 text-center md:text-left">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-center md:justify-start gap-2">
              <span className="w-5 h-5 rounded bg-emerald-700 text-white flex items-center justify-center font-bold text-[10px]">M</span>
              <span>Islamicity Muhammadiyah Superapp</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Infrastruktur Kaffah Persyarikatan Berkemajuan · Hak Cipta © 2026 PP Muhammadiyah & LAZISMU
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6">
            <button
              onClick={() => setIsSecurityModalOpen(true)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Enkripsi AES-256 & 2FA
            </button>
            <button
              onClick={() => setIsApiDocsOpen(true)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Dokumentasi API
            </button>
            <button
              onClick={() => {
                const snap = StorageService.createBackupNow();
                alert(`Pencadangan cloud snapshot berhasil dibuat (${snap.id}).`);
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Cadangan Cloud Otomatis
            </button>
            <button
              onClick={() => setCurrentTab('calendar')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Jadwal Shalat Hisab
            </button>
          </div>

          <div className="text-[11px] font-arabic text-emerald-700 dark:text-emerald-400 text-center md:text-right">
            وَلْتَكُن مِّنكُمْ أُمَّةٌ يَدْعُونَ إِلَى الْخَيْرِ
          </div>

        </div>
      </footer>

      {/* Global Modals & Drawers */}
      <PaymentGatewayModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        defaultProgram={paymentPreset.program}
        defaultAmount={paymentPreset.amount}
        onPaymentSuccess={handlePaymentSuccess}
        language={language}
      />

      <SecurityModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        language={language}
      />

      <NotificationDrawer
        isOpen={isNotificationDrawerOpen}
        onClose={() => setIsNotificationDrawerOpen(false)}
        notifications={notifications}
        onMarkAsRead={handleMarkNotifAsRead}
        onSendNewNotification={handleSendNewNotification}
        language={language}
      />

      <ApiDocsModal
        isOpen={isApiDocsOpen}
        onClose={() => setIsApiDocsOpen(false)}
        language={language}
      />

      <ExecutiveSummaryPdfModal
        isOpen={isExecPdfModalOpen}
        onClose={() => setIsExecPdfModalOpen(false)}
        transactions={transactions}
        members={members}
        events={upcomingIslamicEvents}
        cashWaqfPrograms={cashWaqfPrograms}
        productiveWaqfAssets={productiveWaqfAssets}
        branches={branchPerformanceData}
        onDownloaded={filename => {
          const newNotif: PushNotification = {
            id: `notif-${Date.now()}`,
            title: 'Laporan Eksekutif PDF Diunduh',
            body: `Dokumen "${filename}" lengkap dengan tanda tangan digital ketua dan stempel resmi berhasil diunduh.`,
            category: 'persyarikatan',
            timestamp: 'Baru saja',
            read: false,
          };
          setNotifications(StorageService.addNotification(newNotif));
        }}
      />

      <SmartVirtualAssistant
        language={language}
        appContext={assistantAppContext}
        isOpen={isAssistantOpen}
        onOpenChange={setIsAssistantOpen}
        onExecuteAction={handleExecuteAssistantAction}
      />

    </div>
  );
}
