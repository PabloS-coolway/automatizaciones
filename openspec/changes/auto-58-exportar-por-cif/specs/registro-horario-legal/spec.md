## ADDED Requirements

### Requirement: Exportar una sociedad entera por su CIF
El sistema SHALL exportar en un solo fichero el registro horario de las personas de todos los códigos de empresa de
nóminas que comparten un CIF, con los mismos permisos, límites de periodo y traza que el resto de exportaciones, y
SHALL poner el CIF en cada fila. El sistema SHALL avisar en pantalla de las empresas con personas que no tienen CIF.

#### Scenario: Sociedad con varios códigos
- **WHEN** RRHH exporta el CIF de YORGA, que tiene los códigos 12, 120 y 121
- **THEN** recibe un fichero con las personas de los tres códigos y de ningún otro

#### Scenario: CIF desconocido
- **WHEN** se pide un CIF que no tiene ninguna empresa
- **THEN** se rechaza con el motivo

#### Scenario: Empresa sin CIF
- **WHEN** hay una empresa con personas y sin CIF
- **THEN** la pantalla de exportación avisa de que su gente no entra en ninguna sociedad, con su código
