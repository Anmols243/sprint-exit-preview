# Install the Sprint Exit health scaffold

**Live installation status:** Production v2.1.0 was deployed on Nov 27, 2026 at 07:10:05 UTC. The production app passed the Jira health check on both test sites. Site A also passed the permitted Forge probe, Jira page-level denial, and the KAN-context Forge API denial checks, as reported by Anmol.

The production observations below describe the Task 1 build. For the Task 4 snapshot check on Site B development v4.0.0, see the [live snapshot acceptance](task-2-site-b.md#task-4-live-snapshot-acceptance). Assess storage and distribution disclosures for the build being shared.

## For the app owner

1. Use a supported Node.js release and the current Forge CLI. From the app checkout, run `npm ci`, `npm run typecheck` and `npm test`.
2. Run `forge login` and `forge whoami`. In an unregistered checkout, run `forge register "Sprint Exit"` once, which populates `app.id` in the manifest. Keep that app ID for subsequent deployments. [Forge setup](https://developer.atlassian.com/platform/forge/getting-started/) · [Forge register](https://developer.atlassian.com/platform/forge/cli-reference/register/)
3. Run `forge lint`, then `forge deploy --environment production`. Record the production version from the deployment and install it on the first disposable site with `forge install --environment production --site <first-site> --product jira`. [Forge installation](https://developer.atlassian.com/platform/forge/cli-reference/install/)
4. In the Forge Developer Console, find **Distribution**, edit the distribution controls and choose **Sharing**. Select Jira, save and copy the installation link. The manifest omits the app license setting so the app can be shared by link. Share the link with the second disposable site's admin. [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

## For the site admin and licensed Jira user

1. As an admin of the second Jira site, open the installation link, select the second site and Jira, review the requested scopes, then install.
2. On each site, as a user with a Jira Software license and project access, open a company-managed Scrum project and select **Sprint Exit** in its navigation.
3. Confirm the page displays **Sprint Exit is available.** This message is shown after the Forge bridge returns the resolver result `{ available: true }`. Record the message under the site alias and verify the installed production version from the installation record.
4. Use the [Jira read spike](jira-spike.md) to collect fixture and API evidence on a disposable site.

| Production evidence | Result |
| --- | --- |
| Version | Production v2.1.0, confirmed by the deployment and Site B Connected Apps |
| First site alias, CLI installation and health result | Site A installation confirmed and up to date. Anmol reported “Sprint Exit is available.” in KAN. |
| External sharing enabled and Jira installation link generated | Anmol confirmed Sharing with anyone, Jira selected, company Sprint Exit, support profile and privacy policy supplied, and the Task 1 health build declared no personal data storage. The signed installation URL is in the Task 1 handoff. |
| Second site alias, link installation and licensed-user health result | Anmol confirmed a fresh install on one-atlas-qaax.atlassian.net. Connected Apps showed Sprint Exit 2.1.0. The Jira project page displayed “Sprint Exit is available.” [Site B health page](https://one-atlas-qaax.atlassian.net/jira/software/projects/MSD/apps/80a9d419-2481-4ebc-9fe9-026e901adb5d/aef16da4-6f21-4650-a7d5-6bf62279f1b0) |

## Site B comparison exercise

Open **Task 5 Comparison Dev** as the licensed non-admin caller on Site B. For the verified baseline fixture, choose Mobile (181), All Engineering (180), SXB Shared Active (5208), and SXB Shared Next (5209). Review the inputs. Compare the observed Jira status and the expected outcome and membership on both closing paths. Lock the ready preview and record its ID and timestamp, then reopen it by ID.

Use the [Site B fixture and visibility-loss evidence](task-2-site-b.md) for setup. Record the comparison checks and independent native close observations in the [native results log](native-results.md). The development resolver uses the previously verified exact SXB fixture, so a different or edited fixture may need fresh destination evidence before it can return Ready. Close a sprint only in Jira.
