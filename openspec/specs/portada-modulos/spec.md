# portada-modulos Specification

## Purpose

Portada del panel del grupo (https://inicio.grupoyorga.com): una tarjeta por módulo del panel y por app del grupo según los permisos de cada rol, el menú de cada módulo y la entrada directa cuando solo hay uno (AUTO-81, AUTO-82 y AUTO-94).

## Requirements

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

### Requirement: Menú del módulo
Dentro de un módulo, el menú lateral SHALL mostrar solo las pantallas de ese módulo que el usuario puede ver y un acceso
para volver a la portada, salvo que el usuario solo tenga ese módulo.

#### Scenario: Generar etiquetas
- **WHEN** Silvia abre Etiquetas para el pedido 4603418
- **THEN** el menú muestra Etiquetas y Base de datos, y no muestra Fichar, Usuarios ni Roles

### Requirement: Entrada directa al único módulo
Si el usuario tiene un solo módulo del panel y ninguna app del grupo, el panel SHALL llevarle directamente a ese módulo
en lugar de enseñarle la portada.

#### Scenario: Empleado que solo ficha
- **WHEN** un empleado de tienda con ficha, sin permisos de etiquetas ni de apps, inicia sesión
- **THEN** aterriza en la portada de RRHH con su jornada de hoy y el botón de fichar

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
