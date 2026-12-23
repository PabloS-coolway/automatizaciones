# Cuenta única del Grupo Yorga · diseño (AUTO-47)

Tarea: [AUTO-47](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-47), dentro de la épica
[AUTO-80](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-80). Redactado el 22-dic-2026. Estado: **propuesta, pendiente del OK de Pablo**.

## 1. Qué se quiere

- **Una sola cuenta por persona** para todas las apps internas del grupo.
- **El panel de automatizaciones es la fuente de esas cuentas.** Ya tiene usuarios, roles y la ficha de RRHH con altas y bajas.
- **El panel es la portada**, en `inicio.grupoyorga.com`, y desde allí se entra a las demás apps sin volver a escribir la contraseña.
- **Una baja en RRHH quita el acceso a todo.**
- **No se comparte base de datos.** Cada app guarda sus propios datos y sus permisos internos.

Decisiones de Pablo (22-dic-2026): la fuente es el panel y no Tareas; la portada es el propio panel, sin app nueva.

## 2. Cómo entra cada app hoy

| App | Dirección | Cómo entra | Qué guarda |
|---|---|---|---|
| Panel de automatizaciones | etiquetas-coolway-kn5mr… | Email + contraseña (bcrypt). JWT HS256 de 12 h en `localStorage` | Usuarios, roles con permisos, RRHH |
| Tareas Yorga | tareas-yorga-ewv2n… | Igual que el panel (mismo esqueleto). Tokens `tk_` para API y MCP | Usuarios por id numérico en todas sus tablas |
| Gastos | gastos.grupoyorga.com | Manda email y contraseña a Tareas y abre su propia sesión por cookie | Personas por email |
| Yorgi | agente-consulta-icfb4… | Login contra Tareas. **Guarda el JWT de Tareas** y lo revalida con `/auth/me` | Conversaciones por usuario |
| Ventas | ventas.grupoyorga.com | Usuarios propios (scrypt), sesión por cookie de 30 días | Usuarios, alertas |
| Catálogos | coolway-catalogos-a8zdf… | Usuarios propios (scrypt), cookie | Usuarios |
| Cartelería | yorga-signage-3ci3i… | Usuarios propios, cookie y **segundo factor (TOTP)** | Usuarios |

### Huecos que hay que cerrar antes

1. **Una baja en RRHH no corta el acceso al panel.** Dar de baja solo desactiva la ficha (`Employee.active`), no el usuario (`User.active`). Solo la app de fichaje lo comprueba.
2. **El panel no revisa si el usuario sigue activo.** El guard solo mira la firma del JWT, así que un usuario desactivado sigue dentro hasta 12 h. Tareas sí lo revisa en cada petición.
3. **El JWT se firma con un secreto compartido (HS256).** Cualquier app que pudiera comprobarlo podría también fabricarlo.
4. **No hay límite de intentos de login**, ni «he olvidado mi contraseña», ni segundo factor. Además, CORS está abierto a cualquier origen.
5. **Hay usuarios `…@fichaje.invalid`.** Son personas que solo fichan con PIN en la tablet y no deben tener cuenta de grupo.

## 3. Opciones para que las apps confíen en el panel

| Opción | Cómo funciona | A favor | En contra |
|---|---|---|---|
| A. Compartir `JWT_SECRET` | Las apps validan el JWT del panel con el mismo secreto | Trivial | **Descartada**: cualquier app podría fabricar sesiones de cualquiera |
| B. Preguntar al panel en cada petición | La app reenvía el token al panel | Bajas al instante | Si el panel cae, caen todas; latencia en cada clic |
| C. OIDC completo | Protocolo estándar con autorización y código | Estándar, sirve fuera de grupoyorga.com | Mucha pieza para 6 apps internas |
| **D. Pase de grupo firmado + cookie de dominio** | El panel firma con clave privada; las apps solo tienen la pública | Simple, rápido, el panel no es punto único de caída | Solo vale dentro de `*.grupoyorga.com` |

