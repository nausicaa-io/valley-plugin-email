import { addGroup, findGroupPath, flattenGroups, SMART_GROUP_LIMITS, type LabelSetMode, type SmartGroup, type SmartGroupRule, type SmartGroupsAccount } from './smartGroups'

type Translate = (key: string) => string
interface Preset {
  id: string; key: string; icon: string; color: string; children?: Preset[]
  clearOnReply?: true; hideInList?: true; skipAutomatic?: true; skipGroups?: string[]; branch?: string; fallback?: true
  /** A label set: its children carry the sentences. */
  set?: true
  mode?: LabelSetMode
  /** Offered one by one, never part of the whole set. */
  optional?: true
  /** The Contacts group whose members always belong here, named by this catalog key. */
  contactGroup?: string
}

/** Certainty of the ready-made groups; below it a message goes to Needs review. */
export const PRESET_THRESHOLD = 65

const p = (id: string, key: string, icon: string, color: string, extra: Partial<Preset> = {}): Preset => ({ id, key, icon, color: `palette:${color}`, ...extra })

const GROUPS: Preset[] = [
  p('security', 'security', 'shield', 'red', { branch: 'security', children: [
    p('security-codes', 'codes', 'key', 'muted-red'),
    p('security-logins', 'logins', 'alert-circle', 'maroon'),
    p('security-account', 'accountChanges', 'user', 'coral')
  ] }),
  p('personal', 'personal', 'user', 'blue', { branch: 'people', children: [
    p('personal-family', 'family', 'users', 'pink', { contactGroup: 'family' }),
    p('personal-friends', 'friends', 'heart', 'rose'),
    p('personal-events', 'events', 'calendar', 'purple'),
    p('personal-photos', 'photos', 'image', 'magenta')
  ] }),
  p('work', 'work', 'briefcase', 'indigo', { branch: 'people', children: [
    p('work-projects', 'projects', 'folder', 'slate'),
    p('work-meetings', 'meetings', 'calendar-check', 'navy'),
    p('work-jobs', 'jobs', 'file-text', 'muted-blue')
  ] }),
  p('school', 'school', 'graduation-cap', 'violet', { branch: 'people', children: [
    p('school-courses', 'courses', 'book-open', 'muted-violet'),
    p('school-grades', 'grades', 'check-circle', 'plum')
  ] }),
  p('finance', 'finance', 'landmark', 'forest', { branch: 'money', children: [
    p('finance-bank', 'bank', 'banknote', 'green'),
    p('finance-bills', 'bills', 'receipt', 'gold'),
    p('finance-subscriptions', 'subscriptions', 'repeat', 'teal'),
    p('finance-investments', 'investments', 'chart', 'lime'),
    p('finance-taxes', 'taxes', 'file-text', 'olive'),
    p('finance-insurance', 'insurance', 'umbrella', 'muted-green'),
    p('finance-donations', 'donations', 'gift', 'rose')
  ] }),
  p('orders', 'orders', 'package', 'amber', { branch: 'money', children: [
    p('orders-confirmations', 'orderConfirmations', 'check-circle', 'gold'),
    p('orders-deliveries', 'deliveries', 'truck', 'orange'),
    p('orders-pickup', 'pickup', 'map-pin', 'coral'),
    p('orders-returns', 'returns', 'undo', 'brown'),
    p('orders-disputes', 'disputes', 'alert-circle', 'maroon', { optional: true })
  ] }),
  p('travel', 'travel', 'plane', 'cyan', { branch: 'life', children: [
    p('travel-flights', 'flights', 'plane', 'sky'),
    p('travel-trains', 'trains', 'train', 'muted-blue'),
    p('travel-stays', 'stays', 'bed', 'teal'),
    p('travel-cars', 'cars', 'car', 'slate')
  ] }),
  p('home', 'home', 'home', 'sand', { branch: 'life', children: [
    p('home-rent', 'rent', 'key', 'brown'),
    p('home-utilities', 'utilities', 'zap', 'yellow'),
    p('home-repairs', 'repairs', 'wrench', 'olive')
  ] }),
  p('health', 'health', 'activity', 'rose', { branch: 'life', children: [
    p('health-appointments', 'healthAppointments', 'calendar-check', 'pink'),
    p('health-results', 'results', 'file-text', 'magenta'),
    p('health-fitness', 'fitness', 'zap', 'lime')
  ] }),
  p('food', 'food', 'utensils', 'coral', { branch: 'life', children: [
    p('food-delivery', 'foodDelivery', 'truck', 'muted-red'),
    p('food-restaurants', 'restaurants', 'calendar', 'maroon'),
    p('food-recipes', 'recipes', 'chef-hat', 'orange')
  ] }),
  p('official', 'official', 'scale', 'slate', { branch: 'people', children: [
    p('official-government', 'government', 'landmark', 'navy'),
    p('official-legal', 'legal', 'pen', 'muted-violet')
  ] }),
  p('entertainment', 'entertainment', 'film', 'magenta', { branch: 'life', children: [
    p('entertainment-tickets', 'tickets', 'ticket', 'plum'),
    p('entertainment-streaming', 'streaming', 'image', 'purple'),
    p('entertainment-games', 'games', 'gamepad', 'indigo')
  ] }),
  p('apps', 'apps', 'bell', 'muted-blue', { branch: 'bulk', children: [
    p('apps-developer', 'developer', 'code', 'slate'),
    p('apps-support', 'support', 'life-buoy', 'teal'),
    p('apps-files', 'files', 'folder', 'muted-gold'),
    p('apps-updates', 'appUpdates', 'sparkles', 'sky')
  ] }),
  p('social', 'social', 'message-square', 'sky', { branch: 'bulk', children: [
    p('social-messages', 'socialMessages', 'mail', 'blue'),
    p('social-activity', 'socialActivity', 'bell', 'muted-blue'),
    p('social-communities', 'communities', 'users', 'mint')
  ] }),
  p('ads', 'ads', 'megaphone', 'orange', { branch: 'bulk', children: [
    p('ads-promotions', 'promotions', 'percent', 'orange'),
    p('ads-newsletters', 'newsletters', 'newspaper', 'violet'),
    p('ads-surveys', 'surveys', 'star', 'yellow')
  ] }),
  p('review', 'review', 'eye', 'gray', { fallback: true })
]

