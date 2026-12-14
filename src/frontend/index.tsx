import { useCallback, useEffect, useRef, useState } from 'react'
import { events, makeInvoke } from '@forge/bridge'
import ForgeReconciler, {
  Modal, ModalHeader, ModalTitle, ModalBody, ModalFooter, Button, DynamicTable, Frame, Heading, Inline, Label, LoadingButton, SectionMessage, Select, Stack, Strong, Text, TextArea, Textfield,
} from '@forge/react'
import type { LockReply, OpenReply, PreviewResolver, ReviewReply } from '../index'
import type { ChoiceInput } from '../jira/capture'
import type {
  Choice, ChoiceResult, Decision, Incomplete, PreviewRow, Selection, Stale, Unavailable,
} from '../preview/types'
import type { ObservationView, VerificationView } from '../verification/record'
import { previewRows, toPreviewView } from './preview-view'
import { statusEvents } from './status-frame/events'

type Failure = Incomplete | Stale | Unavailable
type ReadyReview = Extract<ReviewReply, { state: 'ready' }>
type BoardLabels = readonly [string, string]
type Draft = { firstBoard: string; secondBoard: string; activeSprint: string; destinationSprint: string }
type ChoiceState = Omit<Extract<ChoiceResult, { state: 'ready' }>, 'state'> & {
  pending: boolean
  failure?: Failure
}
type CaptureReply =
  | { action: 'review'; reply: ReviewReply }
  | { action: 'lock'; reply: LockReply; review: ReadyReview }
  | { action: 'open'; reply: OpenReply; verificationFailure?: true }
type CaptureAction = CaptureReply['action']
type Capture = CaptureReply | { action: CaptureAction; reply?: undefined; failure?: Unavailable }

const emptyDraft: Draft = { firstBoard: '', secondBoard: '', activeSprint: '', destinationSprint: '' }
const emptyChoices: ChoiceState = { boards: [], activeSprints: [], futureSprints: [], pending: false }
const requestFailed: Unavailable = { state: 'unavailable', reason: 'request-failed' }
const loadingChoices = 'Loading Jira choices…'
const actionMessage: Record<CaptureAction, string> = {
  review: 'Reviewing Jira inputs…',
  lock: 'Checking Jira inputs and locking the preview…',
  open: 'Checking current Jira access to the saved preview…',
}
const invoke = makeInvoke<PreviewResolver>()

function choiceInput(draft: Draft): ChoiceInput {
  const { firstBoard, secondBoard, activeSprint } = draft
  if (!firstBoard || !secondBoard || firstBoard === secondBoard) return {}
  return { boardIds: [firstBoard, secondBoard], ...(activeSprint ? { activeSprintId: activeSprint } : {}) }
}

function sameSelection(first: Selection, second: Selection): boolean {
  return first.activeSprintId === second.activeSprintId && first.destinationSprintId === second.destinationSprintId &&
    first.boardIds[0] === second.boardIds[0] && first.boardIds[1] === second.boardIds[1]
}

function choiceLabel({ id, label }: Choice): string {
  return label + ' (ID ' + id + ')'
}

function comparisonBoardLabels(labels: BoardLabels, [first, second]: Selection['boardIds']): BoardLabels {
  return [choiceLabel({ id: first, label: labels[0] }), choiceLabel({ id: second, label: labels[1] })]
}

function ChoiceSelect({ name, label, choices, value, onChange }: {
  name: string
  label: string
  choices: readonly Choice[]
  value: string
  onChange: (value: string) => void
}) {
  const options = choices.map(choice => ({ value: choice.id, label: choiceLabel(choice) }))
  return (
    <Stack space="space.050">
      <Label labelFor={name}>{label}</Label>
      <Select
        name={name}
        inputId={name}
        options={options}
        value={options.find(option => option.value === value) ?? null}
        isClearable
        isDisabled={options.length === 0}
        onChange={option => onChange(option?.value ?? '')}
      />
    </Stack>
  )
}

