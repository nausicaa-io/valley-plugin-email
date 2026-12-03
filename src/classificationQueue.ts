import { CONTACTS_DIRECTORY_V1, type ContactDirectoryEntry, type ValleyPluginApi } from '@valley/plugin-sdk'
import type { DatasetPage, DatasetRecord, DatasetWhere } from '@valley/plugin-sdk/datasets'
import { readAutomationHeaders } from './backend/automation'
import { digest } from './backend/identity'
import { MAX_GROUPS_PER_MESSAGE, messageCategoryProjection, normalizeCategoryIds, normalizeLabelIds } from './backend/categories'
import type { AiClassificationResult, AiModelRef } from '@valley/plugin-sdk/ai'
import { accountRevision, assignableLabels, decideLabels, decideSmartGroup, descendantIds, fallbackGroup, findGroupPath, hasRules, plannedQuestions, resolveClassifierModel, senderAddress, type SmartGroupsConfig, type SmartGroupsStore } from './smartGroups'
import { formatVcfContactForAi, type VcfContactsStore } from './vcfContacts'

export interface ClassificationProgress { pending: number; completed: number; failed: number; paused?: 'unavailable' | 'rate-limited'; error?: string }
export type AccountClassificationScope = 'inbox-ungrouped' | 'all-ungrouped' | 'reclassify'
const configurationKey = '_configuration'

/** Messages decided at the same time; the host allows a plugin 16 AI requests. */
const CONCURRENCY = 14
const REFRESH_DELAY = 250
const REPORT_DELAY = 120
/** Optional since SDK 8.13; an older host refuses the field and a provider that takes one question per request leaves the answers out. */
type Answers = { questions?: Record<string, { categoryId: string; confidence: number; probabilities: Record<string, number> }> }
type Classify = (categories: { id: string; description: string }[]) => Promise<AiClassificationResult>

const AUTOMATED_LOCAL_PART = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|bounce|notifications?|alerts?|updates?|news|newsletter|digest|marketing|promo|promotions?|offers?|deals?|sales|campaigns?|info|hello|team|support|billing|invoices?|receipts?|orders?|shipping|dispatch|security|verify|account|admin|automated|bot)([+.0-9_-]|$)/i
const MACHINE_LOCAL_PART = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|bounces?|notifications?|newsletters?|automated)([+.0-9_-]|$)/i
const UNSUBSCRIBE_HINT = /\b(unsubscribe|manage\s+(your\s+)?(email\s+)?(preferences|subscriptions)|opt[\s-]?out|view\s+(this\s+email\s+)?in\s+(your\s+)?browser|abbestellen|abmelden|se\s+d[eé]sabonner|darse\s+de\s+baja)\b/i

const HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  euro: '€'
}

export function cleanTextForClassification(text: unknown, html: unknown): string {
  const plain = typeof text === 'string' && text.trim() ? text : ''
  const raw = plain || (typeof html === 'string'
    ? html.slice(0, 400_000)
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(head|style|script|noscript|svg|title)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&([a-z]+|#\d+|#x[0-9a-f]+);/gi, (_match, entity: string) => {
        const lower = entity.toLowerCase()
        if (lower in HTML_ENTITIES) return HTML_ENTITIES[lower]
        if (lower.startsWith('#x')) {
          const code = Number.parseInt(lower.slice(2), 16)
          return Number.isFinite(code) && code >= 32 && code < 0x110000 ? String.fromCodePoint(code) : ' '
        }
        if (lower.startsWith('#')) {
          const code = Number.parseInt(lower.slice(1), 10)
          return Number.isFinite(code) && code >= 32 && code < 0x110000 ? String.fromCodePoint(code) : ' '
        }
        return ' '
      })
    : '')
  return raw
    .replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202f\ufeff\u034f\u00ad]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Whether a machine sent the message, from its headers and sender alone. A mailing list is not one: people write to it. */
export function isAutomaticMail(message: DatasetRecord, sender: string): boolean {
  const headers = readAutomationHeaders(message.automationHeaders)
  if (headers?.autoSubmitted.some((value) => !/^no\b/i.test(value.trim()))) return true
  if (headers?.precedence.some((value) => /\b(bulk|junk)\b/i.test(value))) return true
  const at = sender.lastIndexOf('@')
  return at > 0 && MACHINE_LOCAL_PART.test(sender.slice(0, at))
}

