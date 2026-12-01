Tarea: AUTO-46 — RRHH: app pequeña de fichaje con cuadrantes, horario de tienda y límites del convenio ([enlace](https://tareas-yorga-ewv2n.ondigitalocean.app/t/AUTO-46))

## Why

Hoy el control horario se lleva en papel: una hoja al mes por persona (p. ej. «VANYOR, SAU · Departamento:
Informática · Control horario: diciembre 2026») con una casilla de «horario realizado» por día y el horario tipo al
pie. No hay forma de saber en el momento quién está trabajando, ni de evitar que alguien haga más horas de las que
le tocan por contrato, por convenio o por el horario de su tienda. El módulo de RRHH ya registra fichajes, pero
dentro del panel grande y sin saber nada de turnos, horarios de tienda ni límites.

## What Changes

- **App de fichaje pequeña** e instalable en el móvil: entrar, ver el turno de hoy y fichar entrada, pausa, vuelta
  de la pausa y salida. La hora la pone el sistema, no el móvil.
- **Modo tablet de tienda**: una tablet que el encargado deja activada para su tienda. Cada trabajador ficha con su
  número de empleado y un PIN, sin necesitar correo ni contraseña; la tablet vuelve sola al inicio.
- **Horario de apertura de cada tienda** por día de la semana, con excepciones por fecha (rebajas, Black Friday,
  domingos de apertura) y su zona horaria (las tiendas de Canarias van una hora por detrás). La zona de una tienda
  puede cambiar: se guarda con fecha de efecto e historial, y **cada fichaje queda con la zona y el desfase con UTC
  con los que se fichó**, para que un cambio posterior no altere la hora registrada.
- **Cuadrantes semanales**: el encargado monta los turnos de la semana de su gente (o copia la semana anterior). Al
  guardar, el sistema comprueba que cada turno cabe en el horario de la tienda, no pasa de las horas del contrato
  ni del máximo del convenio y deja el descanso mínimo entre jornadas.
- **Límites de jornada por convenio**: RRHH pone en cada convenio el máximo de horas al día y a la semana y el
  descanso mínimo entre jornadas. Si un convenio no lo tiene relleno, se usan los límites generales.
- **Bloqueo al fichar** (decisión de Pablo): no se puede fichar la entrada (ni volver de una pausa) sin turno en el
  cuadrante, fuera de la ventana del turno, fuera del horario de la tienda ni con las horas del día o de la semana
  ya cumplidas. La salida y el inicio de pausa se pueden fichar siempre. El encargado puede abrir una excepción
  puntual (un día, una persona, con motivo), que queda registrada.
- Las autocorrecciones que ya puede hacer el propio empleado pasan por los mismos límites; las de RRHH no (quedan
  con su rastro, como hoy).

## Capabilities

### New Capabilities
- `app-fichaje`: la app pequeña de fichaje: acceso desde el móvil propio y desde la tablet de tienda con número de
  empleado y PIN, pantalla única de fichar con el turno del día.
- `horarios-cuadrantes`: horario de apertura de cada tienda (con excepciones y zona horaria) y cuadrantes semanales
  de turnos por persona, con sus comprobaciones al guardar.
- `limites-jornada`: los límites de jornada (contrato, convenio, horario de tienda, turno) y cómo se aplican al
  fichar, incluidas las excepciones que abre el encargado.

### Modified Capabilities
<!-- No hay especificaciones vivas todavía en este repo: el fichaje de REQ-008 no está en openspec/specs. -->

## Criterios de aceptación

1. Un trabajador entra en la app desde su móvil, ve su turno de hoy y ficha entrada, pausa, vuelta y salida con un
   toque cada uno; RRHH ve esos fichajes en el panel de RRHH con la hora del sistema.
2. En la tablet de una tienda, un trabajador de esa tienda ficha con su número de empleado y su PIN; a los pocos
   segundos la tablet vuelve sola a la pantalla de inicio. Un PIN equivocado cinco veces bloquea ese número un rato.
3. Sin turno en el cuadrante de hoy, antes de la hora de su turno o fuera del horario de apertura de su tienda, la
   app no deja fichar la entrada y dice por qué. La salida siempre se puede fichar.
4. Con las horas de la semana de su contrato (o el máximo del convenio) ya cumplidas, la app no deja fichar otra
   entrada; si el encargado abre una excepción para ese día, sí deja, y la excepción queda apuntada con su motivo.
5. El encargado monta el cuadrante de la semana de su tienda; la app no le deja guardar un turno que se salga del
   horario de la tienda, que pase de las horas del contrato o del máximo diario del convenio, o que deje menos del
   descanso mínimo entre dos jornadas.
6. RRHH pone en el panel el horario de apertura de cada tienda y los límites de cada convenio, y los cambios se
   notan en la app al momento.
7. Con un cuadrante igual al horario de la hoja de papel de Informática (lunes a jueves 8:15–18:00 con hora y media
   de descanso, viernes 7:30–14:30), la semana suma 40 h y la app deja fichar ese horario completo, pero no una hora
   más.

## Fuera de alcance

- La **exportación legal** del registro horario (el documento «a requerimiento» de Inspección, 6 años) y la hoja
  mensual firmada: va en una tarea aparte, cuando RRHH valide el formato.
- **Nómina** y cálculo de horas extra pagadas.
- **Validar la ubicación** al fichar (geovalla): se sigue guardando la ubicación si el móvil la da, pero no se
  bloquea por ella.
- Cuadrantes automáticos o propuestos por el sistema; aquí el encargado los monta (con copiar la semana anterior).
- Rellenar los datos reales de convenios, horarios de tiendas y PIN: lo hace RRHH / cada encargado con las pantallas
  nuevas.
- Aplicación nativa de tienda de apps (iOS/Android): es una web instalable.

## Impact

- **Quién lo nota:** todos los trabajadores que fichan (tiendas y oficinas de VANYOR, YORGA y MAYUKA), los encargados
  de tienda (cuadrantes, tablet y excepciones) y RRHH (Ángeles: horarios de tienda, límites de convenio, panel).
- **Herramienta:** módulo RRHH del repo `automatizaciones` (API `apps/etiquetas-coolway-api`, panel
  `apps/etiquetas-coolway-web`) y una app web nueva `apps/fichaje-web`, publicada en la misma app de DigitalOcean
  (`etiquetas-coolway`) bajo `/fichar`.
- **Datos:** tablas nuevas (horario de tienda, cuadrantes/turnos, excepciones, PIN, tablets) y campos nuevos en
  convenio y tienda; migración aditiva (no borra ni cambia lo existente).
- **Riesgo legal a confirmar con RRHH/asesoría:** el registro horario debe reflejar la jornada real, incluidas las
  horas extra. Por eso la salida nunca se bloquea y las excepciones del encargado quedan registradas; el bloqueo de
  entradas se ha decidido así a petición de Pablo y conviene que RRHH lo valide antes de ponerlo en tiendas.
