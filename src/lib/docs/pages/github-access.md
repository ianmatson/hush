---
title: GitHub access
description: What Hush can read and do on GitHub, why an org can be missing, and when to use a custom token.
---

## What Hush asks for

You sign in with GitHub. Hush asks for three scopes:

| Scope      | Why Hush needs it                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `repo`     | Read your pull requests and issues (CI, reviews, comments), and act on them when you ask: approve, comment, merge, close. |
| `read:org` | Find your teams, for team review requests and `@team` searches.                                                           |
| `project`  | Read project boards for [board searches](/docs/views#project-boards), and change an item's project status from the peek.  |

GitHub's OAuth scopes cannot be narrower than these: `repo` is the only one that reads private pull requests. Hush does not ask for your notifications or your email address.

### Project boards

Tokens from a sign-in before Hush read project boards do not have the `project` scope. Then a view with a board search shows a note, and the peek shows no project status. **Sign in again**, in **Settings → Account → GitHub access**, gives Hush the scope.

For a [custom token](#custom-token) from the GitHub CLI, run `gh auth refresh -s project`, and then replace the token with the output of `gh auth token`.

## What Hush does on GitHub

Hush writes to GitHub only when you act. It does not touch your GitHub notifications.

| In Hush                          | On GitHub                                                                  |
| -------------------------------- | -------------------------------------------------------------------------- |
| Snooze, Mute, Read, Unread       | Nothing. These stay in Hush.                                               |
| Actions in the peek              | The action itself: a review, a comment, a merge, a re-run, a close.        |
| Review comments and Viewed files | Your comment or reply, a resolved thread, or GitHub's own **Viewed** mark. |
| Project status in the peek       | Changes the item's status, moves it to another project, or removes it.     |
| A reaction in the peek           | Adds your reaction, or removes it.                                         |

## When an org is missing

Many orgs allow only the apps that an owner approved. **Until an owner approves Hush, GitHub hides that org completely**: its private repositories, its pull requests and issues, and even the fact that the org exists. So Hush cannot tell you which orgs are missing. It can only show the ones it sees.

After you sign in, a note lists the orgs that Hush can see. The same list is in **Settings → Account → GitHub access**, under **Organizations**. If one is missing:

1. Choose **Request approval**. GitHub asks the org's owners to approve Hush.
2. Until they do, you can [use a custom token](#custom-token).

**Don't show again** in the note hides it in this browser.

### SAML single sign-on

If an org uses SAML SSO, GitHub asks you to authorize Hush for it when you sign in. If you did not, GitHub hides the org's private repositories, and your views do not show their items. Sign in again and authorize the org. For a custom token, choose **Configure SSO** next to the token on github.com/settings/tokens.

## Instant updates

Hush learns about changes by running the searches of your views: about every minute while you use it, and every 3 minutes with push on. An org can also install the **Hush GH** app. Then GitHub tells Hush at once when a pull request or issue in that org changes, and your views update in seconds. For everything else, the searches continue as before.

- **To install it,** go to **Settings → Account → Instant updates**. It lists your own account and the orgs that your sign-in can see, with the state of the app on each. Choose **Install**. If you are not an owner of an org, GitHub asks one for you. An owner can install the app on all repositories or only on some.
- **The app can only read** metadata, pull requests, issues, and checks. It cannot change anything on GitHub, and it gives Hush no access of its own: when an item changes, Hush reads it again with the access of each person who tracks it.
- **The app does not replace the [org approval](#when-an-org-is-missing).** If an org has not approved Hush, Hush still cannot read the org's private items, and the app cannot change that.
- **New items come in seconds too** when you open them, when someone assigns them to you, or when someone asks you or your team for a review.
- **The searches still bring** other new items, an item that joins or leaves a view because of a GitHub-only search term such as a label, CI results of pull requests from forks and of CI services that report only a commit status, and everything in orgs without the app.
- **To remove it,** choose **Manage** next to the account, and then **Uninstall** on GitHub. Only an owner can uninstall it from an org.

The same place shows when the last update for one of your items came in.

## Custom token

A custom token is a token that you give Hush in place of your GitHub sign-in. Use one only when an org has not approved Hush yet.

1. Get a token for **your own account**:
   - The GitHub CLI's token: run `gh auth token`. Many orgs already approved the GitHub CLI.
   - Or a classic personal access token with the `repo`, `read:org`, and `project` scopes, if the org allows classic tokens.
2. In **Settings → Account → GitHub access**, choose **Use a token**.
3. Paste the token and choose **Save**. Hush checks that it belongs to the account you signed in with, and syncs again at once.

Do not use a fine-grained token: it covers only one owner, so your views miss the items of all others.

While Hush uses a custom token, GitHub access shows **Custom token**. Signing in again keeps it. To stop using it, choose **Use GitHub sign-in**; to change it, choose **Replace**.

## Sign out and delete your account

**Sign out** is in the account menu and in **Settings → Account → GitHub access**. **Delete your account** is in **Settings → Account → Your data**.

- **Sign out** ends the session in this browser and clears the Hush data cached in it. All its open tabs go to the sign-in page. Hush keeps checking GitHub for your other devices.
- **Delete your account** stops all checks and deletes everything Hush stores about you: your token, the facts of your pull requests and issues, your settings, alert history, push devices, and feeds. It also ends Hush's access on GitHub (**Settings → Applications → Authorized OAuth Apps** there). Your pull requests and issues do not change.

### Where you are signed in

**Settings → Account → Browsers** lists each browser where you are signed in, with when it was last used. **Sign out** next to one ends that session; **Sign out everywhere else** ends all but this one. Use it if you lose a device.

A session ends after 7 days with no use, or 30 days after sign-in; then sign in again. When GitHub refuses your token (for example, because you revoked Hush on GitHub), Hush tries again for ten minutes. Then it signs you out everywhere, and sends one last alert to your devices and Slack.