**Recomendación: D.** Usa las mismas piezas que OIDC (clave asimétrica, JWKS, redirección con vuelta), así que se puede pasar a OIDC si algún día hay que dar acceso a algo fuera del dominio, por ejemplo Atalaya.

## 4. Diseño propuesto

### 4.1 El pase de grupo

- **Formato:** un JWT firmado con **ES256** por el panel. La clave privada solo la tiene el panel; la pública se publica en `https://inicio.grupoyorga.com/.well-known/jwks.json`.
- **Contenido:**
  - `sub`: id del usuario del panel;
  - `email` y `name`;
  - `apps`: a qué apps entra y con qué permiso, por ejemplo `{ "ventas": "admin", "gastos": "lectura" }` (lo rellena AUTO-85);
  - `iss = https://inicio.grupoyorga.com`, `aud = grupoyorga`, `iat`, `exp`.
- **Dónde va:** en la cookie `yorga_pase`, con `Domain=.grupoyorga.com`, `HttpOnly`, `Secure` y `SameSite=Lax`. Dura 12 h, o 30 días con «Recordarme».
- **Rotación:** la clave lleva `kid`, y las apps guardan el JWKS en caché una hora. Se puede publicar una clave nueva antes de usarla.

### 4.2 Entrar en una app

1. La persona abre `ventas.grupoyorga.com`.
2. Si la app no tiene sesión propia, mira la cookie `yorga_pase`:
   - **Válida** y con `apps.ventas`: abre su sesión local como hoy (busca al usuario por email, o lo crea si su política lo permite) y sigue.
   - **Válida pero sin `apps.ventas`:** pantalla «No tienes acceso a Ventas. Pídeselo a un administrador».
   - **No hay pase o ha caducado:** redirige a `https://inicio.grupoyorga.com/entrar?vuelta=https://ventas.grupoyorga.com/…`.
3. El panel pide email y contraseña si hace falta, deja la cookie y devuelve a `vuelta`. Solo acepta direcciones `https://*.grupoyorga.com`, para no servir de redirección abierta.

**Cada app mantiene su propia sesión**, igual que hoy. El pase solo sirve para abrirla sin contraseña. Así, si el panel se cae, quien ya estaba dentro sigue trabajando; lo único que falla son las entradas nuevas.

### 4.3 Bajas y salidas

- **En el panel:**
  - dar de baja en RRHH desactiva también el `User`, salvo que un administrador lo excluya a mano;
  - el guard comprueba en la base de datos que el usuario siga activo en cada petición, como ya hace Tareas.
- **Aviso a las apps:** cuando se desactiva a alguien o se le quita una app, el panel manda `POST /api/grupo/eventos` a cada app afectada. El aviso va firmado con la misma clave, es del tipo `{tipo: "baja" | "acceso", sub, email}` y la app desactiva al usuario y cierra sus sesiones.
  - Si una app no responde, se reintenta con una cola en la base de datos del panel.
  - Además, cada noche se hace un repaso completo: el panel publica la lista de activos y cada app la compara.
- **Salir:**
  - «Salir» en una app cierra su sesión y borra la cookie `yorga_pase`, así que las demás no podrán abrir sesiones nuevas;
  - «Salir de todo» en el panel manda el evento `salir` a todas las apps.

### 4.4 Qué pasa si el panel se cae

- Quien ya estaba dentro de una app sigue trabajando, porque las sesiones son locales.
- Los tokens `tk_` y el MCP de Tareas no dependen del panel.
- **Entrada de emergencia:** cada app conserva un administrador local con contraseña (por variable de entorno) que solo vale cuando el panel no responde, y queda registrado cada uso.

### 4.5 Qué cambia en cada app

