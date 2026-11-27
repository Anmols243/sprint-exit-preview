# Install the Sprint Exit preview

**Live installation status:** Production app version 2 is installed on the first Jira site. The licensed-user health check passed on Site A. Second-site installation is pending.

## For the app owner

1. Use a supported Node.js release and the current Forge CLI. From the app checkout, run `npm ci`, `npm run typecheck` and `npm test`.
2. Run `forge login` and `forge whoami`. In an unregistered checkout, run `forge register "Sprint Exit"` once, which populates `app.id` in the manifest. Keep that app ID for subsequent deployments. [Forge setup](https://developer.atlassian.com/platform/forge/getting-started/) · [Forge register](https://developer.atlassian.com/platform/forge/cli-reference/register/)
3. Run `forge lint`, then `forge deploy --environment production`. Record the production version from the deployment and install it on the first disposable site with `forge install --environment production --site <first-site> --product jira`. [Forge installation](https://developer.atlassian.com/platform/forge/cli-reference/install/)
4. In the Forge Developer Console, find **Distribution**, edit the distribution controls and choose **Sharing**. Select Jira, save and copy the installation link. The manifest omits the app license setting so the app can be shared by link. Share the link with the second disposable site's admin. [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

## For the site admin and licensed Jira user

1. As an admin of the second Jira site, open the installation link, select the second site and Jira, review the read scopes, then install.
2. On each site, as a user with a Jira Software license and project access, open a company-managed Scrum project and select **Sprint Exit** in its navigation.
3. Confirm the page displays **Sprint Exit is available.** This message is shown after the Forge bridge returns the resolver result `{ available: true }`. Record the message under the site alias and verify the installed production version from the installation record.
4. Use the [Jira read spike](jira-spike.md) to collect fixture and API evidence on a disposable site.

| Production evidence | Result |
| --- | --- |
| Version | Production app version 2, confirmed by forge install list |
| First site alias, CLI installation and health result | Site A installation confirmed and up to date. Anmol reported “Sprint Exit is available.” in KAN. |
| External sharing enabled and Jira installation link generated | Pending |
| Second site alias, link installation and licensed-user health result | Pending |
