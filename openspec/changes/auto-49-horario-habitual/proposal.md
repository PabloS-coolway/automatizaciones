Tarea: AUTO-49 — Fichaje · Horario habitual por persona con franja de entrada flexible (oficinas) ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-49))

## Why

El control de jornada (AUTO-46) exige un turno del cuadrante para cada día. En las oficinas el horario es siempre
el mismo, así que obliga a pulsar «Copiar a la semana siguiente» todas las semanas; si nadie lo hace, el lunes nadie
puede fichar la entrada («Hoy no tienes turno en el cuadrante»). Además, en las oficinas no se entra a una hora en
punto: hay una franja flexible (p. ej. de 8:00 a 9:30). RRHH lo confirma en su documento de registro horario
(4-dic-2026): el registro también va dirigido a «equipos con horarios flexibles» y teletrabajo, con una pequeña franja
de permisividad.

## What Changes

- **Horario habitual** por día de la semana: entrada desde, entrada hasta (igual a «desde» si es hora fija), horas
  del día y descanso. Se define por **persona** o por **departamento** (valor por defecto de su gente).
- **Precedencia**: el turno del cuadrante de ese día manda; si no hay, el horario habitual de la persona; si la persona
  no tiene ninguno, el de su departamento. Si la persona tiene horario habitual propio, se usa SOLO el suyo (los días
  que no tenga son libres; no hereda días sueltos del departamento).
- El horario habitual **no se aplica** en festivos (generales o de su tienda) ni en días con ausencia aprobada.
- Con franja flexible: se puede fichar la entrada desde «entrada desde» menos el margen del convenio; el día acaba
  cuando se cumplen las horas (la app avisa) y como tarde a «entrada hasta» + horas + descanso.
- Panel: «Horario habitual» por persona (desde el Cuadrante) y por departamento (Centros y departamentos); el
  Cuadrante pinta en gris los días cubiertos por el horario habitual. El aviso al activar el control ya no cuenta como
  «sin turnos» a quien tiene horario habitual.
- App: el turno de hoy enseña la franja («Entrada de 8:00 a 9:30 · 8 h»).
- Las tiendas no cambian.

## Capabilities

### New Capabilities
- `horario-habitual`: horario semanal fijo por persona o departamento que cubre los días sin turno del cuadrante.

### Modified Capabilities

## Criterios de aceptación

1. Una persona de oficina con horario habitual y control activado ficha la entrada sin turno en el cuadrante, dentro de su franja.
2. Antes de «entrada desde» menos el margen se rechaza con el motivo y la hora desde la que puede fichar.
3. Si ese día tiene turno en el cuadrante, manda el turno.
4. Máximo diario, descanso entre jornadas, horas del día y de la semana se siguen aplicando.
5. En festivo o con una ausencia aprobada, el horario habitual no da turno.
6. Al activar el control, no se avisa de «sin turnos» a quien tiene horario habitual.