export function buildClassificationInput(
  message: DatasetRecord,
  sender: string,
  senderContact?: Record<string, unknown>
): string {
  const from = String(message.from ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 1024)
  const subject = String(message.subject ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 2048)
  const to = String(message.to ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 512)
  const replyTo = typeof message.replyTo === 'string' ? message.replyTo.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 512) : ''
  const body = cleanTextForClassification(message.text, message.html).slice(0, 16000)
  const at = sender.lastIndexOf('@')
  const localPart = at > 0 ? sender.slice(0, at) : ''
  const senderDomain = at > 0 ? sender.slice(at + 1) : ''
  const hasUnsubscribe = UNSUBSCRIBE_HINT.test(body) || (typeof message.html === 'string' && UNSUBSCRIBE_HINT.test(message.html))
  const automatic = isAutomaticMail(message, sender)
  const automatedSender = automatic || Boolean(localPart && AUTOMATED_LOCAL_PART.test(localPart))
  const mailingList = Boolean(readAutomationHeaders(message.automationHeaders)?.listId.length)

  return JSON.stringify({
    sender: from,
    ...(senderDomain ? { senderDomain } : {}),
    ...(replyTo && senderAddress(replyTo) !== sender ? { replyTo } : {}),
    ...(to ? { to } : {}),
    subject,
    hasAttachments: message.hasAttachments === true,
    signals: {
      automatedSender,
      sentByMachine: automatic,
      mailingList,
      hasUnsubscribe
    },
    senderContact: senderContact ?? { known: false },
    body
  })
}

