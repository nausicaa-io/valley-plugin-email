import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { AiClassificationResult, AiModelRef } from '@valley/plugin-sdk/ai'
import { nextPaletteColor, normalizePaletteValue, paletteColorForKey } from '@valley/plugin-sdk/palette'
import { digest } from './backend/identity'
import { encodeCategoryKeys, MAX_GROUPS_PER_MESSAGE, MAX_LABELS_PER_MESSAGE, normalizeCategoryIds, normalizeLabelIds } from './backend/categories'
import type { EmailFilters, EmailMailboxView } from './mailTypes'

export { encodeCategoryKeys, MAX_GROUPS_PER_MESSAGE, MAX_LABELS_PER_MESSAGE, normalizeCategoryIds, normalizeLabelIds }

export type SmartGroupRule = { kind: 'address'; value: string } | { kind: 'domain'; value: string } | { kind: 'contact'; contactId: string; label: string } | { kind: 'contactGroup'; value: string }
export type LabelSetMode = 'many' | 'always' | 'scale'
export interface SmartGroupMessage { sender: string; contactIds: ReadonlySet<string>; /** Lower-cased Contacts groups of the sender. */ contactGroups?: ReadonlySet<string>; /** Sent by a machine; labels marked `skipAutomatic` never apply. */ automatic?: boolean; /** The message's groups with their parents, for `skipGroups`. */ groupIds?: readonly string[] }
export interface SmartGroup {
  id: string
  name: string
  decision: string
  threshold: number
  rules: SmartGroupRule[]
  children: SmartGroup[]
  /** Icon name (file stem in `.valley/assets/icons/email-icon/`). */
  icon?: string
  /** Valley palette reference (`palette:<id>`) or `#rrggbb`. */
  color?: string
  /** Labels only: answering the message takes the label off it. */
  clearOnReply?: true
  /** Labels only: the label filters and shows in the reader, but stays out of the mail list's rows. */
  hideInList?: true
  /** Groups of one branch are compared in one question, after a first question that picks the branch. */
  branch?: string
  /** Takes the mail no other group is sure about. It is never offered to the AI. */
  fallback?: true
  /** Label sets only: `many` gives every label that fits, `always` exactly one, `scale` exactly one on an ordered scale. Without it a message gets at most one. */
  mode?: LabelSetMode
  /** Labels only: never on mail sent by a machine. */
  skipAutomatic?: true
  /** Labels only: never on mail in these groups or their subgroups. */
  skipGroups?: string[]
}
/** `groups` say what a message is about; `labels` say what it needs. A label with children is a set (see `mode`). */
/** `preset` is the version of the ready-made set the account last took over. */
export interface SmartGroupsAccount { groups: SmartGroup[]; labels?: SmartGroup[]; preset?: number }
export interface SmartGroupsConfig { version: 1; enabled: boolean; multiGroup: boolean; labels: boolean; provider: AiModelRef | null; dailyLimit: number; accounts: Record<string, SmartGroupsAccount> }
export interface SmartGroupEntry { group: SmartGroup; depth: number; path: string[]; parentId: string | null }
export type SmartGroupOutcome = { status: 'decided'; categoryId: string | null; categoryIds?: string[]; confidence: number | null; source: 'rule' | 'ai' | null; /** An ungrouped result's most likely top-level group below its threshold, for threshold tuning. */ best?: { categoryId: string; confidence: number } }
  | { status: 'paused'; reason: 'unavailable' | 'rate-limited'; retryAt: number }
export interface DecideSmartGroupOptions { multiGroup?: boolean; maxGroups?: number }
export type SmartGroupClassifier = (categories: { id: string; description: string }[]) => Promise<AiClassificationResult>

export const SMART_GROUPS_FILE = 'smart-groups.json'
export const NO_GROUP = 'uncategorized'
export const SMART_GROUP_LIMITS = { depth: 3, labelDepth: 2, siblings: 254, groups: 500, rules: 50, name: 80, decision: 2000, value: 320 } as const
export const DEFAULT_THRESHOLD = 60
/** Raised whenever the ready-made set changes; accounts that use an older one are offered the switch. */
export const PRESET_VERSION = 2

const ICON_NAME = /^[^/\\.][^/\\]{0,80}$/
const text = (value: unknown, max: number): string => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : ''
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const normalizeIcon = (value: unknown): string | undefined => typeof value === 'string' && ICON_NAME.test(value.trim()) ? value.trim() : undefined
const normalizeColor = (value: unknown): string | undefined => normalizePaletteValue(typeof value === 'string' ? value.trim() : undefined)

export const emptySmartGroups = (): SmartGroupsConfig => ({ version: 1, enabled: false, multiGroup: false, labels: false, provider: null, dailyLimit: 100, accounts: {} })
export const dailyLimitValue = (value: unknown): number => Math.max(0, Math.min(10000, Math.floor(Number(value ?? 100) || 0)))
export const newGroupId = (): string => `g-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`

function normalizeRule(value: unknown): SmartGroupRule | null {
  const raw = record(value)
  if (raw.kind === 'contact') {
    const contactId = text(raw.contactId, 200)
    return contactId ? { kind: 'contact', contactId, label: text(raw.label, SMART_GROUP_LIMITS.name) || contactId } : null
  }
  if (raw.kind === 'contactGroup') {
    const value = text(raw.value, SMART_GROUP_LIMITS.name)
    return value ? { kind: 'contactGroup', value } : null
  }
  if (raw.kind !== 'address' && raw.kind !== 'domain') return null
  const entry = text(raw.value, SMART_GROUP_LIMITS.value).toLowerCase()
  return { kind: raw.kind, value: raw.kind === 'domain' ? entry.replace(/^@+/, '') : entry }
}

