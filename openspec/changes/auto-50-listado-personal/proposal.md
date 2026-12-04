Tarea: AUTO-50 — RRHH · Importar el «Listado de personal» de nóminas (matrícula, convenio por persona, % de jornada, situación) y el catálogo de convenios ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-50))

## Why

Ángeles (RRHH) mandó el 4-dic-2026 el material para montar el registro horario de todo el grupo: el «Listado de
personal» de nóminas (409 personas, 9 sociedades, 29 convenios) y el catálogo de convenios (32, con su código
oficial REGCON y su vigencia). En el registro tienen que constar, por persona, nombre y apellidos, DNI, categoría,
fecha de antigüedad, **porcentaje de jornada**, **tienda**, su **situación** (guarda legal, excedencia,
sustitución…) y los **cambios de situación** (categoría, jornada).

El importador de REQ-012 no sirve para este fichero: allí cada tienda venía como cabecera ENCIMA de su grupo y la
zona decidía el convenio; aquí el grupo se cierra DEBAJO con «Total Número de matricula N» (la matrícula es la
tienda) y cada persona trae su propio convenio y su % de jornada. Tampoco hay dónde guardar el %, la situación ni
el historial de cambios.

## What Changes

- **Lector del listado de nóminas** (columnas por cabecera; grupos cerrados por «Total Número de matricula N»).
  El formato de REQ-012 sigue funcionando: el import detecta cuál es.
- **Import idempotente** por (empresa + código): crea o actualiza la ficha con categoría, contrato, DNI, fechas de
  alta, antigüedad, nacimiento y fin de contrato, % de jornada, situación (columna «Profesión») y convenio.
- **Matrícula → centro** por el código de sucursal del centro (`SUC.01` = `1` = `01`). Si no casa, la persona se
  importa sin tocar su centro y se reporta. Nunca se inventan centros.
- **Convenio por persona**: el del listado manda; si una persona no lo tiene, sigue valiendo el de la zona de su
  centro. Aplica a permisos y a límites de jornada.
- **% de jornada → jornada semanal** sobre la jornada completa del convenio (40 h si el convenio no la fija). Se
  guarda también el % tal cual.
- **Catálogo de convenios** importable desde CONVENIOS.xlsx: código interno, código REGCON, nombre y vigencia.
- **Historial de condiciones** (append-only): cada cambio de categoría, % de jornada, convenio, centro, situación o
  contrato, con fecha, origen (import o a mano) y quién. Se ve en la ficha.
- **Fecha de baja** del listado → baja de la ficha (como la baja manual). Una ficha de baja en el panel que sigue
  activa en nóminas NO se reactiva sola: se reporta.
- El listado contiene DNI: no se versiona ni se usa en pruebas (las pruebas generan un Excel sintético).

## Capabilities

### New Capabilities
- `fichas-rrhh`: carga de la plantilla desde nóminas, convenio y jornada de cada persona e historial de condiciones.

### Modified Capabilities

## Criterios de aceptación

1. Importar el listado real dos veces da el mismo resultado: la segunda vez no crea a nadie ni registra cambios.
2. Cada persona queda con su convenio, % de jornada, jornada semanal, situación, categoría, fecha de antigüedad y,
   si su matrícula casa con un centro, ese centro.
3. Un cambio de categoría o de % de jornada entre dos importaciones queda en el historial con la fecha y el origen.
4. El informe del import enseña creados, actualizados, cambios registrados, bajas, matrículas sin centro y
   convenios desconocidos.
5. Una persona con convenio propio usa sus límites y permisos; sin convenio propio, los de la zona de su centro.
6. El import de convenios crea o actualiza los 32 convenios por su código, con REGCON y vigencia.
7. El fichero de REQ-012 (cabecera de grupo arriba) se sigue importando igual.
