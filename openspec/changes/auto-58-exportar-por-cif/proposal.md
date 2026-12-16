Tarea: AUTO-58 — RRHH · Exportar el registro horario de una sociedad entera (por CIF) ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-58))

## Why

Inspección pide el registro de una sociedad, que se identifica por su CIF. La exportación de AUTO-51 va por código de
empresa de nóminas, y una sociedad puede tener muchos: YORGA tiene 3 y CALZADOS VAN BACK, 23. Habría que descargar un
fichero por código y juntarlos a mano, con el riesgo de olvidar alguno. Además el desplegable enseña solo el nombre,
así que los 23 códigos de VAN BACK no se distinguen.

## What Changes

- Ámbito nuevo «Sociedad (CIF)»: un solo fichero con la gente de todos los códigos de empresa de ese CIF.
- El ámbito actual pasa a llamarse «Código de empresa» y enseña el código junto al nombre.
- Columna `cif` en el CSV, después de `sociedad`.
- Aviso en pantalla si hay empresas con personas y sin CIF: su gente no entra en ninguna sociedad.
- Mismos permisos: en el panel solo RRHH/Admin exportan sociedades; cada exportación queda en la actividad.

## Capabilities

### New Capabilities

### Modified Capabilities
- `registro-horario-legal`: exportar por sociedad jurídica y CIF en cada fila.

## Criterios de aceptación

1. Exportar por CIF incluye a las personas de todos los códigos de esa sociedad, también las bajas, y a nadie más.
2. Cada fila lleva el CIF; si la empresa no tiene, la columna va vacía.
3. Un CIF desconocido o ausente se rechaza con el motivo.
4. El desplegable de sociedades tiene una opción por CIF, y el de códigos distingue cada código.
5. Si alguna empresa con personas no tiene CIF, la pantalla lo avisa.
6. Las sociedades fuera del registro horario (MOOMAI) no se ofrecen.

## Impact

API (`registro-legal`), web (`ExportarRegistro`) y guía. Sin migración.
