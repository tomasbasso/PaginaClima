// Observed lightning → current state. Pure: callers pass `nowMs`.
// Positive evidence only: no flashes means "unknown", so the model stays; it never means "clear".
import { SCHEMA_GEO } from '@/lib/config'
import type { NowData, WeatherSnapshot } from './types'
import { describeWeather } from './wmo'

/** One flash seen by the satellite. `atMs` is the start of its 20 s file. */
export type Flash = { atMs: number; km: number }

/** About as far as thunder is heard, and wider than the sensor's ~8 km pixel. */
export const STORM_RADIUS_KM = 15
/** A single flash can be a sensor artifact. */
export const STORM_MIN_FLASHES = 2
/** Measured against each flash, never against the fetch, so an old cache entry cannot claim a storm. */
export const STORM_ACTIVE_MS = 15 * 60_000

/**
 * Closer than this the storm is on the town. Set with 2026-12-25: it gives 18:13–18:32, and the
 * owner reported the storm at 18:22, drizzle at 18:33 and no rain at 18:39. One storm only, and
 * finer than the sensor's pixel, so expect to tune it.
 */
export const OVERHEAD_RADIUS_KM = 6
export const OVERHEAD_ACTIVE_MS = 10 * 60_000

const WMO_THUNDERSTORM = 95
const WMO_OVERCAST = 3
const HOUR_MS = 3_600_000
const EARTH_KM = 6371
const RAD = Math.PI / 180

/** Distance to the town. Equirectangular: the error is negligible at this scale. */
export function kmToTown(lat: number, lon: number): number {
  const x = (lon - SCHEMA_GEO.longitude) * RAD * Math.cos(SCHEMA_GEO.latitude * RAD)
  const y = (lat - SCHEMA_GEO.latitude) * RAD
  return Math.hypot(x, y) * EARTH_KM
}

export type ObservedStorm = { kind: 'overhead' | 'near'; atMs: number }

/** Storm over the town, storm around it, or null when there is no evidence of either. */
export function observedStorm(flashes: readonly Flash[], nowMs: number): ObservedStorm | null {
  const within = (km: number, ageMs: number) =>
    flashes.filter((f) => f.km <= km && f.atMs <= nowMs && nowMs - f.atMs <= ageMs)
  const near = within(STORM_RADIUS_KM, STORM_ACTIVE_MS)
  if (near.length < STORM_MIN_FLASHES) return null
  const overhead = within(OVERHEAD_RADIUS_KM, OVERHEAD_ACTIVE_MS).length >= STORM_MIN_FLASHES
  return { kind: overhead ? 'overhead' : 'near', atMs: Math.max(...near.map((f) => f.atMs)) }
}

/**
 * Overrides the model in `now` and in the current hour (the headline reads the hours).
 * Overhead: thunderstorm; a model code that already says so is kept, because 96 and 99 add hail.
 * Near: overcast, so the sky draws no rain over a town where the storm is not.
 * The model's 0 mm goes too, because it belongs to the state that was just ruled out.
 */
export function applyLightning(
  s: WeatherSnapshot,
  flashes: readonly Flash[],
  nowMs: number,
): WeatherSnapshot {
  const storm = observedStorm(flashes, nowMs)
  if (!s.now || !storm) return s
  const observed = (code: number | null) => {
    if (storm.kind === 'near') return WMO_OVERCAST
    return code !== null && code >= WMO_THUNDERSTORM ? code : WMO_THUNDERSTORM
  }
  return {
    ...s,
    now: {
      ...s.now,
      weatherCode: observed(s.now.weatherCode),
      precipMm: storm.kind === 'near' ? null : s.now.precipMm || null,
      storm: storm.kind,
      stormSeenAt: new Date(storm.atMs).toISOString(),
    },
    hourly48: s.hourly48.map((p) => {
      const start = Date.parse(p.time)
      const current = start <= nowMs && nowMs < start + HOUR_MS
      return current ? { ...p, weatherCode: observed(p.weatherCode) } : p
    }),
  }
}

/** Label of the current state. WMO has no code for a storm in the surroundings. */
export function currentLabel(
  now: Pick<NowData, 'weatherCode' | 'storm'>,
  opts: { night: boolean },
): string | null {
  return now.storm === 'near' ? 'Tormenta cerca' : describeWeather(now.weatherCode, opts).label
}