function incompleteMessage(reasons: readonly string[]): string {
  if (reasons.includes('invalid-completion-evidence')) {
    return 'Check that each completed issue ID and the report reference belong to this Jira close.'
  }
  if (reasons.includes('verification-sprint-open')) return 'Jira has yet to confirm closure. Reopen the saved preview after it closes.'
  if (reasons.includes('verification-issue-limit')) return 'The visible source sprint exceeds the 200-issue verification limit.'
  if (reasons.includes('verification-configuration-changed')) {
    return 'The Jira board filter or columns changed. Review the original board setup before relying on verification.'
  }
  if (reasons.includes('unresolved-issues')) {
    return 'Check board membership, issue types, subtasks and status mappings in Jira. Review again before locking.'
  }
  if (reasons.includes('issue-limit')) return 'A comparison can review up to 200 visible issues. Choose a smaller sprint.'
  if (reasons.includes('page-limit') || reasons.includes('snapshot-size-limit')) {
    return 'The comparison exceeded a Jira read or preview storage limit. Try a smaller sprint.'
  }
  if (reasons.includes('route-denied') || reasons.includes('board-scope-unverified')) {
    return 'Required Jira data could not be verified. Check access to both boards, their filters, and the sprint, then try again.'
  }
  if (reasons.includes('destination-unverified') || reasons.includes('fixture-membership-mismatch')) {
    return 'The app could not verify the board and sprint inputs for this destination. Check the Jira inputs and refresh the choices.'
  }
  return 'Required Jira data could not be verified. Check the board and sprint inputs, then try again.'
}

function failureNotice(result: Failure, verification: boolean) {
  if (result.state === 'unavailable') {
    const accessCopy = verification
      ? 'Check your Jira access and reopen the saved preview.'
      : 'Check your Jira access and confirm that the saved preview belongs to your account if you are opening one.'
    const requestCopy = verification ? 'Could not check Jira outcomes. Try again.' : 'The request failed. Try again.'
    return { title: 'Unavailable', appearance: 'error', copy: result.reason === 'access' ? accessCopy : requestCopy } as const
  }
  if (result.state === 'stale') {
    const copy = verification
      ? 'Reopen the saved preview to check its current Jira state.'
      : result.reason === 'sprint-closed'
        ? 'The sprint has closed. Open a previously saved preview to start verification.'
        : 'Jira inputs changed. Review the current comparison before locking a new preview.'
    return { title: 'Stale preview', appearance: 'warning', copy } as const
  }
  return { title: 'Incomplete', appearance: 'warning', copy: incompleteMessage(result.reasons) } as const
}

function CaptureFailure({ result, verification = false }: { result: Failure; verification?: boolean }) {
  const { title, appearance, copy } = failureNotice(result, verification)
  return (
    <SectionMessage title={title} appearance={appearance}>
      <Text>{copy}</Text>
    </SectionMessage>
  )
}

function failureAnnouncement(result: Failure, verification = false): string {
  if (result.state === 'incomplete') {
    if (result.reasons.includes('page-failed')) return 'Incomplete. A Jira page could not be read. Try again.'
    if (result.reasons.includes('mapping-mismatch')) return 'Incomplete. The boards have different status mappings. Choose boards with matching mappings.'
    if (result.reasons.includes('membership-unverified')) return 'Incomplete. Jira issue membership could not be verified for both boards. Check the board filters and access.'
  }
  const { title, copy } = failureNotice(result, verification)
  return `${title}. ${copy}`
}

function captureAnnouncement(choices: ChoiceState, capture?: Capture): string {
  if (!capture) {
    if (choices.pending) return loadingChoices
    return choices.failure ? failureAnnouncement(choices.failure) : ''
  }

  const { action, reply } = capture
  const prefix = action === 'lock' ? 'Preview was not locked. ' : ''
  if (!reply) return capture.failure ? prefix + failureAnnouncement(capture.failure) : actionMessage[action]
  switch (reply.state) {
    case 'ready': return 'Ready to lock.'
    case 'locked': return 'Preview locked.'
    case 'fresh': return 'Saved preview is current.'
    case 'closed': return 'Saved preview opened. Jira confirms the sprint is closed.'
    default: return prefix + failureAnnouncement(reply, action === 'open' && capture.verificationFailure)
  }
}

function StatusAnnouncement({ message }: { message: string }) {
  const latest = useRef('')
  const ready = useRef(false)

  useEffect(() => {
    latest.current = message
    if (ready.current) void events.emit(statusEvents.update, message).catch(() => {})
  }, [message])

  useEffect(() => {
    let active = true
    const subscription = events.on(statusEvents.ready, async () => {
      if (!active) return
      ready.current = true
      await events.emit(statusEvents.update, latest.current).catch(() => {})
    })
    void subscription.then(() => {
      if (active && !ready.current) return events.emit(statusEvents.probe)
    }).catch(() => {})
    return () => {
      active = false
      ready.current = false
      void subscription.then(listener => listener.unsubscribe()).catch(() => {})
    }
  }, [])

  return <Frame resource="status-frame" height="1px" />
}

