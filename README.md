<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">Email</h1>

<p align="center">
  Read, sort and write email next to your notes: your mailbox in the sidebar, messages and replies in tabs, smart groups and labels, and lists of mail inside any note.
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://img.shields.io/badge/Valley-plugin-4163e4" alt="Valley plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fnausicaa-io%2Fvalley-plugin-email%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/nausicaa-io/valley-plugin-email?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://github.com/nausicaa-io.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/nausicaa-io">nausicaa</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/inbox.png">
  <img src="gallery/light/inbox.png" alt="The inbox in the left sidebar with contact pictures, groups and labels, and a message with a chart, a table and an attachment open beside it">
</picture>

## Your mailbox beside your notes

The Email sidebar lists your messages with the sender's picture from Contacts, a preview of the text, and the groups and labels each message has. Select a message and it opens in a tab: formatted HTML with its tables and images, the full sender and recipient addresses, and attachments you save with a click. The bar above the list filters by label, such as **Needs reply** or **To pay**, and shows how many messages carry each one.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/groups.png">
  <img src="gallery/light/groups.png" alt="The mailbox picker with folders and smart groups and their counts, Work opened to its subgroups, beside a licence renewal labelled To pay and Expires soon">
</picture>

The **Inbox** picker switches between **Recent**, **Unread** and **Flagged**, your folders, and the smart groups with the number of messages in each. A group opens to its subgroups, and the line below the groups shows the ones without mail.

## Sorted into groups and labels

Smart groups say what a message is about, labels say what it needs. A message gets one group, shown in the reader with how sure the sort was, and labels such as **Needs reply**, **To pay** or **Expires soon**. Messages never move: groups and labels are views over your Inbox, and **Sort again**, the **×** on a tag and **Add** change them by hand.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/grouping.png">
  <img src="gallery/light/grouping.png" alt="The Grouping settings with smart groups switched on, the AI provider choice and the group tree with Work opened">
</picture>

Settings → **Email** → **Grouping** turns sorting on with **Sort new mail into groups** and chooses the AI connection that sorts. Each account has its own tree of groups up to three levels deep, with a name, icon and colour, a sentence that says which mail belongs there, and **Always put mail from** senders that are sorted without asking the AI. **Ready-made** adds a set of groups for security codes, work, finance, travel, shopping and newsletters.

## Write in a tab

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/compose.png">
  <img src="gallery/light/compose.png" alt="A reply being written in a tab, with the sender's address, the recipient as a contact chip and the quoted message below">
</picture>

**Reply**, **Reply all** and **Forward** open the message in a **Compose** tab with the quoted text below. Recipients come from your contacts as you type, **Show Cc / Bcc** adds the other fields, and **Save draft** keeps the message for later.

## Mail in your notes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/codeblock.png">
  <img src="gallery/light/codeblock.png" alt="A meeting note with two email code blocks, one listing mail from a client's domain and one listing unread mail">
</picture>

An `email` code block lists messages from your mailbox inside a note: from one sender or domain, with a word in the subject, or only unread mail. Selecting a row opens the message.

## Your data and your accounts

- **Accounts.** Gmail and Microsoft accounts are signed in once under Settings → **Accounts** and shared with Calendar. Any other mailbox is added in Settings → **Email** with its address, password or app password, and IMAP and SMTP servers.
- **Network.** Email connects to your accounts' IMAP and SMTP servers only: `imap.gmail.com`, `smtp.gmail.com`, `outlook.office365.com`, `smtp.office365.com`, and the servers you enter for other mailboxes. Remote images in HTML mail load from the sender's servers while **Remote images** is on for an account; it can be turned off per account.
- **Stored in your realm.** Synced mail is cached in `.valley/plugins/data/email/` for 180 days by default, together with drafts, groups and labels. Passwords are kept in Valley's credential storage, not in the realm.
- **AI sorting is optional.** Grouping is off until you turn it on, and sender rules work without AI. When an AI connection sorts mail, it receives the sender, subject and text of new mail, without attachments or remote images.
- **Contacts and search.** Names and pictures come from the Contacts plugin, and Content Search includes the text of synced messages once **Include Email in Content Search** is on.

## Getting started

