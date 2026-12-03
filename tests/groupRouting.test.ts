import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import type { ValleyPluginManifest } from '@valley/plugin-sdk/types'
import config from '../config.json'
import en from '../locales/en.json'
import { emailStoreContext, mergeFolder } from '../src/backend/cache'
import { createClassificationQueue, isAutomaticMail } from '../src/classificationQueue'
import { readyMadeAccount, starterGroups, starterLabels, usesOlderSet } from '../src/groupCatalog'
import { chipRule, createSmartGroupsStore, decideLabels, decideSmartGroup, findGroupPath, flattenGroups, normalizeAccount, plannedQuestions, PRESET_VERSION, ruleChip, type SmartGroup, type SmartGroupClassifier } from '../src/smartGroups'

const t = (key: string): string => (en as Record<string, string>)[key] ?? key
const group = (id: string, extra: Partial<SmartGroup> = {}): SmartGroup => ({ id, name: id, decision: `${id} mail`, threshold: 65, rules: [], children: [], ...extra })
const nobody = { sender: 'shop@store.example', contactIds: new Set<string>() }

/** Answers each question from a table; the rest goes to "none" when the question offers it. */
function fake(table: Record<string, number>) {
  const seen: string[][] = []
  const classify: SmartGroupClassifier = async (categories) => {
    seen.push(categories.map((category) => category.id))
    const probabilities = Object.fromEntries(categories.map((category) => [category.id, table[category.id] ?? 0]))
    if ('uncategorized' in probabilities) probabilities.uncategorized = Math.max(0, 1 - Object.values(probabilities).reduce((sum, value) => sum + value, 0))
    const categoryId = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0]
    return { status: 'completed', categoryId, confidence: probabilities[categoryId], probabilities, model: 'fixture' }
  }
  return { classify, seen }
}

describe('routing to one group', () => {
  const groups = starterGroups(t)

  it('asks for the branch first, then only that branch’s groups and the subgroups', async () => {
    const ai = fake({ 'branch:life': 0.9, travel: 0.8, 'travel-cars': 0.7 })
    expect(await decideSmartGroup(groups, nobody, ai.classify)).toEqual({ status: 'decided', categoryId: 'travel-cars', confidence: 0.7, source: 'ai' })
    expect(ai.seen).toEqual([
      ['branch:security', 'branch:people', 'branch:money', 'branch:life', 'branch:bulk', 'uncategorized'],
      ['travel', 'home', 'health', 'food', 'entertainment', 'uncategorized'],
      ['travel-flights', 'travel-trains', 'travel-stays', 'travel-cars', 'uncategorized']
    ])
    const direct = fake({ 'branch:security': 0.95, 'security-codes': 0.9 })
    expect(await decideSmartGroup(groups, nobody, direct.classify)).toMatchObject({ categoryId: 'security-codes' })
    expect(direct.seen).toHaveLength(2)
  })

  it('compares two branches while the first answer is unsure', async () => {
    const ai = fake({ 'branch:money': 0.5, 'branch:bulk': 0.4, orders: 0.1, ads: 1 })
    const result = await decideSmartGroup(groups, nobody, ai.classify)
    expect(ai.seen.slice(0, 3).map((ids) => ids[0])).toEqual(['branch:security', 'finance', 'apps'])
    expect(result).toMatchObject({ categoryId: 'review', best: { categoryId: 'ads', confidence: 0.444 } })
  })

  it('sends mail no group is sure about to Needs review, which the AI is never offered', async () => {
    const ai = fake({ 'branch:money': 0.8, finance: 0.5 })
    expect(await decideSmartGroup(groups, nobody, ai.classify)).toEqual({ status: 'decided', categoryId: 'review', confidence: null, source: 'ai', best: { categoryId: 'finance', confidence: 0.5 } })
    expect(ai.seen.flat()).not.toContain('review')
    expect(await decideSmartGroup(groups, nobody)).toMatchObject({ categoryId: null })
    expect(await decideSmartGroup(groups.filter((item) => !item.fallback), nobody, fake({}).classify)).toMatchObject({ categoryId: null })
  })

  it('lets the rules of a subgroup decide without the AI, also for a Contacts group in any language', async () => {
    const ai = fake({ ads: 1 })
    const sister = { sender: 'sister@mail.example', contactIds: new Set<string>(), contactGroups: new Set(['familie']) }
    expect(await decideSmartGroup(groups, sister, ai.classify)).toEqual({ status: 'decided', categoryId: 'personal-family', confidence: 1, source: 'rule' })
    expect(ai.seen).toEqual([])
    expect(await decideSmartGroup(groups, { ...sister, contactGroups: new Set(['choir']) }, ai.classify)).not.toMatchObject({ source: 'rule' })
    expect(chipRule(ruleChip({ kind: 'contactGroup', value: 'Choir' }))).toEqual({ kind: 'contactGroup', value: 'Choir' })
  })

  it('passes a pause in any step through', async () => {
    let calls = 0
    const classify: SmartGroupClassifier = async (categories) => ++calls > 1 ? { status: 'paused', reason: 'rate-limited', retryAt: 42 } : fake({ 'branch:life': 0.9 }).classify(categories)
    expect(await decideSmartGroup(groups, nobody, classify)).toEqual({ status: 'paused', reason: 'rate-limited', retryAt: 42 })
  })
})

