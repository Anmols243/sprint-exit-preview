import { createHash } from 'node:crypto'
import api, { route } from '@forge/api'
import { isJiraConsentError, type JiraGet } from '../jira/transport'
import type { BoardEvidence, Id, Incomplete, Stale, Unavailable } from '../preview/types'
import type { Snapshot, SnapshotService } from '../previews/snapshots'
import { compareOutcomes, isJiraId, observedOutcomes, type CloseEvidence, type ObservedOutcome, type VerificationResult } from './compare'

export type CompletedEvidence = { issueIds: readonly Id[], reference: string }
export type RecordVerificationInput = { previewId: string, boardId: Id, completedEvidence?: CompletedEvidence }
export type RecordVerificationReply = { verificationId: string, result: VerificationResult } | Incomplete | Stale | Unavailable

export type ObservationView = {
  verificationId: string
  observedAt: string
  references: readonly string[]
  result: VerificationResult
  observed: readonly ObservedOutcome[]
}

export type VerificationView = { boardId: Id, latest: ObservationView, settledMismatch?: ObservationView }

export type VerificationObservation = {
  verificationId: string
  evidence: CloseEvidence
  result: VerificationResult
  attributableIds: readonly Id[]
  signature: string | null
}

export type VerificationHistory = {
  revision: number
  mismatchRevision: number
  latest?: VerificationObservation
  settledMismatch?: VerificationObservation
}

export type VerificationRepo = {
  read(key: string): Promise<VerificationHistory>
  append(key: string, previous: VerificationHistory, observation: VerificationObservation): Promise<void>
}

export type VerificationSlot = { observation: VerificationObservation, mismatchRevision: number }
type VerificationSlotStore = {
  get(key: string): Promise<VerificationSlot | undefined>
  insert(key: string, slot: VerificationSlot): Promise<void>
}

export function makeVerificationRepo(store: VerificationSlotStore): VerificationRepo {
  const slotKey = (key: string, revision: number) => `${key}:observation:${revision}`
  return {
    async read(key) {
      let latest = await store.get(slotKey(key, 1))
      if (!latest) return { revision: 0, mismatchRevision: 0 }

      // Conditional inserts keep revisions contiguous, so strongly consistent reads can locate the tail.
      let revision = 1
      let upper = 2
      while (revision < Number.MAX_SAFE_INTEGER) {
        const slot = await store.get(slotKey(key, upper))
        if (!slot) break
        latest = slot
        revision = upper
        upper = Math.min(upper * 2, Number.MAX_SAFE_INTEGER)
      }
      while (upper - revision > 1) {
        const middle = revision + Math.floor((upper - revision) / 2)
        const slot = await store.get(slotKey(key, middle))
        if (slot) {
          latest = slot
          revision = middle
        } else {
          upper = middle
        }
      }

      const { observation, mismatchRevision } = latest
      const mismatch = mismatchRevision === revision ? latest
        : mismatchRevision ? await store.get(slotKey(key, mismatchRevision)) : undefined
      if (mismatchRevision && !mismatch) invalidRead()
      return { revision, mismatchRevision, latest: observation, settledMismatch: mismatch?.observation }
    },

    async append(key, previous, observation) {
      const revision = previous.revision + 1
      if (!Number.isSafeInteger(revision)) invalidRead()
      const mismatchRevision = observation.result.state === 'mismatch' ? revision : previous.mismatchRevision
      await store.insert(slotKey(key, revision), { observation, mismatchRevision })
    },
  }
}

type VerificationDeps = {
  get: JiraGet
  snapshots: Pick<SnapshotService, 'open'>
  repo: VerificationRepo
  newId: () => string
  now: () => string
}

const software = '/rest/software/1.0'
const agile = '/rest/agile/1.0'
const searchPath = '/rest/api/3/search/jql'
const access: Unavailable = { state: 'unavailable', reason: 'access' }
const requestFailed: Unavailable = { state: 'unavailable', reason: 'request-failed' }
const invalidCompletedEvidence: Incomplete = { state: 'incomplete', reasons: ['invalid-completion-evidence'] }
const configurationChanged: Incomplete = { state: 'incomplete', reasons: ['verification-configuration-changed'] }
const issueLimitReached: Incomplete = { state: 'incomplete', reasons: ['verification-issue-limit'] }
const maxIssues = 200
const batchSize = 50

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function readId(value: unknown): Id | undefined {
  const normalized = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value
  return isJiraId(normalized) ? normalized : undefined
}