const outcomes: Record<Decision['outcome'], string> = {
  destination: 'Move to destination sprint',
  backlog: 'Return to backlog',
  complete: 'Stay completed',
  unresolved: 'Unresolved',
}

const reasons: Record<Decision['reason'], string> = {
  'member-earlier-column': 'Status is in an earlier board column.',
  'off-board-unfinished': 'Unfinished work falls outside the board filter.',
  'member-final-column': 'Status is in the board’s final column.',
  'off-board-final-column': 'The final-column status is outside the board filter.',
  'unmapped-status': 'This board has no column mapping for the status.',
  'unsupported-issue': 'The issue type or subtask evidence is outside preview support.',
}

function DecisionCell({ decision }: { decision: Decision }) {
  return (
    <Stack space="space.050">
      <Text><Strong>{outcomes[decision.outcome]}</Strong></Text>
      <Text>{decision.member ? 'On board' : 'Outside board'} · {
        decision.reason === 'off-board-unfinished' && decision.outcome === 'unresolved'
          ? 'The board filter alone cannot tell whether this issue will move to the backlog or the destination sprint.'
          : reasons[decision.reason]}</Text>
    </Stack>
  )
}

function ComparisonTable({ caption, rows, boardLabels }: {
  caption: string
  rows: readonly PreviewRow[]
  boardLabels: BoardLabels
}) {
  return (
    <DynamicTable
      caption={caption}
      rowsPerPage={20}
      head={{ cells: [
        { key: 'issue', content: 'Issue' },
        { key: 'status', content: 'Observed Jira status' },
        { key: 'first-board', content: boardLabels[0] + ' expected outcome' },
        { key: 'second-board', content: boardLabels[1] + ' expected outcome' },
      ] }}
      rows={rows.map(({ issue, decisions }) => ({
        key: issue.id,
        cells: [
          { key: issue.key, content: issue.key },
          { key: issue.statusId, content: issue.statusName },
          { content: <DecisionCell decision={decisions[0]} /> },
          { content: <DecisionCell decision={decisions[1]} /> },
        ],
      }))}
      emptyView={<Text>No issue rows to display.</Text>}
    />
  )
}

function Comparison({ view, boardLabels, partial = false }: {
  view: ReturnType<typeof previewRows>
  boardLabels: BoardLabels
  partial?: boolean
}) {
  return (
    <Stack space="space.200">
      {view.changedRows.length > 0
        ? <ComparisonTable caption="Issues with different outcomes" rows={view.changedRows} boardLabels={boardLabels} />
        : !partial && <Text>No visible issue changes destination.</Text>}
      <ComparisonTable
        caption={partial ? 'All validated rows' : 'All visible issues'}
        rows={view.allRows}
        boardLabels={boardLabels}
      />
    </Stack>
  )
}

const verificationOutcomes: Record<Decision['outcome'], string> = {
  destination: 'Destination sprint',
  backlog: 'Backlog',
  complete: 'Completed',
  unresolved: 'Unresolved',
}

const verificationMessages = {
  pending: { title: 'Pending', appearance: 'information', copy: 'Jira evidence is incomplete or still changing. Recheck outcomes when more evidence is available.' },
  match: { title: 'Match', appearance: 'success', copy: 'The observed outcomes match the saved prediction.' },
  mismatch: { title: 'Mismatch', appearance: 'warning', copy: 'Settled Jira observations differ from the saved prediction. Review the differences below.' },
} as const

const observationTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC',
})

type OpenedPreview = Extract<OpenReply, { id: string }>

