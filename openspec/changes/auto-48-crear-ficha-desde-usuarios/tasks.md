# Tasks

## 1. Rama

- [x] 1.1 Trabajar en la rama `feat/AUTO-48-crear-ficha-desde-usuarios` (sobre `main`). Verificación: `git branch --show-current`.

## 2. Pruebas (rojo primero)

- [x] 2.1 `test/UsuariosPage.spec.tsx`: columna «sí/no», botón solo en filas sin ficha, crear ficha → «sí», error de la API → motivo y sigue «no», sin gestión → sin columna ni botón. Verificación: en ROJO antes de tocar la página.

## 3. Implementación

- [x] 3.1 `UsuariosPage`: si `puedeGestionar` (RrhhContext), cargar `rrhhGateway.usuariosSinFicha()` junto a la lista; columna «Ficha RRHH» y botón «Crear ficha» que llama a `rrhhGateway.crearEmpleado({ email, fullName })` y recarga. Verificación: pruebas de 2.1 en VERDE.
- [x] 3.2 Guía de uso del panel (`GuiaPage.tsx`, sección Usuarios) al día. Verificación: lectura.

## 4. Comprobaciones y cierre

- [x] 4.1 `npm run typecheck`, `npm run lint`, `npm test` y `npm run build`. Verificación: en verde (salvo `e2e-gt1` por `pdftotext`, como en `main`).
- [x] 4.2 CHANGELOG y ESTADO; PR con la clave AUTO-48.
- [ ] 4.3 Tras el despliegue: crear la ficha de un usuario sin ella desde Usuarios en producción y comprobar que aparece en Personas.
