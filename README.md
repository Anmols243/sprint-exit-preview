# Sprint Exit Preview for Jira

[![CI](https://github.com/Anmols243/sprint-exit-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/Anmols243/sprint-exit-preview/actions/workflows/ci.yml)

Before closing a shared sprint, check whether both Jira boards include the work you expect to carry forward. Sprint Exit compares visible issues against each board's membership and status mappings, flags outcomes it cannot determine, and checks saved expectations against Jira after the close.

> The QA operator installed production v3.7.0 using the judge link and reported a successful walkthrough from **Incomplete** to **Match**. [Release evidence](docs/release-evidence.md#production-v370)

[Watch the demo](https://youtu.be/mlgC7gETvc0)

## How it works

1. **Preview.** Select two closing boards, their shared active sprint, and an eligible future destination. Review each issue's membership and expected outcome on both boards. Incomplete comparisons show the validated rows when available.
2. **Lock.** Save the reviewed prediction. Sprint Exit checks the current Jira inputs again and refuses to lock a stale or incomplete comparison.
3. **Verify.** Close the sprint in Jira's native interface, reopen the saved preview, and compare its prediction with caller-visible Jira evidence. Verification stays pending until two complete observations agree. Settled mismatches remain visible.

Sprint Exit reads Jira using your permissions. It saves previews and verification history in Atlassian Forge storage. Closing sprints and correcting issues take place in Jira.

## Install

The submission text provides the signed installation link. Open it as a Jira site administrator, choose your site and Jira, review the requested permissions, and install.

Open **Sprint Exit** from the sample project's navigation. [Follow the quick start](docs/quick-start.md). For prior Jira trials, see [verified scenarios](docs/verified-scenarios.md).

## Supported scope

| Supported today | Not yet supported |
| --- | --- |
| One active sprint shared by two accessible company-managed Scrum boards in one Jira project | Team-managed or non-Scrum boards, cross-project comparisons, or more than two boards per preview |
| Both filters use project equality, with an optional single label equality and optional Rank sorting | Other filter patterns |
| Matching ordered columns and mapped status IDs | Different column or status mappings |
| One existing future sprint that Jira evidence verifies for both boards, with a distinct destination name | Missing, unverified, or same-name future destinations |
| Up to 200 caller-visible standard issues with supported status and subtask evidence | Larger comparisons, hidden issues, or unsupported issue types, subtasks, or status evidence |
| Locking a complete comparison when both boards include all reviewed issues | Locking when either board excludes a reviewed issue |

## Limitations

Results cover only the issues your account can see. A preview cannot establish whether hidden work exists. Reopening a saved preview checks access again and suppresses saved details when access is lost.

Unsupported issue types, relevant subtasks, unmapped statuses, ambiguous membership, or incomplete reads can prevent a complete prediction and block locking. If an issue is outside either board's filter, Sprint Exit marks that board's outcome **Unresolved** and disables **Lock preview**. Board membership alone cannot establish where Jira moves excluded work. Changes after review require a fresh comparison.

Same-name future-sprint destinations are outside the supported scope. If Jira's native close dialog shows indistinguishable options, keep the active sprint open. Rename one of the future sprints so the intended destination has a unique name, then refresh the preview and confirm the destination before closing.

Screen-reader playback in Jira and phone-width layout remain unverified.

## Troubleshooting

- **Incomplete** may say "Required Jira data could not be verified. Check access to both boards, their filters, and the sprint, then try again." Also check matching column mappings and a unique eligible destination. Use **Refresh Jira choices** if available, then select the boards and sprints again. Keep the sprint open while a review is blocked.
- **Unavailable** may say "Check your Jira access and confirm that the saved preview belongs to your account if you are opening one." Use the account that locked the preview and check its current access.
- **Stale preview** says "Jira inputs changed. Review the current comparison before locking a new preview." Select **Review comparison** again and lock only when **Ready to lock** returns.
- **Pending** says "Jira evidence is incomplete or still changing. Recheck outcomes when more evidence is available." Use **Recheck outcomes** after Jira settles. The app requires two consistent complete observations to settle the result.

## Hosting and permissions

The [Forge manifest](manifest.yml) declares no remotes or external egress permissions. The resolver reads Jira as the caller and stores saved previews and verification records in Forge KVS. Verification and deletion use a Forge Custom Entity write lock. [Permission details](docs/permissions.md).

## Privacy and support

Sprint Exit stores personal data, including your Atlassian account ID, captured Jira metadata, predictions, verification history, and optional report references. Records have no automatic expiry. Since v3.5.0, owners can permanently delete a saved preview and its linked verification history, including optional report references. The action leaves Jira unchanged. If deletion cannot be confirmed, the app reports failure and you can retry with the same ID. The privacy policy describes deletion, what to do if it is incomplete, and the write lock. [Owner deletion instructions](docs/judge-setup.md#owner-deletion) · [Privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38)

For help or to report a problem, use this repository. Include the displayed state and steps to reproduce, and keep private Jira content and installation links out of public reports. [Support](https://github.com/Anmols243/sprint-exit-preview/issues)

## Development

Use Node.js 24 with npm 11. The clean install was verified with Node.js 24.22.0 and npm 11.19.1. With Node.js 22 and npm 10, the same lockfile can fail with `Missing: typescript@5.9.3 from lock file` because a nested Atlaskit dependency declares a TypeScript 5 peer range.

```sh
npm ci
npm run build:status
npm run typecheck
npm test
```

Run `npm run build:status` before Forge lint or deployment to package the status Frame. For the local accessibility-tree check, set `CHROMIUM_PATH` to an Edge or Chromium executable and run `npm run test:status-browser`.

See the [architecture](docs/architecture.md), [configuration](docs/configuration.md), and [project documentation index](docs/PROJECT_DOCUMENTATION_INDEX.md) for contributor guides and release evidence.

## License

[MIT](LICENSE).
