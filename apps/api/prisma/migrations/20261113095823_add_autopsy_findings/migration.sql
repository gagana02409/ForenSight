-- CreateTable
CREATE TABLE "AutopsyImport" (
    "id" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "fileSha256" TEXT,
    "importStatus" TEXT NOT NULL DEFAULT 'COMPLETED',
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "skippedRows" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutopsyImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutopsyFinding" (
    "id" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "sourceRecordId" TEXT,
    "sourceModule" TEXT,
    "artifactType" TEXT,
    "category" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "filePath" TEXT,
    "dataSource" TEXT,
    "eventTime" TIMESTAMP(3),
    "rawData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutopsyFinding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AutopsyImport_investigationId_idx" ON "AutopsyImport"("investigationId");

-- CreateIndex
CREATE INDEX "AutopsyImport_createdAt_idx" ON "AutopsyImport"("createdAt");

-- CreateIndex
CREATE INDEX "AutopsyFinding_investigationId_idx" ON "AutopsyFinding"("investigationId");

-- CreateIndex
CREATE INDEX "AutopsyFinding_importId_idx" ON "AutopsyFinding"("importId");

-- CreateIndex
CREATE INDEX "AutopsyFinding_eventTime_idx" ON "AutopsyFinding"("eventTime");

-- CreateIndex
CREATE INDEX "AutopsyFinding_category_idx" ON "AutopsyFinding"("category");

-- AddForeignKey
ALTER TABLE "AutopsyImport" ADD CONSTRAINT "AutopsyImport_investigationId_fkey" FOREIGN KEY ("investigationId") REFERENCES "Investigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutopsyFinding" ADD CONSTRAINT "AutopsyFinding_investigationId_fkey" FOREIGN KEY ("investigationId") REFERENCES "Investigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutopsyFinding" ADD CONSTRAINT "AutopsyFinding_importId_fkey" FOREIGN KEY ("importId") REFERENCES "AutopsyImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
