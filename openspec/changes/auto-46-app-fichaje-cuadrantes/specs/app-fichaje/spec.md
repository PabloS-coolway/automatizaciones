# Spec Delta

## Purpose

App pequeña para que cada trabajador del Grupo Yorga fiche su jornada (entrada, pausa, vuelta y salida) desde su
móvil o desde la tablet de su tienda, sustituyendo la hoja de control horario en papel.

## ADDED Requirements

### Requirement: Acceso desde el móvil propio
La app SHALL permitir entrar con el mismo usuario (correo y contraseña) del panel de RRHH, y SHALL mantener la
sesión abierta en ese móvil hasta que el trabajador la cierre o caduque. Solo pueden entrar usuarios con ficha de
empleado activa.

#### Scenario: Entrada con usuario de RRHH
- **WHEN** Pablo Javier Silva (VANYOR, SAU · Informática) entra con su correo y contraseña
- **THEN** la app le enseña su pantalla de fichar con su nombre, su estado y su turno de hoy

#### Scenario: Usuario sin ficha de empleado
- **WHEN** entra un usuario del panel de Etiquetas que no tiene ficha de empleado (p. ej. un operador de etiquetas)
- **THEN** la app no le deja fichar y le dice que no tiene ficha en RRHH

#### Scenario: Ficha dada de baja
- **WHEN** entra un trabajador cuya ficha está dada de baja
- **THEN** la app no le deja entrar

### Requirement: Pantalla única de fichar
Tras entrar, la app SHALL mostrar en una sola pantalla el estado actual (fuera, trabajando, en pausa), el turno de
hoy del cuadrante, las horas llevadas hoy y en la semana frente a las que le tocan, y solo los botones de fichar
posibles en ese momento.

#### Scenario: Botones según el estado
- **WHEN** el trabajador está trabajando
- **THEN** ve los botones «Pausa» y «Salida», y no ve «Entrada»

#### Scenario: Turno y horas visibles
- **WHEN** un lunes con turno 8:15–18:00 y 1 h 30 de descanso el trabajador abre la app a las 12:00 tras entrar a las 8:15
- **THEN** ve el turno «8:15–18:00», 3 h 45 trabajadas hoy y lo que lleva de la semana frente a sus 40 h

### Requirement: Hora del sistema
Cada fichaje SHALL quedar con la hora del servidor en el momento de pulsar, nunca con la hora del dispositivo, y la
app SHALL enseñarla en la zona horaria de la tienda o del centro del trabajador.

#### Scenario: Móvil con la hora mal
- **WHEN** un trabajador ficha desde un móvil que tiene la hora adelantada diez minutos
- **THEN** el fichaje queda con la hora real del sistema

#### Scenario: Tienda de Canarias
- **WHEN** un trabajador de una tienda de Las Palmas (YORGA, S.A.U · empresa 120) ficha a las 10:00 hora canaria
- **THEN** la app y el panel de RRHH muestran 10:00 para esa tienda, no 11:00

### Requirement: Zona horaria registrada en cada fichaje
Cada fichaje SHALL guardar, además del instante en UTC, la zona horaria y el desfase con UTC que se aplicaron en ese
momento, y SHALL enseñarse siempre con ellos. Cambiar después la zona de la tienda o mover al trabajador de tienda no
SHALL cambiar la hora con la que se ve un fichaje ya hecho.

#### Scenario: Fichaje en horario de invierno y de verano
- **WHEN** un trabajador de Valencia ficha a las 9:00 el 15-ene-2027 y a las 9:00 el 15-jul-2027
- **THEN** el primero queda con Europe/Madrid y +01:00, el segundo con Europe/Madrid y +02:00, y los dos se ven a las 9:00

#### Scenario: La tienda cambia de zona
- **WHEN** RRHH corrige la zona de una tienda de Las Palmas que estaba mal puesta como Europe/Madrid a Atlantic/Canary con efecto desde el 1-feb-2027
- **THEN** los fichajes anteriores al 1-feb-2027 se siguen viendo con la hora con la que se ficharon (Europe/Madrid) y los nuevos con la hora canaria

#### Scenario: Trabajador que cambia de tienda
- **WHEN** un dependiente pasa de una tienda de Madrid a una de Las Palmas
- **THEN** sus fichajes en Madrid se siguen viendo en hora peninsular y los de Las Palmas en hora canaria

### Requirement: Modo tablet de tienda
Un encargado o RRHH SHALL poder activar una tablet como fichadero de una tienda concreta. En esa tablet nadie queda
con la sesión abierta: cada trabajador de esa tienda ficha con su número de empleado y su PIN, y la tablet vuelve
sola al inicio tras fichar o tras unos segundos sin uso.

#### Scenario: Fichar en la tablet
- **WHEN** en la tablet de una tienda un trabajador de esa tienda teclea su número de empleado y su PIN y pulsa «Entrada»
- **THEN** queda fichada su entrada, ve un mensaje de confirmación con la hora y la tablet vuelve al inicio

#### Scenario: Trabajador de otra tienda
- **WHEN** en esa tablet teclea su número un trabajador que no pertenece a esa tienda
- **THEN** la tablet no le deja fichar y le dice que no es su tienda

#### Scenario: Tablet desactivada
- **WHEN** RRHH desactiva una tablet desde el panel (p. ej. porque se ha perdido)
- **THEN** esa tablet deja de poder fichar inmediatamente

### Requirement: PIN de fichaje
Cada trabajador SHALL poder tener un PIN de entre 4 y 6 cifras para la tablet, que le asigna RRHH (o su encargado)
desde el panel; la app del móvil no permite ponerlo ni cambiarlo. El PIN nunca se guarda ni se enseña en claro, y SHALL bloquearse ese número de empleado
tras 5 intentos fallidos seguidos durante 15 minutos.

#### Scenario: Intentos fallidos
- **WHEN** alguien teclea 5 PIN equivocados seguidos para el mismo número de empleado en una tablet
- **THEN** ese número queda bloqueado 15 minutos en todas las tablets y se avisa de que espere o hable con su encargado

#### Scenario: Trabajador sin correo
- **WHEN** RRHH da de alta a un dependiente sin correo electrónico y le asigna un PIN
- **THEN** ese dependiente puede fichar en la tablet de su tienda aunque no pueda entrar desde el móvil

### Requirement: Motivo cuando no deja fichar
Cuando un fichaje no se permite, la app SHALL decir en una frase por qué (sin turno hoy, aún no es la hora del turno,
la tienda está cerrada, horas de la semana cumplidas…) y SHALL no registrar nada.

#### Scenario: Entrada sin turno
- **WHEN** un trabajador sin turno en el cuadrante de hoy pulsa «Entrada»
- **THEN** la app dice «Hoy no tienes turno en el cuadrante; habla con tu encargado» y no queda ningún fichaje

### Requirement: App instalable y ligera
La app SHALL poder instalarse en la pantalla de inicio del móvil o de la tablet desde el navegador y SHALL funcionar
en móviles y tablets Android e iPhone/iPad actuales. Fichar exige conexión: sin red la app SHALL avisar y no fingir
que ha fichado.

#### Scenario: Sin conexión
- **WHEN** el trabajador pulsa «Salida» sin conexión
- **THEN** la app dice que no hay conexión y que no se ha fichado, y no muestra el fichaje como hecho
