
import { Router } from 'express'
import multer from 'multer'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import prisma from '../lib/prisma.js'

const router = Router()

const storageDirectory = path.resolve('storage', 'evidence')

mkdirSync(storageDirectory, { recursive: true })

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, storageDirectory)
    },
    filename: (_req, _file, callback) => {
      callback(null, randomUUID())
    },
  }),
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 1,
  },
})

const evidenceSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  evidenceType: z.enum([
    'DISK_IMAGE',
    'DOCUMENT',
    'IMAGE',
    'VIDEO',
    'LOG',
    'OTHER',
  ]).default('OTHER'),
})
const priorityOverrideSchema = z.object({
  priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  reason: z.string().trim().min(5).max(1000),
})

async function calculateSHA256(filePath: string): Promise<string> {
  const hash = createHash('sha256')

  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk)
  }

  return hash.digest('hex')
}
type PriorityAssessmentInput = {
  evidenceType:
  | 'DISK_IMAGE'
  | 'DOCUMENT'
  | 'IMAGE'
  | 'VIDEO'
  | 'LOG'
  | 'OTHER'
  verified: boolean
  integrityIssue?: boolean
}

function assessEvidencePriority(input: PriorityAssessmentInput) {
  if (input.integrityIssue) {
    return {
      priority: 'CRITICAL' as const,
      reason:
        'Evidence integrity verification failed or the stored file is missing. Immediate examiner attention is required.',
    }
  }

  if (!input.verified) {
    return {
      priority: 'MEDIUM' as const,
      reason:
        'Evidence is awaiting successful integrity verification. Priority is provisional.',
    }
  }

  switch (input.evidenceType) {
    case 'DISK_IMAGE':
      return {
        priority: 'HIGH' as const,
        reason:
          'Verified disk image selected for higher-priority forensic examination.',
      }

    case 'LOG':
      return {
        priority: 'HIGH' as const,
        reason:
          'Verified log evidence selected for higher-priority forensic examination.',
      }

    case 'DOCUMENT':
    case 'IMAGE':
    case 'VIDEO':
      return {
        priority: 'MEDIUM' as const,
        reason:
          'Integrity verified. Evidence retained at medium priority pending forensic findings.',
      }

    case 'OTHER':
    default:
      return {
        priority: 'LOW' as const,
        reason:
          'Integrity verified. No additional forensic indicators are currently available.',
      }
  }
}

// Upload evidence for an investigation
router.post('/:investigationId/evidence', (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? 'File exceeds the 100 MB upload limit.'
          : 'File upload failed.'

      res.status(400).json({ success: false, message })
      return
    }

    if (error) {
      next(error)
      return
    }

    next()
  })
}, async (req, res) => {
  let uploadedFilePath: string | undefined

  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        message: 'Please select a file to upload.',
      })
      return
    }

    uploadedFilePath = req.file.path

    const parsed = evidenceSchema.safeParse(req.body)

    if (!parsed.success) {
      unlinkSync(uploadedFilePath)
      res.status(400).json({
        success: false,
        message: 'Invalid evidence information.',
        errors: parsed.error.issues,
      })
      return
    }

    const investigation = await prisma.investigation.findUnique({
      where: { id: req.params.investigationId },
      select: { id: true },
    })

    if (!investigation) {
      unlinkSync(uploadedFilePath)
      res.status(404).json({
        success: false,
        message: 'Investigation not found.',
      })
      return
    }

    const sha256 = await calculateSHA256(uploadedFilePath)
    const priorityAssessment = assessEvidencePriority({
      evidenceType: parsed.data.evidenceType,
      verified: false,
    })
    const evidence = await prisma.evidenceItem.create({
      data: {
        investigationId: investigation.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        evidenceType: parsed.data.evidenceType,
        originalFilename: path.basename(req.file.originalname),
        storedFilename: req.file.filename,
        storagePath: path.relative(process.cwd(), uploadedFilePath),
        sha256,
        fileSizeBytes: BigInt(req.file.size),
        mimeType: req.file.mimetype,
        integrityStatus: 'PENDING',
        suggestedPriority: priorityAssessment.priority,
        suggestedPriorityReason: priorityAssessment.reason,
      },
    })

    await prisma.auditLog.create({
      data: {
        investigationId: investigation.id,
        action: 'EVIDENCE_UPLOADED',
        details: {
          evidenceId: evidence.id,
          evidenceName: evidence.name,
          sha256,
        },
      },
    })

    res.status(201).json({
      success: true,
      message: 'Evidence uploaded successfully.',
      data: {
        ...evidence,
        fileSizeBytes: evidence.fileSizeBytes?.toString() ?? null,
      },
    })
  } catch (error) {
    if (uploadedFilePath) {
      try {
        unlinkSync(uploadedFilePath)
      } catch {
        // File may already have been removed.
      }
    }

    console.error('Evidence upload failed:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to upload evidence.',
    })
  }
})
// Set an examiner's manual evidence priority
router.patch(
  '/:investigationId/evidence/:evidenceId/priority',
  async (req, res) => {
    try {
      const parsed = priorityOverrideSchema.safeParse(req.body)

      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: 'Invalid priority information.',
          errors: parsed.error.issues,
        })
        return
      }

      const evidence = await prisma.evidenceItem.findFirst({
        where: {
          id: req.params.evidenceId,
          investigationId: req.params.investigationId,
        },
      })

      if (!evidence) {
        res.status(404).json({
          success: false,
          message: 'Evidence not found.',
        })
        return
      }

      const updatedEvidence = await prisma.$transaction(
        async (transaction) => {
          const updated = await transaction.evidenceItem.update({
            where: { id: evidence.id },
            data: {
              manualPriority: parsed.data.priority,
              manualPriorityReason: parsed.data.reason,
            },
          })

          await transaction.auditLog.create({
            data: {
              investigationId: evidence.investigationId,
              action: 'EVIDENCE_PRIORITY_OVERRIDDEN',
              details: {
                evidenceId: evidence.id,
                evidenceName: evidence.name,
                previousManualPriority: evidence.manualPriority,
                newManualPriority: parsed.data.priority,
                reason: parsed.data.reason,
              },
            },
          })

          return updated
        },
      )

      res.json({
        success: true,
        message: 'Manual evidence priority updated successfully.',
        data: {
          ...updatedEvidence,
          fileSizeBytes:
            updatedEvidence.fileSizeBytes?.toString() ?? null,
        },
      })
    } catch (error) {
      console.error('Manual priority update failed:', error)

      res.status(500).json({
        success: false,
        message: 'Failed to update manual evidence priority.',
      })
    }
  },
)

