# Tasks

Se entrega en tres PRs (Fase A, B y C), cada uno desplegable sin activar nada para nadie (`control_jornada` a false).
Caso B: los criterios de tablet, piloto y tiendas solo se comprueban en producción.

## 1. Preparación

- [x] 1.1 Crear la rama `feat/AUTO-46-app-fichaje` desde `origin/main` en el worktree `automatizaciones-auto-46` y verificar con `git branch --show-current`
- [x] 1.2 Arrancar en local (`npm run setup`, `npm run dev`) en el worktree y verificar que el panel abre y `npm run typecheck && npm test` está en verde antes de tocar nada (base: 3 fallos de e2e-gt1 por falta de pdftotext en este ordenador, ajenos al cambio)

## 2. Fase A · Datos y zona horaria

- [x] 2.1 Migración aditiva con las tablas y columnas de design D1 (horario y excepciones de tienda, límites de convenio, turnos, excepciones de jornada, tablets, PIN, `control_jornada`, `time_zone`); verificar con `prisma migrate dev` en local y que la migración no tiene DROP ni NOT NULL sobre columnas existentes
- [x] 2.2 Helper puro `domain/zona-horaria.ts` (inicio/fin de día y semana lunes–domingo en una zona IANA, minutos del día) con tests de Madrid y Canarias, incluido el cambio de hora del 28-mar-2027 y del 31-oct-2027
- [x] 2.3 `rangoDiaDe` y los cálculos de día del fichaje pasan a la zona del trabajador; verificar que los tests existentes de fichaje siguen en verde y añadir uno con un fichaje a las 00:30 de Madrid que cae en el día correcto
- [x] 2.4 Historial de zona por tienda (`hr_center_zona`, fila inicial Europe/Madrid por tienda en la migración) y zona del trabajador en una fecha; tests de «La tienda cambia de zona», «Trabajador que cambia de tienda» y «Cambio con fecha de efecto»
- [x] 2.5 Todo fichaje nuevo (app, tablet, panel, correcciones) guarda `time_zone` y `utc_offset_min`; la lectura usa esos valores (y Europe/Madrid para los antiguos); tests de «Fichaje en horario de invierno y de verano», de la noche del 31-oct-2027 (la hora repetida suma) y de un turno a las 02:30 del 28-mar-2027 (rechazado, en 3.2 con `evaluarTurno`)
- [x] 2.6 Resolver de límites (contrato + convenio + generales 9 h / 40 h / 12 h / 10 min) con tests de los escenarios «Convenio sin rellenar», «Convenio con límites propios» y «Contrato a tiempo parcial»
- [x] 2.7 Horario efectivo de la tienda en una fecha (semanal + excepción + festivo) con tests de «Horario partido», «Black Friday» y «Festivo con apertura»

## 3. Fase A · Reglas puras

- [x] 3.1 `evaluarMarcaje` (design D3) con un test por escenario de `specs/limites-jornada` (demasiado pronto, tienda cerrada, semana cumplida, turno de la hoja cumplido, descanso mínimo, salida tarde, excepción, la excepción no salta el máximo diario) y un test del orden de los motivos
- [x] 3.2 `evaluarTurno` para el cuadrante con tests de «Turno fuera de apertura», «Semana por encima del contrato», «Poco descanso entre jornadas» y de que el cuadrante de la hoja de Informática (L–J 8:15–18:00 con 90 min, V 7:30–14:30) suma 2400 min y pasa
- [x] 3.3 Romper a propósito una regla (p. ej. quitar la comprobación de semana) y ver al menos un test en rojo; volver a dejarla y anotarlo en el PR — hecho: sin la comprobación de semana fallan 2 tests (Semana cumplida y orden de motivos); restaurada, 32/32

## 4. Fase A · API

