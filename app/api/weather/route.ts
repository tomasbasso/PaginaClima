import { connection } from 'next/server'
import { getWeatherSnapshot } from '@/lib/weather/snapshot'

export const runtime = 'nodejs'

// Rendered per request over cached sources, like the pages. Deployment info lives in /api/health.
export async function GET() {
  await connection()
  return Response.json(await getWeatherSnapshot())
}