function VerificationObservation({ observation, rows, boardId, boardLabel, previous = false }: {
  observation: ObservationView
  rows: readonly PreviewRow[]
  boardId: string
  boardLabel: string
  previous?: boolean
}) {
  const { result, observed, observedAt, references, verificationId } = observation
  const date = new Date(observedAt)
  const when = Number.isNaN(date.getTime()) ? 'Observation time unavailable' : observationTime.format(date) + ' UTC'
  const { title, appearance, copy } = verificationMessages[result.state]
  const outcomeById = new Map(observed.map(({ issueId, outcome }) => [issueId, outcome]))
  const changed = new Set(result.changed.map(({ issueId }) => issueId))
  const missing = new Set(result.missingIds)
  const keys = new Map(rows.map(({ issue }) => [issue.id, issue.key]))
  const ordered = result.state === 'mismatch'
    ? [...rows.filter(({ issue }) => changed.has(issue.id)), ...rows.filter(({ issue }) => !changed.has(issue.id))]
    : rows
  const displayRows = previous ? ordered.filter(({ issue }) => changed.has(issue.id) || missing.has(issue.id)) : ordered
  const unexpected = result.state === 'mismatch' ? result.unexpectedIds : []
  const tableRows = displayRows.map(({ issue, decisions }) => {
    const expected = decisions.find(decision => decision.boardId === boardId)?.outcome ?? 'unresolved'
    const actual = outcomeById.get(issue.id)
    return {
      key: issue.id,
      cells: [
        { content: issue.key },
        { content: verificationOutcomes[expected] },
        { content: actual ? verificationOutcomes[actual] : 'Pending' },
      ],
    }
  })
  for (const id of unexpected) {
    const actual = outcomeById.get(id)
    tableRows.push({
      key: id,
      cells: [{ content: keys.get(id) ?? id }, { content: 'Outside saved prediction' },
        { content: actual ? verificationOutcomes[actual] : 'Pending' }],
    })
  }

  const caption = previous ? 'Expected and observed outcomes from the previous mismatch' : 'Expected and observed outcomes'
  return (
    <Stack space="space.200">
      <SectionMessage title={previous ? 'Previous mismatch' : title} appearance={appearance}>
        <Text>{copy}</Text>
        <Text>Jira closing board · {boardLabel}</Text>
        <Text>Observed at · {when}</Text>
        <Text>Verification ID · {verificationId}</Text>
      </SectionMessage>
      {references.length > 0 && <Stack space="space.050">
        <Text><Strong>Evidence sources</Strong></Text>
        {references.map((reference, index) => {
          const reportLabel = 'Operator-confirmed Jira completed-work report'
          const separator = reportLabel + ' · '
          return reference.startsWith(separator)
            ? <Stack key={index} space="space.050"><Text>{reportLabel}</Text><Text>{reference.slice(separator.length)}</Text></Stack>
            : <Text key={index}>{reference}</Text>
        })}
      </Stack>}
      {result.state === 'mismatch' && result.missingIds.length > 0 &&
        <Text>Missing from settled evidence · {result.missingIds.map(id => keys.get(id) ?? id).join(', ')}</Text>}
      {unexpected.length > 0 && <Text>Unexpected in settled evidence · {unexpected.join(', ')}</Text>}
      <DynamicTable
        caption={caption}
        label={caption}
        head={{ cells: [
          { key: 'issue', content: 'Issue' },
          { key: 'expected', content: 'Expected outcome' },
          { key: 'observed', content: 'Observed outcome' },
        ] }}
        rows={tableRows}
        rowsPerPage={20}
        emptyView={<Text>No issues were recorded for this comparison.</Text>}
      />
    </Stack>
  )
}