1. To use a Gmail or Microsoft account, sign it in under Settings → **Accounts**; Email and Calendar share it.
2. For any other mailbox, open Settings → **Email**, choose **Add mailbox** next to **Mail accounts**, and enter **Email address**, **Password (or app password)**, **IMAP host**, **IMAP port**, **SMTP host** and **SMTP port**. **Add account** checks the connection before it saves. Many providers require an app password here instead of your normal password.
3. The first sync starts at once. While an account exists, Email syncs every minute, also after the next launch.

## Settings

Settings → **Email**:

| Setting | What it does | Default |
| --- | --- | --- |
| **Contacts folder** | Realm folder scanned for `.vcf` contact cards, so Email and AI sorting know senders' names, organizations and groups. | Empty (the whole realm) |
| **Messages per sync** | How many recent messages are fetched from a folder on each sync, up to 500. | 50 |
| **Keep cached mail for** | Days of mail kept offline; mail on the server is not affected. | 180 |
| **HTML content** | Per account: show formatted messages, or plain text when off. | On |
| **Remote images** | Per account: load external images in HTML messages. Senders may detect when you open a message. | On |

Settings → **Email** → **Grouping**:

| Setting | What it does | Default |
| --- | --- | --- |
| **Sort new mail into groups** | Turns smart groups on; each account gets its own groups. | Off |
| **AI** | The AI connection that sorts mail with a sentence. | **Valley default** |
| **Allow multiple groups** | Lets one message belong to up to 3 groups. | Off |
| **Sort at most this many new messages per account a day** | Daily allowance for automatic sorting. | 100 |
| **Label new mail** | Adds labels such as **Needs reply** or **To pay** to new mail. | Off |

## Commands

| Command | Shortcut | What it does |
| --- | --- | --- |
| **Email: Compose** | — | Opens a new message. |
| **Email: Close compose** | — | Closes the message being written. |
| **Email: Open mailbox** | — | Opens a mailbox on the main page. |
| **Email: Sync folder** | — | Syncs the selected folder now. |

Notifications for **New mail**, **Send failed** and **Persistent sync failure** are set under Settings → **Notifications**.

## Email in a note

```email
from: example.com
unread: true
limit: 5
```

`from` and `subject` match part of the sender or subject, `unread: true` keeps unread mail only, and `limit` sets how many rows are shown (5 by default, at most 50). The block lists cached messages of the mailbox selected in Email.

## Troubleshooting

- **Could not connect with these settings.** Check the server names and ports, and use an app password if your provider requires one.
- **Saved password can no longer be unlocked.** Remove the account in Settings → **Email** and add it again.
- **A Gmail or Microsoft account cannot be removed in Email.** It is signed in under Settings → **Accounts**; remove it there.
- **A message is missing from Content Search.** Only synced messages are searchable, and **Include Email in Content Search** must be on under Settings → Search → **Content Search**.

---

## About this repository

Built-in email client. Gmail and Microsoft accounts are signed in once in Settings → Accounts (shared with Calendar); generic SMTP/IMAP (PureMail) mailboxes are added here. Left-sidebar account/folder list, right-sidebar message preview (hidden until you place it), and a full workspace page to read, sync and compose.

Global Content Search includes synced message subjects, senders, recipients, and complete text/HTML bodies through the SDK dataset search contract. Email's source is off by default; turn on **Include Email in Content Search** under Settings → Search → **Content Search**. Selecting a result opens the message in its current account and folder. Messages must be synced before their content is searchable.

This repository owns the plugin’s interface, behavior, dependencies, schemas, tests, translations, and compiled releases. It uses Valley manifest API 5 and the injected SDK 8 (vendored `@valley/plugin-sdk` and `@valley/plugin-testkit` 8.7.1, `@valley/plugin-tools` 6.1.0).

This is an external plugin and is not bundled with Valley. An installed copy lives in the realm's `.valley/plugins/packages/github/email/` (installed from GitHub) or `.valley/plugins/packages/local/email/` (installed from a local package). Core and external installations run with the same sandbox, permissions, and SDK/IPC contract. Ordinary realm documents and saved plugin data (`.valley/plugins/data/email/`) keep their existing locations.

## Installation

