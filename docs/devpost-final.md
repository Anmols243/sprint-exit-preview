# Sprint Exit Preview for Jira

## Tagline

See where Jira issues will go before you close a shared sprint.

## Problem and audience

Sprint Exit is for Scrum leads and Jira admins who run several boards on one sprint. When those boards show different sets of work, the board used to close the sprint can change where an unfinished issue goes. A ticket the team planned to carry into the next sprint can silently land in the backlog instead. Once work falls into the backlog, it is easy to miss, and the team has to find it and replan it by hand.

## Features and functionality

- **Preview** compares two boards and shows which issues are expected to move to the future sprint, return to the backlog, or count as complete. Issues whose outcomes differ appear first, with the board membership and status mapping behind each result.
- **Lock** saves the reviewed prediction after rechecking its inputs. Close the sprint in Jira, then reopen the saved preview.
- **Verify** compares the locked prediction with Jira's observed outcomes. The result stays Pending until two consecutive complete observations agree.

## How it differs

Some Marketplace apps automate sprint closure and move work as part of closing. Sprint Exit predicts where each ticket will go before the close and verifies the result afterward. The Scrum lead still chooses the board and closes the sprint in Jira.

**Build with context. Ship with confidence.** Use the boards' actual membership and status mappings to choose a close path, then check the result against Jira.

## Evidence

Closing from Mobile sent one issue to the selected future sprint, one to the backlog, and counted one as complete. Closing an equivalent sprint from All Engineering sent two issues to the selected future sprint, none to the backlog, and counted one as complete. All six observed issue outcomes matched the locked predictions across those two development trials. [Observed Jira outcomes](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#predicted-and-observed-issue-sets)

The release closure matrix records ten reported passes. Per-case builds and observed issue sets are still pending in the ledger. [Release closure matrix](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#native-closure-matrix)

## How this project meets the main technology requirement

Sprint Exit runs on Atlassian Forge as a Jira project page. The Forge manifest declares a Jira project page rendered in UI Kit, a TypeScript resolver function, and a Frame resource for status announcements. The resolver uses Jira Software and Jira platform APIs with the caller's permissions. Forge KVS stores saved previews and verification history. [Forge manifest](https://github.com/Anmols243/sprint-exit-preview/blob/main/manifest.yml)

## Category

Apps for Software Teams

## Testing instructions

Signed production installation link — [PASTE SIGNED INSTALLATION LINK HERE]

Install as a Jira site administrator on a disposable site. Follow the quick start to create the sample project, boards, and sprints. Preview the two paths, make the sample change, review again, and lock the result. Close the sample sprint from Mobile in Jira, reopen the preview, and compare verification with what Jira shows. [Quick start](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/quick-start.md)

## Scope and limitations

Sprint Exit requires Jira Software with company-managed Scrum.

Sprint Exit covers one shared active sprint, two accessible company-managed Scrum boards in one project, and one verified future destination. It requires matching status mappings and filters based on project equality, with optional single-label equality and Rank sorting. It checks up to 200 supported standard issues the caller can see. If a completed issue has a status mapped to the final column but is outside either board's filter, the app marks that board's outcome **Unresolved** and disables **Lock preview**. Same-name destinations are outside the supported scope. If Jira presents indistinguishable choices, rename a future sprint before closing. [Open evidence in the repository](https://github.com/Anmols243/sprint-exit-preview/blob/main/docs/native-results.md#gate-audit-and-open-work)

## Privacy and owner deletion

Sprint Exit leaves Jira records unchanged. Forge storage holds the caller's account ID, Jira metadata, saved predictions, verification history, and optional report references. Records have no automatic expiry. The owner can permanently delete a saved preview and its linked verification history directly in Sprint Exit after confirming the action. [Privacy and support](https://github.com/Anmols243/sprint-exit-preview/blob/main/README.md#privacy-and-support)

## Demo video

[PASTE PUBLIC DEMO VIDEO LINK HERE]
