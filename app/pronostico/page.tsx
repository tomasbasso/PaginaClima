// /pronostico (FCST-02): compact sky with the header and title, the 120px Pampa horizon, and the
// 7/14-day list on ground. Rendered per visit over the same cached snapshot as the home, never
// throws (DATA-03).
import { connection } from 'next/server'
import { Hero } from '@/components/Hero'
import { NoData } from '@/components/NoData'
import { Pronostico } from '@/components/Pronostico'
import { DailySection } from '@/components/DailySection'
import { RetryButton } from '@/components/client/RetryButton'
import { confidenceNotice } from '@/lib/forecast/confidenceNotice'
import { buildDailyRows } from '@/lib/forecast/daily'
import { pageMetadata } from '@/lib/seo'
import { skyFromSnapshot } from '@/lib/sky/state'
import { getWeatherSnapshot } from '@/lib/weather/snapshot'
import { selectAhoraVariant } from '@/lib/weather/status'

// Absolute titles (not the layout template) keep them within 60 chars.
export const metadata = pageMetadata({
  path: '/pronostico',
  title: { absolute: 'Pronóstico extendido en Winifreda, La Pampa' },
  description:
    'Pronóstico extendido de 7 a 14 días para Winifreda, La Pampa: máximas y mínimas, probabilidad real de lluvia y cuánto coinciden los modelos, en hora argentina.',
})

export default async function PronosticoPage() {
  await connection() // rendered per visit: ISR handed the first visitor whatever was last built
  const snapshot = await getWeatherSnapshot()
  const now = new Date() // server render instant
  const renderedAt = now.toISOString()
  const sky = skyFromSnapshot(snapshot, now)
  const variant = selectAhoraVariant(snapshot)
  // Past days of a stale snapshot are dropped here (D-12): the first row is always today (ART).
  const rows = buildDailyRows(snapshot.daily, now, snapshot.confidence)

  return (
    <Hero
      sky={sky}
      compact
      below={
        rows.length > 0 ? (
          <DailySection rows={rows} notice={confidenceNotice(snapshot.sources, now, rows[0])} />
        ) : (
          <div className="pb-12 pt-8">
            <NoData action={<RetryButton />} />
          </div>
        )
      }
    >
      <Pronostico snapshot={snapshot} renderedAt={renderedAt} variant={rows.length > 0 ? variant : 'empty'} />
    </Hero>
  )
}