function normalizeGroups(value: unknown, depth: number, seen: Set<string>, budget: { left: number }, maxDepth: number = SMART_GROUP_LIMITS.depth): SmartGroup[] {
  if (!Array.isArray(value) || depth >= maxDepth) return []
  const groups: SmartGroup[] = []
  for (const item of value) {
    if (groups.length >= SMART_GROUP_LIMITS.siblings || budget.left <= 0) break
    const raw = record(item), id = text(raw.id, 200)
    if (!id || id === NO_GROUP || seen.has(id)) continue
    seen.add(id); budget.left--
    const threshold = Number(raw.threshold)
    const icon = normalizeIcon(raw.icon)
    const color = normalizeColor(raw.color)
    const branch = text(raw.branch, SMART_GROUP_LIMITS.name)
    const skipGroups = Array.isArray(raw.skipGroups) ? [...new Set(raw.skipGroups.map((entry) => text(entry, 200)).filter(Boolean))].slice(0, 50) : []
    groups.push({
      id,
      name: text(raw.name, SMART_GROUP_LIMITS.name),
      decision: text(raw.decision, SMART_GROUP_LIMITS.decision),
      threshold: Number.isFinite(threshold) ? Math.max(0, Math.min(100, Math.round(threshold))) : DEFAULT_THRESHOLD,
      rules: (Array.isArray(raw.rules) ? raw.rules : []).slice(0, SMART_GROUP_LIMITS.rules).map(normalizeRule).filter((rule): rule is SmartGroupRule => Boolean(rule)),
      children: normalizeGroups(raw.children, depth + 1, seen, budget, maxDepth),
      ...(icon ? { icon } : {}),
      ...(color ? { color } : {}),
      ...(raw.clearOnReply === true ? { clearOnReply: true as const } : {}),
      ...(raw.hideInList === true ? { hideInList: true as const } : {}),
      ...(branch ? { branch } : {}),
      ...(raw.fallback === true ? { fallback: true as const } : {}),
      ...(raw.mode === 'many' || raw.mode === 'always' || raw.mode === 'scale' ? { mode: raw.mode } : {}),
      ...(raw.skipAutomatic === true ? { skipAutomatic: true as const } : {}),
      ...(skipGroups.length ? { skipGroups } : {})
    })
  }
  return groups
}

export function normalizeAccount(value: unknown): SmartGroupsAccount {
  const raw = record(value), seen = new Set<string>(), budget = { left: SMART_GROUP_LIMITS.groups }
  const groups = normalizeGroups(raw.groups, 0, seen, budget)
  const preset = Number(raw.preset)
  return { groups, ...(Number.isInteger(preset) && preset > 0 ? { preset } : {}), ...(Array.isArray(raw.labels) ? { labels: normalizeGroups(raw.labels, 0, seen, budget, SMART_GROUP_LIMITS.labelDepth) } : {}) }
}

function normalizeProvider(value: unknown): AiModelRef | null {
  const raw = record(value), provider = text(raw.provider, 64), model = text(raw.model, 512), connectionId = text(raw.connectionId, 64)
  return provider && model ? { provider, model, ...(connectionId ? { connectionId } : {}) } : null
}

export function normalizeSmartGroups(value: unknown): SmartGroupsConfig {
  const raw = record(value)
  const accounts: Record<string, SmartGroupsAccount> = {}
  for (const [id, account] of Object.entries(record(raw.accounts)).slice(0, 100)) if (id.trim()) accounts[id] = normalizeAccount(account)
  return { version: 1, enabled: raw.enabled === true, multiGroup: raw.multiGroup !== false, labels: raw.labels === true, provider: normalizeProvider(raw.provider), dailyLimit: dailyLimitValue(raw.dailyLimit), accounts }
}

/** One-time transfer of the former global categories: every account gets them as top-level groups with the same ids, so existing assignments keep resolving. */
export function migrateLegacyGrouping(legacy: unknown, sharedGroups: { id: string; name: string }[], accountIds: string[]): SmartGroupsConfig {
  const raw = record(legacy), categories = Object.entries(record(raw.categories)).filter(([id, description]) => id !== NO_GROUP && typeof description === 'string')
  const groups = categories.map(([id, description]) => ({ id, name: sharedGroups.find(group => group.id === id)?.name ?? id, decision: String(description), threshold: DEFAULT_THRESHOLD, rules: [], children: [] }))
  const config = normalizeSmartGroups({ enabled: raw.automatic === true, multiGroup: false, dailyLimit: raw.dailyLimit, provider: null })
  if (groups.length) for (const id of accountIds) config.accounts[id] = normalizeAccount({ groups })
  return config
}

/** Accounts without an entry get the starter groups once the switch is on, and the starter labels once labels are on; an account emptied by the user stays empty. */
export function fillStarters(config: SmartGroupsConfig, accounts: { id: string }[], starters: () => SmartGroup[], labelStarters: () => SmartGroup[] = () => []): boolean {
  if (!config.enabled) return false
  let changed = false
  for (const account of accounts) {
    if (!config.accounts[account.id]) {
      const groups = starters()
      if (groups.length) { config.accounts[account.id] = normalizeAccount({ groups, preset: PRESET_VERSION }); changed = true }
    }
    const entry = config.accounts[account.id]
    if (!config.labels || !entry || entry.labels) continue
    const labels = labelStarters()
    if (labels.length) { config.accounts[account.id] = normalizeAccount({ ...entry, labels }); changed = true }
  }
  return changed
}

/** Hand-authored entries may name an account by address; they are adopted under the account id, adding their groups after any existing ones. */
export function adoptAccountKeys(config: SmartGroupsConfig, accounts: { id: string; address: string }[]): boolean {
  let changed = false
  for (const key of Object.keys(config.accounts)) {
    if (accounts.some(account => account.id === key)) continue
    const account = accounts.find(candidate => candidate.address.trim().toLowerCase() === key.trim().toLowerCase())
    if (!account) continue
    const adopted = config.accounts[key], existing = config.accounts[account.id]
    config.accounts[account.id] = existing ? normalizeAccount({ groups: [...existing.groups, ...adopted.groups], ...(existing.labels || adopted.labels ? { labels: [...existing.labels ?? [], ...adopted.labels ?? []] } : {}) }) : adopted
    delete config.accounts[key]
    changed = true
  }
  return changed
}

export function flattenGroups(groups: SmartGroup[], depth = 0, path: string[] = [], parentId: string | null = null): SmartGroupEntry[] {
  return groups.flatMap(group => [{ group, depth, path: [...path, group.name], parentId }, ...flattenGroups(group.children, depth + 1, [...path, group.name], group.id)])
}

export const findGroupPath = (groups: SmartGroup[], id: string): SmartGroup[] | undefined => {
  for (const group of groups) {
    if (group.id === id) return [group]
    const inner = findGroupPath(group.children, id)
    if (inner) return [group, ...inner]
  }
  return undefined
}

