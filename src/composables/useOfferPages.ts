import { ref, shallowRef, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

export function useOfferPages<T extends { id: string }, Q extends { productId: number }>(
  query: () => Q | undefined,
  fetchPage: (params: Q, page: number, signal: AbortSignal) => Promise<T[]>,
  size: number,
  debounceProduct = false,
) {
  const rows = shallowRef<T[]>([])
  const end = ref<HTMLElement>()
  const hasMore = ref(false)
  const loading = ref(false)
  const error = ref<DataLoadErrorKind | null>(null)
  const generation = ref(0)
  let next: () => Promise<void>
  function reload() { generation.value++ }
  function loadNext() { return next() }

  useIntersectionObserver(end, ([entry]) => {
    if (entry?.isIntersecting && entry.target === end.value) void loadNext()
  })

  watch([query, generation], ([params], previous, cleanup) => {
    const controller = new AbortController()
    const { signal } = controller
    let page = 0
    const seen = new Set<string>()
    rows.value = []
    error.value = null
    hasMore.value = loading.value = !!params

    next = async () => {
      if (!params || signal.aborted || loading.value || !hasMore.value) return
      loading.value = true
      error.value = null
      try {
        const batch = await fetchPage(params, page, signal)
        if (signal.aborted) return
        const fresh = batch.filter(row => !seen.has(row.id))
        fresh.forEach(row => seen.add(row.id))
        rows.value = [...rows.value, ...fresh]
        hasMore.value = batch.length === size && fresh.length > 0
        page++
      } catch (cause) {
        if (!signal.aborted) error.value = classifyDataLoadError(cause)
      } finally {
        if (!signal.aborted) loading.value = false
      }
    }

    const delay = debounceProduct && previous[0]?.productId !== params?.productId ? 250 : 0
    const timer = setTimeout(() => {
      loading.value = false
      void loadNext()
    }, delay)
    cleanup(() => { clearTimeout(timer); controller.abort() })
  }, { immediate: true })

  return { rows, end, hasMore, loading, error, reload, loadNext }
}
