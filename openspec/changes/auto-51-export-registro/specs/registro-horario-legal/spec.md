## ADDED Requirements

### Requirement: Exportar el registro horario diario
El sistema SHALL exportar en CSV el registro horario de un periodo (fechas inclusive, como mucho 366 días) para un
trabajador, un centro o una sociedad. Cada fila SHALL ser una franja de un día: de trabajo (entre una entrada o fin
de pausa y la siguiente pausa o salida) o de pausa. Cada fila SHALL llevar la identidad del trabajador (sociedad,
código, nombre y apellidos, categoría, jornada, fecha de antigüedad y centro), la fecha local, la zona horaria, la
hora de inicio y de fin en la hora local con la que se fichó y los minutos de la franja.

#### Scenario: Jornada partida
- **WHEN** un trabajador ficha entrada 09:00, salida 13:30, entrada 16:30 y salida 20:00
- **THEN** el registro de ese día tiene dos franjas de trabajo (09:00–13:30 y 16:30–20:00) y 420 minutos trabajados

#### Scenario: Pausa
- **WHEN** un trabajador ficha entrada 09:00, inicio de pausa 11:00, fin de pausa 11:20 y salida 17:00
- **THEN** el registro tiene una franja de trabajo 09:00–11:00, una de pausa 11:00–11:20 y una de trabajo 11:20–17:00, y la pausa no suma minutos trabajados

#### Scenario: Hora local de la tienda
- **WHEN** un trabajador de una tienda de Canarias ficha a las 09:00 hora de Canarias
- **THEN** la fila dice 09:00 y la zona `Atlantic/Canary`

#### Scenario: Día sin cerrar
- **WHEN** un día tiene entrada y no tiene salida
- **THEN** su última franja sale sin hora de fin y el día consta como sin cerrar

### Requirement: Las correcciones se ven en el registro
El sistema SHALL mostrar en el registro las correcciones de un día: el fichaje anulado (qué marcaje, a qué hora,
quién lo anuló y su nota) y el fichaje añadido como corrección (quién y nota). El fichaje anulado SHALL NOT contar en
las franjas.

#### Scenario: Corrección de una entrada mal fichada
- **WHEN** RRHH anula una entrada de las 09:40 y añade una entrada a las 09:00 con una nota
- **THEN** la franja empieza a las 09:00 marcada como corregida y el día lista «Entrada 09:40 anulada» y «Entrada 09:00 añadida» con quién y la nota

### Requirement: Quién puede exportar qué
El sistema SHALL permitir exportar a RRHH y Admin cualquier trabajador, centro o sociedad; a un encargado, solo
trabajadores de su rama del organigrama; y a un trabajador, solo su propio registro. El DNI SHALL salir solo en las
exportaciones de RRHH y Admin. Cada exportación SHALL quedar en la actividad de RRHH.

#### Scenario: Encargado fuera de su rama
- **WHEN** un encargado pide el registro de un trabajador que no está en su rama
- **THEN** se rechaza

#### Scenario: Trabajador
- **WHEN** un trabajador pide su propio registro
- **THEN** lo recibe sin DNI, y si pide el de otro se rechaza

#### Scenario: Periodo demasiado largo
- **WHEN** se pide un periodo de más de 366 días o con una fecha inválida
- **THEN** se rechaza con el motivo
