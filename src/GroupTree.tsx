import type { CSSProperties, KeyboardEvent, ReactElement } from 'react'
import { paletteCssValue } from '@valley/plugin-sdk/palette'
import { React } from './runtime'
import { uiText } from './localization'
import { Check, ChevronDown, ChevronRight, Search } from './icons'
import { EmailGroupIcon } from './emailIcons'
import { flattenGroups, groupDisplayColor, groupDisplayIcon, type SmartGroup, type SmartGroupEntry } from './smartGroups'

const FULL_TREE = 12
const SEARCH_FROM = 10

/** The entries a search keeps: every match with the groups above and below it. */
export function searchEntries(groups: SmartGroup[], query: string): SmartGroupEntry[] {
  const entries = flattenGroups(groups), wanted = query.trim().toLowerCase()
  if (!wanted) return entries
  const hit = (group: SmartGroup): boolean => group.name.toLowerCase().includes(wanted) || group.decision.toLowerCase().includes(wanted)
  const inside = (group: SmartGroup): boolean => hit(group) || group.children.some(inside)
  const parents = new Map(entries.map((entry) => [entry.group.id, entry]))
  const underHit = (entry: SmartGroupEntry): boolean => {
    for (let parent = entry.parentId ? parents.get(entry.parentId) : undefined; parent; parent = parent.parentId ? parents.get(parent.parentId) : undefined) if (hit(parent.group)) return true
    return false
  }
  return entries.filter((entry) => inside(entry.group) || underHit(entry))
}

/** Leaves out everything below a closed group. */
export function openEntries(entries: SmartGroupEntry[], closed: ReadonlySet<string>): SmartGroupEntry[] {
  const hidden = new Set<string>()
  return entries.filter((entry) => {
    if (entry.parentId !== null && (hidden.has(entry.parentId) || closed.has(entry.parentId))) { hidden.add(entry.group.id); return false }
    return true
  })
}

// Which groups are folded, per list, while the plugin runs: reopening a menu shows the tree as it was left.
const folded = new Map<string, Set<string>>()

/** A group tree to pick from: folding rows with their own icon and colour, counts, and a search field once the tree is long. */
export function GroupTree({ id, groups, role, selected, counts, hideEmpty = false, disabled, label, onPick }: {
  id: string
  groups: SmartGroup[]
  role: 'menuitemradio' | 'menuitemcheckbox'
  selected: readonly string[]
  counts?: Readonly<Record<string, number>>
  /** In a long tree, keep groups without mail behind one row. */
  hideEmpty?: boolean
  disabled?: (id: string) => boolean
  label: string
  onPick(id: string): void
}): ReactElement {
  const all = React.useMemo(() => flattenGroups(groups), [groups])
  const [query, setQuery] = React.useState('')
  const [closed, setClosed] = React.useState<ReadonlySet<string>>(() => {
    const saved = folded.get(id)
    if (saved) return saved
    if (all.length <= FULL_TREE) return new Set<string>()
    const open = new Set(all.filter((entry) => selected.includes(entry.group.id) || entry.group.children.some((child) => selected.includes(child.id))).map((entry) => entry.group.id))
    return new Set(all.filter((entry) => entry.group.children.length && !open.has(entry.group.id)).map((entry) => entry.group.id))
  })
  const fold = (groupId: string, close: boolean): void => setClosed((current) => {
    const next = new Set(current)
    if (close) next.add(groupId); else next.delete(groupId)
    folded.set(id, next)
    return next
  })
  const [showEmpty, setShowEmpty] = React.useState(false)
  const searching = query.trim().length > 0
  const isEmpty = (group: SmartGroup): boolean => !counts?.[group.id] && !selected.includes(group.id) && !group.children.some((child) => !isEmpty(child))
  const trims = hideEmpty && counts !== undefined && all.length > FULL_TREE
  const visible = searching ? searchEntries(groups, query) : openEntries(all, closed)
  const entries = trims && !searching && !showEmpty ? visible.filter((entry) => !isEmpty(entry.group)) : visible
  const emptyCount = trims && !searching ? groups.filter(isEmpty).length : 0
  const keys = (event: KeyboardEvent, entry: SmartGroupEntry): void => {
    if (searching || !entry.group.children.length || event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    fold(entry.group.id, event.key === 'ArrowLeft')
  }
  return (
    <div className="email-tree" role="group" aria-label={label}>
      {all.length > SEARCH_FROM && (
        <label className="email-tree-search"><Search /><input value={query} placeholder={uiText('email.smartGroups.search')} aria-label={uiText('email.smartGroups.search')} onChange={(event) => setQuery(event.target.value)} /></label>
      )}
      {entries.map((entry) => {
        const { group, depth } = entry
        const parent = group.children.length > 0, isClosed = !searching && closed.has(group.id), active = selected.includes(group.id)
        const name = group.name || '…', count = counts?.[group.id] ?? 0
        const style = { '--email-depth': depth, '--email-group-color': paletteCssValue(groupDisplayColor(group)) } as CSSProperties
        return (
          <div key={group.id} className={`email-tree-row${active ? ' selected' : ''}${counts && !count ? ' empty' : ''}`} style={style}>
            {parent
              ? <button type="button" className="email-tree-fold" data-fold tabIndex={-1} disabled={searching} aria-expanded={!isClosed} aria-label={uiText(isClosed ? 'email.smartGroups.showChildren' : 'email.smartGroups.hideChildren', { name })} onClick={() => fold(group.id, !isClosed)}>{isClosed ? <ChevronRight /> : <ChevronDown />}</button>
              : <span className="email-tree-fold" aria-hidden="true" />}
            <button type="button" role={role} aria-checked={active} disabled={disabled?.(group.id)} className="email-tree-pick" onKeyDown={(event) => keys(event, entry)} onClick={() => onPick(group.id)}>
                <span className="email-group-tile"><EmailGroupIcon icon={groupDisplayIcon(group)} /></span>
                <span className="email-row-label">{name}</span>
                {counts && <small>{count}</small>}
                {role === 'menuitemcheckbox' && <span className="email-tree-check" aria-hidden="true">{active && <Check />}</span>}
              </button>
          </div>
        )
      })}
      {emptyCount > 0 && <button type="button" className="email-tree-more" aria-expanded={showEmpty} onClick={() => setShowEmpty((shown) => !shown)}>{uiText(showEmpty ? 'email.smartGroups.hideEmpty' : 'email.smartGroups.showEmpty', { count: emptyCount })}</button>}
      {searching && !entries.length && <p className="email-settings-hint email-tree-none">{uiText('email.smartGroups.noMatch')}</p>}
    </div>
  )
}
