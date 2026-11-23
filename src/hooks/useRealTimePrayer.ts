import { useState, useEffect, useMemo } from 'react';
import {
  INDONESIAN_CITY_PRESETS,
  RealTimePrayerSnapshot,
  getRealTimePrayerSnapshot,
} from '../services/prayerTimeService';

export interface GpsPrayerLocation {
  latitude: number;
  longitude: number;
  tzOffsetHours: number;
  timeZone?: string;
  cityDisplay: string;
  tzAbbr: string;
}

export function formatUtcOffsetAbbr(offsetHours: number): string {
  if (offsetHours === 7) return 'WIB';
  if (offsetHours === 8) return 'WITA';
  if (offsetHours === 9) return 'WIT';
  const sign = offsetHours >= 0 ? '+' : '';
  return `GMT${sign}${offsetHours}`;
}

export function useRealTimePrayer(
  selectedCityId: string,
  gpsLocation: GpsPrayerLocation | null
): RealTimePrayerSnapshot {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return useMemo(() => {
    if (selectedCityId === 'gps' && gpsLocation) {
      return getRealTimePrayerSnapshot({
        now,
        latitude: gpsLocation.latitude,
        longitude: gpsLocation.longitude,
        tzOffsetHours: gpsLocation.tzOffsetHours,
        timeZone: gpsLocation.timeZone,
        cityDisplay: gpsLocation.cityDisplay,
        tzAbbr: gpsLocation.tzAbbr,
      });
    }

    const preset =
      INDONESIAN_CITY_PRESETS.find(c => c.id === selectedCityId) ||
      INDONESIAN_CITY_PRESETS[0];

    return getRealTimePrayerSnapshot({
      now,
      latitude: preset.latitude,
      longitude: preset.longitude,
      tzOffsetHours: preset.tzOffsetHours,
      timeZone: preset.timeZone,
      cityDisplay: preset.cityDisplay,
      tzAbbr: preset.tzAbbr,
    });
  }, [now, selectedCityId, gpsLocation]);
}
