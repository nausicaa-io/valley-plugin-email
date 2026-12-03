import { CONTACTS_DIRECTORY_V1, type ContactDirectoryEntry } from '@valley/plugin-sdk'
import type { AiConnectionStatus, AiModelInfo, AiModelRef } from '@valley/plugin-sdk/ai'
import { React, api } from './runtime'
import { useEmail } from './hooks'
import { uiText } from './localization'
import { EMAIL_ICON_FOLDER, useEmailIcons } from './emailIcons'
import { ClassificationStatus } from './Organization'
import { GroupEditor, type Edit } from './GroupEditor'
import { groupPresets, starterLabels, usesOlderSet } from './groupCatalog'
import { chipRule, countGroupedMessages, countLabelledMessages, ruleChip, type SmartGroupsConfig } from './smartGroups'

const DailyLimit: React.FC<{ value: number; save(value: number): void }> = ({ value, save }) => {
  const [draft, setDraft] = React.useState<number | null>(value)
  React.useEffect(() => setDraft(value), [value])
  const { NumberField } = api.ui.settings
  return <NumberField ariaLabel={uiText('email.dailyAllowance')} min={0} max={10000} step={1} value={draft} onChange={setDraft}
    onCommit={next => { const clamped = Math.max(0, Math.min(10000, Math.round(next ?? value))); setDraft(clamped); if (clamped !== value) save(clamped) }} />
}

const modelValue = (ref: Pick<AiModelRef, 'provider' | 'connectionId'> | null | undefined): string => ref ? `${ref.connectionId ?? ''}\u0000${ref.provider}` : ''

