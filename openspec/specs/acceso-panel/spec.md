# acceso-panel Specification

## Purpose

Quién puede entrar en el panel del grupo (https://inicio.grupoyorga.com) y cómo se protege el acceso: solo cuentas activas, límite de intentos, recuperación de la contraseña por correo y una API que solo atiende al panel (AUTO-86, primer paso de la cuenta única).

## Requirements

### Requirement: Solo entra quien está activo
El panel SHALL dejar entrar solo a usuarios activos que no estén de baja en RRHH ni sean usuarios internos de fichaje, y
SHALL comprobarlo en cada petición, de modo que una baja o una desactivación saque a la persona en su siguiente acción. El
panel SHALL aplicar en cada petición el rol vigente del usuario.

#### Scenario: Baja en RRHH
- **WHEN** RRHH da de baja a Ana mientras tiene el panel abierto
- **THEN** en su siguiente clic el panel la devuelve al login y no la deja volver a entrar

#### Scenario: Reactivación
- **WHEN** RRHH reactiva la ficha de Ana
- **THEN** Ana vuelve a entrar con su contraseña

#### Scenario: Usuario interno de fichaje
- **WHEN** alguien intenta entrar con un usuario …@fichaje.invalid
- **THEN** el panel responde «Email o contraseña incorrectos»

### Requirement: Límite de intentos
El panel SHALL bloquear durante 15 minutos el login de un correo tras 5 intentos fallidos seguidos en 15 minutos, y el de una
dirección IP tras 30, diciendo cuántos minutos faltan.

#### Scenario: Demasiados intentos
- **WHEN** alguien falla 5 veces la contraseña de pablo@coolway.com
- **THEN** el sexto intento, aunque la contraseña sea buena, responde que espere y no entra

### Requirement: Recuperar la contraseña por correo
El panel SHALL permitir pedir desde el login un enlace por correo para poner una contraseña nueva. El enlace SHALL caducar en
una hora, servir una sola vez y no revelar si el correo existe. Sin correo configurado, el login SHALL remitir al administrador.

#### Scenario: Enlace válido
- **WHEN** Ana pide el enlace y lo abre antes de una hora
- **THEN** pone una contraseña nueva y entra con ella

#### Scenario: Enlace usado o caducado
- **WHEN** Ana abre otra vez el mismo enlace
- **THEN** el panel dice que el enlace no vale y le ofrece pedir otro

### Requirement: API solo para el panel
La API SHALL rechazar las llamadas de navegador desde otras webs, salvo los orígenes configurados expresamente.

#### Scenario: Otra web
- **WHEN** una web ajena intenta llamar a la API desde el navegador de alguien con sesión
- **THEN** el navegador bloquea la respuesta