export function readCompletedEvidence(input: unknown): CompletedEvidence | undefined {
  const { issueIds, reference } = object(input) ?? {}
  if (!Array.isArray(issueIds) || !issueIds.length || issueIds.length > maxIssues ||
      !issueIds.every(isJiraId) || new Set(issueIds).size !== issueIds.length || typeof reference !== 'string' ||
      !reference.trim() || reference.length > 512 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(reference)) return undefined
  return { issueIds, reference: reference.trim() }
}

export function jiraVerificationGet(get: JiraGet): JiraGet {
  return async (path, query) => {
    const backlog = /^\/rest\/software\/1\.0\/board\/([1-9][0-9]{0,18})\/backlog$/.exec(path)
    const sprint = /^\/rest\/software\/1\.0\/sprint\/([1-9][0-9]{0,18})\/issue$/.exec(path)
    const params = new URLSearchParams(query)
    const reconcileIssues = params.get('reconcileIssues')
    if (reconcileIssues !== null) {
      params.delete('reconcileIssues')
      for (const id of reconcileIssues.split(',')) params.append('reconcileIssues', id)
    }
    const endpoint = sprint ? route`/rest/software/1.0/sprint/${sprint[1]}/issue?${params}`
      : backlog ? route`/rest/software/1.0/board/${backlog[1]}/backlog?${params}` : undefined
    if (!endpoint) return get(path, query)
    const response = await api.asUser().requestJira(endpoint, {
      method: 'GET', headers: { Accept: 'application/json' },
    })
    return { status: response.status, body: response.status === 200 ? await response.json() : undefined }
  }
}

class ReadDenied extends Error {}
class IssueLimitReached extends Error {}

function invalidRead(): never {
  throw new Error('Invalid verification read')
}

function reader(get: JiraGet, startedAt = Date.now()) {
  const deadline = startedAt + 25_000
  let requests = 0
  async function bounded<T>(action: () => Promise<T>): Promise<T> {
    const remaining = deadline - Date.now()
    if (remaining <= 0) invalidRead()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Verification timed out')), remaining)
      })
      return await Promise.race([Promise.resolve().then(action), timeout])
    } finally {
      clearTimeout(timer)
    }
  }

  async function read(path: string, query?: Parameters<JiraGet>[1]) {
    if (++requests > 64) invalidRead()
    const response = await bounded(() => get(path, query))
    if ([401, 403, 404].includes(response.status)) throw new ReadDenied()
    const body = object(response.body)
    if (response.status !== 200 || !body) invalidRead()
    return body
  }
  return { bounded, read }
}

type Read = ReturnType<typeof reader>['read']
const hasWarnings = (value: unknown) => value !== undefined && (!Array.isArray(value) || value.length > 0)

async function readIssues(read: Read, path: string, parameters: Record<string, string>, allowed?: ReadonlySet<Id>) {
  const issues = new Map<Id, Record<string, unknown>>()
  const seen = new Set<string>()
  let nextPageToken: string | undefined
  do {
    const page = await read(path, {
      ...parameters, maxResults: String(batchSize), ...(nextPageToken ? { nextPageToken } : {}),
    })
    if (!Array.isArray(page.issues) || hasWarnings(page.warnings) || hasWarnings(page.warningMessages) ||
        (page.isLast !== undefined && typeof page.isLast !== 'boolean')) invalidRead()
    for (const value of page.issues) {
      const row = object(value)
      const id = readId(row?.id)
      if (!row || !id || issues.has(id) || (allowed && !allowed.has(id))) invalidRead()
      issues.set(id, row)
      if (issues.size > maxIssues) throw new IssueLimitReached()
    }
    const token = page.nextPageToken
    if (token === undefined || token === null) {
      if (page.isLast === false || (token === undefined && page.isLast !== true)) invalidRead()
      nextPageToken = undefined
    } else {
      if (page.isLast === true || typeof token !== 'string' || !token.trim() || token.length > 4096 || seen.has(token)) invalidRead()
      seen.add(token)
      nextPageToken = token
    }
  } while (nextPageToken !== undefined)
  return issues
}

async function scopedIssues(read: Read, path: string, ids: readonly Id[], fields = 'key') {
  const result = new Map<Id, Record<string, unknown>>()
  for (let start = 0; start < ids.length; start += batchSize) {
    const allowed = new Set(ids.slice(start, start + batchSize))
    if (![...allowed].every(isJiraId)) invalidRead()
    const idList = [...allowed].join(',')
    const page = await readIssues(read, path, {
      jql: `id in (${idList})`, fields, reconcileIssues: idList,
      ...(path === searchPath ? { failFast: 'true' } : { validateQuery: 'true' }),
    }, allowed)
    for (const [id, issue] of page) result.set(id, issue)
  }
  return result
}

