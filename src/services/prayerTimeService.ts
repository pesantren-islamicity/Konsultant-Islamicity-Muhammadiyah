import { PrayerTimeData } from '../types';

export interface CityCoordinatePreset {
  id: string;
  label: string;
  cityDisplay: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  tzOffsetHours: number;
  tzAbbr: string;
}

export const INDONESIAN_CITY_PRESETS: CityCoordinatePreset[] = [
  {
    id: 'yogyakarta',
    label: 'Yogyakarta (Kauman)',
    cityDisplay: 'Yogyakarta / Kauman (GMT+7)',
    latitude: -7.7956,
    longitude: 110.3695,
    timeZone: 'Asia/Jakarta',
    tzOffsetHours: 7,
    tzAbbr: 'WIB',
  },
  {
    id: 'jakarta',
    label: 'DKI Jakarta (Menteng)',
    cityDisplay: 'DKI Jakarta / Menteng (GMT+7)',
    latitude: -6.2088,
    longitude: 106.8456,
    timeZone: 'Asia/Jakarta',
    tzOffsetHours: 7,
    tzAbbr: 'WIB',
  },
  {
    id: 'bandung',
    label: 'Bandung (Jawa Barat)',
    cityDisplay: 'Bandung / Jawa Barat (GMT+7)',
    latitude: -6.9175,
    longitude: 107.6191,
    timeZone: 'Asia/Jakarta',
    tzOffsetHours: 7,
    tzAbbr: 'WIB',
  },
  {
    id: 'surabaya',
    label: 'Surabaya (Jawa Timur)',
    cityDisplay: 'Surabaya / Jawa Timur (GMT+7)',
    latitude: -7.2575,
    longitude: 112.7521,
    timeZone: 'Asia/Jakarta',
    tzOffsetHours: 7,
    tzAbbr: 'WIB',
  },
  {
    id: 'medan',
    label: 'Medan (Sumatera Utara)',
    cityDisplay: 'Medan / Sumatera Utara (GMT+7)',
    latitude: 3.5952,
    longitude: 98.6722,
    timeZone: 'Asia/Jakarta',
    tzOffsetHours: 7,
    tzAbbr: 'WIB',
  },
  {
    id: 'makassar',
    label: 'Makassar (Sulawesi Selatan)',
    cityDisplay: 'Makassar / Sulawesi Selatan (GMT+8)',
    latitude: -5.1477,
    longitude: 119.4327,
    timeZone: 'Asia/Makassar',
    tzOffsetHours: 8,
    tzAbbr: 'WITA',
  },
  {
    id: 'jayapura',
    label: 'Jayapura (Papua)',
    cityDisplay: 'Jayapura / Papua (GMT+9)',
    latitude: -2.5916,
    longitude: 140.669,
    timeZone: 'Asia/Jayapura',
    tzOffsetHours: 9,
    tzAbbr: 'WIT',
  },
];

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerScheduleItem {
  key: PrayerKey;
  label: string;
  time: string;
  minutesFromMidnight: number;
  astronomicalNote: string;
}