// Remove a manual priority override
router.delete(
  '/:investigationId/evidence/:evidenceId/priority',
  async (req, res) => {
    try {
      const evidence = await prisma.evidenceItem.findFirst({
        where: {
          id: req.params.evidenceId,
          investigationId: req.params.investigationId,
        },
      })

      if (!evidence) {
        res.status(404).json({
          success: false,
          message: 'Evidence not found.',
        })
        return
      }

      if (!evidence.manualPriority) {
        res.status(400).json({
          success: false,
          message: 'No manual priority override exists.',
        })
        return
      }

      const updatedEvidence = await prisma.$transaction(
        async (transaction) => {
          const updated = await transaction.evidenceItem.update({
            where: { id: evidence.id },
            data: {
              manualPriority: null,
              manualPriorityReason: null,
            },
          })

          await transaction.auditLog.create({
            data: {
              investigationId: evidence.investigationId,
              action: 'EVIDENCE_PRIORITY_OVERRIDE_REMOVED',
              details: {
                evidenceId: evidence.id,
                evidenceName: evidence.name,
                previousManualPriority: evidence.manualPriority,
                restoredSuggestedPriority: evidence.suggestedPriority,
              },
            },
          })

          return updated
        },
      )

      res.json({
        success: true,
        message: 'Manual priority override removed.',
        data: {
          ...updatedEvidence,
          fileSizeBytes:
            updatedEvidence.fileSizeBytes?.toString() ?? null,
        },
      })
    } catch (error) {
      console.error('Manual priority reset failed:', error)

      res.status(500).json({
        success: false,
        message: 'Failed to remove manual priority override.',
      })
    }
  },
)
// Verify evidence integrity
router.post('/:investigationId/evidence/:evidenceId/verify', async (req, res) => {
  try {
    const evidence = await prisma.evidenceItem.findFirst({
      where: {
        id: req.params.evidenceId,
        investigationId: req.params.investigationId,
      },
    })

    if (!evidence) {
      res.status(404).json({
        success: false,
        message: 'Evidence not found.',
      })
      return
    }

    if (!evidence.storagePath || !evidence.sha256) {
      res.status(400).json({
        success: false,
        message: 'Evidence file path or original hash is missing.',
      })
      return
    }

    const filePath = path.resolve(process.cwd(), evidence.storagePath)

    if (!existsSync(filePath)) {
      const priorityAssessment = assessEvidencePriority({
        evidenceType: evidence.evidenceType,
        verified: false,
        integrityIssue: true,
      })

      await prisma.evidenceItem.update({
        where: { id: evidence.id },
        data: {
          verifiedAt: null,
          integrityStatus: 'INTEGRITY_ISSUE',
          suggestedPriority: priorityAssessment.priority,
          suggestedPriorityReason: priorityAssessment.reason,
        },
      })
      await prisma.auditLog.create({
        data: {
          investigationId: evidence.investigationId,
          action: 'EVIDENCE_VERIFICATION_FAILED',
          details: {
            evidenceId: evidence.id,
            reason: 'Stored evidence file is missing.',
          },
        },
      })

      res.status(404).json({
        success: false,
        message: 'Stored evidence file is missing.',
        data: {
          verified: false,
        },
      })
      return
    }

    const calculatedHash = await calculateSHA256(filePath)
    const originalHash = evidence.sha256.toLowerCase()
    const verified = calculatedHash === originalHash
    const priorityAssessment = assessEvidencePriority({
      evidenceType: evidence.evidenceType,
      verified,
      integrityIssue: !verified,
    })

    await prisma.evidenceItem.update({
      where: { id: evidence.id },
      data: {
        verifiedAt: verified ? new Date() : null,
        integrityStatus: verified ? 'VERIFIED' : 'INTEGRITY_ISSUE',
        suggestedPriority: priorityAssessment.priority,
        suggestedPriorityReason: priorityAssessment.reason,
      },
    })
    await prisma.auditLog.create({
      data: {
        investigationId: evidence.investigationId,
        action: verified
          ? 'EVIDENCE_VERIFIED'
          : 'EVIDENCE_INTEGRITY_MISMATCH',
        details: {
          evidenceId: evidence.id,
          originalHash,
          calculatedHash,
          verified,
        },
      },
    })

    res.json({
      success: true,
      message: verified
        ? 'Evidence integrity verified successfully.'
        : 'WARNING: Evidence integrity check failed. Hash mismatch detected.',
      data: {
        evidenceId: evidence.id,
        originalHash,
        calculatedHash,
        verified,
        verifiedAt: verified ? new Date().toISOString() : null,
      },
    })
  } catch (error) {
    console.error('Evidence verification failed:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to verify evidence integrity.',
    })
  }
})

export default router