export const descendantIds = (group: SmartGroup): string[] => [group.id, ...group.children.flatMap(descendantIds)]
export const groupLabel = (groups: SmartGroup[], id: string): string | undefined => findGroupPath(groups, id)?.map(group => group.name || '…').join(' / ')

/** Counts distinct non-excluded messages per group subtree and total grouped messages for one account. */
export async function countGroupedMessages(
  pluginApi: Pick<ValleyPluginApi, 'data'>,
  accountId: string,
  groups: SmartGroup[]
): Promise<{ byGroup: Record<string, number>; grouped: number }> {
  const ancestorsById = new Map<string, string[]>()
  const indexAncestors = (list: SmartGroup[], ancestors: string[]) => {
    for (const group of list) {
      const chain = [...ancestors, group.id]
      ancestorsById.set(group.id, chain)
      indexAncestors(group.children, chain)
    }
  }
  indexAncestors(groups, [])

  const messages = pluginApi.data.dataset('messages')
  const byGroup: Record<string, number> = {}
  let grouped = 0
  let cursor: string | undefined
  for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
    const page = await messages.query({
      where: {
        accountId,
        categoryId: { isNull: false },
        exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: { excluded: false } }
      },
      select: ['id', 'categoryId', 'categoryIds'],
      limit: 500,
      cursor
    })
    for (const row of page.rows) {
      const ids = normalizeCategoryIds(row.categoryIds, row.categoryId)
      if (!ids.length) continue
      grouped++
      const hitGroups = new Set<string>()
      for (const id of ids) {
        const chain = ancestorsById.get(id)
        if (chain) for (const ancestorId of chain) hitGroups.add(ancestorId)
        else hitGroups.add(id)
      }
      for (const groupId of hitGroups) byGroup[groupId] = (byGroup[groupId] ?? 0) + 1
    }
    cursor = page.cursor
    if (!cursor || !page.rows.length) break
  }
  return { byGroup, grouped }
}

const FALLBACK_ICON_HINTS: [RegExp, string][] = [
  [/recipe|cook/i, 'chef-hat'],
  [/deliver|courier/i, 'truck'],
  [/health|doctor|medic|clinic|pharma/i, 'activity'],
  [/bank|invest|finance|money/i, 'landmark'],
  [/house|home|housing/i, 'home'],
  [/deal|coupon|discount|voucher|offer|sale/i, 'percent'],
  [/promo|market|advert|\bads?\b|campaign/i, 'megaphone'],
  [/newsletter|digest|roundup|blog|editorial/i, 'newspaper'],
  [/subscri|member|renew/i, 'repeat'],
  [/donat|charit/i, 'heart'],
  [/transport|train|sbb|transit|commute|taxi/i, 'train'],
  [/travel|flight|hotel|trip|ticket|book/i, 'plane'],
  [/dinner|lunch|meal|food|restaurant/i, 'utensils'],
  [/invit|event|birthday|party|calendar/i, 'calendar'],
  [/photo|video|media|image/i, 'image'],
  [/complain|urgent|must[- ]?do|alert|warn/i, 'alert-circle'],
  [/secur|login|verif|2fa|password|auth/i, 'shield'],
  [/bill|invoice|utility|rent|payment/i, 'credit-card'],
  [/order|ship|deliver|parcel|track|return|refund/i, 'package'],
  [/receipt|finance|tax|bank/i, 'receipt'],
  [/family|relative|kin/i, 'users'],
  [/work|business|client|project|office/i, 'briefcase'],
  [/personal|friend|private/i, 'user'],
  [/school|universit|study|course/i, 'graduation-cap'],
  [/shop|store|cart/i, 'shopping-bag'],
  [/notif|update/i, 'bell']
]

/** Resolved display icon for a group: explicit icon, else a sensible guess from its name (then id), else `tag`. */
export function groupDisplayIcon(group: Pick<SmartGroup, 'id' | 'name' | 'icon'>): string {
  if (group.icon) return group.icon
  for (const textToCheck of [group.name, group.id]) {
    if (!textToCheck) continue
    for (const [pattern, icon] of FALLBACK_ICON_HINTS) if (pattern.test(textToCheck)) return icon
  }
  return 'tag'
}

/** Resolved display color for a group: explicit color, else deterministic Valley palette color. */
export function groupDisplayColor(group: Pick<SmartGroup, 'id' | 'name' | 'color'>): string {
  return group.color ?? paletteColorForKey(group.name || group.id)
}

export function nextSmartGroupColor(groups: SmartGroup[]): string {
  const used = flattenGroups(groups).map((entry) => entry.group.color).filter((color): color is string => Boolean(color))
  return nextPaletteColor(used)
}

