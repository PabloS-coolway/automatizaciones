# Spec Delta

## Purpose

Guardar cuándo abre cada tienda y qué turno tiene cada trabajador cada día (cuadrante semanal), para que el fichaje
sepa qué le corresponde a cada uno y para que el encargado no pueda planificar turnos que incumplan contrato,
convenio u horario de tienda.

## ADDED Requirements

### Requirement: Horario de apertura de la tienda
RRHH SHALL poder poner a cada tienda su horario de apertura por día de la semana (uno o dos tramos al día, o
cerrado) y su zona horaria. Una tienda sin horario puesto no limita el fichaje por apertura.

#### Scenario: Horario partido
- **WHEN** RRHH pone a una tienda de lunes a sábado 10:00–14:00 y 17:00–21:00 y el domingo cerrado
- **THEN** ese es el horario con el que se comprueban los turnos y los fichajes de esa tienda

#### Scenario: Zona horaria de Canarias
- **WHEN** RRHH marca una tienda de Las Palmas con la zona horaria de Canarias
- **THEN** sus horarios, turnos y fichajes se interpretan en hora canaria

### Requirement: Cambio de zona horaria de una tienda con historial
La zona horaria de una tienda SHALL elegirse de una lista de zonas con nombre (p. ej. Europe/Madrid, Atlantic/Canary,
Europe/Lisbon), nunca como desfase fijo, para que el cambio de hora de verano e invierno se aplique solo. Cambiarla
SHALL pedir la fecha desde la que vale y SHALL guardar el historial de zonas con quién y cuándo las cambió.

#### Scenario: Cambio de hora de octubre
- **WHEN** el domingo 31-oct-2027 se pasa de horario de verano a invierno
- **THEN** los turnos y la apertura de las tiendas en Europe/Madrid y Atlantic/Canary siguen a la misma hora local sin que nadie toque nada

#### Scenario: Cambio con fecha de efecto
- **WHEN** RRHH cambia la zona de una tienda con efecto desde el 1-feb-2027
- **THEN** los turnos desde el 1-feb-2027 se interpretan en la zona nueva, los anteriores en la antigua, y el cambio queda en la actividad de RRHH

#### Scenario: Cambio con turnos ya puestos
- **WHEN** RRHH cambia la zona de una tienda que ya tiene turnos en el cuadrante después de la fecha de efecto
- **THEN** se le avisa de cuántos turnos hay afectados y esos turnos se mantienen en la misma hora local en la zona nueva

### Requirement: Excepciones de apertura por fecha
RRHH o el encargado de la tienda SHALL poder fijar un horario distinto o el cierre para una fecha concreta, que
manda sobre el horario semanal ese día. Los festivos que ya existen en RRHH cuentan como tienda cerrada salvo que
haya una excepción de apertura para esa fecha.

#### Scenario: Black Friday
- **WHEN** el encargado abre el viernes 27-nov-2026 de 9:00 a 22:00 como excepción
- **THEN** ese día los turnos y los fichajes se comprueban contra 9:00–22:00

#### Scenario: Festivo con apertura
- **WHEN** el 8-dic-2026 es festivo para la tienda pero hay una excepción de apertura de 11:00 a 20:00
- **THEN** ese día la tienda cuenta como abierta de 11:00 a 20:00

### Requirement: Cuadrante semanal de turnos
El encargado SHALL poder montar, por semana, el turno de cada trabajador de su tienda o equipo: para cada día, hora
de entrada, hora de salida y minutos de descanso, o libre. Un trabajador puede tener un solo turno al día (que
puede partirse con el descanso).

#### Scenario: Turno de la hoja de Informática
- **WHEN** el responsable de Informática pone a Pablo Javier Silva de lunes a jueves 8:15–18:00 con 90 min de descanso y el viernes 7:30–14:30 sin descanso
- **THEN** el cuadrante guarda esos turnos y la semana suma 40 h

#### Scenario: Día libre
- **WHEN** el encargado deja el sábado y el domingo sin turno
- **THEN** esos días el trabajador figura como libre

### Requirement: Copiar la semana anterior
El encargado SHALL poder copiar el cuadrante de una semana a la siguiente (de todo el equipo o de una persona) y
luego ajustarlo. Los turnos copiados pasan las mismas comprobaciones que los nuevos.

#### Scenario: Copia con choque de festivo
- **WHEN** el encargado copia la semana del 30-nov al 6-dic-2026 en la del 7 al 13-dic-2026 y el 8-dic la tienda está cerrada por festivo
- **THEN** se copian todos los turnos menos los del 8-dic, y se le avisa de cuáles no se han copiado y por qué

### Requirement: Comprobaciones al guardar un turno
Al guardar un turno, el sistema SHALL rechazarlo, con el motivo, si queda fuera del horario de apertura de la
tienda ese día, si supera el máximo diario del convenio, si con él la semana supera las horas del contrato o el
máximo semanal del convenio, o si deja menos del descanso mínimo entre jornadas.

#### Scenario: Turno fuera de apertura
- **WHEN** el encargado pone un turno 9:00–15:00 en una tienda que abre a las 10:00
- **THEN** no se guarda y se le dice que la tienda abre a las 10:00

#### Scenario: Semana por encima del contrato
- **WHEN** un dependiente con contrato de 20 h semanales ya tiene 16 h en el cuadrante y el encargado le pone otro turno de 6 h
- **THEN** no se guarda y se le dice que pasaría a 22 h de 20 h contratadas

#### Scenario: Poco descanso entre jornadas
- **WHEN** un trabajador sale el martes a las 22:00 y el encargado le pone el miércoles a las 8:00, con 12 h de descanso mínimo
- **THEN** no se guarda y se le dice que solo descansaría 10 h

### Requirement: Quién ve y edita cada cuadrante
Cada encargado SHALL ver y editar solo el cuadrante de las personas que dependen de él en el organigrama; RRHH y
administración SHALL ver y editar todos. El trabajador SHALL ver su propio cuadrante de la semana en la app.

#### Scenario: Encargado de otra tienda
- **WHEN** el encargado de una tienda intenta abrir el cuadrante de un trabajador de otra tienda que no depende de él
- **THEN** no puede verlo ni cambiarlo

#### Scenario: El trabajador ve su semana
- **WHEN** un trabajador abre la app
- **THEN** puede ver sus turnos de la semana actual y de la siguiente si ya están puestos

### Requirement: Cambios del cuadrante con rastro
Todo alta, cambio o borrado de un turno SHALL quedar en la actividad de RRHH con quién lo hizo y cuándo. Un turno de
un día ya pasado no SHALL poder cambiarse desde el cuadrante.

#### Scenario: Turno de ayer
- **WHEN** el encargado intenta cambiar el turno de ayer
- **THEN** no le deja, y se le indica que las correcciones de días pasados las hace RRHH sobre los fichajes
