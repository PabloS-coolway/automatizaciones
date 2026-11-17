# Design

## Context

`MasterIndex` (`apps/etiquetas-coolway-api/src/domain/services/master-index.ts`) indexa el maestro por
`STYLE|COLOR|talla SAP|género` y guarda UNA fila por clave: cuando llegan dos referencias con la misma clave (un
producto re-referenciado en SAP), se queda con la que tiene más códigos y, a igualdad, con la primera (BUG-005).
`buildLabels` llama a `master.find(style, color, tallaSap, gender)` y a `master.resolveUpc(...)` sin pasar
`line.refSap`, así que la referencia del pedido no influye. Con NAV/ROS, las dos referencias tienen códigos en
casi todas las tallas → decide el orden de entrada, talla a talla.

La ref SAP del PDF (p. ej. `76033980200S36`) no es la ref del maestro (`7643398`): el tercer dígito es 0 en SAP y
el color en el maestro (RN-01). Por eso RN-01 prohíbe reconstruir la ref del maestro desde la de SAP. Aquí NO se
reconstruye: solo se usa para **elegir entre filas que ya existen** en el maestro.

## Goals / Non-Goals

**Goals:** que la referencia del pedido decida entre referencias candidatas; que todos los códigos salgan de la
referencia elegida; no cambiar nada cuando solo hay una candidata o ninguna coincide.

**Non-Goals:** cambiar la carga del maestro, retirar referencias antiguas, avisos nuevos en la web.

## Decisions

1. **Guardar todas las candidatas por clave** (lista en vez de una fila) y elegir al buscar. Alternativa
   descartada: dejar el índice como está y re-buscar por ref aparte — duplicaría la lógica de talla SAP/ropa.
2. **Comparación por "huella"**: dígitos 1-2 + 4-7 de la ref (`ref.slice(0,2) + ref.slice(3,7)`), igual para la
   ref SAP y la del maestro. NILO: `76`+`3398` en ambas. NAV: `863956` ≠ `863602`. Alternativa descartada:
   comparar los 7 primeros dígitos — nunca coincidirían por el tercer dígito.
3. **Sin coincidencia → criterio actual** (más códigos; a igualdad, la primera). Protege BARESI FUX (la 42 vive en
   otra ref) y cualquier caso en que la ref SAP no tenga equivalente.
4. **`find` y `resolveUpc` reciben la ref SAP opcional**. El UPC propio sale de la fila elegida; el respaldo entre
   géneros (RN-05) sigue con el criterio actual en el otro género, porque allí la ref nunca coincide (76 vs 86).
5. **Nunca mezclar códigos entre referencias**: si la elegida no tiene EAN13, se reporta `missing_ean13`.

## Risks / Trade-offs

- **Huella ambigua** (dos refs del mismo producto con la misma huella y distinto tercer dígito): improbable, el
  tercer dígito es el color y el color ya es parte de la clave. Si pasara, se aplica el criterio actual entre ellas.
- **Pedido con ref vieja y maestro sin códigos en la vieja**: ahora saldrá como faltante en vez de tomar la nueva.
  Es lo correcto (no inventar), pero puede aparecer algún faltante nuevo en pedidos antiguos.

## Despliegue y vuelta atrás

- Solo código de la API; sin migraciones ni variables nuevas. `main` se despliega sola en DigitalOcean
  (App Platform, `.do/app.yaml`) al mergear el PR.
- Vuelta atrás: revertir el PR en GitHub; se redespliega sola. No hay datos que deshacer.
- Sin secretos implicados.