export function senderAddress(from: string): string {
  const match = /<([^<>\s]+@[^<>\s]+)>/.exec(from) ?? /([^\s<>"',;]+@[^\s<>"',;]+)/.exec(from)
  return (match?.[1] ?? '').trim().toLowerCase()
}

const FAMILY_GROUPS = ['family', 'familie', 'famille', 'familia', '家人', '家庭']

export function ruleMatches(rule: SmartGroupRule, message: SmartGroupMessage): boolean {
  const { sender } = message
  if (!sender) return false
  if (rule.kind === 'contact') return message.contactIds.has(rule.contactId)
  if (rule.kind === 'contactGroup') {
    const name = rule.value.trim().toLowerCase()
    return (FAMILY_GROUPS.includes(name) ? FAMILY_GROUPS : [name]).some((value) => message.contactGroups?.has(value))
  }
  if (!rule.value) return false
  if (rule.kind === 'address') return sender === rule.value
  const domain = sender.slice(sender.lastIndexOf('@') + 1)
  return domain === rule.value || domain.endsWith(`.${rule.value}`)
}

export const usesContacts = (groups: SmartGroup[]): boolean => flattenGroups(groups).some(entry => entry.group.rules.some(rule => rule.kind === 'contact' || rule.kind === 'contactGroup'))
export const hasRules = (groups: SmartGroup[]): boolean => flattenGroups(groups).some(entry => entry.group.rules.some(rule => rule.kind === 'contact' || Boolean(rule.value)))

function groupAiDescription(group: SmartGroup): string {
  if (group.fallback) return ''
  const childNames = group.children.map((child) => child.name.trim()).filter(Boolean)
  const childDecisions = group.children.filter((child) => child.decision).map((child) => `${child.name}: ${child.decision}`)
  if (group.decision) {
    const suffix = childNames.length ? ` (includes subgroups: ${childNames.join(', ')})` : ''
    return `${group.name}: ${group.decision}${suffix}`.slice(0, 3800)
  }
  if (childDecisions.length) {
    return `${group.name}: Messages fitting any of these subgroups — ${childDecisions.join('; ')}`.slice(0, 3800)
  }
  return ''
}

type GroupMatch = { group: SmartGroup; confidence: number; source: 'rule' | 'ai' }
type Paused = Extract<SmartGroupOutcome, { status: 'paused' }>
type Scored = { group: SmartGroup; probability: number }

/** The group a sender rule puts the message in: a group of this level first, else the nearest one below it. */
export function ruledGroup(level: SmartGroup[], message: SmartGroupMessage): SmartGroup | undefined {
  const own = level.find((group) => group.rules.some((rule) => ruleMatches(rule, message)))
  if (own) return own
  for (const group of level) {
    const inner = ruledGroup(group.children, message)
    if (inner) return inner
  }
  return undefined
}

export const fallbackGroup = (groups: SmartGroup[]): SmartGroup | undefined => flattenGroups(groups).find((entry) => entry.group.fallback)?.group

/** Above this many top-level groups a first question picks the branch, so no question weighs too many similar answers. */
const ROUTE_ABOVE = 8
const ROUTE_SURE = 0.65
const ROUTE_SECOND = 0.2

type Asked = { status: 'asked'; scored: Scored[]; none: number } | Paused
interface Candidate { group: SmartGroup; description: string }

export type Categories = { id: string; description: string }[]

const NONE_OF_GROUPS = 'None of these groups fits this message.'
const NONE_OF_LABELS = 'None of these applies to this message.'
const candidatesOf = (groups: SmartGroup[]): Candidate[] => groups.map((group) => ({ group, description: groupAiDescription(group) })).filter((entry) => Boolean(entry.description))
const categoriesOf = (candidates: Candidate[]): Categories => candidates.map(({ group, description }) => ({ id: group.id, description }))
const withNone = (candidates: Candidate[], none: string): Categories => [...categoriesOf(candidates), { id: NO_GROUP, description: none }]
const subgroupNone = (parent: SmartGroup): string => `None of these subgroups fits; the message stays in ${parent.name}.`
const labelNone = (label: SmartGroup): string => `${label.name} does not apply to this message.`

async function ask(candidates: Candidate[], none: string, classify: SmartGroupClassifier): Promise<Asked> {
  const result = await classify(withNone(candidates, none))
  if (result.status === 'paused') return result
  return { status: 'asked', scored: candidates.map(({ group }) => ({ group, probability: Number(result.probabilities[group.id] ?? 0) })), none: Number(result.probabilities[NO_GROUP] ?? 0) }
}

/** How the top-level groups are compared: in one question, or (many groups) first the branch and then the groups of it. */
function topLevelPlan(groups: SmartGroup[]): { candidates: Candidate[]; branches?: Map<string, Candidate[]>; router?: Categories } {
  const candidates = candidatesOf(groups)
  const branches = new Map<string, Candidate[]>()
  for (const candidate of candidates) {
    const key = candidate.group.branch ? `branch:${candidate.group.branch}` : candidate.group.id
    branches.set(key, [...branches.get(key) ?? [], candidate])
  }
  if (candidates.length <= ROUTE_ABOVE || branches.size < 2 || branches.size === candidates.length) return { candidates }
  const size = Math.floor(3800 / Math.max(...[...branches.values()].map((members) => members.length)))
  return { candidates, branches, router: [
    ...[...branches].map(([id, members]) => ({ id, description: members.map(({ description }) => description.slice(0, size - 2)).join('; ') })),
    { id: NO_GROUP, description: NONE_OF_GROUPS }
  ] }
}

/** Compares the top-level groups; of a branched tree the likeliest branch is compared, or two while the first answer is unsure. */
async function askTopLevel(groups: SmartGroup[], classify: SmartGroupClassifier): Promise<Asked | undefined> {
  const { candidates, branches, router } = topLevelPlan(groups)
  if (!candidates.length) return undefined
  if (!branches || !router) return ask(candidates, NONE_OF_GROUPS, classify)
  const result = await classify(router)
  if (result.status === 'paused') return result
  const ranked = [...branches].map(([id, members]) => ({ members, probability: Number(result.probabilities[id] ?? 0) })).sort((a, b) => b.probability - a.probability)
  const none0 = Number(result.probabilities[NO_GROUP] ?? 0)
  const [first, second] = ranked
  if (!first.probability || none0 >= 0.5) return { status: 'asked', scored: [], none: none0 }
  const explored = first.probability < ROUTE_SURE && second.probability >= ROUTE_SECOND ? [first, second] : [first]
  const total = explored.reduce((sum, branch) => sum + branch.probability, 0)
  const scored: Scored[] = []
  let noneTotal = 0
  for (const branch of explored) {
    const weight = branch.probability / total
    if (branch.members.length === 1) {
      scored.push({ group: branch.members[0].group, probability: explored.length === 1 ? branch.probability : weight })
      if (explored.length === 1) noneTotal = none0
      continue
    }
    const inner = await ask(branch.members, NONE_OF_GROUPS, classify)
    if (inner.status === 'paused') return inner
    scored.push(...inner.scored.map((entry) => ({ group: entry.group, probability: entry.probability * weight })))
    noneTotal += inner.none * weight
  }
  return { status: 'asked', scored, none: noneTotal }
}

async function refineMatch(initial: GroupMatch, depth: number, message: SmartGroupMessage, classify?: SmartGroupClassifier): Promise<{ status: 'decided'; match: GroupMatch } | Paused> {
  let chosen = initial
  let level = initial.group.children
  for (; level.length && depth < SMART_GROUP_LIMITS.depth; depth++) {
    let next: GroupMatch | undefined
    const ruled = ruledGroup(level, message)
    if (ruled) next = { group: ruled, confidence: 1, source: 'rule' }
    else if (classify) {
      const candidates = candidatesOf(level)
      if (candidates.length) {
        const asked = await ask(candidates, subgroupNone(chosen.group), classify)
        if (asked.status === 'paused') return asked
        for (const { group, probability } of asked.scored) {
          if (probability >= group.threshold / 100 && (!next || probability > next.confidence)) next = { group, confidence: probability, source: 'ai' }
        }
      }
    }
    if (!next) break
    chosen = next
    level = next.group.children
  }
  return { status: 'decided', match: chosen }
}

/**
 * Rules decide first and need no provider, also the rules of subgroups. Otherwise the provider compares the top-level groups
 * (see `askTopLevel`), a group qualifies at or above its own threshold, and its subgroups are only considered once it
 * qualified. Mail no group is sure about goes to the fallback group when there is one.
 *
 * Without `multiGroup` exactly one group wins. With it, every ruled top-level group is kept and the provider still weighs the
 * others (up to `maxGroups`), including strong runner-ups and genuine 50/50 splits.
 */
export async function decideSmartGroup(
  groups: SmartGroup[],
  message: SmartGroupMessage,
  classify?: SmartGroupClassifier,
  options?: DecideSmartGroupOptions
): Promise<SmartGroupOutcome> {
  const rounded = (value: number) => Math.round(value * 1000) / 1000
  const multi = options?.multiGroup === true
  const maxGroups = multi ? Math.max(1, Math.min(MAX_GROUPS_PER_MESSAGE, options?.maxGroups ?? MAX_GROUPS_PER_MESSAGE)) : 1
  const ruledTop = new Map<SmartGroup, SmartGroup>()
  for (const group of groups) {
    const ruled = group.rules.some((rule) => ruleMatches(rule, message)) ? group : ruledGroup(group.children, message)
    if (ruled) ruledTop.set(group, ruled)
  }
  // Without several groups a rule on the group itself wins over one on another group's subgroup.
  const ruled = multi ? [...ruledTop.values()] : [ruledGroup(groups, message)].filter((group): group is SmartGroup => Boolean(group))
  const candidates: GroupMatch[] = ruled.slice(0, maxGroups).map((group) => ({ group, confidence: 1, source: 'rule' }))
  let best: { group: SmartGroup; confidence: number } | undefined
  let unsure = false

  if (classify && candidates.length < maxGroups) {
    const asked = await askTopLevel(multi ? groups.filter((group) => !ruledTop.has(group)) : groups, classify)
    if (asked?.status === 'paused') return asked
    if (asked) {
      unsure = true
      const scored = [...asked.scored].sort((a, b) => b.probability - a.probability)
      const top = scored[0]
      if (top && top.probability > 0) best = { group: top.group, confidence: top.probability }
      const qualified = scored.filter((entry) => entry.probability >= entry.group.threshold / 100)
      if (!multi) {
        if (qualified[0]) candidates.push({ group: qualified[0].group, confidence: qualified[0].probability, source: 'ai' })
      } else {
        const slotsLeft = maxGroups - candidates.length
        if (top && qualified[0] === top) {
          candidates.push({ group: top.group, confidence: top.probability, source: 'ai' })
          if (asked.none <= 0.25) {
            for (const runner of scored.slice(1).filter((entry) => entry.probability >= Math.max(0.28, (entry.group.threshold / 100) * 0.55)).slice(0, slotsLeft - 1)) candidates.push({ group: runner.group, confidence: runner.probability, source: 'ai' })
          }
        } else if (slotsLeft >= 2 && scored.length >= 2 && asked.none <= 0.2) {
          const [first, second] = scored
          const minThreshold = Math.min(first.group.threshold, second.group.threshold) / 100
          if (first.probability >= 0.32 && second.probability >= 0.32 && first.probability + second.probability >= Math.max(0.72, minThreshold)) {
            for (const entry of [first, second]) candidates.push({ group: entry.group, confidence: entry.probability, source: 'ai' })
          }
        }
      }
    }
  }

  const refined: GroupMatch[] = []
  for (const candidate of candidates) {
    const outcome = await refineMatch(candidate, findGroupPath(groups, candidate.group.id)!.length, message, classify)
    if (outcome.status === 'paused') return outcome
    if (!refined.some((match) => match.group.id === outcome.match.group.id)) refined.push(outcome.match)
  }
  const primary = refined[0]
  const fallback = !primary && unsure ? fallbackGroup(groups) : undefined
  return {
    status: 'decided',
    categoryId: primary?.group.id ?? fallback?.id ?? null,
    ...(multi ? { categoryIds: primary ? refined.map((item) => item.group.id) : fallback ? [fallback.id] : [] } : {}),
    confidence: primary ? rounded(primary.confidence) : null,
    source: primary?.source ?? (fallback ? 'ai' : null),
    ...(!primary && best ? { best: { categoryId: best.group.id, confidence: rounded(best.confidence) } } : {})
  }
}

/** The labels a message can carry: a set's children, and every label that stands alone. */
export const assignableLabels = (labels: SmartGroup[]): SmartGroup[] => labels.flatMap((label) => label.children.length ? label.children : [label])

/** The labels of a set the message can have at all. */
const possibleLabels = (entry: SmartGroup, message: SmartGroupMessage): SmartGroup[] => (entry.children.length ? entry.children : [entry])
  .filter((label) => !(label.skipAutomatic && message.automatic) && !label.skipGroups?.some((id) => message.groupIds?.includes(id)))

/** In a set that allows several labels, a label this likely beside a likelier one is asked about on its own. */
const MANY_CANDIDATE = 0.1

/**
 * Asks one question per label set and one per label that stands alone, so labels of different sets never compete for the same
 * probability. Labels the message cannot have (`skipAutomatic`, `skipGroups`) are left out before anything is asked, and a set
 * with nothing left to ask costs no request. Within a set a sender rule decides first; otherwise by the set's `mode`:
 * at most one label at or above its own threshold, every label that fits, exactly one, or the middle of an ordered scale.
 */
export async function decideLabels(
  labels: SmartGroup[],
  message: SmartGroupMessage,
  classify?: SmartGroupClassifier
): Promise<{ status: 'decided'; labelIds: string[] } | Paused> {
  const labelIds: string[] = []
  for (const entry of labels) {
    const set = possibleLabels(entry, message)
    const exactlyOne = entry.mode === 'always' || entry.mode === 'scale'
    const ruled = set.filter((label) => label.rules.some((rule) => ruleMatches(rule, message)))
    if (ruled.length) { labelIds.push(...(exactlyOne ? ruled.slice(0, 1) : ruled).map((label) => label.id)); continue }
    const eligible = classify ? candidatesOf(set) : []
    if (!classify || !eligible.length) continue
    if (exactlyOne) {
      if (eligible.length === 1) { labelIds.push(eligible[0].group.id); continue }
      const result = await classify(categoriesOf(eligible))
      if (result.status === 'paused') return result
      const scored = eligible.map(({ group }) => ({ group, probability: Number(result.probabilities[group.id] ?? 0) }))
      const half = scored.reduce((sum, item) => sum + item.probability, 0) / 2
      let reached = 0
      const pick = entry.mode === 'scale' ? scored.find((item) => (reached += item.probability) > half) : [...scored].sort((a, b) => b.probability - a.probability)[0]
      if (pick) labelIds.push(pick.group.id)
      continue
    }
    const asked = await ask(eligible, NONE_OF_LABELS, classify)
    if (asked.status === 'paused') return asked
    const scored = asked.scored.sort((a, b) => b.probability - a.probability)
    const top = scored[0].probability >= scored[0].group.threshold / 100 ? scored[0] : undefined
    if (entry.mode !== 'many') {
      const best = top ?? scored.find(({ group, probability }) => probability >= group.threshold / 100)
      if (best) labelIds.push(best.group.id)
      continue
    }
    if (top) labelIds.push(top.group.id)
    for (const { group, probability } of scored) {
      if (group === top?.group || probability < MANY_CANDIDATE || !top && asked.none >= 0.6) continue
      const single = await ask([eligible.find((item) => item.group === group)!], labelNone(group), classify)
      if (single.status === 'paused') return single
      if (single.scored[0].probability >= group.threshold / 100) labelIds.push(group.id)
    }
  }
  return { status: 'decided', labelIds: normalizeLabelIds(labelIds) }
}

const PLAN_LIMIT = 200

/**
 * Every question the decisions about one message may ask, so a provider that answers several at once needs one request. It is a
 * superset: the decisions read what they need from the answers, and ask on their own whatever is missing.
 */
export function plannedQuestions(groups: SmartGroup[], labels: SmartGroup[], message: SmartGroupMessage, options: { multiGroup?: boolean; groups?: boolean; labels?: boolean } = {}): Categories[] {
  const questions = new Map<string, Categories>()
  const add = (categories: Categories): void => { if (categories.length > 1 && questions.size < PLAN_LIMIT) questions.set(JSON.stringify(categories), categories) }
  const addSubgroups = (parent: SmartGroup, depth: number): void => {
    if (!parent.children.length || depth >= SMART_GROUP_LIMITS.depth) return
    const ruled = ruledGroup(parent.children, message)
    if (ruled) { addSubgroups(ruled, (findGroupPath(parent.children, ruled.id)?.length ?? 1) + depth); return }
    const candidates = candidatesOf(parent.children)
    if (candidates.length) add(withNone(candidates, subgroupNone(parent)))
    for (const { group } of candidates) addSubgroups(group, depth + 1)
  }
  if (options.groups !== false) {
    const ruledTop = options.multiGroup ? groups.flatMap((group) => ruledGroup([group], message) ? [group] : []) : []
    const ruled = options.multiGroup ? undefined : ruledGroup(groups, message)
    for (const group of ruled ? [ruled] : ruledTop.map((top) => ruledGroup([top], message)!)) addSubgroups(group, findGroupPath(groups, group.id)!.length)
    if (!ruled) {
      const { candidates, branches, router } = topLevelPlan(groups.filter((group) => !ruledTop.includes(group)))
      if (router && branches) {
        add(router)
        for (const members of branches.values()) if (members.length > 1) add(withNone(members, NONE_OF_GROUPS))
      } else if (candidates.length) add(withNone(candidates, NONE_OF_GROUPS))
      for (const { group } of candidates) addSubgroups(group, 1)
    }
  }
  if (options.labels !== false) {
    // Which labels are possible depends on the group, which is still open: every group a label is kept out of gets its own variant.
    const skipped = options.groups === false ? [] : [...new Set(labels.flatMap((entry) => [entry, ...entry.children]).flatMap((label) => label.skipGroups ?? []))]
    for (const groupIds of options.groups === false ? [message.groupIds ?? []] : [[], ...skipped.map((id) => [id])]) {
      for (const entry of labels) {
        const set = possibleLabels(entry, { ...message, groupIds })
        if (set.some((label) => label.rules.some((rule) => ruleMatches(rule, message)))) continue
        const candidates = candidatesOf(set)
        if (!candidates.length) continue
        if (entry.mode === 'always' || entry.mode === 'scale') { add(categoriesOf(candidates)); continue }
        add(withNone(candidates, NONE_OF_LABELS))
        if (entry.mode === 'many') for (const candidate of candidates) add(withNone([candidate], labelNone(candidate.group)))
      }
    }
  }
  return [...questions.values()]
}

/** Strips purely visual properties (`icon`, `color`) so cosmetic tweaks never invalidate classification revisions. */
function semanticGroups(groups: SmartGroup[]): unknown[] {
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    decision: group.decision,
    threshold: group.threshold,
    rules: group.rules,
    children: semanticGroups(group.children),
    branch: group.branch,
    fallback: group.fallback,
    mode: group.mode,
    skipAutomatic: group.skipAutomatic,
    skipGroups: group.skipGroups
  }))
}