describe('label sets', () => {
  const labels = starterLabels(t)
  const only = (id: string): SmartGroup[] => labels.filter((set) => set.id === id)

  it('puts every message on one step of the priority scale, the middle one when unsure', async () => {
    const pick = async (table: Record<string, number>) => {
      const ai = fake(table)
      const result = await decideLabels(only('label-priority'), nobody, ai.classify)
      expect(ai.seen[0]).not.toContain('uncategorized')
      return result.status === 'decided' ? result.labelIds : []
    }
    expect(await pick({ 'label-priority-urgent': 0.8, 'label-priority-low': 0.2 })).toEqual(['label-priority-urgent'])
    expect(await pick({ 'label-priority-urgent': 0.4, 'label-priority-important': 0.35, 'label-priority-normal': 0.25 })).toEqual(['label-priority-important'])
    expect(await pick({ 'label-priority-low': 1 })).toEqual(['label-priority-low'])
  })

  it('judges the labels of a several-labels set on their own and asks only about the likely ones', async () => {
    const seen: string[][] = []
    const classify: SmartGroupClassifier = async (categories) => {
      seen.push(categories.map((category) => category.id))
      const single = categories.length === 2
      const table: Record<string, number> = single ? { 'label-timing-appointment': 0.9, uncategorized: 0.1 } : { 'label-timing-deadline': 0.66, 'label-timing-appointment': 0.3, uncategorized: 0.04 }
      return { status: 'completed', categoryId: 'x', confidence: 1, probabilities: table, model: 'fixture' }
    }
    expect(await decideLabels(only('label-timing'), nobody, classify)).toEqual({ status: 'decided', labelIds: ['label-timing-deadline', 'label-timing-appointment'] })
    expect(seen).toEqual([['label-timing-deadline', 'label-timing-appointment', 'label-timing-expiring', 'uncategorized'], ['label-timing-appointment', 'uncategorized']])
    const none = fake({ 'label-todo-pay': 0.2 })
    expect(await decideLabels(only('label-todo'), nobody, none.classify)).toEqual({ status: 'decided', labelIds: [] })
    expect(none.seen).toHaveLength(1)
  })

  it('never calls marketing or codes urgent and answers what is left without asking', async () => {
    const ads = fake({ 'label-reading-later': 0.6, 'label-reading-ephemeral': 0.4 })
    expect(await decideLabels(labels, { ...nobody, groupIds: ['ads', 'ads-newsletters'] }, ads.classify)).toEqual({ status: 'decided', labelIds: ['label-priority-low', 'label-reading-later'] })
    expect(ads.seen).toEqual([['label-reading-later', 'label-reading-reference', 'label-reading-ephemeral']])
    const codes = fake({ 'label-priority-normal': 1 })
    expect(await decideLabels(labels, { ...nobody, groupIds: ['security', 'security-codes'] }, codes.classify)).toEqual({ status: 'decided', labelIds: ['label-priority-normal', 'label-reading-ephemeral'] })
    expect(codes.seen).toHaveLength(1)
  })

  it('offers Needs reply only for mail a person sent', async () => {
    const machine = fake({ 'label-reply-waiting': 0.9 })
    expect(await decideLabels(only('label-reply'), { ...nobody, automatic: true }, machine.classify)).toEqual({ status: 'decided', labelIds: ['label-reply-waiting'] })
    expect(machine.seen).toEqual([['label-reply-waiting', 'uncategorized']])
  })

  it('tells automatic mail from its headers and sender, but not a mailing list or a help desk', () => {
    const headers = (extra: object) => ({ automationHeaders: { observed: true, autoSubmitted: [], precedence: [], listId: [], suppress: [], origin: [], ...extra } })
    expect(isAutomaticMail(headers({ autoSubmitted: ['auto-generated'] }), 'robin@kin.example')).toBe(true)
    expect(isAutomaticMail(headers({ precedence: ['bulk'] }), 'robin@kin.example')).toBe(true)
    expect(isAutomaticMail({}, 'no-reply@shop.example')).toBe(true)
    expect(isAutomaticMail(headers({ autoSubmitted: ['no'], precedence: ['list'], listId: ['<club.example>'] }), 'robin@kin.example')).toBe(false)
    expect(isAutomaticMail({}, 'support@shop.example')).toBe(false)
    expect(isAutomaticMail({}, 'noreen@kin.example')).toBe(false)
  })
})

