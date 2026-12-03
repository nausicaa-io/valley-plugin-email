import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import * as React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiConnectionStatus, AiModelInfo } from '@valley/plugin-sdk/ai'
import { createMailMock } from './mailMock'
import { register } from '../src/index'
import { Settings } from '../src/Settings'
import { MailboxControls, Panel } from '../src/Panel'
import { queryMessages } from '../src/backend/query'
import { MessageOrganization } from '../src/Organization'
import { getStore } from '../src/store'
import { emailStoreContext, mergeFolder } from '../src/backend/cache'
import { SMART_GROUPS_FILE, type SmartGroup } from '../src/smartGroups'
import type { EmailMessageDetail } from '../src/mailTypes'

let dispose: (() => void | Promise<void>) | undefined
afterEach(async () => { cleanup(); await dispose?.(); dispose = undefined })

const accounts = ['forest', 'wetland'].map(id => ({ id, provider: 'pureemail' as const, address: `${id}@example.test`, displayName: id, imap: { host: 'example.test', port: 993, secure: true }, smtp: { host: 'example.test', port: 465, secure: true }, createdAt: 1 }))
const seeded = { version: 1, enabled: true, provider: null, dailyLimit: 100, accounts: { forest: { enabled: true, groups: [
  { id: 'receipts', name: 'Receipts', decision: 'Bills and subscriptions', threshold: 60, icon: 'receipt', color: 'palette:green', rules: [], children: [{ id: 'billing', name: 'Billing', decision: 'Electricity and other bills', threshold: 60, icon: 'credit-card', color: 'palette:gold', rules: [], children: [] }] },
  { id: 'family', name: 'Family', decision: '', threshold: 60, icon: 'users', color: 'palette:pink', rules: [{ kind: 'address', value: 'aunt@kin.example' }], children: [] }
] }, wetland: { groups: [] } } }

function mailbox() {
  const mock = createMailMock({ manifest: { id: 'email' } })
  mock.mail.listAccounts = async () => ({ ok: true, data: { accounts } })
  mock.mail.listFolders = async () => ({ ok: true, data: { folders: ['INBOX'], mailboxes: [{ path: 'INBOX', name: 'Inbox', specialUse: '\\Inbox', selectable: true, cachedTotal: 2, cachedUnread: 0 }] } })
  mock.mail.queryMessages = vi.fn(async () => ({ ok: true, data: { messages: [] } }))
  mock.api.ai.defaults = vi.fn(async () => ({}))
  return mock
}
const file = async (mock: ReturnType<typeof mailbox>) => JSON.parse((await mock.api.data.files.readText(SMART_GROUPS_FILE)) ?? '{}')

