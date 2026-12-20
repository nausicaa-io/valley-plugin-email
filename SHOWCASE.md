# Email

## All your mail in Valley

Read, sort and write email next to your notes: your mailbox in the sidebar, messages and replies in tabs, smart groups and labels, and lists of mail inside any note.

![The inbox in the left sidebar with contact pictures, groups and labels, and a message with a chart, a table and an attachment open beside it](gallery/dark/inbox.png)

## Your mailbox beside your notes

The Email sidebar lists your messages with the sender's picture from Contacts, a preview of the text, and the groups and labels each message has. Select a message and it opens in a tab: formatted HTML with its tables and images, the full sender and recipient addresses, and attachments you save with a click. The bar above the list filters by label, such as **Needs reply** or **To pay**, and shows how many messages carry each one.

![The mailbox picker with folders and smart groups and their counts, Work opened to its subgroups, beside a licence renewal labelled To pay and Expires soon](gallery/dark/groups.png)

The **Inbox** picker switches between **Recent**, **Unread** and **Flagged**, your folders, and the smart groups with the number of messages in each. A group opens to its subgroups, and the line below the groups shows the ones without mail.

## Sorted into groups and labels

Smart groups say what a message is about, labels say what it needs. A message gets one group, shown in the reader with how sure the sort was, and labels such as **Needs reply**, **To pay** or **Expires soon**. Messages never move: groups and labels are views over your Inbox, and **Sort again**, the **×** on a tag and **Add** change them by hand.

![The Grouping settings with smart groups switched on, the AI provider choice and the group tree with Work opened](gallery/dark/grouping.png)

Settings → **Email** → **Grouping** turns sorting on with **Sort new mail into groups** and chooses the AI connection that sorts. Each account has its own tree of groups up to three levels deep, with a name, icon and colour, a sentence that says which mail belongs there, and **Always put mail from** senders that are sorted without asking the AI. **Ready-made** adds a set of groups for security codes, work, finance, travel, shopping and newsletters.

## Write in a tab

![A reply being written in a tab, with the sender's address, the recipient as a contact chip and the quoted message below](gallery/dark/compose.png)

**Reply**, **Reply all** and **Forward** open the message in a **Compose** tab with the quoted text below. Recipients come from your contacts as you type, **Show Cc / Bcc** adds the other fields, and **Save draft** keeps the message for later.

## Mail in your notes

![A meeting note with two email code blocks, one listing mail from a client's domain and one listing unread mail](gallery/dark/codeblock.png)

An `email` code block lists messages from your mailbox inside a note: from one sender or domain, with a word in the subject, or only unread mail. Selecting a row opens the message.

## Your data and your accounts

- **Accounts.** Gmail and Microsoft accounts are signed in once under Settings → **Accounts** and shared with Calendar. Any other mailbox is added in Settings → **Email** with its address, password or app password, and IMAP and SMTP servers.
- **Network.** Email connects to your accounts' IMAP and SMTP servers only: `imap.gmail.com`, `smtp.gmail.com`, `outlook.office365.com`, `smtp.office365.com`, and the servers you enter for other mailboxes. Remote images in HTML mail load from the sender's servers while **Remote images** is on for an account; it can be turned off per account.
- **Stored in your realm.** Synced mail is cached in `.valley/plugins/data/email/` for 180 days by default, together with drafts, groups and labels. Passwords are kept in Valley's credential storage, not in the realm.
- **AI sorting is optional.** Grouping is off until you turn it on, and sender rules work without AI. When an AI connection sorts mail, it receives the sender, subject and text of new mail, without attachments or remote images.
- **Contacts and search.** Names and pictures come from the Contacts plugin, and Content Search includes the text of synced messages once **Include Email in Content Search** is on.

[repository]: https://github.com/nausicaa-io/valley-plugin-email
