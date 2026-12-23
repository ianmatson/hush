---
title: Peek and GitHub actions
description: Read a pull request or issue without leaving Hush, and approve, comment, merge, or close it from there.
---

## Open the peek

The peek shows one pull request or issue next to your list. Click a row, or press {{key:list.peek}}. On a wide screen, the peek is a panel on the right that grows with the screen, the list stays visible, and the peek follows the cursor as you move with {{key:list.next}} and {{key:list.prev}}. On a phone or in a narrow window, the peek is a sheet that covers the list, and the keys that select items or change the list wait until you close it. To open the full page on a click, set **Settings → Appearance → Lists → Click opens** to **Full page**.

- {{key:list.peek}} or {{key:list.escape}} closes it. On a phone, drag it down.
- The arrows at the top go to the previous and the next item of the list.
- The peek stays open when you go to another view, and shows the same item until you move the cursor there. Settings does not show the peek.
- The alert history (the bell) opens in the same place; the one that you opened last stays.
- The peek is only on the lists. It does not change the address: a link to a pull request or issue in Hush opens its full page.
- For a pull request in a [stack](/docs/pull-requests-and-issues#stacked-pull-requests), the peek lists the stack at the top. {{key:dash.stackUp}} and {{key:dash.stackDown}} move up and down the stack.

### Full page

The full page shows the same pull request or issue as the peek, in a wider column, with the actions on GitHub in a bar at the bottom. On a wide screen, a column at the right has the merge status and the stack of a pull request. For an item in your views, the bar also has **Snooze**.

- {{key:dash.stackUp}} and {{key:dash.stackDown}} move up and down the stack, and a click on a pull request in the stack opens it.
- Press {{key:list.fullPage}} on a row, choose the expand button at the top of the peek, or choose **Open full page** in the right-click menu or the palette. An alert about a pull request or issue in the [alert history](/docs/notifications#alert-history) also opens its full page.
- With **Click opens** set to **Full page** (in **Settings → Appearance → Lists**), a click on a row and Enter in {{key:palette}} open the full page. {{key:list.peek}} still opens the peek.
- {{key:list.escape}} or {{key:list.fullPage}} goes back to the page that you came from, or to your start view. If the peek was open when you left the list, it is still open on the same item there.
- The keys for an item work here too: {{key:list.copy}} copies its GitHub link, {{key:dash.snooze}} snoozes it until new activity (or wakes it up), {{key:dash.snoozeTomorrow}} snoozes it until tomorrow, {{key:dash.mute}} mutes or unmutes it, and {{key:dash.read}} marks it as read or unread. Snooze, mute, and unread work only for items in your views. {{key:palette}} has the same actions, and the other snooze times.
- {{key:help}} shows every key.
- The address is the same as on GitHub: `https://app.hush-gh.com/PostHog/posthog/pull/123`. To open a GitHub link in Hush, change `github.com` to `app.hush-gh.com`.

#### Links in descriptions and comments

A link to a pull request or an issue in a description or a comment opens its full page in Hush, in the same tab. Cmd+click (Ctrl+click on Windows and Linux) opens it in a new tab.

- A link to a pull request's files (`…/pull/123/files` or `…/pull/123/changes`) opens the Files tab.
- A link to a file or a line in the diff opens the Files tab at that file, and marks the line. When the line is not in the diff, Hush goes to the file.
- A link to a review comment (`…/pull/123#discussion_r456` or `…/pull/123/files#r456`) opens the Files tab at its thread, and marks the thread.
- All other links, such as files on a branch, commits, repositories, people, and labels, open on GitHub in a new tab.

A pull request has two tabs: **Conversation** ({{key:page.conversation}}) and **Files** ({{key:page.files}}). The Files tab has the address of GitHub's Files tab: `…/pull/123/files`.

### The Files tab

The Files tab shows the changes of the pull request, file by file, as on GitHub.

- On a wide screen, the files are in a tree on the left, with their folders. On a narrow screen, the button with the number of files opens the tree. Click a folder to fold it, and click a file to go to its changes.
- The header of a file stays at the top while you scroll through its changes.
- Each file shows its changed lines, with the old and the new line numbers. Added lines are green, deleted lines are red. When a line changed only in part, the words that changed have a stronger color. Long lines wrap.
- The code has syntax colors for the common languages, in the colors of your theme.
- The search of your browser (Cmd+F, or Ctrl+F on Windows and Linux) finds text in all the files that are open, also in the files that you did not scroll to yet.
- On a wide screen, **Unified** and **Split** (or {{key:page.splitView}}) choose the layout. **Split** shows the old file on the left and the new file on the right. Hush remembers your choice. Narrow screens always show **Unified**.
- {{key:page.nextFile}} and {{key:page.prevFile}} go to the next and the previous file. {{key:page.foldFile}} folds or unfolds the file. The button at the right of the toolbar folds or unfolds all of them.
- Lock files and minified files start folded. When the pull request has more than one file, deleted files and files with more than 400 changed lines start folded too. Click the header of a file to open it.
- GitHub shows no diff for binary files and very large files. Open them on GitHub with the link in their header.
- GitHub lists up to 3,000 files of a pull request.
- When someone pushes or comments while you read, the changes come in by themselves, and the line that you read stays in its place.

#### Review comments

The review comments on the diff show in the Files tab, under the line that they are about, as on GitHub. Comments on a whole file, outdated comments (on lines that changed since), and comments on lines that are not in the diff show at the top of their file. A file's header and its row in the tree show how many of its threads are open.

- Resolved threads start closed. Click a thread's title to open or close it.
- **Reply** answers in the thread ({{key:editor.send}} sends). **Resolve** closes the thread on GitHub. Choose **Resolved** to open it again.
- A thread shows up to 50 comments. **More on GitHub** links to the rest.
- The comments show only with **All changes**, not with **Since your review**: their line numbers belong to the whole diff.

#### Write review comments

Comment on the diff in the Files tab, as on GitHub:

1. Point at a line and click the **+** before the code, or click the line number. To comment on several lines, drag from there over the other lines, or Shift+click the last line. The lines must be in one hunk.
2. Write in the box that opens under the lines. {{key:editor.send}} adds the comment to your review, and Escape closes the box. Hush keeps what you wrote in this browser until you send it.
3. The **Suggest a change** button (on new lines only) adds a ` ```suggestion ` block with the selected lines. Change the lines in the block, and Hush shows the change under your text, as in the diff. The author can apply it on GitHub with one click.

**Start a review** (or **Add to review**) keeps the comment in your pending review: only you can see it. **Finish review**, in the bar at the bottom, shows how many comments wait. Choose it to send them:

- **Submit** sends them all, with an optional summary, as **Comment**, **Approve**, or **Request changes** (which needs a summary). You cannot approve or request changes on your own pull request.
- **Discard** deletes the pending review and its comments. Hush asks first.

A review that you started on GitHub shows here too, and the other way round. **Comment now** posts one comment at once, without a review; it is not available while you have a pending review, as on GitHub. The pencil and the trash button change or delete your own comments, pending or posted.

A comment goes only to the commit that you see. If someone pushed since, Hush shows you the new changes first: the box keeps your text and moves with its line. Look at them, then send it again.

You can comment only with **All changes**: under **Since your review**, the line numbers are those of a different diff.

#### Viewed files

Check **Viewed** on a file, or press {{key:page.viewFile}}, when you are done with it. The file folds, its row in the tree gets a check, and the key also goes to the next file. This is GitHub's own **Viewed** mark, so GitHub shows it too, and the other way round. The ring at the top fills as you go. When a file changes after you viewed it, GitHub takes the mark off, and Hush marks the file as **Changed**.

#### Since your review

After you review a pull request, **Since your review** at the top of the Files tab shows only what changed after your review:

- When the new commits have no merge, Hush shows all their changes together.
- When the branch merged its base branch after your review, the combined changes would also show other people's work from the base branch. So Hush shows the new commits one at a time, with a **Commit** list, and leaves out the merge commits. When the only new commits are merges, Hush says so: there is nothing new to review.
- When the commit that you reviewed is not in the branch any more (for example, after a force push), Hush says so and shows all the changes.

The address of this view ends in `?since=review`.

## What it shows

- The state (open, draft, merged, closed), the repository and number, which link to GitHub, and the title, which opens the full page.
- For an item in your views: whose turn it is and for how long, such as “Review requested for 2d”, and what changed since you last looked (see [Since you looked](/docs/pull-requests-and-issues#since-you-looked)).
- The author, and when it was opened. An **External** badge shows when the author is not a member or collaborator of the repository, and **First-time** when it is their first PR or issue there. The **External** part in **Settings → Appearance → Lists** turns the badge on or off, for rows and the peek.
- For a PR: its branch, with a button to copy its name, and the branch that it merges into.
- For a PR: the **merge status**, a box with one line for each thing that a merge needs:
  - **Reviews**: Approved, Changes requested, or Review required, with the number of approvals, change requests, and open review requests. Click it to see who approved, who requested changes, and whose review is requested. When you can triage in the repository, the button at the right opens a list of people and teams: choose one to request their review (also again after they reviewed), or a checked one to take the request back. GitHub does not request a review from the author of the PR.
  - **Checks**: All checks passed, Checks are running, or Some checks failed, with how many failed, run, passed, and were skipped. Click it to see the failed and running ones; **Show all** lists every check. Hush reads up to 100 checks; when a PR has more, a link opens all of them on GitHub.
  - On an open PR: whether the branch has merge conflicts, and how many review threads are not resolved. **See the threads** opens them in the Files tab.
  - **Files**: how many files changed, with the added and deleted lines. Click it to list them, and click a file to see its changes in the Files tab of the full page. **See the diff** opens the tab too.
- **Project status, assignees, linked items, and labels**: one row under the author and the branches. The row stays on one line, also on a phone: each part shows what fits. When a part grows or shrinks, the parts after it slide to their new place. A part that is empty shows a dashed button: **Project**, **Assignee**, or **Label**. From left to right:
  - **Project status**: the Status of the first GitHub project that has the item (“This week”), and “+1” for each other project. Click it to see all the projects of the item. Choose a project to see its statuses: choose one to change the status, or **Remove from project** (this loses the item's other fields on that project). The arrow at the top opens the project on GitHub; the back arrow, Backspace, or Left goes back to the list. Under the projects of the item are the other projects of the same owner: choose one to add the item to it. This part needs the `project` scope (see [project boards](/docs/github-access#project-boards)). When your token can only read projects, you can see the statuses but not change them.
  - **Assignees**: up to three avatars, with the name of one assignee or the number of people (“4 people”). On a narrow screen, only the avatars show. Click them to see all of them.
  - **Linked**: the issues that the PR closes, or the PRs that close the issue, as in the Development part of GitHub. One shows as its number, more as “2 linked”. Click it to see them; choose one to open it in Hush.
  - **Labels**: the labels that fit, then “+3” for the rest. Click the labels to see all of them. When you cannot change them, each label in that list opens on GitHub.

  When you can triage in the repository (the Triage, Write, Maintain, or Admin role), a click on the assignees or the labels opens a list that changes them on GitHub: search, then choose a person or a label to add it, or a checked one to remove it. **Assignee** and **Label** add the first ones. On a pull request, the assignees show only when someone is assigned: the author usually owns a PR, so an assignee mostly names the person who owns a PR that a bot or an agent opened. A pull request or issue can have up to 10 assignees. GitHub does not assign people who cannot be assigned in the repository.

- The description, then the comments and reviews, oldest first. Under each review are the threads that it started on the diff, as on GitHub: the file, the lines that the thread is about, and the comments with their replies. **Reply** and **Resolve** work here too, and resolved threads start closed. Click the file to see the thread in the Files tab of the [full page](#the-files-tab).
- The checkboxes of task lists in the description and in comments. When GitHub lets you change the text (you wrote it, or you can write to the repository), click a checkbox to check or uncheck it on GitHub. If the text changed on GitHub since the peek loaded it, Hush loads it again and does not save. If Hush cannot find the checkbox in the Markdown, change it on GitHub.
- The reactions under the description and each comment, as on GitHub. Click one to add yours or to take it back; the smile button adds another.
- **Mentioned in Slack**: the Slack icon at the right of the first row, with the number of messages in the PostHog Slack that link to the PR or issue. “20+” means that there are more messages to load. Click the icon to see the messages, newest first, with the channel, the author, and the time. Scroll down to load more. Click a message to open it in the Slack app. Only for members of the PostHog GitHub org: turn it on in **Settings → Account → Slack messages**. Hush searches Slack each time you open the peek and does not keep the results. The icon shows when the search is done, and only when there are messages.
- A comment box at the end.

When the peek opens an item, Hush marks it as read. This stays in Hush: it does not change your notifications on GitHub. Press {{key:dash.read}} to make the item unread again. See [Unread](/docs/pull-requests-and-issues#unread).

### While an item is open

An open item follows GitHub, in the peek and on its full page. A new comment, a new commit, or a finished check shows by itself: in seconds in an org with the [Hush GH app](/docs/github-access#instant-updates), and else within about a minute. What comes in while the item is in front of you counts as read.

Your own changes show at once, such as a label, an assignee, a project status, or a resolved thread. If GitHub refuses a change, Hush takes it back and tells you why.

## The bottom bar

The bar at the bottom of the peek has two parts:

1. The buttons of the view: **Snooze** and **Copy link**. While you have a selection next to the peek, its own bar has them.
2. The **actions on GitHub**: a main button, and **More** for the rest, in three groups: the review, the merge, and the state. On the full page, More is the **…** button at the right end of the bar.

The main button is the action that fits what the item asks of you: **Approve** for a review, **Re-run failed jobs** when CI fails on your PR, and **Merge** when it is ready. To reply, use the comment box at the end of the conversation (there is no Comment button in the bar).

## Actions on GitHub

Hush shows only the actions that make sense now. An action that something holds back is in **More** with the reason, for example “Required reviews or checks are missing”. An action that is out of your reach, such as a review of your own pull request, is not listed, but its key tells you why.

{{ref:actions}}

- **Approve** sends at once. **Approve with a comment…** (in More) opens the comment box.
- **Request changes** and **Comment** ({{key:peek.comment}}, or the palette with {{key:palette}}) need text: the comment box opens. On the Files tab of the full page, Hush goes to the Conversation tab first. {{key:editor.send}} sends it.
- **Merge** has the name of the method that it uses, such as **Squash and merge**. From the main button, More, the key, or the palette, it opens a dialog. There you choose the **Merge method**, and if Hush can delete the branch, you choose if it deletes the branch after the merge. Then choose the merge button or press Enter. Hush remembers both choices on this device; a repository that does not allow the method uses the first method that it allows. Hush merges only the commit that you saw: if someone pushed since, the merge stops, and you can look at the new commits first.
- For a pull request in a [stack](/docs/pull-requests-and-issues#stacked-pull-requests), the merge dialog names the branch that the stack merges into, the pull requests that merge with it, and those that GitHub rebases after it.
- Hush offers to delete the branch only when the branch is in the same repository, is not the default branch, and no open PR is built on it, and when the repository does not delete branches after a merge itself. If GitHub refuses to delete it (for example, a protected branch), the PR is still merged, and the message tells you why the branch stayed.
- While an action runs, a message says so (for example “Merging…”). When the action is done, the message tells the result.
- **Approve workflows to run** shows when workflow runs of the PR wait for the approval of a maintainer, for example on the first PR of a contributor from a fork. It is in More and in the merge status box. You must have write access to the repository.
- **Enable auto-merge** shows when the repository allows it and the PR cannot merge yet: GitHub merges it when the checks and reviews pass. It uses the merge method that you last chose in the merge dialog.
- **Ready for review** shows on a draft PR, and **Convert to draft** on an open PR, when you can edit the PR ({{key:peek.draftReady}}). On a draft with nothing else to do, **Ready for review** is the main button.
- **Close**, **Reopen**, **Enable auto-merge**, **Ready for review**, and **Convert to draft** can be taken back with **Undo** in the message, or with {{key:undo}}.

After an action, Hush checks the item again at once, so the lists update without a sync.

The keys work while the peek is open, and on the full page. You can [change them](/docs/keybinds#change-a-key), in the “Actions on GitHub” group.

## The comment box

The box at the end of the conversation posts a comment. It can also approve or request changes with your text. {{key:editor.send}} sends. You can write Markdown, the same as on GitHub.

Type **@** to mention someone: the people in the conversation come first, then the other people of the repo, then your organization's teams (**@org/team**). Type **#** for an issue or pull request of the repo: first the most recently updated, then the ones that match your number or title words. **owner/repo#** finds them in another repo. Type **:** and two letters for an emoji, as in Slack (**:ta** finds 🎉); a full shortcode such as **:tada:** becomes its emoji. {{key:editor.suggestNext}} and {{key:editor.suggestPrev}} move in the list, {{key:editor.suggestPick}} puts the pick in the text, and {{key:editor.suggestClose}} closes the list.

GitHub.com makes its own list with private data, so the order can be a little different there. The people and items are the same.

### Edit your comments

Point at one of your comments or review messages in the conversation, and choose the pencil. Change the Markdown, then choose **Save** or press {{key:editor.send}}. **Cancel** or Escape closes the editor without saving. Hush keeps an edit that you did not finish in this browser, also when a save fails. The pencil shows only on your own comments that GitHub lets you update.

### Images and videos

To attach an image or a video, paste it, drop it on the box, or click the paperclip. This works in every comment box: the conversation, line comments, replies, and the review summary. Hush uploads the file to GitHub, as GitHub.com does, so a file in a private repository stays private. The box shows **Uploading…** until the file is on GitHub, and you cannot send until then.

- GitHub accepts PNG, JPEG, GIF, WebP, SVG, MP4, MOV, and WebM files.
- An image or a GIF can be 10 MB. A video can be 10 MB on a free GitHub plan, and 100 MB on a paid plan.
- GitHub lets you attach files only in repositories that you can push to. Where you cannot, the paperclip does not show.
- An upload cannot be undone: if you delete the link from your comment, the file stays on GitHub.

Hush keeps what you type in the box in this browser until you send it, one draft for each pull request or issue. You can close the peek, or reload Hush, and come back to it. Drafts older than 30 days go away, and signing out deletes them all.
