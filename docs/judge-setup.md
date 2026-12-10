# Sprint Exit judge setup

## Release trial status

**Cold trial open as of 2026-12-09.** Production v3.3.0 supports comparison, review, locking, reauthorized reopening, and verification after native Jira closure. The standard resolver verifies destinations through caller-visible Jira reads for supported single-project filters, including the pattern below. Both company-managed Scrum boards must share the selected sprint IDs and matching ordered column mappings. Previews support at most 200 visible issues. Unverified or ambiguous inputs remain Incomplete and block locking. Record the displayed reason if setup is blocked and keep the sprint open.

The v2.1.0 health install and development v4.5.0 replay below are historical evidence. Fresh-fixture and SER production results subsequently established supported destination eligibility beyond registered development fixtures. A fresh independent-site install and uncoached cold-admin trial remain open, with no volunteer trial recorded. The closure matrix has ten reported passes. F08 and H03 are excluded from the supported scope as of 2026-12-10. Live N02, benchmark, and hands-on incumbent comparison remain unmet. See the [native results log](native-results.md).

The 2026-12-09 audit passed 203 tests, including nine mocked stress tests, typecheck, and production Forge lint. The release candidate resolves the historical minimatch advisory with minimatch 11.0.12. Status announcements use a Forge Frame whose live semantics passed a local Chromium test. Jira-hosted screen-reader playback and phone-width layout remain unverified.

## Before starting

**Scope exclusion, 2026-12-10.** Same-name future-sprint destinations are outside the supported scope. If Jira's native close dialog shows indistinguishable options, keep the active sprint open. Rename one of the future sprints so the intended destination has a unique name, then refresh the preview and confirm the destination before closing.

- The current release is v3.3.0, deployed from `c61b815b24cc2ff5732b4178bcb644781effb629`. Developer Console Distribution was confirmed as **Stores personal data? Yes** on 2026-12-06. The [privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38) describes saved account IDs and Jira data, verification history, optional report text, and retention without automatic expiry or in-app deletion.
- Obtain the signed production installation link directly from the app owner, along with the expected production version and build revision. Keep the signed link out of the trial log.
- Use a disposable Jira Software site and a first-time installer with site admin permissions. Arrange a licensed Jira Software caller with Browse Projects, access to both shared filters, and access to each sample issue. Grant the Jira operator the permissions needed to create and manage the sprints. If the caller lacks close permission, use the designated operator for the native close and return to the caller for verification. Record both roles and their access scope.
- Use the single-project filters and future-sprint anchor below. The standard resolver requires consistent direct sprint metadata, membership in both board sprint lists, and matching supported board scope. Confirm the destination by ID in both native dialogs as independent operator evidence. If the resolver cannot verify eligibility, record Incomplete and the failed setup step.

## Install and create the sample

Start the **15-minute setup timer** before opening the owner-supplied link. Stop it when the verified production build is installed and the sample yields a Ready baseline for the licensed caller. Include installation, configuration, and any retries in elapsed time.

1. Open the signed link as the site admin. Select the disposable site and Jira, review the requested scopes, and install. Confirm the expected production version in **Connected Apps** and record it.
2. Create a company-managed Scrum project with key `SXJ`, or substitute an unused key throughout the filters. Use two Scrum boards with saved, shared filters. **All Engineering** uses `project = SXJ ORDER BY Rank ASC`. **Mobile** uses `project = SXJ AND labels = sprint-exit-mobile ORDER BY Rank ASC`. Share both filters with the licensed caller and verify both boards open in that account.
3. On both boards, use identical ordered **To Do**, **In Progress**, and **Done** columns, with the same status IDs mapped to the same columns. Keep Done as the final column. On All Engineering, create **Judge Shared Active** with exactly three standard Tasks and no subtasks. Add **Mobile unfinished** in To Do with the `sprint-exit-mobile` label, **API unfinished** in To Do with no Mobile label, and **Mobile done** in Done with the Mobile label. Start the sprint.
4. Create **Judge Shared Next** on All Engineering. Add a separate To Do Task with the Mobile label to make the future sprint visible on both boards. Keep that anchor in the future sprint. Record both board IDs and both sprint IDs. On each board, open Jira's **Complete sprint** dialog for the active sprint, confirm it offers the exact future sprint, then cancel.
5. As the licensed caller, open **Sprint Exit** from the sample project's navigation. Choose **Mobile** and **All Engineering** as the two closing boards, then select the shared active sprint and destination by ID. Select **Review comparison**. At baseline, **API unfinished** should be the changed destination, with backlog from Mobile and the chosen future sprint from All Engineering. The Mobile unfinished Task should go to the future sprint on both paths and the Done Task should remain completed. Record the baseline and stop the timer at **Ready to lock**. If the review is blocked, record the displayed state and reason, elapsed setup time, and the last successful step.

