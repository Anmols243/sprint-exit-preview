import { makeResolver } from '@forge/resolver'
import { capturePreview } from './jira/capture'
import { jiraGetAsCaller } from './jira/transport'
import type { Selection } from './preview/types'

type ReadEvidence = { path: string; status: number; outcome: string }

export const handler = makeResolver({
  runCapture: async ({ payload }: { payload: Selection }) => {
    const read = jiraGetAsCaller()
    const routes: ReadEvidence[] = []
    const result = await capturePreview(async (path, query) => {
      const response = await read(path, query)
      const { status, body } = response
      const empty = body !== null && typeof body === 'object' &&
        (('issues' in body && Array.isArray(body.issues) && body.issues.length === 0) ||
          ('values' in body && Array.isArray(body.values) && body.values.length === 0) ||
          (Array.isArray(body) && body.length === 0))
      const outcome = status === 200 ? (empty ? 'empty response' : 'response received')
        : [401, 403, 404].includes(status) ? 'denied' : 'failed'
      routes.push({ path, status, outcome })
      return response
    }, payload)

    const summary = result.state === 'ready'
      ? { state: result.state, boards: result.capture.boards.map(({ id, memberIds }) => ({ id, memberIds })) }
      : result
    return { summary, routes }
  },
})
