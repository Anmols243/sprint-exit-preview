import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

describe('Forge permissions documentation', () => {
  it('lists exactly one row per scope in the manifest', () => {
    const manifest = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'))
    const documentation = readFileSync(new URL('../docs/permissions.md', import.meta.url), 'utf8')
    const rows = [...documentation.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map(match => match[1])

    expect(rows.sort()).toEqual([...manifest.permissions.scopes].sort())
  })
})
