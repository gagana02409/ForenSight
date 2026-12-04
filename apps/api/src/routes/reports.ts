
import { Router } from 'express'
import PDFDocument from 'pdfkit'
import prisma from '../lib/prisma.js'

const router = Router()
function getFindingTimestamp(rawData: unknown): Date | null {
    if (
        !rawData ||
        typeof rawData !== 'object' ||
        Array.isArray(rawData)
    ) {
        return null
    }

    const data = rawData as Record<string, unknown>

    const timestampFields = [
        'Modified Time',
        'Date Created',
        'Created Time',
        'Timestamp',
        'Date',
        'Access Time',
        'Change Time',
    ]

    for (const field of timestampFields) {
        const value = data[field]

        if (typeof value !== 'string' || !value.trim()) {
            continue
        }

        const istMatch = value.trim().match(
            /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})\s+IST$/i
        )

        const parsedDate = istMatch
            ? new Date(
                `${istMatch[1]}-${istMatch[2]}-${istMatch[3]}T${istMatch[4]}:${istMatch[5]}:${istMatch[6]}+05:30`
            )
            : new Date(value)

        if (!Number.isNaN(parsedDate.getTime())) {
            return parsedDate
        }
    }

    return null
}

router.get('/:investigationId/report', async (req, res) => {
    try {
        const investigationId = req.params.investigationId

        const investigation = await prisma.investigation.findUnique({
            where: { id: investigationId },
            include: {
                evidence: true,
                autopsyFindings: true,
                auditLogs: {
                    orderBy: { createdAt: 'asc' },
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

        const doc = new PDFDocument({
            size: 'A4',
            margin: 50,
            bufferPages: true,
            info: {
                Title: `ForenSight Report - ${investigation.caseNumber}`,
                Author: investigation.examiner || 'ForenSight',
            },
        })

        const filename = `ForenSight-Report-${investigation.caseNumber}.pdf`

        res.setHeader('Content-Type', 'application/pdf')
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${filename}"`
        )

        doc.pipe(res)

        const addHeading = (text: string) => {
            doc.moveDown()
            doc.font('Helvetica-Bold').fontSize(15).text(text)
            doc.moveDown(0.4)
            doc.font('Helvetica').fontSize(10)
        }

        const addField = (label: string, value: unknown) => {
            doc.font('Helvetica-Bold').text(`${label}: `, { continued: true })
            doc.font('Helvetica').text(String(value ?? 'Not available'))
        }

        // Cover and investigation details
        doc.font('Helvetica-Bold')
            .fontSize(24)
            .text('FORENSIGHT', { align: 'center' })

        doc.fontSize(13)
            .text('Digital Forensic Investigation Report', { align: 'center' })

        doc.moveDown(2)
        addHeading('1. Investigation Details')

        addField('Case number', investigation.caseNumber)
        addField('Title', investigation.title)
        addField('Description', investigation.description)
        addField('Examiner', investigation.examiner)
        addField('Status', investigation.status)
        addField('Created', investigation.createdAt.toISOString())

        // Evidence inventory
        addHeading('2. Evidence Inventory')

        doc.text(`Total evidence items: ${investigation.evidence.length}`)
        doc.moveDown(0.5)

        if (investigation.evidence.length === 0) {
            doc.text('No evidence items recorded.')
        }

        for (const item of investigation.evidence) {
            if (doc.y > 700) doc.addPage()

            doc.font('Helvetica-Bold').text(item.name)
            doc.font('Helvetica')
            addField('Type', item.evidenceType)
            addField('SHA-256', item.sha256)
            addField('File size (bytes)', item.fileSizeBytes)
            addField('Integrity status', item.integrityStatus)
            addField('Suggested priority', item.suggestedPriority)
            addField('Manual priority', item.manualPriority)
            addField('Priority reason', item.manualPriorityReason || item.suggestedPriorityReason)
            addField('Imported at', item.importedAt?.toISOString())
            doc.moveDown(0.7)
        }

        // Autopsy findings
        addHeading('3. Autopsy Findings')

        doc.text(`Total findings: ${investigation.autopsyFindings.length}`)
        doc.moveDown(0.5)

        if (investigation.autopsyFindings.length === 0) {
            doc.text('No Autopsy findings imported.')
        }

        for (const finding of investigation.autopsyFindings) {
            if (doc.y > 680) doc.addPage()

            doc.font('Helvetica-Bold').text(finding.title)
            doc.font('Helvetica')
            addField('Category', finding.category)
            addField('Artifact type', finding.artifactType)
            addField('Source module', finding.sourceModule)
            addField('Data source', finding.dataSource)
            addField('File path', finding.filePath)
            const findingTimestamp = getFindingTimestamp(finding.rawData)

            addField(
                'Event time',
                findingTimestamp
                    ? findingTimestamp.toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                    })
                    : finding.eventTime?.toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                    }) || 'Not available'
            )
            addField('Description', finding.description)
            doc.moveDown(0.7)
        }

        // Audit trail
        addHeading('4. Audit Trail')

        doc.text(`Total audit events: ${investigation.auditLogs.length}`)
        doc.moveDown(0.5)

        if (investigation.auditLogs.length === 0) {
            doc.text('No audit events recorded.')
        }

        for (const log of investigation.auditLogs) {
            if (doc.y > 690) doc.addPage()

            doc.font('Helvetica-Bold').text(log.action)
            doc.font('Helvetica')
            addField('Timestamp', log.createdAt.toISOString())
            addField('Details', JSON.stringify(log.details))
            doc.moveDown(0.5)
        }

        // Footer and page numbers
        const range = doc.bufferedPageRange()

        for (let i = range.start; i < range.start + range.count; i++) {
            doc.switchToPage(i)
            doc.fontSize(8)
                .fillColor('gray')
                .text(
                    `ForenSight | ${investigation.caseNumber} | Page ${i + 1} of ${range.count}`,
                    50,
                    770,
                    { width: 495, align: 'center' }
                )
        }

        doc.end()
    } catch (error) {
        console.error('Report generation failed:', error)

        if (!res.headersSent) {
            res.status(500).json({
                success: false,
                message: 'Failed to generate investigation report',
            })
        } else {
            res.end()
        }
    }
})

export default router
