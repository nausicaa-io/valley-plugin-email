import type { CSSProperties } from 'react'
import { paletteCssValue } from '@valley/plugin-sdk/palette'
import { React, api } from './runtime'
import { useEmail } from './hooks'
import { uiText } from './localization'
import { Plus, Reload, X } from './icons'
import { EmailGroupIcon } from './emailIcons'
import { GroupTree } from './GroupTree'
import { assignableLabels, findGroupPath, flattenGroups, groupDisplayColor, groupDisplayIcon, groupFilter, MAX_GROUPS_PER_MESSAGE, MAX_LABELS_PER_MESSAGE, normalizeCategoryIds, normalizeLabelIds, senderAddress, SMART_GROUP_LIMITS, updateGroup, type SmartGroup, type SmartGroupsConfig } from './smartGroups'
import type { EmailMessageDetail } from './mailTypes'

const groupKey = (accountId: string, groupId: string): string => `${accountId}\u0000${groupId}`

export function useSmartGroups(): SmartGroupsConfig {
  const { store } = useEmail()
  return React.useSyncExternalStore(store.smartGroups.subscribe, store.smartGroups.get)
}

export const EmailFilterControls: React.FC<{ settings?: boolean }> = ({ settings = false }) => {
  const { store, snap } = useEmail()
  const config = useSmartGroups()
  const selected = snap.selectedAccountIds.length ? snap.selectedAccountIds : snap.accounts.map(account => account.id)
  const groupAccounts = config.enabled ? snap.accounts.filter(account => selected.includes(account.id) && config.accounts[account.id]?.groups.length) : []
  const controls: { key: 'contact' | 'spam'; values: string[] }[] = [
    { key: 'contact', values: ['all', 'known', 'unknown'] },
    { key: 'spam', values: ['default', 'not-spam', 'spam', 'all'] }
  ]
  const { SelectField, Row, Button } = api.ui.settings
  const field = (title: string, control: React.ReactNode) => settings ? <Row key={title} title={title}>{control}</Row> : <div className="email-filter-row" key={title}><span>{title}</span>{control}</div>
  return <div className={`email-filter-controls${settings ? ' in-settings' : ''}`}>
    {controls.map(({ key, values }) => field(uiText(`email.filter.${key}`), <SelectField ariaLabel={uiText(`email.filter.${key}`)} value={snap.filters[key] ?? values[0]} onChange={value => store.setFilters({ ...snap.filters, [key]: value })} options={values.map(value => ({ value, label: uiText(`email.filter.${value}`) }))} />))}
    {field(uiText('email.group'), <SelectField ariaLabel={uiText('email.group')} value={snap.filters.categoryAccountId && snap.filters.categoryId ? groupKey(snap.filters.categoryAccountId, snap.filters.categoryId) : snap.filters.categoryId ?? ''}
      onChange={value => { const [accountId, groupId] = value.split('\u0000'); store.setFilters({ ...snap.filters, ...(groupId ? groupFilter(config, accountId, groupId) : { categoryId: value || undefined, categoryIds: undefined, categoryAccountId: undefined }) }) }}
      options={[{ value: '', label: uiText('email.filter.all') }, { value: 'uncategorized', label: uiText('email.uncategorized') }, ...groupAccounts.flatMap(account => flattenGroups(config.accounts[account.id]?.groups ?? []).map(entry => ({
        value: groupKey(account.id, entry.group.id), label: entry.path.join(' / '), color: groupDisplayColor(entry.group), ...(groupAccounts.length > 1 ? { description: account.address } : {}) })))]} />)}
    <Button className="email-filter-reset" variant="ghost" size="small" onClick={() => store.setFilters({})}>{uiText('email.resetFilters')}</Button>
  </div>
}

