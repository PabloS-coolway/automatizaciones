# REQ-014 · Registro horario del Grupo Yorga — lo que pide RRHH y el plan

> Origen: correo de Ángeles (RRHH) del 4-dic-2026, con copia a Sonia. Adjuntos en
> [`docs/requerimientos/registro-horario-2026-12/`](../../../docs/requerimientos/registro-horario-2026-12/)
> (el listado de personal NO se versiona: tiene el DNI de 409 personas).
> Base: AUTO-46 (app de fichaje con cuadrantes, en producción) y REQ-012 (RRHH multi-sociedad).

## 1. Qué nos han mandado

| Documento | Qué es | Lo que sacamos |
|---|---|---|
| REGISTRO HORARIO.pdf | Las obligaciones legales y las respuestas a nuestras preguntas de REQ-012 | Requisitos del registro, permisos, vacaciones, calendario, origen de los datos |
| NUEVOS PERMISOS.jpg | Cuadro del RDL 42/2026 (permisos cambiados hace una semana) | Duelo 10/3–5 días laborables, nacimiento 20 semanas (34 monoparental), eutanasia 1 día |
| CONVENIOS.xlsx | 32 convenios con su código interno, código oficial (REGCON) y vigencia | Catálogo de convenios |
| LISTADO PERSONAL (dic-2026) | 409 personas de 8 sociedades y 29 convenios, agrupadas por «matrícula» (tienda) | Convenio y % de jornada por persona, situación, fechas |

## 2. Lo que pide RRHH, punto por punto, y cómo queda

| # | Lo que pide | Estado hoy | Qué hacemos |
|---|---|---|---|
| R1 | Registro diario de inicio y fin de cada jornada, y de cada franja si es partida, para **todos** | ✅ AUTO-46 (fichaje móvil y tablet, solo-añadir, hora del servidor, zona de la tienda) | — |
| R2 | Fichar solo dentro del horario que marque Dirección, con 10–30 min de permisividad | ✅ AUTO-46 (turno del cuadrante + margen del convenio, configurable) | **AUTO-49**: oficinas y equipos con horario flexible (franja de entrada) sin copiar el cuadrante cada semana |
| R3 | A disposición del trabajador, representantes e Inspección; conservar 4 años y poder guardarlo **fuera** del sistema | 🟡 se conserva (no se borra nada), pero no había exportación legal | **AUTO-51**: exportación CSV por persona, tienda o sociedad y periodo, con franjas, correcciones y días sin cerrar |
| R4 | Borrar solo cuando lo decida RRHH, nunca el sistema | ✅ no hay purga automática | Documentado; cuando RRHH lo pida, un borrado manual con traza (no ahora) |
| R5 | En el registro: nombre, DNI, categoría, antigüedad, **cambios de situación** (categoría, jornada), **% de jornada** y la tienda | 🟡 la ficha tiene casi todo, pero no el % de jornada, ni la situación, ni el historial | **AUTO-50**: importar el listado (convenio y % por persona, situación, historial de cambios) |
| R6 | Un apartado para la situación de la persona (guarda legal, excedencia, sustitución…) | ❌ | **AUTO-50**: campo «situación», que RRHH edita (hoy llega en la columna «Profesión») |
| R7 | Convenio de cada persona (código oficial; particularidades por zona) | 🟡 el convenio salía de la zona de la tienda | **AUTO-50**: convenio por persona (manda sobre el de la zona) y catálogo de los 32 convenios con REGCON y vigencia |
| R8 | Permisos generales del Estatuto (y ya actualizados por el RDL 42/2026); los del convenio solo si el trabajador los pide | 🟡 hay tipos de ausencia configurables, pero sin duración legal | **AUTO-52**: catálogo de permisos con duración y unidad. **Lo valida Ángeles antes de cargarlo** |
| R9 | Vacaciones 30 días naturales; asuntos propios solo si el convenio los da (Valencia: 1); día de cumpleaños solo en tiendas | 🟡 saldo de vacaciones existe | Dentro de **AUTO-52** |
| R10 | Altas y bajas **en el día**, no por Excel: «ensamblar con el programa de nóminas» | ❌ hoy es por Excel | **Fase siguiente** (ver §4): saber qué programa de nóminas es y si tiene exportación o API. Mientras, el importador de AUTO-50 cubre el arranque |
| R11 | Sociedades con varios números (YORGA 12 y 120): son códigos de cuenta de cotización por convenio/provincia; se pueden agrupar por CIF | ✅ CIF recibidos (dic-2026) | **AUTO-50**: los códigos de empresa se agrupan por CIF. **MOOMAI** (Consejo Directivo, 6 personas) queda fuera del registro horario por indicación de RRHH. Pendiente: exportar por CIF (AUTO-51 exporta por código de empresa) |
| R12 | Calendario laboral anual por tienda: festivos, periodo de vacaciones y domingos de apertura | 🟡 hay festivos por tienda y excepciones de apertura | **Fase siguiente**: importar el calendario anual que RRHH está preparando (formato a acordar) |
| R13 | Acuerdos sindicales o por zona (p. ej. sábados por la tarde pagados distinto) | ❌ | Después de implantar, cuando RRHH pase su unidad de red |
| R14 | No meter el texto del convenio en la ficha de cada uno | ✅ no se hace | — |

