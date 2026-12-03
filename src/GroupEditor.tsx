import type { CSSProperties, DragEvent, MouseEvent, ReactElement } from 'react'
import { paletteCssValue } from '@valley/plugin-sdk/palette'
import { React, api } from './runtime'
import { uiText } from './localization'
import { Check, ChevronDown, ChevronRight, Grip, More, Plus, Search, X } from './icons'
import { EmailGroupIcon, EmailIconPicker } from './emailIcons'
import { openEntries, searchEntries } from './GroupTree'
import { addPreset, existingPreset, presetMissing } from './groupCatalog'
import {
  addGroup, canMoveInto, chipRule, DEFAULT_THRESHOLD, descendantIds, findGroupPath, flattenGroups, groupDisplayColor, groupDisplayIcon, moveGroup, moveGroupBeside,
  moveGroupInto, newSmartGroup, nextSmartGroupColor, removeGroup, ruleChip, SMART_GROUP_LIMITS, updateGroup, type LabelSetMode, type SmartGroup, type SmartGroupEntry
} from './smartGroups'

const OPEN_TREE = 24
const sentence = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1)

export type Edit = (change: (groups: SmartGroup[]) => SmartGroup[]) => void

/** Uncontrolled text field with shared Valley control styling so fast typing never drops characters across the bridge. */
function CommitField({ initial, onCommit, placeholder, ariaLabel, autoFocus, maxLength, rows, className = '' }: {
  initial: string
  onCommit: (value: string) => void
  placeholder?: string
  ariaLabel: string
  autoFocus?: boolean
  maxLength?: number
  rows?: number
  className?: string
}): ReactElement {
  const skip = React.useRef(false)
  const commit = (value: string): void => { if (value.trim() !== initial) onCommit(value.trim()) }
  const props = {
    defaultValue: initial, placeholder, 'aria-label': ariaLabel, autoFocus, maxLength, autoComplete: 'off',
    onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (skip.current) { skip.current = false; return }
      commit(event.currentTarget.value)
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && !rows) {
        event.preventDefault()
        skip.current = true
        commit(event.currentTarget.value)
        event.currentTarget.blur()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        event.currentTarget.value = initial
        skip.current = true
        event.currentTarget.blur()
      }
    }
  }
  return rows
    ? <textarea {...props} rows={rows} className={`settings-control email-commit-textarea ${className}`} />
    : <input {...props} type="text" className={`settings-control email-commit-input ${className}`} />
}

const Field = ({ label, hint, className = '', children }: { label: string; hint?: string; className?: string; children: React.ReactNode }): ReactElement => (
  <div className={`email-group-field ${className}`}>
    <span className="email-group-field-label">{label}</span>
    {children}
    {hint && <span className="email-group-field-hint">{hint}</span>}
  </div>
)

function Certainty({ group, name, onCommit }: { group: SmartGroup; name: string; onCommit(value: number): void }): ReactElement {
  const { RangeField } = api.ui.settings
  const [value, setValue] = React.useState(group.threshold)
  React.useEffect(() => setValue(group.threshold), [group.threshold])
  return <RangeField ariaLabel={uiText('email.smartGroups.sureFor', { name })} numberAriaLabel={uiText('email.smartGroups.sureFor', { name })} min={0} max={100} step={1} value={value} showNumberInput
    resetValue={DEFAULT_THRESHOLD} resetAriaLabel={uiText('email.smartGroups.sureReset')} onChange={setValue}
    onCommit={(next) => { const clean = Math.max(0, Math.min(100, Math.round(next))); setValue(clean); if (clean !== group.threshold) onCommit(clean) }} />
}

interface EditorContext {
  labels: boolean
  maxDepth: number
  groups: SmartGroup[]
  /** The account's groups while its labels are edited, for "Never in these groups". */
  mailGroups: SmartGroup[]
  counts: Readonly<Record<string, number>>
  edit: Edit
  resolveContactChip(value: string): Promise<string>
  addChild(parentId: string): void
  remove(group: SmartGroup): void
}

