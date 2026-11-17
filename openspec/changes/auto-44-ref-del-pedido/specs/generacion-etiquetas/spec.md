## ADDED Requirements

### Requirement: La referencia del pedido decide entre referencias del mismo producto
Cuando el maestro tenga varias referencias para el mismo modelo, color, talla y género, el sistema SHALL usar para
la etiqueta la referencia que coincida con la referencia SAP de la línea del pedido, comparando los dos primeros
dígitos y los dígitos cuarto a séptimo (el tercer dígito no se compara: en SAP es 0 y en el maestro es el color).
Si ninguna coincide, el sistema SHALL mantener el criterio anterior (la referencia con más códigos y, a igualdad,
la primera).

#### Scenario: GOAL NAV re-referenciado sale entero con la referencia nueva
- **WHEN** el maestro tiene GOAL NAV con la referencia 8643602 (vieja) y 8643956 (nueva) en las tallas 40 a 46, y
  se genera un pedido cuya línea de GOAL NAV trae la referencia SAP 8603956…
- **THEN** todas las tallas de GOAL NAV salen con la referencia 8643956, su SKU `8643956-<talla>` y sus códigos

#### Scenario: GOAL ROS re-referenciado sale entero con la referencia nueva
- **WHEN** el maestro tiene GOAL ROS con 7633403 (vieja) y 7633551 (nueva), y el pedido trae la referencia SAP 7603551…
- **THEN** todas las tallas de GOAL ROS salen con la referencia 7633551

#### Scenario: Un pedido antiguo con la referencia vieja sigue saliendo con la vieja
- **WHEN** el pedido trae la referencia SAP 8603602… para GOAL NAV
- **THEN** las tallas salen con la referencia 8643602 y sus códigos

#### Scenario: Ninguna referencia coincide con la del pedido
- **WHEN** el pedido de BARESI FUX trae una referencia SAP que coincide con 7693164 pero la talla 42 solo existe en
  el maestro como 7693169
- **THEN** la talla 42 sale con 7693169, como hasta ahora

### Requirement: Los códigos salen de la misma referencia elegida
El sistema SHALL tomar el EAN13, el UPC propio, el CODE128 y el SKU de la misma referencia elegida para la talla, y
SHALL NOT completar un código que le falte con el de otra referencia del mismo modelo, color y género; ese código
SHALL reportarse como faltante. El respaldo de UPC entre géneros (RN-05) se mantiene.

#### Scenario: A la referencia nueva le falta el EAN13
- **WHEN** el pedido de GOAL NAV trae la referencia 8603956…, la talla 44 de 8643956 no tiene EAN13 en el maestro y
  la de 8643602 sí lo tiene
- **THEN** la talla 44 sale con la referencia 8643956 y aparece en faltantes como `missing_ean13`, sin el EAN de 8643602
