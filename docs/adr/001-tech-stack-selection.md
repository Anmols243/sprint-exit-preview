# Use a Forge project page, caller-scoped Jira reads and Forge storage

## Status and date

Implemented. Documented on 2026-12-13. The original stack selection date is unrecorded.

## Context

Sprint Exit needs Jira-native access, caller-visible evidence and persistent preview history. The app must leave Jira unchanged and handle overlapping verification and deletion.

## Decision

Use the native Forge UI Kit project page and a TypeScript resolver with Forge Bridge invocation. Use a bundled Frame for status announcements. Read Jira via Forge caller permissions and use a deterministic predictor. Keep snapshots and observations in Forge KVS. Use a conditional Custom Entity lock for verification and deletion.

The development fixture-specific eligibility path is not the production mechanism. The production resolver uses caller-visible Jira reads. Basic-KVS locking was replaced with a conditional entity implementation so retrying a stale lock cannot overwrite a competing holder. The status Frame carries live-region semantics where the documented UI Kit status experiment did not expose them in the host snapshot. [Architecture](../architecture.md) · [Native accessibility evidence](../native-results.md#status-announcement-accessibility) · [Lock evidence](../release-evidence.md)

## Consequences

The app uses Forge's resolver, runtime and storage limits and Jira's caller visibility. Local browser checks qualify the Frame only. Hosted accessibility and crash recovery still need separate evidence. CI uses Node 24, npm, TypeScript, Vitest and the Vite status build. See [development](../development.md) and [testing](../testing.md).

## Open questions

The repo does not record what hosting or data stores were evaluated before Forge was chosen.
