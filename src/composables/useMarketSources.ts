import { computed, shallowRef, watch, type MaybeRefOrGetter, toValue } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/stores/authStore'
import { usePermissions } from './usePermissions'
import { useI18n } from '@/i18n'
import { MarketSourcesDocument } from '@/graphql/generated/graphql'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import { withRoles, type MarketSource, type MarketSourceRole } from '@/models/marketSource'

const useDirectory = defineStore('marketSources', () => {
  const auth = useAuthStore()
  const { locale } = useI18n()
  const { hasPermission } = usePermissions()
  const allowed = computed(() => hasPermission('OPTIONS_GET'))
  const sources = shallowRef<MarketSource[]>()
  const loading = shallowRef(false)
  const failed = shallowRef(false)
  let pending: Promise<void> | undefined
  let revision = 0

  watch([() => auth.sessionId, locale, allowed], () => {
    revision++
    sources.value = undefined
    failed.value = loading.value = false
    pending = undefined
  }, { flush: 'sync' })

  function load() {
    if (!allowed.value || sources.value) return
    if (pending) return pending
    const id = revision
    loading.value = true
    failed.value = false
    pending = operationRequest(graphqlClient.query({
      query: MarketSourcesDocument, fetchPolicy: 'no-cache', context: { queryDeduplication: false },
    })).then(({ data }) => {
      if (id === revision) sources.value = data.marketSources.list
    }).catch(() => {
      if (id === revision) failed.value = true
    }).finally(() => {
      if (id === revision) {
        loading.value = false
        pending = undefined
      }
    })
    return pending
  }
  return { sources, loading, failed, allowed, load }
})

export function useMarketSources(roles: MarketSourceRole[] = [], active: MaybeRefOrGetter<boolean> = true) {
  const directory = useDirectory()
  watch(() => toValue(active) && directory.allowed && !directory.sources, needed => {
    if (needed) void directory.load()
  }, { immediate: true })
  const sources = computed(() => withRoles(directory.sources ?? [], roles))
  const byKey = computed(() => new Map(sources.value.map(source => [source.key, source])))
  const label = (key: string) => byKey.value.get(key)?.name || key
  async function importKeys() {
    await directory.load()
    return directory.sources ? sources.value.map(s => s.key) : undefined
  }
  return { directory, sources, byKey, label, importKeys }
}
