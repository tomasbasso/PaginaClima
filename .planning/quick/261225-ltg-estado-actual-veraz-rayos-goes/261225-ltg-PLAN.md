---
phase: quick-261225-ltg
plan: 01
type: quick
files_modified:
  - lib/weather/lightning.ts
  - lib/sources/goesGlm.ts
  - lib/weather/snapshot.ts
  - components/client/Freshness.tsx
  - app/page.tsx
  - app/pronostico/page.tsx
  - app/cielo/page.tsx
  - app/api/weather/route.ts
---

# Estado actual veraz: los rayos observados ganan sobre el modelo

2026-12-25, 18:15 ART: tormenta eléctrica sobre Winifreda (GOES-19 GLM: 20 rayos a menos de 10 km en
30 min) y la app decía "Casi despejado", 0 mm. El dueño pidió un único estado, el más verídico.

## Decisiones

- ≥ 2 rayos a ≤ 15 km en los últimos 15 min → código 95 en `now` y en la hora en curso. Se resuelve
  en el snapshot: etiqueta, cielo, titular, OG y /api/weather salen del mismo dato.
- Solo evidencia positiva: sin rayos, o con la descarga fallida, manda el modelo. Nunca "despejado".
- La vigencia se mide contra la hora de cada rayo, no contra la de la descarga.
- El METAR de Santa Rosa (40 km al sur) no se usa: no es Winifreda.
- Las páginas dejan de ser ISR: la primera visita tras semanas sin uso recibía el HTML del 2 de
  noviembre. Los datos siguen en la Data Cache, así que no hay un pedido a las fuentes por visita.

## Verificación

vitest, eslint, tsc, build, y la app corriendo con datos reales.