describe('Smart groups settings', () => {
  it('lives on the Grouping subpage with one tree per account, one open editor, ready-made groups and labels', async () => {
    const mock = mailbox()
    mock.api.ai.connections = vi.fn(async () => [
      { id: 'jev-main', provider: 'jev', providerName: 'Jev', providerCapabilities: ['classification', 'models'] },
      { id: 'chat', provider: 'openai', providerName: 'OpenAI', providerCapabilities: ['chat'] },
      { id: 'unit', provider: 'unit-test-classifier', providerName: 'Test AI', providerCapabilities: ['classification'] }
    ] as unknown as AiConnectionStatus[])
    mock.api.ai.models = vi.fn(async ({ provider }: { provider: string }) => (provider === 'jev' ? [{ provider, id: 'jev-1.13.0', label: 'Jev 1.13' }, { provider, id: 'jev-latest', label: 'Jev latest' }] : [{ provider, id: 'fixture' }]) as AiModelInfo[])
    const openMenu = vi.fn(async () => 'remove')
    mock.api.ui.openMenu = openMenu as unknown as typeof mock.api.ui.openMenu
    dispose = register(mock.api)
    render(<Settings section="grouping" />)

    expect(screen.queryByRole('combobox', { name: 'AI' })).toBeNull()
    fireEvent.click(await screen.findByRole('switch', { name: 'Sort new mail into groups' }))
    await waitFor(async () => expect((await file(mock)).enabled).toBe(true))
    await waitFor(async () => expect(Object.keys((await file(mock)).accounts)).toEqual(['forest', 'wetland']))
    const starters = (await file(mock)).accounts.forest.groups
    expect(starters.map((group: { name: string; icon?: string; color?: string; children: { name: string }[] }) => [group.name, group.icon, group.color, group.children.map(child => child.name)])).toEqual([
      ['Security & Account', 'shield', 'palette:red', ['Verification codes (2FA)', 'Sign-in & security alerts', 'Account & password changes', 'Terms & privacy updates']],
      ['Personal', 'user', 'palette:blue', ['Family', 'Friends', 'Invitations & events', 'Photos & memories']],
      ['Work', 'briefcase', 'palette:indigo', ['Projects & clients', 'Meetings', 'Jobs & applications']],
      ['School & Study', 'graduation-cap', 'palette:violet', ['Courses & assignments', 'Exams & grades']],
      ['Finance', 'landmark', 'palette:forest', ['Banking & cards', 'Bills, invoices & receipts', 'Subscriptions', 'Investments', 'Taxes', 'Insurance', 'Donations']],
      ['Shopping & Orders', 'package', 'palette:amber', ['Order confirmations', 'Shipping & deliveries', 'Ready for pickup', 'Returns & refunds', 'Complaints & disputes']],
      ['Travel', 'plane', 'palette:cyan', ['Flights', 'Trains & transit', 'Hotels & stays', 'Cars & rides']],
      ['Home', 'home', 'palette:sand', ['Rent & housing', 'Utilities & internet', 'Repairs & services']],
      ['Health', 'activity', 'palette:rose', ['Medical appointments', 'Results & prescriptions', 'Fitness & sport']],
      ['Food & Dining', 'utensils', 'palette:coral', ['Food delivery & groceries', 'Restaurants', 'Recipes']],
      ['Official & Legal', 'scale', 'palette:slate', ['Government', 'Contracts & legal']],
      ['Entertainment', 'film', 'palette:magenta', ['Event tickets', 'Streaming & media', 'Games']],
      ['Apps & Tech', 'bell', 'palette:muted-blue', ['Developer & DevOps', 'Customer support', 'Shared files & docs', 'Product updates']],
      ['Social & Communities', 'message-square', 'palette:sky', ['Messages & mentions', 'Activity & notifications', 'Communities & forums']],
      ['Marketing & Newsletters', 'megaphone', 'palette:orange', ['Promotions & deals', 'Newsletters & digests', 'Surveys & reviews']],
      ['Needs review', 'eye', 'palette:gray', []]
    ])

    const ai = await screen.findByRole('combobox', { name: 'AI' })
    await waitFor(() => expect(within(ai).getAllByRole('option').map(option => option.textContent)).toEqual(['Valley default', 'Jev', 'Test AI']))
    fireEvent.change(ai, { target: { value: 'unit\u0000unit-test-classifier' } })
    await waitFor(async () => expect((await file(mock)).provider).toEqual({ provider: 'unit-test-classifier', connectionId: 'unit', model: 'fixture' }))
    fireEvent.change(ai, { target: { value: 'jev-main\u0000jev' } })
    await waitFor(async () => expect((await file(mock)).provider).toEqual({ provider: 'jev', connectionId: 'jev-main', model: 'jev-1.13.0' }))
    const model = await screen.findByRole('combobox', { name: 'Model' })
    fireEvent.change(model, { target: { value: 'jev-latest' } })
    await waitFor(async () => expect((await file(mock)).provider).toEqual({ provider: 'jev', connectionId: 'jev-main', model: 'jev-latest' }))

    expect(screen.getByRole('combobox', { name: 'Account' })).toHaveValue('forest')
    // A long tree starts with its groups only, each naming its subgroups, and every row is closed.
    expect(screen.queryByRole('button', { name: 'Edit Shipping & deliveries' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit Shopping & Orders' })).toHaveTextContent('Order confirmations, Shipping & deliveries, Ready for pickup, Returns & refunds, Complaints & disputes')
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByRole('button', { name: 'Edit Shipping & deliveries' })).toBeInTheDocument()
    expect(screen.queryByRole('slider', { name: /How sure/ })).toBeNull()
    expect(screen.queryByRole('textbox', { name: /Always put mail from/ })).toBeNull()
    const groupsOf = async () => (await file(mock)).accounts.forest.groups as SmartGroup[]
    const travel = async () => (await groupsOf())[6]

    // Edit Travel: its name, sorting sentence, certainty and sender rule.
    fireEvent.click(screen.getByRole('button', { name: 'Edit Travel' }))
    const rename = await screen.findByRole('textbox', { name: 'Group name' })
    fireEvent.change(rename, { target: { value: 'Trips' } }); fireEvent.keyDown(rename, { key: 'Enter' })
    await waitFor(async () => expect((await travel()).name).toBe('Trips'))
    const sentence = await screen.findByRole('textbox', { name: 'Put mail in Trips when…' })
    fireEvent.change(sentence, { target: { value: 'it is a train or plane ticket' } }); fireEvent.blur(sentence)
    await waitFor(async () => expect((await travel()).decision).toBe('it is a train or plane ticket'))
    const sure = screen.getByRole('slider', { name: 'How sure for Trips, in percent' })
    fireEvent.change(sure, { target: { value: '75' } }); fireEvent.pointerUp(sure)
    const always = screen.getByRole('textbox', { name: 'Always put mail from these senders in Trips' })
    fireEvent.change(always, { target: { value: 'Tickets@Rail.example' } }); fireEvent.keyDown(always, { key: 'Enter' })
    await waitFor(async () => expect(await travel()).toMatchObject({ threshold: 75, rules: [{ kind: 'address', value: 'tickets@rail.example' }] }))

    // Only one editor is open at a time.
    fireEvent.click(screen.getByRole('button', { name: 'Edit Health' }))
    expect(screen.getAllByRole('textbox', { name: 'Group name' })).toHaveLength(1)
    expect(screen.getByRole('textbox', { name: 'Group name' })).toHaveValue('Health')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Trips' }))

    // A new subgroup opens its own editor with the name ready to type, and can be moved into another group.
    fireEvent.click(screen.getByRole('button', { name: 'Add subgroup to Trips' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Group name' })).toHaveValue(''))
    const childName = screen.getByRole('textbox', { name: 'Group name' })
    fireEvent.change(childName, { target: { value: 'Rail passes' } }); fireEvent.keyDown(childName, { key: 'Enter' })
    await waitFor(async () => expect((await travel()).children.at(-1)).toMatchObject({ name: 'Rail passes', threshold: 60 }))
    fireEvent.change(await screen.findByRole('combobox', { name: 'Group that contains Rail passes' }), { target: { value: 'finance' } })
    await waitFor(async () => expect((await groupsOf())[4].children.at(-1)?.name).toBe('Rail passes'))
    expect((await travel()).children.map(child => child.name)).not.toContain('Rail passes')

    // Subgroups fold away; a search finds them again.
    fireEvent.click(screen.getByRole('button', { name: 'Hide subgroups of Finance' }))
    expect(screen.queryByRole('button', { name: 'Edit Rail passes' })).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search groups' }), { target: { value: 'rail pass' } })
    expect(screen.getByRole('button', { name: 'Edit Rail passes' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Health' })).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search groups' }), { target: { value: '' } })

    // The row menu removes Security & Account, but only after a confirmation that says what happens to its mail.
    const confirm = vi.mocked(mock.api.ui.confirm)
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Edit Security & Account' }))
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remove Security & Account?', message: expect.stringContaining('4 subgroups') })))
    expect((await groupsOf()).some(group => group.name === 'Security & Account')).toBe(true)
    confirm.mockResolvedValueOnce('remove')
    fireEvent.click(screen.getByRole('button', { name: 'More for Security & Account' }))
    await waitFor(async () => expect((await groupsOf()).some(group => group.name === 'Security & Account')).toBe(false))

    // Ready-made groups: a single subgroup brings its group along, the rest can follow.
    fireEvent.click(screen.getByRole('button', { name: 'Ready-made' }))
    const gallery = screen.getByRole('group', { name: 'Ready-made groups' })
    fireEvent.click(within(gallery).getByRole('button', { name: 'Add Verification codes (2FA)' }))
    await waitFor(async () => expect((await groupsOf()).at(-1)).toMatchObject({ id: 'security', children: [{ id: 'security-codes' }] }))
    fireEvent.click(within(gallery).getByRole('button', { name: 'Security & Account: Add 3 missing' }))
    await waitFor(async () => expect((await groupsOf()).at(-1)!.children.map(child => child.id)).toEqual(['security-codes', 'security-logins', 'security-account', 'security-terms']))
    fireEvent.click(within(gallery).getByRole('button', { name: 'Add all missing' }))
    await waitFor(async () => expect((await groupsOf()).map(group => group.id)).toEqual(expect.arrayContaining(['school', 'home', 'official', 'entertainment', 'review'])))
    expect(new Set((await groupsOf()).map(group => group.id)).size).toBe(16)

    // Labels are a second, separate kind with their own switch and ready-made sets.
    expect((await file(mock)).accounts.forest.labels).toBeUndefined()
    fireEvent.click(screen.getByRole('switch', { name: 'Label new mail' }))
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels.map((set: SmartGroup) => [set.name, set.children.map(label => label.name)])).toEqual([
      ['Priority', ['Urgent', 'Important', 'Normal', 'Low']],
      ['Response', ['Needs reply', 'Waiting on them']],
      ['Action', ['To pay', 'To sign or confirm', 'To schedule', 'To review']],
      ['Timing', ['Deadline', 'Scheduled event', 'Expires soon']],
      ['Handling', ['Read carefully', 'Read later', 'Reference', 'Ephemeral']]
    ]))
    const labels = await screen.findByRole('list', { name: 'Labels for forest@example.test' })
    fireEvent.click(within(labels).getByRole('button', { name: 'Edit Needs reply' }))
    const clears = within(labels).getByRole('switch', { name: 'Remove when I reply' })
    expect(clears).toBeChecked()
    fireEvent.click(clears)
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[1].children[0].clearOnReply).toBeUndefined())
    // Needs reply never lands on automatic or marketing mail; the limits are editable by name.
    const automatic = within(labels).getByRole('switch', { name: 'Not for automatic mail' })
    expect(automatic).toBeChecked()
    fireEvent.click(automatic)
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[1].children[0].skipAutomatic).toBeUndefined())
    const never = within(labels).getByRole('textbox', { name: 'Groups that never get Needs reply' })
    fireEvent.change(never, { target: { value: 'games' } }); fireEvent.keyDown(never, { key: 'Enter' })
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[1].children[0].skipGroups).toEqual(['ads', 'security-codes', 'entertainment-games']))
    fireEvent.click(within(labels).getByRole('button', { name: 'Edit Action' }))
    fireEvent.change(within(labels).getByRole('combobox', { name: 'Labels per message in Action' }), { target: { value: 'one' } })
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[2].mode).toBeUndefined())
    // Low filters, but stays out of the rows until it is switched on.
    fireEvent.click(within(labels).getByRole('button', { name: 'Edit Low' }))
    const inList = within(labels).getByRole('switch', { name: 'Show in the mail list' })
    expect(inList).not.toBeChecked()
    fireEvent.click(inList)
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[0].children[3].hideInList).toBeUndefined())
    expect((await groupsOf())).toHaveLength(16)

    // Allow multiple groups toggle defaults off and persists changes.
    const multiSwitch = screen.getByRole('switch', { name: 'Allow multiple groups' })
    expect(multiSwitch).not.toBeChecked()
    fireEvent.click(multiSwitch)
    await waitFor(async () => expect((await file(mock)).multiGroup).toBe(true))
    fireEvent.click(multiSwitch)
    await waitFor(async () => expect((await file(mock)).multiGroup).toBe(false))

    // Plain-language copy check (no internal jargon in visible settings text).
    const words = document.body.textContent ?? ''
    expect(words).not.toMatch(/classif|provider|confidence|threshold|rule|taxonom/i)

    // Switch account: wetland still has its own Security & Account group.
    fireEvent.change(screen.getByRole('combobox', { name: 'Account' }), { target: { value: 'wetland' } })
    expect(await screen.findByRole('button', { name: 'Edit Security & Account' })).toBeInTheDocument()
  }, 30_000)
})

