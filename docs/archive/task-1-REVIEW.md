---
phase: standalone-task-1
reviewed: 2026-11-27T00:39:21Z
depth: standard
base: 90f2751
head: c5a3135
files_reviewed: 10
files_reviewed_list:
  - .gitignore
  - manifest.yml
  - package.json
  - package-lock.json
  - tsconfig.json
  - src/index.ts
  - src/frontend/index.tsx
  - tests/manifest.test.ts
  - docs/jira-spike.md
  - docs/judge-setup.md
findings:
  critical: 2
  warning: 1
  info: 0
  total: 3
status: issues_found
---

# Task 1: Code Review Report

> Historical review of the revision above. The [Task 1 caller matrix](../jira-spike.md#site-a-caller-route-matrix) records subsequent verification. The [Site B runbook](task-2-site-b.md) records later capture and snapshot acceptance.

**Reviewed:** 2026-11-27T00:39:21Z
**Depth:** standard
**Base / Head:** `90f2751` / `c5a3135`
**Files Reviewed:** 10
**Status:** issues_found

## Summary

The Forge manifest, resolver, and health UI form a coherent scaffold, and `npm run typecheck` plus `npm test` pass. The runnable Jira probe does not enforce its documented incomplete-result contract, its production dependency lock contains a known high-severity XSS-vulnerable package, and the manifest test does not prevent all destructive scopes from being introduced.

## Critical Issues

### CR-01 [BLOCKER]: Probe continues after a required read or pagination failure

**File:** `C:/Users/Nitro 5/.codex/worktrees/46e1/Sprint Exit/docs/jira-spike.md:79-89, 124-153`
**Issue:** The documented contract says that a failed/partial required read makes the result **Incomplete** and that the probe stops. Several error paths only `break` the current `while` loop or log a warning after `page = ''`; the outer `for` loop then performs and logs the remaining reads. There is no result state returned to the caller. This can leave a mixed transcript of successful and failed data that looks like a completed evidence run, so it cannot reliably establish the caller-read contract or the required failure behavior.

**Fix:** Make every required-read, repeated-page, malformed-pagination, and unexpected-status path return one common `incomplete(...)` result from `collect`, and only emit/use collected data when that result is complete. For example:

```ts
type ProbeResult = { status: 'complete' } | { status: 'incomplete'; reason: string }

const incomplete = (reason: string): ProbeResult => ({ status: 'incomplete', reason })

if (!response.ok) return incomplete(`${path}: HTTP ${response.status}`)
if (requested.has(page)) return incomplete(`${path}: repeated page`)
// Return incomplete(...) for every pagination-consistency branch as well.
```

### CR-02 [BLOCKER]: Locked production dependency graph contains known high-severity vulnerabilities

**File:** `C:/Users/Nitro 5/.codex/worktrees/46e1/Sprint Exit/package.json:10-13`
**Also:** `C:/Users/Nitro 5/.codex/worktrees/46e1/Sprint Exit/package-lock.json:6470-6474`
**Issue:** The pinned Forge UI dependencies resolve `prosemirror-view@1.41.5`. `npm audit --omit=dev --package-lock-only` reports it as high severity (GHSA-c8x8-7fp4-3x9w, XSS in paste handling) and reports nine high findings overall in the production graph, including the direct `@forge/bridge@7.4.0` and `@forge/react@12.6.0` paths. Shipping this dependency set carries a known security exposure even though the current scaffold renders only `Text`.

**Fix:** Upgrade the direct Forge packages to a compatible release whose resolved graph contains `prosemirror-view >= 1.42.3` and no remaining high audit findings, regenerate `package-lock.json`, then require a clean `npm audit --omit=dev --package-lock-only` result before deploying.

## Warnings

### WR-01 [WARNING]: Manifest test permits non-write destructive scopes

**File:** `C:/Users/Nitro 5/.codex/worktrees/46e1/Sprint Exit/tests/manifest.test.ts:16`
**Issue:** The test only rejects scopes beginning with `write:`. Forge has other mutating scope families such as `delete:`; a future destructive permission would pass this contract despite the task and runbook requiring a read-only probe.

**Fix:** Assert the exact allowlist of current read scopes, or at minimum assert that every scope starts with `read:`:

```ts
expect(manifest.permissions.scopes).toEqual([
  'read:board-scope:jira-software',
  'read:board-scope.admin:jira-software',
  'read:project:jira',
  'read:sprint:jira-software',
  'read:issue-details:jira',
  'read:jql:jira',
])
```

---

_Reviewed: 2026-11-27T00:39:21Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
