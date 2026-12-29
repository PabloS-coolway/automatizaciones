## MODIFIED Requirements

### Requirement: Portada con módulos y apps del grupo
La portada del panel SHALL mostrar una tarjeta por cada módulo del panel al que el usuario tiene acceso (Etiquetas y
colección, RRHH, Administración) y una tarjeta por cada app del grupo cuyo permiso tiene su rol. Las tarjetas de app SHALL
abrir la app en otra pestaña, en su subdominio de grupoyorga.com. Un módulo SHALL considerarse accesible si el usuario
puede ver al menos una de sus pantallas.

#### Scenario: Administrador
- **WHEN** Pablo, con rol Administrador, entra en https://inicio.grupoyorga.com
- **THEN** ve Etiquetas y colección, RRHH, Administración, Ventas del día, Gastos, Tareas, Catálogos, Cartelería y Yorgi

#### Scenario: Silvia, de operaciones
- **WHEN** Silvia, con rol Operador y sin ficha de empleado, entra en el panel
- **THEN** no ve la tarjeta de RRHH ni la de Administración

#### Scenario: Apps en su subdominio
- **WHEN** Pablo pulsa la tarjeta de Tareas en la portada
- **THEN** se abre https://tareas.grupoyorga.com en otra pestaña, y Catálogos, Cartelería y Yorgi abren catalogos, carteleria y yorgi.grupoyorga.com
