-- CreateEnum
CREATE TYPE "IntegrityStatus" AS ENUM ('PENDING', 'VERIFIED', 'INTEGRITY_ISSUE');

-- AlterTable
ALTER TABLE "EvidenceItem" ADD COLUMN     "integrityStatus" "IntegrityStatus" NOT NULL DEFAULT 'PENDING';
