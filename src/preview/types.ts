export type Id = string

export type Selection = {
  activeSprintId: Id
  boardIds: readonly [Id, Id]
  destinationSprintId: Id
}

export type Issue = {
  id: Id
  key: string
  statusId: Id
  statusName: string
  kind: 'standard' | 'unsupported'
  hasRelevantSubtasks: boolean | 'unknown'
}

export type BoardEvidence = {
  id: Id
  label: string
  filterId: Id | null
  columns: readonly (readonly Id[])[]
  memberIds: readonly Id[]
}

export type Capture = {
  selection: Selection
  capturedAt: string
  issues: readonly Issue[]
  boards: readonly [BoardEvidence, BoardEvidence]
}

export type Unavailable = { state: 'unavailable', reason: 'access' | 'request-failed' }
export type Incomplete = { state: 'incomplete', reasons: readonly string[] }
export type Stale = { state: 'stale', reason: 'inputs-changed' | 'sprint-closed' }
export type CaptureResult = { state: 'ready', capture: Capture } | Unavailable | Incomplete | Stale

export type Choice = { id: Id, label: string }
export type ChoiceResult = Unavailable | Incomplete | {
  state: 'ready'
  boards: readonly Choice[]
  activeSprints: readonly Choice[]
  futureSprints: readonly Choice[]
}

export type Outcome = 'destination' | 'backlog' | 'complete'
export type Reason = 'member-earlier-column' | 'off-board-unfinished' |
  'member-final-column' | 'off-board-final-column' | 'unmapped-status' | 'unsupported-issue'
export type Decision = { boardId: Id, member: boolean, outcome: Outcome | 'unresolved', reason: Reason }
export type PreviewRow = { issue: Issue, decisions: readonly [Decision, Decision] }
export type Prediction = { rows: readonly PreviewRow[], changedIds: readonly Id[], unresolvedIds: readonly Id[] }
