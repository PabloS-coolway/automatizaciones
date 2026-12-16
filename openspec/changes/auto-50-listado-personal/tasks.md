# Tasks

## 1. Rama y SDD
- [x] 1.1 Rama `feat/AUTO-50-listado-personal` desde `main`; este cambio OpenSpec. Verificación: `npx openspec validate auto-50-listado-personal`.

## 2. Modelo
- [x] 2.1 Migración `auto_50_listado_personal`: campos de convenio (REGCON, vigencia), de empleado (convenio, % jornada, situación, fin de contrato) y tabla `hr_employee_condicion`. Verificación: `prisma migrate dev` en una base local.

## 3. Dominio (puro, con pruebas)
- [x] 3.1 `convenio-efectivo`: persona > zona. Verificación: pruebas.
- [x] 3.2 Jornada semanal desde el %. Verificación: pruebas.
- [x] 3.3 Diferencias de condiciones (qué campos cambian). Verificación: pruebas.

## 4. Lectores e import
- [x] 4.1 Lector del listado (cabecera, grupos cerrados por matrícula) y detección de formato. Verificación: pruebas con Excel sintético.
- [x] 4.2 Lector de CONVENIOS.xlsx. Verificación: pruebas.
- [x] 4.3 Servicio de import del listado (idempotente, historial, bajas, matrícula→centro, convenios desconocidos). Verificación: pruebas con repositorio en memoria.
- [x] 4.4 Repositorio Prisma y endpoints (import detecta formato; import de convenios; historial de una ficha). Verificación: import real contra base local.

## 5. Convenio efectivo en permisos y jornada
- [x] 5.1 Repositorios de permisos y de jornada usan el convenio efectivo. Verificación: pruebas + base local.

## 6. Ficha (web)
- [x] 6.1 Ficha: % de jornada, convenio, situación (editable por RRHH, con historial manual) y fin de contrato; historial visible. Verificación: typecheck + build.
- [x] 6.2 Modal de import con el informe nuevo; botón de importar convenios. Verificación: build + prueba local.

## 6b. CIF y MOOMAI (respuesta de Ángeles, 16-dic-2026)
- [x] 6b.1 `hr_sociedad` con los 8 CIF; empresas agrupadas por CIF. Verificación: pruebas + import real en local.
- [x] 6b.2 MOOMAI (Consejo Directivo) no se importa; informe y tabla de Empresas. Verificación: pruebas + import real.

## 7. Comprobaciones y cierre
- [x] 7.1 Import real del listado y de convenios en base local, dos veces (recuentos, idempotencia, historial). Verificación: consultas.
- [x] 7.2 typecheck, lint, pruebas API y web, build. Verificación: en verde (salvo `e2e-gt1`).
- [x] 7.3 CHANGELOG, ESTADO, push y comentario en AUTO-50.
