// Observed lightning → current state. Pure: callers pass `nowMs`.
// Positive evidence only: no flashes means "unknown", so the model stays; it never means "clear".
import { SCHEMA_GEO } from '@/lib/config'
import type { WeatherSnapshot } from './types'

/** One flash seen by the satellite. `atMs` is the start of its 20 s file. */
export type Flash = { atMs: number; km: number }

/** About as far as thunder is heard, and wider than the sensor's ~8 km pixel. */
export const STORM_RADIUS_KM = 15
/** A single flash can be a sensor artifact. */
export const STORM_MIN_FLASHES = 2
/** Measured against each flash, never against the fetch, so an old cache entry cannot claim a storm. */
export const STORM_ACTIVE_MS = 15 * 60_000

const WMO_THUNDERSTORM = 95
const HOUR_MS = 3_600_000
const EARTH_KM = 6371
const RAD = Math.PI / 180

/** Distance to the town. Equirectangular: the error is negligible at this scale. */
export function kmToTown(lat: number, lon: number): number {
  const x = (lon - SCHEMA_GEO.longitude) * RAD * Math.cos(SCHEMA_GEO.latitude * RAD)
  const y = (lat - SCHEMA_GEO.latitude) * RAD
  return Math.hypot(x, y) * EARTH_KM
}

/** Instant of the latest nearby flash when there is a storm over the town, null otherwise. */
export function observedStormAt(flashes: readonly Flash[], nowMs: number): number | null {
  const near = flashes.filter(
    (f) => f.km <= STORM_RADIUS_KM && f.atMs <= nowMs && nowMs - f.atMs <= STORM_ACTIVE_MS,
  )
  return near.length >= STORM_MIN_FLASHES ? Math.max(...near.map((f) => f.atMs)) : null
}

/**
 * Overrides the model where it is contradicted, in `now` and in the current hour (the headline
 * reads the hours). A model code that already says thunderstorm is kept: 96 and 99 add hail.
 * The model's 0 mm goes too, because it belongs to the state that was just ruled out.
 */
export function applyLightning(
  s: WeatherSnapshot,
  flashes: readonly Flash[],
  nowMs: number,
): WeatherSnapshot {
  const at = observedStormAt(flashes, nowMs)
  if (!s.now || at === null) return s
  const storm = (code: number | null) => (code !== null && code >= 95 ? code : WMO_THUNDERSTORM)
  return {
    ...s,
    now: {
      ...s.now,
      weatherCode: storm(s.now.weatherCode),
      precipMm: s.now.precipMm || null,
      stormSeenAt: new Date(at).toISOString(),
    },
    hourly48: s.hourly48.map((p) => {
      const start = Date.parse(p.time)
      const current = start <= nowMs && nowMs < start + HOUR_MS
      return current ? { ...p, weatherCode: storm(p.weatherCode) } : p
    }),
  }
}
