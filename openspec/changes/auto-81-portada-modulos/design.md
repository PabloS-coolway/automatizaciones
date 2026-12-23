## Context

El panel (apps/etiquetas-coolway-web) tiene un único menú lateral (`layout/Sidebar.tsx`, grupos de NAV) y una página de
Inicio (`pages/InicioPage.tsx`) que mezcla accesos, el bloque de jornada del empleado y KPIs de personal. Los permisos son
features de un catálogo cerrado en `@yorga/contracts` (`permissions.ts`) que se asignan a roles guardados en la tabla
`role` (columna `features text[]`). Lo de RRHH no va por feature sino por «tiene ficha de empleado» (`useRrhh().esEmpleado`).

## Goals / Non-Goals

- Goals: portada por módulos + apps, menú por módulo, entrada directa, portada de RRHH, permisos de app.
- Non-Goals: login único, que las apps lean el permiso, rrhh.grupoyorga.com.

## Decisions

1. **Un único registro de módulos** en `ui/modulos.tsx`: cada módulo tiene clave, nombre, descripción, icono, ruta de
   inicio e items (los mismos NavItem de hoy, con `feature` / `soloEmpleados`). Sidebar y portada salen de ahí, para que
   no se desincronicen. `moduloDeRuta(pathname)` dice en qué módulo estás (por prefijo de las rutas de sus items y de su
   ruta de inicio). La ruta de inicio de un módulo es la primera de sus pantallas visibles, salvo RRHH, que tiene /rrhh.
2. **Apps del grupo** en `ui/apps-grupo.tsx`: clave, nombre, descripción, URL e icono; la feature es `app.<clave>`.
   URLs: ventas.grupoyorga.com, gastos.grupoyorga.com y, mientras no tengan subdominio (AUTO-82), las de
   ondigitalocean.app de Tareas, catálogos, cartelería y Yorgi. Cambiar una URL es tocar una línea.
3. **Features nuevas** `app.ventas`, `app.gastos`, `app.tareas`, `app.catalogos`, `app.carteleria`, `app.yorgi` en el
   catálogo cerrado (sus etiquetas «Ver la app …»). No protegen ninguna ruta del panel: deciden qué tarjetas se ven. Se
   dice así en el comentario del catálogo.
4. **Migración** `auto_81_permisos_apps`: añade las seis a todo rol que tenga `roles.gestionar` (los administradores),
   sin duplicar. Sin cambios de esquema.
5. **Entrada directa**: `/inicio` calcula módulos visibles + apps visibles; si hay exactamente un módulo y ninguna app,
   `<Navigate replace>` a la ruta de inicio de ese módulo. Mientras RRHH carga (`useRrhh().loading`) no se decide, para
   no mandar a nadie a un sitio equivocado. El «← Inicio» del menú se oculta en el mismo caso.
6. **Portada de RRHH** `/rrhh` (`pages/RrhhInicioPage.tsx`): se mueve tal cual el bloque de jornada, cumpleaños, próxima
   ausencia y KPIs de personal desde InicioPage. Solo con ficha (`soloEmpleados`).
7. La Guía de uso queda en el pie del menú, visible siempre.

## Risks / Trade-offs

- Alguien con un único módulo no ve las apps aunque existan: correcto, no tiene permiso de ninguna.
- Un usuario sin ningún módulo ni app (rol sin features y sin ficha) ve una portada vacía con un texto que le dice que
  pida acceso al administrador.

## Despliegue y vuelta atrás

- PR → merge en main → DigitalOcean despliega la app etiquetas-coolway sola; la migración corre al arrancar la API.
- Sin variables ni secretos nuevos.
- Vuelta atrás: revertir el PR. La migración solo añade textos al array de features de los administradores; si se
  revierte el código, esas features desconocidas no se pueden asignar desde Roles pero no rompen nada (el guard solo
  mira las que pide cada ruta). Se pueden quitar con un UPDATE si hiciera falta.
