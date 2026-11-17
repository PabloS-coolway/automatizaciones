Tarea: AUTO-44 — Etiquetas: GOAL NAV/ROS mezclan referencia vieja y nueva según la talla ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-44))

## Why

Cuando un modelo se re-referencia en SAP, el maestro guarda la referencia vieja y la nueva para el mismo modelo,
color y talla. Al generar el fichero de etiquetas, el programa no mira qué referencia trae el pedido y elige una u
otra según qué fila tenga más códigos o cuál entró primero. Silvia lo detectó el 17-nov-2026: en GOAL NAV las tallas
42, 43 y 45 salieron con la referencia vieja (8643602) y el resto con la nueva (8643956); en GOAL ROS solo la 38 y
la 39 salieron con la nueva (7633551) y el resto con la vieja (7633403). Una etiqueta con la referencia y el código
equivocados llega a tienda y a almacén con un código de barras que no corresponde.

## What Changes

- Si para un mismo modelo, color, talla y género hay varias referencias en el maestro, se usa la que coincide con
  la referencia del pedido (sin tener en cuenta el tercer dígito, que en SAP es 0 y en el maestro es el color).
- Los códigos (EAN13, UPC, CODE128 y SKU) salen siempre de esa misma referencia: nunca se toma el código de la
  referencia vieja para completar la nueva. Si a la nueva le falta un código, se reporta como faltante.
- Si ninguna referencia del maestro coincide con la del pedido (p. ej. BARESI FUX, que cambia de referencia en la
  talla 42), se mantiene el comportamiento de hoy.
- No hace falta borrar las referencias antiguas del maestro.

## Capabilities

### New Capabilities
- `generacion-etiquetas`: cómo se resuelve en el maestro cada línea del pedido al generar el fichero de etiquetas
  (qué referencia y qué códigos lleva cada talla).

### Modified Capabilities

## Criterios de aceptación

1. Un pedido de GOAL NAV con la referencia nueva 8643956 sale con 8643956 y sus códigos en TODAS las tallas
   (40 a 46), aunque el maestro también tenga la vieja 8643602.
2. Un pedido de GOAL ROS con la referencia nueva 7633551 sale con 7633551 en todas sus tallas.
3. Si se genera un pedido antiguo que todavía trae la referencia vieja, sale con la vieja.
4. Si a la referencia del pedido le falta el EAN13 (o el UPC en USA) en el maestro, esa talla aparece en
   «faltantes»; no se rellena con el código de la referencia antigua.
5. Los pedidos que hoy salen bien (p. ej. NILO BRW del pedido 4603418, BARESI FUX con su cambio de referencia en
   la 42) siguen saliendo igual, con el mismo cuadre de pares.

## Fuera de alcance

- Limpiar o borrar del maestro las referencias antiguas.
- Avisar en pantalla de qué modelos tienen dos referencias (se puede pedir aparte si Silvia lo quiere).
- Lo de varias marcas (Ulanka, Musse&Cloud): va en AUTO-45.

## Impact

- Herramienta de Etiquetas (API `apps/etiquetas-coolway-api`): `MasterIndex` y `buildLabels`. Afecta a la
  generación con el maestro de la base de datos y con un Excel subido; la carga del maestro no cambia.
- Lo nota Silvia (operaciones) al generar etiquetas de modelos re-referenciados; y almacén y tiendas, que reciben
  las etiquetas. Todos los destinos (Valencia, USA, Italia, UK, Costa Rica).
