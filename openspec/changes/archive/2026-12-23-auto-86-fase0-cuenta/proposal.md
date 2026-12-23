Tarea: AUTO-86 — [Fase 0 cuenta única: una baja en RRHH corta el acceso al panel, y login más seguro](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-86) (épica AUTO-80, diseño AUTO-47)

## Why

El panel va a ser la cuenta única de todas las apps del grupo (diseño de AUTO-47, aprobado por Pablo el 22-dic-2026).
Antes hay que cerrar los huecos que tiene hoy:

- Dar de baja a alguien en RRHH no le quita el acceso al panel: solo se desactiva su ficha, no su usuario.
- Un usuario desactivado sigue dentro hasta 12 horas, porque el panel no lo comprueba en cada clic.
- No hay límite de intentos de login ni «he olvidado mi contraseña», y cualquier web puede llamar a la API.

## What Changes

- Quien está de baja en RRHH, o tiene el usuario desactivado, no puede entrar y queda fuera en su siguiente clic. Si RRHH lo
  reactiva, vuelve a entrar.
- El rol se lee en cada petición: un cambio de rol se aplica al momento.
- Tras 5 intentos fallidos seguidos con un correo, el login se bloquea 15 minutos.
- Desde el login se puede pedir un enlace por correo para poner una contraseña nueva. Caduca en una hora y sirve una vez.
- La API solo acepta llamadas del propio panel (o de los orígenes que se configuren).
- Los usuarios internos de la tablet de fichaje (…@fichaje.invalid) no pueden entrar con contraseña.

## Criterios de aceptación

1. Dar de baja a alguien en RRHH le saca del panel en su siguiente clic; al reactivarlo vuelve a entrar.
2. Desactivar un usuario en Usuarios le saca en su siguiente clic.
3. Tras 5 intentos fallidos seguidos, el login dice que espere y no deja entrar ni con la contraseña buena hasta pasado el bloqueo.
4. Desde «¿Has olvidado tu contraseña?» llega un correo con un enlace que deja poner contraseña nueva una sola vez.
5. Fichar en la tablet y en la app de fichaje sigue funcionando igual.

## Capabilities

### New Capabilities
- `acceso-panel`: quién puede entrar al panel, límite de intentos y recuperar la contraseña.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- El pase de grupo y el login único (AUTO-83), el segundo factor y el subdominio (AUTO-81).

## Impact

- Migración: tabla `password_reset`. Dependencia nueva `nodemailer`.
- Variables nuevas en DigitalOcean: `SMTP_URL` y `MAIL_FROM` (el mismo buzón que usan Tareas y ventas), `APP_URL`
  y, si hiciera falta, `CORS_ORIGINS`. Sin correo configurado, el login dice que pidas a un administrador que te la cambie.
