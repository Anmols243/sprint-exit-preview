# Sprint Exit runbook

- **Before release.** Run the [development checks](../development.md), build the Frame with `npm run build:status`, and run `forge lint --environment production`. Review the [manifest scopes](../permissions.md) and stop for unexpected consent.
- **After an authorized deploy.** Run `forge deploy list --json` and `forge install list --json`, then check the production rows. Record the source SHA, version, and UTC time. The installation list reports the major. For storage changes, confirm the entity index is active with `forge storage entities indexes list -e production`. Record the results in [release evidence](../release-evidence.md).
- **Preview Incomplete or Stale.** Keep the sprint open. Check board and filter access, column mappings, destination name, and current Jira inputs. Review again before locking.
- **Reopen Unavailable or verification Pending.** Confirm the preview owner and Jira access. Recheck Pending outcomes after Jira evidence settles.
- **Deletion incomplete.** Retry the same preview ID. If still blocked, report the displayed state and build without publishing the ID or private content.

## Open questions

The repo has no tested rollback procedure or documented alert routing.
