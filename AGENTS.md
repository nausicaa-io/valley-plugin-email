# Email integration rules

- Existing IMAP/SMTP account settings include editable email and login plus a blank password field and Save and reconnect. Update the existing account ID and preserve cached folders and messages; credentials remain in host storage and are never read into the form or exposed as Workflow blocks.
- Credential presence and cached folder reads never prove a live connection. Show saved, missing, and unreadable credentials accurately, expose cache fallback warnings, and test IMAP/SMTP authentication without fetching or sending messages.
- MIME parsing must yield within large messages and decode compact typed-array views in the isolated guest. Verify a large synthetic message under the unchanged CPU guard before deploying parser changes.
- MIME parsing compacts each line before decoder calls and yields within a single message. Preserve byte/nesting limits and the host CPU guard; verify synthetic large MIME in a disposable guest when changing the pinned parser or scheduling hook. Initial automatic sync waits until registration settles and runs in a later turn.
- The message list keeps full-width rows divided by straight lines, never boxed cards; rows show the round avatar, sender, unread dot, list date (Today, Yesterday, 2–3 days ago, otherwise the date only), subject, two-line preview and tags (smart group, VIP, flagged, attachments). Every tag of a row is shown (24 Nov): tags wrap onto further lines instead of being cut or collapsed into +N, in the group colour as a soft fill with coloured text and no border. Search, status and rows scroll together in the sidebar body; rows have variable height, so `Panel.tsx` measures each rendered row (`.email-message-slot`) and uses `CARD_PITCH`/`TAGGED_CARD_PITCH` (the CSS minimum heights plus the separator) only as estimates. The measurements stay outside React state (2 Dec): a state updater replayed behind a pending observer update looped until the sidebar crashed.
- The reader's group tags carry the classifier's certainty inside the first tag ("80%"), never as a separate "sure" text after them; `+ Add group` and Sort again are quiet text buttons, never dashed or outlined. Sort again clears the decision (manual picks too) and queues the message for the classifier.
- Settings → Grouping (2 Dec): one tree per account in a single list with straight separators, never a card per group. The chevron only folds subgroups, the row opens its editor, one editor at a time; everything about a group's place works by drag, row menu and the Inside field alike. A long tree starts folded, each group naming its subgroups. Removing asks first and says what happens to the mail.
- Ready-made groups and labels live in `src/groupCatalog.ts` with a name and sentence in all five catalogs; adding one never duplicates a group that exists under its id or name. Labels are a separate dimension from groups: own columns, own manual flag, one AI question per set (several for `many`), never mixed into `categoryIds`. Group tags are rounded rectangles, label tags are pills; the label bar shows only labels present in the open mailbox, and the mailbox list keeps groups without mail behind one Show empty groups row.
- Ready-made groups (3 Dec): one winner per message, no overlaps. Precedence lives in the sentences: security first, then marketing, from any sender; the domain beats "receipt" (travel, food, entertainment, home, shopping); Finance owns insurance, taxes and bills that fit nowhere else; never priority or tasks as a group. Utility and rent bills belong to Home. Every sentence names what it excludes when two groups could take the same mail.
- Terms and privacy updates belong to Security & Account, product updates to Apps & Tech (3 Dec). Any change to the ready-made groups, labels or their sentences raises `PRESET_VERSION`, so accounts on an older set are offered Switch; the English names follow that decision word for word.
- A preset id that leaves the catalog gets an entry in `SUCCESSORS`, so Switch hands its mail on; never reuse a retired id for something else.
- Label sets use `mode` (Priority `scale`, Action and Timing `many`, Handling `always`, Response at most one). Needs reply never applies to automatic mail, urgent and task labels never to marketing or verification codes (`skipAutomatic`, `skipGroups`): filtered before asking, not by the sentence.
- The host's classification offers choice questions only; a scale or a yes/no question is built on them in `decideLabels`.
- One provider request per message (3 Dec): a new question a decision can ask must also be in `plannedQuestions`, built by the same helper, or it costs a request of its own; `groupRouting.test.ts` checks the superset. Never rely on `questions` being answered: older hosts and Laya ask one by one.
- The queue decides 14 messages at once and redraws at most four times a second; no per-message list reload or count outside a timer.
- Labels that fit nearly every message (Normal, Low, Reference, Ephemeral) stay out of the list rows through their Show in the mail list switch and remain in the label bar and the reader (3 Dec); other labels of a row are all shown.
- New Inbox mail is classified after every Inbox sync whether or not it is already read (`enqueueRecent`: ungrouped Inbox mail of the last 3 days without a decision, inside the daily limit).
- The HTML body is a host widget drawn above the plugin frame and covers anything under it, including a macOS overlay scrollbar. The reader keeps a classic scrollbar gutter so one scrollbar stays visible beside the header and the body; host widgets inside flex rows need a definite width or they collapse to nothing.

## Decisions

### Layout

- The left sidebar holds account/mailbox selection, Reload, compose and the one message list. The main header shows the current subject centred between navigation and the reader's message actions, truncating long subjects without overlapping controls; when the action row has to wrap below it, the subject stays readable.
- Account selection defaults to all accounts and can be narrowed to a subset. Multi-account fixes verify `accountIds` through the real driver validation schema and cache query, combined results and narrowing included; renderer mocks and direct query-function tests cannot prove the live request keeps the selection.
- Reload fetches incoming mail for the selected accounts through the Email driver, shows a busy state and keeps the open message; it never reloads the application or only rereads cached mail.
- The empty reader is compact and unframed: a neutral mail glyph and one restrained message-list action, never an onboarding card or primary-colour call to action.
- Contact matching goes through optional declared interop, never another plugin's files.
- Classification uses the shared classification API of Valley's Artificial Intelligence settings (providers such as Jev and Laya live there, not in separate plugins); classification credentials and execution stay out of Email.

### Reader

- The header follows a mail-client layout: round avatar, bold sender name with the full date (never Today/Yesterday) at the top right, the subject below, then always-visible From:/To:/Cc: rows (no Message details disclosure) and the category picker. No VIP star in the header (VIP is in the message menu) and no mailbox/account context line. Reply-To appears only in Email Properties. Sender identity stays secondary, and long or multiple addresses wrap instead of truncating.
- Actions group Reply, Reply All and Forward first, a single Flag toggle (no dropdown) second, and Junk/Trash last, with dividers between groups. Trash always asks in a Cancel/Move to Trash modal. HTML/plain-text switching is in the host three-dot menu; no notification or mute controls.
- HTML renders sanitized in an isolated, script-free frame with a plain-text fallback. HTML content and remote images are per-account settings, both on by default; reader and preview use the message's own account settings.
- The HTML body expands to its complete content height without an internal scrollbar. Wheel and trackpad input over it, links and images included, scrolls the whole email in both directions up to its header.
- HTML sizing starts when the document is parsed, without waiting for remote images or tracking requests. Verify long content, delayed images and narrow panes in Chromium, including access to the message footer.
- A leftward swipe reveals Read/Unread; on a read message the action is labeled Unread.

### Properties

- Address display names are shown apart from email addresses, Read/Flagged switches sit at the right edge, and there is no internal Account ID row.
- The first tab is always a read-only general overview: account addresses, mailbox context and cached-mail count. A separate Message tab appears only while a message is selected; never replace the overview with message details or show mailbox-editing controls there.

### Verification

- UI fixes verify the sandboxed account/folder popovers, the themed loading animation, full message height and remote images with the account's image preference respected; deploy the rebuilt package to the development realm when asked.
