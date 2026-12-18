import { ref, watch } from 'vue'
import { useDocumentChanges } from './useDocumentChanges'
import type { DocumentKind } from '@/services/graphql/documentChanges'

type Change = 'updated' | 'deleted'

export function useDocumentEditConflict(
  kind: DocumentKind,
  getId: () => string | undefined,
  saving: () => boolean,
  check: () => Promise<Change | undefined>,
  rowVersion?: () => number | undefined,
) {
  const change = ref<Change>()
  const checking = ref(false)
  const checkFailed = ref(false)
  let revision = 0

  function setChange(value?: Change) {
    ++revision
    change.value = value
    checking.value = false
    checkFailed.value = false
  }

  watch(getId, (_id, _previous, onCleanup) => {
    setChange()
    onCleanup(() => { ++revision })
  }, { immediate: true, flush: 'sync' })

  async function verify() {
    if (!getId() || saving() || change.value || checking.value) return
    const version = revision
    checking.value = true
    try {
      const result = await check()
      if (revision === version) setChange(result)
    } catch {
      if (revision === version) checkFailed.value = true
    } finally {
      if (revision === version) checking.value = false
    }
  }

  useDocumentChanges(kind, {
    active: () => Boolean(getId()),
    changed: event => {
      if (event.id !== getId() || event.type === 'created' || change.value === 'deleted') return
      if (event.type === 'updated') {
        if (saving()) return
        const base = rowVersion?.()
        if (base !== undefined && event.sale && event.sale.rowVersion <= base) return
      }
      setChange(event.type)
    },
    reconnected: verify,
  })
  return { change, checking, checkFailed, verify, version: () => revision, acknowledge: (version: number) => {
    if (revision === version) setChange()
  } }
}
