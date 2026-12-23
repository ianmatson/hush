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

A view is a search that Hush keeps up to date. So you search first, and then keep the search:

1. Choose **+** at the end of the top bar. It opens the [search page](#search-github).
2. Write a search, or build it from chips. Both show the same search: when you change one, the other follows. Press Enter, or choose **Search**, and change the search until the list is right.
3. Choose **Save as view**, and give the view a name. It is the label of its tab.

The view keeps the Group by and the sort that you chose in **Display** on the search page.

To build a search from chips, choose **Condition**, then pick what to look at (the author, a label, the size…) and a value. Choose a chip to change it, or to turn it into “is not”.

You can also write a view by hand: choose **Add a view** in **Settings → Views → Your views**.

## Search GitHub

The search page (`/search`) answers a question once. It asks GitHub when you search, and again when you press {{key:list.refresh}}. It uses the same [words](/docs/query-language) and shows the same rows as a view.

- To ask with plain words, press {{key:palette}}, type them, and choose **Search GitHub for “…”**. When your words name no person, team, repository, or organization, Hush looks in the owners that your views show most (up to 3), and says which.
- The address of the page holds the search. Bookmark it, or send it to someone.
- Hush shows the 100 results that changed last. When GitHub finds more, a line below the search says how many, and links to them on GitHub.
- You can read an item, act on it, and copy its link. Snooze, mute, and unread work only for items that are also in one of your views.
- Hush does not store the answer, does not count it as unread, and sends no alerts about it. For that, save it as a view.
- Jev reads only the items of your views. For other items, a [category](/docs/categories) shows only when a rule decides it.

## Searches

- A search uses the [query language](/docs/query-language): GitHub search words, and Hush words such as `size:<50`, `-author:bots`, or `category:effort/low`. Hush sends the GitHub words to GitHub, then keeps the results that match the Hush words. See [In a view's search](/docs/query-language#in-a-views-search).
- A search can say “this or that”: `is:open (assignee:@me OR review-requested:@me)`. See [Syntax](/docs/query-language#syntax).
- `@me` is you. `@team` runs the search once for each team that you track. With a minus, it leaves out all of them: `-team-review-requested:@team`. `team-review-requested:@team` is one search for all of them: Hush searches `review-requested:@me` and keeps the PRs that ask one of your tracked teams (it leaves out your own PRs).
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
- It needs the `project` scope. A token from before Hush read boards does not have it: then a note above the list says so. See [project boards](/docs/github-access#project-boards).

A search with `project:` but no `status:` is a normal GitHub search: it finds every open item in the project, whatever its column.

### Teams

**Settings → Views → Teams** shows what `@team` stands for: one chip for each of your teams. Choose a chip to leave a big team out (such as “everyone”). **Look again** finds new teams at once; otherwise Hush looks every 6 hours.

## In a view

- At the top, when a view finds both types, a menu has **Pull requests** and **Issues**, with a count each: check one or both. A new view shows both. {{key:dash.kind}} changes it. This browser remembers the choice for each view.
- The list puts the items into sections, by the view's Group by. See [Pull requests and issues](/docs/pull-requests-and-issues#group-by).
- **Edit this view**, at the end of the **Display** menu, opens the view in **Settings → Views**.
- A view has no filter box. To find an item in your views, press {{key:palette}}. To find one that is not there, [search GitHub](#search-github).
- The number on a tab counts the unread items in the view that are not snoozed, muted, or in [Merged and closed](/docs/pull-requests-and-issues#merged-and-closed). See [Unread](/docs/pull-requests-and-issues#unread).
- {{key:dash.view.1}} to {{key:dash.view.9}} open your first nine views.
- On a narrow window, views that do not fit go in **More**. On a phone, the top bar is one menu.

## What a view hides

A view shows everything that its searches find, except what you tell it to hide. A view that you make hides nothing at first. The **Mine** view that Hush starts with hides bots and the drafts of others.

Choose what a view also shows under **Also show**, in the **Display** menu or in the view in **Settings → Views**:

- **Merged and closed**: an item stays for 24 hours after it closed. See [Merged and closed](/docs/pull-requests-and-issues#merged-and-closed).
- **What bots open**, such as dependabot or a GitHub App. An item that asks for your review, or is assigned to you, always shows.
- **Drafts of others**. Your own drafts always show.

A search that asks for them by name always shows them: one with `author:` (such as `author:app/dependabot` or `author:bots`) shows what bots open, and one with `is:draft` shows drafts.

When a view hides something, a line below its list says how much, such as “This view hides 3 from bots and 1 draft of others”. Choose **Show** there to show them from then on.

## Your start view

Hush opens your start view when you open the app (`app.hush-gh.com` or `/v`). By default, this is your first view. To change it, choose a view in **Settings → Views → All views → Start with**. This browser remembers the choice.

## How views stay up to date

Hush tracks the pull requests and issues that your views find. It runs the searches of all your views again and again, and reads an item's details only when the result says that the item changed.

- While you use Hush, it checks about every minute. With push on, it checks every 3 minutes when you are away. See [Limits](/docs/limits).
- A check finds new items, and also CI results, reviews, comments, resolved threads, and merge conflicts of the items that you have.
- With the [Hush GH app](/docs/github-access#instant-updates), changes arrive in seconds.
- When the searches of all your views stop finding an item (for example, a review request ended), it leaves your views, and Hush stops watching it. A merged or closed item first stays in [Merged and closed](/docs/pull-requests-and-issues#merged-and-closed).
- When you change your views, Hush stops at once to track the items that no view finds now.

Hush does not read or change your GitHub notifications. An item that sent you a notification shows in Hush only when a view finds it.

## Change or delete a view

In **Settings → Views → Your views**:

- Choose a view to open it. Then change its name, its searches, [what it hides](#what-a-view-hides), and its Group by, make an [Atom feed](/docs/feeds) of it, or delete it with the trash button. You keep at least one view.
- Drag a view to move it. The top bar shows the views in this order.
- **Reset** puts back the Mine view and removes the others.

Nothing changes until you choose **Save**. You can have up to {{value:max-views}} views.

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
			"groupBy": "role",
			"hide": ["bots", "drafts"]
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
