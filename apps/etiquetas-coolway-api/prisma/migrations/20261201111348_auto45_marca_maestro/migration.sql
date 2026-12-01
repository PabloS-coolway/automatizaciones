-- CreateEnum
CREATE TYPE "Marca" AS ENUM ('COOLWAY', 'ULANKA', 'MUSSE_CLOUD');

-- AlterTable
ALTER TABLE "reference" ADD COLUMN     "marca" "Marca" NOT NULL DEFAULT 'COOLWAY';

-- CreateIndex
CREATE INDEX "reference_marca_idx" ON "reference"("marca");
