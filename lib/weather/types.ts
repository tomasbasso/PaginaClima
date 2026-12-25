// WeatherSnapshot contract: the single shape consumed by the page, /api/weather,
// the service worker (phase 6) and the alerts cron (phase 7).

import type { Verdict } from '@/lib/forecast/agreement'
import type { EnsembleDay } from '@/lib/forecast/ensemble'

export type SourceId =
  | 'open-meteo'
  | 'met-norway'
  | 'open-meteo-archive'
  | 'nasa-gibs'
  | 'open-meteo-ensemble'
  | 'open-meteo-models'
  | 'goes-glm'

/** 'stale' = a refresh attempt actually failed (never mere age). */
export type SourceStatus = 'ok' | 'stale' | 'error'

export interface SourceInfo {
  id: SourceId
  status: SourceStatus
  fetchedAt: string | null
  errorCode?: string
}

/** tempC, weatherCode and isDay are always present; the rest may be null upstream (WR-09). */
export interface NowData {
  time: string // ISO with -03:00 offset
  tempC: number
  feelsC: number | null
  humidityPct: number | null
  pressureHpa: number | null // pressure_msl
  windKmh: number | null
  gustKmh: number | null
  windDirDeg: number | null
  weatherCode: number
  isDay: 0 | 1
  precipMm: number | null
  /** Set only when observed lightning decided weatherCode: over the town, or around it. */
  storm?: 'overhead' | 'near'
  /** Instant of the latest nearby flash, set together with `storm`. */
  stormSeenAt?: string
}

export interface HourlyPoint {
  time: string
  tempC: number | null
  feelsC: number | null
  precipMm: number | null
  weatherCode: number | null
  windKmh: number | null
  gustKmh: number | null
  windDirDeg: number | null
  humidityPct: number | null
  isDay: number | null
}

export interface DailyPoint {
  date: string // local key "YYYY-MM-DD", taken verbatim from daily.time
  weatherCode: number | null
  tMaxC: number | null
  tMinC: number | null
  precipSumMm: number | null
  sunrise: string
  sunset: string
  gustMaxKmh: number | null
}

/**
 * Per-day aggregate only: the snapshot is public through /api/weather, so raw members and values per
 * model never enter (D-18). `ensemble` is null when it has no data that day; `verdict` is 'sinDato'
 * when the models failed or nobody votes that day.
 */
export interface DayConfidence {
  date: string
  ensemble: Omit<EnsembleDay, 'date'> | null
  verdict: Verdict
  voters: number
}

export interface WeatherSnapshot {
  generatedAt: string // ISO UTC, Date.now() at build of the snapshot
  now: NowData | null
  hourly48: HourlyPoint[]
  daily: DailyPoint[]
  sources: SourceInfo[] // sources[0] is always 'open-meteo'
  confidence: DayConfidence[] // [] when the ensemble and the models failed with no last-good
}