export interface RealTimePrayerSnapshot {
  prayerData: PrayerTimeData;
  items: PrayerScheduleItem[];
  activeKey: PrayerKey;
  nextKey: PrayerKey;
  nextLabel: string;
  nextTime: string;
  countdownFormatted: string;
  currentTimeFormatted: string;
  gregorianDateFormatted: string;
  tzAbbr: string;
  coordinatesLabel: string;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function sinDeg(d: number): number {
  return Math.sin(d * DEG2RAD);
}

function cosDeg(d: number): number {
  return Math.cos(d * DEG2RAD);
}

function tanDeg(d: number): number {
  return Math.tan(d * DEG2RAD);
}

function arcsinDeg(x: number): number {
  return Math.asin(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}

function arccosDeg(x: number): number {
  return Math.acos(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}

function arctanDeg(x: number): number {
  return Math.atan(x) * RAD2DEG;
}

function arctan2Deg(y: number, x: number): number {
  return Math.atan2(y, x) * RAD2DEG;
}

function fixAngle(a: number): number {
  return ((a % 360) + 360) % 360;
}

function fixHour(h: number): number {
  return ((h % 24) + 24) % 24;
}

function julianDay(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function solarPosition(jd: number): { decl: number; eqT: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sinDeg(g) + 0.020 * sinDeg(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = arctan2Deg(cosDeg(e) * sinDeg(L), cosDeg(L)) / 15;
  const eqT = q / 15 - fixHour(RA);
  const decl = arcsinDeg(sinDeg(e) * sinDeg(L));
  return { decl, eqT };
}

function hourAngleForAltitude(altitudeDeg: number, lat: number, decl: number): number {
  const cosHA =
    (sinDeg(altitudeDeg) - sinDeg(lat) * sinDeg(decl)) /
    (cosDeg(lat) * cosDeg(decl));
  return arccosDeg(cosHA) / 15;
}

function formatHourMinutes(hoursFloat: number): { str: string; totalMinutes: number } {
  const normalized = fixHour(hoursFloat + 0.5 / 60); // round to nearest minute
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  const hh = h < 10 ? `0${h}` : `${h}`;
  const mm = m < 10 ? `0${m}` : `${m}`;
  return {
    str: `${hh}:${mm}`,
    totalMinutes: h * 60 + m,
  };
}

const HIJRI_MONTHS_ID: Record<number, string> = {
  1: 'Muharram',
  2: 'Safar',
  3: 'Rabiul Awal',
  4: 'Rabiul Akhir',
  5: 'Jumadil Ula',
  6: 'Jumadil Akhir',
  7: 'Rajab',
  8: 'Syaban',
  9: 'Ramadhan',
  10: 'Syawal',
  11: 'Dzulqaidah',
  12: 'Dzulhijjah',
};

/**
 * Converts a Date to an Indonesian Hijri date string using Intl Islamic Umm al-Qura calendar,
 * with algorithmic Kuwaithi fallback if browser lacks ICU Islamic calendar support.
 */
export function formatHijriDateID(date: Date, timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    });
    const parts = formatter.formatToParts(date);
    const day = Number(parts.find(p => p.type === 'day')?.value);
    const month = Number(parts.find(p => p.type === 'month')?.value);
    const year = Number(parts.find(p => p.type === 'year')?.value);

    if (day && month && year) {
      const monthName = HIJRI_MONTHS_ID[month] || `Bulan-${month}`;
      return `${day} ${monthName} ${year} H`;
    }
  } catch {
    // Fallback below if ICU islamic-umalqura is unavailable
  }

  // Tabular fallback
  const jd = Math.floor(date.getTime() / 86400000) + 2440588;
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) +
    Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 =
    l2 -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const hMonth = Math.floor((24 * l3) / 709);
  const hDay = l3 - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;
  return `${hDay} ${HIJRI_MONTHS_ID[hMonth] || 'Muharram'} ${hYear} H`;
}

/**
 * Extracts wall-clock date/time components in a specific IANA timezone (or local runtime timezone).
 */
export function getZonedClockParts(now: Date, timeZone?: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  gregorianFormatted: string;
} {
  try {
    const dtf = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    });
    const parts = dtf.formatToParts(now);
    const getNum = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find(p => p.type === type)?.value || 0);

    const year = getNum('year');
    const month = getNum('month');
    const day = getNum('day');
    let hour = getNum('hour');
    if (hour === 24) hour = 0;
    const minute = getNum('minute');
    const second = getNum('second');

    const gregorianFormatted = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    }).format(now);

    return { year, month, day, hour, minute, second, gregorianFormatted };
  } catch {
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
      gregorianFormatted: now.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    };
  }
}

