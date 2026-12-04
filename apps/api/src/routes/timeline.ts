
import { Router } from 'express'
import prisma from '../lib/prisma.js'

const router = Router()
  function getFindingTimestamp(rawData: unknown, fallback: Date): Date {
    if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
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
    }

    return fallback
  }

  // GET timeline events for one investigation
  router.get('/:investigationId/timeline', async (req, res) => {
    try {
      const { investigationId } = req.params

      const investigation = await prisma.investigation.findUnique({
        where: { id: investigationId },
        select: {
          id: true,
          caseNumber: true,
          title: true,
          createdAt: true,
        },
      })

      if (!investigation) {
        res.status(404).json({
          success: false,
          message: 'Investigation not found',
        })
        return
      }

      const auditLogs = await prisma.auditLog.findMany({
        where: { investigationId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          action: true,
          details: true,
          createdAt: true,
        },
      })
      const autopsyFindings = await prisma.autopsyFinding.findMany({
        where: { investigationId },
        select: {
          id: true,
          sourceRecordId: true,
          sourceModule: true,
          artifactType: true,
          category: true,
          title: true,
          description: true,
          filePath: true,
          dataSource: true,
          eventTime: true,
          createdAt: true,
          rawData: true,
        },
      })
      const events = [
        {
          id: `investigation-${investigation.id}`,
          type: 'INVESTIGATION_CREATED',
          title: 'Investigation created',
          description: `${investigation.caseNumber}: ${investigation.title}`,
          timestamp: investigation.createdAt,
        },

        ...auditLogs.map((log) => {
          const details =
            typeof log.details === 'object' && log.details !== null
              ? log.details
              : null

          let description = 'Recorded investigation activity'
          let title = log.action.replaceAll('_', ' ').toLowerCase()

          if (log.action === 'EVIDENCE_PRIORITY_OVERRIDDEN' && details) {
            const evidenceName =
              'evidenceName' in details && typeof details.evidenceName === 'string'
                ? details.evidenceName
                : 'Unknown evidence'

            const previousPriority =
              'previousManualPriority' in details
                ? details.previousManualPriority
                : null

            const newPriority =
              'newManualPriority' in details
                ? details.newManualPriority
                : 'Unknown'

            const reason =
              'reason' in details && typeof details.reason === 'string'
                ? details.reason
                : 'No reason provided'

            title = `${evidenceName} — priority changed`

            description = `Priority changed from ${previousPriority ?? 'automatic'} to ${newPriority}. Reason: ${reason}`
          } else if (
            log.action === 'EVIDENCE_PRIORITY_OVERRIDE_REMOVED' &&
            details
          ) {
            const evidenceName =
              'evidenceName' in details && typeof details.evidenceName === 'string'
                ? details.evidenceName
                : 'Unknown evidence'

            const previousPriority =
              'previousManualPriority' in details
                ? details.previousManualPriority
                : 'Unknown'

            const restoredPriority =
              'restoredSuggestedPriority' in details
                ? details.restoredSuggestedPriority
                : 'Unknown'

            title = `${evidenceName} — priority override removed`

            description = `Manual priority ${previousPriority} was removed. Automatic suggested priority restored: ${restoredPriority}.`
          } else if (
            log.action === 'EVIDENCE_UPLOADED' &&
            details &&
            'evidenceName' in details &&
            typeof details.evidenceName === 'string'
          ) {
            title = `Evidence uploaded: ${details.evidenceName}`
            description = `File: ${details.evidenceName}`
          } else if (
            details &&
            'evidenceName' in details &&
            typeof details.evidenceName === 'string'
          ) {
            description = details.evidenceName
          } else if (
            details &&
            'evidenceId' in details &&
            typeof details.evidenceId === 'string'
          ) {
            description = `Evidence ID: ${details.evidenceId}`
          }

          return {
            id: `audit-${log.id}`,
            type: log.action,
            title,
            description,
            timestamp: log.createdAt,
            details: log.details,
          }
        }),

        ...autopsyFindings.map((finding) => ({
          id: `autopsy-finding-${finding.id}`,
          type: 'AUTOPSY_FINDING',
          title: finding.title,
          description:
            finding.description ||
            `${finding.artifactType || 'Artifact'} found in ${finding.sourceModule || 'Autopsy'}`,
          timestamp: getFindingTimestamp(
            finding.rawData,
            finding.eventTime ?? finding.createdAt
          ),
          details: {
            sourceRecordId: finding.sourceRecordId,
            sourceModule: finding.sourceModule,
            artifactType: finding.artifactType,
            category: finding.category,
            filePath: finding.filePath,
            dataSource: finding.dataSource,
            rawData: finding.rawData,
          },
        })),
      ]


      events.sort(
        (a, b) =>
          new Date(a.timestamp).getTime() -
          new Date(b.timestamp).getTime(),
      )

      res.json({
        success: true,
        data: {
          investigation,
          totalEvents: events.length,
          events,
        },
      })
    } catch (error) {
      console.error('Failed to retrieve investigation timeline:', error)

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve investigation timeline',
      })
    }
  })

  export default router
