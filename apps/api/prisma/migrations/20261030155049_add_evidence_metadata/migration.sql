-- AlterTable
ALTER TABLE "EvidenceItem" ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "storagePath" TEXT,
ADD COLUMN     "storedFilename" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3);
