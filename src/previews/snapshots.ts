/// <reference types="node" />

import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { capturePreview, type TrustedEvidence } from '../jira/capture'
import { isJiraConsentError, type JiraGet } from '../jira/transport'
import { predict } from '../preview/predict'
import type { BoardEvidence, Capture, Id, Incomplete, Prediction, Selection, Stale, Unavailable } from '../preview/types'

type Failure = Unavailable | Incomplete | Stale
type CaptureValidator = (capture: Capture) => Incomplete | undefined
type CapturedReview = { state: 'ready', capture: Capture, prediction: Prediction }
  | (Incomplete & { partial?: Prediction })
export type ReviewResult = CapturedReview | Unavailable | Stale

export type Snapshot = {
  id: string
  owner: string
  savedAt: string
  inputHash: string
  capture: Capture
  prediction: Prediction
  maxVisibleIssues: 200
}

export type SnapshotRepo = {
  get(key: string): Promise<Snapshot | undefined>
  put(key: string, value: Snapshot): Promise<void>
}

export type SnapshotDeps = {
  get: JiraGet
  repo: SnapshotRepo
  now: () => string
  newId: () => string
  evidence?: TrustedEvidence
  validateCapture?: CaptureValidator
}

export type SnapshotService = {
  lock(owner: string, selection: Selection, reviewedHash: string): Promise<{ state: 'locked', id: string, savedAt: string } | Failure>
  open(owner: string, id: string): Promise<{ state: 'fresh' | 'closed', snapshot: Snapshot } | Failure>
}

const maxVisibleIssues = 200
const maxSnapshotBytes = 240 * 1024
const searchBatchSize = 50
const searchPageLimit = 40
const openReadBudgetMs = 22_000
const stale: Stale = { state: 'stale', reason: 'inputs-changed' }
const access: Unavailable = { state: 'unavailable', reason: 'access' }
const requestFailed: Unavailable = { state: 'unavailable', reason: 'request-failed' }

export function fingerprint(capture: Capture): string {
  const { activeSprintId, boardIds, destinationSprintId } = capture.selection
  const boards = capture.boards.map(({ id, filterId, columns, memberIds }) =>
    [id, filterId, columns.map(statusIds => [...statusIds].sort()), [...memberIds].sort()] as const,
  ).sort(([first], [second]) => compareIds(first, second))
  const issues = [...capture.issues].sort((first, second) => compareIds(first.id, second.id))
    .map(({ id, statusId, kind, hasRelevantSubtasks }) => [id, statusId, kind, hasRelevantSubtasks])
  const canonical = JSON.stringify([activeSprintId, boardIds, destinationSprintId, boards, issues])
  return createHash('sha256').update(canonical).digest('hex')
}

function compareIds(first: Id, second: Id): number {
  return first === second ? 0 : first < second ? -1 : 1
}

export async function review(
  get: JiraGet, selection: Selection, evidence?: TrustedEvidence, validateCapture?: CaptureValidator,
): Promise<ReviewResult> {
  const result = await capturePreview(get, selection, evidence)
  if (result.state !== 'ready') return result
  return reviewCapture(result.capture, validateCapture)
}

function reviewCapture(capture: Capture, validateCapture?: CaptureValidator): CapturedReview {
  const invalidCapture = validateCapture?.(capture)
  if (invalidCapture) return invalidCapture
  const prediction = predict(capture)
  return prediction.unresolvedIds.length > 0
    ? { state: 'incomplete', reasons: ['unresolved-issues'], partial: prediction }
    : { state: 'ready', capture, prediction }
}

export function snapshotKey(owner: string, id: string): string {
  return 'preview:' + createHash('sha256').update(owner).digest('hex') + ':' + id
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function isJiraId(value: unknown): value is Id {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) &&
    (value.length < 19 || value <= '9223372036854775807')
}

export function readSelection(value: unknown): Selection | undefined {
  const { activeSprintId, boardIds, destinationSprintId } = object(value) ?? {}
  if (!isJiraId(activeSprintId) || !isJiraId(destinationSprintId) || activeSprintId === destinationSprintId ||
      !Array.isArray(boardIds) || boardIds.length !== 2 || !isJiraId(boardIds[0]) || !isJiraId(boardIds[1]) ||
      boardIds[0] === boardIds[1]) return undefined
  return { activeSprintId, boardIds: [boardIds[0], boardIds[1]], destinationSprintId }
}

