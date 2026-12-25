import { describe, expect, it } from 'vitest'
import { skyFromSnapshot } from '@/lib/sky/state'
import { buildHeadline } from '@/lib/forecast/headline'
import { applyLightning, currentLabel, kmToTown, observedStorm, type Flash } from './lightning'
import type { HourlyPoint, WeatherSnapshot } from './types'

// 2026-12-25 18:24 ART: storm over the town while the model said code 1 and 0 mm.
const NOW = Date.parse('2026-12-25T21:24:00Z')
const MIN = 60_000
const at = (min: number, km: number): Flash => ({ atMs: NOW - min * MIN, km })
const storm = [at(5, 3.3), at(3, 4.9), at(2, 3.5)]

const hour = (h: number): HourlyPoint => ({
  time: `2026-12-25T${h}:00:00-03:00`,
  tempC: 24,
  feelsC: 25,
  precipMm: 0,
  weatherCode: 1,
  windKmh: 9,
  gustKmh: 29,
  windDirDeg: 164,
  humidityPct: 69,
  isDay: 1,
})
const snapshot: WeatherSnapshot = {
  generatedAt: new Date(NOW).toISOString(),
  now: {
    time: '2026-12-25T18:15:00-03:00',
    tempC: 24.4,
    feelsC: 26.2,
    humidityPct: 69,
    pressureHpa: 1003.2,
    windKmh: 9.3,
    gustKmh: 29.2,
    windDirDeg: 164,
    weatherCode: 1,
    isDay: 1,
    precipMm: 0,
  },
  hourly48: [18, 19, 20, 21, 22, 23].map(hour),
  daily: [],
  sources: [],
  confidence: [],
}

const near = [at(4, 9.9), at(1, 13.6)]

describe('observedStorm', () => {
  it('tells a storm over the town from one around it', () => {
    expect(observedStorm(storm, NOW)).toEqual({ kind: 'overhead', atMs: NOW - 2 * MIN })
    expect(observedStorm(near, NOW)).toEqual({ kind: 'near', atMs: NOW - MIN })
  })
  it('downgrades to near once the close flashes are over 10 min old', () => {
    expect(observedStorm([at(11, 2), at(12, 3), ...near], NOW)?.kind).toBe('near')
  })
  it('one close flash is not enough for overhead', () => {
    expect(observedStorm([at(1, 2), ...near], NOW)?.kind).toBe('near')
  })
  it.each([
    ['no flashes', []],
    ['a single flash', [at(1, 2)]],
    ['a storm 40 km away, at Santa Rosa', [at(1, 40), at(2, 41), at(3, 39)]],
    ['old flashes', [at(16, 2), at(20, 3)]],
  ])('is null with %s', (_, flashes) => {
    expect(observedStorm(flashes, NOW)).toBeNull()
  })
})

describe('applyLightning', () => {
  it('overrides the clear model in now, the current hour and the headline', () => {
    const s = applyLightning(snapshot, storm, NOW)
    expect(s.now).toMatchObject({ weatherCode: 95, precipMm: null, tempC: 24.4 })
    expect(s.hourly48.map((p) => p.weatherCode)).toEqual([95, 1, 1, 1, 1, 1])
    expect(buildHeadline(snapshot, new Date(NOW))).toBe('Tarde despejada')
    expect(buildHeadline(s, new Date(NOW))).toBe('Tormenta ahora')
  })
  it.each([1, 63, 95])('near: same words everywhere and no rain in the sky (model code %i)', (code) => {
    const model = { ...snapshot, now: { ...snapshot.now!, weatherCode: code, precipMm: 2 } }
    const s = applyLightning(model, near, NOW)
    expect(currentLabel(s.now!, { night: false })).toBe('Tormenta cerca')
    expect(buildHeadline(s, new Date(NOW))).toBe('Tormenta cerca')
    expect(skyFromSnapshot(s, new Date(NOW)).weather).toBe('cubierto')
  })
  it('leaves the snapshot untouched without evidence', () => {
    expect(applyLightning(snapshot, [], NOW)).toBe(snapshot)
  })
  it('keeps hail codes from the model', () => {
    const hail = { ...snapshot, now: { ...snapshot.now!, weatherCode: 96 } }
    expect(applyLightning(hail, storm, NOW).now?.weatherCode).toBe(96)
  })
  it('does not invent current data', () => {
    expect(applyLightning({ ...snapshot, now: null }, storm, NOW).now).toBeNull()
  })
})

it('measures distance to the town (Santa Rosa airport is about 41 km away)', () => {
  expect(kmToTown(-36.593, -64.28)).toBeCloseTo(40.9, 0)
})