export function createClassificationQueue(
  api: ValleyPluginApi,
  smartGroups: SmartGroupsStore,
  publish: (state: ClassificationProgress) => void,
  refresh: () => Promise<void>,
  vcf?: VcfContactsStore
) {
  const jobs = api.data.dataset('classification_jobs'), assignments = api.data.dataset('assignments'), messages = api.data.dataset('messages')
  const active = new Map<string, Promise<void>>()
  const requests = new Map<string, string>()
  let disposed = false, pumping = false, stopped = false, timer: ReturnType<typeof setTimeout> | undefined
  let recoveryTimer: ReturnType<typeof setTimeout> | undefined
  let paused: ClassificationProgress['paused'], error: string | undefined
  let mutation = Promise.resolve()
  let refreshTimer: ReturnType<typeof setTimeout> | undefined, reportTimer: ReturnType<typeof setTimeout> | undefined
  // A run of decisions redraws the list and the progress a few times a second instead of once per message.
  const refreshSoon = (): void => { refreshTimer ??= setTimeout(() => { refreshTimer = undefined; if (!disposed) void refresh().catch(reason => { error = String(reason) }) }, REFRESH_DELAY) }
  const reportSoon = (): void => {
    if (!active.size) { void report(); return }
    reportTimer ??= setTimeout(() => { reportTimer = undefined; void report() }, REPORT_DELAY)
  }
  const revisions = new WeakMap<object, Map<string, Promise<string>>>()
  const revisionOf = (accountId: string, model: AiModelRef | undefined): Promise<string> => {
    const settings = smartGroups.get(), account = settings.accounts[accountId]
    const known = revisions.get(settings) ?? new Map<string, Promise<string>>()
    revisions.set(settings, known)
    const key = JSON.stringify([accountId, model ?? null])
    const revision = known.get(key) ?? accountRevision(model, { groups: account?.groups ?? [], labels: settings.labels ? account?.labels ?? [] : [] }, settings.multiGroup)
    known.set(key, revision)
    return revision
  }
  // Providers known to answer one question per request (or an older host): their questions are asked one after the other.
  const oneByOne = new Set<string>()
  const askAtOnce = async (model: AiModelRef, requestId: string, input: string, planned: { id: string; description: string }[][], single: Classify): Promise<Classify> => {
    const key = JSON.stringify(model)
    if (planned.length < 2 || oneByOne.has(key)) return single
    const [first, ...rest] = planned
    const request = { ...model, requestId, input, categories: first, questions: rest.map((categories, index) => ({ id: `q${index}`, categories })) }
    let result: AiClassificationResult & Answers
    try { result = await api.ai.classify(request) }
    catch (reason) {
      if (!/unrecognized key/i.test(reason instanceof Error ? reason.message : String(reason))) throw reason
      oneByOne.add(key)
      return single
    }
    if (result.status === 'paused') return async () => result
    const answers = new Map<string, AiClassificationResult>([[JSON.stringify(first), result]])
    const { questions, model: answeredBy } = result
    if (questions) rest.forEach((categories, index) => { const answer = questions[`q${index}`]; if (answer) answers.set(JSON.stringify(categories), { status: 'completed', ...answer, model: answeredBy }) })
    else oneByOne.add(key)
    return async categories => answers.get(JSON.stringify(categories)) ?? single(categories)
  }
  const serialize = <T,>(work: () => Promise<T>): Promise<T> => {
    const result = mutation.then(work)
    mutation = result.then(() => {}, () => {})
    return result
  }
  const configuration = async (accountId: string) => {
    await smartGroups.ready
    const settings = smartGroups.get(), account = settings.accounts[accountId]
    const groups = settings.enabled ? account?.groups ?? [] : []
    const labels = settings.enabled && settings.labels ? account?.labels ?? [] : []
    const sorts = groups.length > 0 || labels.length > 0
    const model = sorts ? await resolveClassifierModel(api, settings) : undefined
    const revision = sorts ? await revisionOf(accountId, model) : 'inactive'
    const key = { id: `${configurationKey}:${accountId}` }
    const current = await assignments.read(key)
    if (current.value?.configurationRevision !== revision) {
      try { await assignments.upsert({ ...key, categoryId: null, categoryIds: null, manual: false, contentRevision: null, configurationRevision: revision, revision: Number(current.value?.revision ?? 0) + 1 }, { expected: [{ dataset: 'assignments', key, revision: current.revision }] }) }
      catch (reason) { if ((reason as { code?: string }).code !== 'conflict' || (await assignments.get(key))?.configurationRevision !== revision) throw reason }
    }
    return { groups, labels, model, multiGroup: settings.multiGroup, revision, usable: sorts && (Boolean(model) || hasRules([...groups, ...labels])), marker: await assignments.read(key), key }
  }
  const resolveSenderInfo = async (sender: string): Promise<{ contactIds: Set<string>; contactGroups: Set<string>; aiContact?: Record<string, unknown> }> => {
    const ids = new Set<string>(), contactGroups = new Set<string>()
    let aiContact: Record<string, unknown> | undefined
    if (!sender) return { contactIds: ids, contactGroups }
    if (vcf) {
      await vcf.ready()
      const vcfMatches = vcf.resolveEmail(sender)
      for (const contact of vcfMatches) { ids.add(contact.id); for (const name of contact.groups) contactGroups.add(name.trim().toLowerCase()) }
      aiContact = formatVcfContactForAi(vcfMatches, sender)
    }
    const provider = api.interop.services.providers(CONTACTS_DIRECTORY_V1)[0]
    if (provider) {
      const response = await provider.invoke('resolveEmails', [[sender]]).catch(() => ({ ok: false as const }))
      if (response.ok) {
        const entries = (response.value as { contacts: ContactDirectoryEntry[] }[]).flatMap(entry => entry.contacts)
        for (const contact of entries) ids.add(contact.id)
        if (!aiContact && entries.length) {
          const first = entries[0]
          const matchedEmail = first.emails.find((email) => email.address.trim().toLowerCase() === sender)
          aiContact = {
            known: true,
            name: first.displayName,
            ...(matchedEmail?.label ? { emailLabel: matchedEmail.label } : {})
          }
        }
      }
    }
    return { contactIds: ids, contactGroups, aiContact }
  }
  // Groups and labels the user set stay; a message is settled once nothing is left to decide.
  const settled = (assignment: DatasetRecord | null | undefined, labels: readonly unknown[]): boolean => assignment?.manual === true && (!labels.length || assignment.labelsManual === true)
  const report = async () => {
    if (disposed) return
    const rows = await jobs.aggregate({ groupBy: ['status'], metrics: { count: { operation: 'count' } } })
    const count = (status: string) => Number(rows.find(row => row.status === status)?.count ?? 0)
    publish({ pending: count('queued') + count('running'), completed: count('completed'), failed: count('failed') + count('uncertain'), paused, error })
  }
  const project = async (id: string) => {
    const assignment = await assignments.get({ id })
    if (await messages.get({ id })) await messages.update({ id }, messageCategoryProjection(assignment))
    await refresh()
  }
  const schedule = (at: number) => {
    if (timer) clearTimeout(timer)
    if (!disposed) timer = setTimeout(() => { timer = undefined; paused = undefined; void pump() }, Math.max(1, at - Date.now()))
  }
  const run = async (job: DatasetRecord) => {
    const requestId = crypto.randomUUID(), id = String(job.id), messageId = String(job.messageId), accountId = String(job.accountId)
    let ownsJob = false
    try {
      const config = await serialize(() => configuration(accountId))
      const assignment = await assignments.read({ id: messageId })
      const message = await messages.get({ id: messageId })
      if (!message || settled(assignment.value, config.labels) || !config.usable || config.revision !== job.configurationRevision || message.contentRevision !== job.contentRevision) {
        await jobs.update({ id }, { status: 'cancelled' }); return
      }
      const claimed = await jobs.read({ id })
      if (claimed.value?.status !== 'queued') return
      await jobs.update({ id }, { status: 'running', requestId, error: null, startedAt: new Date().toISOString() }, { expected: [{ dataset: 'classification_jobs', key: { id }, revision: claimed.revision }] })
      ownsJob = true; requests.set(id, requestId)
      const sender = senderAddress(String(message.from ?? ''))
      const { contactIds, contactGroups, aiContact } = await resolveSenderInfo(sender)
      const input = buildClassificationInput(message, sender, aiContact)
      const model = config.model
      const keepGroups = assignment.value?.manual === true
      const keepLabels = !config.labels.length || assignment.value?.labelsManual === true
      const automaticMail = isAutomaticMail(message, sender)
      const keptIds = normalizeCategoryIds(assignment.value?.categoryIds, assignment.value?.categoryId)
      const pathsOf = (ids: string[]): string[] => ids.flatMap(groupId => findGroupPath(config.groups, groupId)?.map(group => group.id) ?? [])
      const single: Classify | undefined = model ? categories => api.ai.classify({ ...model, requestId, input, categories }) : undefined
      const classify = model && single ? await askAtOnce(model, requestId, input, plannedQuestions(config.groups, config.labels, { sender, contactIds, contactGroups, automatic: automaticMail, groupIds: pathsOf(keptIds) }, { multiGroup: config.multiGroup, groups: !keepGroups, labels: !keepLabels }), single) : undefined
      const result = keepGroups ? null : await decideSmartGroup(config.groups, { sender, contactIds, contactGroups }, classify, { multiGroup: config.multiGroup, maxGroups: MAX_GROUPS_PER_MESSAGE })
      const pickedIds = result?.status === 'decided' ? normalizeCategoryIds(result.categoryIds, result.categoryId) : keptIds
      const groupIds = pathsOf(pickedIds)
      const labelled = keepLabels || result?.status === 'paused' || disposed || stopped ? null : await decideLabels(config.labels, { sender, contactIds, contactGroups, automatic: automaticMail, groupIds }, classify)
      if (disposed || stopped) { await jobs.update({ id }, { status: 'cancelled' }); return }
      const pause = result?.status === 'paused' ? result : labelled?.status === 'paused' ? labelled : null
      if (pause) {
        paused = pause.reason
        await jobs.update({ id }, { status: 'queued', requestId: null })
        schedule(pause.retryAt); return
      }
      const decided = result?.status === 'decided' ? result : null
      const latest = await serialize(() => configuration(accountId))
      if (latest.revision !== config.revision) { await jobs.update({ id }, { status: 'cancelled' }); return }
      const currentJob = await jobs.read({ id })
      const currentMessage = await messages.get({ id: messageId })
      if (currentJob.value?.status !== 'running' || currentJob.value.requestId !== requestId || currentMessage?.contentRevision !== job.contentRevision) return
      const assignedIds = decided ? normalizeCategoryIds(decided.categoryIds, decided.categoryId) : normalizeCategoryIds(assignment.value?.categoryIds, assignment.value?.categoryId)
      const labelIds = labelled?.status === 'decided' ? labelled.labelIds : normalizeLabelIds(assignment.value?.labelIds)
      await api.data.transaction([
        { operation: 'upsert', dataset: 'assignments', values: { id: messageId, categoryId: assignedIds[0] ?? null, categoryIds: assignedIds.length ? assignedIds : null, confidence: decided?.confidence ?? null, source: decided ? decided.source : assignment.value?.source ?? null, bestCategoryId: decided?.best?.categoryId ?? null, bestConfidence: decided?.best?.confidence ?? null, manual: keepGroups, labelIds: labelIds.length ? labelIds : null, labelsManual: assignment.value?.labelsManual === true, contentRevision: job.contentRevision, configurationRevision: config.revision, revision: Number(assignment.value?.revision ?? 0) + 1 } },
        { operation: 'update', dataset: 'classification_jobs', key: { id }, values: { status: 'completed', requestId: null } }
      ], { expected: [{ dataset: 'classification_jobs', key: { id }, revision: currentJob.revision }, { dataset: 'assignments', key: { id: messageId }, revision: assignment.revision }, { dataset: 'assignments', key: config.key, revision: config.marker.revision }] })
      await messages.update({ id: messageId }, messageCategoryProjection({ categoryIds: assignedIds, labelIds }))
      refreshSoon()
    } catch (reason) {
      const conflict = (reason as { code?: string }).code === 'conflict'
      error = conflict ? undefined : reason instanceof Error ? reason.message : String(reason)
      if (ownsJob) await jobs.update({ id }, { status: conflict ? 'cancelled' : 'failed', error: error ?? null, requestId: null }).catch(() => {})
    } finally { requests.delete(id) }
  }
  let waiting: DatasetRecord[] = []
  async function pump(): Promise<void> {
    if (pumping || disposed || stopped || paused) return
    pumping = true
    try {
      if (!waiting.length) waiting = (await jobs.query({ where: { status: 'queued' }, orderBy: [{ field: 'createdAt', direction: 'asc' }], limit: CONCURRENCY * 4 })).rows.filter(job => !active.has(String(job.id)))
      while (active.size < CONCURRENCY && waiting.length && !disposed && !stopped && !paused) {
        const job = waiting.shift()!, id = String(job.id)
        if (active.has(id)) continue
        active.set(id, run(job).finally(() => { active.delete(id); reportSoon(); if (!disposed && !paused && !stopped) void pump() }))
      }
    } catch (reason) { error = String(reason) }
    finally {
      if (paused || stopped || disposed) waiting = []
      pumping = false
      reportSoon()
    }
  }
  const enqueue = (ids: string[], automatic = false): Promise<void> => serialize(async () => {
    if (disposed) return
    await smartGroups.ready
    const { enabled, dailyLimit } = smartGroups.get()
    if (!enabled) return
    const configurations = new Map<string, Awaited<ReturnType<typeof configuration>>>()
    const since = new Date(Date.now() - 86400000).toISOString()
    const selected = [...new Set(ids)].slice(0, 2000)
    for (let offset = 0; offset < selected.length; offset += 100) {
      // A message whose body download was deferred (F2) is sorted by its headers and the text it has; one that could not be
      // downloaded at all has no sender and stays unsorted.
      const page = await messages.query({ where: { id: { in: selected.slice(offset, offset + 100) }, or: [{ complete: true }, { from: { gt: '' } }], ...(automatic ? { isSpam: false, exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: { folder: 'INBOX', excluded: false, spam: false } } } : {}) }, select: ['id', 'accountId', 'contentRevision'], limit: 100 })
      const manual = await assignments.query({ where: { id: { in: page.rows.map(row => String(row.id)) }, manual: true }, select: ['id', 'manual', 'labelsManual'], limit: 100 })
      const candidates: DatasetRecord[] = []
      for (const message of page.rows) {
        const messageId = String(message.id), accountId = String(message.accountId)
        if (!message.contentRevision || !messageId.startsWith('v1:') ) continue
        if (!configurations.has(accountId)) configurations.set(accountId, await configuration(accountId))
        const config = configurations.get(accountId)!
        if (!config.usable || settled(manual.rows.find(row => row.id === messageId), config.labels)) continue
        const id = await digest(JSON.stringify([messageId, message.contentRevision, config.revision]))
        candidates.push({ id, messageId, accountId, contentRevision: message.contentRevision, configurationRevision: config.revision, status: 'queued', automatic, createdAt: new Date().toISOString(), startedAt: null, requestId: null, error: null })
      }
      if (!candidates.length) continue
      for (let attempt = 0; attempt < 8; attempt++) {
        const snapshot = await api.data.snapshot([
          { operation: 'query', dataset: 'classification_jobs', query: { where: { id: { in: candidates.map(row => String(row.id)) } }, select: ['id'], limit: 100 } },
          { operation: 'aggregate', dataset: 'classification_jobs', request: { where: { automatic: true, createdAt: { gte: since }, accountId: { in: [...new Set(candidates.map(row => String(row.accountId)))] } }, groupBy: ['accountId'], metrics: { count: { operation: 'count' } } } }
        ])
        const existing = snapshot.values[0] as DatasetPage, counts = snapshot.values[1] as DatasetRecord[]
        const remaining = new Map(counts.map(row => [String(row.accountId), dailyLimit - Number(row.count)]))
        const inserts = candidates.filter(row => {
          if (existing.rows.some(value => value.id === row.id)) return false
          if (!automatic) return true
          const account = String(row.accountId), available = remaining.get(account) ?? dailyLimit
          if (available <= 0) return false
          remaining.set(account, available - 1); return true
        })
        if (!inserts.length) break
        try { await jobs.insert(inserts, { expected: [{ dataset: 'classification_jobs', revision: existing.revision }] }); break }
        catch (reason) { if ((reason as { code?: string }).code !== 'conflict' || attempt === 7) throw reason }
      }
    }
    stopped = false; void pump()
  })
  const enqueueAccount = async (accountId: string, scope: AccountClassificationScope): Promise<number> => {
    if (disposed) return 0
    await smartGroups.ready
    if (!smartGroups.get().enabled) return 0
    const config = await serialize(() => configuration(accountId))
    if (!config.usable) return 0
    const collected: { id: string; contentRevision: string }[] = []
    let cursor: string | undefined
    // Mail in the fallback group is still waiting for a group.
    const fallbackIds = [fallbackGroup(config.groups)?.id].filter((id): id is string => Boolean(id))
    const where: DatasetWhere = {
      accountId,
      isSpam: false,
      ...(scope !== 'reclassify' ? { or: [{ categoryId: { isNull: true } }, ...(fallbackIds.length ? [{ categoryId: { in: fallbackIds } }] : []), ...(config.labels.length ? [{ labelKeys: { isNull: true } }] : [])] } : {}),
      ...(scope === 'inbox-ungrouped'
        ? { exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: { folder: 'INBOX', excluded: false, spam: false } } }
        : { exists: { dataset: 'folder_messages', on: { id: 'messageId', accountId: 'accountId' }, where: { excluded: false, spam: false } } })
    }
    while (collected.length < 2000) {
      const page = await messages.query({
        where,
        select: ['id', 'contentRevision'],
        orderBy: [{ field: 'sortDate', direction: 'desc' }],
        limit: Math.min(200, 2000 - collected.length),
        cursor
      })
      for (const row of page.rows) {
        if (typeof row.id === 'string' && typeof row.contentRevision === 'string' && row.id.startsWith('v1:')) {
          collected.push({ id: row.id, contentRevision: row.contentRevision })
        }
      }
      cursor = page.cursor
      if (!cursor || !page.rows.length) break
    }
    if (!collected.length) return 0
    // Exclude messages the user assigned manually so regrouping never overwrites manual picks.
    const manualIds = new Set<string>()
    for (let offset = 0; offset < collected.length; offset += 200) {
      const batch = collected.slice(offset, offset + 200).map((item) => item.id)
      const manual = await assignments.query({ where: { id: { in: batch }, manual: true }, select: ['id', 'manual', 'labelsManual'], limit: 200 })
      for (const row of manual.rows) if (typeof row.id === 'string' && settled(row, config.labels)) manualIds.add(row.id)
    }
    const eligible = collected.filter((item) => !manualIds.has(item.id))
    if (!eligible.length) return 0
    if (scope === 'reclassify') {
      await serialize(async () => {
        const expectedJobIds = await Promise.all(
          eligible.map((item) => digest(JSON.stringify([item.id, item.contentRevision, config.revision])))
        )
        for (let offset = 0; offset < expectedJobIds.length; offset += 200) {
          const batch = expectedJobIds.slice(offset, offset + 200)
          const existing = await jobs.query({ where: { id: { in: batch }, status: { notIn: ['running', 'queued'] } }, select: ['id'], limit: 200 })
          if (existing.rows.length) {
            await jobs.updateMany(existing.rows.map((row) => ({ key: { id: String(row.id) }, values: { status: 'queued', error: null, requestId: null } })))
          }
        }
      })
    }
    paused = undefined
    error = undefined
    stopped = false
    await enqueue(eligible.map((item) => item.id), false)
    void pump()
    return eligible.length
  }
  // New mail is sorted once it is in the Inbox, read or not (also when another device opened it first): every recent ungrouped
  // Inbox message without a decision joins the automatic queue after each Inbox sync; settled ones keep their job id and are skipped.
  const enqueueRecent = async (accountId: string, days = 3): Promise<void> => {
    if (disposed) return
    await smartGroups.ready
    if (!smartGroups.get().enabled) return
    const page = await messages.query({
      where: { accountId, isSpam: false, categoryId: { isNull: true }, sortDate: { gte: new Date(Date.now() - days * 86400000).toISOString() } },
      select: ['id'], orderBy: [{ field: 'sortDate', direction: 'desc' }], limit: 100
    })
    const ids = page.rows.map(row => String(row.id))
    if (!ids.length) return
    const decided = await assignments.query({ where: { id: { in: ids } }, select: ['id'], limit: 100 })
    const open = ids.filter(id => !decided.rows.some(row => row.id === id))
    if (open.length) await enqueue(open, true)
  }
  const assignCategories = (id: string, categoryIds: string[], manual = true, resetLabels = false) => serialize(async () => {
    const current = await assignments.read({ id })
    const message = await messages.get({ id })
    const clean = normalizeCategoryIds(categoryIds)
    const labelIds = resetLabels ? [] : normalizeLabelIds(current.value?.labelIds)
    await assignments.upsert({
      id,
      categoryId: clean[0] ?? null,
      categoryIds: clean.length ? clean : null,
      manual,
      confidence: null,
      source: manual ? 'manual' : null,
      bestCategoryId: null,
      bestConfidence: null,
      labelIds: labelIds.length ? labelIds : null,
      labelsManual: !resetLabels && current.value?.labelsManual === true,
      contentRevision: message?.contentRevision ?? null,
      configurationRevision: null,
      revision: Number(current.value?.revision ?? 0) + 1
    })
    await project(id)
  })
  const assignLabels = (id: string, labelIds: string[]) => serialize(async () => {
    const current = await assignments.read({ id })
    const message = await messages.get({ id })
    const clean = normalizeLabelIds(labelIds)
    await assignments.upsert({
      ...(current.value ?? { categoryId: null, categoryIds: null, manual: false, confidence: null, source: null, bestCategoryId: null, bestConfidence: null, contentRevision: message?.contentRevision ?? null, configurationRevision: null }),
      id,
      labelIds: clean.length ? clean : null,
      labelsManual: true,
      revision: Number(current.value?.revision ?? 0) + 1
    })
    await project(id)
  })
  // An answered message no longer carries the labels that wait for the answer.
  const replied = async (accountId: string, messageId: string): Promise<void> => {
    await smartGroups.ready
    const { enabled, labels, accounts } = smartGroups.get()
    const cleared = new Set(enabled && labels ? assignableLabels(accounts[accountId]?.labels ?? []).filter(label => label.clearOnReply).map(label => label.id) : [])
    if (!cleared.size) return
    const page = await messages.query({ where: { accountId, messageId, labelKeys: { isNull: false } }, select: ['id', 'labelIds'], limit: 20 })
    for (const row of page.rows) {
      const current = normalizeLabelIds(row.labelIds), kept = current.filter(id => !cleared.has(id))
      if (kept.length !== current.length) await assignLabels(String(row.id), kept)
    }
  }
  const assign = (id: string, categoryId: string | null, manual = true) => assignCategories(id, categoryId ? [categoryId] : [], manual)
  const recover = async () => {
    for (;;) {
      const page = await jobs.query({ where: { status: 'running', or: [{ startedAt: { isNull: true } }, { startedAt: { lt: new Date(Date.now() - 900000).toISOString() } }] }, limit: 100 })
      if (!page.rows.length) break
      await jobs.updateMany(page.rows.map(row => ({ key: { id: String(row.id) }, values: { status: 'uncertain', error: 'Interrupted request: review before retrying', requestId: null } })))
    }
    const next = await jobs.query({ where: { status: 'running' }, orderBy: [{ field: 'startedAt', direction: 'asc' }], limit: 1 })
    if (!disposed && next.rows.length) recoveryTimer = setTimeout(() => { recoveryTimer = undefined; void recover().catch(reason => { error = String(reason); void report() }) }, Math.max(1000, Date.parse(String(next.rows[0].startedAt)) + 900001 - Date.now()))
    await pump()
  }
  const startup = recover().catch(reason => { error = String(reason); void report() })
  // A removed group leaves no messages on its id: they go back to ungrouped (also manual ones) and can be sorted again.
  const groupIds = (config: SmartGroupsConfig): Map<string, Set<string>> => new Map(Object.entries(config.accounts).map(([accountId, account]) => [accountId, new Set([...account?.groups ?? [], ...account?.labels ?? []].flatMap(descendantIds))]))
  let known: Map<string, Set<string>> | undefined
  // While an account switches to the ready-made set, its retired groups hand their messages (manual picks included) to their successors.
  const successors = new Map<string, ReadonlyMap<string, string>>()
  const forget = (accountId: string, removed: string[]) => serialize(async () => {
    const removedSet = new Set(removed), heirs = successors.get(accountId)
    const account = smartGroups.get().accounts[accountId]
    const existing = new Set([...account?.groups ?? [], ...account?.labels ?? []].flatMap(descendantIds))
    const keep = (ids: string[]): string[] => ids.flatMap(id => {
      if (!removedSet.has(id)) return [id]
      const heir = heirs?.get(id)
      return heir && existing.has(heir) ? [heir] : []
    })
    const where: DatasetWhere = {
      accountId,
      or: [
        { categoryId: { in: removed } },
        ...removed.slice(0, 100).flatMap((id) => [{ categoryKeys: { contains: `|${id}|` } }, { labelKeys: { contains: `|${id}|` } }])
      ]
    }
    for (;;) {
      const page = await messages.query({ where, select: ['id', 'categoryId', 'categoryIds', 'labelIds'], limit: 200 })
      const rows = page.rows
      if (!rows.length) break
      const ids = rows.map((row) => String(row.id))
      const existingAssignments = new Map((await assignments.query({ where: { id: { in: ids } }, limit: 200 })).rows.map((row) => [String(row.id), row]))
      const messageUpdates: { key: { id: string }; values: ReturnType<typeof messageCategoryProjection> }[] = []
      for (const row of rows) {
        const id = String(row.id)
        const assignmentRow = existingAssignments.get(id)
        const currentIds = normalizeCategoryIds(assignmentRow?.categoryIds ?? row.categoryIds, assignmentRow?.categoryId ?? row.categoryId)
        const remaining = normalizeCategoryIds(keep(currentIds))
        const currentLabels = normalizeLabelIds(assignmentRow?.labelIds ?? row.labelIds)
        const labelIds = normalizeLabelIds(keep(currentLabels))
        if (assignmentRow) {
          if (remaining.join('|') === currentIds.join('|')) {
            await assignments.upsert({ ...assignmentRow, labelIds: labelIds.length ? labelIds : null, revision: Number(assignmentRow.revision ?? 0) + 1 })
          } else if (remaining.length) {
            await assignments.upsert({
              ...assignmentRow,
              categoryId: remaining[0],
              categoryIds: remaining,
              labelIds: labelIds.length ? labelIds : null,
              revision: Number(assignmentRow.revision ?? 0) + 1
            })
          } else {
            await assignments.upsert({
              ...assignmentRow,
              categoryId: null,
              categoryIds: null,
              manual: false,
              confidence: null,
              source: null,
              bestCategoryId: null,
              bestConfidence: null,
              configurationRevision: null,
              labelIds: labelIds.length ? labelIds : null,
              revision: Number(assignmentRow.revision ?? 0) + 1
            })
          }
        }
        messageUpdates.push({ key: { id }, values: messageCategoryProjection({ categoryIds: remaining, labelIds }) })
      }
      if (messageUpdates.length) await messages.updateMany(messageUpdates)
      if (rows.length < 200) break
    }
    if (!disposed) await refresh()
  })
  let forgetting: Promise<unknown> = Promise.resolve()
  const watchGroups = () => {
    void smartGroups.ready.then(() => {
      if (disposed) return
      const next = groupIds(smartGroups.get())
      const previous = known
      known = next
      if (!previous) return
      for (const [accountId, ids] of previous) {
        const removed = [...ids].filter(id => !next.get(accountId)?.has(id))
        if (removed.length) forgetting = Promise.all([forgetting, forget(accountId, removed).catch(reason => { error = String(reason); void report() })])
      }
    })
  }
  watchGroups()
  const offGroups = smartGroups.subscribe(watchGroups)
  /** Runs a change of the account's groups; messages of removed groups move to their successors instead of becoming ungrouped. */
  const succeed = async (accountId: string, heirs: ReadonlyMap<string, string>, change: () => Promise<void>): Promise<void> => {
    successors.set(accountId, heirs)
    try {
      await change()
      await smartGroups.ready
      await Promise.resolve()
      await forgetting
    } finally { successors.delete(accountId) }
  }
  return {
    succeed, enqueue, enqueueRecent, enqueueAccount, assign, assignCategories, assignLabels, replied,
    reset: async (id: string) => { await assignCategories(id, [], false, true); const stale = await jobs.query({ where: { messageId: id, status: { notIn: ['running', 'queued'] } }, limit: 1000 }); if (stale.rows.length) await jobs.updateMany(stale.rows.map(row => ({ key: { id: String(row.id) }, values: { status: 'queued', error: null } }))); await enqueue([id]); void pump() },
    retry: () => { paused = undefined; error = undefined; stopped = false; if (timer) clearTimeout(timer); void pump() },
    cancel: async () => {
      stopped = true; if (timer) clearTimeout(timer)
      const pending = await jobs.query({ where: { status: 'running' }, limit: 100 })
      if (pending.rows.length) await jobs.updateMany(pending.rows.map(row => ({ key: { id: String(row.id) }, values: { status: 'cancelled' } })))
      await Promise.allSettled(pending.rows.flatMap(row => typeof row.requestId === 'string' ? [api.ai.cancel(row.requestId)] : []))
      for (;;) { const page = await jobs.query({ where: { status: 'queued' }, limit: 500 }); if (!page.rows.length) break; await jobs.updateMany(page.rows.map(row => ({ key: { id: String(row.id) }, values: { status: 'cancelled' } }))) }
      await report()
    },
    dispose: async () => { disposed = true; offGroups(); if (refreshTimer) clearTimeout(refreshTimer); if (reportTimer) clearTimeout(reportTimer); if (recoveryTimer) clearTimeout(recoveryTimer); if (timer) clearTimeout(timer); await startup; await Promise.allSettled([...requests.values()].map(requestId => api.ai.cancel(requestId))); await Promise.allSettled([...active.values(), mutation]) }
  }
}
