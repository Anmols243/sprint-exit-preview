# Judge setup history

## Release trial status

**Cold trial open as of 2026-12-09.** Production v3.3.0 supports comparison, review, locking, reauthorized reopening, and verification after native Jira closure. The standard resolver verifies destinations through caller-visible Jira reads for supported single-project filters, including the pattern below. Both company-managed Scrum boards must share the selected sprint IDs and matching ordered column mappings. Previews support at most 200 visible issues. Unverified or ambiguous inputs remain Incomplete and block locking. Record the displayed reason if setup is blocked and keep the sprint open.

The v2.1.0 health install and development v4.5.0 replay below are historical evidence. Fresh-fixture and SER production results subsequently established supported destination eligibility beyond registered development fixtures. A fresh independent-site install and uncoached cold-admin trial remain open, with no volunteer trial recorded. The closure matrix has ten reported passes. F08 and H03 are excluded from the supported scope as of 2026-12-10. Live N02, benchmark, and hands-on incumbent comparison remain unmet. See the [native results log](../native-results.md).

The 2026-12-09 audit passed 203 tests, including nine mocked stress tests, typecheck, and production Forge lint. The release candidate resolves the historical minimatch advisory with minimatch 11.0.12. Status announcements use a Forge Frame whose live semantics passed a local Chromium test. Jira-hosted screen-reader playback and phone-width layout remain unverified.

## Task 1 production health scaffold evidence

**Live installation status:** Production v2.1.0 was deployed on Nov 27, 2026 at 07:10:05 UTC. The production app passed the Jira health check on both test sites. Site A also passed the permitted Forge probe, Jira page-level denial, and the KAN-context Forge API denial checks, as reported by Anmol.

The production observations below describe the Task 1 build. For the Task 4 snapshot check on Site B development v4.0.0, see the [live snapshot acceptance](task-2-site-b.md#task-4-live-snapshot-acceptance). Assess storage and distribution disclosures for the build being shared.

### Historical app-owner steps

These steps describe the original scaffold installation. The release evaluation package does not authorize another deployment.

1. Use a supported Node.js release and the current Forge CLI. From the app checkout, run `npm ci`, `npm run typecheck` and `npm test`.
2. Run `forge login` and `forge whoami`. In an unregistered checkout, run `forge register "Sprint Exit"` once, which populates `app.id` in the manifest. Keep that app ID for subsequent deployments. [Forge setup](https://developer.atlassian.com/platform/forge/getting-started/) · [Forge register](https://developer.atlassian.com/platform/forge/cli-reference/register/)
3. Run `forge lint`, then `forge deploy --environment production`. Record the production version from the deployment and install it on the first disposable site with `forge install --environment production --site <first-site> --product jira`. [Forge installation](https://developer.atlassian.com/platform/forge/cli-reference/install/)
4. In the Forge Developer Console, find **Distribution**, edit the distribution controls and choose **Sharing**. Select Jira, save and copy the installation link. The manifest omits the app license setting so the app can be shared by link. Share the link with the second disposable site's admin. [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

### For the site admin and licensed Jira user

1. As an admin of the second Jira site, open the installation link, select the second site and Jira, review the requested scopes, then install.
2. On each site, as a user with a Jira Software license and project access, open a company-managed Scrum project and select **Sprint Exit** in its navigation.
3. Confirm the page displays **Sprint Exit is available.** This message is shown after the Forge bridge returns the resolver result `{ available: true }`. Record the message under the site alias and verify the installed production version from the installation record.
4. Use the [Jira read spike](../jira-spike.md) to collect fixture and API evidence on a disposable site.

| Production evidence | Result |
| --- | --- |
| Version | Production v2.1.0, confirmed by the deployment and Site B Connected Apps |
| First site alias, CLI installation and health result | Site A installation confirmed and up to date. Anmol reported “Sprint Exit is available.” in KAN. |
| External sharing enabled and Jira installation link generated | In the 2026-11-27 Task 1 health-build handoff, Anmol confirmed Sharing with anyone, Jira selected, company Sprint Exit, a support profile and privacy policy, and a declaration of no personal data storage for that build. |
| Second site alias, link installation and licensed-user health result | Anmol confirmed a fresh install on one-atlas-qaax.atlassian.net. Connected Apps showed Sprint Exit 2.1.0. The Jira project page displayed “Sprint Exit is available.” [Site B health page](https://one-atlas-qaax.atlassian.net/jira/software/projects/MSD/apps/80a9d419-2481-4ebc-9fe9-026e901adb5d/aef16da4-6f21-4650-a7d5-6bf62279f1b0) |

## Historical Site B development comparison exercise

The earlier **Task 5 Comparison Dev** exercise used Mobile (181), All Engineering (180), SXB Shared Active (5208), and SXB Shared Next (5209). The source sprint has since closed. The [native results log](../native-results.md#task-6-replay-of-the-saved-gate-predictions) records the later v4.5.0 replay. The [Site B fixture and visibility-loss evidence](task-2-site-b.md) records the original setup and caller checks.