const CODES = 'security-codes', ADS = 'ads'
const LABELS: Preset[] = [
  p('label-priority', 'labelPriority', 'alert-circle', 'red', { set: true, mode: 'scale', children: [
    p('label-priority-urgent', 'urgent', 'alert-circle', 'red', { skipGroups: [ADS, CODES] }),
    p('label-priority-important', 'important', 'star', 'amber', { skipGroups: [ADS, CODES] }),
    p('label-priority-normal', 'normal', 'check-circle', 'slate', { hideInList: true, skipGroups: [ADS] }),
    p('label-priority-low', 'lowPriority', 'arrow-down', 'gray', { hideInList: true })
  ] }),
  p('label-reply', 'labelReply', 'reply', 'blue', { set: true, children: [
    p('label-reply-needed', 'needsReply', 'reply', 'blue', { clearOnReply: true, skipAutomatic: true, skipGroups: [ADS, CODES] }),
    p('label-reply-waiting', 'waiting', 'hourglass', 'slate', { skipGroups: [ADS, CODES] })
  ] }),
  p('label-todo', 'labelTodo', 'check-circle', 'green', { set: true, mode: 'many', children: [
    p('label-todo-pay', 'toPay', 'banknote', 'green', { skipGroups: [ADS, CODES] }),
    p('label-todo-confirm', 'toConfirm', 'pen', 'indigo', { clearOnReply: true, skipGroups: [ADS, CODES] }),
    p('label-todo-schedule', 'toSchedule', 'calendar', 'purple', { clearOnReply: true, skipGroups: [ADS, CODES] }),
    p('label-todo-review', 'toReview', 'eye', 'cyan', { skipGroups: [ADS, CODES] })
  ] }),
  p('label-timing', 'labelTiming', 'clock', 'orange', { set: true, mode: 'many', children: [
    p('label-timing-deadline', 'deadline', 'clock', 'orange', { skipGroups: [ADS, CODES] }),
    p('label-timing-appointment', 'appointment', 'calendar-check', 'plum', { skipGroups: [ADS, CODES] }),
    p('label-timing-expiring', 'expiring', 'hourglass', 'coral', { skipGroups: [ADS, CODES] })
  ] }),
  p('label-reading', 'labelReading', 'book-open', 'muted-blue', { set: true, mode: 'always', children: [
    p('label-reading-careful', 'readCarefully', 'eye', 'blue', { skipGroups: [ADS, CODES] }),
    p('label-reading-later', 'readLater', 'book-open', 'mint', { skipGroups: [CODES] }),
    p('label-reading-reference', 'reference', 'folder', 'muted-blue', { hideInList: true, skipGroups: [CODES] }),
    p('label-reading-ephemeral', 'ephemeral', 'hourglass', 'gray', { hideInList: true })
  ] })
]

