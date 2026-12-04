
const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'

export type EvidencePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

export interface Evidence {
  id: string
  investigationId: string
  name: string
  description: string | null
  evidenceType: 'DISK_IMAGE' | 'DOCUMENT' | 'IMAGE' | 'VIDEO' | 'LOG' | 'OTHER'
  originalFilename: string | null
  storedFilename: string | null
  storagePath: string | null
  sha256: string | null
  fileSizeBytes: string | null
  mimeType: string | null
  importedAt: string
  verifiedAt: string | null
  integrityStatus: 'PENDING' | 'VERIFIED' | 'INTEGRITY_ISSUE'

  suggestedPriority: EvidencePriority
  suggestedPriorityReason: string | null
  manualPriority: EvidencePriority | null
  manualPriorityReason: string | null
}

export interface AuditLog {
  id: string
  investigationId: string | null
  action: string
  details: Record<string, unknown> | null
  createdAt: string
}
export interface TimelineEvent {
  id: string
  type: string
  title: string
  description: string
  timestamp: string
  details?: {
    sourceRecordId?: string | null
    sourceModule?: string | null
    artifactType?: string | null
    category?: string | null
    filePath?: string | null
    dataSource?: string | null
    rawData?: Record<string, unknown> | null
  }
}

export interface InvestigationTimeline {
  investigation: Investigation
  totalEvents: number
  events: TimelineEvent[]
}
export interface AutopsyImport {
  id: string
  investigationId: string
  originalFilename: string
  fileSha256: string | null
  importStatus: string
  totalRows: number
  importedRows: number
  skippedRows: number
  createdAt: string
  _count?: {
    findings: number
  }
}

export interface AutopsyFinding {
  id: string
  investigationId: string
  importId: string
  sourceRecordId: string | null
  sourceModule: string | null
  artifactType: string | null
  category: string | null
  title: string
  description: string | null
  filePath: string | null
  dataSource: string | null
  eventTime: string | null
  rawData: Record<string, unknown> | null
  createdAt: string
  autopsyImport?: {
    originalFilename: string
    createdAt: string
  }
}

export interface Investigation {
  id: string
  caseNumber: string
  title: string
  description: string | null
  status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED'
  examiner: string | null
  createdAt: string
  updatedAt: string
  evidence?: Evidence[]
  auditLogs?: AuditLog[]
}
export interface AiAssistantResponse {
  success: boolean
  investigationId: string
  answer: string
    exactForensicFacts: {
      occurrenceAssessment: string
    totalFindings: number
    uniqueFilePathCount: number
    uniqueKeywordCount: number
    uniqueFilePaths: string[]
    uniqueKeywords: string[]
    findings: {
      recordId: string
      sourceRecordId: string | null
      title: string | null
      filePath: string | null
      eventTime: string | null
      databaseCreatedAt: string
    }[]
    originalEventTimestampsAvailable: number
    databaseTimestampsAvailable: number
  }
  model: string
  context: {
    evidenceCount: number
    findingCount: number
    auditEventCount: number
  }
  disclaimer: string
}

interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

export async function getInvestigations(): Promise<Investigation[]> {
  const response = await fetch(`${API_BASE_URL}/investigations`)

  if (!response.ok) {
    throw new Error('Could not load investigations from the server.')
  }

  const result: ApiResponse<Investigation[]> = await response.json()

  if (!result.success) {
    throw new Error(result.message || 'Failed to load investigations.')
  }

  return result.data
}

export async function createInvestigation(data: {
  caseNumber: string
  title: string
  description?: string
  examiner?: string
}): Promise<Investigation> {
  const response = await fetch(`${API_BASE_URL}/investigations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Failed to create investigation.')
  }

  return result.data
}

export async function getInvestigationById(
  id: string,
): Promise<Investigation> {
  const response = await fetch(`${API_BASE_URL}/investigations/${id}`)
  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to load investigation details.',
    )
  }

  return result.data
}

export async function updateInvestigation(
  id: string,
  data: {
    title?: string
    description?: string | null
    examiner?: string | null
    status?: 'OPEN' | 'IN_PROGRESS' | 'CLOSED'
  },
): Promise<Investigation> {
  const response = await fetch(`${API_BASE_URL}/investigations/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to update investigation.',
    )
  }

  return result.data
}

export async function uploadEvidence(
  investigationId: string,
  data: {
    file: File
    name: string
    description: string
    evidenceType: Evidence['evidenceType']
  },
): Promise<Evidence> {
  const formData = new FormData()
  formData.append('file', data.file)
  formData.append('name', data.name)
  formData.append('description', data.description)
  formData.append('evidenceType', data.evidenceType)

  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/evidence`,
    {
      method: 'POST',
      body: formData,
    },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Failed to upload evidence.')
  }

  return result.data
}

export async function verifyEvidence(
  investigationId: string,
  evidenceId: string,
): Promise<{
  evidenceId: string
  originalHash: string
  calculatedHash: string
  verified: boolean
  verifiedAt: string | null
}> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/evidence/${evidenceId}/verify`,
    { method: 'POST' },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Evidence verification failed.')
  }

  return result.data
}
export async function getInvestigationTimeline(
  investigationId: string,
): Promise<InvestigationTimeline> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/timeline`,
  )

  const result: ApiResponse<InvestigationTimeline> =
    await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to load investigation timeline.',
    )
  }

  return result.data
}
export async function updateEvidencePriority(
  investigationId: string,
  evidenceId: string,
  data: {
    priority: EvidencePriority
    reason: string
  },
): Promise<Evidence> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/evidence/${evidenceId}/priority`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to update evidence priority.',
    )
  }

  return result.data
}

export async function removeEvidencePriorityOverride(
  investigationId: string,
  evidenceId: string,
): Promise<Evidence> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/evidence/${evidenceId}/priority`,
    {
      method: 'DELETE',
    },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to remove evidence priority override.',
    )
  }

  return result.data
}
export async function importAutopsyFindings(
  investigationId: string,
  file: File,
): Promise<AutopsyImport> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/autopsy-imports`,
    {
      method: 'POST',
      body: formData,
    },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Failed to import Autopsy findings.')
  }

  return result.import
}

export async function getAutopsyImports(
  investigationId: string,
): Promise<AutopsyImport[]> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/autopsy-imports`,
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Failed to load Autopsy imports.')
  }

  return result.imports
}

export async function getAutopsyFindings(
  investigationId: string,
): Promise<AutopsyFinding[]> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/autopsy-findings`,
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Failed to load Autopsy findings.')
  }

  return result.findings
}

export async function downloadInvestigationReport(
  investigationId: string,
  caseNumber: string,
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/report`,
  )

  if (!response.ok) {
    throw new Error('Could not generate the investigation report.')
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `ForenSight-Report-${caseNumber}.pdf`

  document.body.appendChild(link)
  link.click()
  link.remove()

  URL.revokeObjectURL(url)
}
export async function askAiAssistant(
  investigationId: string,
  question: string,
): Promise<AiAssistantResponse> {
  const response = await fetch(
    `${API_BASE_URL}/investigations/${investigationId}/ai-assistant`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ question }),
    },
  )

  const result = await response.json()

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Failed to get an AI response.',
    )
  }

  return result
}
