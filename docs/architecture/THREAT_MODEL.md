# Sprint Exit threat model

## Assets and boundaries

Forge KVS holds owner-linked previews, caller-visible Jira metadata, predictions, verification history, and optional report references. The Forge Custom Entity holds coordination tokens and acquisition times. Jira records remain under Jira permissions. The UI sends untrusted selections and preview IDs to Forge Bridge. The resolver uses Forge context for the account ID and caller-authorized reads for Jira. See the [architecture](../architecture.md) and [17-scope inventory](../permissions.md).

| Risk | Implemented control | Verification boundary |
| --- | --- | --- |
| Guessed preview ID or caller-supplied owner | Owner is derived from Forge context. Preview keys are owner-scoped, and missing and other-owner deletion return the same unavailable result. Reopen also rechecks current Jira access before disclosing saved details. | [Snapshot](../../tests/snapshots.test.ts) and [deletion](../../tests/deletion.test.ts) tests. |
| Bad or incomplete Jira evidence | Validate selections and use supported filters and mappings. Bound capture requests, visible issues and snapshot size. Incomplete results cannot be locked. Same-name destination choices stay outside supported operation. | [Capture harness](../../tests/jira-capture.test.ts). Live N02 remains unverified. |
| Accidental or partial deletion | Require explicit confirmation. Read back each removal before returning success. Serialize verification and deletion with a conditional owner/preview lock. Report failure if a partial delete cannot be confirmed. | [Write-lock tests](../../tests/write-lock.test.ts) and reported development UI pass. Production UI deletion and hosted crash recovery are open. |
| Disclosure in logs, support requests or distribution | Keep credentials, signed install URLs, and private Jira content out of docs and public support reports. The manifest declares no external app egress or remotes. | [Permissions](../permissions.md) and [release evidence](../release-evidence.md). |
| Excess work or stale evidence | Use capture and storage guards and require matching complete observations before settling verification. | The project has workload bounds. It has no documented app-specific per-user rate limiter or production benchmark. |

Reopen reauthorizes access to Jira evidence. An owner can still delete their stored preview after losing Jira access. Deletion removes the app's copy and linked references. It leaves Jira and the original report unchanged. Records have no automatic expiry. See the [privacy and support section](../../README.md#privacy-and-support).

## Open questions

Use the [test plan's open questions](../testing.md#open-questions) for live N02, cold-admin and benchmark evidence, Jira screen-reader playback, phone-width layout, and hosted deletion tests.