const SortExistingSection: React.FC<{ accountId: string; accountCount: number; ready: boolean; anyReady: boolean; groupedCount: number; totalCount: number }> = ({
  accountId, accountCount, ready, anyReady, groupedCount, totalCount
}) => {
  const { store, snap } = useEmail()
  const [selection, setSelection] = React.useState<string[] | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [notice, setNotice] = React.useState('')
  const [error, setError] = React.useState('')
  const { Section, Button } = api.ui.settings

  const runSort = async (work: () => Promise<number>, emptyKey: string): Promise<void> => {
    setBusy(true); setError(''); setNotice('')
    try {
      const count = await work()
      setNotice(count > 0 ? uiText('email.smartGroups.queuedCount', { count }) : uiText(emptyKey))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={uiText('email.classifyExisting')}>
      <div className="email-sort-existing-header">
        <p className="email-settings-hint">
          {uiText('email.selectExisting')}
          {totalCount > 0 && ` ${uiText('email.smartGroups.groupedProgress', { grouped: groupedCount, total: totalCount })}`}
        </p>
        <div className="email-sort-existing-actions">
          <Button variant="primary" size="small" disabled={!anyReady || busy} onClick={() => { void runSort(() => store.classifyAllAccounts('reclassify'), 'email.smartGroups.nothingToRegroup') }}>
            {uiText('email.smartGroups.regroupEverything')}
          </Button>
          {accountCount > 1 && (
            <Button size="small" disabled={!ready || busy} onClick={() => { void runSort(() => store.classifyAccount(accountId, 'reclassify'), 'email.smartGroups.nothingToRegroup') }}>
              {uiText('email.smartGroups.regroupAccount')}
            </Button>
          )}
          <Button size="small" disabled={!ready || busy} onClick={() => { void runSort(() => store.classifyAccount(accountId, 'inbox-ungrouped'), 'email.smartGroups.nothingToSort') }}>
            {uiText('email.smartGroups.sortInbox')}
          </Button>
          <Button variant="ghost" size="small" disabled={!ready || busy} onClick={() => setSelection(selection ? null : [])}>
            {uiText('email.smartGroups.pickMessages')}
          </Button>
        </div>
      </div>
      {notice && <p className="email-settings-hint email-sort-notice" role="status">{notice}</p>}
      {selection && (
        <div className="email-classification-selection">
          <div className="email-classification-selection-bar">
            <Button size="small" onClick={() => setSelection(snap.messages.slice(0, 2000).map(message => message.id))}>{uiText('email.selectLoaded')}</Button>
            {snap.cursor && snap.messages.length < 2000 && <Button size="small" onClick={() => { void store.loadMore() }}>{uiText('email.loadMoreSelection')}</Button>}
          </div>
          <div className="email-classification-selection-list">
            {snap.messages.length === 0 ? <span className="email-settings-hint">{uiText('auto.34e618e62f74')}</span>
              : snap.messages.slice(0, 2000).map(message => (
                <label key={message.id}>
                  <input type="checkbox" checked={selection.includes(message.id)} onChange={event => setSelection(current => event.target.checked ? [...current!, message.id] : current!.filter(id => id !== message.id))} />
                  <span>{message.subject || uiText('email.noSubject')}</span>
                </label>
              ))}
          </div>
          <div className="email-organization-actions">
            <Button variant="primary" size="small" disabled={!selection.length} onClick={() => { const ids = selection; setSelection(null); void store.classifyExisting(ids).catch(reason => setError(String(reason))) }}>
              {uiText('email.classifySelected', { count: selection.length })}
            </Button>
            <Button size="small" onClick={() => setSelection(null)}>{uiText('email.cancelClassification')}</Button>
          </div>
        </div>
      )}
      <ClassificationStatus />
      {error && <p className="email-error" role="alert">{error}</p>}
    </Section>
  )
}

export const SmartGroupsSettings: React.FC = () => {
  useEmailIcons()
  const { store, snap } = useEmail()
  const config = React.useSyncExternalStore(store.smartGroups.subscribe, store.smartGroups.get)
  const vcfSnap = React.useSyncExternalStore(store.vcfContacts.subscribe, store.vcfContacts.getSnapshot)
  const [connections, setConnections] = React.useState<AiConnectionStatus[]>([])
  const [models, setModels] = React.useState<AiModelInfo[]>([])
  const [fallback, setFallback] = React.useState<AiModelRef | undefined>()
  const [accountId, setAccountId] = React.useState('')
  const [error, setError] = React.useState('')

  const update = (mutate: (config: SmartGroupsConfig) => SmartGroupsConfig | void) => {
    setError('')
    void store.smartGroups.update(mutate).catch(reason => setError(reason instanceof Error ? reason.message : String(reason)))
  }

  React.useEffect(() => { void store.smartGroups.reload().catch(() => {}) }, [store])
  React.useEffect(() => {
    if (!config.enabled) return
    let active = true
    void Promise.all([api.ai.connections(), api.ai.defaults()]).then(([list, defaults]) => {
      if (!active) return
      setConnections(list.filter(connection => connection.providerCapabilities.includes('classification')))
      setFallback(defaults.classification)
    }, reason => { if (active) setError(String(reason)) })
    return () => { active = false }
  }, [config.enabled])

  React.useEffect(() => {
    if (!config.enabled || !config.provider) { setModels([]); return }
    let active = true
    void api.ai.models({ provider: config.provider.provider, connectionId: config.provider.connectionId })
      .then((list) => { if (active) setModels(list) }, () => { if (active) setModels([]) })
    return () => { active = false }
  }, [config.enabled, config.provider?.provider, config.provider?.connectionId])

  const account = snap.accounts.find(item => item.id === accountId) ?? snap.accounts[0]
  const accountGroups = account ? config.accounts[account.id]?.groups : undefined
  const groups = React.useMemo(() => accountGroups ?? [], [accountGroups])
  const accountLabels = account ? config.accounts[account.id]?.labels : undefined
  const labels = React.useMemo(() => accountLabels ?? [], [accountLabels])
  const [labelCounts, setLabelCounts] = React.useState<Record<string, number>>({})
  const [groupCounts, setGroupCounts] = React.useState<Record<string, number>>({})
  const [accountTotals, setAccountTotals] = React.useState<{ grouped: number; total: number }>({ grouped: 0, total: 0 })

  React.useEffect(() => {
    if (!config.enabled || !account) { setGroupCounts({}); setAccountTotals({ grouped: 0, total: 0 }); return }
    let active = true
    const messages = api.data.dataset('messages')
    const targetAccountId = account.id
    const load = (): void => {
      void Promise.all([
        countGroupedMessages(api, targetAccountId, groups),
        messages.count({ accountId: targetAccountId, isSpam: false, exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: { excluded: false, spam: false } } })
      ]).then(([counted, total]) => {
        if (!active) return
        setGroupCounts(counted.byGroup)
        setAccountTotals({ grouped: counted.grouped, total })
      }, () => {})
      if (config.labels) void countLabelledMessages(api, [targetAccountId]).then((counted) => { if (active) setLabelCounts(counted) }, () => {})
    }
    load()
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = messages.subscribe(() => { timer ??= setTimeout(() => { timer = undefined; load() }, 300) })
    return () => { active = false; if (timer) clearTimeout(timer); off() }
  }, [config.enabled, config.labels, account?.id, groups])

  const edit: Edit = change => {
    if (account) update(draft => { const entry = draft.accounts[account.id]; draft.accounts[account.id] = { ...entry, groups: change(entry?.groups ?? []) } })
  }
  const editLabels: Edit = change => {
    if (account) update(draft => { const entry = draft.accounts[account.id]; draft.accounts[account.id] = { ...entry, groups: entry?.groups ?? [], labels: change(entry?.labels ?? []) } })
  }

  const resolveContactChip = React.useCallback(async (value: string): Promise<string> => {
    const trimmed = value.trim()
    if (chipRule(trimmed) || trimmed.length < 2) return trimmed
    const contactGroup = store.vcfContacts.getSnapshot().contacts.flatMap((contact) => contact.groups).find((name) => name.trim().toLowerCase() === trimmed.toLowerCase())
    if (contactGroup) return ruleChip({ kind: 'contactGroup', value: contactGroup.trim() })
    const vcfMatches = store.vcfContacts.search(trimmed, 2)
    if (vcfMatches.length === 1) return ruleChip({ kind: 'contact', contactId: vcfMatches[0].id, label: vcfMatches[0].displayName })
    const provider = api.interop.services.providers(CONTACTS_DIRECTORY_V1)[0]
    if (!provider) return trimmed
    const response = await provider.invoke('search', [trimmed, 2])
    const found = response.ok ? response.value as ContactDirectoryEntry[] : []
    return found.length === 1 ? ruleChip({ kind: 'contact', contactId: found[0].id, label: found[0].displayName }) : trimmed
  }, [store.vcfContacts])

  const chooseAi = async (value: string) => {
    if (!value) { update(draft => { draft.provider = null }); return }
    const connection = connections.find(item => modelValue({ provider: item.provider, connectionId: item.id }) === value)
    if (!connection) return
    const list = await api.ai.models({ provider: connection.provider, connectionId: connection.id }).catch(() => [] as AiModelInfo[])
    setModels(list)
    const model = fallback?.provider === connection.provider && list.some(item => item.id === fallback.model) ? fallback.model : list[0]?.id
    if (!model) { setError(uiText('email.smartGroups.noModels')); return }
    update(draft => { draft.provider = { provider: connection.provider, connectionId: connection.id, model } })
  }

  const entry = account ? config.accounts[account.id] : undefined
  const older = entry ? usesOlderSet(entry) : false
  const [upgrading, setUpgrading] = React.useState(false)
  const [upgraded, setUpgraded] = React.useState('')
  const upgrade = async (): Promise<void> => {
    if (!account) return
    const choice = await api.ui.confirm({ title: uiText('email.smartGroups.upgradeTitle', { account: account.address }), message: uiText('email.smartGroups.upgradeMessage'), actions: [
      { label: uiText('auto.77dfd2135f4d'), value: 'cancel', variant: 'ghost' },
      { label: uiText('email.smartGroups.upgradeAction'), value: 'switch', variant: 'primary' }
    ] })
    if (choice !== 'switch') return
    setError(''); setUpgraded(''); setUpgrading(true)
    try { await store.applyReadyMadeGroups(account.id); setUpgraded(account.id) }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
    finally { setUpgrading(false) }
  }
  const presets = groupPresets(uiText), labelPresets = starterLabels(uiText)
  const aiName = (ref: AiModelRef | undefined) => ref ? connections.find(item => item.id === ref.connectionId)?.providerName ?? ref.provider : uiText('email.chooseClassifier')
  const { Section, Row, Toggle, SelectField, Button } = api.ui.settings
  const ready = Boolean(account && (groups.length > 0 || config.labels && labels.length > 0))
  const anyReady = snap.accounts.some((item) => (config.accounts[item.id]?.groups.length ?? 0) > 0 || config.labels && (config.accounts[item.id]?.labels?.length ?? 0) > 0)

  return (
    <>
      <Section title={uiText('email.smartGroups.title')}>
        <Row title={uiText('email.smartGroups.enable')} description={uiText('email.smartGroups.description')}>
          <Toggle label={uiText('email.smartGroups.enable')} checked={config.enabled} onChange={enabled => update(draft => { draft.enabled = enabled })} />
        </Row>
        {config.enabled && (
          <div className="email-smart-groups">
            <Row title={uiText('email.smartGroups.ai')} description={uiText('email.smartGroups.aiHint')}>
              <SelectField ariaLabel={uiText('email.smartGroups.ai')} value={modelValue(config.provider)} onChange={value => { void chooseAi(value) }}
                options={[{ value: '', label: uiText('email.smartGroups.aiDefault'), description: aiName(fallback) },
                  ...connections.map(connection => ({ value: modelValue({ provider: connection.provider, connectionId: connection.id }), label: connection.label || connection.providerName, ...(connection.label ? { description: connection.providerName } : {}) }))]} />
            </Row>
            {config.provider && models.length > 1 && (
              <Row title={uiText('email.smartGroups.model')}>
                <SelectField
                  ariaLabel={uiText('email.smartGroups.model')}
                  value={config.provider.model}
                  onChange={(model) => update((draft) => { if (draft.provider) draft.provider = { ...draft.provider, model } })}
                  options={models.map((item) => ({ value: item.id, label: item.label || item.id }))}
                />
              </Row>
            )}
            <Row title={uiText('email.smartGroups.multiGroup')} description={uiText('email.smartGroups.multiGroupDesc')}>
              <Toggle
                label={uiText('email.smartGroups.multiGroup')}
                checked={config.multiGroup}
                onChange={(multiGroup) => update((draft) => { draft.multiGroup = multiGroup })}
              />
            </Row>
            <Row title={uiText('email.dailyAllowance')}>
              <DailyLimit value={config.dailyLimit} save={dailyLimit => update(draft => { draft.dailyLimit = dailyLimit })} />
            </Row>
            {vcfSnap.count > 0 && (
              <p className="email-settings-hint email-vcf-context-note">
                {uiText('email.smartGroups.contactsContextActive', { count: vcfSnap.count, emails: vcfSnap.emailCount })}
              </p>
            )}
          </div>
        )}
        {error && <p className="email-error" role="alert">{error}</p>}
      </Section>

      {config.enabled && account && (
        <Section title={uiText('email.smartGroups.groups')}>
          {snap.accounts.length > 1 && <Row title={uiText('email.smartGroups.account')}>
            <SelectField
              ariaLabel={uiText('email.smartGroups.account')}
              value={account.id}
              onChange={setAccountId}
              options={snap.accounts.map((item) => ({
                value: item.id,
                label: item.displayName || item.address,
                ...(item.displayName && item.displayName !== item.address ? { description: item.address } : {})
              }))}
            />
          </Row>}
          {older && <Row title={uiText('email.smartGroups.upgrade')} description={uiText('email.smartGroups.upgradeDesc')}>
            <Button size="small" variant="primary" disabled={upgrading} onClick={() => { void upgrade() }}>{uiText('email.smartGroups.upgradeAction')}</Button>
          </Row>}
          {upgraded === account.id && <p className="email-settings-hint" role="status">{uiText('email.smartGroups.upgradeDone')}</p>}
          <p className="email-settings-hint">{uiText('email.smartGroups.groupsHint')}</p>
          <GroupEditor key={`groups:${account.id}`} kind="groups" groups={groups} counts={groupCounts} presets={presets} treeLabel={uiText('email.smartGroups.groupsFor', { account: account.address })} edit={edit} resolveContactChip={resolveContactChip} />
          <p className="email-settings-hint email-icon-folder-note">{uiText('email.smartGroups.iconFolderHint', { path: EMAIL_ICON_FOLDER })}</p>
        </Section>
      )}

      {config.enabled && account && (
        <Section title={uiText('email.smartGroups.labels')}>
          <Row title={uiText('email.smartGroups.labelsEnable')} description={uiText('email.smartGroups.labelsEnableDesc')}>
            <Toggle label={uiText('email.smartGroups.labelsEnable')} checked={config.labels} onChange={on => update(draft => { draft.labels = on })} />
          </Row>
          {config.labels && <>
            <p className="email-settings-hint">{uiText('email.smartGroups.labelsHint')}</p>
            <GroupEditor key={`labels:${account.id}`} kind="labels" groups={labels} counts={labelCounts} presets={labelPresets} mailGroups={groups} treeLabel={uiText('email.smartGroups.labelsFor', { account: account.address })} edit={editLabels} resolveContactChip={resolveContactChip} />
          </>}
        </Section>
      )}

      {config.enabled && account && (
        <SortExistingSection
          accountId={account.id}
          accountCount={snap.accounts.length}
          ready={ready}
          anyReady={anyReady}
          groupedCount={accountTotals.grouped}
          totalCount={accountTotals.total}
        />
      )}
    </>
  )
}
