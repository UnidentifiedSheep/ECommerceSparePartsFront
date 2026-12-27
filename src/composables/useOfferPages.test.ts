import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useOfferPages } from './useOfferPages'

vi.mock('@/utils/dataLoadError', () => ({ classifyDataLoadError: () => 'failed' }))

describe('offer pages', () => {
  afterEach(() => vi.useRealTimers())

  it('retains the first page on failure, retries the same page and skips overlaps', async () => {
    vi.useFakeTimers()
    const scope = effectScope()
    const fetch = vi.fn(async (_query: { productId: number }, page: number) => [{ id: String(page) }, { id: String(page + 1) }])
    const list = scope.run(() => useOfferPages(() => ({ productId: 1 }), fetch, 2))!
    await vi.runAllTimersAsync()
    fetch.mockRejectedValueOnce(new Error())
    await list.loadNext()
    expect(list.error.value).toBe('failed')
    expect(list.rows.value).toHaveLength(2)
    await list.loadNext()
    expect(fetch.mock.calls.map(call => call[1])).toEqual([0, 1, 1])
    expect(list.rows.value.map(row => row.id)).toEqual(['0', '1', '2'])
    scope.stop()
  })

  it('ignores a stale response and debounces fast product changes', async () => {
    vi.useFakeTimers()
    const scope = effectScope()
    const id = ref(1)
    let finish!: (value: { id: string }[]) => void
    const fetch = vi.fn(async ({ productId }: { productId: number }, _page: number, _signal: AbortSignal) =>
      productId === 1 ? new Promise<{ id: string }[]>(resolve => { finish = resolve }) : [{ id: String(productId) }])
    const list = scope.run(() => useOfferPages(() => ({ productId: id.value }), fetch, 10, true))!
    await vi.advanceTimersByTimeAsync(250)
    id.value = 2
    await nextTick()
    expect(fetch.mock.calls[0]![2].aborted).toBe(true)
    id.value = 3
    await nextTick()
    await vi.advanceTimersByTimeAsync(250)
    finish([{ id: '1' }])
    await vi.runAllTimersAsync()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(list.rows.value).toEqual([{ id: '3' }])
    expect(list.hasMore.value).toBe(false)
    scope.stop()
  })
})
