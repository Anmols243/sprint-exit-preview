import { exclusiveRecordWrite, makeEntityWriteLockStore, type WriteLockStore } from './previews/write-lock'
import { deleteOwnedPreview, type DeletionStore, type DeleteReply } from './previews/deletion'
import { randomUUID } from 'node:crypto'
import { kvs } from '@forge/kvs'
import { makeResolver, type Request } from '@forge/resolver'
import { listChoices, type ChoiceInput } from './jira/capture'
import { jiraGetAsCaller } from './jira/transport'
import type { ChoiceResult, Decision, Incomplete, Prediction, Selection, Stale, Unavailable } from './preview/types'
import { fingerprint, makeSnapshotService, readSelection, review, type Snapshot, type SnapshotDeps, type SnapshotRepo, type SnapshotService } from './previews/snapshots'
import { isJiraId } from './verification/compare'
import { jiraVerificationGet, makeVerificationRepo, makeVerificationService, readCompletedEvidence, type RecordVerificationInput, type RecordVerificationReply, type VerificationRepo, type VerificationView } from './verification/record'

const access = { state: 'unavailable', reason: 'access' } as const
const invalidRequest = { state: 'incomplete', reasons: ['invalid-request'] } as const
const forgeDeletionStore: DeletionStore = {
  get: key => kvs.get(key),
  insert: (key, value) => kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' }),
  delete: key => kvs.delete(key),
}

const forgeSnapshotRepo: SnapshotRepo = {
  get: key => kvs.get<Snapshot>(key),
  put: (key, snapshot) => kvs.set(key, snapshot, { keyPolicy: 'FAIL_IF_EXISTS' }),
}
const forgeVerificationRepo = makeVerificationRepo({
  get: key => kvs.get(key),
  insert: (key, slot) => kvs.set(key, slot, { keyPolicy: 'FAIL_IF_EXISTS' }),
})

function payloadFields(payload: unknown): Record<string, unknown> {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : {}
}

export function isAccountId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9:_-]{1,128}$/.test(value)
}

function isPreviewId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
}

function isReviewedHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
}

function renderDecision({ boardId, member, outcome, reason }: Decision): Decision {
  return { boardId, member, outcome, reason }
}

function renderPrediction(prediction: Prediction): Prediction {
  return {
    rows: prediction.rows.map(({
      issue: { id, key, statusId, statusName, kind, hasRelevantSubtasks },
      decisions: [first, second],
    }) => ({
      issue: { id, key, statusId, statusName, kind, hasRelevantSubtasks },
      decisions: [renderDecision(first), renderDecision(second)],
    })),
    changedIds: prediction.changedIds,
    unresolvedIds: prediction.unresolvedIds,
  }
}

type PreviewHandlerDeps = Omit<SnapshotDeps, 'repo'> & {
  writeLocks?: WriteLockStore
  deletionStore?: DeletionStore
  repo?: SnapshotRepo
  verificationRepo?: VerificationRepo
  verificationGet?: SnapshotDeps['get']
}

export type ReviewReply = {
  state: 'ready'
  selection: Selection
  boardLabels: readonly [string, string]
  prediction: Prediction
  reviewedHash: string
} | (Incomplete & { partial?: Prediction }) | Unavailable | Stale

export type LockReply = Awaited<ReturnType<SnapshotService['lock']>>
export type OpenReply = {
  state: 'fresh' | 'closed'
  id: string
  savedAt: string
  selection: Selection
  boardLabels: readonly [string, string]
  prediction: Prediction
  verification?: readonly VerificationView[]
} | Incomplete | Unavailable | Stale

export type PreviewResolver = {
  deletePreview: (input: { id: string; confirmed: true }) => DeleteReply
  listChoices: (input: ChoiceInput) => ChoiceResult
  review: (input: Selection) => ReviewReply
  lock: (input: { selection: Selection; reviewedHash: string }) => LockReply
  open: (input: { id: string }) => OpenReply
  recordVerification: (input: RecordVerificationInput) => RecordVerificationReply
}

