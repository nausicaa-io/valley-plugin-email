import { DEFAULT_THRESHOLD, type SmartGroup } from './smartGroups'

type Translate = (key: string) => string
interface Preset { id: string; key: string; icon: string; color: string; children?: Preset[]; /** Part of the set a new account starts with. */ starter?: boolean; clearOnReply?: true; hideInList?: true; /** A label set: its children carry the sentences. */ set?: boolean }

const p = (id: string, key: string, icon: string, color: string, extra: Partial<Preset> = {}): Preset => ({ id, key, icon, color: `palette:${color}`, ...extra })

const GROUPS: Preset[] = [
  p('personal', 'personal', 'user', 'blue', { starter: true, children: [
    p('personal-family', 'family', 'users', 'pink'),
    p('personal-friends', 'friends', 'heart', 'rose'),
    p('personal-events', 'events', 'calendar', 'purple')
  ] }),
  p('work', 'work', 'briefcase', 'indigo', { starter: true, children: [
    p('work-meetings', 'meetings', 'calendar-check', 'navy'),
    p('work-projects', 'projects', 'folder', 'slate'),
    p('work-jobs', 'jobs', 'file-text', 'muted-blue')
  ] }),
  p('school', 'school', 'graduation-cap', 'violet', { children: [
    p('school-courses', 'courses', 'book-open', 'muted-violet'),
    p('school-grades', 'grades', 'check-circle', 'plum')
  ] }),
  p('receipts', 'receipts', 'receipt', 'green', { starter: true, children: [
    p('receipts-purchases', 'purchases', 'shopping-bag', 'mint'),
    p('receipts-bills', 'bills', 'credit-card', 'gold'),
    p('receipts-subscriptions', 'subscriptions', 'repeat', 'teal'),
    p('receipts-refunds', 'refunds', 'undo', 'lime'),
    p('receipts-donations', 'donations', 'gift', 'rose')
  ] }),
  p('orders', 'orders', 'package', 'amber', { starter: true, children: [
    p('orders-confirmations', 'orderConfirmations', 'check-circle', 'gold'),
    p('orders-deliveries', 'deliveries', 'truck', 'orange'),
    p('orders-pickup', 'pickup', 'map-pin', 'coral'),
    p('orders-returns', 'returns', 'undo', 'brown')
  ] }),
  p('finance', 'finance', 'landmark', 'forest', { starter: true, children: [
    p('finance-bank', 'bank', 'banknote', 'green'),
    p('finance-investments', 'investments', 'chart', 'lime'),
    p('finance-taxes', 'taxes', 'file-text', 'olive'),
    p('finance-insurance', 'insurance', 'umbrella', 'muted-green')
  ] }),
  p('travel', 'travel', 'plane', 'cyan', { starter: true, children: [
    p('travel-flights', 'flights', 'plane', 'sky'),
    p('travel-trains', 'trains', 'train', 'muted-blue'),
    p('travel-stays', 'stays', 'bed', 'teal'),
    p('travel-cars', 'cars', 'car', 'slate')
  ] }),
  p('food', 'food', 'utensils', 'coral', { starter: true, children: [
    p('food-recipes', 'recipes', 'chef-hat', 'orange'),
    p('food-restaurants', 'restaurants', 'calendar', 'maroon'),
    p('food-delivery', 'foodDelivery', 'truck', 'muted-red')
  ] }),
  p('health', 'health', 'activity', 'rose', { starter: true, children: [
    p('health-appointments', 'healthAppointments', 'calendar-check', 'pink'),
    p('health-results', 'results', 'file-text', 'magenta'),
    p('health-fitness', 'fitness', 'zap', 'lime')
  ] }),
  p('home', 'home', 'home', 'sand', { children: [
    p('home-rent', 'rent', 'key', 'brown'),
    p('home-utilities', 'utilities', 'zap', 'yellow'),
    p('home-repairs', 'repairs', 'wrench', 'olive')
  ] }),
  p('official', 'official', 'scale', 'slate', { children: [
    p('official-government', 'government', 'landmark', 'navy'),
    p('official-legal', 'legal', 'pen', 'muted-violet')
  ] }),
  p('social', 'social', 'message-square', 'sky', { starter: true, children: [
    p('social-messages', 'socialMessages', 'mail', 'blue'),
    p('social-activity', 'socialActivity', 'bell', 'muted-blue'),
    p('social-communities', 'communities', 'users', 'mint')
  ] }),
  p('entertainment', 'entertainment', 'film', 'magenta', { children: [
    p('entertainment-tickets', 'tickets', 'ticket', 'plum'),
    p('entertainment-streaming', 'streaming', 'image', 'purple'),
    p('entertainment-games', 'games', 'gamepad', 'indigo')
  ] }),
  p('apps', 'apps', 'bell', 'muted-blue', { starter: true, children: [
    p('apps-updates', 'appUpdates', 'sparkles', 'sky'),
    p('apps-developer', 'developer', 'code', 'slate'),
    p('apps-support', 'support', 'life-buoy', 'teal')
  ] }),
  p('files', 'files', 'folder', 'muted-gold'),
  p('ads', 'ads', 'megaphone', 'orange', { starter: true, children: [
    p('ads-promotions', 'promotions', 'sparkles', 'orange'),
    p('ads-deals', 'deals', 'percent', 'amber'),
    p('ads-newsletters', 'newsletters', 'newspaper', 'violet'),
    p('ads-surveys', 'surveys', 'star', 'yellow')
  ] }),
  p('security', 'security', 'shield', 'red', { starter: true, children: [
    p('security-codes', 'codes', 'key', 'muted-red'),
    p('security-logins', 'logins', 'alert-circle', 'maroon'),
    p('security-account', 'accountChanges', 'user', 'coral')
  ] })
]

