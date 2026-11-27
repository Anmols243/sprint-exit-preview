import { makeResolver } from '@forge/resolver'
import { listChoices } from './jira/capture'
import { jiraGetAsCaller } from './jira/transport'

export const handler = makeResolver({
  health: (): { available: true } => ({ available: true }),
  listChoices: ({ payload }: { payload?: Parameters<typeof listChoices>[1] }) =>
    listChoices(jiraGetAsCaller(), payload ?? {}),
})
