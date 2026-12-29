## 1. Panel

- [x] 1.1 Catálogo de permisos: `app.growth` en lugar de `app.yorgi`. Verificar: test «cada app tiene su permiso».
- [x] 1.2 Tarjeta Growth AI (https://growth-ia.grupoyorga.com, icono de gráfica) en lugar de Yorgi, y guía de uso. Verificar: test de AUTO-94.
- [x] 1.3 Migración: quitar `app.yorgi` de todos los roles y dar `app.growth` a los que tienen `roles.gestionar`. Verificar: en local.
- [ ] 1.4 Pablo mergea el PR. Verificar: en https://inicio.grupoyorga.com sale Growth AI y no Yorgi; en Roles no está «Ver la app Yorgi».

## 2. Fuera del repo (con OK de Pablo)

- [ ] 2.1 Copia de los datos de Yorgi guardada (hecha el 29-dic-2026: 7 datos de ficha, 6 huecos, 1 valoración, 0 informes; nada que pasar al panel).
- [ ] 2.2 Borrar la app agente-consulta de DigitalOcean (con su base dev).
- [ ] 2.3 Revocar MCP_TOKEN_YORGI en shopify-yorga-mcp y klaviyo-yorga-mcp, y el token de Yorgi del MCP del maestro.
- [ ] 2.4 Pablo quita el CNAME yorgi en Arsys.
