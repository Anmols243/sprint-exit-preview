# Sprint Exit threat model

The app trusts the account ID in Forge resolver context. UI selections and preview IDs are untrusted. Jira reads run with the caller's permissions, and Forge stores the caller-linked snapshot and verification history.

| Risk | Control and evidence |
| --- | --- |
| Guessed preview ID or lost Jira access | Preview keys are owner-scoped. Missing and other-owner deletions return the same response. Reopen checks current Jira access before returning details. [Snapshot tests](../../tests/snapshots.test.ts) |
| Incomplete inputs or excess work | Bound Jira reads, visible issues and snapshot size. Block locking when the comparison cannot be verified. [Capture tests](../../tests/jira-capture.test.ts) |
| Accidental, partial or competing deletion | Require confirmation, serialize deletion with verification, and confirm removals before reporting success. An owner can retry a partial delete using the same ID even after losing Jira access. [Deletion tests](../../tests/deletion.test.ts) and [lock tests](../../tests/write-lock.test.ts) |
| Data leaving the app boundary | The manifest grants no external egress or remotes. Keep signed links and private Jira material out of public support reports. [Permissions](../permissions.md) |

Deletion removes the stored preview and linked observations. Jira records and original reports stay in Jira. Saved records have no automatic expiry. Production deletion UI and hosted crash recovery are listed as open in the [test plan](../testing.md#open-questions).
