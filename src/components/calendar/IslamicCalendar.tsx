import React from 'react';
import {
  Clock,
  MapPin,
  CalendarCheck,
  LocateFixed,
  Loader2
} from 'lucide-react';
import { IslamicEvent, Language } from '../../types';
import { upcomingIslamicEvents } from '../../data/mockData';
import { translations } from '../../services/i18n';
import { INDONESIAN_CITY_PRESETS } from '../../services/prayerTimeService';
import { GpsPrayerLocation, useRealTimePrayer } from '../../hooks/useRealTimePrayer';

interface IslamicCalendarProps {
  language: Language;
  selectedPrayerCityId: string;
  gpsPrayerLocation: GpsPrayerLocation | null;
  isDetectingPrayerGps: boolean;
  prayerGpsError: string | null;
  onSelectPrayerCity: (cityId: string) => void;
  onDetectPrayerGps: () => void;
}

export const IslamicCalendar: React.FC<IslamicCalendarProps> = ({
  language,
  selectedPrayerCityId,
  gpsPrayerLocation,
  isDetectingPrayerGps,
  prayerGpsError,
  onSelectPrayerCity,
  onDetectPrayerGps,
}) => {
  const t = translations[language];
  const prayerSnapshot = useRealTimePrayer(selectedPrayerCityId, gpsPrayerLocation);
  const activeItem = prayerSnapshot.items.find(i => i.key === prayerSnapshot.activeKey);

  const handleSyncToGoogleCalendar = (event: IslamicEvent) => {
    const title = encodeURIComponent(event.title);
    const details = encodeURIComponent(`${event.description} - Diselenggarakan oleh Persyarikatan Muhammadiyah`);
    const location = encodeURIComponent(event.location || 'Indonesia');
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&location=${location}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-8">
      
      {/* Title & City Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.nav.calendar}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Kalender Islam Internasional Sinkron Hisab Hakiki Wujudul Hilal Majelis Tarjih Muhammadiyah
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs text-slate-500">Pilih Kota:</span>
          <select
            value={selectedPrayerCityId}
            onChange={e => onSelectPrayerCity(e.target.value)}
            aria-label="Pilih kota jadwal shalat"
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none dark:text-white font-semibold"
          >
            {INDONESIAN_CITY_PRESETS.map(city => (
              <option key={city.id} value={city.id}>
                {city.label} ({city.tzAbbr})
              </option>
            ))}
            <option value="gps">
              {gpsPrayerLocation ? 'Lokasi GPS Saya' : 'Deteksi Lokasi GPS Saya...'}
            </option>
          </select>

          <button
            type="button"
            onClick={onDetectPrayerGps}
            disabled={isDetectingPrayerGps}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isDetectingPrayerGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            <span>{isDetectingPrayerGps ? 'Mendeteksi...' : 'Lokasi Saya'}</span>
          </button>
        </div>
      </div>

      {prayerGpsError && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          {prayerGpsError}
        </div>
      )}

      {/* Synchronized Prayer Times Live Card */}
      <div className="bg-emerald-900 text-white rounded-2xl p-6 shadow-lg border border-emerald-800">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-emerald-800/80">
          <div>
            <div className="text-xs font-semibold text-emerald-300 uppercase tracking-widest flex flex-wrap items-center gap-1.5">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Waktu Shalat Real-Time · Hisab Astronomi Ephemeris</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{prayerSnapshot.coordinatesLabel}</span>
            </div>
            <h3 className="text-xl font-bold mt-1">
              {prayerSnapshot.prayerData.city}
            </h3>
            <div className="text-sm text-emerald-200 mt-0.5 font-medium">
              Hari Ini: {prayerSnapshot.prayerData.hijriDateStr} / {prayerSnapshot.gregorianDateFormatted}
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end gap-1">
            <div className="text-xl font-bold font-mono tabular-nums text-white">
              {prayerSnapshot.currentTimeFormatted} {prayerSnapshot.tzAbbr}
            </div>
            <div className="text-xs text-emerald-200">
              Aktif: <strong className="text-white">{activeItem?.label}</strong> · Menuju {prayerSnapshot.nextLabel} ({prayerSnapshot.nextTime}) dalam{' '}
              <span className="font-mono font-bold text-emerald-300 tabular-nums">
                {prayerSnapshot.countdownFormatted}
              </span>
            </div>
          </div>
        </div>

        {/* 6 Times Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
          {prayerSnapshot.items.map(item => {
            const isActive = item.key === prayerSnapshot.activeKey;
            const isNext = item.key === prayerSnapshot.nextKey;

            return (
              <div
                key={item.key}
                className={`p-3 rounded-xl text-center transition-colors ${
                  isActive
                    ? 'bg-emerald-700/80 border-2 border-emerald-300 shadow-md'
                    : isNext
                    ? 'bg-emerald-950/60 border border-emerald-400/60'
                    : 'bg-emerald-950/40 border border-emerald-700/50'
                }`}
              >
                <div
                  className={`text-xs flex items-center justify-center gap-1 ${
                    isActive
                      ? 'text-white font-bold'
                      : isNext
                      ? 'text-emerald-200 font-semibold'
                      : 'text-emerald-300 font-medium'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-[10px] text-emerald-200">· Aktif</span>}
                  {!isActive && isNext && <span className="text-[10px] text-emerald-300">· Berikutnya</span>}
                </div>
                <div className="text-xl font-bold font-mono mt-1 tabular-nums">{item.time}</div>
                <div className="text-[10px] text-emerald-300/90 mt-1">{item.astronomicalNote}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Islamic Events & Persyarikatan Agenda List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Agenda Persyarikatan & Kalender Hijriah Terpadu
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Dapat langsung disinkronkan ke Google Calendar dan Apple iCal
            </span>
          </div>
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 rounded-lg self-start">
            Metode: Hisab Hakiki Wujudul Hilal
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {upcomingIslamicEvents.map(event => (
            <div
              key={event.id}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors flex flex-col justify-between space-y-3 bg-slate-50/50 dark:bg-slate-800/30"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {event.hijriDate}
                  </span>
                  <span className="text-slate-500">{event.gregorianDate}</span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {event.title}
                </h4>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {event.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                <span className="text-slate-500 text-[11px] truncate max-w-[200px]">
                  {event.location}
                </span>

                <button
                  onClick={() => handleSyncToGoogleCalendar(event)}
                  className="px-2.5 py-1 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  <span>Sinkron Google Calendar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
