import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import type { ValleyPluginManifest } from '@valley/plugin-sdk/types'
import type { AiClassificationResult } from '@valley/plugin-sdk/ai'
import config from '../config.json'
import { createClassificationQueue } from '../src/classificationQueue'
import { createSmartGroupsStore } from '../src/smartGroups'
import { emailStoreContext, mergeFolder } from '../src/backend/cache'

const disposers: (() => Promise<void>)[] = []
afterEach(async () => { await Promise.all(disposers.splice(0).map(dispose => dispose())); vi.restoreAllMocks() })
async function setup(count = 1) {
  const mock = createMockValleyApi({ manifest: { id: 'canopy-mail', datasets: config.datasets as unknown as ValleyPluginManifest['datasets'] }, groups: [{ id: 'canopy', name: 'Canopy', color: '#668866' }] })
  mock.api.ai.defaults = vi.fn(async () => ({ classification: { provider: 'laya', connectionId: 'local', model: 'english' } }))
  await mock.api.settings.set('grouping', { automatic: true, dailyLimit: 100, categories: { canopy: 'Forest canopy research' } })
  await mergeFolder(emailStoreContext(mock.api.data), 'forest', 'INBOX', Array.from({ length: count }, (_, index) => ({ uid: index + 1, messageId: `<fern-${index}@example.test>`, from: 'fern@example.test', to: 'moss@example.test', subject: `Fern survey ${index}`, date: '2026-01-01T00:00:00.000Z', text: 'Fern survey', snippet: '', flags: [], hasAttachments: false })))
  const ids = (mock.datasets.get('canopy-mail.messages') ?? []).map(row => String(row.id))
  const publish = vi.fn()
  const groups = createSmartGroupsStore(mock.api, () => [{ id: 'forest', address: 'forest@example.test' }])
  const queue = createClassificationQueue(mock.api, groups, publish, async () => {})
  disposers.push(queue.dispose, async () => groups.dispose())
  return { mock, queue, ids, publish, groups }
}
const answer: AiClassificationResult = { status: 'completed', categoryId: 'canopy', confidence: 1, probabilities: { canopy: 1, uncategorized: 0 }, model: 'english', inputTokens: 5, outputTokens: 1 }

