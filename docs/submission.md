# Devpost submission draft

Production v3.7.0 is deployed. Complete the disposable production walkthrough before submitting. Replace the installation and video placeholders in Devpost only.

## Tagline

Spot board coverage gaps before closing a shared Jira sprint. [README](../README.md#how-it-works)

## Features and functionality

Two boards can share a sprint and show different work. Sprint Exit compares caller-visible issue membership and status mappings for both boards. It shows the expected carryover and completion of supported work. It marks off-board outcomes **Unresolved** and blocks locking. [Predictor](../src/preview/predict.ts) | [Project page](../src/frontend/index.tsx)

Review the comparison and lock it before closing the sprint. The app rechecks the reviewed inputs before saving and checks Jira access again when reopening. Close the sprint in Jira, then compare the saved prediction with observed outcomes. Verification stays Pending until two consecutive complete observations agree. [Snapshot service](../src/previews/snapshots.ts) · [Verification resolver](../src/verification/record.ts) · [Judge walkthrough](quick-start.md#try-the-sample)

Two earlier Site B development closes matched their locked predictions. On four later production v3.6.0 QA closes, Jira moved the excluded issue to the selected future sprint despite the backlog prediction. Production v3.7.0 blocks that lock, with local regression coverage. [Earlier outcomes](native-results.md#predicted-and-observed-issue-sets) | [QA follow-up](release-evidence.md#local-carryover-guard-2026-12-14)

## How this project meets the main technology requirement

Sprint Exit runs on Atlassian Forge as a Jira project page. The manifest declares `jira:projectPage` with native UI Kit rendering, a `function` module for the resolver, the page resource, and a Frame resource for status announcements. Forge Bridge invokes the TypeScript resolver. [Manifest](../manifest.yml) · [Project page](../src/frontend/index.tsx) · [Resolver](../src/index.ts)

The resolver reads Jira Software board settings, sprint and membership data, and backlog evidence. It also reads Jira platform filters, projects, issue types, and issue search. These reads use the caller's Jira permissions. Forge KVS stores previews and verification observations. The `preview-write-lock` Custom Entity coordinates verification and deletion. [Jira transport](../src/jira/transport.ts) · [Verification reads](../src/verification/record.ts) · [Forge repositories](../src/index.ts) · [Write lock](../src/previews/write-lock.ts)

## Category

Apps for Software Teams. The project addresses a Jira Software sprint-close decision. [Scope and workflow](../README.md)

## Testing instructions

**Signed installation link:** [PASTE SIGNED PRODUCTION INSTALLATION LINK IN DEVPOST]

Install as a Jira site administrator on a disposable site. Follow the quick start to see the excluded issue block locking. Make the sample issue visible on both boards, review again, and lock. Close the disposable sprint from Mobile in Jira, reopen the preview, and compare the verification with Jira. [Quick start](quick-start.md#try-the-sample) | [Full judge setup](judge-setup.md)

## Supported scope

One shared active sprint, two accessible company-managed Scrum boards in the same Jira project, and one verified future destination with a unique name. Both filters use project equality with optional single-label equality and optional Rank sorting. Both boards need matching ordered status mappings. The limit is 200 caller-visible standard issues with supported status and subtask evidence. [Supported scope table](../README.md#supported-scope) · [Coverage map](testing.md#supported-scope-coverage)

## Privacy and owner deletion

The app stores the caller's account ID, Jira metadata, predictions, verification history, and optional report references in Forge storage. Saved records have no automatic expiry. The owner can permanently delete a preview and its linked history with explicit confirmation. When deletion is incomplete, retry with the same ID or contact support. Sprint Exit leaves Jira records unchanged. [Privacy and support](../README.md#privacy-and-support) · [Owner deletion instructions](judge-setup.md#owner-deletion) · [Deletion service](../src/previews/deletion.ts)

## Known limitations

The app can assess only caller-visible Jira evidence. An issue excluded from either board blocks locking. Unsupported issue evidence or incomplete reads can also prevent locking. Same-name destination choices are excluded. Rename a future sprint before attempting a close if Jira presents indistinguishable choices. [Limitations](../README.md#limitations) · [Excluded cases](verified-scenarios.md#excluded-from-supported-scope)

The guarded QA build passed the [disposable walkthrough](release-evidence.md#guarded-qa-acceptance-2026-12-15). The [production deployment](release-evidence.md#production-v370) still needs a fresh installation check. Other open checks are recorded in the ledger, including hosted lock recovery, live pagination failure, screen-reader playback, phone-width layout, and independent administrator and benchmark trials. [Test plan](testing.md#open-questions) | [Gate audit](native-results.md#gate-audit-and-open-work)

## Before submitting

- [ ] Review the final demo, publish it to YouTube and paste the video URL into Devpost.
- [ ] Open the video signed out and verify playback.
- [ ] Replace the installation placeholder privately in Devpost. Check that the link opens the intended production app.
- [ ] Check the judging instructions against the [quick start](quick-start.md) and retain the supported-scope and evidence limits.
- [ ] Select **Apps for Software Teams**, review the submitted fields, and submit from your Devpost account.