export function makePreviewHandlers({ writeLocks = makeEntityWriteLockStore(), deletionStore = forgeDeletionStore, repo = forgeSnapshotRepo, verificationRepo = forgeVerificationRepo, verificationGet, ...deps }: PreviewHandlerDeps) {
  const snapshots = makeSnapshotService({ ...deps, repo })
  const verification = makeVerificationService({
    ...deps, get: verificationGet ?? jiraVerificationGet(deps.get), snapshots, repo: verificationRepo,
  })
  return {
    review: async ({ payload, context }: Request<unknown>): Promise<ReviewReply> => {
      if (!isAccountId(context.accountId)) return access
      const selection = readSelection(payload)
      if (!selection) return invalidRequest
      const result = await review(deps.get, selection, deps.evidence, deps.validateCapture)
      if (result.state === 'incomplete') {
        return {
          state: result.state, reasons: result.reasons,
          ...(result.partial ? { partial: renderPrediction(result.partial) } : {}),
        }
      }
      if (result.state !== 'ready') return result

      const { capture, prediction } = result
      const [first, second] = capture.boards
      return {
        state: result.state, selection, boardLabels: [first.label, second.label] as const,
        prediction: renderPrediction(prediction), reviewedHash: fingerprint(capture),
      }
    },

    lock: ({ payload, context }: Request<unknown>) => {
      if (!isAccountId(context.accountId)) return access
      const { selection: submittedSelection, reviewedHash } = payloadFields(payload)
      const selection = readSelection(submittedSelection)
      if (!selection || !isReviewedHash(reviewedHash)) return invalidRequest
      return snapshots.lock(context.accountId, selection, reviewedHash)
    },

    open: async ({ payload, context }: Request<unknown>): Promise<OpenReply> => {
      const startedAt = Date.now()
      if (!isAccountId(context.accountId)) return access
      const { id } = payloadFields(payload)
      if (!isPreviewId(id)) return invalidRequest
      const result = await snapshots.open(context.accountId, id)
      if (!('snapshot' in result)) return result

      const { capture, prediction, savedAt } = result.snapshot
      const [first, second] = capture.boards
      const observations = result.state === 'closed' ? await verification.load(result.snapshot, startedAt) : []
      if (!Array.isArray(observations)) return observations
      return {
        state: result.state, id, savedAt, selection: capture.selection,
        boardLabels: [first.label, second.label] as const, prediction: renderPrediction(prediction),
        ...(observations.length ? { verification: observations } : {}),
      }
    },

    deletePreview: async ({ payload, context }: Request<unknown>): Promise<DeleteReply> => {
      if (!isAccountId(context.accountId)) return access
      const { id, confirmed } = payloadFields(payload)
      if (!isPreviewId(id)) return access
      if (confirmed !== true) return { state: 'incomplete', reasons: ['confirmation-required'] }
      return deleteOwnedPreview(deletionStore, writeLocks, context.accountId, id)
    },

    recordVerification: async ({ payload, context }: Request<unknown>) => {
      if (!isAccountId(context.accountId)) return access
      const { previewId, boardId, completedEvidence } = payloadFields(payload)
      if (!isPreviewId(previewId) || !isJiraId(boardId)) return invalidRequest
      const completed = completedEvidence === undefined ? undefined : readCompletedEvidence(completedEvidence)
      if (completedEvidence !== undefined && !completed) {
        return { state: 'incomplete', reasons: ['invalid-completion-evidence'] } as const
      }
      try {
        return await exclusiveRecordWrite(writeLocks, context.accountId, previewId,
          () => verification.record(context.accountId as string, { previewId, boardId, completedEvidence: completed }))
      } catch { return { state: 'unavailable', reason: 'request-failed' } as const }
    },
  }
}

export function makeHandler(deps: PreviewHandlerDeps) {
  return makeResolver({
    health: (): { available: true } => ({ available: true }),
    listChoices: ({ payload }: Request<unknown>) => listChoices(deps.get, payload ?? {}, deps.evidence),
    ...makePreviewHandlers(deps),
  })
}

export const handler = makeHandler({
  get: jiraGetAsCaller(),
  evidence: { destinationFromCallerReads: true },
  now: () => new Date().toISOString(),
  newId: randomUUID,
})
