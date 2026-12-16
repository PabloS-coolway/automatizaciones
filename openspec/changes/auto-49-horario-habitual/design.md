# Diseño · AUTO-49 horario habitual

## Modelo
`hr_horario_habitual`: `employee_id` o `department_id` (uno de los dos), `dia_semana` (1 = lunes … 7 = domingo),
`entrada_desde`, `entrada_hasta` (minutos desde las 00:00 locales), `neto_min`, `descanso_min`. Únicos por
(persona, día) y (departamento, día). Guardar el horario de una persona o departamento sustituye su semana entera.

## Cómo se aplica
El horario habitual se convierte en un `Turno` del dominio que ya existe: `inicio = entradaDesde`,
`fin = entradaHasta + neto + descanso` y el campo nuevo opcional `entradaHasta`. `duracionNetaTurno` mide desde
`entradaHasta` cuando existe, así que da exactamente las horas netas y las reglas de AUTO-46 (margen, fin de turno,
horas cumplidas, máximo diario, semana) no se reescriben. El aviso de «tu turno acaba a las…» se omite con franja
(el fin real depende de la hora de entrada; manda «cumples las X h de tu turno»).

`JornadaRepository.turnos()` completa los días sin turno del cuadrante con el horario habitual (marcados
`origen: 'HABITUAL'`), salvo festivos y ausencias aprobadas. Así lo heredan sin tocarlos el control al fichar, la
pantalla de hoy, «Mi semana» y la autocorrección. La regla de qué día toca es pura (`domain/horario-habitual.ts`).

## Decisiones
- Si la persona tiene horario propio, se usa solo el suyo (sin mezclar días con el departamento): es lo que espera
  quien lo configura («los viernes no trabaja»).
- Festivos y ausencias aprobadas anulan el habitual pero NO el turno del cuadrante (el encargado sabe lo que pone).
- La zona horaria es la del día (la de su tienda, o Europe/Madrid sin tienda), como el resto del control.
- Permisos: igual que el cuadrante (RRHH/Admin su rama; encargado, quien depende de él). El de departamento, solo RRHH.
