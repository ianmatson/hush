---
title: Notifications
description: Alerts on your devices and in Slack, what alerts you, quiet hours, digests, and the alert history.
---

An **alert** tells you that something happened on a pull request or issue of your [views](/docs/views). It goes to your devices as a push notification, to Slack as a direct message, or to both, and it stays in the [alert history](#alert-history). **Settings → Notifications** has three parts: where alerts go, what alerts you, and when they come.

## Turn on push

Push notifications come also when Hush is closed. They are per device: turn them on in each browser or installed app that should get alerts.

1. In **Settings → Notifications → Where alerts go**, turn on **Push**. The browser asks for permission.
2. Choose **Send a test** to check it.

Under the switch is every device that gets push. **Add this device** adds the browser that you use now, and **Remove** takes a device off the list. Up to 10 devices can get push. Turn the switch off to pause push on all of them: Hush keeps the list.

**iPhone and iPad:** push works only in an installed web app (iOS 16.4 or later). Open Hush in Safari, choose Share → **Add to Home Screen**, open Hush from the Home Screen, and turn on push there.

## Slack

Hush can send your alerts as Slack direct messages from the **Hush** app, as well as push or in place of push. Each message has the alert and an **Open in Hush** button, which opens the pull request or issue on its page in Hush. A digest is one message with a list.

1. In **Settings → Notifications → Where alerts go**, choose **Connect** next to **Slack**.
2. Slack asks you to choose a workspace and to allow Hush to send you messages. An admin of your workspace may need to approve the app first.
3. Choose **Send a test** to check it.

**Push** and **Slack** each have a switch, so alerts can go to both, to one, or to neither ([`alertChannels`](/docs/settings#alertchannels-push)). Everything else on this page is the same for both. The Hush app can only send you direct messages. It cannot read your messages or channels.

**Disconnect** stops Slack alerts for you. To remove Hush from the whole workspace, a workspace admin removes the app in Slack; Hush then deletes what it stored for that workspace. See [Privacy](/privacy#slack) for what Hush stores.

## What alerts you

Hush alerts you about facts, not guesses. Each time Hush reads a pull request or issue from GitHub, it compares it with the last read. When one of the facts that you turned on became true, it alerts you. Choose the facts in **Settings → Notifications → What alerts you** ([`pushFacts`](/docs/settings#pushfacts)):

| Fact                                       | Default | Alerts you when                                                                            |
| ------------------------------------------ | ------- | ------------------------------------------------------------------------------------------ |
| Your review is requested                   | on      | Someone requests your review by name, also again after your review.                        |
| Your team's review is requested            | off     | Someone requests the review of a team that you [track](/docs/views#teams).                 |
| You are assigned                           | on      | Someone assigns you to a pull request or an issue.                                         |
| You are mentioned                          | on      | Someone writes @you or @your-team.                                                         |
| Someone replies                            | on      | Someone comments on your pull request or issue, or comments right after your comment.      |
| Your pull request is approved              | on      | Someone approves your pull request.                                                        |
| Changes are requested on your pull request | on      | Someone requests changes on your pull request.                                             |
| CI fails on your pull request              | on      | The checks of your pull request start to fail.                                             |
| CI passes on your pull request             | off     | The checks of your pull request pass.                                                      |
| A snooze ends                              | on      | The thing that you [snoozed](/docs/pull-requests-and-issues#snooze) an item until happens. |

- **Something new is in a view:** choose the views that also alert you when a pull request or issue comes in, also when it comes back after it left. Items that you opened do not alert you, and items where the newest comment or review is yours do not. When you change a view's searches, the items that it finds then do not alert you. After a pause, the items that Hush finds again do not.
- What you do yourself never alerts you. Comments and reviews by bots never do.
- A muted item never alerts you. An item that you snoozed until a time or until something happens alerts you only when its snooze ends.
- The first time Hush reads an item, it alerts you only about events of the last hour.

To get fewer alerts, turn off facts, [mute](/docs/pull-requests-and-issues#snooze) items that you do not want to hear about, or change the pace below.

Hush checks GitHub at least every 3 minutes while an alert can go somewhere, so an alert can come a few minutes after the event. With the [Hush GH app](/docs/github-access#instant-updates), it comes in seconds. When more than 3 items arrive in one check, they come as one: “5 alerts”.

A push opens its pull request or issue on GitHub. A push that lists many alerts opens Hush. Pushes have no buttons: to snooze or mute the item, open it in Hush.

## When they come

Busy pull requests change many times a day. All the facts about one item (a review request, a CI failure, a reply) share one alert, and a later one replaces it. **Settings → Notifications → When they come** has the rest:

- **Quiet hours**: see [below](#quiet-hours).
- **Pace**: **One by one** (the default) sends each alert at once. **Up to a limit** sends some, then the rest wait and come as one ([`pushLimit`](/docs/settings#pushlimit)). **Together** collects them, and sends one every 5 to 240 minutes ([`pushDigestMinutes`](/docs/settings#pushdigestminutes)). With the last two, **Blockers at once** lets an item skip the wait when its text says that it blocks something, or is about an incident ([`pushUrgentNow`](/docs/settings#pushurgentnow)). It needs [smart decisions](/docs/settings#smartdecisions).
- **The same item** ([`pushRepeat`](/docs/settings#pushrepeat)): **Once** (the default) alerts you once, and then not again until you open Hush, read it on GitHub, or act on it. **Per reason** also alerts you when, for example, “Review requested” becomes “Changes requested”. **Each time** alerts you at every update. A snooze that ends always alerts you.
- **Also while you use Hush** ([`pushWhileOpen`](/docs/settings#pushwhileopen)): off by default. While you use Hush on any device, what is new shows in Hush, and goes in the [alert history](#alert-history). Hush is in use when its tab or app has focus and you used it in the last 5 minutes.
- **Clear old alerts** ([`clearNotifications`](/docs/settings#clearnotifications)): **All at once** (the default) removes Hush's alerts from a device when you open Hush there. **One by one** removes only the alert of the item that you open.

A browser must show something for each push, so Hush cannot remove an alert from another device. iPhone and iPad can show a new alert in place of a replaced one, and can keep alerts that Hush asks to remove.

## Quiet hours

During quiet hours, alerts wait. When the hours end, **one alert** lists what waited: “4 alerts while quiet”. Turn on **Quiet hours** in **Settings → Notifications → When they come**, and set the two times. **All weekend** also makes Saturday and Sunday quiet.

- A time range such as 22:00 to 07:00 ends the next morning.
- The times are in one time zone. If you travel, Hush says which one, and has a link to use your current one.
- The [alert history](#alert-history) shows the alerts that wait.

In settings.json this is [`quietHours`](/docs/settings#quiethours).

## Alert history

The bell in the header lists up to 100 alerts from the last 30 days, by day, newest first, also those that waited during quiet hours. A dot marks the alerts that are new since you last opened the list.

Choose an alert to open the [full page](/docs/peek#full-page) of its pull request or issue.

A count of the new alerts can also show on the browser tab and on the app icon. See [Browser tab](/docs/appearance-and-menus#browser-tab).