export const accountRevision = (model: AiModelRef | undefined, account: SmartGroupsAccount, multiGroup = true): Promise<string> =>
  digest(JSON.stringify([model ?? null, multiGroup, semanticGroups(account.groups), ...(account.labels?.length ? [semanticGroups(account.labels)] : [])]))

export async function resolveClassifierModel(api: ValleyPluginApi, config: SmartGroupsConfig): Promise<AiModelRef | undefined> {
  return config.provider ?? (await api.ai.defaults()).classification
}

type ReadBaseline = Awaited<ReturnType<ValleyPluginApi['data']['files']['readTextBaseline']>>

export interface SmartGroupsStore {
  ready: Promise<void>
  get(): SmartGroupsConfig
  subscribe(listener: () => void): () => void
  reload(): Promise<void>
  update(mutate: (config: SmartGroupsConfig) => SmartGroupsConfig | void): Promise<void>
  dispose(): void
}

export function createSmartGroupsStore(api: ValleyPluginApi, accounts: () => { id: string; address: string }[], start: Promise<unknown> = Promise.resolve(), starters: () => SmartGroup[] = () => [], labelStarters: () => SmartGroup[] = () => []): SmartGroupsStore {
  let config = emptySmartGroups()
  let baseline: NonNullable<ReadBaseline>['baseline'] | null = null
  let exists = false, disposed = false
  const listeners = new Set<() => void>()
  const emit = (): void => { for (const listener of listeners) listener() }
  let queue = Promise.resolve()
  const serialize = (work: () => Promise<void>): Promise<void> => { const next = queue.then(work); queue = next.catch(() => {}); return next }
  const write = async (next: SmartGroupsConfig): Promise<boolean> => {
    const result = await api.data.files.writeTextGuarded(SMART_GROUPS_FILE, `${JSON.stringify(next, null, 2)}\n`, exists ? baseline : null)
    if (!result.ok) return false
    config = next; baseline = result.baseline; exists = true; emit()
    return true
  }
  const read = async (): Promise<void> => {
    const file = await api.data.files.readTextBaseline(SMART_GROUPS_FILE)
    if (disposed) return
    if (file?.baseline) {
      let parsed: unknown
      try { parsed = JSON.parse(file.content) } catch { parsed = {} }
      config = normalizeSmartGroups(parsed); baseline = file.baseline; exists = true
    } else {
      exists = false; baseline = null
      config = migrateLegacyGrouping(api.settings.get().grouping, api.getState().groups ?? [], accounts().map(account => account.id))
    }
    emit()
  }
  const persistAdopted = async (): Promise<void> => {
    if (!exists && !accounts().length) return
    const next = structuredClone(config)
    const adopted = adoptAccountKeys(next, accounts())
    const started = fillStarters(next, accounts(), starters, labelStarters)
    if (adopted || started || !exists && (next.enabled || Object.keys(next.accounts).length)) await write(next)
  }
  const reload = (): Promise<void> => serialize(async () => { await read(); await persistAdopted() })
  const ready = start.then(reload, reload).catch(() => {})
  const off = api.data.files.onChanged(path => { if (path === SMART_GROUPS_FILE) void reload().catch(() => {}) })
  return {
    ready, reload,
    get: () => config,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    update: mutate => serialize(async () => {
      for (let attempt = 0; attempt < 4; attempt++) {
        const draft = structuredClone(config)
        const next = normalizeSmartGroups(mutate(draft) ?? draft)
        fillStarters(next, accounts(), starters, labelStarters)
        if (await write(next)) return
        await read()
      }
      throw new Error('Smart groups changed elsewhere; try again.')
    }),
    dispose: () => { disposed = true; off(); listeners.clear() }
  }
}

