# Testing

Run `npm test` for the Vitest suite. To run a single file, use `npm test -- tests/jira-capture.test.ts`.

| Area | Test files |
| --- | --- |
| Caller-visible capture, eligibility, and limits | [Capture](../tests/jira-capture.test.ts), [stress harness](../tests/stress.test.ts) |
| Expected outcomes and UI presentation | [Predictor](../tests/predict.test.ts), [preview view](../tests/preview-view.test.ts) |
| Lock, reopen, and post-close results | [Snapshots](../tests/snapshots.test.ts), [verification](../tests/verification.test.ts) |
| Manifest, permission docs, and development read probe | [Manifest](../tests/manifest.test.ts), [permission table](../tests/permissions-docs.test.ts), [development probe](../tests/dev-probe.test.ts) |

Set `CHROMIUM_PATH` to an installed Edge or Chromium executable, then run `npm run test:status-browser`. The script builds the status Frame and checks it in a local browser. Jira-hosted screen-reader behavior requires a separate live check.

For a disposable Jira walkthrough, follow the [quick start](quick-start.md). Use the [judge trial protocol](judge-setup.md) when collecting independent Jira outcomes. The [native results ledger](native-results.md) records the scope and limitations of prior observations.

## Supported-scope coverage

These are local tests with modeled Jira responses. [Native results](native-results.md) records separate live evidence.

| Supported today | Test coverage and evidence boundary |
| --- | --- |
| One active sprint shared by two accessible company-managed Scrum boards in one Jira project | [Capture](../tests/jira-capture.test.ts): “reviews the modeled SER split through the standard resolver” covers the selected pair and shared sprint; “rejects selected SER boards when one is %s” covers a missing or Kanban board. The `team-managed` fixture rejects non-classic scope. |
| Both filters use project equality, with an optional single label equality and optional Rank sorting | [Capture](../tests/jira-capture.test.ts): the modeled SER split covers project-only plus single-label predicates. “accepts %s through the standard resolver” covers two project-only filters without sorting and with Rank ASC/DESC. This tests eligibility, not Jira's sort output. The production SER test rejects a saved `project IN` clause. |
| Matching ordered columns and mapped status IDs | [Capture](../tests/jira-capture.test.ts): the modeled SER comparison uses identical maps. The `different-ordered-status-maps` and `duplicate-mapping` fixtures return `mapping-mismatch` and `mapping-invalid`, respectively. |
| One existing future sprint that Jira evidence verifies for both boards, with a distinct destination name | [Capture](../tests/jira-capture.test.ts): modeled SER verifies a shared future, and missing-from-one-board and conflicting-origin cases fail closed. The same-name/different-ID fixture checks identity; live F08/H03 are excluded because operators could not distinguish the destinations in Jira. |
| Up to 200 caller-visible standard issues with supported status and subtask evidence | [Capture](../tests/jira-capture.test.ts): “allows exactly 200 distinct caller-visible issues across all three reads,” the `201-visible-issues` fixture, and positive level-zero issue metadata. [Stress](../tests/stress.test.ts): 201/202 return zero rows and no save; 200 mixed issues retain explicit unresolved rows and block locking. |
| Locking a complete comparison when both boards include all reviewed issues | [Capture](../tests/jira-capture.test.ts): SXQ-6 returns an unresolved Mobile outcome and refuses a direct server lock with the prior review hash. Full membership still allows Ready. [Snapshots](../tests/snapshots.test.ts): an ambiguous legacy active preview cannot reopen as fresh. Closed historical predictions remain available for verification. |

## Release test plan

| Path | Acceptance and coverage |
| --- | --- |
| Discover and compare | Use the supported two-board fixture with a distinct future sprint. Compare exact issue sets independently in native Jira. Denials, missing pages, incompatible mappings and unsupported subtasks must block a complete lock. Local capture and stress tests exercise these branches. |
| Review, lock and reopen | Reject drift after review. Check that another owner gets the same unavailable result as a missing record, and that loss of Jira access suppresses saved details. Use the snapshot and resolver tests for regressions. |
| Native close and verify | Use the [judge setup](judge-setup.md) on disposable data. Keep Pending until complete observations agree. Record what Jira shows independently and preserve any mismatch or excluded case in the [native results](native-results.md). |
| Owner deletion | Exercise confirmation and cancel, linked history removal, no Jira writes, generic denial, partial failure and retry, and delete/verify concurrency. Use [deletion](../tests/deletion.test.ts), [write lock](../tests/write-lock.test.ts), [stress](../tests/stress.test.ts), and [preview view](../tests/preview-view.test.ts) tests. The development UI pass and production coverage boundary are in the [release evidence](release-evidence.md). |
| Status announcements | The local browser check exercises the Frame live region. It does not establish the behavior of assistive technology in the Jira host. |

A release candidate passes local verification when clean install, typecheck, the full suite, and the status build pass. A live trial passes only when its recorded evidence meets the judge protocol for the named build, site, caller and fixture. Same-name future destinations are unsupported and excluded from acceptance. Timing and comparison claims require their own evidence.

## Open questions

- Can a safe live N02 run induce a second-page Jira read failure? The harness already covers it. Live N02 remains open on both sites.
- When can an independent-site, uncoached cold-admin trial, paired benchmark, or hands-on incumbent comparison be recorded?
- When can production UI deletion, hosted lock recovery, Jira screen-reader playback, and phone-width layout be checked separately?
