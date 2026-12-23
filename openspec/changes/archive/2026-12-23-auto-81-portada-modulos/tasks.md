## 1. Preparación

- [x] 1.1 Rama feat/AUTO-81-portada-modulos desde main. Verificar: `git branch --show-current`.

## 2. Permisos de app

- [x] 2.1 Seis features `app.*` con su etiqueta en `packages/contracts/src/permissions.ts`. Verificar: typecheck.
- [x] 2.2 Migración `auto_81_permisos_apps` (a los roles con `roles.gestionar`, sin duplicar). Verificar: aplicarla en
      local dos veces y ver el array del rol admin sin repetidos.

## 3. Módulos, menú y portada

- [x] 3.1 `ui/modulos.tsx` y `ui/apps-grupo.tsx` con funciones puras de visibilidad y `moduloDeRuta`. Verificar: tests
      vitest (admin ve todo; operador sin ficha no ve RRHH ni Administración; empleado solo RRHH → entrada directa).
- [x] 3.2 Sidebar por módulo con «← Inicio». Verificar: en el navegador, dentro de Etiquetas no sale Fichar.
- [x] 3.3 Portada nueva en /inicio con entrada directa. Verificar: navegador con admin y con un empleado de prueba.
- [x] 3.4 Portada de RRHH en /rrhh con lo que había en Inicio. Verificar: navegador con un empleado.
- [x] 3.5 Guía de uso, CHANGELOG y ESTADO al día. Verificar: lectura.
- [x] 3.6 `npm run typecheck && npm test && npm run build`.

## 4. Merge del PR

- [x] 4.1 Pablo abre y mergea el PR. Verificar: despliegue ACTIVE en DigitalOcean.

## 5. Verificación con el negocio

- [x] 5.1 Comprobar los 5 criterios de aceptación en https://inicio.grupoyorga.com y dejar el resultado en AUTO-81.