Email is installed from its GitHub repository. In Valley, open Settings → **Plugins** → **GitHub**, choose **Add plugin**, paste `https://github.com/nausicaa-io/valley-plugin-email` into **Repository URL** and choose **Check repository**. Pick a branch under **Branch** (normally `main`) and choose **Install**. The repository includes the compiled plugin, so installation needs neither Git nor npm. Updates and branch changes are applied only when you choose them on the plugin's detail page; **Remove installation** keeps your cached mail, drafts, groups and accounts. Once Email is listed in the Valley Community marketplace, it can also be installed from Settings → **Plugins** → **Community** with **Search community**.

Requires Valley desktop 0.1.0 or later and plugin API v5.

## Filters and smart groups

Account and mailbox controls expand inline. Email resolves names and photos through Contacts, stores VIP addresses separately from message flags, and filters contact status, VIP, provider spam status, and virtual categories before SQLite pagination. The reader keeps one scroll area; full addresses and composer Cc/Bcc fields expand on demand.

Smart groups are set up under Settings → Email → Grouping and stored in the plugin data file `smart-groups.json`. Each account has its own tree of groups and subgroups, up to three levels; a group has a name, icon and colour, a decision sentence (“Put mail here when…”), a certainty (60 % for an own group, 65 % for a ready-made one) and “Always put mail from” senders (address, domain, a Contacts entry, or a Contacts group written `group:Family`). The tree folds, searches, reorders and nests by drag (or through the row menu and the Inside field), and one editor is open at a time.

**What an email is about.** A message gets exactly one group unless Allow multiple groups is on. Sender rules decide first, at any depth, and need no provider; Family starts with the Contacts group of that name, because text alone cannot tell family from friends. Otherwise Email asks the chosen classification provider through Valley’s shared classification API: any connection under AI Providers that offers classification (Jev, Laya, later providers) runs the same groups, and Email contains no provider-specific code. With more than eight top-level groups a first question picks the branch (`branch` in the file: security, people, money, life, bulk), the second one the group within it, so no question weighs more than about six answers; while the first answer is below 65 % the two likeliest branches are compared. A group qualifies only at or above its certainty, its subgroups are considered only once it qualified, and the deepest qualifying group wins. Mail no group is sure about goes to the group marked `fallback` (Needs review), which is never offered to the AI and names the closest group in the reader.

The ready-made groups (`src/groupCatalog.ts`) do not overlap: security comes first, then marketing, both from any sender; travel, food, entertainment, home and shopping keep their own receipts; Finance takes every insurance and tax and the bills that fit nowhere else; urgency and tasks are never groups. An account with an older set (`preset` in the file below `PRESET_VERSION`) is offered Switch in Settings: ready-made groups and labels are replaced, own groups and all senders stay, and the messages of a retired group (manual picks included) move to its successor. The first start moves the former shared-group categories into every account with the same ids, so existing assignments keep resolving.

**What an email needs.** Labels are a second, optional kind (`labels` in `smart-groups.json`, off by default), kept in sets: Priority, Response, Action, Timing and Handling. A set’s `mode` says how many labels a message gets: at most one (Response), every one that fits (`many`: Action, Timing; a likely second label is asked about on its own), exactly one (`always`: Handling) or exactly one on an ordered scale (`scale`: Priority, the middle of the answer, so an unsure message is not called urgent). Before anything is asked, labels a message cannot have are left out: `skipAutomatic` (Needs reply) for mail sent by a machine, read from `Auto-Submitted`, `Precedence` and the sender, and `skipGroups` (Urgent, Important, Action, Timing… for marketing and verification codes). A set with nothing left costs no request. Labels are stored beside the groups (`labelIds`, `labelsManual`), never count towards a message’s groups, and filter the mail list through the label bar: labels of different sets narrow each other, labels of one set widen it. Taking a label off a message or setting one by hand makes its labels manual without touching its groups; a label with Remove when I reply disappears once the answer was sent. A label with Show in the mail list switched off (Normal, Low, Reference and Ephemeral from the start) filters and shows in the reader, but stays out of the rows.