describe('durable classification queue', () => {
  it('lets a manual assignment win an in-flight automatic result', async () => {
    const { mock, queue, ids } = await setup()
    let finish!: (result: AiClassificationResult) => void
    mock.api.ai.classify = vi.fn(() => new Promise<AiClassificationResult>(resolve => { finish = resolve }))
    await queue.enqueue(ids, true)
    await vi.waitFor(() => expect(mock.api.ai.classify).toHaveBeenCalledOnce())
    await queue.assign(ids[0], null)
    finish(answer)
    await vi.waitFor(async () => expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0].status).toBe('cancelled'))
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: null, manual: true })
  })

  it('stores the most likely group and its probability for a result below every threshold', async () => {
    const { mock, queue, ids } = await setup()
    mock.api.ai.classify = vi.fn(async () => ({ ...answer, categoryId: 'uncategorized', confidence: 0.7, probabilities: { canopy: 0.3, uncategorized: 0.7 } }))
    await queue.enqueue(ids, true)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: null, confidence: null, bestCategoryId: 'canopy', bestConfidence: 0.3 }))
    await queue.assign(ids[0], 'canopy')
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', manual: true, bestCategoryId: null, bestConfidence: null })
  })

  const label = (id: string, extra = {}) => ({ id, name: id, decision: `${id} mail`, threshold: 60, rules: [], children: [], ...extra })
  async function withLabels(count = 1) {
    const context = await setup(count)
    await context.groups.ready
    await context.groups.update(config => { config.labels = true; config.accounts.forest.labels = [label('reply', { decision: '', children: [label('needs', { clearOnReply: true }), label('waiting')] })] })
    context.mock.api.ai.classify = vi.fn(async ({ categories }) => categories.some((category: { id: string }) => category.id === 'canopy') ? answer
      : { ...answer, categoryId: 'needs', probabilities: { needs: 0.9, waiting: 0.1, uncategorized: 0 } }) as typeof context.mock.api.ai.classify
    return context
  }

  it('stores labels beside the groups and clears the waiting ones when the message is answered', async () => {
    const { mock, queue, ids } = await withLabels()
    await queue.enqueue(ids, true)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', manual: false, labelIds: ['needs'], labelsManual: false }))
    await vi.waitFor(async () => expect(await mock.api.data.dataset('messages').get({ id: ids[0] })).toMatchObject({ categoryKeys: '|canopy|', labelIds: ['needs'], labelKeys: '|needs|' }))
    await queue.replied('forest', '<fern-0@example.test>')
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', categoryIds: ['canopy'], labelIds: null, labelsManual: true })
    expect(await mock.api.data.dataset('messages').get({ id: ids[0] })).toMatchObject({ categoryKeys: '|canopy|', labelKeys: null })
  })

  it('keeps labels through a manual group and groups through a manual label, and still labels manually grouped mail', async () => {
    const { mock, queue, ids } = await withLabels(2)
    await queue.assignLabels(ids[0], ['waiting'])
    await queue.assign(ids[0], 'canopy')
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', manual: true, labelIds: ['waiting'], labelsManual: true })
    await queue.assign(ids[1], null)
    await queue.enqueue(ids, true)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[1] })).toMatchObject({ categoryId: null, manual: true, labelIds: ['needs'], labelsManual: false }))
    expect(await mock.api.data.dataset('classification_jobs').count()).toBe(1)
    await queue.reset(ids[0])
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', manual: false, labelIds: ['needs'], labelsManual: false }))
  })

  it('takes a removed label off every message and leaves its groups alone', async () => {
    const { mock, queue, ids, groups } = await withLabels()
    await queue.enqueue(ids, true)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ labelIds: ['needs'] }))
    await groups.update(config => { config.accounts.forest.labels![0].children.shift() })
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy', confidence: 1, labelIds: null }))
    await vi.waitFor(async () => expect(await mock.api.data.dataset('messages').get({ id: ids[0] })).toMatchObject({ categoryKeys: '|canopy|', labelKeys: null }))
  })

  it('sorts new Inbox mail after a sync even when it was already read, and leaves older or decided mail alone', async () => {
    const { mock, queue } = await setup(0)
    mock.api.ai.classify = vi.fn(async () => answer)
    const recent = new Date(Date.now() - 3600000).toISOString(), old = new Date(Date.now() - 10 * 86400000).toISOString()
    await mergeFolder(emailStoreContext(mock.api.data), 'forest', 'INBOX', [
      { uid: 1, messageId: '<read@example.test>', from: 'fern@example.test', to: 'moss@example.test', subject: 'Read on the phone', date: recent, text: 'Fern survey', snippet: '', flags: ['\\Seen'], hasAttachments: false },
      { uid: 2, messageId: '<old@example.test>', from: 'fern@example.test', to: 'moss@example.test', subject: 'Last week', date: old, text: 'Fern survey', snippet: '', flags: [], hasAttachments: false }
    ])
    const rows = mock.datasets.get('canopy-mail.messages')!
    const read = String(rows.find(row => row.subject === 'Read on the phone')!.id), last = String(rows.find(row => row.subject === 'Last week')!.id)
    await queue.enqueueRecent('forest')
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: read })).toMatchObject({ categoryId: 'canopy', manual: false }))
    expect(await mock.api.data.dataset('assignments').get({ id: last })).toBeFalsy()
    await queue.enqueueRecent('forest')
    expect(mock.api.ai.classify).toHaveBeenCalledOnce()
  })

  it('caps 2000 explicit automatic candidates at 100 and deduplicates repeated arrivals', async () => {
    const { mock, queue, ids } = await setup(2000)
    mock.api.ai.classify = vi.fn(async () => answer)
    expect(await mock.api.data.dataset('classification_jobs').count()).toBe(0)
    await queue.enqueue(ids, true)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(100), { timeout: 30000 })
    await queue.enqueue(ids, true)
    expect(await mock.api.data.dataset('classification_jobs').count()).toBe(100)
    expect(mock.api.ai.classify).toHaveBeenCalledTimes(100)
    expect((await mock.api.data.dataset('classification_jobs').query({ limit: 100 })).rows.every(row => !('body' in row) && !('text' in row))).toBe(true)
  }, 60000)

  it('retains paused work and does not silently replay failed requests', async () => {
    const { mock, queue, ids } = await setup()
    mock.api.ai.classify = vi.fn(async (): Promise<AiClassificationResult> => ({ status: 'paused', reason: 'unavailable', retryAt: Date.now() + 300000 }))
    await queue.enqueue(ids)
    await vi.waitFor(() => expect(mock.api.ai.classify).toHaveBeenCalledOnce())
    await vi.waitFor(async () => expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0].status).toBe('queued'))
    mock.api.ai.classify = vi.fn(async () => { throw new Error('Timed out; outcome unknown') })
    queue.retry()
    await vi.waitFor(async () => expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0].status).toBe('failed'))
    await queue.enqueue(ids)
    expect(mock.api.ai.classify).toHaveBeenCalledOnce()
  })

  it('discards an in-flight result after category configuration changes', async () => {
    const { mock, queue, ids, groups } = await setup()
    let finish!: (result: AiClassificationResult) => void
    mock.api.ai.classify = vi.fn(() => new Promise<AiClassificationResult>(resolve => { finish = resolve }))
    await queue.enqueue(ids)
    await vi.waitFor(() => expect(mock.api.ai.classify).toHaveBeenCalledOnce())
    await groups.update(config => { config.accounts.forest.groups[0].decision = 'Wetland canopy research' })
    finish(answer)
    await vi.waitFor(async () => expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0].status).toBe('cancelled'))
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toBeNull()
  })

  it('moves the messages of a removed group back to ungrouped in that account only, also manual ones', async () => {
    const { mock, queue, ids, groups } = await setup(2)
    await groups.ready
    expect(groups.get().accounts.forest.groups.map(group => group.id)).toContain('canopy')
    await queue.assign(ids[0], 'canopy')
    await queue.assign(ids[1], 'canopy', false)
    await mock.api.data.dataset('assignments').upsert({ id: 'wetland-message', categoryId: 'canopy', manual: true, revision: 1 })
    await groups.update(config => { config.accounts.forest.groups = config.accounts.forest.groups.filter(group => group.id !== 'canopy') })
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: null, manual: false }))
    expect(await mock.api.data.dataset('assignments').get({ id: ids[1] })).toMatchObject({ categoryId: null })
    expect((await mock.api.data.dataset('messages').get({ id: ids[0] }))?.categoryId).toBeNull()
    expect(await mock.api.data.dataset('assignments').get({ id: 'wetland-message' })).toMatchObject({ categoryId: 'canopy' })
  })

  it('strips only the deleted group when a message belongs to multiple groups, including secondary groups', async () => {
    const { mock, queue, ids, groups } = await setup(2)
    await groups.ready
    await groups.update(config => {
      config.accounts.forest.groups.push({ id: 'moss', name: 'Moss', decision: 'Moss mail', threshold: 60, rules: [], children: [] })
    })
    await queue.assignCategories(ids[0], ['canopy', 'moss'])
    await queue.assignCategories(ids[1], ['moss', 'canopy'])
    await groups.update(config => {
      config.accounts.forest.groups = config.accounts.forest.groups.filter(group => group.id !== 'canopy')
    })
    await vi.waitFor(async () => expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'moss', categoryIds: ['moss'], manual: true }))
    expect(await mock.api.data.dataset('assignments').get({ id: ids[1] })).toMatchObject({ categoryId: 'moss', categoryIds: ['moss'], manual: true })
    expect(await mock.api.data.dataset('messages').get({ id: ids[0] })).toMatchObject({ categoryId: 'moss', categoryIds: ['moss'], categoryKeys: '|moss|' })
    expect(await mock.api.data.dataset('messages').get({ id: ids[1] })).toMatchObject({ categoryId: 'moss', categoryIds: ['moss'], categoryKeys: '|moss|' })
  })

  it('keeps cancellation authoritative when a provider completes afterward', async () => {
    const { mock, queue, ids } = await setup()
    let finish!: (result: AiClassificationResult) => void
    mock.api.ai.classify = vi.fn(() => new Promise<AiClassificationResult>(resolve => { finish = resolve }))
    mock.api.ai.cancel = vi.fn(async () => true)
    await queue.enqueue(ids)
    await vi.waitFor(() => expect(mock.api.ai.classify).toHaveBeenCalledOnce())
    await queue.cancel()
    expect(mock.api.ai.cancel).toHaveBeenCalledOnce()
    finish(answer)
    await queue.dispose()
    expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0].status).toBe('cancelled')
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toBeNull()
  })
})