function jiraResponseId(value: unknown): unknown {
  return typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

class JiraAccessDenied extends Error {}

function readInvalid(): never {
  throw new Error('Invalid Jira response')
}

function openReader(get: JiraGet) {
  const deadline = Date.now() + openReadBudgetMs
  async function withinDeadline<T>(action: () => Promise<T>): Promise<T> {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new Error('Snapshot open timed out')
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Snapshot open timed out')), remaining)
      })
      return await Promise.race([Promise.resolve().then(action), timeout])
    } finally {
      clearTimeout(timer)
    }
  }

  const boundedGet: JiraGet = (path, query) => withinDeadline(() => get(path, query))

  async function read(path: string, query?: Parameters<JiraGet>[1]) {
    const response = await boundedGet(path, query)
    if ([401, 403, 404].includes(response.status)) throw new JiraAccessDenied()
    if (response.status !== 200) readInvalid()
    const result = object(response.body)
    if (!result) readInvalid()
    return result
  }

  return { read, boundedGet, withinDeadline }
}

type Read = ReturnType<typeof openReader>['read']

async function authorizeBoard(read: Read, board: BoardEvidence): Promise<string> {
  const path = '/rest/agile/1.0/board/' + board.id
  const [metadata, configuration] = await Promise.all([read(path), read(path + '/configuration')])
  const currentFilterId = jiraResponseId(object(configuration.filter)?.id)
  if (jiraResponseId(metadata.id) !== board.id || metadata.type !== 'scrum' || !hasText(metadata.name) ||
      jiraResponseId(configuration.id) !== board.id || !isJiraId(currentFilterId) || !isJiraId(board.filterId)) {
    readInvalid()
  }
  const filterIds = new Set([board.filterId, currentFilterId])
  await Promise.all([...filterIds].map(async filterId => {
    const filter = await read('/rest/api/3/filter/' + filterId)
    if (jiraResponseId(filter.id) !== filterId || !hasText(filter.jql)) readInvalid()
  }))
  return metadata.name
}

async function authorizeSprint(read: Read, id: Id): Promise<'active' | 'closed' | 'future'> {
  const sprint = await read('/rest/agile/1.0/sprint/' + id)
  if (jiraResponseId(sprint.id) !== id || !hasText(sprint.name) || !isJiraId(jiraResponseId(sprint.originBoardId)) ||
      (sprint.state !== 'active' && sprint.state !== 'closed' && sprint.state !== 'future')) readInvalid()
  return sprint.state
}

function hasWarnings(warnings: unknown): boolean {
  return warnings !== undefined && (!Array.isArray(warnings) || warnings.length > 0)
}

async function authorizeIssues(read: Read, issueIds: readonly Id[]): Promise<Map<Id, string>> {
  const keys = new Map<Id, string>()
  let pages = 0
  // Jira caps reconciliation at 50 IDs and requires the same list on every page of a search.
  for (let start = 0; start < issueIds.length; start += searchBatchSize) {
    const batch = new Set(issueIds.slice(start, start + searchBatchSize))
    const reconcileIssues = [...batch].join(',')
    const tokens = new Set<string>()
    let nextPageToken: string | undefined
    do {
      if (++pages > searchPageLimit) readInvalid()
      const page = await read('/rest/api/3/search/jql', {
        jql: 'id in (' + reconcileIssues + ')',
        fields: 'key',
        maxResults: String(searchBatchSize),
        failFast: 'true',
        reconcileIssues,
        ...(nextPageToken === undefined ? {} : { nextPageToken }),
      })
      if (!Array.isArray(page.issues) || hasWarnings(page.warnings) || hasWarnings(page.warningMessages) ||
          (page.isLast !== undefined && typeof page.isLast !== 'boolean')) readInvalid()
      for (const value of page.issues) {
        const issue = object(value)
        const id = jiraResponseId(issue?.id)
        if (!isJiraId(id) || !batch.has(id) || keys.has(id) || !hasText(issue?.key)) readInvalid()
        keys.set(id, issue.key)
      }

      const token = page.nextPageToken
      if (token === undefined || token === null) {
        if (page.isLast === false || (token === undefined && page.isLast !== true)) readInvalid()
        nextPageToken = undefined
      } else {
        if (page.isLast === true || !hasText(token) || tokens.has(token)) readInvalid()
        tokens.add(token)
        nextPageToken = token
      }
    } while (nextPageToken !== undefined)
  }

  if (keys.size !== issueIds.length) throw new JiraAccessDenied()
  return keys
}

function validateSavedInputs(snapshot: Snapshot): { selection: Selection, issueIds: Id[] } {
  const { capture, prediction } = snapshot
  const issueIds = capture.issues.map(issue => issue.id)
  const selection = readSelection(capture.selection)
  const ids = new Set(issueIds)
  if (!selection || snapshot.maxVisibleIssues !== maxVisibleIssues || issueIds.length > maxVisibleIssues ||
      ids.size !== issueIds.length || !issueIds.every(isJiraId) || capture.boards.length !== 2 ||
      capture.boards.some((board, index) => board.id !== selection.boardIds[index] || !isJiraId(board.filterId)) ||
      fingerprint(capture) !== snapshot.inputHash) readInvalid()

  const rows = new Set(prediction.rows.map(row => row.issue.id))
  if (prediction.rows.length !== ids.size || rows.size !== ids.size || [...rows].some(id => !ids.has(id)) ||
      prediction.changedIds.some(id => !ids.has(id)) || prediction.unresolvedIds.length > 0 ||
      prediction.rows.some(row => row.decisions.length !== 2 ||
        row.decisions.some((decision, index) => decision.boardId !== selection.boardIds[index]))) readInvalid()
  return { selection, issueIds }
}