const GroupPickerPopover: React.FC<{
  id: string
  groups: SmartGroup[]
  labels: SmartGroup[]
  initialIds: string[]
  initialLabelIds: string[]
  onSave(next: string[]): void
  onSaveLabels(next: string[]): void
  close(): void
}> = ({ id, groups, labels, initialIds, initialLabelIds, onSave, onSaveLabels, close }) => {
  const [selected, setSelected] = React.useState<string[]>(initialIds)
  const [selectedLabels, setSelectedLabels] = React.useState<string[]>(initialLabelIds)
  const toggled = (current: string[], groupId: string, max: number) => current.includes(groupId) ? current.filter((item) => item !== groupId) : current.length < max ? [...current, groupId] : current
  const toggle = (groupId: string) => { const next = toggled(selected, groupId, MAX_GROUPS_PER_MESSAGE); setSelected(next); onSave(next) }
  const toggleLabel = (labelId: string) => { const next = toggled(selectedLabels, labelId, MAX_LABELS_PER_MESSAGE); setSelectedLabels(next); onSaveLabels(next) }
  return (
    <div className="email-group-picker-popover">
      <div className="email-group-picker-list">
        {labels.length > 0 && <>
          <div className="email-popover-label">{uiText('email.smartGroups.labels')}</div>
          {labels.map((entry) => <div key={entry.id} className="email-label-set" role="group" aria-label={entry.name}>
            <span className="email-label-set-name">{entry.children.length > 0 && (entry.name || '…')}</span>
            <div className="email-label-set-chips">{(entry.children.length ? entry.children : [entry]).map((label) => <button key={label.id} type="button" role="menuitemcheckbox" aria-checked={selectedLabels.includes(label.id)} className="email-label-chip"
              style={{ '--email-group-color': paletteCssValue(groupDisplayColor(label)) } as CSSProperties} title={label.decision || undefined} onClick={() => toggleLabel(label.id)}>
              <EmailGroupIcon icon={groupDisplayIcon(label)} /><span>{label.name || '…'}</span>
            </button>)}</div>
          </div>)}
        </>}
        {groups.length > 0 && <>
          <div className="email-popover-label">{uiText('email.smartGroups.groups')}</div>
          <GroupTree id={`pick:${id}`} groups={groups} role="menuitemcheckbox" selected={selected} disabled={(groupId) => !selected.includes(groupId) && selected.length >= MAX_GROUPS_PER_MESSAGE} label={uiText('email.smartGroups.groups')} onPick={toggle} />
        </>}
      </div>
      <div className="email-popover-separator" />
      <div className="email-group-picker-foot">
        <span className="email-group-picker-hint">{groups.length > 0 && uiText('email.smartGroups.maxGroupsHint', { count: MAX_GROUPS_PER_MESSAGE })}</span>
        {(selected.length > 0 || selectedLabels.length > 0) && (
          <button
            type="button"
            className="email-group-picker-clear"
            onClick={() => {
              if (selected.length) { setSelected([]); onSave([]) }
              if (selectedLabels.length) { setSelectedLabels([]); onSaveLabels([]) }
              close()
            }}
          >
            {uiText('email.smartGroups.clearGroups')}
          </button>
        )}
      </div>
    </div>
  )
}

// A rule for a whole domain is offered for company addresses only: at these providers it would catch everybody.
const PERSONAL_DOMAINS = /^(?:(?:gmail|googlemail|outlook|hotmail|live|msn|icloud|yahoo|ymail|aol|proton|protonmail|gmx|zoho|fastmail|posteo)\.[a-z]{2,3}(?:\.[a-z]{2})?|(?:me|mac|mail|qq|163|126)\.com|web\.de|mail\.ru|pm\.me|(?:bluewin|hispeed|sunrise)\.ch)$/