it('sorts a message whose body was deferred and skips one that could not be downloaded', async () => {
  const { mock, queue, ids } = await setup(2)
  mock.api.ai.classify = vi.fn(async () => answer)
  await mock.api.data.dataset('messages').update({ id: ids[0] }, { complete: false })
  await mock.api.data.dataset('messages').update({ id: ids[1] }, { complete: false, from: '' })
  await queue.enqueue(ids)
  await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(1))
  expect(await mock.api.data.dataset('classification_jobs').count({ messageId: ids[1] })).toBe(0)
  expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject({ categoryId: 'canopy' })
})

it('reserves one shared rolling allowance across two queues and skips messages that could not be downloaded', async () => {
  const { mock, queue, ids, groups } = await setup(120)
  await groups.update(config => { config.dailyLimit = 10 })
  mock.api.ai.classify = vi.fn(async () => answer)
  await mock.api.data.dataset('messages').update({ id: ids[0] }, { complete: false, from: '' })
  const other = createClassificationQueue(mock.api, groups, () => {}, async () => {})
  disposers.push(other.dispose)
  await Promise.all([queue.enqueue(ids.slice(0, 70), true), other.enqueue(ids.slice(60), true)])
  await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(10))
  expect(await mock.api.data.dataset('classification_jobs').count()).toBe(10)
  expect(await mock.api.data.dataset('classification_jobs').count({ messageId: ids[0] })).toBe(0)
})

