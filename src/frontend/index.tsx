import { useCallback, useEffect, useRef, useState } from 'react'
import { makeInvoke } from '@forge/bridge'
import ForgeReconciler, {
  Button, DynamicTable, Heading, Inline, Label, SectionMessage, Select, Stack, Strong, Text, Textfield,
} from '@forge/react'
import type { LockReply, OpenReply, PreviewResolver, ReviewReply } from '../index'
import type { ChoiceInput } from '../jira/capture'
import type {
  Choice, ChoiceResult, Decision, Incomplete, PreviewRow, Selection, Stale, Unavailable,
} from '../preview/types'
import { previewRows, toPreviewView } from './preview-view'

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
  | { action: 'open'; reply: OpenReply }
type CaptureAction = CaptureReply['action']
type Capture = CaptureReply | { action: CaptureAction; reply?: undefined; failure?: Unavailable }

const emptyDraft: Draft = { firstBoard: '', secondBoard: '', activeSprint: '', destinationSprint: '' }
const emptyChoices: ChoiceState = { boards: [], activeSprints: [], futureSprints: [], pending: false }
const requestFailed: Unavailable = { state: 'unavailable', reason: 'request-failed' }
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
  if (reasons.includes('unresolved-issues')) {
    return 'Some issues have unsupported types, subtasks, or status evidence. Review the affected rows and resolve their limitations in Jira before trying again.'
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

function CaptureFailure({ result }: { result: Failure }) {
  if (result.state === 'unavailable') {
    return (
      <SectionMessage title="Unavailable" appearance="error">
        <Text>{result.reason === 'access'
          ? 'Check your Jira access and confirm that the saved preview belongs to your account if you are opening one.'
          : 'The request failed. Try again.'}</Text>
      </SectionMessage>
    )
  }
  if (result.state === 'stale') {
    return (
      <SectionMessage title="Stale preview" appearance="warning">
        <Text>{result.reason === 'sprint-closed'
          ? 'The sprint has closed. Open a previously saved preview to start verification.'
          : 'Jira inputs changed. Review the current comparison before locking a new preview.'}</Text>
      </SectionMessage>
    )
  }
  return (
    <SectionMessage title="Incomplete" appearance="warning">
      <Text>{incompleteMessage(result.reasons)}</Text>
    </SectionMessage>
  )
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
      <Text>{decision.member ? 'On board' : 'Outside board'} · {reasons[decision.reason]}</Text>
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

function CaptureContent({ capture, draftBoardLabels }: { capture?: Capture; draftBoardLabels: BoardLabels }) {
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
        <CaptureFailure result={reply} />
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
          ? 'Jira confirms the sprint is closed. Use the saved statuses and predictions below to compare with the actual issue outcomes in Jira.'
          : 'Complete the sprint on your chosen board in Jira, then reopen this ID for verification.'}</Text>
      </SectionMessage>
      <Comparison view={previewRows(reply.prediction)}
        boardLabels={comparisonBoardLabels(reply.boardLabels, reply.selection.boardIds)} />
    </Stack>
  )
}

export function App() {
  const [draft, setDraft] = useState(emptyDraft)
  const [choices, setChoices] = useState<ChoiceState>(emptyChoices)
  const [savedId, setSavedId] = useState('')
  const [capture, setCapture] = useState<Capture>()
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
      setChoices({ boards: reply.boards, activeSprints: reply.activeSprints, futureSprints: reply.futureSprints, pending: false })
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

        {choices.pending && <Text>Loading Jira choices…</Text>}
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
            setSavedId(event.target.value)
          }} />
        </Stack>
        <Inline>
          <Button isDisabled={!canOpen} onClick={openSaved}>Open saved preview</Button>
        </Inline>
        {capture?.action === 'open' && <CaptureContent capture={capture} draftBoardLabels={draftBoardLabels} />}
      </Stack>
    </Stack>
  )
}

ForgeReconciler.render(<App />)
