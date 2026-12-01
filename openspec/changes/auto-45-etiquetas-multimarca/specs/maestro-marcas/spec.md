## ADDED Requirements

### Requirement: Cada fila del maestro tiene una marca
Cada fila del maestro SHALL tener una marca de las conocidas: Coolway, Ulanka o Musse&Cloud. Las filas que ya
existían antes de este cambio SHALL quedar como Coolway, y la carga del maestro completo (`REFERENCIAS COOLWAY.xlsx`)
y la carga EAN.xlsm + UPC.xlsm SHALL seguir dando de alta filas de Coolway.

#### Scenario: Lo cargado hasta hoy es Coolway
- **WHEN** se aplica la migración sobre el maestro de producción
- **THEN** todas las filas existentes (p. ej. GOAL NAV 8643956) tienen la marca Coolway y ningún código cambia

#### Scenario: La carga del maestro completo sigue siendo de Coolway
- **WHEN** un admin sube `REFERENCIAS COOLWAY.xlsx` como hasta ahora
- **THEN** las filas que da de alta o actualiza son de Coolway

#### Scenario: La limpieza de huérfanas de Coolway no toca otras marcas
- **WHEN** un admin sube `REFERENCIAS COOLWAY.xlsx` y el maestro ya tiene filas de Ulanka y de Musse&Cloud
- **THEN** la limpieza de filas huérfanas solo considera filas de Coolway y ninguna fila de otra marca se borra ni cambia

### Requirement: Carga de códigos por marca desde el Excel de Silvia
Un admin SHALL poder elegir una marca y subir un único Excel de códigos con las columnas modelo (`MODELO`, `STYLE`
o `NAME`), `COLOR`, referencia (`REF` o `REF.`), `SIZE`, `EAN` y, opcionalmente, `UPC`. El sistema SHALL dar de alta
o actualizar, para esa marca, una fila por referencia y talla con el modelo, el color y los códigos con formato
válido. La carga SHALL NOT borrar ninguna fila del maestro.

#### Scenario: Excel de Ulanka con EAN y UPC
- **WHEN** un admin elige «Ulanka» y sube `modelos_EAN13 Y UPC-81.xlsm` (columnas MODELO, COLOR, REF, SIZE, EAN, UPC)
- **THEN** DALI PNK 1338525 talla 37 queda en el maestro como Ulanka con EAN 8433852682322 y su UPC

#### Scenario: Excel de Musse&Cloud sin columna UPC y con «REF.»
- **WHEN** un admin elige «Musse&Cloud» y sube `modelos_EAN13-62.xlsm` (columnas STYLE, COLOR, REF., SIZE, EAN)
- **THEN** MCTRINITY BGE 7613569 queda en el maestro como Musse&Cloud con su EAN en cada talla y sin UPC

#### Scenario: Volver a subir el mismo Excel
- **WHEN** un admin sube por segunda vez el mismo Excel con la misma marca
- **THEN** el informe dice 0 altas y 0 correcciones, y el maestro tiene las mismas filas que antes

#### Scenario: Una carga no borra lo que no viene en el Excel
- **WHEN** el Excel de Ulanka de una campaña nueva no trae referencias que ya estaban cargadas
- **THEN** esas referencias siguen en el maestro con sus códigos

### Requirement: El informe de la carga dice qué entró, qué cambió y qué no se cargó
Al terminar una carga por marca el sistema SHALL devolver un informe con las altas, las correcciones (código
anterior y nuevo) y cada fila o código que no se ha cargado con su motivo (sin referencia, sin código válido, código
repetido en otro producto del Excel, misma referencia y talla con códigos distintos, referencia de otra marca). Un
código que falta SHALL NOT impedir cargar el resto de la fila.

#### Scenario: Fila sin referencia
- **WHEN** el Excel de Musse&Cloud trae MCDANZARIN BLK, CUE, ICE y RED con EAN pero con la columna de referencia vacía
- **THEN** esas filas no se cargan y el informe las lista como «sin referencia»

#### Scenario: El mismo EAN en dos productos
- **WHEN** el Excel de Ulanka trae VEGA BLU 1346716 y VEGA TUR 1396716 en la talla 42 con el mismo EAN 8433852682933
- **THEN** ninguna de las dos tallas se carga con ese EAN y el informe las lista como «EAN repetido en otro producto»
  para que Silvia corrija su Excel

#### Scenario: La misma referencia en dos productos
- **WHEN** el Excel de Ulanka trae KALITA PNK y KALITA PUR con la misma referencia 1438160 y distinto EAN en cada talla
- **THEN** ninguna de esas tallas se carga y el informe las lista como «referencia y talla repetidas» con sus filas

#### Scenario: El mismo UPC en dos productos
- **WHEN** el Excel de Ulanka trae HALO FUX 1378528 y HALO LIL 1388529 con el mismo UPC en una talla
- **THEN** ese UPC no se carga en ninguna de las dos y el informe lo lista; sus EAN, que no se repiten, sí se cargan

#### Scenario: Un código cambia respecto a lo cargado
- **WHEN** una talla ya cargada de Ulanka llega en el Excel con otro EAN
- **THEN** se guarda el EAN nuevo y el informe lo lista como corrección con el EAN anterior y el nuevo

#### Scenario: Tallas que solo tienen un código
- **WHEN** JULIETA YEL 1393485 llega solo con UPC (se vende solo en USA) y KARVA PIS solo con EAN (no se vende en USA)
- **THEN** ambas se cargan con el código que traen; al generar etiquetas, el código que falta sale como faltante

#### Scenario: Referencia que ya es de otra marca
- **WHEN** el Excel elegido como Ulanka trae una referencia que en el maestro es de Coolway
- **THEN** esa fila no se carga, la fila de Coolway no cambia y el informe la lista como «referencia de otra marca»

### Requirement: El maestro muestra la marca
La tabla «Base de datos» SHALL mostrar la marca de cada fila, permitir filtrar por ella e incluirla en la
exportación. El MCP de solo lectura del maestro SHALL incluir la marca en las filas que devuelve.

#### Scenario: Filtrar el maestro por Ulanka
- **WHEN** Silvia filtra la columna marca por «Ulanka» en «Base de datos»
- **THEN** ve solo las filas de Ulanka (p. ej. DALI PNK 1338525) y los totales se calculan sobre ese filtro
