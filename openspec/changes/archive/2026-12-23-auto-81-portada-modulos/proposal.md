Tarea: AUTO-81 — Panel de automatizaciones en inicio.grupoyorga.com con la lista de apps
(https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-81)

## Why

El panel ya vive en https://inicio.grupoyorga.com y va a ser la puerta de entrada del grupo (épica AUTO-80). Hoy enseña
todo en un único menú (Etiquetas, Personas, Administración) y no sabe nada de las otras apps del grupo. Pablo quiere que
cada persona entre al módulo que le toca: que un empleado que solo ficha no vea etiquetas, que Silvia no vea RRHH, y que
desde la portada se llegue a ventas, gastos, Tareas, catálogos, cartelería y Yorgi.

Se decidió (23-dic-2026) separar RRHH **visualmente**, como módulo dentro del panel, y no como app aparte: comparte la
cuenta y la base de datos con el resto, que es justo lo que hace que una baja en RRHH corte el acceso (AUTO-86).

## What Changes

- **Portada nueva en /inicio:** una tarjeta por módulo del panel al que la persona tiene acceso (Etiquetas y colección,
  RRHH, Administración) y una por cada app del grupo que su rol le permite (Ventas del día, Gastos, Tareas, Catálogos,
  Cartelería, Yorgi). Las tarjetas de app abren la app en otra pestaña.
- **Menú por módulo:** dentro de un módulo, el menú lateral solo enseña ese módulo y un «← Inicio» para volver.
- **Entrada directa:** quien solo tiene un módulo del panel y ninguna app (la mayoría de empleados, que solo tienen RRHH)
  entra directo a ese módulo, sin pasar por la portada.
- **Portada de RRHH (/rrhh):** lo de RRHH que hoy está en Inicio (tu jornada, cumpleaños, tu próxima ausencia y las
  cifras de personal para quien gestiona equipo) pasa a la portada del módulo RRHH.
- **Permisos de app:** seis permisos nuevos en Roles, uno por app («Ver la app Ventas del día»…). El rol Administrador
  los recibe todos; el resto de roles, ninguno, hasta que Pablo los asigne.

## Criterios de aceptación

1. Pablo (administrador) entra en https://inicio.grupoyorga.com y ve las tarjetas de Etiquetas, RRHH, Administración y
   las seis apps del grupo; cada tarjeta de app abre la app correcta en otra pestaña.
2. Al pulsar «Etiquetas y colección», el menú lateral solo muestra Etiquetas, Base de datos, Podar SAP, Surtidos y
   Destinos, y «← Inicio» vuelve a la portada.
3. Un empleado con ficha y sin permisos de etiquetas ni apps entra y aterriza directamente en RRHH (su jornada, fichar,
   ausencias); no ve la portada ni las tarjetas de otros módulos.
4. Si Pablo da a un rol el permiso «Ver la app Gastos», las personas de ese rol ven la tarjeta de Gastos en su portada;
   si se lo quita, deja de aparecer.
5. Nada deja de funcionar: las direcciones de siempre (/etiquetas, /mi-jornada, /usuarios…) siguen abriendo lo mismo.

## Fuera de alcance

- Login único entre apps: cada app sigue pidiendo su propio login (AUTO-83).
- Separar RRHH en una app o base de datos aparte (descartado el 23-dic-2026).
- Subdominio rrhh.grupoyorga.com (se puede añadir después; abriría directamente el módulo RRHH).
- Que una app compruebe el permiso del panel: el permiso de app hoy solo decide si se ve la tarjeta (AUTO-84/85).

## Impact

- Lo notan todos los usuarios del panel (Silvia en Etiquetas, empleados en fichaje y ausencias, RRHH, administradores):
  cambia la pantalla de inicio y el menú. La app de fichaje del quiosco (/fichar) no cambia.
- Código: web del panel (portada, menú, portada RRHH), @yorga/contracts (catálogo de permisos) y una migración que da
  los permisos de app al rol Administrador. Sin cambios en otras apps.
