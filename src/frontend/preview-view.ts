import type { ReviewReply } from '../index'
import type { Prediction, PreviewRow } from '../preview/types'

export function previewRows(prediction?: Prediction): { changedRows: readonly PreviewRow[]; allRows: readonly PreviewRow[] } {
  const allRows = prediction?.rows ?? []
  const changedIds = new Set(prediction?.changedIds)
  return { changedRows: allRows.filter(row => changedIds.has(row.issue.id)), allRows }
}

export function toPreviewView(reply: ReviewReply): {
  state: ReviewReply['state']
  changedRows: readonly PreviewRow[]
  allRows: readonly PreviewRow[]
  canLock: boolean
} {
  const prediction = reply.state === 'ready' ? reply.prediction
    : reply.state === 'incomplete' ? reply.partial : undefined
  return {
    state: reply.state,
    ...previewRows(prediction),
    canLock: reply.state === 'ready',
  }
}