function ClosedVerification({ preview, onAccessFailure, onStatus }: {
  preview: OpenedPreview
  onAccessFailure: (failure: Failure) => void
  onStatus: (message: string) => void
}) {
  const [boardId, setBoardId] = useState('')
  const [verification, setVerification] = useState<readonly VerificationView[]>(
    'verification' in preview ? preview.verification ?? [] : [],
  )
  const [showReport, setShowReport] = useState(false)
  const [ids, setIds] = useState('')
  const [reference, setReference] = useState('')
  const [failure, setFailure] = useState<Failure>()
  const [pending, setPending] = useState(false)
  const request = useRef<symbol | null>(null)
  useEffect(() => () => { request.current = null }, [])

  const boards = preview.selection.boardIds.map((id, index) => ({ id, label: preview.boardLabels[index] }))
  const selected = boards.find(board => board.id === boardId)
  const boardLabel = selected ? choiceLabel(selected) : ''
  const saved = verification.find(item => item.boardId === boardId)
  const message = saved && verificationMessages[saved.latest.result.state]
  const announcement = pending ? 'Checking Jira outcomes…'
    : failure ? failureAnnouncement(failure, true)
    : message ? `Verification ${message.title}. ${message.copy}` : ''
  useEffect(() => { onStatus(announcement) }, [announcement, onStatus])
  useEffect(() => () => { onStatus('') }, [onStatus])
  const previous = saved?.settledMismatch
  const issueIds = ids.trim().split(/[,\s]+/).filter(Boolean)
  const invalidIds = issueIds.length === 0 || issueIds.length > 200 ||
    issueIds.some(id => !/^[1-9][0-9]{0,18}$/.test(id)) || new Set(issueIds).size !== issueIds.length
  const invalidReference = !reference.trim() || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(reference.trim())
  const invalidReport = showReport && (invalidIds || invalidReference)

  async function verify() {
    if (request.current || !boardId || invalidReport) return
    const current = Symbol()
    request.current = current
    setFailure(undefined)
    setPending(true)
    try {
      const result = await invoke('recordVerification', {
        previewId: preview.id, boardId,
        ...(showReport ? { completedEvidence: { issueIds, reference: reference.trim() } } : {}),
      })
      if (request.current !== current) return
      if (!('verificationId' in result)) {
        if (result.state === 'stale' || (result.state === 'unavailable' && result.reason === 'access')) onAccessFailure(result)
        else setFailure(result)
        return
      }

      const reopened = await invoke('open', { id: preview.id })
      if (request.current !== current) return
      if (reopened.state === 'closed' && reopened.id === preview.id) {
        const observed = reopened.verification?.find(item => item.boardId === boardId)
        if (observed?.latest.verificationId === result.verificationId && reopened.verification) {
          setVerification(reopened.verification)
        } else {
          setFailure(requestFailed)
        }
      } else if (reopened.state === 'unavailable' && reopened.reason === 'request-failed') {
        setFailure(reopened)
      } else if (reopened.state === 'unavailable' || reopened.state === 'stale' || reopened.state === 'incomplete') {
        onAccessFailure(reopened)
      } else {
        onAccessFailure(requestFailed)
      }
    } catch {
      if (request.current === current) setFailure(requestFailed)
    } finally {
      if (request.current === current) {
        request.current = null
        setPending(false)
      }
    }
  }

  return (
    <Stack space="space.200">
      <Heading as="h3">Verify closed sprint</Heading>
      <ChoiceSelect name="verification-board" label="Jira closing board" value={boardId}
        choices={boards}
        onChange={value => {
          request.current = null
          setPending(false)
          setBoardId(value)
          setFailure(undefined)
          setShowReport(false)
          setIds('')
          setReference('')
        }} />
      {!boardId && <Text>Select the board used to close the sprint in Jira.</Text>}
      {boardId && <>
        {!saved && !pending && !failure && <Text>No verification recorded. Choose Verify sprint outcomes to check Jira.</Text>}
        {showReport && <Stack space="space.100">
          <Stack space="space.050">
            <Label labelFor="completed-ids">Completed issue IDs</Label>
            <TextArea id="completed-ids" name="completed-ids" value={ids} spellCheck={false}
              maxLength={4200} isDisabled={pending} isInvalid={ids !== '' && invalidIds} onChange={event => setIds(event.target.value)} />
            <Text>{ids && invalidIds
              ? 'Enter up to 200 unique numeric issue IDs.'
              : 'Enter the numeric issue IDs from Jira’s completed-work report, separated by commas or new lines.'}</Text>
          </Stack>
          <Stack space="space.050">
            <Label labelFor="completion-reference">Jira completed-work report reference</Label>
            <Textfield id="completion-reference" name="completion-reference" value={reference}
              maxLength={512} isDisabled={pending} isInvalid={reference !== '' && invalidReference} onChange={event => setReference(event.target.value)} />
            {reference && invalidReference && <Text>Enter the report reference on one line.</Text>}
          </Stack>
        </Stack>}
        <Inline space="space.100" shouldWrap>
          <LoadingButton appearance="primary" isDisabled={pending || invalidReport} isLoading={pending} onClick={() => void verify()}>
            {saved ? 'Recheck outcomes' : 'Verify sprint outcomes'}
          </LoadingButton>
          <Button isDisabled={pending} onClick={() => setShowReport(!showReport)}>
            {showReport ? 'Use Jira issue evidence' : 'Use a completed-work report'}
          </Button>
        </Inline>
        {pending && <SectionMessage title="Checking Jira outcomes…" appearance="information">
          <Text>Reading caller-visible Jira evidence.</Text>
        </SectionMessage>}
        {failure && <CaptureFailure result={failure} verification />}
        {saved && <VerificationObservation observation={saved.latest} rows={preview.prediction.rows}
          boardId={boardId} boardLabel={boardLabel} previous={Boolean(failure && saved.latest.result.state === 'mismatch')} />}
        {previous && previous.verificationId !== saved?.latest.verificationId &&
          <VerificationObservation observation={previous} rows={preview.prediction.rows}
            boardId={boardId} boardLabel={boardLabel} previous />}
      </>}
    </Stack>
  )
}

