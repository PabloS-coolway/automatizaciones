## Why

AUTO-82, paso 2 de la épica AUTO-80: las apps del grupo pasan a tener su subdominio de grupoyorga.com
(tareas, catalogos, carteleria y yorgi), como ya tenían ventas y gastos. Las tarjetas de la portada del panel
siguen apuntando a las direcciones …ondigitalocean.app y deben llevar a las nuevas.

## What Changes

- Las tarjetas de Tareas, Catálogos, Cartelería y Yorgi abren https://tareas.grupoyorga.com,
  https://catalogos.grupoyorga.com, https://carteleria.grupoyorga.com y https://yorgi.grupoyorga.com.
- Fuera del repo (hecho el 27-dic-2026): CNAME en Arsys, dominio en cada app de DigitalOcean, APP_URL de Tareas
  y TAREAS_URL de gastos y Yorgi a la dirección nueva; cada repo lleva su app.yaml en un PR aparte.
- Las direcciones …ondigitalocean.app siguen funcionando.

## Impact

- `apps/etiquetas-coolway-web/src/domain/modulos.ts` (APPS_GRUPO).
- Spec `portada-modulos`: escenario nuevo con las direcciones de las apps.
