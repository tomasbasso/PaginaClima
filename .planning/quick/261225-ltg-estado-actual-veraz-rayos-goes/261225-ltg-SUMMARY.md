---
phase: quick-261225-ltg
plan: 01
status: complete
---

# Resumen

- "Ahora" pasa a "Tormenta" cuando GOES-19 ve rayos sobre Winifreda, aunque el modelo diga despejado.
- Verificado con la tormenta real del 2026-12-25: build local, 18:29 ART, etiqueta, titular y cielo
  coinciden. 1004 tests, eslint, tsc y build en verde.
- Fixture real: `goes-glm-storm.nc` (21:22:40 UTC, 3 rayos a menos de 15 km).

## Límites

- Temperatura, viento y milímetros siguen siendo del modelo: no encontré una estación pública en Winifreda.
- Lluvia sin rayos no se puede confirmar por observación.
- Medido en producción (gru1): 2,6 s la visita que descarga los rayos, 0,2 s el resto. Tope: 5 s.
- La imagen para compartir (OG) sigue siendo ISR.
- next 16.4.3 tiene avisos moderados de seguridad; se corrigen en 16.5.3.
- 18:33 ART: el dueño vio solo llovizna mientras había rayos a 7–10 km; la app seguía en "Tormenta" y
  el modelo decía "Algo nublado". La llovizna no tiene fuente observada: el producto de lluvia de
  GOES-19 (ABI-L2-RRQPEF) no publica desde el 2026-11-02 y el de nubes pesa 25 MB por imagen.
- Ajuste del mismo día: "Tormenta" solo con ≥ 2 rayos a ≤ 6 km en 10 min; hasta 15 km dice "Tormenta
  cerca", con cielo cubierto y sin lluvia. Con los rayos del día, "Tormenta" va de 18:13 a 18:32.
  Calibrado con una sola tormenta.