## 3. Lo que se ha hecho hoy (4-dic-2026), en ramas para revisar

| Tarea | Rama | Qué | Verificación |
|---|---|---|---|
| **AUTO-49** | `feat/AUTO-49-horario-habitual` | Horario habitual por persona o departamento con franja de entrada flexible; cuadrante > persona > departamento; no aplica en festivos ni ausencias | Pruebas de dominio, servicio y web; prueba real en local (persona y departamento): rechaza antes de la franja con el motivo, deja dentro, avisa al cumplir 8 h. La prueba real cazó un fallo (el contexto perdía la franja), arreglado con regresión |
| **AUTO-51** | `feat/AUTO-51-export-registro` | Exportación CSV del registro legal (una fila por franja, correcciones visibles, días sin cerrar, zona de la tienda); permisos por rol; DNI solo para RRHH/Admin; traza en la actividad | 33 pruebas nuevas; prueba real en local con jornada partida, Canarias, turno nocturno y corrección |
| **AUTO-50** | `feat/AUTO-50-listado-personal` | Importar el listado de nóminas y CONVENIOS.xlsx; convenio y % de jornada por persona, situación, historial de cambios; RRHH los edita en la ficha | Listado real importado dos veces en local: 409 fichas y 32 convenios, 0 convenios desconocidos; el segundo import no cambia nada. Prueba real con la API: la ficha devuelve convenio, % e historial |
| **AUTO-52** | — | Permisos del Estatuto actualizados | Propuesta en la tarea, pendiente de que Ángeles valide la tabla |

Orden de merge recomendado: AUTO-49 → AUTO-50 → AUTO-51. Probadas las tres juntas (4-dic-2026):
- Conflictos solo de «añadir en los dos lados», y se resuelven quedándose con ambos: CHANGELOG, ESTADO y, entre 49 y 50, el modelo `Employee` de `schema.prisma`.
- Las dos migraciones se aplican limpias en una base vacía, sin diferencias con el esquema.
- Typecheck y build en verde. Pruebas: API 648 (solo falla e2e-gt1 por pdftotext, igual que en main), web 128 y app 16.
- Prueba real con la API: horario habitual sobre una ficha importada, y la exportación saca el % de jornada de AUTO-50.

**Antes de usar AUTO-50 en producción:**
1. Cargar CONVENIOS.xlsx.
2. Poner a cada centro su código de sucursal (`SUC.01` = matrícula 1). Si no, todas las personas salen en «matrículas sin centro».
3. Decidir qué hacer con la matrícula 0 (28 personas: 24 de RAMPAL y 1 de GROWTH, YORGA, MAYUKA y VANYOR).

## 4. Siguiente fase (no empezada)

1. **Conexión con nóminas (R10).** Preguntar a Ángeles/Tomás qué programa de nóminas usan (y versión), si tiene
   exportación programable o API, y si el «Listado de personal» sale de él. Con eso: o un volcado diario automático
   con el mismo lector de AUTO-50, o una integración directa. Sin esto no se puede prometer «en el día».
2. **Calendario laboral (R12).** Acordar con RRHH el formato del calendario anual por tienda (festivos nacionales,
   autonómicos y locales; periodo de vacaciones; domingos de apertura) e importarlo sobre lo que ya existe.
3. **Activación por fases** (como estaba en AUTO-46): piloto de Informática con horario habitual (Pablo), una tienda
   con tablet, y el resto cuando RRHH/asesoría validen el bloqueo.
4. **Acuerdos por zona (R13)** cuando RRHH pase su unidad de red.

## 5. Preguntas para Ángeles / Dirección

1. **Bloquear la salida.** El PDF dice «sin que se pueda fichar ni antes ni después de la jornada». Hoy la entrada y
   la vuelta de pausa se bloquean fuera de horario, pero **la salida nunca**: si alguien se queda más, el registro
   tiene que decir la hora real (bloquearla falsearía el registro). Proponemos mantenerlo así y que RRHH vea esas
   horas de más como incidencia. ¿De acuerdo?
2. **Margen.** ¿Qué margen por convenio (10, 15, 30 min)? Hoy es 10 min si el convenio no dice otra cosa.
3. **DNI en exportaciones.** Provisional: solo RRHH/Admin. ¿Encargados y representantes deben recibirlo?
4. **Matrícula → tienda.** El listado agrupa por «matrícula» (0, 1, 2…). ¿La matrícula es el número de sucursal
   (SUC.01…)? ¿La 0 son los servicios centrales? Necesitamos esa tabla para casar personas y tiendas.
5. **Jornada completa por convenio.** El % de jornada se convierte en horas sobre la jornada completa del convenio
   (40 h por defecto). ¿Algún convenio tiene otra jornada completa (anual o semanal)?
6. **Programa de nóminas** (ver §4.1). Los **CIF** ya los mandó Ángeles (dic-2026).
7. **Permisos (AUTO-52).** Validar la tabla de la tarea y decir qué convenios tienen particularidades ya pedidas.
8. **Representantes legales.** ¿Necesitan un acceso propio (solo lectura del registro de su centro) o basta con que
   RRHH les entregue la exportación?