const GroupDetails: React.FC<{ entry: SmartGroupEntry; context: EditorContext; focusName: boolean; close(): void }> = ({ entry, context, focusName, close }) => {
  const { group, depth, parentId } = entry
  const { labels, maxDepth, groups, edit } = context
  const { ColorField, ChipsField, SelectField, Toggle, Button } = api.ui.settings
  const name = group.name || uiText(labels ? 'email.smartGroups.newLabel' : 'email.smartGroups.unnamed')
  const labelSet = labels && group.children.length > 0
  const setMode = labels && parentId ? findGroupPath(groups, parentId)?.at(-1)?.mode : undefined
  const exactlyOne = setMode === 'always' || setMode === 'scale'
  const groupNames = (id: string): string => findGroupPath(context.mailGroups, id)?.map((part) => part.name || '…').join(' / ') ?? ''
  const groupIdFor = (value: string): string => {
    const wanted = value.trim().toLowerCase()
    const entries = flattenGroups(context.mailGroups)
    return (entries.find((item) => item.group.id === value) ?? entries.find((item) => item.path.join(' / ').toLowerCase() === wanted) ?? entries.find((item) => item.group.name.trim().toLowerCase() === wanted))?.group.id ?? value
  }
  const patch = (change: Partial<Omit<SmartGroup, 'id'>>): void => edit((current) => updateGroup(current, group.id, change))
  const parents = flattenGroups(groups).filter((candidate) => candidate.group.id !== group.id && (candidate.group.id === parentId || canMoveInto(groups, group.id, candidate.group.id, maxDepth)))
  return (
    <div className="email-group-details">
      <div className="email-group-identity">
        <EmailIconPicker name={name} icon={groupDisplayIcon(group)} color={groupDisplayColor(group)} onChange={(icon) => patch({ icon })} />
        <CommitField key={`name:${group.id}:${group.name}`} initial={group.name} ariaLabel={uiText(labels ? 'email.smartGroups.labelName' : 'email.smartGroups.name')} placeholder={uiText(labels ? 'email.smartGroups.newLabel' : 'email.smartGroups.unnamed')}
          autoFocus={focusName} maxLength={SMART_GROUP_LIMITS.name} onCommit={(value) => patch({ name: value })} className="email-group-name-input" />
        <span className="email-group-color-slot"><ColorField key={`color:${group.id}`} value={groupDisplayColor(group)} onChange={(color) => patch({ color })} ariaLabel={uiText('email.smartGroups.colorFor', { name })} /></span>
      </div>
      {labelSet ? <Field label={uiText('email.smartGroups.labelSetMode')}>
        <SelectField key={`mode:${group.id}`} ariaLabel={uiText('email.smartGroups.labelSetModeFor', { name })} value={group.mode ?? 'one'} onChange={(value) => patch({ mode: value === 'one' ? undefined : value as LabelSetMode })}
          options={(['one', 'many', 'always', 'scale'] as const).map((value) => ({ value, label: uiText(`email.smartGroups.labelSetMode.${value}`), description: uiText(`email.smartGroups.labelSetMode.${value}Desc`) }))} />
      </Field> : group.fallback ? <p className="email-settings-hint">{uiText('email.smartGroups.fallbackHint')}</p> : <>
        <Field label={uiText('email.smartGroups.when')}>
          <CommitField key={`decision:${group.id}:${group.decision}`} rows={2} initial={group.decision} ariaLabel={uiText('email.smartGroups.whenFor', { name })} placeholder={uiText('email.smartGroups.whenPlaceholder')} maxLength={SMART_GROUP_LIMITS.decision} onCommit={(value) => patch({ decision: value })} />
        </Field>
        <Field label={uiText('email.smartGroups.always')} className="email-group-always-field">
          <ChipsField key={`rules:${group.id}`} style={{ width: '100%' }} ariaLabel={uiText('email.smartGroups.alwaysFor', { name })} placeholder={uiText('email.smartGroups.alwaysPlaceholder')} commitOn={['enter', 'comma', 'blur']}
            items={group.rules.map(ruleChip)} normalize={context.resolveContactChip}
            validate={(value) => chipRule(value) ? true : uiText('email.smartGroups.unknownSender', { value })}
            renderChip={(item) => { const parsed = chipRule(item); return parsed?.kind === 'contact' ? parsed.label : parsed?.kind === 'contactGroup' ? uiText('email.smartGroups.contactGroup', { name: parsed.value }) : item }}
            onChange={(items) => patch({ rules: items.map(chipRule).filter((item): item is NonNullable<typeof item> => Boolean(item)).slice(0, SMART_GROUP_LIMITS.rules) })} />
        </Field>
      </>}
      <div className="email-group-field-row">
        {!labelSet && !group.fallback && !exactlyOne && <Field label={uiText('email.smartGroups.sureLabel')} hint={uiText('email.smartGroups.sureHint')} className="email-group-sure-field">
          <Certainty key={`sure:${group.id}`} group={group} name={name} onCommit={(threshold) => patch({ threshold })} />
        </Field>}
        {(parents.length > 0 || parentId !== null) && <Field label={uiText('email.smartGroups.inside')} className="email-group-inside-field">
          <SelectField key={`inside:${group.id}`} ariaLabel={uiText('email.smartGroups.insideFor', { name })} value={parentId ?? ''} onChange={(value) => edit((current) => moveGroupInto(current, group.id, value || null, maxDepth))}
            options={[{ value: '', label: uiText('email.smartGroups.topLevel') }, ...parents.map((candidate) => ({ value: candidate.group.id, label: candidate.path.map((part) => part || '…').join(' / '), color: groupDisplayColor(candidate.group) }))]} />
        </Field>}
      </div>
      {labels && !labelSet && <>
        <div className="email-group-toggle"><span>{uiText('email.smartGroups.clearOnReply')}</span>
          <Toggle key={`reply:${group.id}`} label={uiText('email.smartGroups.clearOnReply')} checked={group.clearOnReply === true} onChange={(on) => patch({ clearOnReply: on ? true : undefined })} /></div>
        <div className="email-group-toggle"><span>{uiText('email.smartGroups.showInList')}</span>
          <Toggle key={`list:${group.id}`} label={uiText('email.smartGroups.showInList')} checked={!group.hideInList} onChange={(on) => patch({ hideInList: on ? undefined : true })} /></div>
        <div className="email-group-toggle"><span>{uiText('email.smartGroups.skipAutomatic')}</span>
          <Toggle key={`automatic:${group.id}`} label={uiText('email.smartGroups.skipAutomatic')} checked={group.skipAutomatic === true} onChange={(on) => patch({ skipAutomatic: on ? true : undefined })} /></div>
        {context.mailGroups.length > 0 && <Field label={uiText('email.smartGroups.skipGroups')}>
          <ChipsField key={`skip:${group.id}`} style={{ width: '100%' }} ariaLabel={uiText('email.smartGroups.skipGroupsFor', { name })} placeholder={uiText('email.smartGroups.skipGroupsPlaceholder')} commitOn={['enter', 'comma', 'blur']}
            items={group.skipGroups ?? []} normalize={groupIdFor} validate={(value) => groupNames(groupIdFor(value)) ? true : uiText('email.smartGroups.unknownGroup', { value })}
            renderChip={(item) => groupNames(groupIdFor(item)) || '…'} onChange={(items) => { const ids = [...new Set(items.map(groupIdFor).filter(groupNames))]; patch({ skipGroups: ids.length ? ids : undefined }) }} />
        </Field>}
      </>}
      <div className="email-group-foot">
        <Button size="small" variant="ghost" onClick={() => context.remove(group)}>{uiText('email.smartGroups.remove')}</Button>
        <span className="email-group-foot-space" />
        {depth < maxDepth - 1 && <Button size="small" onClick={() => context.addChild(group.id)}>{uiText(labels ? 'email.smartGroups.addLabel' : 'email.smartGroups.addSubgroup')}</Button>}
        <Button size="small" variant="primary" onClick={close}>{uiText('email.smartGroups.done')}</Button>
      </div>
    </div>
  )
}

