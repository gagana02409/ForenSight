
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'
import {
  getInvestigations,
  downloadInvestigationReport,
  askAiAssistant,
  createInvestigation,
  getInvestigationById,
  updateInvestigation,
  uploadEvidence,
  verifyEvidence,
  getInvestigationTimeline,
  updateEvidencePriority,
  removeEvidencePriorityOverride,
  importAutopsyFindings,
  getAutopsyImports,
  getAutopsyFindings,
} from './lib/api'
import type {
  Investigation,
  AiAssistantResponse,
  TimelineEvent,
  EvidencePriority,
  AutopsyImport,
  AutopsyFinding,
} from './lib/api'

type CaseItem = {
  id: string
  caseNumber: string
  name: string
  investigator: string
  status: string
  evidence: number
  updated: string
}

type EditableInvestigation = {
  title: string
  description: string
  examiner: string
  status: Investigation['status']
}

function mapInvestigation(item: Investigation): CaseItem {
  const statusMap: Record<Investigation['status'], string> = {
    OPEN: 'Open',
    IN_PROGRESS: 'In progress',
    CLOSED: 'Completed',
  }

  return {
    id: item.id,
    caseNumber: item.caseNumber,
    name: item.title,
    investigator: item.examiner || 'Unassigned',
    status: statusMap[item.status],
    evidence: 0,
    updated: new Date(item.updatedAt).toLocaleString(),
  }
}
function getTimelineEventStyle(type: string) {
  switch (type) {
    case 'INVESTIGATION_CREATED':
      return { icon: '▣', label: 'Investigation created', className: 'timeline-created' }

    case 'EVIDENCE_UPLOADED':
      return { icon: '↑', label: 'Evidence uploaded', className: 'timeline-upload' }

    case 'EVIDENCE_VERIFIED':
      return { icon: '✓', label: 'Integrity verified', className: 'timeline-verified' }

    case 'EVIDENCE_INTEGRITY_MISMATCH':
      return { icon: '!', label: 'Integrity mismatch', className: 'timeline-warning' }

    case 'EVIDENCE_VERIFICATION_FAILED':
      return { icon: '×', label: 'Verification failed', className: 'timeline-warning' }
    case 'EVIDENCE_PRIORITY_OVERRIDDEN':
      return {
        icon: '⚑',
        label: 'Evidence priority changed',
        className: 'timeline-priority',
      }

    case 'EVIDENCE_PRIORITY_OVERRIDE_REMOVED':
      return {
        icon: '↺',
        label: 'Priority override removed',
        className: 'timeline-priority',
      }
    case 'AUTOPSY_FINDING':
      return {
        icon: '⌕',
        label: 'Autopsy finding',
        className: 'timeline-created',
      }
    default:
      return { icon: '•', label: type.replaceAll('_', ' '), className: 'timeline-created' }
  }
}
function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [search, setSearch] = useState('')
  const [cases, setCases] = useState<CaseItem[]>([])
  const [priorityInvestigations, setPriorityInvestigations] =
    useState<Investigation[]>([])
  const [priorityLoading, setPriorityLoading] = useState(false)
  const [priorityError, setPriorityError] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [prioritySearch, setPrioritySearch] = useState('')
  const [prioritySort, setPrioritySort] = useState('PRIORITY')
  const [showNewCase, setShowNewCase] = useState(false)
  const [caseName, setCaseName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [selectedInvestigation, setSelectedInvestigation] =
    useState<Investigation | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState<EditableInvestigation>({
    title: '',
    description: '',
    examiner: '',
    status: 'OPEN',
  })
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const [evidenceName, setEvidenceName] = useState('')
  const [evidenceDescription, setEvidenceDescription] = useState('')
  const [evidenceType, setEvidenceType] = useState<
    'DISK_IMAGE' | 'DOCUMENT' | 'IMAGE' | 'VIDEO' | 'LOG' | 'OTHER'
  >('DOCUMENT')

  const [uploadingEvidence, setUploadingEvidence] = useState(false)
  const [verifyingEvidenceId, setVerifyingEvidenceId] = useState<string | null>(null)
  const [priorityFormEvidenceId, setPriorityFormEvidenceId] = useState<string | null>(null)

  const [priorityValue, setPriorityValue] =
    useState<EvidencePriority>('MEDIUM')

  const [priorityReason, setPriorityReason] = useState('')

  const [savingPriority, setSavingPriority] = useState(false)
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([])
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [timelineError, setTimelineError] = useState('')
  const [timelineInvestigationId, setTimelineInvestigationId] = useState('')
  const [timelineFilter, setTimelineFilter] = useState('ALL')
  const [expandedTimelineEvent, setExpandedTimelineEvent] = useState<string | null>(null)
  // Autopsy import state
  const [autopsyInvestigationId, setAutopsyInvestigationId] = useState('')
  const [autopsyFile, setAutopsyFile] = useState<File | null>(null)
  const [autopsyImports, setAutopsyImports] = useState<AutopsyImport[]>([])
  const [autopsyFindings, setAutopsyFindings] = useState<AutopsyFinding[]>([])
  const [autopsyLoading, setAutopsyLoading] = useState(false)
  const [autopsyUploading, setAutopsyUploading] = useState(false)
  const [autopsyError, setAutopsyError] = useState('')
  const [autopsySuccess, setAutopsySuccess] = useState('')
  const [autopsySearch, setAutopsySearch] = useState('')
  // Report generation state
  const [reportInvestigationId, setReportInvestigationId] = useState('')
  const [reportGenerating, setReportGenerating] = useState(false)
  const [reportError, setReportError] = useState('')
  const [reportSuccess, setReportSuccess] = useState('')
  // AI Assistant state
  const [aiInvestigationId, setAiInvestigationId] = useState('')
  const [aiQuestion, setAiQuestion] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [aiResponse, setAiResponse] =
    useState<AiAssistantResponse | null>(null)

  useEffect(() => {
    async function loadCases() {
      try {
        setError('')
        const investigations = await getInvestigations()
        setCases(investigations.map(mapInvestigation))
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load investigations.',
        )
      } finally {
        setLoading(false)
      }
    }

    loadCases()
  }, [])
  useEffect(() => {
    if (activePage !== 'Prioritization') return

    async function loadPriorityEvidence() {
      try {
        setPriorityLoading(true)
        setPriorityError('')

        const investigations = await getInvestigations()

        const detailedInvestigations = await Promise.all(
          investigations.map((item) => getInvestigationById(item.id)),
        )

        setPriorityInvestigations(detailedInvestigations)
      } catch (err) {
        setPriorityError(
          err instanceof Error
            ? err.message
            : 'Could not load prioritization data.',
        )
      } finally {
        setPriorityLoading(false)
      }
    }

    loadPriorityEvidence()
  }, [activePage])
  const allPriorityEvidence = priorityInvestigations.flatMap(
    (investigation) =>
      (investigation.evidence ?? []).map((evidence) => ({
        ...evidence,
        caseNumber: investigation.caseNumber,
        investigationTitle: investigation.title,
        effectivePriority:
          evidence.manualPriority ?? evidence.suggestedPriority,
      })),
  )
  const filteredPriorityEvidence = allPriorityEvidence.filter(
    (evidence) => {
      const matchesPriority =
        priorityFilter === 'ALL' ||
        evidence.effectivePriority === priorityFilter

      const searchText = [
        evidence.name,
        evidence.originalFilename ?? '',
        evidence.caseNumber,
        evidence.investigationTitle,
      ]
        .join(' ')
        .toLowerCase()

      const matchesSearch = searchText.includes(
        prioritySearch.toLowerCase().trim(),
      )

      return matchesPriority && matchesSearch
    },
  )
  const sortedPriorityEvidence = [...filteredPriorityEvidence].sort(
    (a, b) => {
      if (prioritySort === 'NEWEST') {
        return (
          new Date(b.importedAt).getTime() -
          new Date(a.importedAt).getTime()
        )
      }

      if (prioritySort === 'OLDEST') {
        return (
          new Date(a.importedAt).getTime() -
          new Date(b.importedAt).getTime()
        )
      }

      const priorityOrder = {
        CRITICAL: 4,
        HIGH: 3,
        MEDIUM: 2,
        LOW: 1,
      }

      return (
        priorityOrder[b.effectivePriority] -
        priorityOrder[a.effectivePriority]
      )
    },
  )
  const priorityCounts = {
    CRITICAL: allPriorityEvidence.filter(
      (item) => item.effectivePriority === 'CRITICAL',
    ).length,
    HIGH: allPriorityEvidence.filter(
      (item) => item.effectivePriority === 'HIGH',
    ).length,
    MEDIUM: allPriorityEvidence.filter(
      (item) => item.effectivePriority === 'MEDIUM',
    ).length,
    LOW: allPriorityEvidence.filter(
      (item) => item.effectivePriority === 'LOW',
    ).length,
  }
  const integrityCounts = {
    VERIFIED: allPriorityEvidence.filter(
      (item) => item.integrityStatus === 'VERIFIED'
    ).length,

    PENDING: allPriorityEvidence.filter(
      (item) => item.integrityStatus === 'PENDING'
    ).length,

    INTEGRITY_ISSUE: allPriorityEvidence.filter(
      (item) => item.integrityStatus === 'INTEGRITY_ISSUE'
    ).length,
  }
  const filteredCases = cases.filter((item) =>
    `${item.name} ${item.id} ${item.status}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  async function openInvestigation(id: string) {
    try {
      setDetailsLoading(true)
      setError('')
      setEditing(false)
      setSelectedInvestigation(null)

      const investigation = await getInvestigationById(id)
      setSelectedInvestigation(investigation)

      setEditForm({
        title: investigation.title,
        description: investigation.description || '',
        examiner: investigation.examiner || '',
        status: investigation.status,
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load investigation details.',
      )
    } finally {
      setDetailsLoading(false)
    }
  }
  async function loadTimeline(investigationId: string) {
    try {
      setTimelineLoading(true)
      setTimelineError('')
      setTimelineEvents([])

      const timeline = await getInvestigationTimeline(investigationId)

      setTimelineEvents(timeline.events)
    } catch (err) {
      setTimelineError(
        err instanceof Error
          ? err.message
          : 'Could not load the investigation timeline.',
      )
    } finally {
      setTimelineLoading(false)
    }
  }
  async function loadAutopsyData(investigationId: string) {
    try {
      setAutopsyLoading(true)
      setAutopsyError('')

      const [imports, findings] = await Promise.all([
        getAutopsyImports(investigationId),
        getAutopsyFindings(investigationId),
      ])

      setAutopsyImports(imports)
      setAutopsyFindings(findings)
    } catch (err) {
      setAutopsyError(
        err instanceof Error
          ? err.message
          : 'Could not load Autopsy findings.',
      )
    } finally {
      setAutopsyLoading(false)
    }
  }
  useEffect(() => {
    if (activePage !== 'Autopsy Import') return

    if (!autopsyInvestigationId && cases.length > 0) {
      setAutopsyInvestigationId(cases[0].id)
    }
  }, [activePage, cases, autopsyInvestigationId])
  useEffect(() => {
    if (activePage !== 'Reports') return

    if (!reportInvestigationId && cases.length > 0) {
      setReportInvestigationId(cases[0].id)
    }
  }, [activePage, cases, reportInvestigationId])

  useEffect(() => {
    if (activePage !== 'Autopsy Import' || !autopsyInvestigationId) {
      return
    }

    loadAutopsyData(autopsyInvestigationId)
  }, [activePage, autopsyInvestigationId])

  async function handleDownloadReport() {
    const selectedCase = cases.find(
      (item) => item.id === reportInvestigationId,
    )

    if (!selectedCase) {
      setReportError('Please select an investigation.')
      return
    }

    try {
      setReportGenerating(true)
      setReportError('')
      setReportSuccess('')

      await downloadInvestigationReport(
        selectedCase.id,
        selectedCase.caseNumber,
      )

      setReportSuccess('Investigation report downloaded successfully.')
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : 'Failed to generate the investigation report.',
      )
    } finally {
      setReportGenerating(false)
    }
  }
  async function handleAskAiAssistant() {
    if (!aiInvestigationId) {
      setAiError('Please select an investigation.')
      return
    }

    if (!aiQuestion.trim()) {
      setAiError('Please enter a question.')
      return
    }

    try {
      setAiLoading(true)
      setAiError('')
      setAiResponse(null)

      const result = await askAiAssistant(
        aiInvestigationId,
        aiQuestion.trim(),
      )

      setAiResponse(result)
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Failed to get an AI response.',
      )
    } finally {
      setAiLoading(false)
    }
  }

  async function saveInvestigation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedInvestigation) return

    try {
      setSaving(true)
      setError('')

      const updated = await updateInvestigation(
        selectedInvestigation.id,
        {
          title: editForm.title.trim(),
          description: editForm.description.trim() || null,
          examiner: editForm.examiner.trim() || null,
          status: editForm.status,
        },
      )

      setSelectedInvestigation(updated)

      setEditForm({
        title: updated.title,
        description: updated.description || '',
        examiner: updated.examiner || '',
        status: updated.status,
      })

      setCases((previous) =>
        previous.map((item) =>
          item.id === updated.id
            ? mapInvestigation(updated)
            : item,
        ),
      )

      setEditing(false)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save investigation changes.',
      )
    } finally {
      setSaving(false)
    }
  }
  async function handleEvidenceUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedInvestigation || !evidenceFile) {
      setError('Please select an evidence file.')
      return
    }

    try {
      setUploadingEvidence(true)
      setError('')

      await uploadEvidence(selectedInvestigation.id, {
        file: evidenceFile,
        name: evidenceName.trim(),
        description: evidenceDescription.trim(),
        evidenceType,
      })

      const refreshed = await getInvestigationById(selectedInvestigation.id)
      setSelectedInvestigation(refreshed)

      setEvidenceFile(null)
      setEvidenceName('')
      setEvidenceDescription('')

      const fileInput = document.getElementById('evidence-file') as HTMLInputElement | null
      if (fileInput) fileInput.value = ''
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence upload failed.')
    } finally {
      setUploadingEvidence(false)
    }
  }
  async function handleAutopsyImport(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!autopsyInvestigationId || !autopsyFile) {
      setAutopsyError('Select an investigation and CSV file.')
      return
    }

    try {
      setAutopsyUploading(true)
      setAutopsyError('')
      setAutopsySuccess('')

      const result = await importAutopsyFindings(
        autopsyInvestigationId,
        autopsyFile,
      )

      setAutopsySuccess(
        `Successfully imported ${result.importedRows} findings. ${result.skippedRows} duplicate rows skipped.`,
      )

      setAutopsyFile(null)

      const fileInput = document.getElementById(
        'autopsy-csv-file',
      ) as HTMLInputElement | null

      if (fileInput) fileInput.value = ''

      await loadAutopsyData(autopsyInvestigationId)
    } catch (err) {
      setAutopsyError(
        err instanceof Error
          ? err.message
          : 'Autopsy CSV import failed.',
      )
    } finally {
      setAutopsyUploading(false)
    }
  }

  async function handleVerifyEvidence(evidenceId: string) {
    if (!selectedInvestigation) return

    try {
      setVerifyingEvidenceId(evidenceId)
      setError('')

      const result = await verifyEvidence(selectedInvestigation.id, evidenceId)

      const refreshed = await getInvestigationById(selectedInvestigation.id)
      setSelectedInvestigation(refreshed)

      if (!result.verified) {
        setError('WARNING: The evidence hash does not match the original hash.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence verification failed.')
    } finally {
      setVerifyingEvidenceId(null)
    }
  }
  async function handleSaveEvidencePriority(evidenceId: string) {
    if (!selectedInvestigation) return

    if (priorityReason.trim().length < 5) {
      setError('Please provide a reason with at least 5 characters.')
      return
    }

    try {
      setSavingPriority(true)
      setError('')

      await updateEvidencePriority(
        selectedInvestigation.id,
        evidenceId,
        {
          priority: priorityValue,
          reason: priorityReason.trim(),
        },
      )

      const refreshed = await getInvestigationById(
        selectedInvestigation.id,
      )

      setSelectedInvestigation(refreshed)
      setPriorityFormEvidenceId(null)
      setPriorityReason('')
      setPriorityValue('MEDIUM')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not update evidence priority.',
      )
    } finally {
      setSavingPriority(false)
    }
  }
  async function handleRemoveEvidencePriority(evidenceId: string) {
    if (!selectedInvestigation) return

    try {
      setSavingPriority(true)
      setError('')

      await removeEvidencePriorityOverride(
        selectedInvestigation.id,
        evidenceId,
      )

      const refreshed = await getInvestigationById(
        selectedInvestigation.id,
      )

      setSelectedInvestigation(refreshed)
      setPriorityFormEvidenceId(null)
      setPriorityReason('')
      setPriorityValue('MEDIUM')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not remove the priority override.',
      )
    } finally {
      setSavingPriority(false)
    }
  }
  async function createCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!caseName.trim()) return

    try {
      setSaving(true)
      setError('')

      const caseNumber = `FS-${new Date().getFullYear()}-${Date.now()
        .toString()
        .slice(-6)}`

      const created = await createInvestigation({
        caseNumber,
        title: caseName.trim(),
        examiner: 'Current Investigator',
      })

      setCases((previous) => [
        mapInvestigation(created),
        ...previous,
      ])

      setCaseName('')
      setShowNewCase(false)
      setActivePage('Cases')
      await openInvestigation(created.id)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create the investigation.',
      )
    } finally {
      setSaving(false)
    }
  }

  const navigation = [
    { section: 'WORKSPACE', items: ['Overview', 'Cases', 'Evidence', 'Timeline'] },
    { section: 'ANALYSIS', items: ['Prioritization', 'Autopsy Import', 'AI Assistant', 'Reports'] },
    { section: 'SYSTEM', items: ['Audit Trail', 'Settings'] },
  ]

  const activeInvestigations = cases.filter(
    (item) => item.status !== 'Completed',
  ).length
  const filteredTimelineEvents = timelineEvents.filter(
    (event) =>
      timelineFilter === 'ALL' ||
      event.type === timelineFilter,
  )

  const groupedTimelineEvents = filteredTimelineEvents.reduce<
    Record<string, TimelineEvent[]>
  >((groups, event) => {
    const date = new Date(event.timestamp)

    const dateLabel = date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

    if (!groups[dateLabel]) {
      groups[dateLabel] = []
    }

    groups[dateLabel].push(event)

    return groups
  }, {})

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">F</div>
          <div>
            <div className="brand-name">ForenSight</div>
            <div className="brand-caption">DIGITAL FORENSICS</div>
          </div>
        </div>

        <div className="workspace-label">INVESTIGATION WORKSPACE</div>

        {navigation.map((group) => (
          <div className="nav-group" key={group.section}>
            <div className="nav-heading">{group.section}</div>
            {group.items.map((item) => (
              <button
                key={item}
                className={`nav-item ${activePage === item ? 'active' : ''}`}
                onClick={() => {
                  setActivePage(item)
                  setSelectedInvestigation(null)
                  setEditing(false)
                  setError('')
                }}
              >
                <span className="nav-icon">
                  {item === 'Overview' ? '◫' :
                    item === 'Cases' ? '▣' :
                      item === 'Evidence' ? '◇' :
                        item === 'Timeline' ? '◷' :
                          item === 'Prioritization' ? '⌁' :
                            item === 'Autopsy Import' ? '⇧' :
                              item === 'AI Assistant' ? '✳' :
                                item === 'Reports' ? '▤' :
                                  item === 'Audit Trail' ? '≡' : '⚙'}
                </span>
                {item}
                {item === 'Cases' && <span className="nav-count">{cases.length}</span>}
              </button>
            ))}
          </div>
        ))}

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />
            <div>
              <div className="status-title">Local workspace</div>
              <div className="status-subtitle">API connected</div>
            </div>
          </div>
          <div className="profile">
            <div className="avatar">FS</div>
            <div className="profile-info">
              <strong>Investigator</strong>
              <span>Forensic analyst</span>
            </div>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> {selectedInvestigation ? 'Investigation details' : activePage}
          </div>
          <div className="topbar-right">
            <span className="environment"><span className="status-dot" /> LOCAL ENVIRONMENT</span>
            <button className="icon-button" title="Notifications">♧</button>
            <div className="top-avatar">FS</div>
          </div>
        </header>

        <div className="page-content">
          {error && (
            <div className="error-message">
              <strong>Error:</strong> {error}
            </div>
          )}

          {detailsLoading && (
            <div className="details-panel">Loading investigation details...</div>
          )}

          {selectedInvestigation && !detailsLoading ? (
            <>
              <div className="welcome-row">
                <div>
                  <div className="eyebrow"><span className="eyebrow-line" /> INVESTIGATION WORKSPACE</div>
                  <h1>Investigation details</h1>
                  <p className="page-description">
                    {selectedInvestigation.caseNumber}
                  </p>
                </div>
                <button
                  className="back-button"
                  onClick={() => {
                    setSelectedInvestigation(null)
                    setEditing(false)
                    setError('')
                  }}
                >
                  ← Back to investigations
                </button>
              </div>

              <section className="details-panel">
                <div className="details-header">
                  <div>
                    <h2>{selectedInvestigation.title}</h2>
                    <p>Case number: {selectedInvestigation.caseNumber}</p>
                  </div>
                  <span className={`status-badge ${selectedInvestigation.status === 'OPEN' ? 'open' :
                    selectedInvestigation.status === 'IN_PROGRESS' ? 'in-progress' :
                      'completed'
                    }`}>
                    {selectedInvestigation.status.replace('_', ' ')}
                  </span>
                </div>

                {!editing ? (
                  <>
                    <div className="details-grid">
                      <div className="detail-item">
                        <div className="detail-label">INVESTIGATION TITLE</div>
                        <div className="detail-value">{selectedInvestigation.title}</div>
                      </div>

                      <div className="detail-item">
                        <div className="detail-label">EXAMINER</div>
                        <div className="detail-value">{selectedInvestigation.examiner || 'Unassigned'}</div>
                      </div>

                      <div className="detail-item">
                        <div className="detail-label">STATUS</div>
                        <div className="detail-value">{selectedInvestigation.status.replace('_', ' ')}</div>
                      </div>

                      <div className="detail-item">
                        <div className="detail-label">CREATED</div>
                        <div className="detail-value">{new Date(selectedInvestigation.createdAt).toLocaleString()}</div>
                      </div>

                      <div className="detail-item">
                        <div className="detail-label">LAST UPDATED</div>
                        <div className="detail-value">{new Date(selectedInvestigation.updatedAt).toLocaleString()}</div>
                      </div>

                      <div className="detail-item details-description">
                        <div className="detail-label">DESCRIPTION</div>
                        <div className="detail-value">{selectedInvestigation.description || 'No description provided.'}</div>
                      </div>
                    </div>

                    <div className="details-actions">
                      <button className="primary-button" onClick={() => setEditing(true)}>
                        Edit investigation
                      </button>
                    </div>
                  </>
                ) : (
                  <form className="details-form" onSubmit={saveInvestigation}>
                    <label htmlFor="edit-title">Investigation title</label>
                    <input
                      id="edit-title"
                      value={editForm.title}
                      onChange={(event) => setEditForm({ ...editForm, title: event.target.value })}
                      required
                      maxLength={200}
                      disabled={saving}
                    />

                    <label htmlFor="edit-description">Description</label>
                    <textarea
                      id="edit-description"
                      value={editForm.description}
                      onChange={(event) => setEditForm({ ...editForm, description: event.target.value })}
                      maxLength={5000}
                      disabled={saving}
                      placeholder="Describe the purpose and scope of this investigation..."
                    />

                    <label htmlFor="edit-examiner">Examiner</label>
                    <input
                      id="edit-examiner"
                      value={editForm.examiner}
                      onChange={(event) => setEditForm({ ...editForm, examiner: event.target.value })}
                      maxLength={120}
                      disabled={saving}
                    />

                    <label htmlFor="edit-status">Investigation status</label>
                    <select
                      id="edit-status"
                      value={editForm.status}
                      onChange={(event) => setEditForm({
                        ...editForm,
                        status: event.target.value as Investigation['status'],
                      })}
                      disabled={saving}
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="CLOSED">Closed</option>
                    </select>

                    <div className="details-actions">
                      <button type="button" className="secondary-button" onClick={() => {
                        setEditing(false)
                        setError('')
                        setEditForm({
                          title: selectedInvestigation.title,
                          description: selectedInvestigation.description || '',
                          examiner: selectedInvestigation.examiner || '',
                          status: selectedInvestigation.status,
                        })
                      }} disabled={saving}>
                        Cancel
                      </button>
                      <button type="submit" className="primary-button" disabled={saving}>
                        {saving ? 'Saving...' : 'Save changes'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Evidence management */}
              <section className="details-panel evidence-section">
                <div className="details-header">
                  <div>
                    <h2>Evidence management</h2>
                    <p>Upload, review, and verify investigation evidence.</p>
                  </div>
                  <span className="status-badge open">
                    {(selectedInvestigation.evidence || []).length} FILES
                  </span>
                </div>

                <form className="details-form" onSubmit={handleEvidenceUpload}>
                  <h3>Upload new evidence</h3>

                  <label htmlFor="evidence-name">Evidence name</label>
                  <input
                    id="evidence-name"
                    value={evidenceName}
                    onChange={(event) => setEvidenceName(event.target.value)}
                    placeholder="e.g. Audit Test File"
                    maxLength={200}
                    required
                    disabled={uploadingEvidence}
                  />

                  <label htmlFor="evidence-description">Description</label>
                  <textarea
                    id="evidence-description"
                    value={evidenceDescription}
                    onChange={(event) => setEvidenceDescription(event.target.value)}
                    placeholder="Describe this evidence..."
                    maxLength={5000}
                    disabled={uploadingEvidence}
                  />

                  <label htmlFor="evidence-type">Evidence type</label>
                  <select
                    id="evidence-type"
                    value={evidenceType}
                    onChange={(event) => setEvidenceType(
                      event.target.value as typeof evidenceType
                    )}
                    disabled={uploadingEvidence}
                  >
                    <option value="DISK_IMAGE">Disk image</option>
                    <option value="DOCUMENT">Document</option>
                    <option value="IMAGE">Image</option>
                    <option value="VIDEO">Video</option>
                    <option value="LOG">Log</option>
                    <option value="OTHER">Other</option>
                  </select>

                  <label htmlFor="evidence-file">Select file (maximum 100 MB)</label>
                  <input
                    id="evidence-file"
                    type="file"
                    required
                    disabled={uploadingEvidence}
                    onChange={(event) =>
                      setEvidenceFile(event.target.files?.[0] || null)
                    }
                  />

                  <div className="details-actions">
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={uploadingEvidence || !evidenceFile}
                    >
                      {uploadingEvidence ? 'Uploading...' : 'Upload evidence'}
                    </button>
                  </div>
                </form>

                <div className="evidence-list">
                  <h3>Uploaded evidence</h3>

                  {(selectedInvestigation.evidence || []).length === 0 ? (
                    <p className="empty-state">No evidence uploaded to this investigation yet.</p>
                  ) : (
                    (selectedInvestigation.evidence || []).map((item) => (
                      <div className="detail-item evidence-card" key={item.id}>
                        <h3>{item.name}</h3>
                        <p>{item.description || 'No description provided.'}</p>
                        <div className="priority-section">
                          <div className="detail-label">EVIDENCE PRIORITY</div>

                          <div className="detail-value">
                            <strong>
                              {item.manualPriority || item.suggestedPriority}
                            </strong>

                            {item.manualPriority && (
                              <span> (Manually overridden)</span>
                            )}
                          </div>

                          <p>
                            {item.manualPriority
                              ? item.manualPriorityReason
                              : item.suggestedPriorityReason}
                          </p>

                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              setPriorityFormEvidenceId(item.id)
                              setPriorityValue(
                                item.manualPriority || item.suggestedPriority,
                              )
                              setPriorityReason(item.manualPriorityReason || '')
                            }}
                          >
                            Change priority
                          </button>

                          {item.manualPriority && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={savingPriority}
                              onClick={() => handleRemoveEvidencePriority(item.id)}
                            >
                              Remove override
                            </button>
                          )}

                          {priorityFormEvidenceId === item.id && (
                            <div className="priority-form">
                              <label>Priority level</label>

                              <select
                                value={priorityValue}
                                onChange={(event) =>
                                  setPriorityValue(event.target.value as EvidencePriority)
                                }
                              >
                                <option value="CRITICAL">Critical</option>
                                <option value="HIGH">High</option>
                                <option value="MEDIUM">Medium</option>
                                <option value="LOW">Low</option>
                              </select>

                              <label>Reason for changing priority</label>

                              <textarea
                                value={priorityReason}
                                onChange={(event) => setPriorityReason(event.target.value)}
                                placeholder="Explain why this evidence needs this priority..."
                                rows={3}
                              />

                              <button
                                type="button"
                                className="primary-button"
                                disabled={savingPriority}
                                onClick={() => handleSaveEvidencePriority(item.id)}
                              >
                                {savingPriority ? 'Saving...' : 'Save priority'}
                              </button>

                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => {
                                  setPriorityFormEvidenceId(null)
                                  setPriorityReason('')
                                  setPriorityValue('MEDIUM')
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="detail-label">FILE</div>
                        <div className="detail-value">
                          {item.originalFilename || 'Unknown filename'}
                        </div>

                        <div className="detail-label">TYPE</div>
                        <div className="detail-value">{item.evidenceType}</div>

                        <div className="detail-label">SHA-256</div>
                        <div className="detail-value hash-value">
                          {item.sha256 || 'Hash unavailable'}
                        </div>

                        <div className="detail-label">IMPORTED</div>
                        <div className="detail-value">
                          {new Date(item.importedAt).toLocaleString()}
                        </div>

                        <div className="detail-label">INTEGRITY STATUS</div>
                        <div className="detail-value">
                          {item.verifiedAt
                            ? `Verified on ${new Date(item.verifiedAt).toLocaleString()}`
                            : 'Not yet verified'}
                        </div>

                        <button
                          type="button"
                          className="secondary-button"
                          disabled={verifyingEvidenceId === item.id}
                          onClick={() => handleVerifyEvidence(item.id)}
                        >
                          {verifyingEvidenceId === item.id
                            ? 'Verifying...'
                            : 'Verify integrity'}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="evidence-list">
                  <h3>Investigation audit history</h3>

                  {(selectedInvestigation.auditLogs || []).length === 0 ? (
                    <p className="empty-state">No audit events recorded.</p>
                  ) : (
                    (selectedInvestigation.auditLogs || []).map((log) => (
                      <div className="detail-item" key={log.id}>
                        <div className="detail-value">{log.action}</div>
                        <div className="detail-label">
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                        <pre className="audit-details">
                          {JSON.stringify(log.details, null, 2)}
                        </pre>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          ) : !detailsLoading ? (
            <>
              <div className="welcome-row">
                <div>
                  <div className="eyebrow"><span className="eyebrow-line" /> DIGITAL FORENSICS PLATFORM</div>
                  <h1>{activePage === 'Overview' ? 'Investigation overview' : activePage}</h1>
                  <p className="page-description">
                    {activePage === 'Overview'
                      ? 'Your cases, evidence, and investigation activity in one workspace.'
                      : `Manage and review your forensic ${activePage.toLowerCase()} workspace.`}
                  </p>
                </div>
                <button className="primary-button" onClick={() => setShowNewCase(true)}>
                  <span>＋</span> New investigation
                </button>
              </div>
              {activePage === 'Autopsy Import' && (
                <section className="details-panel autopsy-panel">
                  <div className="details-header">
                    <div>
                      <h2>Autopsy Findings Import</h2>
                      <p>
                        Import CSV findings exported from Autopsy into an investigation.
                      </p>
                    </div>
                    <span className="status-badge open">
                      CSV IMPORT
                    </span>
                  </div>

                  <form
                    className="details-form"
                    onSubmit={handleAutopsyImport}
                  >
                    <h3>Import findings</h3>

                    <label htmlFor="autopsy-investigation">
                      Select investigation
                    </label>

                    <select
                      id="autopsy-investigation"
                      value={autopsyInvestigationId}
                      onChange={(event) => {
                        setAutopsyInvestigationId(event.target.value)
                        setAutopsySuccess('')
                        setAutopsyError('')
                      }}
                      required
                      disabled={autopsyUploading}
                    >
                      <option value="">Choose an investigation</option>
                      {cases.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="autopsy-csv-file">
                      Select Autopsy CSV file (maximum 25 MB)
                    </label>

                    <input
                      id="autopsy-csv-file"
                      type="file"
                      accept=".csv,text/csv"
                      required
                      disabled={autopsyUploading}
                      onChange={(event) =>
                        setAutopsyFile(event.target.files?.[0] || null)
                      }
                    />

                    {autopsyFile && (
                      <p className="page-description">
                        Selected: {autopsyFile.name}
                      </p>
                    )}

                    <div className="details-actions">
                      <button
                        type="submit"
                        className="primary-button"
                        disabled={
                          autopsyUploading ||
                          !autopsyFile ||
                          !autopsyInvestigationId
                        }
                      >
                        {autopsyUploading
                          ? 'Importing findings...'
                          : 'Import Autopsy findings'}
                      </button>
                    </div>
                  </form>

                  {autopsyError && (
                    <div className="error-message">
                      {autopsyError}
                    </div>
                  )}

                  {autopsySuccess && (
                    <div className="notice">
                      <span className="notice-icon">✓</span>
                      <div>{autopsySuccess}</div>
                    </div>
                  )}

                  <div className="evidence-list">
                    <div className="details-header">
                      <div>
                        <h2>Import history</h2>
                        <p>Previous CSV imports for this investigation.</p>
                      </div>
                      <span className="status-badge open">
                        {autopsyImports.length} IMPORTS
                      </span>
                    </div>

                    {autopsyLoading ? (
                      <p className="empty-state">
                        Loading Autopsy import history...
                      </p>
                    ) : autopsyImports.length === 0 ? (
                      <p className="empty-state">
                        No Autopsy CSV imports found for this investigation.
                      </p>
                    ) : (
                      <div className="priority-evidence-list">
                        {autopsyImports.map((item) => (
                          <div className="priority-evidence-card" key={item.id}>
                            <h4>{item.originalFilename}</h4>
                            <div className="priority-evidence-details">
                              <span>Total rows: {item.totalRows}</span>
                              <span>Imported: {item.importedRows}</span>
                              <span>Skipped: {item.skippedRows}</span>
                              <span>
                                Imported: {new Date(item.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="priority-reason">
                              SHA-256: {item.fileSha256 || 'Unavailable'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="evidence-list">
                    <div className="details-header">
                      <div>
                        <h2>Imported findings</h2>
                        <p>
                          Browse the forensic artifacts imported from Autopsy.
                        </p>
                      </div>
                      <span className="status-badge open">
                        {autopsyFindings.length} FINDINGS
                      </span>
                    </div>

                    <input
                      type="text"
                      placeholder="Search findings, categories or file paths..."
                      value={autopsySearch}
                      onChange={(event) => setAutopsySearch(event.target.value)}
                    />

                    {autopsyLoading ? (
                      <p className="empty-state">
                        Loading imported findings...
                      </p>
                    ) : (
                      <div className="priority-evidence-list">
                        {autopsyFindings
                          .filter((finding) =>
                            [
                              finding.title,
                              finding.category || '',
                              finding.artifactType || '',
                              finding.filePath || '',
                              finding.description || '',
                              finding.dataSource || '',
                            ]
                              .join(' ')
                              .toLowerCase()
                              .includes(autopsySearch.toLowerCase().trim()),
                          )
                          .map((finding) => (
                            <div
                              className="priority-evidence-card"
                              key={finding.id}
                            >
                              <div className="priority-evidence-header">
                                <div>
                                  <h4>{finding.title}</h4>
                                  <p>
                                    {finding.category || 'Unclassified'}
                                  </p>
                                </div>
                                <span className="status-badge open">
                                  {finding.artifactType || 'FINDING'}
                                </span>
                              </div>

                              <div className="priority-evidence-details">
                                {finding.sourceModule && (
                                  <span>
                                    Module: {finding.sourceModule}
                                  </span>
                                )}
                                {finding.dataSource && (
                                  <span>
                                    Data source: {finding.dataSource}
                                  </span>
                                )}
                                {finding.eventTime && (
                                  <span>
                                    Event time: {new Date(finding.eventTime).toLocaleString()}
                                  </span>
                                )}
                              </div>

                              {finding.filePath && (
                                <p className="priority-reason">
                                  File path: {finding.filePath}
                                </p>
                              )}

                              {finding.description && (
                                <p className="priority-reason">
                                  {finding.description}
                                </p>
                              )}
                            </div>
                          ))}

                        {autopsyFindings.filter((finding) =>
                          [
                            finding.title,
                            finding.category || '',
                            finding.artifactType || '',
                            finding.filePath || '',
                            finding.description || '',
                            finding.dataSource || '',
                          ]
                            .join(' ')
                            .toLowerCase()
                            .includes(autopsySearch.toLowerCase().trim()),
                        ).length === 0 && (
                            <p className="empty-state">
                              No findings match your search.
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {activePage === 'Reports' && (
                <section className="details-panel">
                  <div className="details-header">
                    <div>
                      <h2>Investigation Reports</h2>
                      <p>
                        Generate and download a PDF report containing
                        investigation details, evidence, Autopsy findings,
                        and audit history.
                      </p>
                    </div>
                  </div>

                  <div className="evidence-list">
                    <label htmlFor="report-investigation">
                      Select investigation
                    </label>

                    <select
                      id="report-investigation"
                      value={reportInvestigationId}
                      onChange={(event) => {
                        setReportInvestigationId(event.target.value)
                        setReportError('')
                        setReportSuccess('')
                      }}
                      disabled={reportGenerating}
                    >
                      <option value="">Choose an investigation</option>
                      {cases.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.caseNumber} — {item.name}
                        </option>
                      ))}
                    </select>

                    {reportError && (
                      <div className="error-message">
                        {reportError}
                      </div>
                    )}

                    {reportSuccess && (
                      <div className="notice">
                        <span className="notice-icon">✓</span>
                        <div>{reportSuccess}</div>
                      </div>
                    )}

                    <div className="details-actions">
                      <button
                        type="button"
                        className="primary-button"
                        onClick={handleDownloadReport}
                        disabled={
                          reportGenerating ||
                          !reportInvestigationId
                        }
                      >
                        {reportGenerating
                          ? 'Generating PDF...'
                          : 'Download PDF Report'}
                      </button>
                    </div>
                  </div>
                </section>
              )}
              {activePage === 'AI Assistant' && (
                <section className="details-panel">
                  <div className="details-header">
                    <div>
                      <h2>AI Forensic Assistant</h2>
                      <p>
                        Ask questions about the recorded investigation data.
                      </p>
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Select investigation</label>
                    <select
                      value={aiInvestigationId}
                      onChange={(event) => {
                        setAiInvestigationId(event.target.value)
                        setAiResponse(null)
                        setAiError('')
                      }}
                    >
                      <option value="">Choose an investigation</option>
                      {cases.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.caseNumber} — {item.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Ask a forensic question</label>
                    <textarea
                      rows={4}
                      value={aiQuestion}
                      onChange={(event) =>
                        setAiQuestion(event.target.value)
                      }
                      placeholder="Example: Summarize the Autopsy findings recorded for this investigation."
                    />
                  </div>

                  {aiError && (
                    <div className="error-message">{aiError}</div>
                  )}

                  <button
                    type="button"
                    className="primary-button"
                    onClick={handleAskAiAssistant}
                    disabled={aiLoading || !aiInvestigationId}
                  >
                    {aiLoading ? 'Analyzing investigation...' : 'Ask AI Assistant'}
                  </button>

                  {aiResponse && (
                    <>
                      <div className="ai-facts">
                        <h3>Verified Database Facts</h3>

                        <p>
                          Total findings:{' '}
                          {aiResponse.exactForensicFacts.totalFindings}
                        </p>
                        <p>
                          Unique file paths:{' '}
                          {aiResponse.exactForensicFacts.uniqueFilePathCount}
                        </p>
                        <p>
                          Unique keywords:{' '}
                          {aiResponse.exactForensicFacts.uniqueKeywordCount}
                        </p>

                        <h4>Finding Details</h4>

                        {aiResponse.exactForensicFacts.findings.map(
                          (finding, index) => (
                            <div key={finding.recordId}>
                              <strong>Finding {index + 1}</strong>
                              <p>Record ID: {finding.recordId}</p>
                              <p>Title: {finding.title || 'Not available'}</p>
                              <p>
                                File path: {finding.filePath || 'Not available'}
                              </p>
                              <p>
                                Original event time:{' '}
                                {finding.eventTime || 'Unavailable'}
                              </p>
                              <p>
                                Database timestamp:{' '}
                                {finding.databaseCreatedAt}
                              </p>
                            </div>
                          ),
                        )}
                        <h4>Occurrence Assessment</h4>
                        <p>
                          {aiResponse.exactForensicFacts.occurrenceAssessment}
                        </p>
                        <p>
                          These facts are calculated directly from ForenSight
                          database records. They are separate from AI-generated
                          interpretations.
                        </p>
                      </div>
                      <div className="ai-response">
                        <h3>AI Analysis</h3>
                        <p style={{ whiteSpace: 'pre-wrap' }}>
                          {aiResponse.answer}
                        </p>

                        <div className="ai-context">
                          <strong>Records analyzed</strong>
                          <p>Evidence: {aiResponse.context.evidenceCount}</p>
                          <p>Autopsy findings: {aiResponse.context.findingCount}</p>
                          <p>Audit events: {aiResponse.context.auditEventCount}</p>
                          <p>Model: {aiResponse.model}</p>
                        </div>

                        <p className="notice">
                          {aiResponse.disclaimer}
                        </p>
                      </div>
                    </>
                  )}
                </section>
              )}

              {activePage === 'Timeline' && (
                <section className="details-panel timeline-panel">
                  <div className="details-header">
                    <div>
                      <h2>Investigation timeline</h2>
                      <p>Review important events in chronological order.</p>
                    </div>
                    <span className="status-badge open">
                      {timelineEvents.length} EVENTS
                    </span>
                  </div>

                  <div className="timeline-controls">
                    <label htmlFor="timeline-investigation">
                      Select investigation
                    </label>

                    <select
                      id="timeline-investigation"
                      value={timelineInvestigationId}
                      onChange={(event) => {
                        const id = event.target.value
                        setTimelineInvestigationId(id)

                        if (id) {
                          loadTimeline(id)
                        } else {
                          setTimelineEvents([])
                        }
                      }}
                    >
                      <option value="">Choose an investigation</option>
                      {cases.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="timeline-filter">Filter events</label>
                    <select
                      id="timeline-filter"
                      value={timelineFilter}
                      onChange={(event) => setTimelineFilter(event.target.value)}
                    >
                      <option value="ALL">All events</option>
                      <option value="INVESTIGATION_CREATED">Investigation created</option>
                      <option value="EVIDENCE_UPLOADED">Evidence uploaded</option>
                      <option value="EVIDENCE_VERIFIED">Integrity verified</option>
                      <option value="EVIDENCE_INTEGRITY_MISMATCH">Integrity mismatch</option>
                      <option value="EVIDENCE_VERIFICATION_FAILED">Verification failed</option>
                      <option value="EVIDENCE_PRIORITY_OVERRIDDEN">
                        Evidence priority changed
                      </option>

                      <option value="EVIDENCE_PRIORITY_OVERRIDE_REMOVED">
                        Priority override removed
                      </option>
                      <option value="AUTOPSY_FINDING">
                        Autopsy findings
                      </option>
                    </select>
                  </div>

                  {timelineError && (
                    <div className="error-message">{timelineError}</div>
                  )}

                  {timelineLoading && (
                    <p className="empty-state">Loading timeline events...</p>
                  )}

                  {!timelineLoading && !timelineInvestigationId && (
                    <p className="empty-state">
                      Select an investigation to view its timeline.
                    </p>
                  )}

                  {!timelineLoading && timelineInvestigationId && (
                    <div className="timeline-list">
                      {Object.entries(groupedTimelineEvents).map(([date, events]) => (
                        <div className="timeline-date-group" key={date}>
                          <h3 className="timeline-date-heading">{date}</h3>

                          {events.map((event) => {
                            const style = getTimelineEventStyle(event.type)

                            return (
                              <div
                                className={`timeline-event ${style.className}`}
                                key={event.id}
                              >
                                <div className="timeline-marker">
                                  {style.icon}
                                </div>

                                <div className="timeline-event-content">
                                  <button
                                    type="button"
                                    className="timeline-event-toggle"
                                    onClick={() =>
                                      setExpandedTimelineEvent(
                                        expandedTimelineEvent === event.id
                                          ? null
                                          : event.id
                                      )
                                    }
                                  >
                                    <span>
                                      <strong>{style.label}</strong>
                                      <small>{event.title}</small>
                                    </span>

                                    <span>
                                      {new Date(event.timestamp).toLocaleString()}
                                      {' '}
                                      {expandedTimelineEvent === event.id ? '−' : '+'}
                                    </span>
                                  </button>

                                  {expandedTimelineEvent === event.id && (
                                    <div className="timeline-event-details">
                                      <p>{event.description}</p>

                                      <span>Event type: {event.type}</span>

                                      {event.type === 'AUTOPSY_FINDING' && event.details && (
                                        <div className="autopsy-timeline-details">
                                          <h4>Autopsy Metadata</h4>

                                          <p>
                                            <strong>Source record ID:</strong>{' '}
                                            {event.details.sourceRecordId || 'Not available'}
                                          </p>

                                          <p>
                                            <strong>Source module:</strong>{' '}
                                            {event.details.sourceModule || 'Not available'}
                                          </p>

                                          <p>
                                            <strong>Artifact type:</strong>{' '}
                                            {event.details.artifactType || 'Not available'}
                                          </p>

                                          <p>
                                            <strong>Category:</strong>{' '}
                                            {event.details.category || 'Not available'}
                                          </p>

                                          <p>
                                            <strong>File path:</strong>{' '}
                                            {event.details.filePath || 'Not available'}
                                          </p>

                                          <p>
                                            <strong>Data source:</strong>{' '}
                                            {event.details.dataSource || 'Not available'}
                                          </p>

                                          {event.details.rawData && (
                                            <>
                                              <h4>Original Autopsy CSV Data</h4>

                                              {Object.entries(event.details.rawData).map(([key, value]) => (
                                                <p key={key}>
                                                  <strong>{key}:</strong> {String(value ?? 'Not available')}
                                                </p>
                                              ))}
                                            </>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      ))}

                      {filteredTimelineEvents.length === 0 && (
                        <p className="empty-state">
                          No events match this filter.
                        </p>
                      )}
                    </div>
                  )}

                </section>
              )}

              {activePage === 'Prioritization' && (
                <section className="prioritization-page">
                  <div className="page-heading">
                    <div>
                      <h2>Evidence Prioritization</h2>
                      <p>
                        Review evidence ranked by its current suggested or manually
                        assigned priority.
                      </p>
                    </div>
                  </div>

                  {priorityLoading && (
                    <p className="empty-state">Loading evidence priorities...</p>
                  )}

                  {priorityError && (
                    <p className="error-message">{priorityError}</p>
                  )}

                  {!priorityLoading && !priorityError && (
                    <>
                      <div className="priority-summary">
                        {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map(
                          (priority) => (
                            <button
                              type="button"
                              key={priority}
                              className={`priority-summary-card priority-${priority.toLowerCase()}`}
                              onClick={() => setPriorityFilter(priority)}
                            >
                              <span>{priority}</span>
                              <strong>{priorityCounts[priority]}</strong>
                              <small>Evidence items</small>
                            </button>
                          ),
                        )}
                      </div>
                      <div className="integrity-summary">
                        <div className="integrity-summary-card integrity-summary-verified">
                          <span>VERIFIED EVIDENCE</span>
                          <strong>{integrityCounts.VERIFIED}</strong>
                          <small>Integrity checks passed</small>
                        </div>

                        <div className="integrity-summary-card integrity-summary-pending">
                          <span>PENDING VERIFICATION</span>
                          <strong>{integrityCounts.PENDING}</strong>
                          <small>Awaiting integrity checks</small>
                        </div>

                        <div className="integrity-summary-card integrity-summary-issues">
                          <span>INTEGRITY ISSUES</span>
                          <strong>{integrityCounts.INTEGRITY_ISSUE}</strong>
                          <small>Require investigation</small>
                        </div>
                      </div>
                      <div className="priority-toolbar">
                        <h3>Prioritized evidence</h3>

                        <div className="priority-controls">
                          <input
                            type="text"
                            placeholder="Search evidence, filename or case..."
                            value={prioritySearch}
                            onChange={(event) => setPrioritySearch(event.target.value)}
                          />

                          <select
                            value={priorityFilter}
                            onChange={(event) => setPriorityFilter(event.target.value)}
                          >
                            <option value="ALL">All priorities</option>
                            <option value="CRITICAL">Critical</option>
                            <option value="HIGH">High</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="LOW">Low</option>
                          </select>
                          <select
                            value={prioritySort}
                            onChange={(event) => setPrioritySort(event.target.value)}
                          >
                            <option value="PRIORITY">Highest priority first</option>
                            <option value="NEWEST">Newest first</option>
                            <option value="OLDEST">Oldest first</option>
                          </select>
                        </div>
                      </div>

                      {filteredPriorityEvidence.length === 0 ? (
                        <p className="empty-state">
                          No evidence found for this priority.
                        </p>
                      ) : (
                        <div className="priority-evidence-list">
                          {sortedPriorityEvidence.map((item) => (
                            <div className="priority-evidence-card" key={item.id}>
                              <div className="priority-evidence-header">
                                <div>
                                  <h4>{item.name}</h4>
                                  <p>
                                    {item.caseNumber} · {item.investigationTitle}
                                  </p>
                                </div>

                                <span
                                  className={`priority-badge priority-${item.effectivePriority.toLowerCase()}`}
                                >
                                  {item.effectivePriority}
                                </span>
                              </div>
                              <div className="priority-evidence-details">
                                <span>
                                  Type: {item.evidenceType.replaceAll('_', ' ')}
                                </span>

                                <span
                                  className={`integrity-badge integrity-${item.integrityStatus.toLowerCase()}`}
                                >
                                  Integrity: {item.integrityStatus.replaceAll('_', ' ')}
                                </span>
                                {item.integrityStatus === 'INTEGRITY_ISSUE' && (
                                  <span className="integrity-warning">
                                    Integrity check failed — review this evidence before relying on it.
                                  </span>
                                )}

                                <span>
                                  Priority source: {item.manualPriority ? 'Manual override' : 'Suggested'}
                                </span>

                                {item.manualPriority && (
                                  <span className="manual-override-indicator">
                                    MANUALLY OVERRIDDEN
                                  </span>
                                )}
                              </div>

                              <p className="priority-reason">
                                {item.manualPriority
                                  ? item.manualPriorityReason
                                  : item.suggestedPriorityReason || 'No priority reason available.'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {activePage !== 'Timeline' &&
                activePage !== 'Prioritization' &&
                activePage !== 'Autopsy Import' &&
                activePage !== 'AI Assistant' &&
                activePage !== 'Reports' && (
                  <>
                    <div className="notice">
                      <span className="notice-icon">i</span>
                      <div>
                        <strong>Development workspace</strong>
                        <span> Investigations are loaded from PostgreSQL. Evidence analysis and importing are not implemented yet.</span>
                      </div>
                    </div>

                    <section className="metrics-grid">
                      <div className="metric-card">
                        <div className="metric-top"><span>ACTIVE INVESTIGATIONS</span><span className="metric-icon purple">▣</span></div>
                        <div className="metric-value">{loading ? '—' : activeInvestigations.toString().padStart(2, '0')}</div>
                        <div className="metric-bottom"><span className="metric-dot purple-bg" /> Open cases in workspace</div>
                      </div>
                      <div className="metric-card">
                        <div className="metric-top"><span>IMPORTED ARTIFACTS</span><span className="metric-icon blue">◇</span></div>
                        <div className="metric-value">00</div>
                        <div className="metric-bottom">Evidence importing not implemented</div>
                      </div>
                      <div className="metric-card">
                        <div className="metric-top"><span>PRIORITY FLAGS</span><span className="metric-icon amber">⌁</span></div>
                        <div className="metric-value">00</div>
                        <div className="metric-bottom">Analysis feature not implemented</div>
                      </div>
                      <div className="metric-card">
                        <div className="metric-top"><span>REPORTS GENERATED</span><span className="metric-icon green">▤</span></div>
                        <div className="metric-value">00</div>
                        <div className="metric-bottom">Report generation not implemented</div>
                      </div>
                    </section>

                    <section className="content-grid">
                      <div className="panel cases-panel">
                        <div className="panel-heading">
                          <div>
                            <h2>Recent investigations</h2>
                            <p>Review and access your investigation workspaces.</p>
                          </div>
                          <button className="text-button" onClick={() => setActivePage('Cases')}>View all <span>↗</span></button>
                        </div>

                        <div className="table-toolbar">
                          <div className="search-box">
                            <span>⌕</span>
                            <input
                              value={search}
                              onChange={(event) => setSearch(event.target.value)}
                              placeholder="Search investigations..."
                              aria-label="Search investigations"
                            />
                          </div>
                          <span className="table-count">{filteredCases.length} cases</span>
                        </div>

                        <div className="table-scroll">
                          <table>
                            <thead>
                              <tr>
                                <th>CASE / INVESTIGATION</th>
                                <th>STATUS</th>
                                <th>ARTIFACTS</th>
                                <th>LAST UPDATED</th>
                              </tr>
                            </thead>
                            <tbody>
                              {loading && (
                                <tr>
                                  <td colSpan={4} className="empty-state">Loading investigations...</td>
                                </tr>
                              )}

                              {!loading && filteredCases.map((item) => (
                                <tr
                                  key={item.id}
                                  onClick={() => openInvestigation(item.id)}
                                  style={{ cursor: 'pointer' }}
                                  title="Open investigation details"
                                >
                                  <td>
                                    <div className="case-name">{item.name}</div>
                                    <div className="case-id">{item.id}</div>
                                  </td>
                                  <td><span className={`status-badge ${item.status.toLowerCase().replace(' ', '-')}`}>{item.status}</span></td>
                                  <td className="artifact-number">{item.evidence.toString().padStart(2, '0')}</td>
                                  <td className="updated-cell">{item.updated}</td>
                                </tr>
                              ))}

                              {!loading && filteredCases.length === 0 && (
                                <tr><td colSpan={4} className="empty-state">No investigations found. Create your first investigation.</td></tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                        <div className="panel-footer">
                          {loading
                            ? 'Connecting to database...'
                            : `Showing ${cases.length} database investigation(s)`}
                          <span>•</span> PostgreSQL
                        </div>
                      </div>

                      <div className="right-column">
                        <div className="panel quick-panel">
                          <div className="panel-heading">
                            <div><h2>Analysis tools</h2><p>Investigation workflow</p></div>
                          </div>
                          {[
                            { icon: '◇', title: 'Evidence integrity', detail: 'Hash and verify imported files', page: 'Evidence', color: 'blue' },
                            { icon: '◷', title: 'Artifact timeline', detail: 'Explore chronological events', page: 'Timeline', color: 'purple' },
                            { icon: '✳', title: 'AI forensic assistant', detail: 'Ask questions about case data', page: 'AI Assistant', color: 'green' },
                            { icon: '▤', title: 'Report generator', detail: 'Prepare structured case reports', page: 'Reports', color: 'amber' },
                          ].map((tool) => (
                            <button className="tool-row" key={tool.title} onClick={() => setActivePage(tool.page)}>
                              <span className={`tool-icon ${tool.color}`}>{tool.icon}</span>
                              <span className="tool-copy"><strong>{tool.title}</strong><small>{tool.detail}</small></span>
                              <span className="tool-arrow">↗</span>
                            </button>
                          ))}
                        </div>

                        <div className="panel integrity-panel">
                          <div className="integrity-top"><span className="integrity-symbol">⌑</span><span className="integrity-label">INTEGRITY MONITOR</span></div>
                          <h3>Evidence integrity matters.</h3>
                          <p>Verify file hashes and record each integrity check before relying on imported evidence.</p>
                          <button className="secondary-button" onClick={() => setActivePage('Evidence')}>Review evidence <span>→</span></button>
                        </div>
                      </div>
                    </section>

                    <footer className="page-footer">
                      <span>FORENSIGHT <span className="footer-separator">/</span> DEVELOPMENT BUILD</span>
                      <span>Built for transparent, evidence-grounded investigations.</span>
                    </footer>
                  </>
                )}
            </>
          ) : null}
        </div>
      </main>

      {showNewCase && (
        <div className="modal-backdrop" onClick={() => !saving && setShowNewCase(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div><h2>New investigation</h2><p>Create an investigation in your database.</p></div>
              <button className="close-button" onClick={() => !saving && setShowNewCase(false)}>×</button>
            </div>
            <form onSubmit={createCase}>
              <label htmlFor="case-name">Investigation name</label>
              <input
                id="case-name"
                value={caseName}
                onChange={(event) => setCaseName(event.target.value)}
                placeholder="e.g. Endpoint incident review"
                required
                autoFocus
                disabled={saving}
              />
              <div className="modal-note">
                This investigation will be saved to PostgreSQL.
              </div>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setShowNewCase(false)} disabled={saving}>Cancel</button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? 'Saving...' : 'Create investigation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