const LABELS: Preset[] = [
  p('label-reply', 'labelReply', 'reply', 'blue', { set: true, children: [
    p('label-reply-needed', 'needsReply', 'reply', 'blue', { clearOnReply: true }),
    p('label-reply-followup', 'followUp', 'repeat', 'violet', { clearOnReply: true }),
    p('label-reply-waiting', 'waiting', 'hourglass', 'slate')
  ] }),
  p('label-priority', 'labelPriority', 'alert-circle', 'red', { set: true, children: [
    p('label-priority-urgent', 'urgent', 'alert-circle', 'red'),
    p('label-priority-important', 'important', 'star', 'amber'),
    p('label-priority-low', 'lowPriority', 'arrow-down', 'gray', { hideInList: true })
  ] }),
  p('label-todo', 'labelTodo', 'check-circle', 'green', { set: true, children: [
    p('label-todo-pay', 'toPay', 'banknote', 'green'),
    p('label-todo-confirm', 'toConfirm', 'pen', 'indigo', { clearOnReply: true }),
    p('label-todo-schedule', 'toSchedule', 'calendar', 'purple', { clearOnReply: true }),
    p('label-todo-provide', 'toProvide', 'file-text', 'teal', { clearOnReply: true }),
    p('label-todo-review', 'toReview', 'eye', 'cyan')
  ] }),
  p('label-timing', 'labelTiming', 'clock', 'orange', { set: true, children: [
    p('label-timing-deadline', 'deadline', 'clock', 'orange'),
    p('label-timing-appointment', 'appointment', 'calendar-check', 'plum'),
    p('label-timing-expiring', 'expiring', 'hourglass', 'coral')
  ] }),
  p('label-reading', 'labelReading', 'book-open', 'muted-blue', { set: true, children: [
    p('label-reading-fyi', 'fyi', 'info', 'muted-blue'),
    p('label-reading-later', 'readLater', 'book-open', 'mint'),
    p('label-reading-automated', 'automated', 'bot', 'gray', { hideInList: true })
  ] })
]

const build = (t: Translate, preset: Preset): SmartGroup => ({
  id: preset.id,
  name: t(`email.smartGroups.starter.${preset.key}`),
  decision: preset.set ? '' : t(`email.smartGroups.starter.${preset.key}When`),
  threshold: DEFAULT_THRESHOLD,
  rules: [],
  children: (preset.children ?? []).map((child) => build(t, child)),
  icon: preset.icon,
  color: preset.color,
  ...(preset.clearOnReply ? { clearOnReply: true as const } : {}),
  ...(preset.hideInList ? { hideInList: true as const } : {})
})

/** Every ready-made group; names and sorting sentences come from the active catalog. */
export const groupPresets = (t: Translate): SmartGroup[] => GROUPS.map((preset) => build(t, preset))
/** The groups an account without any starts with. */
export const starterGroups = (t: Translate): SmartGroup[] => GROUPS.filter((preset) => preset.starter).map((preset) => build(t, preset))
/** The ready-made label sets, all of which an account starts with. */
export const starterLabels = (t: Translate): SmartGroup[] => LABELS.map((preset) => build(t, preset))

const sameName = (a: SmartGroup, b: SmartGroup): boolean => a.name.trim().toLowerCase() === b.name.trim().toLowerCase()
const flat = (groups: SmartGroup[]): SmartGroup[] => groups.flatMap((group) => [group, ...flat(group.children)])

/** The group a preset already exists as: the same id anywhere, else the same name on the level it belongs to. */
export function existingPreset(groups: SmartGroup[], preset: SmartGroup, parent?: SmartGroup): SmartGroup | undefined {
  return flat(groups).find((group) => group.id === preset.id) ?? (parent ? parent.children : groups).find((group) => sameName(group, preset))
}

/** Adds a preset: the whole group with its missing subgroups, or only the named subgroup (creating its group when needed). */
export function addPreset(groups: SmartGroup[], preset: SmartGroup, childId?: string): SmartGroup[] {
  const wanted = childId ? preset.children.filter((child) => child.id === childId) : preset.children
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
  return !parent || preset.children.some((child) => !existingPreset(groups, child, parent))
}
