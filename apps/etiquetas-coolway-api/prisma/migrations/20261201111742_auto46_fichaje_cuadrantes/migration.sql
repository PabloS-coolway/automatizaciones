-- AlterTable
ALTER TABLE "hr_center" ADD COLUMN     "control_jornada" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "time_zone" TEXT NOT NULL DEFAULT 'Europe/Madrid';

-- AlterTable
ALTER TABLE "hr_convenio" ADD COLUMN     "descanso_min_entre_jornadas" INTEGER,
ADD COLUMN     "margen_min_entrada" INTEGER,
ADD COLUMN     "max_min_dia" INTEGER,
ADD COLUMN     "max_min_semana" INTEGER;

-- AlterTable
ALTER TABLE "hr_employee" ADD COLUMN     "control_jornada" BOOLEAN,
ADD COLUMN     "pin_bloqueado_hasta" TIMESTAMP(3),
ADD COLUMN     "pin_hash" TEXT,
ADD COLUMN     "pin_intentos" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "hr_time_entry" ADD COLUMN     "time_zone" TEXT,
ADD COLUMN     "utc_offset_min" INTEGER;

-- CreateTable
CREATE TABLE "hr_center_zona" (
    "id" SERIAL NOT NULL,
    "center_id" INTEGER NOT NULL,
    "time_zone" TEXT NOT NULL,
    "desde" DATE NOT NULL,
    "actor_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_center_zona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_center_horario" (
    "id" SERIAL NOT NULL,
    "center_id" INTEGER NOT NULL,
    "dia_semana" INTEGER NOT NULL,
    "abre" INTEGER NOT NULL,
    "cierra" INTEGER NOT NULL,

    CONSTRAINT "hr_center_horario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_center_excepcion" (
    "id" SERIAL NOT NULL,
    "center_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "cerrado" BOOLEAN NOT NULL DEFAULT false,
    "abre_1" INTEGER,
    "cierra_1" INTEGER,
    "abre_2" INTEGER,
    "cierra_2" INTEGER,
    "motivo" TEXT,
    "actor_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_center_excepcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_turno" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "inicio" INTEGER NOT NULL,
    "fin" INTEGER NOT NULL,
    "descanso_min" INTEGER NOT NULL DEFAULT 0,
    "actor_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_excepcion_jornada" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "actor_email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_excepcion_jornada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_tablet" (
    "id" SERIAL NOT NULL,
    "center_id" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "actor_email" TEXT,
    "ultimo_uso" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_tablet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hr_center_zona_center_id_desde_key" ON "hr_center_zona"("center_id", "desde");

-- CreateIndex
CREATE INDEX "hr_center_horario_center_id_idx" ON "hr_center_horario"("center_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_center_excepcion_center_id_fecha_key" ON "hr_center_excepcion"("center_id", "fecha");

-- CreateIndex
CREATE INDEX "hr_turno_fecha_idx" ON "hr_turno"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "hr_turno_employee_id_fecha_key" ON "hr_turno"("employee_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "hr_excepcion_jornada_employee_id_fecha_key" ON "hr_excepcion_jornada"("employee_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "hr_tablet_token_hash_key" ON "hr_tablet"("token_hash");

-- AddForeignKey
ALTER TABLE "hr_center_zona" ADD CONSTRAINT "hr_center_zona_center_id_fkey" FOREIGN KEY ("center_id") REFERENCES "hr_center"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_center_horario" ADD CONSTRAINT "hr_center_horario_center_id_fkey" FOREIGN KEY ("center_id") REFERENCES "hr_center"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_center_excepcion" ADD CONSTRAINT "hr_center_excepcion_center_id_fkey" FOREIGN KEY ("center_id") REFERENCES "hr_center"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_turno" ADD CONSTRAINT "hr_turno_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_excepcion_jornada" ADD CONSTRAINT "hr_excepcion_jornada_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_tablet" ADD CONSTRAINT "hr_tablet_center_id_fkey" FOREIGN KEY ("center_id") REFERENCES "hr_center"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AUTO-46 · Historial de zonas: cada tienda existente arranca con Europe/Madrid (la zona con la que se han
-- interpretado sus fichajes hasta hoy). Las de Canarias se corrigen desde el panel con su fecha de efecto.
INSERT INTO "hr_center_zona" ("center_id", "time_zone", "desde", "actor_email")
SELECT "id", 'Europe/Madrid', DATE '2000-01-01', 'migracion-auto-46' FROM "hr_center";
