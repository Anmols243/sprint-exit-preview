# Sprint Exit runbook

## Changes and releases

1. Run the [development checks](../development.md) from the app checkout. GitHub CI runs the install, typecheck, full test suite, and status build on pushes and pull requests. It does not deploy.
2. For an authorized release, build the status Frame with `npm run build:status` and run `forge lint --environment production`. Confirm the intended manifest and deployed permission difference using the [permissions](../permissions.md).
3. Deploy using the authenticated Forge CLI only in an authorized release window. The verified v3.5.0 release used `forge deploy --environment production --non-interactive`. Record source SHA, version, UTC timestamp and scope or consent consequences.
4. Run `forge deploy list --json` and `forge install list --json`, then check the production entries in each output. The installation list reports the major. For a release affecting Custom Entity storage, check `forge storage entities indexes list -e production` and record the observed index status. See [release evidence](../release-evidence.md).

Use the [configuration guide](../configuration.md) for runtime settings and the [judge setup](../judge-setup.md) for installation and disposable Jira fixtures. Keep the signed installation link in the submission channel.

## Investigate a failure

| Symptom | First check |
| --- | --- |
| Capture is Incomplete or review is Stale | Confirm board and filter access, supported mappings, unique destination and current Jira inputs. Keep the sprint open until the review is usable. |
| Reopen is Unavailable or verification stays Pending | Confirm the preview owner and current Jira access. For Pending, recheck after Jira evidence settles. |
| Deletion is blocked or reports incomplete | Retry the same ID. If it stays blocked, record the displayed state and build for support without publishing the ID or private content. |
| Wrong production build, consent request or inactive storage index | Check the Forge environment, logged deployment, scope delta, installation major and index status before any further release action. |

## Open questions

The repo has no tested rollback procedure or documented alert routing. A release operator must confirm the supported recovery path before taking any production rollback action.
