<template>
  <div class="competitors" :class="{ compact }" :aria-busy="loading">
    <el-skeleton v-if="loading && !rows.length" animated :rows="compact ? 2 : 5" />
    <DataLoadError v-else-if="error && !rows.length" :error="error" @retry="reload" />
    <div v-else-if="!rows.length" class="empty">{{ t(currencyId ? 'market.empty' : 'market.currency') }}</div>
    <template v-else-if="compact">
      <div v-for="row in rows" :key="row.id" class="quote">
        <div>
          <strong>{{ row.source.name }}</strong>
          <small>{{ [row.warehouseName, row.availableQuantity + ' ' + t('sales.pieces'), days(row.deliveryDays)].filter(Boolean).join(' · ') }}</small>
        </div>
        <div>
          <strong>{{ money(row.purchasePrice) }}</strong>
          <small v-if="salePrice && salePrice > 0" :title="t('market.compared')">
            {{ (row.purchasePrice / salePrice - 1).toLocaleString(locale, { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 }) }}
          </small>
        </div>
      </div>
      <div v-if="hasMore && !loading && !error" ref="end" class="end" />
    </template>
    <template v-else>
      <el-table :data="rows" max-height="54vh" row-key="id"
        :default-sort="sort" @sort-change="changeSort">
        <el-table-column prop="source" :label="t('market.competitor')" sortable="custom" :sort-orders="['ascending', 'descending']" min-width="155">
          <template #default="{ row }">{{ row.source.name }}</template>
        </el-table-column>
        <el-table-column prop="warehouseName" :label="t('market.warehouse')" min-width="155">
          <template #default="{ row }">{{ row.warehouseName || '—' }}</template>
        </el-table-column>
        <el-table-column prop="purchasePrice" :label="t('market.price')" align="right" sortable="custom" :sort-orders="['ascending', 'descending']" min-width="125">
          <template #default="{ row }"><strong>{{ money(row.purchasePrice) }}</strong></template>
        </el-table-column>
        <el-table-column prop="availableQuantity" :label="t('orders.stock')" sortable="custom" :sort-orders="['ascending', 'descending']" align="right" min-width="115" />
        <el-table-column prop="deliveryDays" :label="t('market.delivery')" sortable="custom" :sort-orders="['ascending', 'descending']" align="right" min-width="140">
          <template #default="{ row }">{{ days(row.deliveryDays) || '—' }}</template>
        </el-table-column>
        <el-table-column prop="guaranteedDeliveryDays" :label="t('market.guaranteed')" sortable="custom" :sort-orders="['ascending', 'descending']" align="right" min-width="185">
          <template #default="{ row }">{{ days(row.guaranteedDeliveryDays) || '—' }}</template>
        </el-table-column>
        <el-table-column prop="deliveryProbability" :label="t('priceOffers.probability')" sortable="custom" :sort-orders="['ascending', 'descending']" align="right" min-width="145">
          <template #default="{ row }">{{ row.deliveryProbability }}%</template>
        </el-table-column>
        <el-table-column prop="updatedAt" :label="t('market.updated')" sortable="custom" :sort-orders="['ascending', 'descending']" min-width="165">
          <template #default="{ row }">{{ new Date(row.updatedAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) }}</template>
        </el-table-column>
        <template #append>
          <div v-if="hasMore && !loading && !error" ref="end" class="end" />
        </template>
      </el-table>
    </template>
    <DataLoadError v-if="error && rows.length" :error="error" @retry="loadNext" />
    <el-skeleton v-if="loading && rows.length" animated :rows="1" />
  </div>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useI18n } from '@/i18n'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { getCompetitorOffers, type CompetitorOffer } from '@/services/api/priceOffers'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

const props = defineProps<{ productId: number; currencyId?: number; currencySign?: string; compact?: boolean; salePrice?: number; sources?: string[] }>()
const { t, locale } = useI18n()
const rows = ref<CompetitorOffer[]>([])
const sort = ref<{ prop: string; order: 'ascending' | 'descending' }>({ prop: 'purchasePrice', order: 'ascending' })
const end = ref<HTMLElement>()
const hasMore = ref(false)
const loading = ref(false)
const error = ref<DataLoadErrorKind | null>(null)
const generation = ref(0)
let controller: AbortController
let page = 0

function changeSort({ prop, order }: typeof sort.value) {
  sort.value = { prop, order }
}
function reload() { generation.value++ }
defineExpose({ reload, loading })
function days(count: number | null) { return count == null ? '' : t('market.days', { count }) }
function money(price: number) { return price.toLocaleString(locale.value, { maximumFractionDigits: 2 }) + ' ' + (props.currencySign ?? '') }

async function loadNext() {
  if (loading.value || !hasMore.value || !props.currencyId) return
  const { signal } = controller
  const size = props.compact ? 10 : 30
  loading.value = true
  error.value = null
  try {
    const result = await getCompetitorOffers({
      productId: props.productId, currencyId: props.currencyId, sources: props.sources, page, size,
      sortBy: [(sort.value.order === 'descending' ? '-' : '') + sort.value.prop],
    }, signal)
    if (signal.aborted) return
    rows.value.push(...result)
    hasMore.value = result.length === size
    page++
  } catch (cause) {
    if (!signal.aborted) error.value = classifyDataLoadError(cause)
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

useIntersectionObserver(end, ([entry]) => {
  if (entry?.isIntersecting && entry.target === end.value) void loadNext()
})

watch([() => props.productId, () => props.currencyId, () => props.sources, sort, generation], ([id, currency], previous, cleanup) => {
  controller = new AbortController()
  page = 0
  rows.value = []
  hasMore.value = !!currency
  error.value = null
  const delay = props.compact && previous[0] !== id ? 250 : 0
  loading.value = !!currency
  const timer = setTimeout(() => {
    loading.value = false
    void loadNext()
  }, delay)
  cleanup(() => { clearTimeout(timer); controller.abort() })
}, { immediate: true })
</script>
<style scoped>
.end { height: 1px; }
.compact { max-height: 165px; overflow: auto; overscroll-behavior: contain; }
.quote { display: flex; justify-content: space-between; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--app-border); font-size: 13px; }
.quote > :last-child { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.quote small { display: block; font-size: 12px; color: var(--app-text-muted); }
.empty { padding: 14px; text-align: center; color: var(--app-text-muted); }
</style>
