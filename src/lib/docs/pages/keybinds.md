---
title: Keyboard shortcuts
description: Every keyboard shortcut, the command palette, and how to change any key.
---

Hush works from the keyboard. Press {{key:help}} on any page to see every shortcut, with your keys. **Keyboard shortcuts** in the account menu opens the same list.

## Search and commands

{{key:palette}} opens search. Before you type, it shows your **Recent** places and what you can do on this page. Type to find:

- **Pull requests and issues** of your views, by title, repository, number, label, or author. Enter peeks at the item, and `Mod`+Enter opens it on GitHub.
- **Actions** on your selection, on the item in the peek or under the cursor, or on the item of a full page. All the choices of its menus are here, so you can type “snooze monday”, “effort low”, or “merge”.
- **This view**: refresh from GitHub, mark all as read, edit the view, hide or show what bots open, or change **Group by** and **Sort by**.
- **Views** and **Settings**: every view, and each settings page.
- **Turn on or off**: type a word from a setting, for example “push”, “blockers”, or “Jev”. Enter turns it on or off.
- **Hush**: undo the last action, switch to dark (or light) mode, choose a theme, or sign out.

Paste the link of a pull request or issue on GitHub to open it in Hush. Search finds only what Hush already has, so its last choice always [searches GitHub](/docs/views#search-github) for the same words.

## Change a key

**Settings → Shortcuts → Keyboard** lists every command by where it works. It shows only on a device with a keyboard.

- Choose a key, then press another one in its place. {{key:list.escape}} cancels, and Backspace removes the key.
- **+** next to a command adds a key. A command can have up to 4 keys, or none.
- If the key already does something where the command works, Hush says so. **Use it here** moves the key to this command.
- The round arrow next to a changed command puts back its default keys. **Reset** at the top puts back all of them.
- The search box finds a command by its name, or by a key: type a key to see what it does.

Your keys are saved at once, and follow you to every device. In settings.json they are the [`keys`](/docs/settings#keys) setting:

```json settings
{ "keys": { "dash.snooze": ["d"], "dash.mute": [], "list.peek": ["Space", "p"] } }
```

Mouse actions are not keys, and cannot change: ⌘-click (Ctrl-click) adds a row to the selection, and Shift-click selects a range.

## Where keys work

A key works in one scope. Keys can repeat across scopes that are never active together ({{key:dash.view.1}} opens your first view, and {{key:page.conversation}} opens the Conversation tab on a full page), but not inside scopes that are active at the same time.

- **Everywhere**: on every page.
- **Views**: in your views.
- **Pull requests and issues**: in your views, on your selection, or else on the item in the peek or under the cursor. On a full page, on its item.
- **Actions on GitHub**: while the [peek](/docs/peek) is open, and on a full page.
- **Full page**: on the [full page](/docs/peek#full-page) of a pull request or issue.
- **Text boxes**: while you type in the comment box or settings.json.

Keys do not work while you type in a text box, except the “Text boxes” keys, Esc, and a search key with `Mod`.

## All shortcuts

The command id is the name in settings.json. `Mod` is ⌘ on a Mac and Ctrl on other computers.

{{ref:keybinds}}
