# Design

## Context

Ver proposal.md (Why). Lo que ya existe y condiciona el enfoque:

- **Fichaje (REQ-008)** en `apps/etiquetas-coolway-api/src/rrhh`: `hr_time_entry` solo-añadir con hora del servidor;
  máquina de estados pura en `domain/fichaje.ts` (`FUERA → TRABAJANDO ⇄ EN_PAUSA → FUERA`); correcciones por asiento
  `VOID`; autocorrección del empleado hasta 14 días (`corregirPropio`); panel con incidencias de jornadas sin cerrar.
- **Jornada teórica**: solo `Employee.weeklyMinutes`, repartida a partes iguales L–V en `domain/horario.ts`.
- **Organización (REQ-012)**: `Company`, `Zone → Convenio`, `Center.zoneId`; el convenio del empleado es
  `center.zone.convenio`. `Convenio` hoy solo lleva permisos de ausencia.
- **Login**: JWT (`JWT_EXPIRES_IN`, 12 h por defecto) sobre `app_user`; `Employee.userId` es obligatorio y único, y
  `app_user.email` es obligatorio. Guard de RRHH (`RrhhGuard`) con roles EMPLEADO / MANAGER / RRHH / ADMIN y rama
  del organigrama por `managerId`.
- **Zona horaria**: el servidor en DigitalOcean corre en UTC y `rangoDiaDe` usa la hora local del servidor, así que
  hoy los «días» de fichaje empiezan a la 01:00 (invierno) / 02:00 (verano) de Madrid. No hay zona horaria por
  centro.
- **Despliegue**: una app de DO (`etiquetas-coolway`) con `static_site web` en `/` y `service api` en `/api`, auto
  despliegue desde `main`, migraciones Prisma al arrancar.

## Goals / Non-Goals

**Goals:**
- Una sola regla de «qué se puede fichar ahora» (pura, testeada) usada por la app, la tablet y la autocorrección.
- App de fichaje separada del panel, pequeña (pocas decenas de KB), en el mismo origen para reutilizar `/api`.
- Despliegue gradual: nada cambia para quien no tenga el control activado.

**Non-Goals:**
- Reescribir el fichaje existente ni migrar fichajes antiguos.
- Notificaciones push del sistema operativo: el aviso de fin de turno es dentro de la app abierta (y la incidencia en
  el panel). Push puede venir después.

## Decisions

### D1 · Modelo de datos (migración aditiva)
- `hr_center`: `time_zone` (texto IANA, por defecto `Europe/Madrid`; es la zona VIGENTE, caché de la última fila del
  historial), `control_jornada` (bool, por defecto false).
- `hr_center_zona`: historial de zonas de la tienda: `center_id`, `time_zone` (IANA), `desde` (fecha local de efecto),
  `actor_email`, `created_at`. La zona de una tienda en una fecha = la fila con mayor `desde` ≤ esa fecha. La
  migración crea una fila por tienda con `Europe/Madrid` desde el inicio.
- `hr_time_entry` (columnas nuevas, nullable para los fichajes antiguos): `time_zone` (IANA) y `utc_offset_min`
  (p. ej. 60 o 120) aplicados en ese instante. Se rellenan en todo fichaje nuevo (app, tablet, panel, correcciones).
  Los antiguos se leen como `Europe/Madrid` con el desfase calculado para su instante.
- `hr_center_horario`: `center_id`, `dia_semana` (1–7), `abre`, `cierra` (minutos desde 00:00); hasta dos filas por día
  (horario partido). Sin filas para un día = cerrado; tienda sin ninguna fila = sin límite de apertura.
- `hr_center_excepcion`: `center_id`, `fecha`, `cerrado` (bool) y tramos (`abre1, cierra1, abre2, cierra2`), único por
  (centro, fecha). Manda sobre el horario semanal y sobre `hr_holiday`.
- `hr_convenio`: `max_min_dia`, `max_min_semana`, `descanso_min_entre_jornadas`, `margen_min_entrada` (todos nullable →
  valor general 540 / 2400 / 720 / 10).