function CaptureContent({ capture, draftBoardLabels, onVerificationFailure, onVerificationStatus }: {
  capture?: Capture
  draftBoardLabels: BoardLabels
  onVerificationFailure?: (failure: Failure) => void
  onVerificationStatus?: (message: string) => void
}) {
  if (!capture) return null
  if (!capture.reply) {
    return capture.failure
      ? <CaptureFailure result={capture.failure} />
      : <SectionMessage title={actionMessage[capture.action]} appearance="information"><Text>Reading Jira data.</Text></SectionMessage>
  }

  const { reply } = capture
  if (reply.state === 'unavailable' || reply.state === 'stale' || reply.state === 'incomplete') {
    const view = capture.action === 'review' ? toPreviewView(capture.reply) : undefined
    return (
      <Stack space="space.200">
        <CaptureFailure result={reply} verification={capture.action === 'open' && capture.verificationFailure} />
        {view && view.allRows.length > 0 && <Comparison view={view} boardLabels={draftBoardLabels} partial />}
      </Stack>
    )
  }
  if (capture.action === 'review' && capture.reply.state === 'ready') {
    return (
      <Stack space="space.200">
        <SectionMessage title="Ready to lock" appearance="success">
          <Text>Lock this comparison before completing the sprint in Jira.</Text>
        </SectionMessage>
        <Comparison view={toPreviewView(capture.reply)}
          boardLabels={comparisonBoardLabels(capture.reply.boardLabels, capture.reply.selection.boardIds)} />
      </Stack>
    )
  }
  if (capture.action === 'lock' && capture.reply.state === 'locked') {
    return (
      <Stack space="space.200">
        <SectionMessage title="Preview locked" appearance="success">
          <Text>Preview ID {capture.reply.id}</Text>
          <Text>Saved at {capture.reply.savedAt}</Text>
          <Text>Save the ID to reopen this preview. Complete the sprint on your chosen board in Jira with destination ID {capture.review.selection.destinationSprintId}.</Text>
        </SectionMessage>
        <Comparison view={toPreviewView(capture.review)}
          boardLabels={comparisonBoardLabels(capture.review.boardLabels, capture.review.selection.boardIds)} />
      </Stack>
    )
  }
  if (reply.state !== 'fresh' && reply.state !== 'closed') return null
  return (
    <Stack space="space.200">
      <SectionMessage title={reply.state === 'closed' ? 'Verification status' : 'Saved preview is current'} appearance="success">
        <Text>Preview ID {reply.id}</Text>
        <Text>Saved at {reply.savedAt}</Text>
        <Text>Active sprint ID {reply.selection.activeSprintId} · Destination ID {reply.selection.destinationSprintId}</Text>
        <Text>{reply.state === 'closed'
          ? 'Jira confirms the sprint is closed. Verify the locked prediction against current Jira evidence.'
          : 'Complete the sprint on your chosen board in Jira, then reopen this ID for verification.'}</Text>
      </SectionMessage>
      {reply.state === 'closed' && onVerificationFailure && onVerificationStatus &&
        <ClosedVerification key={reply.id} preview={reply} onAccessFailure={onVerificationFailure}
          onStatus={onVerificationStatus} />}
      <Comparison view={previewRows(reply.prediction)}
        boardLabels={comparisonBoardLabels(reply.boardLabels, reply.selection.boardIds)} />
    </Stack>
  )
}

