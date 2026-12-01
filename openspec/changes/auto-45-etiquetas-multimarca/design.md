## Context

El maestro (`Reference`, Postgres) tiene una fila por `(ref, size)` y no sabe de marcas. Lo alimentan dos cargas,
las dos de Coolway: el maestro completo (`SeedMasterUseCase`, Excel `REFERENCIAS COOLWAY.xlsx`, con limpieza de
filas huérfanas acotada al mismo modelo+color) y los códigos (`ImportMasterUseCase`, EAN.xlsm + UPC.xlsm unidos por
ref+talla). Al generar, `DbMasterReader` carga TODO el maestro en un `MasterIndex` (clave modelo|color|talla|género,
y desde AUTO-44 desempata por la referencia del pedido) y `buildLabels` resuelve cada línea del PDF.

Lo que traen las muestras de Silvia (1-dic-2026):
- Ulanka: un solo Excel `MODELO, COLOR, REF, SIZE, EAN, UPC` (162 refs). Musse&Cloud: `STYLE, COLOR, REF., SIZE, EAN`
  (137 refs, sin UPC; MCDANZARIN con la referencia vacía).
- Ni referencias, ni modelos, ni modelo+color, ni EAN se pisan entre Coolway, Ulanka y Musse&Cloud (comprobado con
  `REFERENCIAS COOLWAY.xlsx` del repo y los dos Excel).
- Los PDF dicen la marca en la cabecera (`BRAND`: «Coolway», «Ulanka», «Musse & Cloud»), también el fixture 4603418.
- El parser actual ya lee bien los PDF de Musse&Cloud (cuadran 3.704 y 4.857 pares contando con los surtidos), salvo
  que el catálogo no conoce `F`, `G` y `NY` → hoy lanzaría `UnknownAssortmentError`. `L`, `M`, `N`, `D`, `E`, `DE4`
  e `I` coinciden con el catálogo (verificado columna a columna contra los PDF).
- El código de línea del PDF es ref (7) + color (4) + surtido (3), con colores como `0201` (DBR). El surtido se saca
  ya del sufijo alfabético y la huella de AUTO-44 usa los 7 primeros dígitos: no hace falta tocarlo.

## Goals / Non-Goals

**Goals:** marca por fila con backfill Coolway; carga por marca desde un Excel con informe honesto; generación
limitada a la marca del PDF; surtidos `F`, `G`, `NY`; marca visible en «Base de datos» y MCP. Coolway idéntico.

**Non-Goals:** subir el prepedido; anular/borrar desde la carga; ropa y bolsos de las otras marcas; género por
prefijo de Ulanka/M&C; leer la rejilla de tallas del PDF; cambiar «importado por».

## Decisions

1. **`marca` como enum en `Reference`** (`COOLWAY | ULANKA | MUSSE_CLOUD`), `NOT NULL DEFAULT 'COOLWAY'`, con índice.
   La identidad sigue siendo `@@unique([ref, size])`: una referencia SAP es única en el grupo y las muestras no se
   pisan. Alternativa descartada: `@@unique([marca, ref, size])` — permitiría la misma ref en dos marcas, que sería
   un error de datos que preferimos detectar. Por eso una fila cuya ref ya existe con otra marca se rechaza y se
   reporta («referencia de otra marca») en vez de cambiar su marca en silencio.
   El enum vive en `@yorga/contracts` (`Marca`, con etiquetas «Coolway», «Ulanka», «Musse&Cloud»).

2. **Carga por marca = caso de uso nuevo** `ImportBrandCodesUseCase` (no se toca `ImportMasterUseCase`, que sigue
   siendo la carga de Coolway con dos ficheros). Lector `ExcelBrandCodesReader`: cabeceras normalizadas (mayúsculas,
   sin espacios ni punto final: `REF.` → `REF`), modelo de `MODELO|STYLE|NAME`, `UPC` opcional. Devuelve TODAS las
   filas, también las que no tienen referencia, para poder reportarlas (el lector actual las descarta en silencio).
   Validación pura en dominio (`validarCargaMarca`): formato EAN13/UPC (`isValidEan13`, `isValidUpc`), códigos
   repetidos entre referencias distintas del mismo Excel (se quita ESE código de todas las filas implicadas y se
   reporta; el resto de la fila se carga), filas sin ref o sin ningún código válido. Luego, contra la BD: refs de
   otra marca (rechazo), y diff de códigos para el informe (correcciones antes → después). Upsert por `(ref, size)`
   con `marca`, sin borrar nada.
   Además, un EAN que ya existe en el maestro en OTRO producto se reporta como en el seed (aviso, no rechazo:
   el EAN no es único por diseño, ver comentario del modelo).

