import { shallowRef, watch } from 'vue'
import { getOpenOrderItems, type OpenOrderItem } from '@/services/api/orders'

type Lookup = { organizationId: string; storageCode: string; productIds: number[] }

export function useOpenOrderItems(source: () => Lookup | undefined) {
  const items = shallowRef(new Map<number, OpenOrderItem[]>())
  const failed = shallowRef(false)
  watch(source, (input, _, cleanup) => {
    items.value = new Map()
    failed.value = false
    if (!input?.productIds.length) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const result = await getOpenOrderItems(input.organizationId, input.storageCode, input.productIds, signal)
        if (!signal.aborted) items.value = result
      } catch {
        if (!signal.aborted) failed.value = true
      }
    }, 300)
    cleanup(() => {
      clearTimeout(timer)
      controller.abort()
    })
  }, { immediate: true })
  return { items, failed }
}
