---
title: Views
description: The tabs in the top bar. Each view shows the open pull requests and issues that its GitHub searches find.
---

A **view** is a tab in the top bar, at `/v/<id>`. It shows the open pull requests and issues that its [GitHub searches](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests) find. Hush starts with one view, **Mine**: the work that involves you.

{{ref:views}}

Add a view for work that does not mention you, such as a repository that you are responsible for, a label, or a project board:

| View        | Searches                                           |
| ----------- | -------------------------------------------------- |
| Website     | `repo:acme/website is:open`                        |
| Bugs        | `org:acme is:issue is:open label:bug`              |
| This sprint | `project:acme/12 status:"This week","In progress"` |

A view never mixes with another view: it shows only what its own searches find. An item can be in more than one view.

## Make a view

1. Choose **+** at the end of the top bar, or **Add a view** in **Settings → Views → Your views**.
2. Give the view a name. It is the label of its tab.
3. Write a search, or build it from chips. Both show the same search: when you change one, the other follows. Below it, Hush says how many results GitHub finds, and links to them on GitHub.
4. Choose how the view [groups](/docs/pull-requests-and-issues#group-by) its items, and choose **Save**.

To build a search from chips, choose **Condition**, then pick what to look at (the author, a label, the size…) and a value. Choose a chip to change it, or to turn it into “is not”.

## Searches

- A search uses the [query language](/docs/query-language): GitHub search words, and Hush words such as `size:<50`, `-author:bots`, or `category:effort/low`. Hush sends the GitHub words to GitHub, then keeps the results that match the Hush words. See [In a view's search](/docs/query-language#in-a-views-search).
- `@me` is you. `@team` runs the search once for each team that you track. `team-review-requested:@team` is one search for all of them: Hush searches `review-requested:@me` and keeps the PRs that ask one of your tracked teams (it leaves out your own PRs).
- A search with `is:pr`, or a word that only pull requests have (such as `review-requested:` or `reviewed-by:`), finds pull requests. With `is:issue`, issues. With neither, both.
- Hush adds `archived:false` to each search, unless the search says `archived:`.
- A view has up to 5 searches. Hush keeps the 100 most recently updated results of each search.
- A search that names no person, team, repository, organization, or project looks at all of GitHub. Hush warns you, because it keeps only the newest 100 results.

### Project boards

A search can read a GitHub project board. Name the project with `project:` and one or more columns with `status:`:

`project:acme/12 status:"This week","In progress" no:assignee`

- Hush reads this search from the board, not with GitHub search. The rest of the search uses the [board's filter words](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects), such as `assignee:@me`, `no:assignee`, `label:bug`, and `-status:Done`.
- `acme/12` is the owner of the project and its number, from the project's address (`github.com/orgs/acme/projects/12`).
- Hush does not add `archived:false` to a board search.
- Draft items on the board are left out: they are not pull requests or issues.
- Hidden bots and others' drafts are not hidden here: someone put them on the board.
- It needs the `project` scope. A token from before Hush read boards does not have it: then a note above the list says so. See [project boards](/docs/github-access#project-boards).

A search with `project:` but no `status:` is a normal GitHub search: it finds every open item in the project, whatever its column.

### Teams

**Settings → Views → Teams** shows what `@team` stands for: one chip for each of your teams. Choose a chip to leave a big team out (such as “everyone”). **Look again** finds new teams at once; otherwise Hush looks every 6 hours.

## In a view

- At the top, when a view finds both types, a menu has **Pull requests** and **Issues**, with a count each: check one or both. A new view shows both. {{key:dash.kind}} changes it. This browser remembers the choice for each view.
- The list puts the items into sections, by the view's Group by. See [Pull requests and issues](/docs/pull-requests-and-issues#group-by).
- **Edit this view**, at the end of the **Display** menu, opens the view in **Settings → Views**.
- A view has no filter box. To find an item, press {{key:palette}} to search.
- The number on a tab counts the unread items in the view that are not snoozed, muted, or in [Merged and closed](/docs/pull-requests-and-issues#merged-and-closed). See [Unread](/docs/pull-requests-and-issues#unread).
- {{key:dash.view.1}} to {{key:dash.view.9}} open your first nine views.
- On a narrow window, views that do not fit go in **More**. On a phone, the top bar is one menu.

## Your start view

Hush opens your start view when you open the app (`app.hush-gh.com` or `/v`). By default, this is your first view. To change it, choose a view in **Settings → Views → All views → Start with**. This browser remembers the choice.

## Views and GitHub notifications

Hush tracks the pull requests and issues that your views find. Your GitHub notifications are only a signal: they tell Hush quickly that a tracked item changed, and Hush then reads that item again.

- Hush checks your notifications every few minutes. A notification about an item that no view finds is ignored.
- A notification about an item that Hush does not track yet runs the searches of your views again, at most every 5 minutes. If a search finds the item now, Hush tracks it.
- Some changes come with no notification, such as CI results or your own review. The next search of your views finds them, within about 15 minutes.
- When the searches of all your views stop finding an item (for example, a review request ended), it leaves your views, and Hush stops watching it. A merged or closed item first stays in [Merged and closed](/docs/pull-requests-and-issues#merged-and-closed).
- When you change your views, Hush stops at once to track the items that no view finds now.

Hush never changes your notifications on GitHub: it does not mark them as read or done, and it does not unsubscribe you.

## Change or delete a view

In **Settings → Views → Your views**:

- Choose a view to open it. Then change its name, its searches, and its Group by, make an [Atom feed](/docs/feeds) of it, or delete it with the trash button. You keep at least one view.
- Drag a view to move it. The top bar shows the views in this order.
- **Reset** puts back the Mine view and removes the others.

Nothing changes until you choose **Save**. You can have up to {{value:max-views}} views.

**Settings → Views → All views** hides what bots open, such as dependabot or a GitHub App ([`dash.hideBots`](/docs/settings#dash-hidebots)), and the drafts of others ([`dash.hideOthersDrafts`](/docs/settings#dash-hideothersdrafts)). Both are on by default.

A view can also alert you about each item that comes in. See [What alerts you](/docs/notifications#what-alerts-you).

## In settings.json

Views are the [`views`](/docs/settings#views) setting:

```json settings
{
	"views": [
		{
			"id": "mine",
			"name": "Mine",
			"searches": ["is:pr is:open review-requested:@me", "is:open involves:@me"],
			"groupBy": "role"
		},
		{
			"id": "website",
			"name": "Website",
			"searches": ["repo:acme/website is:open"],
			"groupBy": "status"
		}
	]
}
```
