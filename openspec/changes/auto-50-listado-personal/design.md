# Diseño · AUTO-50

## Modelo
- `hr_convenio`: + `regcon_code` (código oficial del convenio colectivo, 14 dígitos), + `vigencia` (fecha). El
  `code` existente pasa a ser el código interno de nóminas (1, 2, 100…) y es la clave del upsert.
- `hr_employee`: + `convenio_id` (convenio propio), + `jornada_pct` (porcentaje tal cual viene, p.ej. 88.83),
  + `situacion` (texto libre), + `fecha_fin_contrato`.
- `hr_employee_condicion` (nuevo, append-only): `employee_id`, `campo` (CATEGORIA | JORNADA_PCT | CONVENIO | CENTRO
  | SITUACION | CONTRATO), `valor_anterior`, `valor_nuevo` (texto legible: nombre de la categoría, del convenio…),
  `fecha_efecto`, `origen` (IMPORT | MANUAL), `actor_email`, `created_at`.

## Decisiones
- **Convenio efectivo** = el de la persona; si no tiene, el de la zona de su centro (regla pura
  `domain/convenio-efectivo.ts`, usada por permisos y por límites de jornada).
- **Jornada semanal** = `round(pct/100 × completa)`, con completa = `convenio.maxMinSemana` del convenio de la persona
  o 2400 min (40 h). Se recalcula en cada import.
- **Historial**: se escribe una fila por campo cuyo valor cambia respecto a la ficha actual, también al crear la
  ficha (de vacío a su valor): así el historial tiene el punto de partida. Un import repetido no escribe nada.
- *Decisión provisional* — **fecha de efecto = día del import**: el listado no dice desde cuándo vale cada valor.
- *Decisión provisional* — **matrícula sin centro**: no se toca el centro que ya tenga la ficha (puede estar puesto
  a mano) y se reporta. No se crean centros.
- *Decisión provisional* — **situación**: la columna «Profesión» la sobrescribe si trae valor; si viene vacía, no
  borra lo que RRHH haya puesto a mano.
- *Decisión provisional* — **lo vacío no borra**: si nóminas trae vacía la categoría, el contrato, el % de jornada,
  la situación, el centro (matrícula sin casar) o el convenio, la ficha conserva lo que tuviera y no se registra
  cambio. Nóminas solo añade o sustituye valores, nunca los quita.
- *Decisión provisional* — **bajas**: con «Fecha baja» se da de baja la ficha; sin fecha de baja y con la ficha de
  baja en el panel, NO se reactiva (podría ser una readmisión que RRHH quiere revisar): se reporta.
- *Decisión provisional* — **convenio desconocido**: no se cambia el convenio de la ficha y se reporta; no se crean
  convenios desde el listado (el catálogo se carga con CONVENIOS.xlsx).
- **Sin correo**: el listado no trae correo; las fichas nuevas reciben el usuario interno `…@fichaje.invalid` de
  AUTO-46 (fichan en la tablet con PIN). Si la ficha ya existía (p.ej. de REQ-012, con su correo), no se toca su
  usuario.
- **Empresa** = código de cuenta de cotización de nóminas (12, 120…), como en REQ-012; se agrupan por sociedad (CIF).
- **Detección del formato**: si la cabecera trae «Porcentaje de jornada» o «Código convenio», es el listado de
  nóminas; si no, el formato de REQ-012.
- **Sociedad (CIF)** (respuesta de Ángeles, dic-2026): `hr_sociedad` con los 8 CIF, cargados en la migración, y
  `hr_company.sociedad_id`. Se casa por nombre exacto sin puntuación ni forma jurídica; lo que no casa se importa y se
  reporta.
- **MOOMAI fuera del registro**: es el Consejo Directivo (en el listado, 6 personas, todas consejeras). Sus personas
  no se importan con ninguno de los dos formatos. Si alguna ya tenía ficha, no se toca y se avisa.

## Privacidad
El listado real (DNI de 409 personas) no entra en git ni en las pruebas; se usa solo para verificar contra una base
local. CONVENIOS.xlsx no tiene datos personales y se guarda en `docs/requerimientos/registro-horario-2026-12/`.

## Preguntas abiertas
- Matrícula 0 (28 personas de varias sociedades): ¿servicios centrales? ¿a qué centro o departamento va?
- ¿Fecha real de cada cambio de situación desde nóminas?
- Sincronización diaria con el programa de nóminas (Ángeles: «no por Excel»): ¿qué programa es y qué exporta?