- [x] 4.1 `FichajeService.fichar` con transacción y bloqueo por empleado (design D4) y llamada a `evaluarMarcaje` si el control está activo; test de integración contra Postgres local con dos fichajes simultáneos de entrada (solo uno pasa) y uno con el control desactivado (comportamiento de hoy) — hecho: con 8 entradas simultáneas; sin el bloqueo la carrera aparece (2 entradas) en 1 de 3 ejecuciones, con él 3/3 en verde. Se ejecuta con `RRHH_IT_DATABASE_URL`
- [x] 4.2 `corregirPropio` aplica `evaluarMarcaje` en la hora corregida; las correcciones de RRHH no; tests de «Autocorrección que se pasa» y «Corrección de RRHH»
- [x] 4.3 Rutas `/api/fichaje/*` de la app (hoy, marcar, semana, pin, sesión de 30 días con `scope: fichaje`) con DTOs en `@yorga/contracts`; verificar con curl en local: login → sesión → hoy → marcar, y que el token de fichaje recibe 401/403 en `/api/rrhh/empleados` — hecho: curl en local (sesión 30 días, hoy en Atlantic/Canary, marcar, PIN 400/204, semana); token de fichaje en /api/rrhh/empleados → 403; con control y sin turno → 409 SIN_TURNO
- [x] 4.4 Rutas de tablet (alta con secreto mostrado una vez, desactivar, estado, fichar con código + PIN, bloqueo 5 fallos / 15 min, solo trabajadores del centro); tests de «Intentos fallidos», «Trabajador de otra tienda» y «Tablet desactivada»
- [x] 4.5 Rutas del panel: horario/excepciones de tienda, límites de convenio, cuadrante (leer, guardar con `evaluarTurno`, copiar semana con aviso de lo no copiado), excepciones de jornada, activar control, asignar PIN (creando usuario interno `@fichaje.invalid` si no tiene); todas por la rama del organigrama y con `RrhhActivityRecorder`; tests de «Encargado de otra tienda», «Turno de ayer» y «Copia con choque de festivo» — hecho; además el importador de fichas crea un usuario interno (`@fichaje.invalid`, solo tablet) para quien no tiene correo, en vez de saltarlo
- [x] 4.6 Incidencia «sigue trabajando pasado su turno» en el panel de fichajes; test con un turno hasta las 14:00 y la jornada abierta a las 14:15
- [x] 4.7 `npm run typecheck && npm test && npm run build` en verde, CHANGELOG/ESTADO actualizados y PR de Fase A con la clave AUTO-46 (lo revisa y mergea Pablo) — comprobaciones en verde (527 tests + los 3 e2e de etiquetas en contenedor con pdftotext), CHANGELOG/ESTADO hechos; PR de la fase A subido el 1-dic-2026

## 5. Fase B · Panel de RRHH

- [x] 5.1 Maestros: límites en Convenios; horario partido, zona horaria, excepciones y «control de jornada» en Tiendas; tests vitest de los formularios y comprobación en el navegador local
- [x] 5.2 Pestaña Cuadrante (semana × personas, editar celda, libre, copiar semana anterior, error por celda con el motivo); comprobar en local montando el cuadrante de la hoja de Informática y un turno rechazado por apertura
- [x] 5.3 Tablets de la tienda (alta con enlace/QR mostrado una vez, desactivar) y PIN en la ficha del empleado; comprobar en local que el secreto no vuelve a enseñarse
- [x] 5.4 Panel de fichajes: incidencia de turno pasado y botón «abrir excepción» con motivo obligatorio; aviso al activar el control si hay trabajadores sin turnos esta semana
- [x] 5.5 Actualizar la guía de uso del panel (ruta /guia) con cuadrante, horarios, límites, tablets, PIN y excepciones; comprobar que se ve en local
- [x] 5.6 typecheck + test + build en verde y PR de Fase B con la clave AUTO-46 — comprobaciones en verde; falta push + PR (OK de Pablo)

## 6. Fase C · App de fichaje

