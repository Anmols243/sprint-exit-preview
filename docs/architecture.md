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
