## ADDED Requirements

### Requirement: Crear la ficha de RRHH de un usuario existente
Quien gestiona la plantilla (RRHH o Admin) SHALL ver en la tabla de Usuarios si cada usuario tiene ficha de empleado
y SHALL poder crearla para un usuario que no la tenga, con su nombre y su correo. Una ficha de baja cuenta como ficha.
Quien no gestiona la plantilla SHALL NOT ver esa información ni ese botón.

#### Scenario: Usuario sin ficha
- **WHEN** RRHH abre Usuarios y un usuario no tiene ficha
- **THEN** su fila muestra «Ficha RRHH: no» y un botón «Crear ficha»

#### Scenario: Crear la ficha desde la tabla
- **WHEN** RRHH pulsa «Crear ficha» en esa fila
- **THEN** se crea la ficha con el nombre y el correo del usuario, la fila pasa a «sí» y se avisa de que RRHH puede completar sus datos en Personas

#### Scenario: La API rechaza el alta
- **WHEN** el alta de la ficha falla
- **THEN** se enseña el motivo y la fila sigue en «no»

#### Scenario: Usuario con ficha
- **WHEN** un usuario ya tiene ficha, activa o de baja
- **THEN** su fila muestra «sí» y no tiene botón «Crear ficha»

#### Scenario: Quien no gestiona la plantilla
- **WHEN** abre Usuarios alguien que no es RRHH ni Admin de RRHH
- **THEN** no ve la columna «Ficha RRHH» ni el botón
