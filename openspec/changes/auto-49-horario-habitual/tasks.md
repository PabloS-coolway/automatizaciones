# Tasks

## 1. Rama
- [x] 1.1 Rama `feat/AUTO-49-horario-habitual` sobre `main`. Verificación: `git branch --show-current`.

## 2. Dominio (pruebas primero)
- [x] 2.1 `domain/horario-habitual.ts`: validar un día, convertir a `Turno`, completar días sin turno con precedencia, festivos y ausencias. Pruebas en `test/horario-habitual.spec.ts`. Verificación: en rojo antes, verde después.
- [x] 2.2 `Turno.entradaHasta` en `limites-jornada.ts`: neto desde `entradaHasta`, mensaje de franja en ANTES_DE_TURNO, sin aviso de fin con franja. Pruebas en el spec de límites.

## 3. Datos y API
- [x] 3.1 Migración `hr_horario_habitual` (Prisma). Verificación: `prisma migrate dev` en base local.
- [x] 3.2 Repositorio: `turnos()` completa con el habitual; `sinTurnosEstaSemana` cuenta el habitual; lectura/escritura del habitual de persona y departamento.
- [x] 3.3 Endpoints `GET/PUT /rrhh/empleados/:id/horario-habitual` y `GET/PUT /rrhh/departamentos/:id/horario-habitual` con permisos y actividad.

## 4. Web y app
- [x] 4.1 Panel: modal «Horario habitual» desde el Cuadrante (persona) y desde Centros y departamentos (departamento); celdas del Cuadrante cubiertas en gris.
- [x] 4.2 App `/fichar`: el turno de hoy y «Mi semana» enseñan la franja.
- [x] 4.3 Guía del panel.

## 5. Comprobaciones y cierre
- [x] 5.1 typecheck, lint, tests y build. Prueba real en local (API + base propia): persona sin cuadrante con habitual ficha dentro de la franja y se rechaza antes.
- [x] 5.2 CHANGELOG, ESTADO, push y enlace de PR.
- [ ] 5.3 Tras el despliegue: piloto con el horario de Pablo.

## Notas de la implementación
- BUG cazado en la prueba real (4-dic-2026): `construirContexto` copiaba el turno sin `entradaHasta` → el motivo decía «Tu turno empieza…» y el aviso «cumples las 9 h» con un horario de 8 h. Arreglado; regresión en `test/fichaje-control.spec.ts`, en rojo con el fallo.
- La incidencia «sigue trabajando pasado su turno» (`pasadoDeTurno`) usa el fin más tardío de la franja: con franja, solo salta pasada la salida más tardía posible. Conservador a propósito.
