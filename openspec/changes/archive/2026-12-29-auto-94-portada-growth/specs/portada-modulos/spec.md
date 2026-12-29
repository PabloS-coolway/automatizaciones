## MODIFIED Requirements

### Requirement: Portada con módulos y apps del grupo
La portada del panel SHALL mostrar una tarjeta por cada módulo del panel al que el usuario tiene acceso (Etiquetas y
colección, RRHH, Administración) y una tarjeta por cada app del grupo cuyo permiso tiene su rol. Las tarjetas de app SHALL
abrir la app en otra pestaña, en su subdominio de grupoyorga.com. Un módulo SHALL considerarse accesible si el usuario
puede ver al menos una de sus pantallas.

#### Scenario: Administrador
- **WHEN** Pablo, con rol Administrador, entra en https://inicio.grupoyorga.com
- **THEN** ve Etiquetas y colección, RRHH, Administración, Ventas del día, Gastos, Tareas, Catálogos, Cartelería y Growth AI, y no ve Yorgi

#### Scenario: Silvia, de operaciones
- **WHEN** Silvia, con rol Operador y sin ficha de empleado, entra en el panel
- **THEN** no ve la tarjeta de RRHH ni la de Administración

#### Scenario: Apps en su subdominio
- **WHEN** Pablo pulsa la tarjeta de Tareas en la portada
- **THEN** se abre https://tareas.grupoyorga.com en otra pestaña; Catálogos y Cartelería abren catalogos y carteleria.grupoyorga.com, y Growth AI abre growth-ia.grupoyorga.com

### Requirement: Permisos de app en Roles
El catálogo de permisos SHALL incluir un permiso por app del grupo (Ventas del día, Gastos, Tareas, Catálogos, Cartelería,
Growth AI), asignable a cualquier rol desde Roles. Al desplegar, el rol Administrador SHALL tener los seis, y ningún rol
SHALL conservar el permiso de Yorgi.

#### Scenario: Dar Gastos a un rol
- **WHEN** Pablo marca «Ver la app Gastos» en el rol Contable
- **THEN** las personas con rol Contable ven la tarjeta de Gastos en su portada, y dejan de verla si se lo quita

#### Scenario: Growth AI solo para administradores al desplegar
- **WHEN** se despliega el cambio
- **THEN** el rol Administrador tiene «Ver la app Growth AI», el resto de roles no, y ningún rol tiene «Ver la app Yorgi»