describe('asking everything about a message at once', () => {
  const child = (id: string, extra = {}) => ({ id, name: id, decision: `${id} mail`, threshold: 60, rules: [], children: [], ...extra })
  type Request = { requestId: string; categories: { id: string }[]; questions?: { id: string; categories: { id: string }[] }[] }
  const pick = (categories: { id: string }[], wanted: string[]) => {
    const id = categories.find(category => wanted.includes(category.id))?.id ?? categories.at(-1)!.id
    return { categoryId: id, confidence: 1, probabilities: Object.fromEntries(categories.map(category => [category.id, category.id === id ? 1 : 0])) }
  }
  async function deep(count: number) {
    const context = await setup(count)
    await context.groups.ready
    await context.groups.update(config => {
      config.labels = true
      config.accounts.forest.groups = [child('canopy', { children: [child('canopy-birds'), child('canopy-moss')] }), child('wetland', { children: [child('wetland-reed')] })]
      config.accounts.forest.labels = [child('reply', { decision: '', children: [child('needs'), child('waiting', { skipGroups: ['wetland'] })] }), child('priority', { decision: '', mode: 'scale', children: [child('high'), child('low')] }), child('todo', { decision: '', mode: 'many', children: [child('pay'), child('sign')] })]
    })
    return context
  }
  const wanted = ['canopy', 'canopy-moss', 'needs', 'low', 'pay', 'sign']
  const decided = { categoryId: 'canopy-moss', labelIds: ['needs', 'low', 'pay'] }

  it('sends one request per message, many at a time, and stores the same decision', async () => {
    const { mock, queue, ids } = await deep(30)
    let running = 0, most = 0
    const classify = vi.fn(async (request: Request) => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, 5))
      running--
      return { ...answer, ...pick(request.categories, wanted), ...(request.questions ? { questions: Object.fromEntries(request.questions.map(question => [question.id, pick(question.categories, wanted)])) } : {}) }
    })
    mock.api.ai.classify = classify as unknown as typeof mock.api.ai.classify
    await queue.enqueue(ids)
    await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(30), { timeout: 20000 })
    expect(classify).toHaveBeenCalledTimes(30)
    expect(most).toBeGreaterThan(6)
    expect(most).toBeLessThanOrEqual(14)
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject(decided)
    expect(await mock.api.data.dataset('messages').get({ id: ids[0] })).toMatchObject({ categoryKeys: '|canopy-moss|', labelKeys: '|needs|low|pay|' })
  }, 30000)

  it.each([
    ['an older host refuses further questions', async (request: Request) => { if (request.questions) throw new Error("Unrecognized key(s) in object: 'questions'"); return { ...answer, ...pick(request.categories, wanted) } }],
    ['the provider answers one question per request', async (request: Request) => ({ ...answer, ...pick(request.categories, wanted) })]
  ])('asks one after the other when %s, and does not try again', async (_name, reply) => {
    const { mock, queue, ids } = await deep(2)
    const classify = vi.fn(reply)
    mock.api.ai.classify = classify as unknown as typeof mock.api.ai.classify
    await queue.enqueue(ids.slice(0, 1))
    await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(1))
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toMatchObject(decided)
    classify.mockClear()
    await queue.enqueue(ids.slice(1))
    await vi.waitFor(async () => expect(await mock.api.data.dataset('classification_jobs').count({ status: 'completed' })).toBe(2))
    expect(classify.mock.calls.some(([request]) => request.questions)).toBe(false)
    expect(await mock.api.data.dataset('assignments').get({ id: ids[1] })).toMatchObject(decided)
  })

  it('requeues the whole message when the provider is paused', async () => {
    const { mock, queue, ids } = await deep(1)
    mock.api.ai.classify = vi.fn(async (): Promise<AiClassificationResult> => ({ status: 'paused', reason: 'rate-limited', retryAt: Date.now() + 300000 }))
    await queue.enqueue(ids)
    await vi.waitFor(() => expect(mock.api.ai.classify).toHaveBeenCalledOnce())
    await vi.waitFor(async () => expect((await mock.api.data.dataset('classification_jobs').query({})).rows[0]).toMatchObject({ status: 'queued', requestId: null }))
    expect(mock.api.ai.classify).toHaveBeenCalledOnce()
    expect(await mock.api.data.dataset('assignments').get({ id: ids[0] })).toBeFalsy()
  })
})
