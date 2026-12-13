# Sprint Exit product requirements

A Jira Software operator needs to decide which of two Scrum boards to close a shared sprint from. When board membership differs, the same unfinished issue can go to the backlog from one board and a future sprint from the other.

## Users and use cases

- A licensed Jira user with access to the boards, filters and issues compares destinations, reviews the changed issues first, and locks the prediction if the Jira inputs still match.
- A Jira operator with native sprint permissions closes the sprint in Jira. The preview owner reopens the saved prediction and checks caller-visible outcomes against it.
- The preview owner deletes a saved preview and its linked observations when they no longer need them. The deletion control requires confirmation and remains available after loss of access to the original Jira issues.
- A site administrator can install the Forge app and prepare a disposable judge fixture. Installation and Jira close permissions can belong to different people.

## Goals and non-goals

| Goal | Non-goal |
| --- | --- |
| Explain distinct predicted outcomes for two accessible company-managed Scrum boards in one Jira project. | Search hidden issues, support cross-project comparisons, or infer arbitrary JQL membership. |
| Lock supported comparisons after rechecking fresh evidence and verify native outcomes with two complete agreeing observations. | Close a sprint, move an issue, or force a settled result from incomplete Jira reads. |
| Delete the owner's saved preview and linked verification history with confirmation. | Alter Jira, delete another owner's records, or automatically expire records. |

Use the [supported scope](../../README.md#supported-scope). Both boards need compatible mappings and supported filters. The future sprint must be distinct and verified for both boards. The capture limit is 200 caller-visible issues.

## Acceptance evidence

The [judge protocol](../judge-setup.md) defines the exact outcome-set check, timing targets, and comprehension questions. Those are trial criteria. The [native results](../native-results.md) record outcomes and gaps. The [test plan](../testing.md) identifies the local coverage and the live checks still open.
