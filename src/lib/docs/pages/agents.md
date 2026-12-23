---
title: For agents
description: How an AI agent or a script can read these docs, write a user's settings.json, and check it before the user saves it.
---

This page is for AI agents, scripts, and people who automate their setup. It says how to read the docs, and how to set up Hush for a user.

## Read the docs

- [/llms.txt](/llms.txt) lists every page, with its Markdown address.
- [/llms-full.txt](/llms-full.txt) has every page in one file.
- Every page is Markdown at its address plus `.md`: [/docs/settings.md](/docs/settings.md), [/docs/categories.md](/docs/categories.md)… The home pages of the docs, the guides, and the comparisons are [/docs/index.md](/docs/index.md), [/guides/index.md](/guides/index.md), and [/compare/index.md](/compare/index.md).

The reference tables (settings, keys, query words, menu items) are made from Hush's own source code when the site is built, so they match the version that runs.

## What an agent can do

Hush has no public API. Its API accepts only a signed-in browser session, and it may change at any time. So an agent sets Hush up **through the user**:

1. Write the user's settings as JSON (see below).
2. Give it to the user, who pastes it into [settings.json](https://app.hush-gh.com/settings/json) and chooses **Save**, or imports it as a file in **Settings → Account → Your data**.

Hush checks the JSON and shows an error if something is wrong; nothing is saved then. Everything about views, pushes, categories, menus, and keys is in settings.json. The things that are not (appearance, push devices, feeds, a custom token) are listed in [settings.json](/docs/settings#what-is-not-in-settings-json).

## Write settings.json

- Write only what differs from the defaults. Leave out every setting that you do not change.
- **Saving replaces all settings.** Ask the user for their current settings.json first (they can copy it from the page), and change that. A file without their `categoryGroups` puts back the default Effort and Impact groups.
- `categoryGroups`, `views`, and the menus are lists: write the whole list. `dash`, `menus`, and `swipe` are groups: write only the keys that you change.
- Leave `"v"` in `menus` as it is.
- Every key, type, default, and limit is in [settings.json](/docs/settings). The searches of views and the rules of categories are queries (text) in one [query language](/docs/query-language#words). The table there says where each word works.

To make a settings file to import, put the settings in this wrapper:

```json
{ "hush": 2, "exportedAt": "2026-09-28T09:00:00.000Z", "settings": { "pushRepeat": "reason" } }
```

### Check it before the user saves it

Check these, or Hush refuses the file:

- The file has only settings that Hush knows: Hush refuses unknown keys. Categories are in `categoryGroups`.
- `categoryGroups` has up to {{value:max-category-groups}} groups. Each group has `id` (1 to 40 lower-case letters, digits, or dashes; unique), `name` (up to {{value:max-name-chars}} characters), and `categories` (up to {{value:max-categories}}). Each item gets one category from each group, or none (“Not sorted”).
- Each category has `id` (1 to 40 lower-case letters, digits, or dashes; unique across all groups), `name` (up to {{value:max-name-chars}} characters), `color` (`gray`, `red`, `orange`, `amber`, `green`, `teal`, `blue`, `violet`, or `pink`), `rule` (a query, or `""`), `description` (up to {{value:max-description-chars}} characters, or `""`), and an optional `icon` (`"lucide:<name>"` or one emoji).
- Categories have no push settings. They mark items only; they do not change whose turn it is, snooze, mute, or pushes.
- A category's `rule` uses only the words and values of the [query language](/docs/query-language#words), such as `repo:acme/*`, `label:bug`, `type:pr`. Up to 300 characters.
- Category rules cannot use `category:`.
- `views` has 1 to {{value:max-views}} views. Each has `id` (1 to 40 lower-case letters, digits, or dashes; unique), `name` (1 to {{value:max-name-chars}} characters), `searches` (up to {{value:max-view-searches}} searches of 1 to {{value:max-search-chars}} characters), and `groupBy` (`none`, `role`, `status`, `repo`, `author`, `label`, `assignee`, `custom`, `category:<group id>`, or `project:<owner>/<number>` for the Status of a GitHub project), and optionally `sort` (`{ "by", "dir", "turnFirst" }`: `by` is `turn`, `updated`, `created`, `waiting`, `comments`, `size`, or `title`; `dir` is `asc` or `desc`; `turnFirst` keeps your turn first in each section), `pushNew` (`true` to push its new items), `hide` (what the view leaves out, a list of `closed`, `bots`, and `drafts`: merged and closed items, which else stay 24 hours at the end of the list, what bots open, and the drafts of others) and `sections` (up to {{value:max-view-sections}} `{ "name", "rule" }`, for `groupBy: "custom"`; first match wins, then Everything else; rules cannot use `about:` or GitHub only words). A view needs at least one search. A search sends its GitHub words to GitHub and checks its Hush words on the results. It can use `OR` and parentheses, with up to {{value:max-search-choices}} choices in all the searches of a view, but not `about:`.
- Key names follow the [key format](/docs/settings#keys); command ids are in the [table of shortcuts](/docs/keybinds#all-shortcuts).
- `quietHours.timeZone` is an IANA time zone, and `from` and `to` are minutes (0 to 1439) that differ.
- `pushRepeat` is `"once"`, `"reason"`, or `"every"`. `clearNotifications` is `"open"`, `"item"`, or `"never"`.
- `pushDigestMinutes` is `null` or a whole number from {{value:digest-minutes}}. `pushLimit` is `null` or `{ "count", "minutes" }`: `count` is {{value:limit-count}}, and `minutes` is {{value:limit-minutes}}.

## Recipes

**“Mark what is about security, wherever it is.”** Add a Security group next to the default Effort and Impact groups. Its one category asks Jev with `about:` in its rule, so Jev answers yes or no. A description would not work here: with a description, Jev chooses between two or more categories of the group. Items that are not about security are Not sorted in this group:

```json settings
{
	"categoryGroups": [
		{
			"id": "effort",
			"name": "Effort",
			"categories": [
				{
					"id": "low-effort",
					"name": "Low",
					"color": "green",
					"icon": "lucide:timer",
					"rule": "",
					"description": "A pull request that takes minutes to review, or an issue that takes an hour or less to do"
				},
				{
					"id": "medium-effort",
					"name": "Medium",
					"color": "amber",
					"icon": "lucide:clock",
					"rule": "",
					"description": "A pull request that takes up to an hour to review, or an issue that takes up to a day to do"
				},
				{
					"id": "high-effort",
					"name": "High",
					"color": "red",
					"icon": "lucide:calendar-clock",
					"rule": "",
					"description": "A pull request that takes more than an hour to review, or an issue that takes more than a day to do"
				}
			]
		},
		{
			"id": "impact",
			"name": "Impact",
			"categories": [
				{
					"id": "low-impact",
					"name": "Low",
					"color": "gray",
					"icon": "lucide:minus",
					"rule": "",
					"description": "A fix or feature that few people notice, such as a small edge case, internal cleanup, or a minor tweak"
				},
				{
					"id": "medium-impact",
					"name": "Medium",
					"color": "blue",
					"icon": "lucide:chevron-up",
					"rule": "",
					"description": "A fix or feature that some users or teams notice, such as a bug in one workflow or an improvement to one part of the product"
				},
				{
					"id": "high-impact",
					"name": "High",
					"color": "violet",
					"icon": "lucide:chevrons-up",
					"rule": "",
					"description": "A fix or feature that many users notice, such as an outage, data loss, a security hole, a broken core flow, or a major new capability"
				}
			]
		},
		{
			"id": "security",
			"name": "Security",
			"categories": [
				{
					"id": "security-related",
					"name": "Security",
					"color": "red",
					"icon": "lucide:shield",
					"rule": "label:security OR about:\"vulnerabilities, secrets, permissions, or authentication\"",
					"description": ""
				}
			]
		}
	]
}
```

An item with the `security` label is in Security. Jev also puts an item there when it is about vulnerabilities, secrets, permissions, or authentication. A list without the Effort or Impact group removes that group.

**“A tab for my repositories.”** Add a view next to the default Mine view:

```json settings
{
	"views": [
		{
			"id": "mine",
			"name": "Mine",
			"searches": [
				"is:pr is:open review-requested:@me",
				"is:open involves:@me",
				"is:pr is:open reviewed-by:@me -author:@me"
			],
			"groupBy": "role"
		},
		{
			"id": "my-repos",
			"name": "My repos",
			"searches": ["repo:acme/web is:open", "repo:acme/api is:open"],
			"groupBy": "status"
		}
	]
}
```

**“Quiet at night and on weekends in Berlin.”**

```json settings
{ "quietHours": { "from": 1260, "to": 480, "weekends": true, "timeZone": "Europe/Berlin" } }
```

**“Push less: one push each hour, and push an item again when its reason changes.”**

```json settings
{ "pushDigestMinutes": 60, "pushRepeat": "reason" }
```

**“Snooze on D, and no key for Snooze until tomorrow.”**

```json settings
{ "keys": { "dash.snooze": ["d"], "dash.snoozeTomorrow": [] } }
```

**“Skip the everyone team in @team searches.”**

```json settings
{ "dash": { "excludedTeams": ["acme/everyone"] } }
```

## Explain Hush to a user

When a user asks why an item is their turn, the answer is in [whose turn it is](/docs/pull-requests-and-issues#whose-turn-it-is) and the [turn reasons](/docs/pull-requests-and-issues#order-and-reasons). The item's row also says it: its reason (“CI failing”). Categories show on the row, but they do not change whose turn it is.

When a user asks why a pull request or issue is missing, see [How views stay up to date](/docs/views#how-views-stay-up-to-date): Hush shows only the items that the searches of the user's views find. An item that only sent a GitHub notification does not show in Hush.