export const newSmartGroup = (name = '', extra: Partial<Pick<SmartGroup, 'icon' | 'color' | 'decision'>> = {}): SmartGroup => ({
  id: newGroupId(),
  name,
  decision: extra.decision ?? '',
  threshold: DEFAULT_THRESHOLD,
  rules: [],
  children: [],
  ...(extra.icon ? { icon: extra.icon } : {}),
  ...(extra.color ? { color: extra.color } : {})
})

function editSiblings(groups: SmartGroup[], id: string, edit: (siblings: SmartGroup[], index: number) => SmartGroup[]): SmartGroup[] {
  const index = groups.findIndex(group => group.id === id)
  if (index >= 0) return edit(groups, index)
  return groups.map(group => ({ ...group, children: editSiblings(group.children, id, edit) }))
}

export const updateGroup = (groups: SmartGroup[], id: string, patch: Partial<Omit<SmartGroup, 'id'>>): SmartGroup[] =>
  editSiblings(groups, id, (siblings, index) => siblings.map((group, position) => position === index ? { ...group, ...patch } : group))
export const removeGroup = (groups: SmartGroup[], id: string): SmartGroup[] => editSiblings(groups, id, (siblings, index) => siblings.filter((_, position) => position !== index))
export const moveGroup = (groups: SmartGroup[], id: string, delta: -1 | 1): SmartGroup[] => editSiblings(groups, id, (siblings, index) => {
  const target = index + delta
  if (target < 0 || target >= siblings.length) return siblings
  const next = [...siblings]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
})
export const addGroup = (groups: SmartGroup[], parentId: string | null, group: SmartGroup): SmartGroup[] =>
  parentId ? editSiblings(groups, parentId, (siblings, index) => siblings.map((item, position) => position === index ? { ...item, children: [...item.children, group] } : item)) : [...groups, group]

