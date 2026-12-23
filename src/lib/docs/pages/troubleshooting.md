---
title: Troubleshooting
description: What to do when an item is missing, pushes do not arrive, or Hush shows an error.
---

## An org or a repository is missing

The org has probably not approved Hush. GitHub then hides the org completely. Check **Organizations** in **Settings → Account → GitHub access**. If the org is not there, choose **Request approval**, and [use a custom token](/docs/github-access#custom-token) until an owner approves Hush.

If the org uses SAML single sign-on, and its items do not show in your views, sign in again and authorize Hush for that org.

## A pull request or issue is missing

Hush shows only the pull requests and issues that the searches of your views find. An item that only sent you a GitHub notification does not show in Hush.

- Check that one of your [views](/docs/views) finds the PR or issue. If none finds it, change a view's searches, or add a view that finds it, in **Settings → Views**.
- A view can hide what bots open and the drafts of others: the **Mine** view does. A line below the list says how many it hides now. Choose **Show** there, or ask for them in a search (`is:draft`, `author:bots`). See [What a view hides](/docs/views#what-a-view-hides).
- Hush does not show releases, CI and workflow runs, discussions, commits, security alerts, or invitations. Read them on GitHub.
- A new item can take a minute to show, and GitHub's own search can be a little late. When you come back after a pause, Hush checks at once. Press {{key:list.refresh}} to search now.
- Snoozed and muted items do not show: press {{key:dash.showSnoozed}} to list them.

## “GitHub rejected the token”

The token no longer works: you revoked Hush on GitHub, the token expired, or a custom token was deleted. Hush tries again for ten minutes, because GitHub sometimes refuses a good token. Then it signs you out everywhere. Sign in again. With a custom token, replace it in **Settings → Account → GitHub access**.

## “Your hourly GitHub limit is almost used up”

Your tools share one limit on GitHub, and another tool probably used most of it. Hush checks every 15 minutes until the time in the message. See [Your GitHub limit](/docs/limits#your-github-limit).

## An item is in the wrong section

- Look at the row: its reason says whose turn it is, and why. See [whose turn it is](/docs/pull-requests-and-issues#whose-turn-it-is).
- Check the view's **Group by**: the sections come from it. See [Group by](/docs/pull-requests-and-issues#group-by).
- [Categories](/docs/categories) do not change whose turn it is.
- A pull request that a bot opened is not your turn, unless it asks for your review by name. A review request to one of your teams is your team's turn, not yours.
- If an item does not need you, snooze it ({{key:dash.snooze}}) until something new happens, or mute it ({{key:dash.mute}}).
- Press {{key:list.refresh}} to check GitHub again now.

## An item still says it is your turn

Hush sees a review, reply, or push that you did on GitHub at its next check, within about a minute while you use Hush. Press {{key:list.refresh}} to check at once.

## Pushes do not arrive

1. In **Settings → Notifications**, check that **Push** is on and that the list below it has “This device”. Then choose **Send a test**.
2. Check that your system allows notifications from the browser, and that focus modes or Do Not Disturb are off.
3. Check [quiet hours](/docs/notifications#quiet-hours), and that the fact is one that [alerts you](/docs/notifications#what-alerts-you). Muted items never do.
4. Check [when alerts come](/docs/notifications#when-they-come):
   - An item alerts you once, and then not again until you open Hush or act on it ([`pushRepeat`](/docs/settings#pushrepeat)).
   - While you use Hush on any device, alerts show only in Hush ([`pushWhileOpen`](/docs/settings#pushwhileopen)).
   - A digest or a limit makes alerts wait.
5. On iPhone and iPad, push works only when Hush is on the Home Screen.
6. **Remove** the device from the list, and add it again.

Pushes can come a few minutes after the event: Hush checks GitHub at least every 3 minutes while push is on.

## Slack alerts do not arrive

1. In **Settings → Notifications**, check that **Slack** is connected and on. Choose **Send a test**.
2. If Slack is not connected any more, connect it again. Hush removes the connection when the app is removed from the workspace, when its access is revoked, or when your Slack account is deactivated.
3. The other steps under [Pushes do not arrive](#pushes-do-not-arrive), from step 3, apply to Slack too.

## A view is empty or incomplete

- Hush sends the GitHub words of a search to GitHub, then checks its Hush words. Open a search in **Settings → Views**: the line below it says how many results GitHub finds, and links to them. See [In a view's search](/docs/query-language#in-a-views-search).
- Hush keeps the 100 most recently updated results of each search. Narrow a big search with `repo:`, `label:`, or `org:`.
- `@team` searches need your teams. If **Settings → Views → Teams** says “No teams”, the token needs `read:org`, and SAML orgs must authorize it. Choose **Look again** after you join a team.
- Snoozed and muted items: press {{key:dash.showSnoozed}} to show them.
- When the view hides what bots open or the drafts of others, a line below its list says how many. See [What a view hides](/docs/views#what-a-view-hides).

## An item is in the wrong category

- A category that you chose by hand wins. Right-click the item, choose the group's name, and then **Choose automatically** to remove your choice.
- The first category whose rule matches wins. Check the order in **Settings → Categories**.
- Jev chooses only among categories with a description, and only when a group has two or more of them. It reads an item again only when its title, description, or labels change, or when you change the descriptions of a group. Choose **Ask again** in **Settings → Categories → Smart decisions** to ask about all of them now.
- When Jev is off or cannot answer, and no rule matches, the item is Not sorted in that group: it has no category from the group.
- Rules cannot use `category:`.

## settings.json does not save

Hush shows the first error in the bar at the bottom, and saves nothing until the file is valid. The error names the setting, for example `"quietHours.timeZone is not a known time zone."`. `Unknown setting "botsAreFyi".`, `Unknown setting "rules".`, or a message like them means that the file has a setting that Hush no longer has. Remove it. Categories are in [`categoryGroups`](/docs/settings#categorygroups) now. The type and the allowed values of each setting are in [settings.json](/docs/settings#every-setting).

## An action in the peek is not there

Hush shows only the actions that make sense now. Look in **More**: an action that something holds back is there with the reason, such as “It has merge conflicts.” An action that you may not do, such as a merge in a repository that you can only read, is not listed: press its key, and Hush says why. See [Actions on GitHub](/docs/peek#actions-on-github).

## An installed org sends no instant updates

If items of an org with the Hush GH app still update only every few minutes, check these:

- **The org approved Hush.** The app sends changes, but Hush reads each item with your own access. See [When an org is missing](/docs/github-access#when-an-org-is-missing).
- **The app has the repository.** An owner can install the app on selected repositories only. **Manage** in **Settings → Account → Instant updates** opens the list on GitHub.
- **The app is not suspended.** An owner can suspend it; Hush then says “An owner suspended the app”.
- **The change is one that webhooks cover.** CI of pull requests from forks, and some new items, come from the searches of your views. See [Instant updates](/docs/github-access#instant-updates).

## Hush looks out of date

An installed app can stay in the background for days. Each time Hush comes back to the screen, it checks for a new version and loads it. To load it at once, reload the page, or close the app and open it again.

## Still stuck

Open an issue on [GitHub](https://github.com/ianmatson/hush/issues), or email [support@hush-gh.com](mailto:support@hush-gh.com), with what you did, what you expected, and what Hush showed.
