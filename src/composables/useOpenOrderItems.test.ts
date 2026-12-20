import { effectScope, nextTick, ref } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { graphqlClient } from '@/services/graphql/client'
import { useOpenOrderItems } from './useOpenOrderItems'

vi.mock('@/i18n', () => ({ t: (key: string) => key }))
vi.mock('@/services/graphql/client', () => ({ graphqlClient: { query: vi.fn() } }))
vi.mock('@/services/graphql/operationErrors', () => ({ operationRequest: (value: unknown) => value }))

const query = vi.mocked(graphqlClient.query)
const response = (id: number) => ({ data: { orders: { openItems: [{ product: { id } }] } } }) as never
afterEach(() => {
  query.mockReset()
  vi.useRealTimers()
})

it('debounces selection, deduplicates and batches large imports', async () => {
  vi.useFakeTimers()
  const scope = effectScope()
  const ids = ref<number[]>([])
  query.mockResolvedValueOnce(response(1)).mockResolvedValueOnce(response(101))
  const lookup = scope.run(() => useOpenOrderItems(() => ({
    organizationId: 'org', storageCode: 'main', productIds: ids.value,
  })))!
  ids.value = [1]
  await vi.advanceTimersByTimeAsync(200)
  ids.value = [1, ...Array.from({ length: 101 }, (_, i) => i + 1)]
  await vi.advanceTimersByTimeAsync(299)
  expect(query).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(query).toHaveBeenCalledTimes(2)
  expect(query.mock.calls[0]![0].variables!.input.productIds).toHaveLength(100)
  expect(query.mock.calls[1]![0].variables!.input).toEqual({ organizationId: 'org', storageCode: 'main', productIds: [101] })
  expect([...lookup.items.value.keys()]).toEqual([1, 101])
  scope.stop()
})

it('discards stale responses and clears hints when access is lost', async () => {
  vi.useFakeTimers()
  const scope = effectScope()
  const buyer = ref('one')
  let finish!: (value: never) => void
  query.mockReturnValueOnce(new Promise<never>(resolve => { finish = resolve })).mockResolvedValueOnce(response(2))
  const lookup = scope.run(() => useOpenOrderItems(() => buyer.value ? {
    organizationId: buyer.value, storageCode: 'main', productIds: [1, 2],
  } : undefined))!
  await vi.advanceTimersByTimeAsync(300)
  buyer.value = 'two'
  await vi.advanceTimersByTimeAsync(300)
  finish(response(1))
  await vi.advanceTimersByTimeAsync(1)
  expect([...lookup.items.value.keys()]).toEqual([2])
  buyer.value = ''
  await nextTick()
  expect(lookup.items.value.size).toBe(0)
  scope.stop()
})
