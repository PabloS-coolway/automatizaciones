## ADDED Requirements

### Requirement: Horario habitual por persona o departamento
El sistema SHALL permitir a RRHH (y al encargado, para las personas de su rama) definir un horario habitual por día
de la semana con entrada desde, entrada hasta, horas netas del día y descanso, para una persona o para un
departamento. Entrada hasta SHALL ser igual o posterior a entrada desde; las horas SHALL ser mayores que cero y no
superar el máximo diario del convenio.

#### Scenario: Guardar el horario habitual de una persona
- **WHEN** RRHH guarda para una persona lunes a jueves «entrada de 8:00 a 9:30, 8 h, 1 h de descanso»
- **THEN** esos días quedan cubiertos por el horario habitual de esa persona

#### Scenario: Horario no válido
- **WHEN** se guarda un día con «entrada hasta» anterior a «entrada desde» o con 0 horas
- **THEN** se rechaza diciendo qué día y por qué

### Requirement: Precedencia entre cuadrante y horario habitual
Para cada día, el turno efectivo SHALL ser el del cuadrante si existe; si no, el del horario habitual de la persona;
si la persona no tiene horario habitual propio, el de su departamento. El horario habitual SHALL NOT aplicarse en
festivos (generales o de su tienda) ni en días con una ausencia aprobada.

#### Scenario: Manda el cuadrante
- **WHEN** una persona con horario habitual tiene ese día un turno en el cuadrante
- **THEN** se aplica el turno del cuadrante

#### Scenario: Hereda el del departamento
- **WHEN** una persona sin horario habitual propio pertenece a un departamento con horario habitual
- **THEN** sus días sin turno usan el del departamento

#### Scenario: El propio sustituye al del departamento entero
- **WHEN** la persona tiene horario habitual solo de lunes a jueves y su departamento también el viernes
- **THEN** el viernes no tiene turno (no hereda días sueltos)

#### Scenario: Festivo o ausencia
- **WHEN** el día es festivo o tiene una ausencia aprobada
- **THEN** el horario habitual no da turno ese día

### Requirement: Fichar con franja de entrada flexible
Con un turno con franja (entrada hasta posterior a entrada desde), el sistema SHALL permitir fichar la entrada desde
«entrada desde» menos el margen del convenio, SHALL contar como horas del turno las horas netas del día y SHALL tomar
como fin máximo «entrada hasta» + horas + descanso. El resto de límites (máximo diario, descanso entre jornadas, horas
de la semana) SHALL aplicarse igual.

#### Scenario: Entrar dentro de la franja
- **WHEN** con franja de 8:00 a 9:30 y 10 min de margen se ficha a las 7:55
- **THEN** se permite

#### Scenario: Demasiado pronto
- **WHEN** se ficha a las 7:40
- **THEN** se rechaza diciendo que la franja de entrada empieza a las 8:00 y que puede fichar desde las 7:50

#### Scenario: Horas cumplidas
- **WHEN** quien entró a las 8:00 con 8 h de turno lleva 8 h trabajadas y quiere volver de una pausa
- **THEN** se rechaza porque ya ha cumplido las horas de su turno