// Operate-mode UI contract: explicit modal confirmation, Cancel first, destructive action
// named in full, generic status announcements, no Jira changes or record counts.
function DeletePreviewControl({ id, onStart, onDeleted, onStatus }: {
  id: string; onStart: () => void; onDeleted: () => void; onStatus: (message: string) => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  function announce(message: string) {
    setMessage(message)
    onStatus(message)
  }
  async function remove() {
    if (busy) return
    setBusy(true)
    onStart()
    announce('Deleting saved preview\u2026')
    try {
      const reply = await invoke('deletePreview', { id, confirmed: true })
      if (!alive.current) return
      if (reply.state === 'deleted') {
        setConfirm(false)
        onDeleted()
        announce('Saved preview and linked verification history deleted. This cannot be undone.')
      } else if (reply.state === 'unavailable' && reply.reason === 'access') {
        setConfirm(false)
        announce('Saved preview not found or not owned by your account. Nothing was deleted.')
      } else {
        setConfirm(false)
        announce('Deletion could not be confirmed and may be partial. Retry with the same preview ID. If it remains blocked, contact support.')
      }
    } catch {
      if (alive.current) {
        setConfirm(false)
        announce('Deletion could not be confirmed and may be partial. Retry with the same preview ID. If it remains blocked, contact support.')
      }
    } finally { if (alive.current) setBusy(false) }
  }
  return <Stack space="space.150">
    <Button appearance="subtle" isDisabled={busy} onClick={() => setConfirm(true)}>Delete saved preview</Button>
    {confirm && <Modal onClose={() => { if (!busy) setConfirm(false) }}>
      <ModalHeader><ModalTitle>Permanently delete saved preview?</ModalTitle></ModalHeader>
      <ModalBody><Text>This permanently deletes this saved preview and all linked verification history from Sprint Exit. It cannot be undone. Jira issues and sprints stay unchanged.</Text></ModalBody>
      <ModalFooter>
        <Button isDisabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
        <Button appearance="danger" isDisabled={busy} onClick={() => void remove()}>Permanently delete</Button>
      </ModalFooter>
    </Modal>}
    {message && <Text>{message}</Text>}
  </Stack>
}

export function App() {
  const [draft, setDraft] = useState(emptyDraft)
  const [choices, setChoices] = useState<ChoiceState>(emptyChoices)
  const [savedId, setSavedId] = useState('')
  const [capture, setCapture] = useState<Capture>()
  const [verificationStatus, setVerificationStatus] = useState('')
  const [deletionStatus, setDeletionStatus] = useState('')
  const choiceRequest = useRef<symbol | null>(null)
  const captureRequest = useRef<{ action: CaptureAction } | null>(null)

  const loadChoices = useCallback(async (input: ChoiceInput, keepActive = false) => {
    const request = Symbol()
    choiceRequest.current = request
    setChoices(current => ({
      ...emptyChoices, boards: current.boards, activeSprints: keepActive ? current.activeSprints : [], pending: true,
    }))
    let reply: ChoiceResult
    try {
      reply = await invoke('listChoices', input)
    } catch {
      reply = requestFailed
    }
    if (choiceRequest.current !== request) return
    choiceRequest.current = null
    if (reply.state === 'ready') {
      setChoices(current => ({
        boards: input.boardIds ? current.boards : reply.boards,
        activeSprints: reply.activeSprints, futureSprints: reply.futureSprints, pending: false,
      }))
    } else {
      setChoices(current => reply.state === 'unavailable'
        ? { ...emptyChoices, failure: reply } : { ...current, pending: false, failure: reply })
    }
  }, [])

  useEffect(() => {
    void loadChoices({})
    return () => {
      choiceRequest.current = null
      captureRequest.current = null
    }
  }, [loadChoices])

  function clearCapture() {
    setDeletionStatus('')
    captureRequest.current = null
    setCapture(undefined)
  }

  function changeDraft(field: keyof Draft, value: string) {
    if (draft[field] === value) return
    clearCapture()
    const next = { ...draft, [field]: value }
    if (field === 'firstBoard' || field === 'secondBoard') next.activeSprint = ''
    if (field !== 'destinationSprint') {
      next.destinationSprint = ''
      void loadChoices(choiceInput(next), field === 'activeSprint')
    }
    setDraft(next)
  }

  async function capturePreview(action: CaptureAction, read: () => Promise<CaptureReply>) {
    if (captureRequest.current) return
    setDeletionStatus('')
    const request = { action }
    captureRequest.current = request
    setCapture({ action })
    let result: Capture
    try {
      result = await read()
    } catch {
      result = { action, failure: requestFailed }
    }
    if (captureRequest.current !== request) return
    captureRequest.current = null
    setCapture(result)
  }

  const { boardIds } = choiceInput(draft)
  const { activeSprint, destinationSprint } = draft
  const selection: Selection | undefined = boardIds && activeSprint && destinationSprint
    ? { boardIds, activeSprintId: activeSprint, destinationSprintId: destinationSprint } : undefined
  const reviewed = capture?.action === 'review' && capture.reply?.state === 'ready' ? capture.reply : undefined
  const pending = Boolean(capture && !capture.reply && !capture.failure)
  const canReview = Boolean(selection && !pending && !choices.pending && !choices.failure)
  const canLock = Boolean(canReview && reviewed && toPreviewView(reviewed).canLock)
  const previewId = savedId.trim()
  const canOpen = /^[a-zA-Z0-9_-]{1,128}$/.test(previewId) && !pending
  const moreChoicesNeeded = !choices.pending && !choices.failure &&
    (choices.boards.length < 2 || Boolean(boardIds && choices.activeSprints.length === 0))
  const canRefresh = choices.failure || moreChoicesNeeded || capture?.reply?.state === 'incomplete'
  const draftLabel = (id: string) => {
    const board = choices.boards.find(choice => choice.id === id)
    return board ? choiceLabel(board) : 'Board ID ' + id
  }
  const draftBoardLabels: BoardLabels = [draftLabel(draft.firstBoard), draftLabel(draft.secondBoard)]

  function reviewSelection() {
    if (!selection || !canReview) return
    void capturePreview('review', async () => {
      const reply = await invoke('review', selection)
      if (reply.state === 'ready' && !sameSelection(reply.selection, selection)) throw new Error('Unexpected selection')
      return { action: 'review', reply }
    })
  }

  function lockReview() {
    if (!reviewed || !canLock) return
    const { selection, reviewedHash } = reviewed
    void capturePreview('lock', async () => ({
      action: 'lock', reply: await invoke('lock', { selection, reviewedHash }), review: reviewed,
    }))
  }

  function openSaved() {
    if (!canOpen) return
    void capturePreview('open', async () => {
      const reply = await invoke('open', { id: previewId })
      if ((reply.state === 'fresh' || reply.state === 'closed') && reply.id !== previewId) throw new Error('Unexpected preview ID')
      return { action: 'open', reply }
    })
  }

  return (
    <Stack space="space.300">
      <Text>Expected outcomes use the Jira boards, sprints and issues visible to your account.</Text>
      <StatusAnnouncement message={deletionStatus || (capture?.reply?.state === 'closed' && verificationStatus) ||
        captureAnnouncement(choices, capture)} />

      <Stack space="space.150">
        <Heading as="h2">Compare sprint close paths</Heading>
        <Text>Choose two closing boards for a shared active sprint and one eligible future destination. A review supports up to 200 visible issues.</Text>
        <ChoiceSelect name="first-board" label="First closing board"
          choices={choices.boards.filter(board => board.id !== draft.secondBoard)}
          value={draft.firstBoard} onChange={value => changeDraft('firstBoard', value)} />
        <ChoiceSelect name="second-board" label="Second closing board"
          choices={choices.boards.filter(board => board.id !== draft.firstBoard)}
          value={draft.secondBoard} onChange={value => changeDraft('secondBoard', value)} />
        <ChoiceSelect name="active-sprint" label="Shared active sprint"
          choices={choices.activeSprints} value={activeSprint} onChange={value => changeDraft('activeSprint', value)} />
        <ChoiceSelect name="destination-sprint" label="Destination sprint"
          choices={choices.futureSprints} value={destinationSprint} onChange={value => changeDraft('destinationSprint', value)} />

        {choices.pending && <Text>{loadingChoices}</Text>}
        {choices.failure && <CaptureFailure result={choices.failure} />}
        {moreChoicesNeeded &&
          <SectionMessage title="More Jira choices needed" appearance="information">
            <Text>{choices.boards.length < 2
              ? 'Two supported Scrum boards must be visible to your account.'
              : 'Choose boards that share a visible active sprint.'}</Text>
          </SectionMessage>}
        <Inline space="space.100" shouldWrap>
          <Button appearance="primary" isDisabled={!canReview} onClick={reviewSelection}>Review comparison</Button>
          <Button isDisabled={!canLock} onClick={lockReview}>Lock preview</Button>
          {canRefresh && <Button onClick={() => {
            clearCapture()
            setDraft(emptyDraft)
            void loadChoices({})
          }}>Refresh Jira choices</Button>}
        </Inline>
        {capture?.action !== 'open' && <CaptureContent capture={capture} draftBoardLabels={draftBoardLabels} />}
      </Stack>

      <Stack space="space.150">
        <Heading as="h2">Reopen a saved preview</Heading>
        <Stack space="space.050">
          <Label labelFor="preview-id">Saved preview ID</Label>
          <Textfield id="preview-id" name="preview-id" value={savedId} maxLength={128} onChange={event => {
            if (capture?.action === 'open' || captureRequest.current?.action === 'open') clearCapture()
            setDeletionStatus('')
            setSavedId(event.target.value)
          }} />
        </Stack>
        <Inline>
          <Button isDisabled={!canOpen} onClick={openSaved}>Open saved preview</Button>
        </Inline>
        {/^[a-zA-Z0-9_-]{1,128}$/.test(previewId) && <DeletePreviewControl key={previewId} id={previewId}
          onStart={clearCapture} onDeleted={clearCapture} onStatus={setDeletionStatus} />}
        {capture?.action === 'open' && <CaptureContent capture={capture} draftBoardLabels={draftBoardLabels}
          onVerificationStatus={setVerificationStatus}
          onVerificationFailure={reply => setCapture(current => current === capture
            ? { action: 'open', reply, verificationFailure: true } : current)} />}
      </Stack>
    </Stack>
  )
}

ForgeReconciler.render(<App />)
