import { makeResolver } from '@forge/resolver'

export const handler = makeResolver({
  health: (): { available: true } => ({ available: true }),
})
