# Diseño · AUTO-51 exportar el registro horario legal

## Formato: una fila por franja
Inspección mira, para cada día, a qué hora se empezó y se acabó cada tramo. Una fila por franja se filtra y se
ordena en Excel sin columnas variables (una jornada partida en una fila obligaría a «entrada 1, salida 1, entrada 2…»
de ancho variable). CSV con `;`, BOM UTF-8 y horas `HH:MM`, que es lo que Excel en español abre bien.

Columnas: `sociedad_codigo; sociedad; codigo_empleado; nombre; dni; categoria; jornada_pct; jornada_semanal_h;
fecha_antiguedad; centro; fecha; zona_horaria; tipo; inicio; fin; minutos; minutos_trabajados_dia; dia_sin_cerrar;
corregida; correcciones_del_dia`.

- `fin` lleva `(+1)` si la franja acaba al día siguiente (turno nocturno).
- Un día cuyos fichajes se anularon todos sale con una fila sin franja (`tipo` vacío) para que la anulación conste.
- Los días sin fichajes no salen: el registro es de lo fichado; las ausencias son otro registro.

## Dominio puro
`domain/registro-legal.ts`: de las filas crudas (incluidas las `VOID`) agrupa por día local de registro (la zona
congelada de cada fichaje, como el resto del módulo), reproduce la máquina de estados (los marcajes imposibles se
saltan, igual que `minutosTrabajados`) y saca franjas, minutos, sin cerrar y correcciones. Un día sin cerrar cuenta
hasta su último fichaje (no se inventan horas). `registroACsv` serializa.

## Datos que aún no existen
- `% de jornada`: lo añade AUTO-50 (`jornadaPct`). Hasta entonces la columna sale vacía y se rellena sola en cuanto
  la ficha lo tenga; `jornada_semanal_h` sale de `weeklyMinutes`.

## Decisiones provisionales (a validar con Pablo/Ángeles)
- **DNI solo en exportaciones de RRHH/Admin.** El encargado y el trabajador reciben el mismo registro sin DNI
  (el trabajador ya sabe el suyo; el encargado no lo necesita). Si RRHH quiere que el encargado lo vea, es una línea.
- **Encargado: su rama.** Reutiliza `empleadosVisibles` (la misma regla que la plantilla), incluidas las bajas,
  porque el registro de quien ya no está se tiene que poder enseñar 4 años.
- **Periodo máximo: 366 días** por exportación (para un periodo mayor, varias descargas).
- **Retención:** el sistema no borra fichajes (registro solo-añadir); el borrado lo decide RRHH, como pide Ángeles.
  Esta exportación es la forma de guardarlo fuera.

## Permisos y traza
`GET /api/rrhh/registro/export?desde&hasta&ambito=empleado|centro|empresa&id`. Ámbito por defecto: el propio
trabajador. Se registra en `hr_activity` con acción `EXPORT` y entidad `REGISTRO_HORARIO` (ámbito, id, periodo,
nº de trabajadores y de filas), sin el contenido.
