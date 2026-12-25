import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchLightningRaw, glmKeyTime, glmStartAfter, parseGlmFile } from './goesGlm'

vi.mock('next/cache', () => ({
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}))

// Real file: 2026-12-25 21:22:40–21:23:00 UTC, storm over Winifreda.
const bytes = readFileSync(
  fileURLToPath(new URL('./__fixtures__/goes-glm-storm.nc', import.meta.url)),
)
const storm = new Uint8Array(bytes).buffer
const AT = Date.UTC(2026, 11, 25, 21, 22, 40)
const NOW = AT + 60_000
const KEY =
  'GLM-L2-LCFA/2026/359/21/OR_GLM-L2-LCFA_G19_s20263592122400_e20263592123000_c20263592123023.nc'
const OTHER = KEY.replace('s20263592122400', 's20263592123000')

function stub(files: (key: string) => Response, keys = [KEY, OTHER]) {
  const fn = vi.fn(async (input: unknown) => {
    const url = new URL(String(input))
    if (!url.search) return files(url.pathname.slice(1))
    return new Response(keys.map((k) => `<Contents><Key>${k}</Key></Contents>`).join(''))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

beforeEach(() => void vi.spyOn(console, 'info').mockImplementation(() => {}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('keys', () => {
  it('reads the start instant and round-trips with the listing cursor', () => {
    expect(glmKeyTime(KEY)).toBe(AT)
    expect(KEY.startsWith(glmStartAfter(AT))).toBe(true)
    expect(glmKeyTime('other.nc')).toBeNull()
  })
  it('crosses the year', () => {
    expect(glmStartAfter(Date.UTC(2027, 0, 1, 0, 0, 5))).toContain('/2027/001/00/')
  })
})

it('parses the real file and keeps only nearby flashes', () => {
  const flashes = parseGlmFile(storm, AT)
  expect(flashes.length).toBeGreaterThan(0)
  expect(flashes.every((f) => f.km <= 60 && f.atMs === AT)).toBe(true)
  expect(flashes.filter((f) => f.km <= 15)).toHaveLength(3)
})

describe('fetchLightningRaw', () => {
  it('uses the files that arrive when one fails', async () => {
    stub((key) => (key === KEY ? new Response(storm) : new Response('', { status: 503 })))
    const { data } = await fetchLightningRaw(NOW)
    expect(data).toEqual(parseGlmFile(storm, AT))
  })
  it('throws when no file could be read, so nothing is cached', async () => {
    stub(() => new Response('', { status: 503 }))
    await expect(fetchLightningRaw(NOW)).rejects.toMatchObject({ code: 'http_503' })
    stub(() => new Response('not hdf5'))
    await expect(fetchLightningRaw(NOW)).rejects.toMatchObject({ code: 'schema' })
  })
  it('throws on an empty listing', async () => {
    stub(() => new Response(storm), [])
    await expect(fetchLightningRaw(NOW)).rejects.toMatchObject({ code: 'schema' })
  })
})
