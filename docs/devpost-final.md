# Sprint Exit Preview for Jira

<!-- Keep the signed judge link private. Insert it only in the submission. -->

## Tagline

Spot board coverage gaps before closing a shared Jira sprint.

## Problem and audience

Sprint Exit is for Scrum leads and Jira admins who use several boards for one sprint. A board filter can hide work that is still part of the sprint. That makes it easy to overlook an issue when reviewing what should carry forward. Sprint Exit compares the boards before closing and gives the team a saved record to check against Jira afterward.

## Features and functionality

- **Preview** compares issue membership and status mappings on two boards. It shows the expected carryover and completion of supported work. When a board excludes an issue, the preview shows **Unresolved** for that board and blocks locking.
- **Lock** saves the reviewed prediction after rechecking its inputs. Close the sprint in Jira, then reopen the saved preview.
- **Verify** compares the locked prediction with Jira's observed outcomes. The result stays Pending until two consecutive complete observations agree.

## How it differs

Sprint Exit gives the Scrum lead a place to review board coverage, save supported expectations, and verify the outcome after closing in Jira. The app reads Jira with the caller's permissions and leaves sprint closure and issue edits to the operator.

**Build with context. Ship with confidence.** Review the boards' actual membership and status mappings, then check the saved expectations against Jira.

## Evidence

The QA operator installed production v3.7.0 using the judge link. The operator reported that locking was disabled for the excluded issue. After the label was added, the comparison could be locked. Following closure in Jira, verification went from **Pending** to **Match**. [Production walkthrough](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/release-evidence.md#production-v370)

In two earlier development trials, one issue moved to the selected sprint, one went to backlog, and one completed on the Mobile run. On the All Engineering run, two moved forward and one completed. Both trials matched their saved previews. [Earlier outcomes](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#predicted-and-observed-issue-sets)

Four later QA closes using production v3.6.0 moved the excluded issue forward despite a backlog prediction in each case. The local regression tests cover the guard that blocks such a lock. [QA follow-up](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/release-evidence.md#local-carryover-guard-2026-12-14)

The release closure matrix records ten reported passes. Per-case builds and observed issue sets are still pending in the ledger. [Release closure matrix](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#native-closure-matrix)

## How this project meets the main technology requirement

Sprint Exit runs on Atlassian Forge as a Jira project page. The Forge manifest declares a Jira project page rendered in UI Kit, a TypeScript resolver function, and a Frame resource for status announcements. The resolver uses Jira Software and Jira platform APIs with the caller's permissions. Forge KVS stores saved previews and verification history. [Forge manifest](https://github.com/Anmols243/sprint-exit-preview/blob/main/manifest.yml)

## Category

Apps for Software Teams

## Testing instructions

Signed production installation link — [PASTE SIGNED INSTALLATION LINK HERE]

Install as a Jira site administrator on a disposable site. Follow the quick start and confirm that the excluded issue blocks locking. Add the sample label to include the issue on both boards, review again, and lock the result. Close the sample sprint from Mobile in Jira, reopen the preview, and compare verification with what Jira shows. [Quick start](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/quick-start.md)

## Scope and limitations

Sprint Exit requires Jira Software with company-managed Scrum.

Sprint Exit covers one shared active sprint, two accessible company-managed Scrum boards in one project, and one verified future destination. It requires matching status mappings and filters based on project equality, with optional single-label equality and Rank sorting. It checks up to 200 supported standard issues the caller can see. If either board excludes an issue, Sprint Exit marks that board's outcome **Unresolved** and disables **Lock preview**. Same-name destinations are outside the supported scope. If Jira presents indistinguishable choices, rename a future sprint before closing. [Open evidence in the repository](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#gate-audit-and-open-work)

## Privacy and owner deletion

Sprint Exit leaves Jira records unchanged. Forge storage holds the caller's account ID, Jira metadata, saved predictions, verification history, and optional report references. Records have no automatic expiry. The owner can permanently delete a saved preview and its linked verification history directly in Sprint Exit after confirming the action. [Privacy and support](https://github.com/Anmols243/sprint-exit-preview/blob/main/README.md#privacy-and-support)

## Demo video

[PASTE PUBLIC DEMO VIDEO LINK HERE]
