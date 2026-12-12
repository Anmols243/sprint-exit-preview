---
phase: standalone-task-1-followup
reviewed: 2026-11-27T10:05:48Z
depth: standard
base: 027e085
head: 65acfe5
files_reviewed: 6
files_reviewed_list:
  - docs/jira-spike.md
  - docs/judge-setup.md
  - manifest.yml
  - package.json
  - tests/manifest.test.ts
  - tsconfig.json
findings:
  critical: 1
  warning: 0
  info: 0
  total: 1
status: issues_found
---

# Task 1 Follow-up: Code Review Report

> Historical review of the revision above. The [Task 1 caller matrix](../jira-spike.md#site-a-caller-route-matrix) records subsequent verification. The [Site B runbook](task-2-site-b.md) records later capture and snapshot acceptance.

**Reviewed:** 2026-11-27T10:05:48Z
**Depth:** standard
**Base / Head:** `027e085` / `65acfe5`
**Files Reviewed:** 6
**Status:** issues_found

## Summary

This review covered the changed application configuration, manifest contract test, and executable Jira evidence runbook. The prior fail-closed control-flow defect is fixed: every required-route failure now returns one `Incomplete` result. The production dependency override is also effective (`npm audit --omit=dev --package-lock-only` reports zero vulnerabilities), and the manifest test now allows only `read:` scopes.

The documented caller evidence properly distinguishes the two kinds of denial: the Site A denied observation is a Jira page/issue-access denial and is explicitly recorded as yielding no per-route Forge response; it is not presented as endpoint-level Forge denial evidence. Per-endpoint denials remain required and unverified. One success-path validation gap still permits the probe to certify incomplete evidence as collected.

## Narrative Findings (AI reviewer)

Direct review found the following blocker in the runnable documentation probe.

## Critical Issues

### CR-01 [BLOCKER]: Required board metadata and configuration responses can be malformed yet reported as collected

**File:** `C:/Users/Nitro 5/.codex/worktrees/46e1/Sprint Exit/docs/jira-spike.md:121-125, 140-188`

**Issue:** The probe only validates response shape for issue routes, sprint-list routes, and `project/full`. A `200` response of `{}` (or another object missing the required fields) from either `/board/{boardId}` or `/board/{boardId}/configuration` bypasses that check. It is appended as evidence with `undefined` board ID/type, filter ID, and columns, receives no pagination failure, and finally returns `Collected` at line 188. This contradicts the runbook's required rule that missing required fields make the result `Incomplete` (line 198), allowing the fixture run to claim complete board/type/filter/status-mapping evidence when none was obtained.

**Fix:** Add route-specific object and required-field guards before `evidence.push`, returning `incomplete(...)` for every missing field the runbook relies on. For example:

```ts
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

if (!isRecord(data)) return incomplete(`${path}: response is not an object`)

if (/\/board\/[^/]+$/.test(path) &&
  (typeof data.id !== 'number' || typeof data.type !== 'string')) {
  return incomplete(`${path}: missing board ID or type`)
}

if (path.endsWith('/configuration') &&
  (!isRecord(data.filter) || typeof data.filter.id !== 'string' ||
    !isRecord(data.columnConfig) || !Array.isArray(data.columnConfig.columns))) {
  return incomplete(`${path}: missing filter ID or column mapping`)
}
```

Validate the documented ID type against the actual Jira response (string or number) and extend the guards to each field that is required for the evidence record.

---

_Reviewed: 2026-11-27T10:05:48Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
