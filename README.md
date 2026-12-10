# Sprint Exit Preview for Jira

Before closing a shared Jira sprint, compare how two Scrum boards would send visible issues to a future sprint, return them to the backlog, or count them as complete. Sprint Exit highlights issues whose expected destination changes with the closing board and shows the evidence behind each outcome.

## How it works

1. **Preview.** Select two closing boards, their shared active sprint, and an eligible future destination. Review the changed issues first, then the complete visible comparison.
2. **Lock.** Save the reviewed prediction. Sprint Exit checks the current Jira inputs again and refuses to lock a stale or incomplete comparison.
3. **Verify.** Close the sprint in Jira's native interface, reopen the saved preview, and compare its prediction with caller-visible Jira evidence. Verification stays pending until two complete observations agree. Settled mismatches remain visible.

Sprint Exit reads Jira using your permissions. It saves previews and verification history in Atlassian Forge storage. Closing sprints and correcting issues take place in Jira.

## Install

Ask the app owner for the current production installation link supplied to judges and evaluators. A Jira site administrator opens the link, selects the site and Jira, reviews the requested permissions, and installs the app. Signed installation links are supplied directly by the owner.

Open **Sprint Exit** from a project's navigation after installation.

## Supported scope

- One active sprint shared by two accessible company-managed Scrum boards.
- One existing future destination that Jira evidence verifies for both boards.
- Matching ordered board columns and mapped status IDs.
- Standard issues with supported status and subtask evidence, up to 200 visible issues per preview.
- Both board filters scoped to the same single project, using project equality with an optional label equality and optional Rank sorting.

## Limitations

Results cover only the issues your account can see. A preview cannot establish whether hidden work exists. Reopening a saved preview checks access again and suppresses saved details when access is lost.

Unsupported issue types, relevant subtasks, unmapped statuses, ambiguous membership, or incomplete reads can prevent a complete prediction and block locking. Changes after review require a fresh comparison.

Same-name future-sprint destinations are outside the supported scope. If Jira's native close dialog shows indistinguishable options, keep the active sprint open. Rename one of the future sprints so the intended destination has a unique name, then refresh the preview and confirm the destination before closing.

Screen-reader playback in Jira and phone-width layout remain unverified.

## Privacy and support

Sprint Exit stores personal data, including your Atlassian account ID, captured Jira metadata, predictions, verification history, and optional report references. Records have no automatic expiry or in-app deletion option. The policy describes retention and how to request deletion. [Privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38)

For help or to report a problem, use this repository. Include the displayed state and steps to reproduce, and keep private Jira content and installation links out of public reports. [Support](https://github.com/Anmols243/sprint-exit-preview/issues)

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run build:status
npm run typecheck
npm test
```

Run `npm run build:status` before Forge lint or deployment to package the status Frame. For the local accessibility-tree check, set `CHROMIUM_PATH` to an Edge or Chromium executable and run `npm run test:status-browser`.