/** Ready-made groups as cards: a whole group with its subgroups, or one subgroup at a time. */
const PresetGallery: React.FC<{ presets: SmartGroup[]; groups: SmartGroup[]; edit: Edit; close(): void }> = ({ presets, groups, edit, close }) => {
  const { Button } = api.ui.settings
  const anyMissing = presets.some((preset) => presetMissing(groups, preset))
  return (
    <div className="email-presets" role="group" aria-label={uiText('email.smartGroups.addPresetTitle')}>
      <div className="email-presets-head">
        <strong>{uiText('email.smartGroups.addPresetTitle')}</strong>
        <Button size="small" disabled={!anyMissing} onClick={() => edit((current) => presets.reduce((list, preset) => addPreset(list, preset), current))}>{uiText('email.smartGroups.presetAddAll')}</Button>
        <button type="button" className="email-group-action" aria-label={uiText('email.smartGroups.done')} title={uiText('email.smartGroups.done')} onClick={close}><X /></button>
      </div>
      <div className="email-presets-grid">
        {presets.map((preset) => {
          const existing = existingPreset(groups, preset)
          const missing = preset.children.filter((child) => !existing || !existingPreset(groups, child, existing))
          const complete = Boolean(existing) && !missing.length
          const add = !existing ? uiText('email.smartGroups.presetAdd', { name: preset.name }) : uiText('email.smartGroups.presetAddMissing', { count: missing.length })
          return (
            <section key={preset.id} className={`email-preset${complete ? ' complete' : ''}`} style={{ '--email-group-color': paletteCssValue(groupDisplayColor(preset)) } as CSSProperties}>
              <header>
                <span className="email-group-tile"><EmailGroupIcon icon={groupDisplayIcon(preset)} /></span>
                <strong title={preset.decision || undefined}>{preset.name}</strong>
                {complete ? <span className="email-preset-done"><Check />{uiText('email.smartGroups.presetAdded')}</span>
                  : <button type="button" className="email-preset-add" aria-label={existing ? `${preset.name}: ${add}` : add} title={add} onClick={() => edit((current) => addPreset(current, preset))}><Plus />{existing && <span>{missing.length}</span>}</button>}
              </header>
              {preset.children.length > 0 && <div className="email-preset-children">
                {preset.children.map((child) => {
                  const there = !missing.includes(child)
                  return <button key={child.id} type="button" className="email-preset-child" disabled={there} title={child.decision} aria-label={there ? child.name : uiText('email.smartGroups.presetAdd', { name: child.name })}
                    style={{ '--email-group-color': paletteCssValue(groupDisplayColor(child)) } as CSSProperties} onClick={() => edit((current) => addPreset(current, preset, child.id))}>
                    <EmailGroupIcon icon={groupDisplayIcon(child)} /><span>{child.name}</span>{there ? <Check /> : <Plus />}
                  </button>
                })}
              </div>}
            </section>
          )
        })}
      </div>
    </div>
  )
}