/** Where the mail of a group or label that left the ready-made set belongs now. */
const SUCCESSORS: Record<string, string> = {
  receipts: 'finance-bills', 'receipts-bills': 'finance-bills', 'receipts-billing': 'finance-bills', 'receipts-purchases': 'orders-confirmations', 'receipts-subscriptions': 'finance-subscriptions',
  'receipts-refunds': 'orders-returns', 'receipts-donations': 'finance-donations', 'receipts-transportation': 'travel',
  family: 'personal-family', 'family-invitations': 'personal-events', 'family-dinner': 'personal-events', 'family-photos': 'personal-photos',
  'orders-new': 'orders', 'orders-must-do': 'orders', 'orders-low-priority': 'orders', 'orders-complaints': 'orders-disputes',
  files: 'apps-files', 'ads-deals': 'ads-promotions',
  'label-reply-followup': 'label-reply-needed', 'label-todo-provide': 'label-reply-needed', 'label-reading-fyi': 'label-reading-reference', 'label-reading-automated': ''
}

const build = (t: Translate, preset: Preset): SmartGroup => ({
  id: preset.id,
  name: t(`email.smartGroups.starter.${preset.key}`),
  decision: preset.set || preset.fallback ? '' : t(`email.smartGroups.starter.${preset.key}When`),
  threshold: PRESET_THRESHOLD,
  rules: preset.contactGroup ? [{ kind: 'contactGroup', value: t(`email.smartGroups.starter.${preset.contactGroup}`) }] : [],
  children: (preset.children ?? []).map((child) => build(t, child)),
  icon: preset.icon,
  color: preset.color,
  ...(preset.clearOnReply ? { clearOnReply: true as const } : {}),
  ...(preset.hideInList ? { hideInList: true as const } : {}),
  ...(preset.branch ? { branch: preset.branch } : {}),
  ...(preset.fallback ? { fallback: true as const } : {}),
  ...(preset.mode ? { mode: preset.mode } : {}),
  ...(preset.skipAutomatic ? { skipAutomatic: true as const } : {}),
  ...(preset.skipGroups ? { skipGroups: preset.skipGroups } : {})
})

const OPTIONAL = new Set(GROUPS.flatMap((group) => group.children ?? []).filter((child) => child.optional).map((child) => child.id))
const withoutOptional = (group: SmartGroup): SmartGroup => ({ ...group, children: group.children.filter((child) => !OPTIONAL.has(child.id)) })

/** Every ready-made group; names and sorting sentences come from the active catalog. */
export const groupPresets = (t: Translate): SmartGroup[] => GROUPS.map((preset) => build(t, preset))
/** The groups an account without any starts with. */
export const starterGroups = (t: Translate): SmartGroup[] => groupPresets(t).map(withoutOptional)
/** The ready-made label sets, all of which an account starts with. */
export const starterLabels = (t: Translate): SmartGroup[] => LABELS.map((preset) => build(t, preset))

const sameName = (a: SmartGroup, b: SmartGroup): boolean => a.name.trim().toLowerCase() === b.name.trim().toLowerCase()
const flat = (groups: SmartGroup[]): SmartGroup[] => flattenGroups(groups).map((entry) => entry.group)

/** The group a preset already exists as: the same id anywhere, else the same name on the level it belongs to. */
export function existingPreset(groups: SmartGroup[], preset: SmartGroup, parent?: SmartGroup): SmartGroup | undefined {
  return flat(groups).find((group) => group.id === preset.id) ?? (parent ? parent.children : groups).find((group) => sameName(group, preset))
}

