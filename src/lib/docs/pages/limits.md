---
title: Limits, timing, and data
description: How often Hush checks GitHub, what it stores, how long it keeps it, and the limits on views, categories, and devices.
---

## Timing and limits

{{ref:limits}}

Hush checks more often while you use it, because a check costs GitHub requests and Cloudflare requests for each user. When you open Hush after a pause, it checks again within a few seconds.

### Your GitHub limit

GitHub lets each account use a [limited number of points](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api) each hour, usually 5,000. The limit is for all your tools together: Hush, the GitHub CLI, and agents that use it. A check costs one point for each search of your views. With more than 10 searches, Hush checks a little less often (with 20 searches, every 2 minutes), so its checks never use more than 600 points an hour.

When less than 20% is left, Hush leaves the rest to your other tools: it checks every 15 minutes until the limit starts again, and the list says so. You can still refresh, and act on items. To see what is left, run `gh api rate_limit`.

## What Hush sees

Hush sees the pull requests and issues of your views, and of the searches that you run, and their facts. It does not read your GitHub notifications. It reads code only when you open the Files tab of a PR.

## What Hush stores

- **Your account**: your GitHub login, name, and avatar, and your token, encrypted.
- **Your data**, in storage of its own for each user: the facts of each PR and issue (CI, reviews, the start of the description, the 2 newest comments), Jev's answers (unless you turned off smart decisions), the categories that you chose, your settings, your alert history, when each item last pushed and why, the pushes that wait (quiet hours, a digest, a limit), your push devices, your snoozed and muted items, and what each item looked like when you last looked at it.
- **Sessions and feeds**: a hash of each sign-in session (with its browser and when it was last used), and a hash of each feed address.

Hush does not store what the [search page](/docs/views#search-github) finds. It keeps alerts for 30 days. When Hush no longer tracks an item, it deletes the item's facts after 30 days with no change. **Delete your account** (Settings → Account → Your data) deletes all of it at once. Nothing is shared with anyone (except TypeSafe's Jev model, unless you turn off [smart decisions](/docs/settings#smartdecisions); see [Privacy](/privacy)), and Hush has no analytics.

The browser keeps a copy of your lists, so that Hush opens at once, and the comments that you did not send yet (see [The comment box](/docs/peek#the-comment-box)). **Sign out** clears both.

## Open source

Hush is open source: [github.com/ianmatson/hush](https://github.com/ianmatson/hush). It runs on Cloudflare Workers.