**One request per message.** Everything a decision may ask about a message (branch, groups, subgroups, labels; `plannedQuestions`) goes out in one `ai.classify` request with `questions` (SDK 8.13), and the decisions read the answers they need; up to 14 messages are decided at the same time. A provider that takes one question per request (Laya) and a host before SDK 8.13 are asked one question after the other.

Laya runs separately on loopback; model installation and server lifecycle stay outside Valley. There is no automatic cloud fallback.

Smart groups are opt-in with one switch; turning it on gives accounts without groups a set of starter groups, and an account whose groups were all removed is never sent to the provider. Automatic grouping applies to newly arrived, unread, non-spam Inbox messages after a sync baseline. Its default allowance is 100 messages per account in a rolling 24 hours. Initial syncs, historical imports, cache rebuilds, and UIDVALIDITY resets do not automatically enqueue old mail. Use **Sort ungrouped Inbox**, **Pick messages…** or **Regroup this account** to sort older messages explicitly. Provider limits and budgets apply to both paths.

Categories never move messages or change spam status. Manual category assignments remain durable across cache rebuilds and block in-flight automatic results until Reset to automatic. Queue records contain identifiers and progress; provider input includes sender, subject, and normalized body without attachments or remote images. Interrupted or ambiguous requests require an explicit action before retrying.

## Automatic sends

Automatic sends inherit authenticated host causation. Email sets `Auto-Submitted` and its opaque origin header itself and retains a durable receipt before contacting SMTP; uncertain or completed attempts are not replayed. Automatic replies require complete, verified incoming headers and refuse automated, bulk, list, suppressed, or uncertain messages. Manual composing remains unchanged. Incoming header observations are retained through an additive cache migration; old messages without these observations need a fresh sync before automatic replies.

## Package

- `manifest.json`: readable English identity, version, and paired `author` / `authorUrl` arrays.
- `config.json`: runtime entry points, permissions, contributions, and storage declarations.
- `src/`: plugin interface and background engine.
- `locales/`: English, German, Spanish, French, and Simplified Chinese catalogs.
- `tests/`: package-owned checks using the portable SDK testkit.
- `runtime/`: compiled installation artifact, including the package’s locale catalogs.
- `vendor/`: pinned SDK, testkit, and build-tool archives for independent development.

The package’s `manifest.name` and `manifest.description` catalog entries translate its identity, including while disabled. Missing translations fall back to this package’s English catalog. A plugin never falls back to Valley’s catalog or another plugin’s catalog.

## Development and releases

Use Node 24.19.0 and npm 11.17.0. From this repository, run:

```sh
npm ci
npm run check
```

The check validates types and package boundaries, runs the package tests, and rebuilds `runtime/`. It requires no Valley source checkout. Keep the rebuilt runtime, locale files, dependency lock, and vendored tools with each release. Increment the package and manifest versions together.

Valley release maintainers explicitly import the compiled artifact into the application’s `plugins.lock.json`; building Valley does not build or read this repository. All privileged work uses declared SDK capabilities, authenticated IPC, and explicit grants. Disabling or unloading the plugin releases its subscriptions and resources.

## Workflow integration

The backend explicitly registers its supported blocks through `registerWorkflowContribution`. Workflow calls the owning operations with their original authentication, cancellation, grants, revisions, and receipts. The catalogue publishes Draft-07 parameter and port contracts; credential administration and approval bypasses are excluded. Workflow availability is configured separately in Workflow → Plugins. Existing account, connection, and profile settings remain owned by this plugin.

Workflow output collections are explicit: `listAccounts` → `$.accounts`, `listFolders` → `$.mailboxes`, `readFolder` → `$.messages`, `queryMessages` → `$.messages`, `parseAddresses` → `$.addresses`, `applyMessageAction` → `$.messages`. Selectors are relative to each execution item’s `json`. Folder listing deliberately selects structured mailboxes rather than the duplicate folder-name aliases. Message reads and message actions select the returned message list; single-message headers, addresses and attachment metadata remain attributes.

## When the backend runs

While mail accounts exist the Email backend holds a keep-alive and syncs every minute, also after the next launch. Without an account it starts on first use and stops after ten idle minutes; a change of the accounts in Settings wakes it, and adding an account in Email starts the sync at once.

## License

MIT — see [LICENSE](LICENSE).