/** The editable tree of one account's groups or labels: fold, search, drag to reorder or nest, and one open editor at a time. */
export const GroupEditor: React.FC<{
  kind: 'groups' | 'labels'
  groups: SmartGroup[]
  counts: Readonly<Record<string, number>>
  presets: SmartGroup[]
  treeLabel: string
  edit: Edit
  resolveContactChip(value: string): Promise<string>
  mailGroups?: SmartGroup[]
}> = ({ kind, groups, counts, presets, treeLabel, edit, resolveContactChip, mailGroups = [] }) => {
  const labels = kind === 'labels'
  const maxDepth = labels ? SMART_GROUP_LIMITS.labelDepth : SMART_GROUP_LIMITS.depth
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [focusNameId, setFocusNameId] = React.useState<string | null>(null)
  // Until something is folded by hand, a long tree shows only its groups and a short one everything.
  const [folds, setClosed] = React.useState<ReadonlySet<string> | null>(null)
  const [query, setQuery] = React.useState('')
  const [gallery, setGallery] = React.useState(false)
  const [nestId, setNestId] = React.useState<string | null>(null)
  const { Button, useReorderDrag } = api.ui.settings
  const all = React.useMemo(() => flattenGroups(groups), [groups])
  const closed = React.useMemo<ReadonlySet<string>>(() => folds ?? new Set(all.length > OPEN_TREE ? all.filter((entry) => entry.group.children.length).map((entry) => entry.group.id) : []), [folds, all])
  const searching = query.trim().length > 0
  const entries = searching ? searchEntries(groups, query) : openEntries(all, closed)
  const childCount = all.length - groups.length
  const foldable = groups.filter((group) => group.children.length > 0)
  const allClosed = foldable.length > 0 && foldable.every((group) => closed.has(group.id))
  const displayName = (group: SmartGroup): string => group.name || uiText(labels ? 'email.smartGroups.newLabel' : 'email.smartGroups.unnamed')

  const fold = (id: string, close: boolean): void => setClosed(() => {
    const next = new Set(closed)
    if (close) next.add(id); else next.delete(id)
    return next
  })
  const toggle = (id: string): void => { setFocusNameId(null); setOpenId((current) => current === id ? null : id) }
  const addTo = (parentId: string | null): void => {
    const group = newSmartGroup('', { color: nextSmartGroupColor(groups) })
    edit((current) => addGroup(current, parentId, group))
    setQuery('')
    if (parentId) fold(parentId, false)
    setFocusNameId(group.id)
    setOpenId(group.id)
  }
  const remove = async (group: SmartGroup): Promise<void> => {
    const children = descendantIds(group).length - 1
    const message = labels ? children ? uiText('email.smartGroups.removeLabelsMessage', { count: children }) : uiText('email.smartGroups.removeLabelMessage')
      : children ? uiText('email.smartGroups.removeMessageChildren', { count: children }) : uiText('email.smartGroups.removeMessage')
    const choice = await api.ui.confirm({ title: uiText('email.smartGroups.removeTitle', { name: displayName(group) }), message, actions: [
      { label: uiText('auto.77dfd2135f4d'), value: 'cancel', variant: 'ghost' },
      { label: uiText('email.smartGroups.remove'), value: 'remove', variant: 'danger' }
    ] })
    if (choice !== 'remove') return
    setOpenId((current) => current && descendantIds(group).includes(current) ? null : current)
    edit((current) => removeGroup(current, group.id))
  }
  const context: EditorContext = { labels, maxDepth, groups, mailGroups, counts, edit, resolveContactChip, addChild: addTo, remove: (group) => { void remove(group) } }

  const reorder = useReorderDrag<SmartGroupEntry>({
    items: entries,
    indicatorOnly: true,
    isDisabled: searching,
    getId: (entry) => entry.group.id,
    getLabel: (entry) => entry.path.map((part) => part || '…').join(' / '),
    onReorder: (_next, move) => {
      if (move.source === 'keyboard') { edit((current) => moveGroup(current, move.activeId, move.position === 'before' ? -1 : 1)); return }
      const over = entries.find((entry) => entry.group.id === move.overId)
      // Right below an open group with subgroups is the first place inside it.
      const first = move.position === 'after' && over && !closed.has(over.group.id) ? over.group.children.find((child) => child.id !== move.activeId) : undefined
      edit((current) => first ? moveGroupBeside(current, move.activeId, first.id, 'before', maxDepth) : moveGroupBeside(current, move.activeId, move.overId, move.position, maxDepth))
    }
  })
  // Over the right half of a row's middle the dragged group goes inside that row instead of beside it.
  const nests = (event: DragEvent<HTMLElement>, entry: SmartGroupEntry): boolean => {
    if (!reorder.activeId || reorder.activeId === entry.group.id || !canMoveInto(groups, reorder.activeId, entry.group.id, maxDepth) || findGroupPath(groups, reorder.activeId)?.at(-2)?.id === entry.group.id) return false
    const box = event.currentTarget.getBoundingClientRect()
    return event.clientX > box.left + box.width * 0.4 && event.clientY > box.top + box.height * 0.25 && event.clientY < box.bottom - box.height * 0.15
  }
  const dropProps = (entry: SmartGroupEntry): ReturnType<typeof reorder.getItemProps> => {
    const props = reorder.getItemProps(entry)
    const { onDragOver, onDrop } = props
    if (!onDrop || !onDragOver) return props
    return {
      ...props,
      onDragOver: (event) => { onDragOver(event); if (reorder.activeId) setNestId(nests(event, entry) ? entry.group.id : null) },
      onDrop: (event) => {
        setNestId(null)
        if (!nests(event, entry)) { onDrop(event); return }
        event.preventDefault()
        const dragged = reorder.activeId!
        reorder.cancel()
        fold(entry.group.id, false)
        edit((current) => moveGroupInto(current, dragged, entry.group.id, maxDepth))
      }
    }
  }
  React.useEffect(() => { if (!reorder.activeId) setNestId(null) }, [reorder.activeId])

  const openMenu = (entry: SmartGroupEntry, target: { x: number; y: number } | { anchor: HTMLElement }): void => {
    const { group, depth, parentId } = entry
    const siblings = parentId === null ? groups : findGroupPath(groups, parentId)!.at(-1)!.children
    const index = siblings.findIndex((item) => item.id === group.id)
    const targets = all.filter((candidate) => candidate.group.id !== parentId && candidate.group.id !== group.id && canMoveInto(groups, group.id, candidate.group.id, maxDepth))
    void api.ui.openMenu([
      { id: 'edit', label: uiText('email.smartGroups.edit') },
      ...(depth < maxDepth - 1 ? [{ id: 'add', label: uiText(labels ? 'email.smartGroups.addLabel' : 'email.smartGroups.addSubgroup') }] : []),
      { type: 'separator' as const },
      ...(index > 0 ? [{ id: 'up', label: uiText('email.smartGroups.moveUp') }] : []),
      ...(index < siblings.length - 1 ? [{ id: 'down', label: uiText('email.smartGroups.moveDown') }] : []),
      ...(parentId !== null || targets.length ? [{ id: 'into', label: uiText('email.smartGroups.moveInto'), submenu: [
        ...(parentId !== null ? [{ id: 'into:', label: uiText('email.smartGroups.topLevel') }] : []),
        ...targets.map((candidate) => ({ id: `into:${candidate.group.id}`, label: candidate.path.map((part) => part || '…').join(' / ') }))
      ] }] : []),
      { type: 'separator' as const },
      { id: 'remove', label: uiText('email.smartGroups.remove'), danger: true }
    ], target).then((choice) => {
      if (choice === 'edit') { setFocusNameId(null); setOpenId(group.id) }
      else if (choice === 'add') addTo(group.id)
      else if (choice === 'up') edit((current) => moveGroup(current, group.id, -1))
      else if (choice === 'down') edit((current) => moveGroup(current, group.id, 1))
      else if (choice === 'remove') void remove(group)
      else if (choice?.startsWith('into:')) edit((current) => moveGroupInto(current, group.id, choice.slice(5) || null, maxDepth))
    })
  }

  return (
    <div className="email-group-editor">
      <div className="email-group-bar">
        <label className="email-tree-search"><Search /><input value={query} placeholder={uiText(labels ? 'email.smartGroups.searchLabels' : 'email.smartGroups.search')} aria-label={uiText(labels ? 'email.smartGroups.searchLabels' : 'email.smartGroups.search')} onChange={(event) => setQuery(event.target.value)} /></label>
        {foldable.length > 0 && <Button size="small" variant="ghost" disabled={searching} onClick={() => setClosed(allClosed ? new Set() : new Set(all.filter((entry) => entry.group.children.length).map((entry) => entry.group.id)))}>{uiText(allClosed ? 'email.smartGroups.expandAll' : 'email.smartGroups.collapseAll')}</Button>}
        <Button size="small" aria-expanded={gallery} onClick={() => setGallery((shown) => !shown)}>{uiText('email.smartGroups.presets')}</Button>
        {groups.length < SMART_GROUP_LIMITS.siblings && <Button size="small" variant="primary" onClick={() => addTo(null)}>{uiText(labels ? 'email.smartGroups.addLabel' : 'email.smartGroups.addGroup')}</Button>}
      </div>
      {gallery && <PresetGallery presets={presets} groups={groups} edit={edit} close={() => setGallery(false)} />}
      {groups.length === 0 ? <p className="email-settings-hint">{uiText(labels ? 'email.smartGroups.labelsEmpty' : 'email.smartGroups.empty')}</p> : (
        <ul className="email-group-list" aria-label={treeLabel}>
          {entries.map((entry) => {
            const { group, depth, parentId } = entry
            const open = openId === group.id, parent = group.children.length > 0, isClosed = !searching && closed.has(group.id)
            const name = displayName(group), count = counts[group.id] ?? 0
            const { className: handleClass = '', ...handle } = reorder.getHandleProps(entry)
            const drop = dropProps(entry)
            const summary = group.fallback ? uiText('email.smartGroups.fallbackHint') : parent && (labels || isClosed || !group.decision) ? group.children.map((child) => displayName(child)).join(', ') : sentence(group.decision)
            const style = { '--email-depth': depth, '--email-group-color': paletteCssValue(groupDisplayColor(group)) } as CSSProperties
            return (
              <li key={group.id} className={`email-group-item${open ? ' open' : ''}`} data-depth={depth} data-parent={parentId ?? undefined} style={style}>
                <div className={`email-group-row${nestId === group.id ? ' nest' : ''}`} {...drop} data-drop-position={nestId === group.id ? undefined : drop['data-drop-position']}
                  onContextMenu={(event: MouseEvent) => { event.preventDefault(); openMenu(entry, { x: event.clientX, y: event.clientY }) }}>
                  <button {...handle} className={`${handleClass} email-group-grip`}><Grip /></button>
                  {parent
                    ? <button type="button" className="email-tree-fold" disabled={searching} aria-expanded={!isClosed} aria-label={uiText(isClosed ? 'email.smartGroups.showChildren' : 'email.smartGroups.hideChildren', { name })} onClick={() => fold(group.id, !isClosed)}>{isClosed ? <ChevronRight /> : <ChevronDown />}</button>
                    : <span className="email-tree-fold" aria-hidden="true" />}
                  <button type="button" className="email-group-main" aria-expanded={open} aria-label={uiText('email.smartGroups.editGroup', { name })} onClick={() => toggle(group.id)}>
                    <span className="email-group-tile"><EmailGroupIcon icon={groupDisplayIcon(group)} /></span>
                    <span className="email-group-copy"><span className="email-group-title">{name}</span>{!open && summary && <span className="email-group-summary">{summary}</span>}</span>
                  </button>
                  {group.rules.length > 0 && <span className="email-group-note">{uiText(group.rules.length === 1 ? 'email.smartGroups.sendersOne' : 'email.smartGroups.sendersCount', { count: group.rules.length })}</span>}
                  {count > 0 && <span className="email-group-count" title={uiText('email.smartGroups.messagesInGroup', { count })}>{count}</span>}
                  <span className="email-group-actions">
                    {depth < maxDepth - 1 && <button type="button" className="email-group-action" aria-label={uiText(labels ? 'email.smartGroups.addLabelTo' : 'email.smartGroups.addSubgroupTo', { name })} title={uiText(labels ? 'email.smartGroups.addLabel' : 'email.smartGroups.addSubgroup')} onClick={() => addTo(group.id)}><Plus /></button>}
                    <button type="button" className="email-group-action" aria-haspopup="menu" aria-label={uiText('email.smartGroups.moreFor', { name })} title={uiText('email.smartGroups.more')} onClick={(event) => openMenu(entry, { anchor: event.currentTarget })}><More /></button>
                  </span>
                </div>
                {open && <GroupDetails key={group.id} entry={entry} context={context} focusName={focusNameId === group.id} close={() => setOpenId(null)} />}
              </li>
            )
          })}
          {!entries.length && <li className="email-settings-hint email-tree-none">{uiText('email.smartGroups.noMatch')}</li>}
        </ul>
      )}
      {reorder.liveRegion}
      <p className="email-settings-hint email-group-totals">{labels ? uiText('email.smartGroups.summaryLabels', { labels: groups.reduce((sum, group) => sum + (group.children.length || 1), 0), sets: groups.length })
        : childCount > 0 ? uiText('email.smartGroups.summaryWithSubgroups', { groups: groups.length, subgroups: childCount }) : uiText('email.smartGroups.summaryCount', { groups: groups.length })}</p>
    </div>
  )
}