- `hr_employee`: `control_jornada` (bool nullable: null = hereda del centro), `pin_hash`, `pin_intentos`,
  `pin_bloqueado_hasta`.
- `hr_turno`: `employee_id`, `fecha` (date), `inicio`, `fin` (minutos desde 00:00 del día, `fin` puede pasar de 1440
  para turnos que cruzan medianoche), `descanso_min`, `actor_email`, timestamps; único por (empleado, fecha).
  Un turno es «del día» en la zona horaria del trabajador.
- `hr_excepcion_jornada`: `employee_id`, `fecha`, `motivo` (obligatorio), `actor_email`, `created_at`; único por
  (empleado, fecha).
- `hr_tablet`: `center_id`, `nombre`, `token_hash`, `activa`, `actor_email`, `ultimo_uso`.

*Alternativa descartada:* plantilla semanal fija por persona. Pablo eligió cuadrantes; «copiar semana» cubre a las
oficinas con horario fijo sin otra tabla.

### D2 · Zona horaria del trabajador
Las tiendas pueden cambiar de zona (una mal puesta que se corrige, una apertura fuera de la Península, un traslado), y
el registro horario tiene que seguir diciendo la hora local real de cada fichaje. Por eso:
- Siempre zonas IANA, nunca desfases fijos («UTC+1»): el desfase cambia dos veces al año y lo calcula `Intl`.
- La zona es un dato **con fecha de efecto** (`hr_center_zona`), no un valor que se sobrescribe.
- Cada fichaje **congela** su zona y su desfase al registrarse (`hr_time_entry.time_zone`, `utc_offset_min`): para
  enseñar o exportar un fichaje se usan esos valores, no la zona actual de la tienda ni la tienda actual del
  trabajador.
- Los turnos se guardan en hora local (`fecha` + minutos) y se interpretan con la zona de la tienda vigente en esa
  fecha; un cambio de zona mantiene la hora local de los turnos futuros (y avisa de cuántos hay).

La zona del trabajador es la de su centro en esa fecha; sin centro (oficinas/departamentos), `Europe/Madrid`. Todos los cálculos
de «hoy», «esta semana» (lunes a domingo), turnos y apertura se hacen en esa zona con `Intl` (sin dependencias
nuevas; helper puro `domain/zona-horaria.ts`). Los cálculos de día nuevos y `rangoDiaDe` pasan a usar la zona del
trabajador, lo que de paso corrige el corte a la 01:00 de hoy. Se guarda siempre UTC en BD.

*Alternativa descartada:* `TZ=Europe/Madrid` en el contenedor: rompería Canarias y escondería el problema.

### D3 · Regla pura de jornada (`domain/limites-jornada.ts`)
Función pura `evaluarMarcaje(contexto, marcaje, instante) → { permitido: true } | { permitido: false, motivo, desde? }`.
El contexto lo arma la capa de aplicación: fichajes efectivos del día y de la semana, turno del día, horario de
apertura efectivo del día (semanal + excepción + festivo), límites resueltos (contrato + convenio + generales),
excepción del día y última salida. Reglas exactamente como `specs/limites-jornada`. `OUT` y `BREAK_START` solo
pasan por la máquina de estados existente. El orden de comprobación fija qué motivo se enseña (turno → margen →
apertura → descanso → horas del día → horas de la semana) y se testea.

`FichajeService.fichar` y `corregirPropio` llaman a esta regla cuando el control está activo para el trabajador;
las correcciones de RRHH (`corregir`) no. Las comprobaciones del cuadrante (spec `horarios-cuadrantes`) son otra
función pura `evaluarTurno` que reutiliza los mismos límites.

### D4 · Concurrencia
Dos toques seguidos (o móvil y tablet a la vez) podrían saltarse la máquina de estados. `fichar` pasa a ejecutarse en
una transacción con bloqueo por empleado (`SELECT … FOR UPDATE` sobre la fila de `hr_employee`) antes de leer los
fichajes del día y añadir el nuevo.

