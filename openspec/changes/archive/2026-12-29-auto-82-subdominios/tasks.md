## 1. Fuera del repo

- [x] 1.1 CNAME de tareas, catalogos, carteleria y yorgi en Arsys (Pablo, 27-dic-2026).
- [x] 1.2 Dominio PRIMARY en las 4 apps de DigitalOcean, con certificado. Verificar: HTTPS responde en los 4.
- [x] 1.3 APP_URL de Tareas y TAREAS_URL de gastos y Yorgi a https://tareas.grupoyorga.com.
- [x] 1.4 app.yaml de tareas, coolway-catalogos, yorga-signage, agente-consulta y gastos-yorga en ramas chore/AUTO-82-*.

## 2. Panel

- [x] 2.1 APPS_GRUPO con las direcciones nuevas. Verificar: test de modulos.
- [x] 2.2 Pablo mergea el PR. Verificar: en https://inicio.grupoyorga.com las 6 tarjetas apuntan a *.grupoyorga.com. Mergeado (PR #91, c62dbeb) y desplegado el 29-dic-2026; comprobado en el JS servido por inicio.grupoyorga.com: las tarjetas apuntan a ventas, gastos, tareas, catalogos, carteleria y growth-ia.grupoyorga.com, ningún enlace a yorgi y el permiso «Ver la app Growth AI» en lugar del de Yorgi.
