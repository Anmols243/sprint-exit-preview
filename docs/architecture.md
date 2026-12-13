# Architecture

Sprint Exit is a Jira project page built with Forge UI Kit. The [manifest](../manifest.yml) connects it to the [resolver](../src/index.ts). Keep the published [supported scope](../README.md#supported-scope) in view when changing any stage.

| Stage | Source | Responsibility |
| --- | --- | --- |
| Select and review | [UI](../src/frontend/index.tsx), [capture](../src/jira/capture.ts), [transport](../src/jira/transport.ts) | Discover caller-visible boards and sprints, validate inputs, and read issue evidence using Jira caller permissions. |
| Predict | [Predictor](../src/preview/predict.ts) | Compare verified membership and ordered status mappings. Report unresolved cases when evidence cannot support an outcome. |
| Lock and reopen | [Snapshots](../src/previews/snapshots.ts), [resolver](../src/index.ts) | Recheck the reviewed input fingerprint before locking. Store the snapshot with the caller identity and recheck Jira access before returning saved details. |
| Verify | [Recording](../src/verification/record.ts), [comparison](../src/verification/compare.ts) | Compare the locked prediction against current Jira evidence after the operator closes the sprint. Save observations separately and settle a result after two complete observations agree. |
| Announce | [UI](../src/frontend/index.tsx), [status Frame](../src/frontend/status-frame/main.ts) | Send status updates to the Frame live region. |

Jira closure and edits happen in the native Jira interface. Forge key-value storage holds preview and verification records. [Permissions](permissions.md) covers the read scopes. [Configuration](configuration.md) lists the build and capture limits.

## System design

```mermaid
flowchart LR
    Caller[Jira user] --> Page[Forge UI Kit project page]
    Page -->|Forge Bridge invoke| Resolver[Forge resolver]
    Resolver -->|Caller-authorized reads| Jira[Jira REST]
    Resolver --> Predictor[Capture and deterministic prediction]
    Resolver --> KVS[Forge KVS previews and observations]
    Resolver --> Entity[Forge Custom Entity write lock]
    Page -->|Status messages| Frame[Status Frame live region]
    Operator[Jira sprint operator] -->|Native close| Jira
```

Bridge operations are `health`, `listChoices`, `review`, `lock`, `open`, `recordVerification`, and `deletePreview`. The [resolver](../src/index.ts) defines their payloads and result states. The project page has no app-owned HTTP routes. The [Jira transport](../src/jira/transport.ts) and [verification reads](../src/verification/record.ts) call Jira using caller permissions.

| Forge storage | Purpose and identity |
| --- | --- |
| KVS preview | Owner-scoped snapshot key with a hashed account ID and preview ID. Stores the selection, capture, and prediction. |
| KVS verification observations | Board-scoped history keyed from the preview and its owner, with individual observation revisions. Report references can be part of the stored evidence. |
| Custom Entity `preview-write-lock` | A hashed owner/preview key with string `token` and `acquiredAt` attributes. Conditional acquisition, stale reclaim and release serialize deletion with verification. The entity uses the default `by-key` index. |

Deletion validates owner and confirmation, walks both boards' observation histories newest-first, deletes the snapshot last, and reads back removals before reporting success. A partial interruption leaves the UI in a failure state and can be retried with the same preview ID. Records have no TTL. See the [threat model](architecture/THREAT_MODEL.md) for the visibility and identity boundary.

The [configuration guide](configuration.md) lists the capture request and visible-issue budgets and the snapshot size guard. Missing pages or conflicting inputs can make a preview Incomplete. Changes between review and lock can make it Stale. Reopen with insufficient Jira access suppresses saved details. Incomplete or unsettled post-close observations remain Pending. The supported scope and observed limits are documented in the [native results](native-results.md).

The standalone development resolver is for fixture probes. The deployed resolver derives eligibility from caller-visible Jira metadata. Forge UI Kit keeps the comparison on the Jira project page. The status Frame supplies the live region. The write lock uses conditional Custom Entity operations so a stale-lock retry cannot overwrite a competing holder.
