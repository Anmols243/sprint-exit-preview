import type { Id, Outcome } from '../preview/types'
import type { Snapshot } from '../previews/snapshots'

export type CloseEvidence = {
  currentDestinationIds: readonly Id[]
  backlogIds: readonly Id[]
  completedIds: readonly Id[]
  observedAt: string
  stable: boolean
  references: readonly string[]
}

export type VerificationResult = {
  state: 'pending' | 'match' | 'mismatch'
  missingIds: readonly Id[]
  unexpectedIds: readonly Id[]
  changed: readonly { issueId: Id, expected: Outcome, observed: Outcome }[]
}

export type ObservedOutcome = { issueId: Id, outcome: Outcome }

export function isJiraId(value: unknown): value is Id {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) &&
    (value.length < 19 || value <= '9223372036854775807')
}

export function observedOutcomes(evidence: CloseEvidence) {
  const byId = new Map<Id, Outcome | undefined>()
  const groups: readonly [Outcome, readonly Id[]][] = [
    ['destination', evidence.currentDestinationIds], ['backlog', evidence.backlogIds], ['complete', evidence.completedIds],
  ]
  let ambiguous = false
  for (const [outcome, ids] of groups) {
    for (const id of new Set(ids)) {
      if (!isJiraId(id)) {
        ambiguous = true
      } else if (byId.has(id)) {
        byId.set(id, undefined)
        ambiguous = true
      } else {
        byId.set(id, outcome)
      }
    }
  }
  const outcomes: ObservedOutcome[] = []
  for (const [issueId, outcome] of byId) {
    if (outcome) outcomes.push({ issueId, outcome })
  }
  return { byId, outcomes, ambiguous }
}

export function compareOutcomes(snapshot: Snapshot, boardId: Id, evidence: CloseEvidence): VerificationResult {
  if (!isJiraId(boardId) || !snapshot.capture.selection.boardIds.includes(boardId)) {
    return { state: 'pending', missingIds: [], unexpectedIds: [], changed: [] }
  }

  const { byId, ambiguous } = observedOutcomes(evidence)
  const expected = new Map<Id, Outcome | undefined>()
  const missingIds: Id[] = []
  const changed: VerificationResult['changed'][number][] = []
  let unresolved = false

  for (const { issue, decisions } of snapshot.prediction.rows) {
    const outcome = decisions.find(decision => decision.boardId === boardId)?.outcome
    if (!outcome || outcome === 'unresolved') {
      expected.set(issue.id, undefined)
      unresolved = true
      continue
    }
    expected.set(issue.id, outcome)
    const observed = byId.get(issue.id)
    if (!observed) missingIds.push(issue.id)
    else if (observed !== outcome) changed.push({ issueId: issue.id, expected: outcome, observed })
  }

  const unexpectedIds = [...byId.keys()].filter(id => byId.get(id) && !expected.has(id)).sort()
  const state = !evidence.stable || ambiguous || unresolved ? 'pending'
    : missingIds.length || unexpectedIds.length || changed.length ? 'mismatch' : 'match'
  return { state, missingIds, unexpectedIds, changed }
}