describe('The new ready-made groups', () => {
  it('replace an older set after a confirmation and keep the senders', async () => {
    const mock = mailbox()
    await mock.api.data.files.writeTextGuarded(SMART_GROUPS_FILE, JSON.stringify(seeded), null)
    dispose = register(mock.api)
    render(<Settings section="grouping" />)
    const confirm = vi.mocked(mock.api.ui.confirm)
    fireEvent.click(await screen.findByRole('button', { name: 'Switch' }))
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Switch forest@example.test to the new groups?' })))
    expect((await file(mock)).accounts.forest.groups[0].id).toBe('receipts')
    confirm.mockResolvedValueOnce('switch')
    fireEvent.click(screen.getByRole('button', { name: 'Switch' }))
    await waitFor(async () => expect((await file(mock)).accounts.forest.groups.map((group: SmartGroup) => group.id)).toContain('review'))
    const next = await file(mock)
    expect(next.multiGroup).toBe(false)
    expect(next.accounts.wetland.groups).toEqual([])
    expect(next.accounts.forest.groups[1].children[0]).toMatchObject({ id: 'personal-family', rules: [{ kind: 'contactGroup', value: 'Family' }, { kind: 'address', value: 'aunt@kin.example' }] })
    expect(next.accounts.forest.groups[4].children.at(-1)).toMatchObject({ id: 'billing' })
    await screen.findByText(/^Switched\. Regroup this account/)
    expect(screen.queryByRole('button', { name: 'Switch' })).toBeNull()
  })
})

