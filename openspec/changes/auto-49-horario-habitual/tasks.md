# Tasks

## 1. Rama
- [x] 1.1 Rama `feat/AUTO-49-horario-habitual` sobre `main`. Verificación: `git branch --show-current`.

## 2. Dominio (pruebas primero)
- [ ] 2.1 `domain/horario-habitual.ts`: validar un día, convertir a `Turno`, completar días sin turno con precedencia, festivos y ausencias. Pruebas en `test/horario-habitual.spec.ts`. Verificación: en rojo antes, verde después.
- [ ] 2.2 `Turno.entradaHasta` en `limites-jornada.ts`: neto desde `entradaHasta`, mensaje de franja en ANTES_DE_TURNO, sin aviso de fin con franja. Pruebas en el spec de límites.

## 3. Datos y API
- [ ] 3.1 Migración `hr_horario_habitual` (Prisma). Verificación: `prisma migrate dev` en base local.
- [ ] 3.2 Repositorio: `turnos()` completa con el habitual; `sinTurnosEstaSemana` cuenta el habitual; lectura/escritura del habitual de persona y departamento.
- [ ] 3.3 Endpoints `GET/PUT /rrhh/empleados/:id/horario-habitual` y `GET/PUT /rrhh/departamentos/:id/horario-habitual` con permisos y actividad.

## 4. Web y app
- [ ] 4.1 Panel: modal «Horario habitual» desde el Cuadrante (persona) y desde Centros y departamentos (departamento); celdas del Cuadrante cubiertas en gris.
- [ ] 4.2 App `/fichar`: el turno de hoy y «Mi semana» enseñan la franja.
- [ ] 4.3 Guía del panel.

## 5. Comprobaciones y cierre
- [ ] 5.1 typecheck, lint, tests y build. Prueba real en local (API + base propia): persona sin cuadrante con habitual ficha dentro de la franja y se rechaza antes.
- [ ] 5.2 CHANGELOG, ESTADO, push y enlace de PR.
- [ ] 5.3 Tras el despliegue: piloto con el horario de Pablo.
