-- CreateEnum
CREATE TYPE "EvidencePriority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "EvidenceItem" ADD COLUMN     "manualPriority" "EvidencePriority",
ADD COLUMN     "manualPriorityReason" TEXT,
ADD COLUMN     "suggestedPriority" "EvidencePriority" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN     "suggestedPriorityReason" TEXT;
