<template>
  <ChangeHistory :load="load" v-slot="{ entry }">
    <strong>{{ t('orders.' + entry.operation) }} · {{ entity(entry) }}</strong>
    <div v-for="field in changes(entry)" :key="field.key" class="diff">
      <span>{{ t('orders.' + field.key) }}</span>
      <span>{{ field.prev }} → <b>{{ field.next }}</b></span>
    </div>
  </ChangeHistory>
</template>

<script setup lang="ts">
import ChangeHistory from '@/components/common/ChangeHistory.vue'
import { useI18n } from '@/i18n'
import { getOrderHistory } from '@/services/api/orders'

const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const load = (page: number, size: number) => getOrderHistory(props.id, page, size)
type Entry = Awaited<ReturnType<typeof load>>[number]['entries'][number]

function entity(entry: Entry) {
  const f = entry.fields
  if (f?.__typename === 'OrderItemHistory') return f.productIdRef?.sku ?? '#' + f.productId
  if (f?.__typename === 'OrderFulfillmentHistory') return t('orders.fulfillment') + ' #' + f.saleContentId
  if (f?.__typename === 'OrderHistory') return t('orders.order')
  return entry.entityType + ' · ' + entry.entityKey
}

function format(key: string, value: unknown) {
  if (value == null) return '—'
  if (typeof value === 'object') {
    if ('userName' in value) return String(value.userName)
    if ('code' in value) return String(value.code)
    if ('sku' in value) return String(value.sku)
  }
  if (typeof value === 'number') return value.toLocaleString(locale.value)
  if (key === 'priceOrigin' && value === 'NONE') return '—'
  return ['status', 'fulfillmentStatus', 'priceOrigin'].includes(key) ? t('orders.' + value) : String(value)
}

function changes(entry: Entry) {
  return Object.entries(entry.fields ?? {}).flatMap(([key, diff]) => {
    if (!diff || typeof diff !== 'object' || !('prev' in diff) || !('new' in diff)) return []
    return [{ key, prev: format(key, diff.prev), next: format(key, diff.new) }]
  })
}
</script>

<style scoped>
.diff { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: var(--app-text-muted); margin-top: 4px; }
.diff b { color: var(--app-text); }
</style>
