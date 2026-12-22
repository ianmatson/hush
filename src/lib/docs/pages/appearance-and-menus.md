---
title: Appearance and menus
description: The theme, how your lists look, the counts on the browser tab, the right-click menu, and the swipes.
---

Hush saves each of these at once. When you reset something, the message has **Undo**.

## Theme

**Settings → Appearance → Theme** has two choices. Both are for this browser only, so they are not in settings.json.

- **Mode**: Light, Dark, or System (follows your computer).
- **The color theme**: each one has a light and a dark version, and the mode picks one. They come from [tweakcn](https://tweakcn.com).

The [command palette](/docs/keybinds#search-and-commands) changes both too: type “dark”, “light”, or “theme”. The themes:

{{ref:themes}}

## Lists

**Settings → Appearance → Lists** sets how your views show each pull request and issue. A preview there shows each change.

- **Layout**: **Cards** show the title, and a line of facts below it. The **Table** shows one line for each item, in columns.
- **What a row shows**: choose the parts of a card, or the columns of the table. See [Row layout](/docs/pull-requests-and-issues#row-layout).
- **Click opens**: the [peek](/docs/peek) next to the list, or the [full page](/docs/peek#full-page).

## Browser tab

**Settings → Appearance → Browser tab** shows what waits for you, also when Hush is in the background. These settings are for this browser only.

- **What counts**: new alerts (the default), unread items, and the pull requests and issues that are your turn, or your team's. Choose as many as you want.
- **In the title**: the total, such as “(3) Hush”, or each count, such as “(7 unread · 3 PR)”.
- **On the tab icon**: the number, or a dot, in the color that you choose. Safari may ignore icon changes after the page loads.
- **On the app icon**: a badge, when Hush is on your Home Screen or in your dock.

Nothing shows when the count is 0.

## Menu

The right-click menu of a pull request or issue, and its **⋯** menu on a phone, has the actions for it. **Settings → Shortcuts → Menu** shows the menu as it looks. Change it there:

- Drag an item to move it. With the keyboard, focus its handle and press the up or down arrow.
- The × next to an item removes it.
- The chips below the menu add the items that are not in it, and dividers.
- **Reset** brings back the default menu.

Items that do not apply are left out when the menu opens, such as Open on GitHub when it is the same as the main action.

### Menu items

In settings.json, the menu is [`menus.dash`](/docs/settings#menus-dash): a list of these ids. `"sep"` is a divider.

{{ref:menus}}

## Swipes

On a phone or tablet, swipe a row to the right or to the left:

- **A short swipe** rests open: the action shows as a button beside the row. Tap it to act. Tap the row, or swipe it back, to close it.
- **A long swipe** (past about half of the row) acts at once.

You choose the action of each direction in **Settings → Shortcuts → Swipes**. The defaults: swipe right is **Snooze until new activity**, and swipe left is **Mute**. The other choices are **Read / unread** and **Nothing**.

Only a finger swipes. A mouse or a pen never does. In settings.json, the actions are [`swipe.dash`](/docs/settings#swipe-dash).
