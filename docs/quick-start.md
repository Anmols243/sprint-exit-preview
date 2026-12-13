# Sprint Exit quick start

Use a disposable Jira Software project and test data. You need a Jira site admin to install and a licensed user with access to the sample project, both boards, both filters, and all four sample issues. Use the same account to preview, lock, and reopen. The person who closes the sprint also needs permission to manage it.

## Supported scope

| Supported today | Not yet supported |
| --- | --- |
| One active sprint shared by two accessible company-managed Scrum boards in one Jira project | Team-managed or non-Scrum boards, cross-project comparisons, or more than two boards per preview |
| Both filters use project equality, with an optional single label equality and optional Rank sorting | Other filter patterns |
| Matching ordered columns and mapped status IDs | Different column or status mappings |
| One existing future sprint that Jira evidence verifies for both boards, with a distinct destination name | Missing, unverified, or same-name future destinations |
| Up to 200 caller-visible standard issues with supported status and subtask evidence | Larger comparisons, hidden issues, or unsupported issue types, subtasks, or status evidence |

## Try the sample

1. **Install.** As the site admin, open the signed link in the submission text, choose the test site and Jira, review permissions, and install. **Expect** Sprint Exit in **Connected Apps**.
2. **Set up two boards.** Create a company-managed Scrum project with key `SXJ`. If that key is taken, substitute your project key in both filters. In Jira issue search, use JQL to save the filters below and share them with the licensed user. Open the boards list and create two Scrum boards from the saved filters. Name them **All Engineering** and **Mobile** and place them in the sample project. Give both boards the same **To Do**, **In Progress**, and **Done** columns, in that order, with identical status mappings. **Expect** both boards to open for the licensed user.
3. **Start the sample sprint.** On All Engineering, create **Judge Shared Active** and add the three active Tasks from the table below. Start the sprint. **Expect** All Engineering to show all three Tasks and Mobile to show only the two labeled Tasks.
4. **Create the next sprint.** On All Engineering, create **Judge Shared Next**, using a unique name, and add the separate labeled anchor Task below. Leave this sprint in the future. **Expect** both boards to show the next sprint. Check that their native **Complete sprint** dialogs each offer it, then cancel both dialogs. If either dialog omits it, check the anchor label and board access before continuing.
5. **Preview.** Open **Sprint Exit** from the project navigation. Choose Mobile and All Engineering, Judge Shared Active, and Judge Shared Next. Select **Review comparison**. **Expect** **Ready to lock** and one changed issue. **API unfinished** is predicted to return to the backlog from Mobile and move to Judge Shared Next from All Engineering.
6. **Edit and review again.** In Jira, add `sprint-exit-mobile` to **API unfinished**, then return to Sprint Exit and select **Review comparison** again. **Expect** **No visible issue changes destination.** Both paths now predict that the two unfinished Tasks move forward and Mobile done stays complete.
7. **Lock.** Select **Lock preview** and save the displayed preview ID. **Expect** **Preview locked**. If the preview is stale or incomplete, review again while the sprint is still open.
8. **Close in Jira.** On **Mobile**, open **Complete sprint** for Judge Shared Active and explicitly select Judge Shared Next as the destination. Confirm the close only for this disposable sprint. **Expect** Jira to close the active sprint, move the two unfinished Tasks to Judge Shared Next, and leave Mobile done completed. The anchor was already in Judge Shared Next.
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

## Remove a saved preview

Since v3.5.0, owners can permanently delete their saved previews. Keep the saved preview until you finish collecting trial evidence. Then use the [owner deletion instructions](judge-setup.md#owner-deletion).
