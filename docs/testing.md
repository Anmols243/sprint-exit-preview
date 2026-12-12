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
