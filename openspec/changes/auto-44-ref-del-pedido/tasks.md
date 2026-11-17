# Tasks

## 1. Rama

- [ ] 1.1 Trabajar en la rama `fix/AUTO-44-ref-del-pedido` (creada sobre `chore/AUTO-44-sdd`). Verificación: `git branch --show-current`.

## 2. Test de regresión (rojo primero)

- [ ] 2.1 Añadir en `test/label-builder.spec.ts` (o `test/master-index.spec.ts`) los casos GOAL NAV (8643602/8643956, tallas 40-46) y GOAL ROS (7633403/7633551) con la vieja entrando primero en el maestro, y un pedido con la ref SAP nueva. Verificación: `npx jest label-builder` en ROJO con el código actual.
- [ ] 2.2 Casos de no regresión: pedido con ref vieja → sale la vieja; BARESI FUX (42 en 7693169) → como hoy; ref nueva sin EAN13 → `missing_ean13` sin código de la vieja. Verificación: el test describe cada criterio de aceptación.

## 3. Arreglo

- [ ] 3.1 `MasterIndex`: guardar todas las candidatas por clave; `find(..., refSap?)` elige por huella (dígitos 1-2 + 4-7) y, sin coincidencia, por el criterio actual. Verificación: tests de 2.x en VERDE.
- [ ] 3.2 `resolveUpc(..., refSap?)` usa la fila elegida para el UPC propio; respaldo entre géneros sin cambios. `buildLabels` pasa `line.refSap` a ambos. Verificación: tests en verde.
- [ ] 3.3 Romper el arreglo a propósito (ignorar `refSap`) y comprobar que el test vuelve a ROJO; restaurar. Verificación: salida de jest en rojo y luego en verde, pegada en la tarea.
- [ ] 3.4 Registrar el bug (síntoma, causa raíz, test) en `CHANGELOG.md` y en `ESTADO.md`. Verificación: diff.
- [ ] 3.5 Comprobaciones del repo: `npm test`, `npm run typecheck`, `npm run build`. Verificación: todo en verde (los e2e con PDF requieren `pdftotext`).

## 4. Verificación con el negocio

- [ ] 4.1 Con el PDF real del pedido de GOAL NAV/ROS que manda Silvia: generar en local con un maestro que tenga las dos referencias y comprobar los criterios 1, 2 y 5 (todas las tallas con la ref nueva; cuadre de pares igual). Verificación: fichero generado adjunto en AUTO-44.
- [ ] 4.2 Dejar en AUTO-44 el resultado de cada criterio de aceptación y la respuesta a Silvia (no hace falta borrar referencias antiguas).
- [ ] 4.3 Archivar el cambio en la misma rama y PR (caso A) antes del merge; tras el despliegue, Silvia confirma con un pedido real.
