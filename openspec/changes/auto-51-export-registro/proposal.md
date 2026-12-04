Tarea: AUTO-51 — RRHH · Exportar el registro horario legal (para Inspección, representantes y trabajador) ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-51))

## Why

La ley obliga a registrar cada día la hora de inicio y de fin de la jornada de cada trabajador, y de cada franja si
la jornada es partida, a conservar el registro 4 años y a ponerlo a disposición de los trabajadores, sus
representantes legales y la Inspección de Trabajo. Ángeles (RRHH) lo detalla en «REGISTRO HORARIO.pdf» (4-dic-2026)
y pide además poder guardarlo **fuera del sistema** (demandas, inspecciones). Hoy el panel solo descarga un CSV
personal de horas por día: no hay un registro con las franjas, la identidad del trabajador ni las correcciones.

## What Changes

- Exportación CSV del registro horario por periodo y por **trabajador, centro o sociedad**.
- Una fila por franja (trabajo o pausa) con la identidad del trabajador (sociedad, código, nombre, DNI, categoría,
  jornada, antigüedad, centro), la fecha, la zona horaria, la hora de inicio y de fin en hora local de la tienda, los
  minutos, si el día quedó sin cerrar y las correcciones (quién y por qué), sin esconder el fichaje original.
- Permisos: RRHH y Admin exportan todo; un encargado, su rama; un trabajador, lo suyo. El DNI solo sale en las
  exportaciones de RRHH/Admin.
- Cada exportación queda en la actividad de RRHH (quién, qué ámbito y qué periodo).
- Web: bloque «Exportar registro» en Personas → Control de fichajes y botón «Descargar mi registro» en Mi jornada.

## Capabilities

### New Capabilities
- `registro-horario-legal`: exportación del registro horario diario con las franjas, la identidad del trabajador y
  las correcciones.

### Modified Capabilities

## Criterios de aceptación

1. Una jornada partida (entrada, salida, entrada, salida) sale con sus dos franjas de trabajo.
2. Una pausa sale como franja de pausa entre dos franjas de trabajo y no suma minutos trabajados.
3. Las horas salen en la hora local de la tienda con la que se fichó (p. ej. Canarias una hora menos que Valencia)
   y la zona horaria consta en la fila.
4. Una corrección de RRHH se ve como tal: el fichaje anulado consta como anulado (quién y nota) y el añadido sale
   marcado como corrección.
5. Un día sin salida sale como «sin cerrar» y su franja abierta, sin fin.
6. Un encargado solo exporta su rama, un trabajador solo lo suyo; nadie que no sea RRHH/Admin ve DNI.
7. Un periodo de más de un año o con fechas inválidas se rechaza con el motivo.
8. Cada exportación queda registrada en la actividad de RRHH.