export const MessageOrganization: React.FC<{ message: EmailMessageDetail }> = ({ message }) => {
  const { store } = useEmail()
  const config = useSmartGroups()
  const addRef = React.useRef<HTMLButtonElement>(null)
  const [assignment, setAssignment] = React.useState<{
    categoryIds: string[]
    labelIds: string[]
    manual: boolean
    confidence: number | null
    source: string | null
    bestCategoryId: string | null
    bestConfidence: number | null
    revision: number
  }>({
    categoryIds: normalizeCategoryIds(message.categoryIds, message.categoryId),
    labelIds: normalizeLabelIds(message.labelIds),
    manual: false,
    confidence: null,
    source: null,
    bestCategoryId: null,
    bestConfidence: null,
    revision: 0
  })
  const [error, setError] = React.useState('')
  // Sorting again clears the decision (one revision) and the classifier writes the new one (the next): the button spins until then.
  const [sortingFrom, setSortingFrom] = React.useState<number | null>(null)
  React.useEffect(() => {
    if (sortingFrom === null) return
    if (assignment.revision >= sortingFrom + 2 || (assignment.revision > sortingFrom && assignment.source !== null)) { setSortingFrom(null); return }
    const timer = setTimeout(() => setSortingFrom(null), 60_000)
    return () => clearTimeout(timer)
  }, [sortingFrom, assignment.revision, assignment.source])
  React.useEffect(() => {
    let active = true
    const read = () => {
      void api.data.dataset('assignments').get({ id: message.id }).then((row) => {
        if (!active) return
        setAssignment({
          categoryIds: normalizeCategoryIds(row?.categoryIds, row?.categoryId),
          labelIds: normalizeLabelIds(row?.labelIds),
          manual: row?.manual === true,
          confidence: typeof row?.confidence === 'number' ? row.confidence : null,
          source: typeof row?.source === 'string' ? row.source : null,
          bestCategoryId: typeof row?.bestCategoryId === 'string' ? row.bestCategoryId : null,
          bestConfidence: typeof row?.bestConfidence === 'number' ? row.bestConfidence : null,
          revision: Number(row?.revision ?? 0)
        })
      })
    }
    read()
    const off = api.data.dataset('assignments').subscribe(read)
    return () => { active = false; off() }
  }, [message.id])
  const run = (promise: Promise<void>) => { setError(''); void promise.catch((reason) => setError(String(reason))) }
  const groups = config.enabled ? config.accounts[message.accountId]?.groups ?? [] : []
  const labels = config.enabled && config.labels ? config.accounts[message.accountId]?.labels ?? [] : []
  const assignedLabels = assignableLabels(labels).filter((label) => assignment.labelIds.includes(label.id))
  const assignedLabelIds = assignedLabels.map((label) => label.id)
  const assignedPaths = assignment.categoryIds
    .map((id) => ({ id, path: findGroupPath(groups, id) }))
    .filter((entry): entry is { id: string; path: SmartGroup[] } => Boolean(entry.path?.length))
  const assignedIds = assignedPaths.map((entry) => entry.id)
  const primary = assignedPaths[0]
  const leaf = primary?.path[primary.path.length - 1]
  const known = assignedPaths.length > 0
  const allowMulti = config.multiGroup !== false
  // How the decision was made sits inside the first tag: the classifier's certainty as a percentage, otherwise its origin.
  const percent = assignment.confidence !== null ? Math.round(assignment.confidence * 100) : null
  const basis = !known ? '' : assignment.manual ? uiText('email.smartGroups.byYou') : assignment.source === 'rule' ? uiText('email.smartGroups.byAlways')
    : percent !== null ? uiText('email.smartGroups.sureBasis', { percent }) : ''
  const basisShort = !known || assignment.manual || assignment.source === 'rule' || percent === null ? '' : `${percent}%`
  const sorting = sortingFrom !== null
  const sortAgain = () => { setSortingFrom(assignment.revision); setError(''); void store.resetCategory(message.id).catch((reason) => { setSortingFrom(null); setError(String(reason)) }) }
  // An ungrouped automatic result names its most likely group below the threshold, so the threshold can be tuned.
  const closest = known || assignment.manual || !assignment.bestCategoryId || assignment.bestConfidence === null ? undefined : findGroupPath(groups, assignment.bestCategoryId)
  const hint = closest ? uiText('email.smartGroups.closest', { name: closest.map((group) => group.name).join(' / '), percent: Math.round(assignment.bestConfidence! * 100) }) : ''
  const SelectField = api.ui.settings.SelectField

  const openPicker = () => {
    if (!addRef.current || !groups.length && !labels.length) return
    void api.ui.openPopover(
      ({ close }) => (
        <GroupPickerPopover
          id={message.accountId}
          groups={allowMulti ? groups : []}
          labels={labels}
          initialIds={assignedIds}
          initialLabelIds={assignedLabelIds}
          onSave={(next) => run(store.assignCategories(message.id, next))}
          onSaveLabels={(next) => run(store.assignLabels(message.id, next))}
          close={close}
        />
      ),
      { anchor: addRef.current },
      { width: labels.length ? 420 : 300, ariaLabel: uiText('email.group') }
    )
  }
  const sender = senderAddress(message.from), domain = sender.slice(sender.lastIndexOf('@') + 1)
  // Every chip opens the group's own actions: show its mail, or sort the sender's mail here from now on.
  const openChipMenu = (event: React.MouseEvent<HTMLElement>, group: SmartGroup, label: string, isLabel: boolean, removeChip: () => void) => {
    const anchor = event.currentTarget
    const known = (kind: 'address' | 'domain', value: string) => group.rules.some((rule) => rule.kind === kind && rule.value === value)
    const addRule = (kind: 'address' | 'domain', value: string) => run(store.smartGroups.update((draft) => {
      const entry = draft.accounts[message.accountId]
      if (!entry) return
      const list = isLabel ? entry.labels ?? [] : entry.groups
      const current = findGroupPath(list, group.id)?.at(-1)
      if (!current || current.rules.length >= SMART_GROUP_LIMITS.rules) return
      const next = updateGroup(list, group.id, { rules: [...current.rules, { kind, value }] })
      if (isLabel) entry.labels = next
      else entry.groups = next
    }))
    void api.ui.openMenu([
      { id: 'show', label: uiText('email.smartGroups.showGroup', { name: label }) },
      ...(sender && !known('address', sender) ? [{ id: 'address', label: uiText('email.smartGroups.alwaysFrom', { sender }) }] : []),
      ...(domain && !PERSONAL_DOMAINS.test(domain) && !known('domain', domain) ? [{ id: 'domain', label: uiText('email.smartGroups.alwaysFrom', { sender: `@${domain}` }) }] : []),
      { type: 'separator' as const },
      { id: 'remove', label: uiText('email.smartGroups.remove') }
    ], { anchor }).then((choice) => {
      if (choice === 'show') { if (isLabel) store.setFilters({ ...store.getSnapshot().filters, labelIds: [group.id] }); else void store.selectGroup(message.accountId, group.id) }
      else if (choice === 'address') addRule('address', sender)
      else if (choice === 'domain') addRule('domain', domain)
      else if (choice === 'remove') removeChip()
    })
  }
  const chip = (group: SmartGroup, label: string, isLabel: boolean, title: string, removeChip: () => void, extra?: React.ReactNode) => (
    <span key={group.id} className={`email-org-chip${isLabel ? ' label' : ''}`} style={{ '--email-tag-color': paletteCssValue(groupDisplayColor(group)) } as CSSProperties} title={title}>
      <button type="button" className="email-org-chip-main" aria-haspopup="menu" aria-label={uiText('email.smartGroups.tagMenu', { name: label })} onClick={(event) => openChipMenu(event, group, label, isLabel, removeChip)}>
        <EmailGroupIcon icon={groupDisplayIcon(group)} className="email-org-icon" />
        <span className="email-org-chip-label">{label}</span>
        {extra}
      </button>
      <button type="button" className="email-org-chip-remove" aria-label={uiText('email.smartGroups.removeFromGroup', { name: label })} onClick={removeChip}><X /></button>
    </span>
  )

  return <div className="email-message-organization">
    {allowMulti && assignedPaths.map(({ id, path }, index) => {
      const label = path.map((group) => group.name || '…').join(' / ')
      return chip(path[path.length - 1], label, false, index === 0 && basis ? `${label} · ${basis}` : label, () => run(store.assignCategories(message.id, assignedIds.filter((existing) => existing !== id))),
        index === 0 && basisShort ? <span className="email-org-chip-basis" aria-label={basis}>{basisShort}</span> : undefined)
    })}
    {groups.length > 0 && !allowMulti && (
      <>
        {leaf && <EmailGroupIcon icon={groupDisplayIcon(leaf)} color={groupDisplayColor(leaf)} className="email-org-icon" />}
        <div className="email-category-picker">
          <SelectField
            ariaLabel={uiText('email.group')}
            value={primary?.id ?? ''}
            onChange={(value) => run(store.assignCategory(message.id, value || null))}
            options={[{ value: '', label: uiText('email.uncategorized') }, ...flattenGroups(groups).map((entry) => ({ value: entry.group.id, label: entry.path.join(' / '), color: groupDisplayColor(entry.group) }))]}
          />
        </div>
      </>
    )}
    {assignedLabels.map((label) => chip(label, label.name || '…', true, label.name, () => run(store.assignLabels(message.id, assignedLabelIds.filter((existing) => existing !== label.id)))))}
    {(labels.length > 0 || allowMulti && groups.length > 0) && <button ref={addRef} type="button" className="email-org-add" aria-label={uiText(!labels.length ? 'email.smartGroups.addGroupToMessage' : groups.length && allowMulti ? 'email.smartGroups.addGroupOrLabel' : 'email.smartGroups.addLabel')} onClick={openPicker}>
      <Plus /><span>{uiText(!labels.length ? 'email.smartGroups.addGroupToMessage' : groups.length && allowMulti ? 'email.smartGroups.addGroupOrLabel' : 'email.smartGroups.addLabel')}</span>
    </button>}
    {!allowMulti && basis && <span className="email-category-basis">{basis}</span>}
    {allowMulti && known && !basisShort && basis && <span className="email-category-basis">{basis}</span>}
    {hint && <span className="email-category-basis">{hint}</span>}
    {(groups.length > 0 || labels.length > 0) && <button type="button" className="email-org-sort" aria-busy={sorting} disabled={sorting}
      title={uiText(assignment.manual ? 'email.resetAutomatic' : 'email.smartGroups.sortAgainHint')}
      onClick={sortAgain}><Reload /><span>{uiText(sorting ? 'email.smartGroups.sorting' : 'email.smartGroups.sortAgain')}</span></button>}
    {error && <span role="alert">{error}</span>}
  </div>
}

export const ClassificationStatus: React.FC = () => {
  const { store, snap } = useEmail()
  const status = snap.classification
  if (!status.pending && !status.failed && !status.paused && !status.error) return null
  return <div className="email-classification-status" role="status">
    <span>{status.paused === 'unavailable' ? uiText('email.classifierUnavailable') : status.paused === 'rate-limited' ? uiText('email.classificationThrottled') : status.error || uiText('email.classificationProgress', { pending: status.pending, completed: status.completed, failed: status.failed })}</span>
    {status.paused && <button onClick={store.retryClassification}>{uiText('email.retry')}</button>}
    {status.pending > 0 && <button onClick={() => { void store.cancelClassification() }}>{uiText('email.cancelClassification')}</button>}
  </div>
}