describe('Smart groups in the mail view', () => {
  it('lists each account’s groups with icons, colours and counts and opens one with its subgroups', async () => {
    const mock = mailbox()
    await mock.api.data.files.writeTextGuarded(SMART_GROUPS_FILE, JSON.stringify(seeded), null)
    await mergeFolder(emailStoreContext(mock.api.data), 'forest', 'INBOX', ['bills@power.example', 'shop@store.example'].map((from, index) => ({ uid: index + 1, messageId: `<g-${index}@example.test>`, from, to: 'forest@example.test', subject: `Bill ${index}`, date: '2026-01-01T00:00:00.000Z', text: 'Body', snippet: '', flags: [], hasAttachments: false })))
    const rows = (await mock.api.data.dataset('messages').query({})).rows
    for (const [row, categoryId] of [[rows[0], 'billing'], [rows[1], 'receipts']] as const) {
      await mock.api.data.dataset('assignments').insert({ id: String(row.id), categoryId, manual: false, confidence: 0.9, source: 'ai', contentRevision: null, configurationRevision: null, revision: 1 })
      await mock.api.data.dataset('messages').update({ id: String(row.id) }, { categoryId })
    }
    dispose = register(mock.api)
    const store = getStore(mock.api)
    await store.whenReady; await store.smartGroups.ready
    render(<MailboxControls />)
    fireEvent.click(await screen.findByRole('button', { name: 'Mailboxes' }))
    const receipts = await screen.findByRole('menuitemradio', { name: /Receipts/ })
    await waitFor(() => expect(receipts).toHaveTextContent('Receipts2'))
    expect(receipts.querySelector('.email-group-icon svg')).not.toBeNull()
    expect(screen.getByRole('menuitemradio', { name: /Billing/ })).toHaveTextContent('Billing1')
    expect(screen.getByRole('menuitemradio', { name: /Family/ })).toHaveTextContent('Family0')
    expect(screen.getByText('Groups')).toBeInTheDocument()
    fireEvent.click(receipts)
    await waitFor(() => expect(store.getSnapshot().group).toEqual({ accountId: 'forest', groupId: 'receipts' }))
    expect(store.getSnapshot().view).toBe('recent')
    await waitFor(() => expect(mock.mail.queryMessages).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'recent', filters: expect.objectContaining({ categoryIds: ['receipts', 'billing'], categoryAccountId: 'forest' }) })))
    expect(screen.getByRole('button', { name: 'Mailboxes' })).toHaveAttribute('title', 'Receipts')
    fireEvent.click(screen.getByRole('button', { name: 'Mailboxes' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: /Inbox/ }))
    await waitFor(() => expect(store.getSnapshot().group).toBeNull())
    expect(store.getSnapshot().view).toBe('folder')
  })

  it('shows assigned groups as removable chips, lets users add multiple groups, and keeps single-group fallback', async () => {
    const mock = mailbox()
    await mock.api.data.files.writeTextGuarded(SMART_GROUPS_FILE, JSON.stringify(seeded), null)
    await mock.api.data.dataset('assignments').insert({ id: 'v1:bill', categoryId: 'billing', categoryIds: ['billing'], manual: false, confidence: 0.8, source: 'ai', contentRevision: null, configurationRevision: null, revision: 1 })
    let popoverContent: React.ReactElement | null = null
    mock.api.ui.openPopover = vi.fn((renderFn: (controls: { close(): void }) => React.ReactElement) => {
      popoverContent = renderFn({ close: () => {} })
      return Promise.resolve()
    }) as unknown as typeof mock.api.ui.openPopover
    dispose = register(mock.api)
    const store = getStore(mock.api)
    await store.whenReady; await store.smartGroups.ready
    const message = { id: 'v1:bill', accountId: 'forest', folder: 'INBOX', uid: 1, messageId: '<bill@example.test>', from: 'bills@power.example', to: 'forest@example.test', subject: 'Bill', date: '2026-01-01T00:00:00.000Z', snippet: '', flags: [], hasAttachments: false, memberships: [],
      addresses: { from: [{ name: '', address: 'bills@power.example' }], to: [], cc: [], replyTo: [] } } as unknown as EmailMessageDetail
    render(<MessageOrganization message={message} />)
    expect(await screen.findByText('Receipts / Billing')).toBeInTheDocument()
    expect(screen.getByText('80%')).toBeInTheDocument()
    expect(screen.getByLabelText('80% sure')).toBeInTheDocument()
    expect(screen.queryByText('80% sure')).toBeNull()

    // Open Add group popover and tick Family alongside Billing.
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }))
    expect(popoverContent).not.toBeNull()
    const popover = render(popoverContent!)
    expect(popover.getByText('Up to 3 groups per message')).toBeInTheDocument()
    fireEvent.click(popover.getByRole('menuitemcheckbox', { name: /Family/ }))
    await waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: 'v1:bill' })).toMatchObject({ categoryId: 'billing', categoryIds: ['billing', 'family'], manual: true, source: 'manual', confidence: null }))
    popover.unmount()
    expect(await screen.findByText('Family')).toBeInTheDocument()
    expect(await screen.findByText('Set by you')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sort again' })).toHaveAttribute('title', 'Reset to automatic')

    // Remove Billing via its chip × button; Family stays.
    fireEvent.click(screen.getByRole('button', { name: 'Remove Receipts / Billing' }))
    await waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: 'v1:bill' })).toMatchObject({ categoryId: 'family', categoryIds: ['family'], manual: true }))

    // Sort again hands the message back to the classifier: the manual pick is cleared and the button waits for the new decision.
    fireEvent.click(screen.getByRole('button', { name: 'Sort again' }))
    await waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: 'v1:bill' })).toMatchObject({ manual: false, source: null }))
    expect(await screen.findByRole('button', { name: 'Sorting…' })).toBeDisabled()
  })

  it('filters the mail list by labels, narrowing across sets, and takes a label off a message', async () => {
    const mock = mailbox()
    const label = (id: string, name: string, color: string, extra = {}) => ({ id, name, decision: name, threshold: 60, rules: [], children: [], icon: 'tag', color, ...extra })
    await mock.api.data.files.writeTextGuarded(SMART_GROUPS_FILE, JSON.stringify({ ...seeded, labels: true, accounts: { wetland: { groups: [], labels: [] }, forest: { ...seeded.accounts.forest, labels: [
      { ...label('reply', 'Reply', 'palette:blue'), children: [label('needs', 'Needs reply', 'palette:blue', { clearOnReply: true }), label('waiting', 'Waiting', 'palette:gray')] },
      { ...label('priority', 'Priority', 'palette:red'), children: [label('urgent', 'Urgent', 'palette:red'), label('low', 'Low', 'palette:gray', { hideInList: true })] }
    ] } } }), null)
    await mergeFolder(emailStoreContext(mock.api.data), 'forest', 'INBOX', [1, 2].map(uid => ({ uid, messageId: `<l-${uid}@example.test>`, from: 'asks@power.example', to: 'forest@example.test', subject: `Question ${uid}`, date: '2026-01-01T00:00:00.000Z', text: 'Body', snippet: '', flags: [], hasAttachments: false })))
    const [first, second] = (await mock.api.data.dataset('messages').query({})).rows.map(row => String(row.id))
    dispose = register(mock.api)
    const store = getStore(mock.api)
    await store.whenReady; await store.smartGroups.ready
    await store.assignLabels(first, ['needs', 'urgent'])
    await store.assignLabels(second, ['needs', 'low'])
    mock.mail.queryMessages = vi.fn(async (input) => ({ ok: true, data: await queryMessages(emailStoreContext(mock.api.data), input) }))
    await store.selectFolder('INBOX')
    const list = render(<Panel />)
    // The rows carry the labels except the ones kept out of the list; the label bar still offers those.
    await waitFor(() => expect([...list.container.querySelectorAll('.email-tag.pill')].map(tag => tag.textContent).sort()).toEqual(['Needs reply', 'Needs reply', 'Urgent']))
    const bar = within(await screen.findByRole('group', { name: 'Filter by label' }))
    await waitFor(() => expect(bar.getByRole('button', { name: /^Low/ })).toHaveTextContent('Low1'))
    const needs = await bar.findByRole('button', { name: /Needs reply/ })
    await waitFor(() => expect(needs).toHaveTextContent('Needs reply2'))
    expect(bar.getByRole('button', { name: /Urgent/ })).toHaveTextContent('Urgent1')
    fireEvent.click(needs)
    await waitFor(() => expect(mock.mail.queryMessages).toHaveBeenLastCalledWith(expect.objectContaining({ filters: { labels: [['needs']] } })))
    fireEvent.click(bar.getByRole('button', { name: /Urgent/ }))
    await waitFor(() => expect(mock.mail.queryMessages).toHaveBeenLastCalledWith(expect.objectContaining({ filters: { labels: [['needs'], ['urgent']] } })))
    expect((await queryMessages(emailStoreContext(mock.api.data), { accountId: 'forest', view: 'folder', folder: 'INBOX', filters: { labels: [['needs'], ['urgent']] } })).messages.map(message => [message.id, message.labelIds])).toEqual([[first, ['needs', 'urgent']]])
    expect((await queryMessages(emailStoreContext(mock.api.data), { accountId: 'forest', view: 'folder', folder: 'INBOX', filters: { labels: [['needs', 'waiting']] } })).messages).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Clear labels' }))
    await waitFor(() => expect(store.getSnapshot().filters.labelIds).toBeUndefined())

    // The reader shows labels as chips; × settles one without touching the groups.
    const message = { id: first, accountId: 'forest', folder: 'INBOX', uid: 1, messageId: '<l-1@example.test>', from: 'asks@mail.power.example', to: 'forest@example.test', subject: 'Question 1', date: '2026-01-01T00:00:00.000Z', snippet: '', flags: [], hasAttachments: false, memberships: [],
      addresses: { from: [{ name: '', address: 'asks@power.example' }], to: [], cc: [], replyTo: [] } } as unknown as EmailMessageDetail
    render(<MessageOrganization message={message} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Urgent' }))
    await waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: first })).toMatchObject({ labelIds: ['needs'], labelsManual: true, manual: false }))

    // A chip's menu sorts the sender's mail there from now on.
    mock.api.ui.openMenu = vi.fn(async () => 'domain')
    fireEvent.click(screen.getByRole('button', { name: 'Options for Needs reply' }))
    await waitFor(async () => expect((await file(mock)).accounts.forest.labels[0].children[0].rules).toEqual([{ kind: 'domain', value: 'mail.power.example' }]))
    expect(mock.api.ui.openMenu).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'domain' })]), expect.anything())
  })

  it('names the most likely group of an ungrouped message for threshold tuning', async () => {
    const mock = mailbox()
    await mock.api.data.files.writeTextGuarded(SMART_GROUPS_FILE, JSON.stringify({ ...seeded, multiGroup: false }), null)
    await mock.api.data.dataset('assignments').insert({ id: 'v1:note', categoryId: null, manual: false, confidence: null, source: null, bestCategoryId: 'billing', bestConfidence: 0.42, contentRevision: null, configurationRevision: null, revision: 1 })
    dispose = register(mock.api)
    const store = getStore(mock.api)
    await store.whenReady; await store.smartGroups.ready
    const message = { id: 'v1:note', accountId: 'forest', folder: 'INBOX', uid: 2, messageId: '<note@example.test>', from: 'notes@power.example', to: 'forest@example.test', subject: 'Note', date: '2026-01-01T00:00:00.000Z', snippet: '', flags: [], hasAttachments: false, memberships: [],
      addresses: { from: [{ name: '', address: 'notes@power.example' }], to: [], cc: [], replyTo: [] } } as unknown as EmailMessageDetail
    render(<MessageOrganization message={message} />)
    expect(await screen.findByText('Closest: Receipts / Billing, 42% sure')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add group' })).toBeInTheDocument()
  })

  it('removes VIP filter from EmailFilterControls and keeps Contacts, Spam and Group', async () => {
    const mock = mailbox()
    dispose = register(mock.api)
    const store = getStore(mock.api)
    await store.whenReady
    await store.smartGroups.ready
    render(<MailboxControls />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(screen.getByRole('combobox', { name: 'Contacts' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Spam' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'VIP' })).toBeNull()
  })
})
