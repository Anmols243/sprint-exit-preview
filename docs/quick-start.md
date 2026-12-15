# Sprint Exit quick start

> Production v3.7.0 includes the carryover guard. The walkthrough passed in development. Verification on a fresh production installation is pending. [Release evidence](release-evidence.md#production-v370)

Use a disposable Jira Software project and test data. You need a Jira site admin to install and a licensed user with access to the sample project, both boards, both filters, and all four sample issues. Use the same account to preview, lock, and reopen. The person who closes the sprint also needs permission to manage it.

## Supported scope

| Supported today | Not yet supported |
| --- | --- |
| One active sprint shared by two accessible company-managed Scrum boards in one Jira project | Team-managed or non-Scrum boards, cross-project comparisons, or more than two boards per preview |
| Both filters use project equality, with an optional single label equality and optional Rank sorting | Other filter patterns |
| Matching ordered columns and mapped status IDs | Different column or status mappings |
| One existing future sprint that Jira evidence verifies for both boards, with a distinct destination name | Missing, unverified, or same-name future destinations |
| Up to 200 caller-visible standard issues with supported status and subtask evidence | Larger comparisons, hidden issues, or unsupported issue types, subtasks, or status evidence |
| Locking a complete comparison when both boards include all reviewed issues | Locking when either board excludes a reviewed issue |

## Try the sample

1. **Install.** As the site admin, open the signed link from the submission. On the app page, select the button to get the app. In the site picker, choose the disposable site by its hostname and select Jira if asked for a product. Review the permissions and select the installation button to confirm. **Expect** Sprint Exit in your site's connected apps. [Atlassian installation guide](https://developer.atlassian.com/platform/forge/distribute-your-apps/)
2. **Set up two boards.** Create a company-managed Scrum project with key `SXJ`. If that key is taken, substitute your project key in both filters.
   - Save the two JQL filters below. If a different account will use Sprint Exit, open each filter's permissions, add that account or its group as a viewer, and save. Check that the Sprint Exit user can open both saved filters. They must stay visible to that user when locking and reopening the preview. [Jira filter permissions](https://support.atlassian.com/jira-software-cloud/docs/manage-filters/)
   - Use the plus menu beside the project name to create a Scrum board. In the advanced options, select the existing saved filter for that board. If you use Jira's all-boards list instead, choose to create a Scrum board from an existing saved filter. Name the boards **All Engineering** and **Mobile** and locate them in the sample project. [Create a board from a filter](https://support.atlassian.com/jira-software-cloud/docs/create-a-board-based-on-filters/)
   - Open the three-dot menu on each board and choose the option to configure it. In the column settings, verify **To Do**, **In Progress**, and **Done** in the same order, with the same Jira statuses mapped to each column. Sprint Exit returns **Incomplete** when the mappings differ. **Expect** both boards to open for the licensed user. [Jira board settings](https://support.atlassian.com/jira-software-cloud/docs/configure-a-company-managed-board/)
3. **Start the sample sprint.** On All Engineering, create **Judge Shared Active** and add the three active Tasks from the table below. Start the sprint. **Expect** All Engineering to show all three Tasks and Mobile to show only the two labeled Tasks.
4. **Create the next sprint.** On All Engineering, create **Judge Shared Next**, using a unique name, and add the separate labeled anchor Task below. Leave this sprint in the future. **Expect** both boards to show the next sprint. On each board's active-sprint view, select **Judge Shared Active** by name to reveal the sprint completion button. Open the dialog, check that the selector for moving open work items offers **Judge Shared Next**, then cancel. If either dialog omits it, check the anchor label and board access before continuing. [Jira sprint completion](https://support.atlassian.com/jira-software-cloud/docs/complete-a-sprint/)
5. **Preview.** Open Sprint Exit from the project navigation. Check the more menu if it is hidden. Choose Mobile and All Engineering as the closing boards and Judge Shared Active as the **Shared active sprint**. In **Destination sprint**, choose Judge Shared Next, the same future sprint you checked in Jira's selector for moving open work items. Select **Review comparison**. **Expect** **Incomplete** and a disabled **Lock preview**. In the validated rows, **API unfinished** is **Unresolved** from Mobile and **Move to destination sprint** from All Engineering. Mobile's filter excludes the issue.
6. **Edit and review again.** In Jira, add `sprint-exit-mobile` to **API unfinished**. Click outside the label field and confirm the label still appears before returning to Sprint Exit. Select **Review comparison** again. **Expect** **No visible issue changes destination.** Both paths now predict that the two unfinished Tasks move forward and Mobile done stays complete.
7. **Lock.** Select **Lock preview** and save the displayed preview ID. **Expect** **Preview locked**. If the preview is stale or incomplete, review again while the sprint is still open.
8. **Close in Jira.** On Mobile, select Judge Shared Active by name and open its sprint completion dialog. In Jira's selector for moving open work items, choose Judge Shared Next, the same future sprint you locked as **Destination sprint** in Sprint Exit. Confirm the close only for this disposable sprint. **Expect** Jira to close the active sprint, move the two unfinished Tasks to Judge Shared Next, and leave Mobile done completed. The anchor was already in Judge Shared Next.
9. **Reopen.** In Sprint Exit, paste the saved ID under **Reopen a saved preview** and select **Open saved preview**. **Expect** the closed sprint's saved preview to open with verification controls.
10. **Verify.** Select Mobile as the closing board and choose **Verify sprint outcomes**. On **Pending**, select **Recheck outcomes** once Jira data settles. **Expect** **Match** after two consistent complete observations. Check the destination, backlog, and completed Task in Jira. If Jira omits completion evidence, open **Use a completed-work report** and enter only the actual caller-visible numeric issue ID and Jira report reference. Recheck with the same evidence.

### Board filters

```text
All Engineering    project = SXJ ORDER BY Rank ASC
Mobile             project = SXJ AND labels = sprint-exit-mobile ORDER BY Rank ASC
```

### Sample Tasks

| Task | Sprint | Status | Label |
| --- | --- | --- | --- |
| Mobile unfinished | Judge Shared Active | To Do | `sprint-exit-mobile` |
| API unfinished | Judge Shared Active | To Do | None at first |
| Mobile done | Judge Shared Active | Done | `sprint-exit-mobile` |
| Future anchor | Judge Shared Next | To Do | `sprint-exit-mobile` |

Use standard Tasks without subtasks. If Jira shows indistinguishable destination names, keep the active sprint open and rename a future sprint before trying again. [Troubleshooting](../README.md#troubleshooting). [Full judge setup and trial protocol](judge-setup.md).

## Limitations

If an issue is outside either board's filter, Sprint Exit marks that board's outcome **Unresolved** and disables **Lock preview**. Board membership alone cannot establish where Jira moves excluded work.

## Remove a saved preview

Since v3.5.0, owners can permanently delete their saved previews. Keep the saved preview until you finish collecting trial evidence. Then enter its ID under **Reopen a saved preview**, select **Delete saved preview**, and confirm with **Permanently delete**. [Owner deletion instructions](judge-setup.md#owner-deletion)