const subtreeHeight = (group: SmartGroup): number => 1 + Math.max(0, ...group.children.map(subtreeHeight))

/** Whether `id` can move into `parentId` (`null`: the top level): not into itself or its own subgroups, and no deeper than `maxDepth`. */
export function canMoveInto(groups: SmartGroup[], id: string, parentId: string | null, maxDepth: number): boolean {
  const path = findGroupPath(groups, id), group = path?.at(-1)
  if (!group) return false
  const parent = parentId === null ? [] : findGroupPath(groups, parentId)
  return Boolean(parent) && !parent!.some((item) => item.id === id) && parent!.length + subtreeHeight(group) <= maxDepth
}

/** Moves a group with its subgroups to the end of another group (`null`: the top level). */
export function moveGroupInto(groups: SmartGroup[], id: string, parentId: string | null, maxDepth: number): SmartGroup[] {
  const path = findGroupPath(groups, id)
  if (!path || (path.at(-2)?.id ?? null) === parentId || !canMoveInto(groups, id, parentId, maxDepth)) return groups
  return addGroup(removeGroup(groups, id), parentId, path[path.length - 1])
}

/** Moves a group with its subgroups next to another one, on that one's level. */
export function moveGroupBeside(groups: SmartGroup[], id: string, targetId: string, position: 'before' | 'after', maxDepth: number): SmartGroup[] {
  const target = findGroupPath(groups, targetId), group = findGroupPath(groups, id)?.at(-1)
  if (!group || !target || id === targetId || !canMoveInto(groups, id, target.at(-2)?.id ?? null, maxDepth)) return groups
  return editSiblings(removeGroup(groups, id), targetId, (siblings, index) => {
    const at = position === 'before' ? index : index + 1
    return [...siblings.slice(0, at), group, ...siblings.slice(at)]
  })
}