async function configMatches(read: Read, board: BoardEvidence) {
  const current = await read(`${agile}/board/${board.id}/configuration`)
  const columns = object(current.columnConfig)?.columns
  if (readId(current.id) !== board.id || !Array.isArray(columns)) invalidRead()
  if (readId(object(current.filter)?.id) !== board.filterId || columns.length !== board.columns.length) return false
  return columns.every((column, index) => {
    const statuses = object(column)?.statuses
    if (!Array.isArray(statuses)) invalidRead()
    const ids = statuses.map(status => readId(object(status)?.id))
    return ids.every(id => id !== undefined) && ids.sort().join(',') === [...board.columns[index]].sort().join(',')
  })
}

function currentSprint(fields: Record<string, unknown> | undefined): Id | null | undefined {
  if (fields?.sprint === null) return null
  const sprint = object(fields?.sprint)
  if (sprint?.state === 'active' || sprint?.state === 'future') return readId(sprint.id)
  return undefined
}

export function verificationKey(snapshot: Snapshot, boardId: Id) {
  const scope = createHash('sha256').update(JSON.stringify([snapshot.owner, snapshot.id])).digest('hex')
  return `verification:${scope}:${boardId}`
}

function view({ verificationId, evidence, result }: VerificationObservation): ObservationView {
  return { verificationId, result, observedAt: evidence.observedAt, references: evidence.references,
    observed: observedOutcomes(evidence).outcomes }
}

