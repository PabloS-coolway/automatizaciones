-- AUTO-50 · Sociedad jurídica (CIF) que agrupa los códigos de empresa de nóminas (YORGA = 12, 120, 121…).
CREATE TABLE "hr_sociedad" (
    "id" SERIAL NOT NULL,
    "cif" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "registra_horario" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "hr_sociedad_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "hr_sociedad_cif_key" ON "hr_sociedad"("cif");

ALTER TABLE "hr_company" ADD COLUMN "sociedad_id" INTEGER;
ALTER TABLE "hr_company" ADD CONSTRAINT "hr_company_sociedad_id_fkey" FOREIGN KEY ("sociedad_id") REFERENCES "hr_sociedad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Datos de RRHH (Ángeles, dic-2026). MOOMAI es el Consejo Directivo: queda fuera del registro horario.
INSERT INTO "hr_sociedad" ("cif", "name", "registra_horario") VALUES
  ('B98965429', 'MAYUKA, S.L.U', true),
  ('A46048799', 'YORGA, S.A.U', true),
  ('A96304134', 'VANYOR, S.A.U', true),
  ('B97193106', 'CALZADOS VAN BACK S.L.U', true),
  ('A46264669', 'DOPAT, S.A.U', true),
  ('B75336487', 'GROWTH WAVE DIGITAL S.L', true),
  ('B42607473', 'RAMPAL SHOES, S.L', true),
  ('B98790447', 'MOOMAI, S.L.', false);