describe('the ready-made set', () => {
  const ids = (groups: SmartGroup[]): string[] => flattenGroups(groups).map((entry) => entry.group.id)

  it('has one id and one sentence per group, survives saving and stays on two levels', () => {
    const account = normalizeAccount({ groups: starterGroups(t), labels: starterLabels(t) })
    expect(account).toEqual({ groups: starterGroups(t), labels: starterLabels(t) })
    const all = [...flattenGroups(account.groups), ...flattenGroups(account.labels!)]
    expect(new Set(all.map((entry) => entry.group.id)).size).toBe(all.length)
    expect(new Set(flattenGroups(account.groups).map((entry) => entry.group.name)).size).toBe(ids(account.groups).length)
    for (const { group: item, parentId } of flattenGroups(account.groups)) if (!item.fallback) expect(item.decision, item.id + parentId).not.toMatch(/^$|^email\./)
    expect(Math.max(...flattenGroups(account.groups).map((entry) => entry.depth))).toBe(1)
    for (const label of flattenGroups(account.labels!)) for (const id of label.group.skipGroups ?? []) expect(findGroupPath(account.groups, id), id).toBeDefined()
    expect(usesOlderSet({ ...account, preset: PRESET_VERSION })).toBe(false)
    expect(usesOlderSet(account)).toBe(true)
    expect(usesOlderSet({ groups: [group('g-own')] })).toBe(false)
  })

  it('replaces an older set but keeps own groups and every sender', () => {
    const rule = { kind: 'domain' as const, value: 'power.example' }
    const older = normalizeAccount({
      groups: [
        group('receipts', { children: [group('receipts-bills', { rules: [rule] }), group('g-club', { children: [] })] }),
        group('family', { rules: [{ kind: 'address', value: 'aunt@kin.example' }], children: [group('family-dinner')] }),
        group('orders', { children: [group('orders-complaints'), group('orders-must-do')] }),
        group('travel', { decision: 'old sentence' }), group('g-own', { children: [group('g-inner')] })
      ],
      labels: [group('label-reading', { children: [group('label-reading-fyi'), group('label-reading-automated')] }), group('g-set', { children: [group('g-label')] })]
    })
    expect(usesOlderSet(older)).toBe(true)
    const { account, heirs } = readyMadeAccount(older, t)
    expect(Object.fromEntries(heirs)).toEqual({
      receipts: 'finance-bills', 'receipts-bills': 'finance-bills', family: 'personal-family', 'family-dinner': 'personal-events',
      'orders-complaints': 'orders-disputes', 'orders-must-do': 'orders', 'label-reading-fyi': 'label-reading-reference'
    })
    expect(findGroupPath(account.groups, 'finance-bills')!.at(-1)!.rules).toEqual([rule])
    expect(findGroupPath(account.groups, 'personal-family')!.at(-1)!.rules).toContainEqual({ kind: 'address', value: 'aunt@kin.example' })
    expect(findGroupPath(account.groups, 'travel')!.at(-1)!.decision).toBe(t('email.smartGroups.starter.travelWhen'))
    expect(findGroupPath(account.groups, 'g-club')!.map((item) => item.id)).toEqual(['finance', 'g-club'])
    expect(findGroupPath(account.groups, 'g-inner')!.map((item) => item.id)).toEqual(['g-own', 'g-inner'])
    expect(findGroupPath(account.groups, 'orders-disputes')!.map((item) => item.id)).toEqual(['orders', 'orders-disputes'])
    expect(findGroupPath(account.labels!, 'g-label')!.map((item) => item.id)).toEqual(['g-set', 'g-label'])
    expect(ids(account.groups)).not.toContain('receipts')
    expect(normalizeAccount(account)).toEqual(account)
    expect(usesOlderSet(account)).toBe(false)
    expect(readyMadeAccount(account, t)).toEqual({ account, heirs: new Map() })
  })
})

const disposers: (() => Promise<void> | void)[] = []
afterEach(async () => { for (const dispose of disposers.splice(0).reverse()) await dispose(); vi.restoreAllMocks() })

