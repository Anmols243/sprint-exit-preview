# Sprint Exit judge setup

Use the [quick start](quick-start.md) for the sample walkthrough and supported scope. The detailed protocol below records a reproducibility trial. [Historical scaffold and trial notes](archive/judge-setup-history.md).

## Before starting

Same-name future-sprint destinations are outside the supported scope. If Jira's native close dialog shows indistinguishable options, keep the active sprint open. Rename one of the future sprints so the intended destination has a unique name, then refresh the preview and confirm the destination before closing.

- Sprint Exit stores personal data. See the [privacy policy](https://gist.github.com/Anmols243/28d9ab8effdacbd8b981548e51e0bc38) for saved account IDs, Jira data, verification history, report text, and retention.
- Obtain the signed production installation link from the submission text. Record the installed version and the build revision if supplied. Keep the signed link out of the trial log.
- Use a disposable Jira Software site and a first-time installer with site admin permissions. Arrange a licensed Jira Software caller with Browse Projects, access to both shared filters, and access to each sample issue. Grant the Jira operator the permissions needed to create and manage the sprints. If the caller lacks close permission, use the designated operator for the native close and return to the caller for verification. Record both roles and their access scope.
- Use the single-project filters and future-sprint anchor below. The standard resolver requires consistent direct sprint metadata, membership in both board sprint lists, and matching supported board scope. Confirm the destination by ID in both native dialogs as independent operator evidence. If the resolver cannot verify eligibility, record Incomplete and the failed setup step.

## Install and create the sample

Start the **15-minute setup timer** before opening the signed link. Stop it when the verified production build is installed and the sample yields a Ready baseline for the licensed caller. Include installation, configuration, and any retries in elapsed time.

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


## Owner deletion

The current production release is v3.6.0, built from `5e0fcfc740890330b525ff4869307f981475856b`. Owner deletion has been available since v3.5.0. To use it, enter your saved preview ID under **Reopen a saved preview**, choose **Delete saved preview**, and read the confirmation before choosing **Permanently delete**. Cancel leaves records unchanged. Deletion removes the saved prediction and all linked verification observations, including optional report references. It cannot be undone and makes no Jira changes. You can delete your own stored preview even after losing access to the original Jira issues. A missing preview and another owner's preview return the same unavailable result. If deletion cannot be confirmed, it may be partial: retry the same ID, or contact support if blocked. No automatic expiry is added.

The development deletion check passed on 2026-12-13. Production UI deletion has not been separately exercised. [Release evidence](release-evidence.md#production-v350--2026-12-13)