/**
 * Calculates daily prayer times following Majelis Tarjih Muhammadiyah / Kemenag RI criteria:
 * - Fajr: -20 deg (+ 2 min ihtiyati)
 * - Sunrise: -0.833 deg (- 1 min safety)
 * - Dhuhr: Solar transit (+ 2 min ihtiyati)
 * - Asr: Shafi'i 1x shadow (+ 2 min ihtiyati)
 * - Maghrib: -0.833 deg (+ 2 min ihtiyati)
 * - Isha: -18 deg (+ 2 min ihtiyati)
 */
export function calculateDailyPrayerTimes(params: {
  year: number;
  month: number;
  day: number;
  latitude: number;
  longitude: number;
  tzOffsetHours: number;
  cityDisplay: string;
  hijriDateStr: string;
}): { prayerData: PrayerTimeData; minutesMap: Record<PrayerKey, number> } {
  const { year, month, day, latitude, longitude, tzOffsetHours, cityDisplay, hijriDateStr } = params;

  // Base Julian Day around local noon
  const jdBase = julianDay(year, month, day) + 0.5 - tzOffsetHours / 24;

  // Compute refined solar position near each prayer time for sub-minute accuracy
  const solveFor = (approxLocalHour: number, altitudeFn: (decl: number) => number, direction: -1 | 0 | 1) => {
    const jdEvent = jdBase + (approxLocalHour - 12) / 24;
    const { decl, eqT } = solarPosition(jdEvent);
    const noon = fixHour(12 + tzOffsetHours - longitude / 15 - eqT);
    if (direction === 0) return noon;
    const ha = hourAngleForAltitude(altitudeFn(decl), latitude, decl);
    return noon + direction * ha;
  };

  const ihtiyati = 2 / 60; // +2 minutes standard precaution

  const fajrHour = solveFor(4.5, () => -20.0, -1) + ihtiyati;
  const sunriseHour = solveFor(5.5, () => -0.833, -1) - 1 / 60;
  const dhuhrHour = solveFor(12.0, () => 0, 0) + ihtiyati;
  const asrHour =
    solveFor(
      15.0,
      decl => arctanDeg(1 / (1 + tanDeg(Math.abs(latitude - decl)))),
      1
    ) + ihtiyati;
  const maghribHour = solveFor(18.0, () => -0.833, 1) + ihtiyati;
  const ishaHour = solveFor(19.0, () => -18.0, 1) + ihtiyati;

  const fajr = formatHourMinutes(fajrHour);
  const sunrise = formatHourMinutes(sunriseHour);
  const dhuhr = formatHourMinutes(dhuhrHour);
  const asr = formatHourMinutes(asrHour);
  const maghrib = formatHourMinutes(maghribHour);
  const isha = formatHourMinutes(ishaHour);

  return {
    prayerData: {
      fajr: fajr.str,
      sunrise: sunrise.str,
      dhuhr: dhuhr.str,
      asr: asr.str,
      maghrib: maghrib.str,
      isha: isha.str,
      city: cityDisplay,
      hijriDateStr,
    },
    minutesMap: {
      fajr: fajr.totalMinutes,
      sunrise: sunrise.totalMinutes,
      dhuhr: dhuhr.totalMinutes,
      asr: asr.totalMinutes,
      maghrib: maghrib.totalMinutes,
      isha: isha.totalMinutes,
    },
  };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function getRealTimePrayerSnapshot(params: {
  now: Date;
  latitude: number;
  longitude: number;
  tzOffsetHours: number;
  timeZone?: string;
  cityDisplay: string;
  tzAbbr: string;
}): RealTimePrayerSnapshot {
  const { now, latitude, longitude, tzOffsetHours, timeZone, cityDisplay, tzAbbr } = params;
  const clock = getZonedClockParts(now, timeZone);
  const hijriDateStr = formatHijriDateID(now, timeZone);

  const { prayerData, minutesMap } = calculateDailyPrayerTimes({
    year: clock.year,
    month: clock.month,
    day: clock.day,
    latitude,
    longitude,
    tzOffsetHours,
    cityDisplay,
    hijriDateStr,
  });

  const items: PrayerScheduleItem[] = [
    {
      key: 'fajr',
      label: 'Subuh',
      time: prayerData.fajr,
      minutesFromMidnight: minutesMap.fajr,
      astronomicalNote: 'Fajar Shadiq (-20°)',
    },
    {
      key: 'sunrise',
      label: 'Terbit',
      time: prayerData.sunrise,
      minutesFromMidnight: minutesMap.sunrise,
      astronomicalNote: 'Syuruq (-0.833°)',
    },
    {
      key: 'dhuhr',
      label: 'Dzuhur',
      time: prayerData.dhuhr,
      minutesFromMidnight: minutesMap.dhuhr,
      astronomicalNote: 'Zawalusy-Syams',
    },
    {
      key: 'asr',
      label: 'Ashar',
      time: prayerData.asr,
      minutesFromMidnight: minutesMap.asr,
      astronomicalNote: 'Bayangan 1:1',
    },
    {
      key: 'maghrib',
      label: 'Maghrib',
      time: prayerData.maghrib,
      minutesFromMidnight: minutesMap.maghrib,
      astronomicalNote: 'Terbenam Matahari',
    },
    {
      key: 'isha',
      label: 'Isya',
      time: prayerData.isha,
      minutesFromMidnight: minutesMap.isha,
      astronomicalNote: 'Syafaq Ahmar (-18°)',
    },
  ];

  const nowSeconds = clock.hour * 3600 + clock.minute * 60 + clock.second;

  // Determine currently active prayer period & next upcoming prayer
  let activeKey: PrayerKey = 'isha';
  let nextIndex = 0;

  if (nowSeconds < minutesMap.fajr * 60) {
    activeKey = 'isha';
    nextIndex = 0; // next is Subuh today
  } else if (nowSeconds < minutesMap.sunrise * 60) {
    activeKey = 'fajr';
    nextIndex = 1;
  } else if (nowSeconds < minutesMap.dhuhr * 60) {
    activeKey = 'sunrise';
    nextIndex = 2;
  } else if (nowSeconds < minutesMap.asr * 60) {
    activeKey = 'dhuhr';
    nextIndex = 3;
  } else if (nowSeconds < minutesMap.maghrib * 60) {
    activeKey = 'asr';
    nextIndex = 4;
  } else if (nowSeconds < minutesMap.isha * 60) {
    activeKey = 'maghrib';
    nextIndex = 5;
  } else {
    activeKey = 'isha';
    nextIndex = 0; // next is Subuh tomorrow
  }

  const nextItem = items[nextIndex];
  let diffSeconds = nextItem.minutesFromMidnight * 60 - nowSeconds;
  if (diffSeconds <= 0) {
    // Tomorrow's Fajr
    const tomorrow = new Date(now.getTime() + 86400000);
    const tClock = getZonedClockParts(tomorrow, timeZone);
    const tomorrowCalc = calculateDailyPrayerTimes({
      year: tClock.year,
      month: tClock.month,
      day: tClock.day,
      latitude,
      longitude,
      tzOffsetHours,
      cityDisplay,
      hijriDateStr,
    });
    diffSeconds = 86400 - nowSeconds + tomorrowCalc.minutesMap.fajr * 60;
  }

  const cdHours = Math.floor(diffSeconds / 3600);
  const cdMins = Math.floor((diffSeconds % 3600) / 60);
  const cdSecs = diffSeconds % 60;

  return {
    prayerData,
    items,
    activeKey,
    nextKey: nextItem.key,
    nextLabel: nextItem.label,
    nextTime: nextItem.time,
    countdownFormatted: `${pad2(cdHours)}:${pad2(cdMins)}:${pad2(cdSecs)}`,
    currentTimeFormatted: `${pad2(clock.hour)}:${pad2(clock.minute)}:${pad2(clock.second)}`,
    gregorianDateFormatted: clock.gregorianFormatted,
    tzAbbr,
    coordinatesLabel: `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'LU' : 'LS'}, ${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'BT' : 'BB'}`,
  };
}
