# Tasks

## 1. Preparación

- [x] 1.1 Rama `feat/AUTO-45-etiquetas-multimarca` desde `main` (ya con AUTO-44). Verifica: `git branch --show-current`.
- [x] 1.2 Registrar REQ-013 «Etiquetas multimarca» en `diseño/03-backlog-requerimientos.md` y copiar las muestras de
      Silvia (Ulanka y Musse&Cloud) a `docs/requerimientos/validaciones/01-12-2026/`. Verifica: ficheros en el repo.

## 2. Marca en el maestro

- [x] 2.1 Enum `Marca` en `@yorga/contracts` con sus etiquetas. Verifica: `npm run typecheck`.
- [x] 2.2 Migración Prisma: enum + columna `marca` NOT NULL DEFAULT 'COOLWAY' + índice. Verifica: migración aplicada en
      el Postgres local y `SELECT marca, count(*) FROM reference GROUP BY marca` → todo COOLWAY.
- [x] 2.3 Seed de Coolway acotado a `marca = COOLWAY` (huérfanas y upsert; ref de otra marca → fallo `otra_marca`).
      Verifica: test de que el seed no borra ni cambia filas de Ulanka.

## 3. Carga de códigos por marca

- [x] 3.1 `ExcelBrandCodesReader` (cabeceras `REF`/`REF.`, `MODELO`/`STYLE`/`NAME`, `UPC` opcional, devuelve también
      filas sin ref). Verifica: test con los dos Excel reales de Silvia (filas leídas = filas del Excel).
- [x] 3.2 Validación pura `validarCargaMarca` (sin ref, sin código válido, EAN/UPC repetido entre refs → se quita ese
      código). Verifica: tests con VEGA BLU/TUR 42, HALO FUX/LIL y MCDANZARIN.
- [x] 3.3 `ImportBrandCodesUseCase` + repositorio (ref de otra marca → rechazo, correcciones antes → después, upsert sin
      borrar). Verifica: tests de reimportación idempotente (0 altas, 0 correcciones) y de «no borra».
- [x] 3.4 Endpoint `POST /maestro/import-marca` (admin, actividad) y DTO del informe en contracts. Verifica: curl contra
      la API local con `modelos_EAN13 Y UPC-81.xlsm` y `modelos_EAN13-62.xlsm`, enseñando el informe.

## 4. Generación por marca

- [x] 4.1 Parser: marca de la cabecera `BRAND` (`marca` + `marcaLeida`). Verifica: tests con 4603418 (Coolway),
      4603728 (Ulanka) y 4603719 (Musse & Cloud).
- [x] 4.2 Surtidos `F`, `G`, `NY` en el catálogo. Verifica: test de pares de los pedidos 4603719 (3.704), 4603726 (4.857)
      y 4603728 (3.480).
- [x] 4.3 `MasterProvider.load(source, marca)` + `GenerateLabelsUseCase` con un índice por marca + `MarcaDesconocidaError`
      → 422. Verifica: tests (pedido Ulanka no ve filas Coolway; marca desconocida no genera).
- [x] 4.4 Regresión Coolway: el fichero de 4603663 sale idéntico antes y después. Verifica: comparación fila a fila.

## 5. Web y MCP

- [x] 5.1 Tarjeta «Cargar códigos de una marca» en la pestaña de cargas, con el informe. Verifica: vitest + navegador
      con el Excel de Ulanka.
- [x] 5.2 Columna «Marca» en «Base de datos» con filtro y exportación. Verifica: navegador, filtro Ulanka.
- [x] 5.3 `marca` en las filas del MCP de solo lectura. Verifica: test del adapter.
- [ ] 5.4 Comprobaciones del repo: `npm run typecheck && npm test && npm run build` (e2e con `pdftotext` en contenedor si
      falta en el equipo). CHANGELOG.md y ESTADO.md.

## 6. Merge del PR (caso B: lo que sigue solo se comprueba en producción con Silvia)

- [ ] 6.1 Merge del PR por Pablo; despliegue automático desde `main`. Verifica: migración aplicada (todo COOLWAY).

## 7. Verificación con el negocio

- [ ] 7.1 Silvia carga Ulanka y Musse&Cloud desde la web y revisa los informes (criterios 1, 3 y 6).
- [ ] 7.2 Silvia genera 4603728 y lo compara con su fichero hecho a mano (criterio 2); genera 4603719 y 4603726 (criterio 3).
- [ ] 7.3 Un pedido de Coolway sale igual (criterio 4) y «Base de datos» filtra por marca (criterio 5).
- [ ] 7.4 Resultado de cada criterio en AUTO-45 y `/sdd:cerrar auto-45-etiquetas-multimarca`.
