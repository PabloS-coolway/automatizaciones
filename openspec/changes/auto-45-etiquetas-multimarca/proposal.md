Tarea: AUTO-45 — REQ Etiquetas multimarca: Ulanka y Musse&Cloud + base unificada desde prepedido ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-45))

## Why

La herramienta de Etiquetas solo conoce Coolway, pero el grupo también compra calzado de Ulanka y de Musse&Cloud
con los mismos pedidos de SAP. Hoy Silvia hace a mano el fichero de etiquetas de esas marcas: copia del Excel de
códigos el EAN, el UPC y compone el CODE128 talla a talla (lo hizo así con el pedido 4603728 de Ulanka, 3.480
pares). Es lento y es justo donde se cuela un código equivocado. Silvia lo pidió el 17-nov-2026 y mandó muestras
reales el 1-dic-2026 (Ulanka: Excel `modelos_EAN13 Y UPC-81.xlsm` y pedido 4603728; Musse&Cloud: Excel
`modelos_EAN13-62.xlsm` y pedidos 4603719 y 4603726).

## What Changes

- **Cada fila del maestro lleva su marca** (Coolway, Ulanka o Musse&Cloud). Todo lo cargado hasta hoy es Coolway.
- **Nueva carga de códigos por marca**: Silvia elige la marca y sube su Excel de códigos (un solo fichero con
  modelo, color, referencia, talla, EAN y, si la marca lo tiene, UPC). Ese Excel es la fuente de verdad (lo ha
  confirmado Silvia; el CSV y el prepedido no lo son).
  - Solo añade o corrige: nunca borra lo que ya hay.
  - Al terminar enseña un informe: altas, correcciones (código anterior → nuevo) y lo que no se ha cargado y por qué:
    fila sin referencia, código con formato inválido, mismo EAN o UPC en dos productos distintos, o referencia que ya
    existe en otra marca.
  - Se puede cargar con códigos que falten (sin EAN porque solo se vende en USA, sin UPC porque no se vende en USA):
    esas tallas saldrán como «faltantes» al generar, como hoy.
- **La marca del pedido sale del PDF** (cabecera «BRAND»: Coolway, Ulanka, Musse & Cloud) y al generar solo se buscan
  códigos en el maestro de esa marca. Si el PDF no dice una marca conocida, no se genera y se avisa.
- **Surtidos nuevos** que traen los pedidos de Ulanka y Musse&Cloud: `00F` (36 a 40, uno de cada), `00G` (37 a 41,
  uno de cada) y `0NY` (16 pares: 1-3-5-4-2-1 de la 36 a la 41).
- **El maestro muestra la marca**: columna, filtro y exportación en «Base de datos», y la marca en las respuestas
  del MCP que usa Yorgi.

## Capabilities

### New Capabilities
- `maestro-marcas`: la marca de cada fila del maestro y la carga de códigos por marca desde el Excel de Silvia.

### Modified Capabilities
- `generacion-etiquetas`: la marca del pedido limita la búsqueda en el maestro, y se reconocen los surtidos
  `00F`, `00G` y `0NY`. (La capacidad la crea AUTO-44, aún sin archivar; aquí se añaden requisitos nuevos.)

## Criterios de aceptación

1. Silvia elige «Ulanka», sube `modelos_EAN13 Y UPC-81.xlsm` y el informe le dice cuántas tallas se han dado de
   alta y cuáles no se han cargado y por qué (p. ej. VEGA BLU y VEGA TUR en la 42 con el mismo EAN).
2. Genera las etiquetas CODE128 + EAN del pedido 4603728 de Ulanka y salen los mismos códigos que en su fichero
   hecho a mano, con el cuadre de 3.480 pares.
3. Elige «Musse&Cloud», sube `modelos_EAN13-62.xlsm` y genera los pedidos 4603719 y 4603726: cuadran con los
   3.704 y 4.857 pares del PDF, y las tallas de MCDANZARIN (que en el Excel no tienen referencia) salen como
   faltantes, no con un código inventado.
4. Un pedido de Coolway (p. ej. 4603663) sale exactamente igual que antes del cambio.
5. En «Base de datos» se ve la marca de cada fila y se puede filtrar por marca; todo lo anterior aparece como Coolway.
6. Volver a subir el mismo Excel no cambia nada (el informe dice 0 altas y 0 correcciones) y no borra ninguna fila.

## Fuera de alcance

- Subir el prepedido: Silvia confirmó que el Excel de códigos ya trae modelo, color y referencia, y que el prepedido
  no tiene por qué cuadrar con él (hay referencias anuladas y borradores aparte).
- El CSV de primera generación de códigos (`modelos_EAN13-81.csv`): no es fuente de verdad.
- Borrar o anular códigos desde la carga, o marcar productos anulados (VEGA BLU, HALO FUX/LIL): Silvia los quita de
  su Excel.
- Ropa y bolsos de Ulanka y Musse&Cloud (esta campaña es solo calzado) y el género por prefijo de esas marcas
  (1-2 chica, 3-4 chico): hoy no cambia ningún código de la etiqueta.
- Cambiar el texto «importado por»: sigue saliendo del destino elegido, como hoy.
- Leer las tallas de cada surtido del propio PDF en vez del catálogo: se añaden al catálogo los tres que faltan.

## Impact

- Herramienta de Etiquetas: API (`apps/etiquetas-coolway-api`: maestro, lectura del PDF, generación, MCP), web
  (`apps/etiquetas-coolway-web`: «Base de datos» y su pestaña de cargas) y `packages/contracts`. Una migración de
  Postgres añade la marca con Coolway para todas las filas existentes.
- Lo nota Silvia (operaciones), que deja de hacer a mano los ficheros de Ulanka y Musse&Cloud; almacén y tiendas
  reciben esas etiquetas generadas por la herramienta. Yorgi ve la marca al consultar el maestro.
- Coolway no cambia: misma carga del maestro completo, misma carga EAN.xlsm + UPC.xlsm, mismos ficheros de etiquetas.