export const noGroupFilter = { categoryId: undefined, categoryIds: undefined, categoryAccountId: undefined } satisfies Partial<EmailFilters>
export function groupFilter(config: SmartGroupsConfig, accountId: string, groupId: string): Pick<EmailFilters, 'categoryId' | 'categoryIds' | 'categoryAccountId'> {
  const path = findGroupPath(config.accounts[accountId]?.groups ?? [], groupId)
  return path ? { categoryId: groupId, categoryIds: descendantIds(path[path.length - 1]), categoryAccountId: accountId } : noGroupFilter
}

/**
 * The saved filters with their group part resolved against the current groups: an open group's current subtree, nothing once the
 * group or its account is gone, and no subtree or account left over from an older picker that saved them without a group.
 */
export function currentGroupFilter(config: SmartGroupsConfig, filters: EmailFilters): EmailFilters {
  if (filters.categoryIds === undefined && filters.categoryAccountId === undefined && filters.labelIds === undefined) return filters
  const next: EmailFilters = { ...filters }
  if (filters.categoryIds !== undefined || filters.categoryAccountId !== undefined) Object.assign(next, filters.categoryAccountId && filters.categoryId ? groupFilter(config, filters.categoryAccountId, filters.categoryId) : { categoryIds: undefined, categoryAccountId: undefined })
  if (filters.labelIds !== undefined) {
    const known = new Set(config.enabled && config.labels ? Object.values(config.accounts).flatMap((account) => assignableLabels(account.labels ?? []).map((label) => label.id)) : [])
    const kept = filters.labelIds.filter((id) => known.has(id))
    if (kept.length) next.labelIds = kept
    else delete next.labelIds
  }
  return JSON.stringify(next) === JSON.stringify(filters) ? filters : next
}

/** The picked labels as the message query takes them: one list per label set, so sets narrow each other. */
export function labelQuery(config: SmartGroupsConfig, labelIds: readonly string[] | undefined): string[][] | undefined {
  if (!labelIds?.length || !config.enabled || !config.labels) return undefined
  const sets = new Map<string, string[]>()
  for (const account of Object.values(config.accounts)) {
    for (const entry of account.labels ?? []) {
      for (const label of entry.children.length ? entry.children : [entry]) {
        if (!labelIds.includes(label.id)) continue
        const key = entry.name.trim().toLowerCase() || entry.id, ids = sets.get(key) ?? []
        if (!ids.includes(label.id)) ids.push(label.id)
        sets.set(key, ids)
      }
    }
  }
  return sets.size ? [...sets.values()] : undefined
}

export interface LabelChoice { key: string; name: string; icon: string; color: string; ids: string[] }
/** The labels of the given accounts for the label bar; accounts that use the same set and label names share one entry. */
export function labelChoices(config: SmartGroupsConfig, accountIds: readonly string[]): LabelChoice[] {
  if (!config.enabled || !config.labels) return []
  const choices = new Map<string, LabelChoice>()
  for (const accountId of accountIds) {
    for (const entry of config.accounts[accountId]?.labels ?? []) {
      for (const label of entry.children.length ? entry.children : [entry]) {
        if (!label.name) continue
        const key = `${entry.name.trim().toLowerCase()}\u0000${label.name.trim().toLowerCase()}`
        const choice = choices.get(key) ?? { key, name: label.name, icon: groupDisplayIcon(label), color: groupDisplayColor(label), ids: [] }
        if (!choice.ids.includes(label.id)) choice.ids.push(label.id)
        choices.set(key, choice)
      }
    }
  }
  return [...choices.values()]
}

/** How many messages carry each label, in all mail of the accounts or in one mailbox view of them. */
export async function countLabelledMessages(pluginApi: Pick<ValleyPluginApi, 'data'>, accountIds: string[], scope?: { view: EmailMailboxView; folder: string }): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  if (!accountIds.length) return counts
  const membership = scope?.view === 'folder' ? { folder: scope.folder } : scope && scope.view !== 'recent' ? { excluded: false, [scope.view]: true } : { excluded: false }
  let cursor: string | undefined
  for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
    const page = await pluginApi.data.dataset('messages').query({
      where: { accountId: { in: accountIds }, labelKeys: { isNull: false }, exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: membership } },
      select: ['id', 'labelIds'], limit: 500, cursor
    })
    for (const row of page.rows) for (const id of normalizeLabelIds(row.labelIds)) counts[id] = (counts[id] ?? 0) + 1
    cursor = page.cursor
    if (!cursor || !page.rows.length) break
  }
  return counts
}

/** "Always put mail from" chips: `name@domain` (address), `@domain` (domain), `contact:<id>:<name>` (Contacts entry), `group:<name>` (Contacts group). */
export const ruleChip = (rule: SmartGroupRule): string => rule.kind === 'contactGroup' ? `group:${rule.value}` : rule.kind === 'contact' ? `contact:${encodeURIComponent(rule.contactId)}:${rule.label}` : rule.kind === 'domain' ? `@${rule.value}` : rule.value
export function chipRule(chip: string): SmartGroupRule | null {
  const value = chip.trim()
  const contact = /^contact:([^:]+):(.*)$/.exec(value)
  if (contact) return { kind: 'contact', contactId: decodeURIComponent(contact[1]), label: contact[2] }
  const contactGroup = /^group:\s*(.+)$/i.exec(value)
  if (contactGroup) return { kind: 'contactGroup', value: contactGroup[1].trim().slice(0, SMART_GROUP_LIMITS.name) }
  const lower = value.toLowerCase().replace(/^mailto:/, '')
  if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(lower)) return { kind: 'address', value: lower }
  if (/^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(lower)) return { kind: 'domain', value: lower.replace(/^@/, '') }
  return null
}
