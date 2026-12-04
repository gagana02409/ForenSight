
import { Router } from 'express'
import multer from 'multer'
import { createHash } from 'node:crypto'
import { parse } from 'csv-parse/sync'
import { Prisma } from '@prisma/client'
import prisma from '../lib/prisma.js'

const router = Router()

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 25 * 1024 * 1024,
    },
})

type CsvRow = Record<string, string>

function normalizeHeader(value: string) {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function getValue(row: CsvRow, aliases: string[]): string | null {
    const normalizedAliases = aliases.map(normalizeHeader)

    for (const [key, value] of Object.entries(row)) {
        if (
            normalizedAliases.includes(normalizeHeader(key)) &&
            value?.trim()
        ) {
            return value.trim()
        }
    }

    return null
}

function parseEventTime(value: string | null): Date | null {
    if (!value) return null

    const timestamp = new Date(value)

    return Number.isNaN(timestamp.getTime())
        ? null
        : timestamp
}

// Import Autopsy CSV findings
router.post(
    '/:investigationId/autopsy-imports',
    upload.single('file'),
    async (req, res) => {
        try {
            const investigationId = String(req.params.investigationId)

            if (!req.file) {
                res.status(400).json({
                    success: false,
                    message: 'Please upload a CSV file.',
                })
                return
            }

            if (!req.file.originalname.toLowerCase().endsWith('.csv')) {
                res.status(400).json({
                    success: false,
                    message: 'Only CSV files are supported.',
                })
                return
            }

            const investigation = await prisma.investigation.findUnique({
                where: { id: investigationId },
                select: { id: true, caseNumber: true },
            })

            if (!investigation) {
                res.status(404).json({
                    success: false,
                    message: 'Investigation not found.',
                })
                return
            }

            const fileSha256 = createHash('sha256')
                .update(req.file.buffer)
                .digest('hex')

            // Prevent importing the exact same file twice
            const existingImport = await prisma.autopsyImport.findFirst({
                where: {
                    investigationId,
                    fileSha256,
                },
            })

            if (existingImport) {
                res.status(409).json({
                    success: false,
                    message: 'This CSV file has already been imported into this investigation.',
                    existingImport,
                })
                return
            }

            const csvText = req.file.buffer.toString('utf-8')

            const records = parse(csvText, {
                columns: true,
                bom: true,
                skip_empty_lines: true,
                trim: true,
                relax_column_count: false,
            }) as CsvRow[]

            if (records.length === 0) {
                res.status(400).json({
                    success: false,
                    message: 'The CSV file contains no findings.',
                })
                return
            }

            const seenRows = new Set<string>()

            type FindingImportData = Omit<
                Prisma.AutopsyFindingCreateManyInput,
                'importId'
            >

            const findingsData: FindingImportData[] = []

            let skippedRows = 0

            records.forEach((row, index) => {
                const rowHash = createHash('sha256')
                    .update(
                        JSON.stringify(
                            Object.entries(row).sort(([a], [b]) =>
                                a.localeCompare(b)
                            )
                        )
                    )
                    .digest('hex')

                // Skip duplicate rows within this CSV
                if (seenRows.has(rowHash)) {
                    skippedRows++
                    return
                }

                seenRows.add(rowHash)

                const filePath = getValue(row, [
                    'File Path',
                    'Path',
                    'Full Path',
                    'Parent Path',
                ])

                const keyword = getValue(row, ['Keyword'])

                const description = getValue(row, [
                    'Keyword Preview',
                    'Description',
                    'Comment',
                    'Details',
                    'Text',
                ])

                const title =
                    keyword ||
                    getValue(row, [
                        'Title',
                        'Name',
                        'File Name',
                        'Artifact',
                        'Artifact Type',
                    ]) ||
                    description ||
                    filePath ||
                    `Autopsy finding ${index + 1}`
                    findingsData.push({
                    investigationId,
                    sourceRecordId: getValue(row, [
                        'ID',
                        'Artifact ID',
                        'Object ID',
                    ]),
                    sourceModule: getValue(row, [
                        'Module',
                        'Data Source Module',
                    ]),
                    artifactType:
                        getValue(row, [
                            'Artifact Type',
                            'Type',
                        ]) || (keyword ? 'KEYWORD_HIT' : null),

                    category:
                        getValue(row, [
                            'Category',
                            'Artifact Category',
                            'Type',
                        ]) || (keyword ? 'KEYWORD_HIT' : 'UNCLASSIFIED'),
                    title,
                    description,
                    filePath,
                    dataSource: getValue(row, [
                        'Data Source',
                        'Source',
                        'Image',
                        'Data Source Name',
                        'Source Name',
                    ]),
                    eventTime: parseEventTime(
                        getValue(row, [
                            'Date',
                            'Date Created',
                            'Time',
                            'Timestamp',
                            'Modified Time',
                            'Created Time',
                            'Last Modified',
                        ])
                    ),
                    rawData: row as Prisma.InputJsonValue,
                })
            })

            const result = await prisma.$transaction(async (tx) => {
                const importRecord = await tx.autopsyImport.create({
                    data: {
                        investigationId,
                        originalFilename: req.file!.originalname,
                        fileSha256,
                        totalRows: records.length,
                        skippedRows,
                        importedRows: findingsData.length,
                    },
                })

                if (findingsData.length > 0) {
                    await tx.autopsyFinding.createMany({
                        data: findingsData.map((finding) => ({
                            ...finding,
                            importId: importRecord.id,
                        })),
                    })
                }

                await tx.auditLog.create({
                    data: {
                        investigationId,
                        action: 'AUTOPSY_FINDINGS_IMPORTED',
                        details: {
                            importId: importRecord.id,
                            filename: req.file!.originalname,
                            fileSha256,
                            totalRows: records.length,
                            importedRows: findingsData.length,
                            skippedRows,
                        },
                    },
                })

                return importRecord
            })

            res.status(201).json({
                success: true,
                message: 'Autopsy findings imported successfully.',
                import: result,
            })
        } catch (error) {
            console.error('Autopsy import failed:', error)

            res.status(500).json({
                success: false,
                message: 'Failed to import Autopsy findings.',
            })
        }
    }
)
// Get Autopsy import history for an investigation
router.get('/:investigationId/autopsy-imports', async (req, res) => {
    try {
        const investigationId = String(req.params.investigationId)

        const imports = await prisma.autopsyImport.findMany({
            where: { investigationId },
            orderBy: { createdAt: 'desc' },
            include: {
                _count: {
                    select: { findings: true },
                },
            },
        })

        res.json({
            success: true,
            imports,
        })
    } catch (error) {
        console.error('Failed to fetch Autopsy imports:', error)
        res.status(500).json({
            success: false,
            message: 'Failed to fetch Autopsy import history.',
        })
    }
})

// Get imported Autopsy findings for an investigation
router.get('/:investigationId/autopsy-findings', async (req, res) => {
    try {
        const investigationId = String(req.params.investigationId)

        const findings = await prisma.autopsyFinding.findMany({
            where: { investigationId },
            orderBy: [
                { eventTime: 'desc' },
                { createdAt: 'desc' },
            ],
            include: {
                autopsyImport: {
                    select: {
                        originalFilename: true,
                        createdAt: true,
                    },
                },
            },
        })

        res.json({
            success: true,
            total: findings.length,
            findings,
        })
    } catch (error) {
        console.error('Failed to fetch Autopsy findings:', error)
        res.status(500).json({
            success: false,
            message: 'Failed to fetch Autopsy findings.',
        })
    }
})
export default router