3. **Endpoint** `POST /maestro/import-marca` (multipart: `marca`, `codigos`), solo admin (misma guarda que
   `/maestro/import`), registra actividad (`MASTER_IMPORT`, resumen con la marca). DTO del informe en contracts.

4. **Marca del pedido**: `parseSapOrderText` lee la marca de la línea siguiente a la cabecera `BRAND` (columna
   alineada) y `PurchaseOrder.marca?: Marca`. Normalización: «Coolway» → COOLWAY, «Ulanka» → ULANKA,
   «Musse & Cloud»/«Musse&Cloud» → MUSSE_CLOUD (sin distinguir mayúsculas). `marcaLeida` guarda el texto crudo para
   el aviso.

5. **Generación filtrada por marca**: `MasterProvider.load(source, marca?)`; `DbMasterReader` filtra
   `where: { marca }`. Como cada pedido puede ser de una marca, `GenerateLabelsUseCase` lee primero los pedidos,
   agrupa por marca y construye un `MasterIndex` por marca (caché en la ejecución). Pedido sin marca reconocida →
   error de dominio `MarcaDesconocidaError(orderNumber, marcaLeida)` que el controlador traduce a 422 con mensaje
   claro (como `UnknownAssortmentError`). Con maestro de **Excel subido** (`kind: 'file'`) no se filtra: el Excel es
   el que el usuario ha elegido.

6. **Seed de Coolway acotado**: `allKeys()` (huérfanas) y el upsert del seed operan solo sobre `marca = COOLWAY`;
   si el seed trae una ref que existe con otra marca, se reporta como fallo (`reason: 'otra_marca'`) y no se toca.

7. **Surtidos**: añadir `F`, `G` y `NY` a `ASSORTMENTS` con comentario del pedido de origen. Género informativo `W`.

8. **Web**: en la pestaña de cargas de «Base de datos», una tarjeta nueva «Cargar códigos de una marca» (selector
   Ulanka / Musse&Cloud / Coolway + un fichero) con el informe en tablas (altas, correcciones, no cargadas). En la
   tabla del maestro, columna «Marca» con el filtro de columna de REQ-002 (facetas en servidor) y en la exportación.
   **MCP**: `marca` en las filas devueltas por `lectura-maestro.adapter.ts`.

## Risks / Trade-offs

- [Un PDF de Coolway antiguo sin cabecera BRAND dejaría de generarse] → el fixture 4603418 y los pedidos 4603663,
  4603728, 4603719 y 4603726 la traen; el aviso dice qué pedido y qué marca se leyó, así que se detecta al momento.
- [Quitar un código repetido de las dos filas deja ambas tallas sin ese código] → es lo correcto (no sabemos cuál es
  el bueno); sale en el informe y, al generar, como faltante. Silvia corrige su Excel y recarga.
- [Una corrección de código cambia etiquetas futuras] → se lista siempre en el informe con el valor anterior y queda
  en el log de actividad.
- [MCDANZARIN sin referencia] → no se carga y sale en el informe; al generar 4603726 sus tallas salen faltantes
  hasta que Silvia complete las referencias (pregunta enviada el 1-dic-2026).

## Migration Plan

- Migración Prisma: enum `Marca` + columna `marca` con default `COOLWAY` (backfill implícito) + índice. Se aplica sola
  al arrancar la API (DigitalOcean, `main` con deploy_on_push).
- Orden: merge del PR → despliegue automático → Silvia carga los dos Excel desde la web → genera 4603728, 4603719 y
  4603726 y compara con su fichero hecho a mano.

### Despliegue y vuelta atrás

- Un solo repo y una sola app (API + web en DigitalOcean App Platform). No hay tiendas ni secretos nuevos: usa
  `DATABASE_URL` de DigitalOcean como hoy; en local, `apps/etiquetas-coolway-api/.env` (ignorado).
- Vuelta atrás: revertir el PR. La columna `marca` puede quedarse (tiene default y el código anterior la ignora);
  las filas de Ulanka/M&C cargadas quedarían en el maestro sin molestar a Coolway porque no comparten modelo+color.
  Si hiciera falta quitarlas: `DELETE FROM reference WHERE marca <> 'COOLWAY'` con OK de Pablo.

## Open Questions

- Referencias de MCDANZARIN (BLK, CUE, ICE, RED) y si RED existe: pendiente de Silvia. No bloquea el cambio.