### D5 · Acceso desde el móvil
Mismo `POST /api/auth/login`. La app guarda el JWT en `localStorage` con su propia clave. Para no pedir login cada
12 h, la app usa un token específico de fichaje: `POST /api/fichaje/sesion` (con el JWT normal) devuelve un token con
`scope: 'fichaje'` y caducidad de 30 días, que solo autorizan las rutas `/api/fichaje/*`. El panel sigue con 12 h.

*Alternativa descartada:* subir `JWT_EXPIRES_IN` para todos: daría sesiones largas también al panel de administración.

### D6 · Tablet de tienda
- Alta desde el panel (encargado de esa tienda, RRHH o admin): se genera un secreto aleatorio que se enseña una vez
  como enlace/QR (`/fichar/tablet#<secreto>`); en BD solo su hash. La tablet lo guarda y lo manda en cada llamada
  (`X-Tablet-Token`). Desactivar = `activa=false`, efecto inmediato.
- Fichar en tablet: `POST /api/fichaje/tablet/fichar { codigoEmpleado, pin, marcaje }`. Se busca el empleado por
  `employeeCode` entre los del centro de la tablet (el código es único por empresa; dentro de una tienda se asume
  único — si no, se pide también la empresa). PIN con hash (bcrypt, como las contraseñas). 5 fallos → bloqueo 15 min
  en el empleado (vale para todas las tablets). Sin sesión: cada fichaje lleva su PIN. `source = 'TABLET'`.
- Trabajadores sin correo: al darles PIN, si no tienen usuario, se les crea un `app_user` con correo interno no
  enrutable `<empresa>-<codigo>@fichaje.invalid` y contraseña aleatoria no comunicada (respeta `userId` obligatorio
  sin tocar el esquema de usuarios).

### D7 · App `apps/fichaje-web`
React + Vite + TypeScript, sin react-bootstrap (CSS propio mínimo) para que pese poco; manifest y service worker
básico para instalarse (el service worker NO guarda fichajes en cola: sin red, error claro). Dos modos: personal
(`/fichar/`) y tablet (`/fichar/tablet`). Usa `@yorga/contracts` para los DTOs. Se publica como segundo
`static_site` en la misma app de DO con `routes: /fichar` (Vite `base: '/fichar/'`), así llama a `/api` con rutas
relativas como el panel.

*Alternativa descartada:* ruta dentro del panel actual: arrastra todo el bundle del panel a la tablet y al móvil.

### D8 · API nueva (`/api/fichaje/*` y `/api/rrhh/*`)
- App: `GET /fichaje/hoy` (estado, posibles, turno, horas día/semana vs límites, aviso de fin), `POST /fichaje/marcar`,
  `GET /fichaje/semana`. (El PIN lo asigna solo RRHH desde el panel; la app del móvil no tiene ruta para ponerlo.)
- Tablet: `GET /fichaje/tablet/estado`, `POST /fichaje/tablet/fichar`.
- Panel: horario y excepciones de tienda, límites de convenio (en Maestros), cuadrante (`GET/PUT
  /rrhh/cuadrante?semana=…&centro=…`, copiar semana), excepciones de jornada, tablets, PIN, activar control. Mismo
  guard y rama de organigrama que hoy; todo cambio pasa por `RrhhActivityRecorder`.
- Las respuestas de rechazo devuelven 409 con `{ motivo, desde? }` para que la app lo enseñe tal cual.

### D9 · Panel (apps/etiquetas-coolway-web)
- Personas › **Cuadrante** (encargados y RRHH): rejilla semana × personas de la rama visible, edición por celda
  (entrada, salida, descanso o libre), «copiar a la semana siguiente», motivo del rechazo en la propia celda;
  excepción del día desde el editor de la celda; columna «Control» (hereda / sí / no) y «Asignar PIN» (RRHH).