/** Adds a preset: the whole group with its missing subgroups, or only the named subgroup (creating its group when needed). */
export function addPreset(groups: SmartGroup[], preset: SmartGroup, childId?: string): SmartGroup[] {
  const wanted = childId ? preset.children.filter((child) => child.id === childId) : withoutOptional(preset).children
  const parent = existingPreset(groups, preset)
  if (!parent) return [...groups, { ...preset, children: wanted.filter((child) => !existingPreset(groups, child)) }]
  const missing = wanted.filter((child) => !existingPreset(groups, child, parent))
  if (!missing.length) return groups
  const add = (list: SmartGroup[]): SmartGroup[] => list.map((group) => group.id === parent.id ? { ...group, children: [...group.children, ...missing] } : { ...group, children: add(group.children) })
  return add(groups)
}

/** Whether anything of a preset is still missing. */
export function presetMissing(groups: SmartGroup[], preset: SmartGroup): boolean {
  const parent = existingPreset(groups, preset)
  return !parent || withoutOptional(preset).children.some((child) => !existingPreset(groups, child, parent))
}

/** Whether an account still uses groups or labels that the ready-made set replaced. */
export const usesOlderSet = (account: SmartGroupsAccount): boolean =>
  flat([...account.groups, ...account.labels ?? []]).some((group) => Object.hasOwn(SUCCESSORS, group.id)) || account.groups.some((group) => !group.branch && GROUPS.some((preset) => preset.id === group.id && preset.branch))

const ruleKey = (rule: SmartGroupRule): string => JSON.stringify(rule)

/** Carries sender rules and own groups of `previous` over into the ready-made `next` tree and notes where retired ids went. */
function replaceTree(previous: SmartGroup[], next: SmartGroup[], optional: SmartGroup[], maxDepth: number, heirs: Map<string, string>): SmartGroup[] {
  let result = next
  const place = (group: SmartGroup, parentId: string | null): void => {
    const own = !findGroupPath(next, group.id) && !Object.hasOwn(SUCCESSORS, group.id)
    if (own) {
      const inside = parentId && findGroupPath(result, parentId)
      const fits = inside && inside.length < maxDepth
      result = addGroup(result, fits ? parentId : null, { ...group, children: [] })
      for (const child of group.children) place(child, group.id)
      return
    }
    const target = Object.hasOwn(SUCCESSORS, group.id) ? SUCCESSORS[group.id] : group.id
    if (target !== group.id) {
      if (target && !findGroupPath(result, target)) {
        const extra = flattenGroups(optional).find((entry) => entry.group.id === target)
        if (extra?.parentId) result = addGroup(result, extra.parentId, extra.group)
      }
      if (target && findGroupPath(result, target)) heirs.set(group.id, target)
    }
    if (target && group.rules.length) {
      const add = (list: SmartGroup[]): SmartGroup[] => list.map((item) => item.id === target
        ? { ...item, rules: [...item.rules, ...group.rules.filter((rule) => !item.rules.some((known) => ruleKey(known) === ruleKey(rule)))] }
        : { ...item, children: add(item.children) })
      result = add(result)
    }
    for (const child of group.children) place(child, target ? findGroupPath(result, target)?.[0].id ?? null : null)
  }
  for (const group of previous) place(group, null)
  return result
}

/**
 * Replaces an account's groups and labels with the ready-made set. Own groups and every sender rule stay; the returned `heirs`
 * name the group or label that takes over the messages of each retired one.
 */
export function readyMadeAccount(account: SmartGroupsAccount, t: Translate): { account: SmartGroupsAccount; heirs: Map<string, string> } {
  const heirs = new Map<string, string>(), presets = groupPresets(t)
  const groups = replaceTree(account.groups, starterGroups(t), presets, SMART_GROUP_LIMITS.depth, heirs)
  const labels = account.labels ? replaceTree(account.labels, starterLabels(t), [], SMART_GROUP_LIMITS.labelDepth, heirs) : undefined
  return { account: { groups, ...(labels ? { labels } : {}) }, heirs }
}
