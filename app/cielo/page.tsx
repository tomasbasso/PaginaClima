// /cielo (D-06, D-09): compact sky with the header and title, the 120px Pampa horizon, and the
// blocks on ground (D-06: Sol y luna → Lluvia acumulada → Satélite). Rendered per
// visit over cached sources, never throws (DATA-03). The snapshot only drives the sky; sun and moon are local suncalc math, no network.
// Rain comes from server-cached ERA5 + past_days (getRainData never throws; D-10). The satellite
// pass comes from the server-cached GIBS adapter (getSatelliteSafe returns null on failure; D-07).
import { connection } from 'next/server'
import { LluviaAcumulada } from '@/components/cielo/LluviaAcumulada'
import { Satelite } from '@/components/cielo/Satelite'
import { SolLuna } from '@/components/cielo/SolLuna'
import { CieloHead } from '@/components/cielo/CieloHead'
import { Hero } from '@/components/Hero'
import { getRainData } from '@/lib/rain/series'
import { buildRainView } from '@/lib/rain/view'
import { pageMetadata } from '@/lib/seo'
import { satelliteView } from '@/lib/satellite/frame'
import { getSatelliteSafe } from '@/lib/satellite/latest'
import { moonInfo } from '@/lib/sky/moon'
import { skyFromSnapshot } from '@/lib/sky/state'
import { sunDay } from '@/lib/sky/sun'
import { getWeatherSnapshot } from '@/lib/weather/snapshot'

export const metadata = pageMetadata({
  path: '/cielo',
  title: { absolute: 'Lluvia, satélite, sol y luna en Winifreda' },
  description:
    'Lluvia acumulada en Winifreda frente a lo normal, imagen satelital GOES de nubes y tormentas, salida y puesta del sol y fase lunar de hoy.',
})

export default async function CieloPage() {
  await connection() // rendered per visit: ISR handed the first visitor whatever was last built
  const [snapshot, rain, latest] = await Promise.all([
    getWeatherSnapshot(),
    getRainData(),
    getSatelliteSafe(),
  ])
  const now = new Date() // server render instant
  const sky = skyFromSnapshot(snapshot, now)

  return (
    <Hero
      sky={sky}
      compact
      below={
        // divide-y draws the hairline between blocks (48 + hairline + 32).
        <div className="divide-y divide-ink/12">
          <SolLuna sun={sunDay(now)} moon={moonInfo(now)} />
          <LluviaAcumulada view={buildRainView(rain, now)} />
          <Satelite view={satelliteView(latest, now)} />
        </div>
      }
    >
      <CieloHead renderedAt={now.toISOString()} />
    </Hero>
  )
}
