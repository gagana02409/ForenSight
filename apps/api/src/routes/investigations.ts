
import { Router } from 'express'
import { z } from 'zod'
import prisma from '../lib/prisma.js'

const router = Router()

const createInvestigationSchema = z.object({
  caseNumber: z.string().trim().min(1).max(50),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  examiner: z.string().trim().max(120).optional(),
})

const updateInvestigationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  examiner: z.string().trim().max(120).nullable().optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided.' },
)

// GET all investigations
router.get('/', async (_req, res) => {
  try {
    const investigations = await prisma.investigation.findMany({
      orderBy: { createdAt: 'desc' },
    })

    res.json({ success: true, data: investigations })
  } catch (error) {
    console.error('Failed to list investigations:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve investigations',
    })
  }
})

// GET one investigation by ID
router.get('/:id', async (req, res) => {
  try {
    const investigation = await prisma.investigation.findUnique({
      where: { id: req.params.id },
      include: {
        evidence: true,
        auditLogs: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (!investigation) {
      res.status(404).json({
        success: false,
        message: 'Investigation not found',
      })
      return
    }

    // Convert BigInt file sizes to strings for JSON serialization.
    const safeInvestigation = {
      ...investigation,
      evidence: investigation.evidence.map((item) => ({
        ...item,
        fileSizeBytes: item.fileSizeBytes?.toString() ?? null,
      })),
    }

    res.json({ success: true, data: safeInvestigation })
  } catch (error) {
    console.error('Failed to retrieve investigation:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve investigation',
    })
  }
})

// CREATE investigation
router.post('/', async (req, res) => {
  const parsed = createInvestigationSchema.safeParse(req.body)

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Invalid investigation data',
      errors: parsed.error.issues,
    })
    return
  }

  try {
    const investigation = await prisma.investigation.create({
      data: parsed.data,
    })

    res.status(201).json({ success: true, data: investigation })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      res.status(409).json({
        success: false,
        message: 'That case number already exists',
      })
      return
    }

    console.error('Failed to create investigation:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to create investigation',
    })
  }
})

// UPDATE investigation
router.patch('/:id', async (req, res) => {
  const parsed = updateInvestigationSchema.safeParse(req.body)

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Invalid investigation update',
      errors: parsed.error.issues,
    })
    return
  }

  try {
    const investigation = await prisma.investigation.update({
      where: { id: req.params.id },
      data: parsed.data,
    })

    res.json({ success: true, data: investigation })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2025'
    ) {
      res.status(404).json({
        success: false,
        message: 'Investigation not found',
      })
      return
    }

    console.error('Failed to update investigation:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to update investigation',
    })
  }
})

export default router