| App | Cambio |
|---|---|
| **Panel** | Arreglar los huecos (§2): baja desactiva al usuario, guard contra la BD, límite de intentos, CORS cerrado y «he olvidado mi contraseña» por correo. Emitir el pase, publicar el JWKS, `/entrar?vuelta=`, features nuevas `app.<nombre>` y cola de eventos. Inicio con la lista de apps (AUTO-81). |
| **Tareas** | Botón «Entrar con la cuenta del grupo». Enlaza su usuario por email: añade `User.grupoSub` y la contraseña pasa a ser opcional. Mantiene los tokens `tk_`, el MCP, el webhook de GitHub y el bot «GitHub». La contraseña propia sigue al principio como respaldo y se retira cuando todos hayan entrado por el grupo. |
| **Gastos** | Deja de mandar la contraseña a Tareas: acepta el pase de grupo. Sus personas ya van por email. |
| **Yorgi** | Deja de guardar el JWT de Tareas y usa el pase de grupo. Sus fuentes MCP ya usan tokens de servicio. |
| **Ventas, catálogos** | Aceptan el pase y casan a sus usuarios por email; retiran sus contraseñas cuando todos hayan entrado. |
| **Cartelería** | Igual. Su segundo factor pasaría a pedirse en el panel (ver §6). |

Para no repetir código, la validación del pase se escribe una vez como **paquete compartido** `@yorga/pase-grupo`, con verificación ES256 y JWKS en caché, y se copia o publica a cada repo, igual que `@modulos/correo`.

## 5. Plan por fases

| Fase | Qué | Tarea |
|---|---|---|
| 0 | Panel: baja que desactiva, guard contra la BD, límite de intentos, CORS cerrado, «he olvidado mi contraseña», excluir `@fichaje.invalid` | AUTO-47 → nueva |
| 1 | Panel en `inicio.grupoyorga.com` con la lista de apps | AUTO-81 |
| 2 | Subdominios para tareas, catálogos, cartelería y Yorgi | AUTO-82 |
| 3 | Pase de grupo: claves, JWKS, cookie, `/entrar`, features `app.*`. Ventas y gastos lo aceptan | AUTO-83 |
| 4 | Tareas, Yorgi, catálogos y cartelería con el pase; casar cuentas por email y retirar contraseñas | AUTO-84 |
| 5 | Accesos por app en el panel, eventos de baja y repaso nocturno | AUTO-85 |

La fase 0 tiene valor por sí sola: arregla que una baja en RRHH no corte el acceso al panel.

### Migración de cuentas

1. Cruzar por email (sin mayúsculas) los usuarios de cada app con los del panel y sacar una tabla: casados, solo en la app, solo en el panel.
2. **Solo en la app:** son colaboradores externos o cuentas antiguas (Nico, por ejemplo, entra en Tareas con un Gmail). Pablo decide para cada uno si se le da de alta en el panel sin ficha de RRHH o si se desactiva.
3. Nadie pierde su historial: cada app conserva su id local y solo se añade el enlace al panel.

## 6. Decisiones que tiene que tomar Pablo

1. **Colaboradores externos** sin ficha de RRHH (Nico, proveedores): ¿pueden tener cuenta de grupo? Recomendación: sí, como «externo» y sin RRHH, con fecha de caducidad opcional.
2. **Segundo factor:** cartelería ya lo pide. Recomendación: segundo factor en el panel para administradores desde la fase 3 y para todos más adelante. Con una sola cuenta para todo, una contraseña robada abre todas las apps.
3. **Duración de la sesión:** 12 h, o 30 días con «Recordarme», como hoy en Tareas. Una baja corta al momento gracias a los eventos.
4. **Correo para «he olvidado mi contraseña»:** usar el SMTP que ya tienen Tareas y ventas.

## 7. Fuera de alcance

- Apps de Shopify (wishlist, tallas) y MCPs: siguen con sus tokens.
- Atalaya: es independiente y no se toca. Si algún día necesita la cuenta del grupo, se haría con OIDC (§3).
- Base de datos compartida entre apps.