export function makeVerificationService({ get, snapshots, repo, newId, now }: VerificationDeps) {
  return {
    async record(owner: string, { previewId, boardId, completedEvidence }: RecordVerificationInput): Promise<RecordVerificationReply> {
      try {
        const { read, bounded } = reader(get)
        const opened = await bounded(() => snapshots.open(owner, previewId))
        if (!('snapshot' in opened)) return opened
        if (opened.state !== 'closed') return { state: 'incomplete', reasons: ['verification-sprint-open'] }

        const snapshot = opened.snapshot
        const { selection, boards, issues } = snapshot.capture
        const board = boards.find(candidate => candidate.id === boardId)
        if (!isJiraId(boardId) || !board) return { state: 'incomplete', reasons: ['invalid-request'] }
        const sourcePath = `${software}/sprint/${selection.activeSprintId}/issue`
        const destinationPath = `${software}/sprint/${selection.destinationSprintId}/issue`
        const backlogPaths = selection.boardIds.map(id => `${software}/board/${id}/backlog`)
        const key = verificationKey(snapshot, boardId)
        const [discovery, previous, destination, configurations] = await Promise.all([
          readIssues(read, sourcePath, { fields: 'key' }), bounded(() => repo.read(key)),
          read(`${agile}/sprint/${selection.destinationSprintId}`), Promise.all(boards.map(item => configMatches(read, item))),
        ])
        if (!configurations.every(Boolean)) return configurationChanged
        if (readId(destination.id) !== selection.destinationSprintId ||
            !['future', 'active', 'closed'].includes(String(destination.state))) invalidRead()
        const activeDestination = destination.state !== 'closed'
        const normalizedOperatorEvidence = completedEvidence === undefined ? undefined : readCompletedEvidence(completedEvidence)
        if (completedEvidence !== undefined && !normalizedOperatorEvidence) return invalidCompletedEvidence
        const locked = new Set(issues.map(issue => issue.id))
        const candidates = [...new Set([...locked, ...discovery.keys()])].sort()
        if (candidates.length > maxIssues) return issueLimitReached
        const submitted = new Set(normalizedOperatorEvidence?.issueIds)
        if ([...submitted].some(id => !locked.has(id) && !discovery.has(id))) return invalidCompletedEvidence
        const attributableIds = [...new Set([...locked, ...submitted])].sort()

        const [source, target, ...backlogs] = await Promise.all([
          scopedIssues(read, sourcePath, attributableIds, 'status,sprint'),
          activeDestination ? scopedIssues(read, destinationPath, attributableIds) : Promise.resolve(new Map()),
          ...backlogPaths.map(path => scopedIssues(read, path, attributableIds)),
        ])
        const backlog = new Set(backlogs.flatMap(issues => [...issues.keys()]))
        const finalColumn = board.columns.at(-1) ?? []
        const evidence = {
          currentDestinationIds: [] as Id[], backlogIds: [] as Id[], completedIds: [] as Id[],
          observedAt: now(), stable: false, references: [] as string[],
        }
        const outsideTarget: [Id, Id][] = []
        // A historical source association alone cannot attribute an unlocked issue to the close.
        let completeCoverage = candidates.length === attributableIds.length
        let nativeCompletion = false
        for (const id of attributableIds) {
          const fields = object(source.get(id)?.fields)
          const sprint = currentSprint(fields)
          const status = readId(object(fields?.status)?.id)
          const atDestination = target.has(id)
          const inBacklog = backlog.has(id)
          const inFinalColumn = Boolean(status && finalColumn.includes(status))
          const operatorConfirmed = submitted.has(id)
          const inCurrentSprint = sprint !== null && sprint !== undefined
          const contradiction = (atDestination && inBacklog) || (inBacklog && (inCurrentSprint || inFinalColumn)) ||
            (atDestination && sprint !== undefined && sprint !== selection.destinationSprintId)
          if (operatorConfirmed && ((!locked.has(id) && !source.has(id)) || atDestination || inBacklog ||
              inCurrentSprint || (status && !inFinalColumn))) {
            return invalidCompletedEvidence
          }
          if (contradiction || (!source.has(id) && !operatorConfirmed)) {
            completeCoverage = false
          } else if (atDestination) {
            evidence.currentDestinationIds.push(id)
          } else if (inBacklog) {
            evidence.backlogIds.push(id)
          } else if (operatorConfirmed || (sprint === null && inFinalColumn)) {
            evidence.completedIds.push(id)
            nativeCompletion ||= sprint === null && inFinalColumn
          } else if (inCurrentSprint && sprint !== selection.destinationSprintId && sprint !== selection.activeSprintId) {
            outsideTarget.push([id, sprint])
          } else {
            completeCoverage = false
          }
        }

        evidence.references.push(
          `Jira source sprint ${selection.activeSprintId} (attribution and current issue fields)`,
          `Jira ${activeDestination ? 'current destination' : 'closed destination'} sprint ${selection.destinationSprintId}`,
          ...selection.boardIds.map(id => `Jira backlog on board ${id}`),
        )
        if (nativeCompletion) evidence.references.push(`Jira current status and sprint fields for completion on board ${boardId}`)
        if (normalizedOperatorEvidence) evidence.references.push(`Operator-confirmed Jira completed-work report · ${normalizedOperatorEvidence.reference}`)
        const signature = completeCoverage && activeDestination ? createHash('sha256').update(JSON.stringify([
          attributableIds, evidence.currentDestinationIds, evidence.backlogIds, evidence.completedIds, outsideTarget,
          normalizedOperatorEvidence ? [[...submitted].sort(), normalizedOperatorEvidence.reference] : null,
        ])).digest('hex') : null
        evidence.stable = signature !== null && previous.latest?.signature === signature
        const result = compareOutcomes(snapshot, boardId, evidence)
        const verificationId = newId()
        await bounded(() => repo.append(key, previous, { verificationId, evidence, result, attributableIds, signature }))
        return { verificationId, result }
      } catch (error) {
        if (isJiraConsentError(error)) throw error
        if (error instanceof IssueLimitReached) return issueLimitReached
        return error instanceof ReadDenied ? access : requestFailed
      }
    },

    async load(snapshot: Snapshot, startedAt?: number): Promise<VerificationView[] | Unavailable> {
      try {
        const { read, bounded } = reader(get, startedAt)
        const locked = new Set(snapshot.capture.issues.map(issue => issue.id))
        const entries = await Promise.all(snapshot.capture.selection.boardIds.map(async boardId => {
          const key = verificationKey(snapshot, boardId)
          const { latest, settledMismatch } = await bounded(() => repo.read(key))
          return { boardId, latest, settledMismatch }
        }))
        const extraIds = [...new Set(entries.flatMap(({ latest, settledMismatch }) =>
          [...(latest?.attributableIds ?? []), ...(settledMismatch?.attributableIds ?? [])].filter(id => !locked.has(id))))]
        const visible = await scopedIssues(read, searchPath, extraIds)
        if (visible.size < extraIds.length) return access
        return entries.flatMap(({ boardId, latest, settledMismatch }) => {
          const mismatch = settledMismatch ? view(settledMismatch) : undefined
          const current = latest ? view(latest) : mismatch
          return current ? [{ boardId, latest: current, ...(mismatch ? { settledMismatch: mismatch } : {}) }] : []
        })
      } catch (error) {
        if (isJiraConsentError(error)) throw error
        return error instanceof ReadDenied ? access : requestFailed
      }
    },
  }
}