function currentPresentation(
  snapshot: Snapshot, selection: Selection, labels: readonly [string, string], keys: ReadonlyMap<Id, string>, freshCapture?: Capture,
): Snapshot {
  const { capture, prediction } = snapshot
  const currentIssues = new Map(freshCapture?.issues.map(issue => [issue.id, issue]))
  const issues = capture.issues.map(issue => {
    const key = keys.get(issue.id)
    if (key === undefined) readInvalid()
    return { ...issue, key, statusName: currentIssues.get(issue.id)?.statusName ?? issue.statusName }
  })
  const byId = new Map(issues.map(issue => [issue.id, issue]))
  const rows = prediction.rows.map(row => {
    const issue = byId.get(row.issue.id)
    if (!issue) readInvalid()
    return { issue, decisions: row.decisions }
  })
  return {
    ...snapshot,
    capture: {
      ...capture,
      selection,
      issues,
      boards: [{ ...capture.boards[0], label: labels[0] }, { ...capture.boards[1], label: labels[1] }],
    },
    prediction: { ...prediction, rows },
  }
}

export function makeSnapshotService({ get, repo, now, newId, evidence, validateCapture }: SnapshotDeps): SnapshotService {
  return {
    async lock(owner, selection, reviewedHash) {
      try {
        const current = await capturePreview(get, selection, evidence)
        if (current.state !== 'ready') return current
        const result = reviewCapture(current.capture)
        if (result.state === 'incomplete') return { state: 'incomplete', reasons: result.reasons }

        const inputHash = fingerprint(result.capture)
        // Detect changes in supported, caller-verified inputs before checking the fixture baseline.
        if (inputHash !== reviewedHash) return stale
        const invalidCapture = validateCapture?.(result.capture)
        if (invalidCapture) return invalidCapture

        const id = newId()
        const savedAt = now()
        const { capture, prediction } = result
        const snapshot: Snapshot = { id, owner, savedAt, inputHash, capture, prediction, maxVisibleIssues }
        if (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > maxSnapshotBytes) {
          return { state: 'incomplete', reasons: ['snapshot-size-limit'] }
        }
        await repo.put(snapshotKey(owner, id), snapshot)
        return { state: 'locked', id, savedAt }
      } catch (error) {
        if (isJiraConsentError(error)) throw error
        return requestFailed
      }
    },

    async open(owner, id) {
      try {
        const { read, boundedGet, withinDeadline } = openReader(get)
        const snapshot = await withinDeadline(() => repo.get(snapshotKey(owner, id)))
        if (!snapshot || snapshot.owner !== owner || snapshot.id !== id) return access
        const { selection, issueIds } = validateSavedInputs(snapshot)
        const { boards } = snapshot.capture
        if (validateCapture?.(snapshot.capture)) return access

        const [firstLabel, secondLabel, sprintState] = await Promise.all([
          authorizeBoard(read, boards[0]), authorizeBoard(read, boards[1]),
          authorizeSprint(read, selection.activeSprintId), authorizeSprint(read, selection.destinationSprintId),
        ])
        const keys = await authorizeIssues(read, issueIds)
        if (sprintState === 'closed') {
          return { state: 'closed', snapshot: currentPresentation(snapshot, selection, [firstLabel, secondLabel], keys) }
        }
        if (sprintState !== 'active') return stale

        const current = await withinDeadline(() => capturePreview(boundedGet, selection, evidence))
        if (current.state === 'incomplete' && current.reasons.includes('route-denied')) return access
        if (current.state !== 'ready') return current
        const invalidCapture = validateCapture?.(current.capture)
        if (invalidCapture) return invalidCapture
        if (fingerprint(current.capture) !== snapshot.inputHash) return stale

        // Older locks may contain a backlog prediction that current evidence cannot support.
        if (predict(current.capture).unresolvedIds.length) return { state: 'incomplete', reasons: ['unresolved-issues'] }

        const [first, second] = current.capture.boards
        const currentKeys = new Map(current.capture.issues.map(issue => [issue.id, issue.key]))
        return { state: 'fresh', snapshot: currentPresentation(snapshot, selection, [first.label, second.label], currentKeys, current.capture) }
      } catch (error) {
        if (isJiraConsentError(error)) throw error
        return error instanceof JiraAccessDenied ? access : requestFailed
      }
    },
  }
}
