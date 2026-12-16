-- AlterTable
ALTER TABLE "hr_convenio" ADD COLUMN     "regcon_code" TEXT,
ADD COLUMN     "vigencia" DATE;

-- AlterTable
ALTER TABLE "hr_employee" ADD COLUMN     "convenio_id" INTEGER,
ADD COLUMN     "fecha_fin_contrato" DATE,
ADD COLUMN     "jornada_pct" DOUBLE PRECISION,
ADD COLUMN     "situacion" TEXT;

-- CreateTable
CREATE TABLE "hr_employee_condicion" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "campo" TEXT NOT NULL,
    "valor_anterior" TEXT,
    "valor_nuevo" TEXT,
    "fecha_efecto" DATE NOT NULL,
    "origen" TEXT NOT NULL,
    "actor_email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_employee_condicion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_employee_condicion_employee_id_fecha_efecto_idx" ON "hr_employee_condicion"("employee_id", "fecha_efecto");

-- AddForeignKey
ALTER TABLE "hr_employee" ADD CONSTRAINT "hr_employee_convenio_id_fkey" FOREIGN KEY ("convenio_id") REFERENCES "hr_convenio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_employee_condicion" ADD CONSTRAINT "hr_employee_condicion_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
