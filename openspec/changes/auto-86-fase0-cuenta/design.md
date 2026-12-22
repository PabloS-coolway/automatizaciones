## Decisions

1. **«Puede entrar» es una regla derivada, no un dato copiado.** `puedeEntrar(u) = u.active && !bajaRrhh && !interno`, donde
   `bajaRrhh` es que tenga ficha de empleado y esté inactiva. No se toca `User.active` al dar de baja: así sirven todos los
   caminos (baja a mano, importador del listado, los que vengan) y reactivar la ficha devuelve el acceso sin otro paso.
2. **El guard JWT lee el usuario en cada petición** (una consulta por clic, como Tareas). Rechaza con 401 si ya no puede
   entrar y sustituye en `req.user` el rol, nombre y email por los actuales, así que `FeatureGuard` usa el rol vigente.
   Se aplica también a los tokens de la app de fichaje.
3. **Límite de intentos en memoria** (la API corre en una sola instancia): por correo, 5 fallos en 15 min bloquean 15 min;
   por IP, 30 fallos en 15 min. Un acierto limpia el contador del correo. Se responde 429 con los minutos que faltan.
   La IP sale de `X-Forwarded-For` (`trust proxy` 1, detrás del proxy de DigitalOcean).
4. **Recuperar contraseña** copia el esquema de Tareas: token aleatorio de 32 bytes, se guarda solo su sha256, caduca en
   1 h, sirve una vez y pedir otro anula los anteriores. `POST /auth/olvido` responde siempre 204 (no revela si el correo
   existe) y tiene su propio límite por IP. `GET /auth/olvido/info` dice si hay correo configurado.
   `POST /auth/restablecer` devuelve 400 (no 401) si el enlace no vale, para que el front no salte al login.
5. **Correo con nodemailer** y `SMTP_URL`/`MAIL_FROM`, detrás de un puerto (`MAIL_SENDER`) para poder probarlo.
6. **CORS cerrado:** sin `CORS_ORIGINS` no se habilita CORS (el front y la API comparten origen en DigitalOcean, y en
   local Vite hace de proxy). El MCP mantiene su propio CORS.

## Riesgos

- Un administrador con ficha dada de baja también queda fuera: es lo correcto, pero hay que tener otro admin activo.
- Si el correo no está configurado, recuperar contraseña no envía nada: la pantalla lo dice y remite al administrador.

## Despliegue y vuelta atrás

Antes de mergear, `SMTP_URL`, `MAIL_FROM` y `APP_URL` en la app de DigitalOcean (con OK de Pablo). La migración solo crea
una tabla. Para deshacerlo, revertir el PR; la tabla puede quedarse.
