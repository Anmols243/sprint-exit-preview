import type { BoardEvidence, Capture, Decision, Id, Issue, Prediction, PreviewRow } from './types'

function decide(issue: Issue, board: BoardEvidence): Decision {
  const supported = issue.kind === 'standard' && issue.hasRelevantSubtasks === false
  const columnIndex = supported ? board.columns.findIndex(statusIds => statusIds.includes(issue.statusId)) : -1
  const member = board.memberIds.includes(issue.id)
  const evidence = { boardId: board.id, member }

  if (!supported) return { ...evidence, outcome: 'unresolved', reason: 'unsupported-issue' }
  if (columnIndex < 0) return { ...evidence, outcome: 'unresolved', reason: 'unmapped-status' }

  if (columnIndex === board.columns.length - 1) {
    return member
      ? { ...evidence, outcome: 'complete', reason: 'member-final-column' }
      : { ...evidence, outcome: 'unresolved', reason: 'off-board-final-column' }
  }

  // Board membership alone cannot distinguish backlog from carryover for excluded work.
  return member
    ? { ...evidence, outcome: 'destination', reason: 'member-earlier-column' }
    : { ...evidence, outcome: 'unresolved', reason: 'off-board-unfinished' }
}

export function predict(capture: Capture): Prediction {
  const [first, second] = capture.boards
  const issues = [...capture.issues].sort((left, right) => {
    if (left.id === right.id) return 0
    return left.id < right.id ? -1 : 1
  })
  const rows = issues.map<PreviewRow>(issue => ({ issue, decisions: [decide(issue, first), decide(issue, second)] }))
  const changedIds: Id[] = []
  const unresolvedIds: Id[] = []

  for (const { issue, decisions: [firstDecision, secondDecision] } of rows) {
    if (firstDecision.outcome === 'unresolved' || secondDecision.outcome === 'unresolved') {
      unresolvedIds.push(issue.id)
    } else if (firstDecision.outcome !== secondDecision.outcome) {
      changedIds.push(issue.id)
    }
  }

  return { rows, changedIds, unresolvedIds }
}