describe('switching an account', () => {
  it('moves grouped and labelled messages to their successors, also the ones sorted by hand', async () => {
    const mock = createMockValleyApi({ manifest: { id: 'canopy-mail', datasets: config.datasets as unknown as ValleyPluginManifest['datasets'] }, groups: [] })
    mock.api.ai.defaults = vi.fn(async () => ({}))
    await mergeFolder(emailStoreContext(mock.api.data), 'forest', 'INBOX', [0, 1].map((index) => ({ uid: index + 1, messageId: `<m-${index}@example.test>`, from: 'bills@power.example', to: 'forest@example.test', subject: `Note ${index}`, date: '2026-01-01T00:00:00.000Z', text: 'Body', snippet: '', flags: [], hasAttachments: false })))
    const [first, second] = mock.datasets.get('canopy-mail.messages')!.map((row) => String(row.id))
    const store = createSmartGroupsStore(mock.api, () => [{ id: 'forest', address: 'forest@example.test' }])
    await store.ready
    await store.update((draft) => {
      draft.enabled = true; draft.labels = true
      draft.accounts.forest = { groups: [group('receipts', { children: [group('receipts-bills')] }), group('files'), group('gone-by')], labels: [group('label-reading', { children: [group('label-reading-fyi'), group('label-reading-automated')] })] }
    })
    const queue = createClassificationQueue(mock.api, store, () => {}, async () => {})
    disposers.push(() => store.dispose(), queue.dispose)
    await queue.assignCategories(first, ['receipts-bills', 'files', 'receipts'])
    await queue.assignLabels(first, ['label-reading-fyi', 'label-reading-automated'])
    await queue.assignCategories(second, ['files'], false)
    await new Promise((resolve) => setTimeout(resolve))
    const { heirs } = readyMadeAccount(store.get().accounts.forest, t)
    await queue.succeed('forest', heirs, () => store.update((draft) => { draft.accounts.forest = readyMadeAccount(draft.accounts.forest, t).account }))
    const assignments = mock.api.data.dataset('assignments'), messages = mock.api.data.dataset('messages')
    expect(await assignments.get({ id: first })).toMatchObject({ categoryId: 'finance-bills', categoryIds: ['finance-bills', 'apps-files'], manual: true, labelIds: ['label-reading-reference'], labelsManual: true })
    expect(await messages.get({ id: first })).toMatchObject({ categoryKeys: '|finance-bills|apps-files|', labelKeys: '|label-reading-reference|' })
    expect(await messages.get({ id: second })).toMatchObject({ categoryId: 'apps-files' })
    // Removing a group afterwards leaves its mail ungrouped again.
    await store.update((draft) => { draft.accounts.forest.groups = draft.accounts.forest.groups.map((item) => item.id === 'apps' ? { ...item, children: item.children.filter((child) => child.id !== 'apps-files') } : item) })
    await vi.waitFor(async () => expect(await messages.get({ id: second })).toMatchObject({ categoryId: null }))
  })
})

describe('planned questions', () => {
  it('cover every question a decision asks about a message of the ready-made set', async () => {
    const groups = starterGroups(t), labels = starterLabels(t)
    let seed = 7
    const random = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let round = 0; round < 300; round++) {
      const message = { ...nobody, automatic: round % 2 === 0 }
      const planned = new Set(plannedQuestions(groups, labels, message).map((question) => JSON.stringify(question)))
      const missing: string[] = []
      const classify: SmartGroupClassifier = async (categories) => {
        if (!planned.has(JSON.stringify(categories))) missing.push(categories.map((item) => item.id).join())
        const top = Math.floor(random() * categories.length), sure = 0.5 + random() / 2
        const probabilities = Object.fromEntries(categories.map((item, index) => [item.id, index === top ? sure : (1 - sure) / Math.max(1, categories.length - 1)]))
        return { status: 'completed', categoryId: categories[top].id, confidence: sure, probabilities, model: 'fixture' }
      }
      const result = await decideSmartGroup(groups, message, classify)
      const id = result.status === 'decided' ? result.categoryId : null
      await decideLabels(labels, { ...message, groupIds: id ? findGroupPath(groups, id)!.map((item) => item.id) : [] }, classify)
      expect(missing).toEqual([])
      expect(planned.size).toBeLessThanOrEqual(40)
    }
  })

  it('leave out what a sender rule or an earlier decision settles', () => {
    const groups = starterGroups(t), labels = starterLabels(t)
    const sister = { sender: 'sister@mail.example', contactIds: new Set<string>(), contactGroups: new Set(['family']) }
    expect(plannedQuestions(groups, [], sister)).toEqual([])
    expect(plannedQuestions(groups, labels, { ...nobody, groupIds: ['ads'] }, { groups: false }).map((question) => question[0].id)).toEqual(['label-reading-later'])
    expect(plannedQuestions(groups, labels, nobody, { labels: false }).flat().some((item) => item.id.startsWith('label-'))).toBe(false)
  })
})
