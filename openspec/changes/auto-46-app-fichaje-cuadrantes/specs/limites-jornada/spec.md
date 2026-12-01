# Spec Delta

## Purpose

Definir qué jornada le corresponde a cada trabajador (turno del cuadrante, horario de la tienda, horas del contrato
y límites del convenio) y aplicarla al fichar, de forma que nadie pueda fichar más de lo que le corresponde salvo
excepción registrada del encargado.

## ADDED Requirements

### Requirement: Límites de jornada del convenio
RRHH SHALL poder poner en cada convenio el máximo de horas trabajadas al día, el máximo a la semana, el descanso
mínimo entre jornadas y el margen para fichar antes del turno. Lo que un convenio no tenga relleno SHALL tomar el
valor general: 9 h al día, 40 h a la semana, 12 h de descanso y 10 minutos de margen.

#### Scenario: Convenio sin rellenar
- **WHEN** el convenio de la zona de un trabajador no tiene límites puestos
- **THEN** se le aplican 9 h al día, 40 h a la semana, 12 h de descanso y 10 minutos de margen

#### Scenario: Convenio con límites propios
- **WHEN** RRHH pone en un convenio de comercio un máximo de 8 h al día
- **THEN** a todos los trabajadores de las zonas con ese convenio se les aplica 8 h al día en turnos y fichajes

### Requirement: Horas semanales que corresponden
Las horas semanales que corresponden a un trabajador SHALL ser las de su contrato (jornada semanal de su ficha) sin
pasar del máximo semanal de su convenio; si la ficha no tiene jornada, el máximo semanal del convenio.

#### Scenario: Contrato a tiempo parcial
- **WHEN** un dependiente tiene en su ficha 20 h semanales y su convenio permite 40 h
- **THEN** le corresponden 20 h a la semana

### Requirement: Control activable por trabajador
El bloqueo por cuadrante y límites SHALL activarse por trabajador (o por tienda, para todos sus trabajadores) desde
el panel de RRHH. Mientras no esté activado, el trabajador ficha como hasta ahora, sin comprobaciones de turno ni
de horas.

#### Scenario: Piloto en Informática
- **WHEN** RRHH activa el control solo para el departamento de Informática
- **THEN** los trabajadores de Informática fichan con bloqueo y el resto sigue fichando como antes

### Requirement: Entrada solo dentro de lo que corresponde
Con el control activado, el sistema SHALL rechazar una entrada (o una vuelta de pausa) si hoy no hay turno en el
cuadrante, si es antes del inicio del turno menos el margen o después de su fin, si la tienda está cerrada en ese
momento, si ya se han trabajado hoy las horas del turno o el máximo diario del convenio, o si ya se han trabajado
las horas de la semana que corresponden.

#### Scenario: Demasiado pronto
- **WHEN** un trabajador con turno 10:00–14:00 y 10 minutos de margen pulsa «Entrada» a las 9:40
- **THEN** no queda fichado y la app le dice que puede fichar a partir de las 9:50

#### Scenario: Tienda cerrada
- **WHEN** en una tienda con horario 10:00–14:00 y 17:00–21:00 un trabajador intenta volver de la pausa a las 15:00 y su turno es 10:00–21:00
- **THEN** no queda fichado y la app le dice que la tienda abre a las 17:00

#### Scenario: Semana cumplida
- **WHEN** un dependiente con contrato de 20 h y turnos de 4 h de lunes a viernes ha salido una hora tarde de lunes a jueves (ya suma 20 h) y el viernes pulsa «Entrada»
- **THEN** no queda fichado y la app le dice que ya ha cumplido sus 20 h de la semana

#### Scenario: Turno de la hoja cumplido
- **WHEN** un lunes con turno 8:15–18:00 y 90 minutos de descanso Pablo Javier Silva ya ha trabajado 8 h 15 y vuelve a pulsar «Entrada» a las 18:30
- **THEN** no queda fichado y la app le dice que ya ha cumplido el turno de hoy

### Requirement: Descanso mínimo entre jornadas
Con el control activado, el sistema SHALL rechazar la primera entrada del día si desde la última salida no ha pasado
el descanso mínimo del convenio.

#### Scenario: Entrada sin descanso suficiente
- **WHEN** un trabajador salió ayer a las 22:00, tiene 12 h de descanso mínimo y hoy intenta entrar a las 9:00
- **THEN** no queda fichado y la app le dice que puede fichar a partir de las 10:00

### Requirement: Salida y pausa siempre permitidas
La salida y el inicio de pausa SHALL poder ficharse siempre que el estado lo permita (trabajando, o en pausa para la
salida), aunque se haya pasado el fin del turno o cualquier límite, para que el registro refleje la hora real.

#### Scenario: Salida tarde
- **WHEN** un trabajador con turno hasta las 21:00 pulsa «Salida» a las 21:25
- **THEN** la salida queda fichada a las 21:25

### Requirement: Aviso y seguimiento al pasar del turno
Con el control activado, la app SHALL avisar al trabajador 10 minutos antes del fin de su turno o del límite que
antes se cumpla. Si pasado el fin del turno más el margen la jornada sigue abierta, el sistema SHALL marcarla como
incidencia en el panel del encargado y de RRHH; la jornada no se cierra sola.

#### Scenario: Jornada que se alarga
- **WHEN** un trabajador con turno hasta las 14:00 sigue fichado a las 14:15
- **THEN** su encargado ve en el panel una incidencia «sigue trabajando pasado su turno» hasta que ficha la salida

### Requirement: Excepción del encargado
El encargado (o RRHH) SHALL poder abrir para un trabajador y un día una excepción con motivo obligatorio que permite
fichar sin turno, fuera del turno o del horario de tienda y por encima de las horas del contrato. La excepción no
levanta el máximo diario del convenio ni el descanso mínimo. Toda excepción queda en la actividad de RRHH.

#### Scenario: Inventario
- **WHEN** el encargado abre una excepción para un dependiente el domingo 3-ene-2027 con motivo «inventario»
- **THEN** ese domingo el dependiente puede fichar aunque no tenga turno ni la tienda abra, y RRHH ve la excepción con su motivo y quién la abrió

#### Scenario: La excepción no salta el máximo diario
- **WHEN** un trabajador con excepción ya ha trabajado hoy las 9 h del máximo diario e intenta volver a entrar
- **THEN** no queda fichado

### Requirement: Correcciones con los mismos límites
Las correcciones que hace el propio trabajador sobre sus fichajes (añadir un marcaje olvidado) SHALL pasar las mismas
comprobaciones que un fichaje en vivo, juzgadas en la hora corregida. Las correcciones de RRHH no SHALL tener esos
límites y quedan registradas con quién las hizo, como hasta ahora.

#### Scenario: Autocorrección que se pasa
- **WHEN** un trabajador con control activado intenta añadirse una entrada a las 7:00 en un día cuyo turno empezaba a las 10:00
- **THEN** la corrección no se guarda y se le dice que lo pida a RRHH

#### Scenario: Corrección de RRHH
- **WHEN** RRHH añade una salida olvidada a las 22:30 de un trabajador cuyo turno acababa a las 21:00
- **THEN** la corrección se guarda con el correo de quien la hizo
