---
title: settings.json
description: Every Hush setting in one JSON file, what each one controls, its type and default, and how the file is checked and saved.
---

All of your Hush settings are one JSON object. The settings pages edit parts of it; **settings.json** shows all of it, also the settings that no page shows. You can edit it by hand, export it to a file, import a file, or give it to an agent to write.

Open it with **Edit** in **Settings → Account → Your data** ([app.hush-gh.com/settings/json](https://app.hush-gh.com/settings/json)).

## How it works

- **It has only your changes.** A setting that you did not change is not in the file; it uses its default. A new default in Hush then applies to you too.
- **Remove a key to go back to its default.**
- **Save replaces all your settings.** A setting that is not in the file goes back to its default. {{key:editor.save}} saves.
- **Hush checks the whole file first.** If one value is wrong, it shows the error, such as `"Website": unknown color.`, and saves nothing. Unknown keys are errors too. Categories are in [`categoryGroups`](#categorygroups).
- **`dash`, `menus`, and `swipe` are groups.** Write only the keys that you change: `{ "dash": { "staleDays": 5 } }` keeps the other `dash` defaults. A list, such as `categoryGroups` or `views`, is always replaced as a whole.
- **Changes apply at once**, on every device. A change to `categoryGroups` places your items in categories again.

A complete example:

```json settings
{
	"pushFacts": ["review-requested", "mentioned", "replied", "ci-failed"],
	"quietHours": { "from": 1320, "to": 420, "weekends": true, "timeZone": "America/New_York" },
	"pushRepeat": "reason",
	"categoryGroups": [
		{
			"id": "area",
			"name": "Area",
			"categories": [
				{
					"id": "website",
					"name": "Website",
					"color": "blue",
					"rule": "repo:acme/website",
					"description": ""
				},
				{
					"id": "renovate",
					"name": "Renovate",
					"color": "gray",
					"rule": "author:renovate*",
					"description": ""
				}
			]
		},
		{
			"id": "size",
			"name": "Size",
			"categories": [
				{
					"id": "quick",
					"name": "Quick",
					"color": "green",
					"rule": "type:pr size:<50",
					"description": ""
				}
			]
		}
	],
	"views": [
		{
			"id": "mine",
			"name": "Mine",
			"searches": ["is:open involves:@me org:acme", "is:pr is:open review-requested:@me org:acme"],
			"groupBy": "role"
		},
		{ "id": "web", "name": "Web", "searches": ["repo:acme/web is:open"], "groupBy": "status" }
	],
	"dash": {
		"excludedTeams": ["acme/everyone"],
		"staleDays": 5
	},
	"keys": { "dash.snooze": ["d"] }
}
```

### What is not in settings.json

These are not settings of your account, so they are not in the file:

- **This browser only:** the mode and theme, the view that Hush starts with, the counts on the browser tab, the closed sections of your views, unsent comments, and notes that you chose “Don't show again” for.
- **Your data:** push devices, feeds, and what you did to items (Snooze, Mute, read and unread, categories that you chose).
- **Your GitHub access:** the custom token, if any.

## Settings file

**Export** and **Import…**, in **Settings → Account → Your data**, save your settings to a file, and read a file. Use it to keep a copy, to move to another account, or to share your categories.

The file is your settings.json in a small wrapper:

```json
{
	"hush": 2,
	"exportedAt": "2026-09-28T09:00:00.000Z",
	"settings": { "pushRepeat": "reason", "dash": { "staleDays": 5 } }
}
```

- `hush` is the file format version: `2`. Hush refuses a version `1` file (conditions as JSON objects): export it again.
- `settings` has only the changes, the same as settings.json.
- **Import replaces all your settings**, like Save in settings.json. **Undo** in the message brings your old settings back. Settings that Hush does not know are left out.

{{ref:settings}}
