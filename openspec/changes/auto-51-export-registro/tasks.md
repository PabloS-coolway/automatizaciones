# Tasks

## 1. Rama

- [x] 1.1 Rama `feat/AUTO-51-export-registro` desde `origin/main`. Verificación: `git branch --show-current`.

## 2. Dominio

- [x] 2.1 `domain/registro-legal.ts` (`registroPorDias`, `registroACsv`) con pruebas: simple, partida, pausa, sin cerrar, corrección VOID + reinserción, medianoche, cambio de hora, Canarias. Verificación: `npx jest registro-legal`.

## 3. API

- [x] 3.1 `RegistroLegalService` (visibilidad por rol, rango, sociedad, actividad) y `GET /rrhh/registro/export`. Verificación: pruebas del servicio con dobles.
- [x] 3.2 Acción `EXPORT` y entidad `REGISTRO_HORARIO` en la actividad de RRHH (contratos y puerto). Verificación: typecheck.

## 4. Web

- [x] 4.1 Bloque «Exportar registro» en Personas → Control de fichajes y botón «Descargar mi registro» en Mi jornada. Verificación: pruebas con testing-library.
- [x] 4.2 Guía de uso (`GuiaPage.tsx`). Verificación: lectura.

## 5. Verificación y cierre

- [x] 5.1 Base local `coolway_auto51`, API en :3051, fichajes inventados (partida + corrección) y descarga con curl. Verificación: CSV revisado.
- [x] 5.2 typecheck, lint, tests y build. Verificación: en verde (salvo `e2e-gt1` por `pdftotext`).
- [x] 5.3 CHANGELOG, ESTADO, push y comentario en AUTO-51.
- [ ] 5.4 Tras el despliegue: RRHH descarga un periodo real y lo revisa.
