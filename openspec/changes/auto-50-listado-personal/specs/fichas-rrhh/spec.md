## ADDED Requirements

### Requirement: Importar el listado de personal de nóminas
El sistema SHALL importar el «Listado de personal» de nóminas, localizando las columnas por su cabecera y tomando
como tienda de cada grupo la matrícula de la fila «Total Número de matricula N» que lo cierra. La importación SHALL
ser idempotente por (empresa + código de empleado) y SHALL seguir aceptando el formato de REQ-012.

#### Scenario: Personas de dos tiendas
- **WHEN** se importa un listado con dos grupos cerrados por «Total Número de matricula 1» y «… 2»
- **THEN** cada persona queda con la matrícula de su grupo y, si hay un centro con ese código de sucursal, en ese centro

#### Scenario: Importar dos veces
- **WHEN** se importa el mismo listado dos veces
- **THEN** la segunda vez no crea fichas ni registra cambios en el historial

#### Scenario: Matrícula sin centro
- **WHEN** la matrícula de un grupo no casa con ningún centro
- **THEN** sus personas se importan sin cambiar su centro, no se crea ningún centro y el informe dice «matrícula N sin centro»

#### Scenario: Formato antiguo
- **WHEN** se importa el Excel de REQ-012 (cabecera de grupo encima)
- **THEN** se importa igual que antes

### Requirement: Convenio, jornada y situación de cada persona
El sistema SHALL guardar el convenio, el porcentaje de jornada y la situación que trae el listado, y SHALL calcular
la jornada semanal como el porcentaje de la jornada completa del convenio (40 h si no la fija). El convenio de la
persona SHALL prevalecer sobre el de la zona de su centro en permisos y límites de jornada.

#### Scenario: Jornada parcial
- **WHEN** una persona tiene un 75 % de jornada y su convenio no fija jornada completa
- **THEN** su jornada semanal es 30 h (1800 min)

#### Scenario: Convenio propio frente al de la zona
- **WHEN** una persona tiene convenio propio y su centro está en una zona con otro convenio
- **THEN** sus límites y permisos son los de su convenio propio

#### Scenario: Convenio desconocido
- **WHEN** el código de convenio de una persona no está en el catálogo
- **THEN** la persona se importa sin cambiar su convenio y el informe lo reporta

### Requirement: Historial de condiciones
El sistema SHALL registrar, sin borrar ni editar, cada cambio de categoría, porcentaje de jornada, convenio, centro,
situación o contrato de una persona, con el valor anterior y el nuevo, la fecha, el origen (import o a mano) y
quién lo hizo, y RRHH SHALL poder verlo en la ficha.

#### Scenario: Cambio de jornada entre dos imports
- **WHEN** una persona pasa del 50 % al 75 % entre dos importaciones
- **THEN** el historial tiene una fila «% de jornada: 50 → 75» con la fecha del import y origen import

#### Scenario: Cambio a mano
- **WHEN** RRHH cambia la situación de una persona en su ficha
- **THEN** el historial tiene una fila con origen manual y el correo de quien lo cambió

### Requirement: Bajas desde el listado
El sistema SHALL dar de baja la ficha de una persona cuyo listado trae fecha de baja, y SHALL NOT reactivar sola una
ficha de baja que en el listado aparece activa; SHALL reportarla.

#### Scenario: Fecha de baja
- **WHEN** una persona del listado trae fecha de baja
- **THEN** su ficha queda de baja

#### Scenario: Activa en nóminas y de baja en el panel
- **WHEN** una persona sin fecha de baja tiene la ficha de baja en el panel
- **THEN** la ficha sigue de baja y el informe lo reporta

### Requirement: Catálogo de convenios
El sistema SHALL importar el catálogo de convenios (código interno, código REGCON, nombre y vigencia), creando o
actualizando cada convenio por su código interno.

#### Scenario: Importar el catálogo
- **WHEN** RRHH importa CONVENIOS.xlsx
- **THEN** existe un convenio por cada código con su REGCON y su vigencia, y reimportar no duplica

### Requirement: Sociedades con CIF y sociedades fuera del registro horario
El sistema SHALL agrupar los códigos de empresa de nóminas por sociedad jurídica (CIF), casando por el nombre, y SHALL
reportar las empresas que no casen. El sistema SHALL NOT importar a las personas de una sociedad marcada fuera del
registro horario (MOOMAI, Consejo Directivo) y SHALL decir en el informe cuántas son y cuántas ya tenían ficha.

#### Scenario: Varios códigos de una sociedad
- **WHEN** el listado trae YORGA con los códigos 12 y 120
- **THEN** las dos empresas quedan con el mismo CIF

#### Scenario: Consejo Directivo
- **WHEN** el listado trae personas de MOOMAI
- **THEN** no se crea ni se cambia su ficha y el informe las cuenta como fuera del registro horario