- [x] 6.1 Crear `apps/fichaje-web` (React + Vite, `base: '/fichar/'`, CSS propio, manifest + service worker sin cola de fichajes) en el monorepo y verificar `npm run build -w @yorga/fichaje-web` con un bundle inicial por debajo de 80 KB gzip — hecho: 50 KB gzip
- [x] 6.2 Modo personal: login, pantalla única (estado, turno, horas día/semana, solo botones posibles, motivo del rechazo, aviso 10 min antes del fin), ver mi semana y poner mi PIN; tests vitest de botones según estado, motivo de rechazo y «Sin conexión»
- [x] 6.3 Modo tablet: activar con el enlace, teclado de código + PIN, confirmación con la hora y vuelta sola al inicio; tests vitest del flujo y del bloqueo
- [x] 6.4 Probar en local en un móvil real por la red (Android y iPhone): instalar en la pantalla de inicio y fichar los cuatro marcajes — hecho con emulación (Playwright, iPhone 13 y iPad) contra la API local; la prueba en un teléfono físico queda para la verificación con el negocio (8.1)
- [x] 6.5 Añadir el `static_site` `fichaje` con ruta `/fichar` a `.do/app.yaml`; typecheck + test + build en verde y PR de Fase C con la clave AUTO-46 — comprobaciones en verde; además la página Fichar del panel pasa a /mi-jornada para dejar /fichar a la app; falta push + PR (OK de Pablo)
- [x] 6.6 Quitar la pestaña «PIN de la tablet» del móvil y la ruta `PUT /fichaje/pin` (decisión de Pablo, 2-dic-2026): el PIN lo asigna solo RRHH desde el panel; guía del panel y textos actualizados; typecheck + test + build en verde
- [x] 6.7 Estilo de Tareas Yorga y pensada para el móvil (petición de Pablo, 2-dic-2026): tokens de Tareas (violeta, Inter, tarjetas de 16 px, botón de marca), barra violeta fija con safe-area, pestañas abajo, reloj y estado en la tarjeta de inicio, KPIs con barra de progreso de la semana, botones de 64 px (80 en tablet) con icono; capturas con Playwright en iPhone 13, iPhone SE e iPad sin desborde horizontal; 55 KB gzip
- [x] 6.8 BUG (2-dic-2026, visto por Pablo en producción): «Mi semana» sumaba 27 h 52 en un día pasado con entrada sin salida porque contaba hasta ahora. Causa: `FichajeAppService.semana` usaba `ahora` como fin de cualquier día sin OUT. Arreglo: `minutosDelDia` (dominio) cuenta hasta ahora solo hoy y, en días pasados, hasta el último fichaje (igual que `jornada-contexto`). Prueba de regresión en `test/fichaje.spec.ts`, en rojo con el fallo (1672 min)

## 7. Merge y despliegue (caso B)

- [ ] 7.1 Merge de los PRs de las fases A, B y C (Pablo) y despliegue automático desde `main`; verificar en producción que `/api/health` responde y que la migración se ha aplicado
- [ ] 7.2 Con OK de Pablo, actualizar el spec en vivo de DO con el nuevo `static_site` (`doctl apps update`, conservando los secretos) y verificar que `https://etiquetas-coolway-kn5mr.ondigitalocean.app/fichar/` carga y el panel sigue igual

## 8. Verificación con el negocio

- [ ] 8.1 Criterio 7 y 1: con OK de Pablo, activar el control para Informática con el cuadrante de la hoja de papel; Pablo ficha una semana desde el móvil y comprobar que suma 40 h, que no deja una hora más y que RRHH lo ve en el panel
- [ ] 8.2 Criterio 3 y 4: comprobar con un usuario de prueba la entrada sin turno, antes de hora, con la tienda cerrada y con la semana cumplida (rechazadas con su motivo), la salida tarde (permitida) y una excepción del encargado (permitida y registrada)
- [ ] 8.3 Criterio 2: activar una tablet en una tienda piloto, fichar con número y PIN, provocar el bloqueo por 5 PIN erróneos
- [ ] 8.4 Criterio 5 y 6: el encargado de la tienda piloto monta su cuadrante y RRHH pone el horario de la tienda y los límites de su convenio; comprobar los rechazos al guardar y que la app los aplica al momento
- [ ] 8.5 Validación de RRHH/asesoría del bloqueo de entradas antes de activarlo en más tiendas, y resultado de cada criterio en un comentario en AUTO-46

## Workflow follow-up

- Archivar el cambio con `/sdd:cerrar auto-46-app-fichaje-cuadrantes` en un PR corto después de la verificación en producción (caso B).
- Al archivar, resumir en AUTO-46 las especificaciones vivas (`app-fichaje`, `horarios-cuadrantes`, `limites-jornada`) y mover la tarea a completada cuando se mergee.