## Change, refresh, lock, close, and verify

Start the **under-five-minute exercise timer** immediately before editing one issue. Keep the timer running through the independent Jira check. Record elapsed time and any waiting or retries if Jira reads are still settling.

1. Add the Mobile label to **API unfinished** in Jira. Run **Review comparison** again to fetch current inputs. If choice loading has failed and **Refresh Jira choices** is shown, use it, reselect the four IDs, and review. Check that the edited Task now goes to **Judge Shared Next** on both paths and the comparison shows zero differences.
2. Select **Lock preview**. Record the preview ID, UTC lock timestamp, and exact destination, backlog, and completed sets predicted for the chosen closing board. If the lock returns stale or incomplete, keep the sprint active and record the result. Refresh and lock a current Ready comparison before proceeding.
3. Close the disposable sprint in native Jira from **Mobile**. In **Complete sprint**, explicitly select **Judge Shared Next**. Confirm the board and sprint IDs and record the actual close time in UTC. For another closing-board trial, build an equivalent active and future pair so each trial starts with an open sprint and a fresh lock.
4. Independently inspect Jira's destination sprint, board backlog or Issue Navigator, and the closing board's completed-work report. Use the original active issue IDs to compare exact sets and exclude the future anchor. For this Mobile close after the edit, expect **Mobile unfinished** and **API unfinished** in the destination, an empty backlog set for the active issues, and **Mobile done** completed. Record each evidence reference, any excluded or still-changing issues, and every mismatch. Stop the exercise timer when the independent check is complete.
5. Reopen the locked ID via **Open saved preview**. Choose the board used for the close and select **Verify sprint outcomes**. Use **Recheck outcomes** when the first observation is Pending. If Jira omits completion evidence, use **Use a completed-work report** only with the actual caller-visible issue IDs and a report reference. Record verification IDs, UTC observation times, and whether the results were Pending, matched, or mismatched. Use the independent Jira observations for the timed trial result.

Ask the administrator these questions after the exercise and record their answers in their own words.

1. Before the edit, which issue had different outcomes between the two closing boards, and what did each board predict for it?
2. What does the app's visibility limit mean for this comparison?

## Record the trial

Add a trial record to the [native results log](native-results.md) with the site alias, fixture, production version and build revision, administrator and caller roles, access scope, setup and exercise times, UTC capture, lock, close and observation times, both board IDs and the actual closing board, active and destination sprint IDs, and the edited issue ID and change. Record the locked preview and verification IDs, expected and observed issue IDs by outcome, evidence references, both comprehension answers, and all limitations, exclusions, and mismatches. Use decimal Jira IDs. Mark any missing evidence and any blocked setup, timing, or verification gate explicitly. A trial passes the timing gates when setup takes at most 15 minutes and the edit through independent verification takes less than five minutes.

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
4. Use the [Jira read spike](jira-spike.md) to collect fixture and API evidence on a disposable site.

| Production evidence | Result |
| --- | --- |
| Version | Production v2.1.0, confirmed by the deployment and Site B Connected Apps |
| First site alias, CLI installation and health result | Site A installation confirmed and up to date. Anmol reported “Sprint Exit is available.” in KAN. |
| External sharing enabled and Jira installation link generated | In the 2026-11-27 Task 1 health-build handoff, Anmol confirmed Sharing with anyone, Jira selected, company Sprint Exit, a support profile and privacy policy, and a declaration of no personal data storage for that build. |
| Second site alias, link installation and licensed-user health result | Anmol confirmed a fresh install on one-atlas-qaax.atlassian.net. Connected Apps showed Sprint Exit 2.1.0. The Jira project page displayed “Sprint Exit is available.” [Site B health page](https://one-atlas-qaax.atlassian.net/jira/software/projects/MSD/apps/80a9d419-2481-4ebc-9fe9-026e901adb5d/aef16da4-6f21-4650-a7d5-6bf62279f1b0) |

## Historical Site B development comparison exercise

The earlier **Task 5 Comparison Dev** exercise used Mobile (181), All Engineering (180), SXB Shared Active (5208), and SXB Shared Next (5209). The source sprint has since closed. The [native results log](native-results.md#task-6-replay-of-the-saved-gate-predictions) records the later v4.5.0 replay. The [Site B fixture and visibility-loss evidence](task-2-site-b.md) records the original setup and caller checks.
