-- CreateTable
CREATE TABLE "hr_horario_habitual" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER,
    "department_id" INTEGER,
    "dia_semana" INTEGER NOT NULL,
    "entrada_desde" INTEGER NOT NULL,
    "entrada_hasta" INTEGER NOT NULL,
    "neto_min" INTEGER NOT NULL,
    "descanso_min" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_horario_habitual_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hr_horario_habitual_employee_id_dia_semana_key" ON "hr_horario_habitual"("employee_id", "dia_semana");

-- CreateIndex
CREATE UNIQUE INDEX "hr_horario_habitual_department_id_dia_semana_key" ON "hr_horario_habitual"("department_id", "dia_semana");

-- AddForeignKey
ALTER TABLE "hr_horario_habitual" ADD CONSTRAINT "hr_horario_habitual_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_horario_habitual" ADD CONSTRAINT "hr_horario_habitual_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "hr_department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AUTO-49 · Cada fila es de una persona O de un departamento (exactamente uno).
ALTER TABLE "hr_horario_habitual" ADD CONSTRAINT "hr_horario_habitual_un_dueno" CHECK (("employee_id" IS NULL) <> ("department_id" IS NULL));