- Personas › **Horarios y tablets** (RRHH; el encargado ve su tienda): horario semanal con dos tramos, excepciones
  por fecha, zona horaria con historial y fecha de efecto, control de jornada de la tienda y tablets (enlace de
  un solo uso). Debajo, para RRHH, **límites de jornada por convenio**.
- Panel de fichajes: incidencia «sigue trabajando pasado su turno» aparte y botón «abrir excepción» para hoy.
- Las horas de cada fichaje se pintan en la zona con la que se registró, y las correcciones interpretan la hora
  tecleada en la zona del trabajador (la API devuelve `zona` en el detalle del día).

*Cambio respecto al primer diseño:* iban dentro de «Maestros» (límites en Convenios; horarios en Tiendas). Se han
puesto en pestañas propias porque las usan también los encargados, que no ven «Maestros», y porque «Maestros»
ya es una pantalla muy cargada.

## Risks / Trade-offs

- [Bloquear entradas puede dejar sin registrar trabajo real] → la salida nunca se bloquea, la excepción del
  encargado es inmediata desde el panel y el control se activa por persona/tienda. Que RRHH/asesoría lo valide antes
  de activarlo en tiendas (proposal · Impact).
- [Una tienda sin cuadrante bloquea a toda su plantilla al activar el control] → activar solo tras tener el
  cuadrante de la semana; el panel avisa al activar si hay trabajadores sin turnos esta semana.
- [Cambiar `rangoDiaDe` a la zona del trabajador cambia cómo se agrupan fichajes antiguos entre 00:00 y 01:00/02:00]
  → es la agrupación correcta; afecta a muy pocos fichajes (nocturnos). Se dice en el CHANGELOG.
- [PIN de 4 cifras adivinable] → bloqueo por intentos por empleado, la tablet solo acepta trabajadores de su tienda y
  hay que tener el secreto de la tablet.
- [Turnos que cruzan medianoche] → `fin > 1440`; el turno pertenece al día en que empieza.
- [Cambio de hora: la noche de octubre la 02:00–03:00 existe dos veces y la de marzo no existe] → los instantes se
  guardan en UTC y la duración se calcula sobre UTC (una jornada nocturna de octubre suma la hora real de más); un
  turno que empezaría en una hora local que no existe (marzo) se rechaza al guardar con su motivo.
- [Base de zonas desactualizada en el contenedor] → Node trae su propia base IANA (ICU completo desde Node 13);
  se actualiza con la imagen de Node.
- [Tamaño del cambio] → se entrega por fases en PRs separados (ver tasks.md), cada uno desplegable sin activar nada.

## Migration Plan

**Despliegue y vuelta atrás**
1. Fase A (datos + regla + API) mergeada en `main` → DO despliega y aplica la migración aditiva. Con
   `control_jornada` a false en todo, nada cambia para nadie.
2. Fase B (panel: horarios, límites, cuadrante, tablets, PIN) y Fase C (app `/fichar`, nuevo `static_site` en
   `.do/app.yaml`; el spec en vivo se actualiza con `doctl apps update` con OK de Pablo, conservando los secretos).
3. Piloto: activar el control para Informática con su cuadrante; luego una tienda con tablet; luego el resto, cuando
   RRHH lo valide.
- **Vuelta atrás**: desactivar `control_jornada` (vuelve el fichaje libre al instante, sin desplegar); desactivar
  tablets; si hace falta, revertir el PR — la migración es aditiva y las columnas/tablas nuevas pueden quedarse.
- **Secretos**: no hay secretos nuevos en variables de entorno; el secreto de cada tablet y los PIN solo existen
  como hash en Postgres. Nada en el repo.

## Open Questions

- Si en alguna tienda dos trabajadores de empresas distintas comparten número de empleado (el código es único por
  empresa): se resuelve pidiendo la empresa en la tablet solo en ese caso; se confirma con los datos reales.
- Valores reales de los convenios y horarios de cada tienda: los pone RRHH; mientras, valen los generales.
