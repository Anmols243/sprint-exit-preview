# Sprint Exit Preview for Jira

Sprint Exit compares how closing the same Jira Cloud sprint from two Scrum boards could affect the issues the caller can see. It uses each board's issue membership and ordered status mappings to predict which issues would move to the selected future sprint, return to backlog, or count as complete. Unsupported and ambiguous outcomes remain unresolved.

## Current status

- The shared production installation was verified as a health-only scaffold on two Jira sites.
- Site B development v4.0.0 verified capture, review, locking, and reopening for the disposable SXB fixture. An open preview is reauthorized against Jira before saved details are returned. The live issue-visibility test confirmed that access loss suppresses the saved preview and restoring access restores the same rows.
- The production resolver requires trusted destination evidence to return a ready review. The Site B evidence applies only to its development fixture. The comparison page and native-close verification are later tasks.

## Run locally

Use Node.js 24 and npm from the Forge app checkout.

```sh
npm ci
npm run typecheck
npm test
```

Run `npm run build:status` before Forge lint or deploy. The build packages the bundled status Frame in `dist/status-frame`. Run `npm run test:status-browser` with `CHROMIUM_PATH` set to an Edge or Chromium executable to check the rendered live region.

The tests cover Jira capture, deterministic predictions, and snapshot ownership, freshness, and reauthorization. Jira requests run with the caller's permissions. Saved previews use Forge KVS and are isolated by installation and owner. Sprint closure takes place in Jira.

## Project records

- [Jira read spike and Site A caller evidence](docs/jira-spike.md)
- [Production scaffold installation and health evidence](docs/judge-setup.md)
- [Site B capture and snapshot acceptance](docs/task-2-site-b.md)
- [Task 3 predictor review](docs/task-3-REVIEW.md)
