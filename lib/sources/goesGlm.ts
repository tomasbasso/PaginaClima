import 'server-only'
import { File as Hdf5File } from 'jsfive'
import { unstable_cache } from 'next/cache'
import { z } from 'zod'
import { GLM_BUCKET_URL, TTL, USER_AGENT } from '@/lib/config'
import { kmToTown, type Flash } from '@/lib/weather/lightning'
import { SourceError, type Cached } from './errors'

// GOES-19 lightning mapper (NOAA open data on S3, no key). One NetCDF-4 file every 20 s with every
// flash of the hemisphere, published about 30 s later. Only the flashes near the town are kept.

const PREFIX = 'GLM-L2-LCFA/'
const WINDOW_MS = 10 * 60_000
const MAX_FILES = 33
const CONCURRENCY = 16
const KEEP_KM = 60
/** For the whole refresh: what arrived by then is used, because flashes only add evidence. */
const DEADLINE_MS = 5_000

const pad = (n: number, width: number) => String(n).padStart(width, '0')

/** Keys sort by time (year/day/hour/start), so one listing covers the window across any hour. */
export function glmStartAfter(ms: number): string {
  const d = new Date(ms)
  const year = d.getUTCFullYear()
  const day = pad(Math.floor((ms - Date.UTC(year, 0, 1)) / 86_400_000) + 1, 3)
  const hour = pad(d.getUTCHours(), 2)
  const time = `${hour}${pad(d.getUTCMinutes(), 2)}${pad(d.getUTCSeconds(), 2)}`
  return `${PREFIX}${year}/${day}/${hour}/OR_GLM-L2-LCFA_G19_s${year}${day}${time}`
}

/** Start instant from `_sYYYYDDDHHMMSSt`, or null if the key has another shape. */
export function glmKeyTime(key: string): number | null {
  const m = /_s(\d{4})(\d{3})(\d{2})(\d{2})(\d{2})\d_/.exec(key)
  if (!m) return null
  const [year, day, h, min, s] = m.slice(1).map(Number)
  return Date.UTC(year, 0, day, h, min, s)
}

const Coordinates = z.array(z.number())

/** Flashes of one file near the town. `flash_quality_flag` 0 = good. Throws on another layout. */
export function parseGlmFile(buffer: ArrayBuffer, atMs: number): Flash[] {
  const file = new Hdf5File(buffer, 'glm.nc')
  const read = (name: string) => Coordinates.parse(Array.from(file.get(name).value as ArrayLike<number>))
  const lat = read('flash_lat')
  const lon = read('flash_lon')
  const quality = read('flash_quality_flag')
  if (lat.length !== lon.length || lat.length !== quality.length) throw new Error('length mismatch')
  return lat
    .map((value, i) => ({ atMs, km: kmToTown(value, lon[i]), good: quality[i] === 0 }))
    .filter((f) => f.good && f.km <= KEEP_KM)
    .map(({ km }) => ({ atMs, km: Math.round(km * 10) / 10 }))
}

async function glmFetch(url: string, signal: AbortSignal): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': USER_AGENT }, signal })
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    throw new SourceError(
      'goes-glm',
      name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network',
    )
  }
  if (!res.ok) throw new SourceError('goes-glm', `http_${res.status}`)
  return res
}

/** Fails only when nothing could be read; a few missing files just mean fewer flashes. */
export async function fetchLightningRaw(nowMs: number): Promise<Cached<Flash[]>> {
  const signal = AbortSignal.timeout(DEADLINE_MS)
  const query = new URLSearchParams({
    'list-type': '2',
    prefix: PREFIX,
    'start-after': glmStartAfter(nowMs - WINDOW_MS),
    'max-keys': '60',
  })
  const listing = await glmFetch(`${GLM_BUCKET_URL}/?${query}`, signal)
  const xml = await listing.text().catch(() => {
    throw new SourceError('goes-glm', 'network')
  })
  const keys = [...xml.matchAll(/<Key>([\w/.-]+\.nc)<\/Key>/g)].map((m) => m[1])
  if (keys.length === 0) throw new SourceError('goes-glm', 'schema')

  const queue = keys.slice(-MAX_FILES).reverse() // newest first: the deadline drops the oldest
  const total = queue.length
  const flashes: Flash[] = []
  let read = 0
  let lastError = new SourceError('goes-glm', 'schema')
  const worker = async () => {
    for (let key = queue.shift(); key; key = queue.shift()) {
      const atMs = glmKeyTime(key)
      if (atMs === null) continue
      try {
        const res = await glmFetch(`${GLM_BUCKET_URL}/${key}`, signal)
        flashes.push(...parseGlmFile(await res.arrayBuffer(), atMs))
        read++
      } catch (err) {
        lastError = err instanceof SourceError ? err : new SourceError('goes-glm', 'schema')
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  if (read === 0) throw lastError

  console.info(`[upstream] goes-glm fetched ${read}/${total} files`)
  return { data: flashes.sort((a, b) => a.atMs - b.atMs), fetchedAt: new Date().toISOString() }
}

/**
 * One download per TTL bucket, awaited. No readThrough here: its stale-then-fresh pair would
 * download twice, and a last-good value is worthless once it is older than STORM_ACTIVE_MS.
 */
export const getLightning = unstable_cache(
  (bucket: number) => {
    void bucket
    return fetchLightningRaw(Date.now())
  },
  ['goes-glm', 'v1'],
  { revalidate: TTL.goesGlm, tags: ['goes-glm'] },
)
