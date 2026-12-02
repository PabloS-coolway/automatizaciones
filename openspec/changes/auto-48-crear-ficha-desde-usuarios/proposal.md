Tarea: AUTO-48 — Panel · Usuarios: crear la ficha de RRHH de un usuario que ya existe ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-48))

## Why

La ficha de empleado (RRHH) solo se puede crear al dar de alta al usuario, con la casilla «Crear también su ficha de
empleado». Si alguien se dio de alta sin ella (o antes de que existiera RRHH), desde Administración → Usuarios no hay
forma de crearla, y sin ficha esa persona no puede fichar ni pedir ausencias. Pablo lo vio el 2-dic-2026.

## What Changes

- La tabla de Usuarios enseña, a quien gestiona la plantilla (RRHH o Admin), una columna «Ficha RRHH» con «sí» o «no».
- En las filas sin ficha aparece un botón «Crear ficha», que la crea con el nombre y el correo del usuario. RRHH
  completa el resto de datos en Personas, como con la casilla del alta.
- Solo web: la API ya tiene `GET /rrhh/usuarios-sin-ficha` y `POST /rrhh/empleados` (enlaza por correo) y ambas
  exigen gestionar la plantilla. Una ficha de baja sigue siendo ficha: cuenta como «sí».

## Capabilities

### New Capabilities
- `gestion-usuarios`: alta y gestión de usuarios del panel en lo que toca a su ficha de RRHH.

### Modified Capabilities

## Criterios de aceptación

1. Un usuario sin ficha muestra «no» y el botón «Crear ficha»; al pulsarlo se crea la ficha y la fila pasa a «sí».
2. Un usuario con ficha (activa o de baja) muestra «sí» y no tiene el botón.
3. Si la API rechaza el alta, se enseña el motivo y la fila sigue en «no».
4. Quien no gestiona la plantilla no ve la columna ni el botón (y la página sigue funcionando igual que hoy).
