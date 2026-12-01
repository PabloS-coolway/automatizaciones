## ADDED Requirements

### Requirement: La marca del pedido sale del PDF y limita la búsqueda
Al leer un pedido de SAP el sistema SHALL tomar la marca de la cabecera «BRAND» del PDF («Coolway», «Ulanka» o
«Musse & Cloud»). Al generar con el maestro de la base de datos, el sistema SHALL buscar los códigos solo entre las
filas de esa marca. Si la marca del PDF no se reconoce o no aparece, el sistema SHALL NOT generar el fichero de ese
pedido y SHALL decir cuál es el pedido y qué marca ha leído.

#### Scenario: Pedido de Ulanka
- **WHEN** se genera el pedido 4603728, cuya cabecera dice BRAND «Ulanka»
- **THEN** las tallas de DALI PNK salen con la referencia 1338525 y los códigos de Ulanka del maestro

#### Scenario: Pedido de Musse&Cloud
- **WHEN** se genera el pedido 4603719, cuya cabecera dice BRAND «Musse & Cloud»
- **THEN** MCTRINITY y BERLY salen con los códigos de Musse&Cloud del maestro

#### Scenario: Pedido de Coolway sin cambios
- **WHEN** se genera el pedido 4603663, cuya cabecera dice BRAND «Coolway»
- **THEN** el fichero sale igual que antes de este cambio, con el mismo cuadre

#### Scenario: Marca desconocida
- **WHEN** el PDF de un pedido no trae una marca reconocida
- **THEN** no se genera ese pedido y se avisa con su número y la marca leída, en vez de buscar en el maestro de otra marca

#### Scenario: Un modelo sin códigos en su marca sale como faltante
- **WHEN** el pedido 4603726 de Musse&Cloud trae MCDANZARIN y en el maestro de Musse&Cloud no hay filas de MCDANZARIN
- **THEN** sus tallas aparecen en «faltantes» y el cuadre lo refleja; no se toman códigos de otra marca

### Requirement: Surtidos de curva de Ulanka y Musse&Cloud
El catálogo de surtidos SHALL reconocer `F` (código del PDF `00F`: una de cada talla de la 36 a la 40, 5 pares),
`G` (`00G`: una de cada talla de la 37 a la 41, 5 pares) y `NY` (`0NY`: 36×1, 37×3, 38×5, 39×4, 40×2, 41×1,
16 pares), con las composiciones leídas en los pedidos 4603728, 4603719 y 4603726.

#### Scenario: Los pedidos de Musse&Cloud cuadran
- **WHEN** se generan los pedidos 4603719 (697 cajas) y 4603726 (889 cajas)
- **THEN** los pares del pedido son 3.704 y 4.857, los mismos que declara el pie de cada PDF

#### Scenario: El pedido de Ulanka cuadra
- **WHEN** se genera el pedido 4603728, que trae cajas `0NY`, `00F`, `00G`, `00L`, `00M` y `00N`
- **THEN** los pares del pedido son 3.480
