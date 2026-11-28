import { randomUUID } from 'node:crypto'
import { kvs } from '@forge/kvs'
import { makeResolver, type Request } from '@forge/resolver'
import { listChoices } from './jira/capture'
import { jiraGetAsCaller } from './jira/transport'
import type { Decision, Prediction } from './preview/types'
import { fingerprint, makeSnapshotService, readSelection, review, type Snapshot, type SnapshotDeps, type SnapshotRepo } from './previews/snapshots'

const access = { state: 'unavailable', reason: 'access' } as const
const invalidRequest = { state: 'incomplete', reasons: ['invalid-request'] } as const
const forgeSnapshotRepo: SnapshotRepo = {
  get: key => kvs.get<Snapshot>(key),
  put: (key, snapshot) => kvs.set(key, snapshot, { keyPolicy: 'FAIL_IF_EXISTS' }),
}

function payloadFields(payload: unknown): Record<string, unknown> {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : {}
}

function isAccountId(value: unknown): value is string {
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

type PreviewHandlerDeps = Omit<SnapshotDeps, 'repo'> & { repo?: SnapshotRepo }

export function makePreviewHandlers({ repo = forgeSnapshotRepo, ...deps }: PreviewHandlerDeps) {
  const snapshots = makeSnapshotService({ ...deps, repo })
  return {
    review: async ({ payload, context }: Request<unknown>) => {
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

    open: async ({ payload, context }: Request<unknown>) => {
      if (!isAccountId(context.accountId)) return access
      const { id } = payloadFields(payload)
      if (!isPreviewId(id)) return invalidRequest
      const result = await snapshots.open(context.accountId, id)
      if (result.state !== 'fresh' && result.state !== 'closed') return result

      const { capture, prediction, savedAt } = result.snapshot
      const [first, second] = capture.boards
      return {
        state: result.state, id, savedAt, selection: capture.selection,
        boardLabels: [first.label, second.label] as const, prediction: renderPrediction(prediction),
      }
    },
  }
}

export function makeHandler(deps: PreviewHandlerDeps) {
  return makeResolver({
    health: (): { available: true } => ({ available: true }),
    listChoices: ({ payload }: { payload?: Parameters<typeof listChoices>[1] }) =>
      listChoices(deps.get, payload ?? {}),
    ...makePreviewHandlers(deps),
  })
}

export const handler = makeHandler({
  get: jiraGetAsCaller(),
  now: () => new Date().toISOString(),
  newId: randomUUID,
})
