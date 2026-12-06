import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parse } from 'yaml'

test('registers a native project page on the supported runtime', () => {
  const manifest = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'))

  expect(manifest.app.runtime.name).toBe('nodejs24.x')
  expect(manifest.modules['jira:projectPage'][0]).toMatchObject({
    render: 'native',
    resource: 'main',
    resolver: { function: 'resolver' },
  })
  expect(manifest.modules.function).toContainEqual({ key: 'resolver', handler: 'index.handler' })
  expect(manifest.resources).toContainEqual({ key: 'main', path: 'src/frontend/index.tsx' })
  expect(manifest.resources).toContainEqual({ key: 'status-frame', path: 'dist/status-frame' })
  expect(manifest.permissions.scopes).toContain('read:jira-work')
  expect(manifest.permissions.scopes.filter((scope: string) => !scope.startsWith('read:'))).toEqual(['storage:app'])
})
