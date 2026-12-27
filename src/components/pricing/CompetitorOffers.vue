<template>
  <div class="competitors" :class="{ compact }" :aria-busy="loading">
    <el-skeleton v-if="loading" animated :rows="compact ? 2 : 5" />
    <DataLoadError v-else-if="error" :error="error" @retry="reload" />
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
    </template>
    <template v-else>
      <el-table :data="filtered" max-height="54vh" row-key="id" :default-sort="{ prop: 'purchasePrice', order: 'ascending' }">
        <el-table-column prop="source.name" :label="t('market.competitor')" sortable min-width="155" />
        <el-table-column prop="warehouseName" :label="t('market.warehouse')" sortable min-width="175">
          <template #default="{ row }">{{ row.warehouseName || '—' }}</template>
        </el-table-column>
        <el-table-column prop="purchasePrice" :label="t('market.price')" align="right" sortable min-width="125">
          <template #default="{ row }"><strong>{{ money(row.purchasePrice) }}</strong></template>
        </el-table-column>
        <el-table-column prop="availableQuantity" :label="t('orders.stock')" sortable align="right" min-width="115" />
        <el-table-column prop="deliveryDays" :label="t('market.delivery')" sortable align="right" min-width="140">
          <template #default="{ row }">{{ days(row.deliveryDays) || '—' }}</template>
        </el-table-column>
        <el-table-column prop="guaranteedDeliveryDays" :label="t('market.guaranteed')" sortable align="right" min-width="185">
          <template #default="{ row }">{{ days(row.guaranteedDeliveryDays) || '—' }}</template>
        </el-table-column>
        <el-table-column prop="updatedAt" :label="t('market.updated')" sortable min-width="165">
          <template #default="{ row }">{{ new Date(row.updatedAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) }}</template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { getCompetitorOffers, type CompetitorOffer } from '@/services/api/priceOffers'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

const props = defineProps<{ productId: number; currencyId?: number; currencySign?: string; compact?: boolean; salePrice?: number }>()
const { t, locale } = useI18n()
const rows = ref<CompetitorOffer[]>([])
const source = defineModel<string>('source')
const sources = computed(() => new Map(rows.value.map(row => [row.source.key, row.source.name])))
const filtered = computed(() => source.value ? rows.value.filter(row => row.source.key === source.value) : rows.value)
const loading = ref(false)
const error = ref<DataLoadErrorKind | null>(null)
const generation = ref(0)
function reload() { generation.value++ }
defineExpose({ reload, loading, sources })
function days(count: number | null) { return count == null ? '' : t('market.days', { count }) }
function money(price: number) { return price.toLocaleString(locale.value, { maximumFractionDigits: 2 }) + ' ' + (props.currencySign ?? '') }

watch([() => props.productId, () => props.currencyId, generation], ([id, currency], previous, cleanup) => {
  if (previous[0] !== id || previous[1] !== currency) rows.value = []
  error.value = null
  loading.value = !!currency
  if (!currency) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await getCompetitorOffers(id, currency, controller.signal)
      if (controller.signal.aborted) return
      rows.value = result
      if (source.value && !sources.value.has(source.value)) source.value = undefined
    } catch (cause) {
      if (!controller.signal.aborted) error.value = classifyDataLoadError(cause)
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, props.compact && previous[0] !== id ? 250 : 0)
  cleanup(() => { clearTimeout(timer); controller.abort() })
}, { immediate: true })
</script>
<style scoped>
.compact { max-height: 165px; overflow: auto; overscroll-behavior: contain; }
.quote { display: flex; justify-content: space-between; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--app-border); font-size: 13px; }
.quote > :last-child { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.quote small { display: block; font-size: 12px; color: var(--app-text-muted); }
.empty { padding: 14px; text-align: center; color: var(--app-text-muted); }
</style>
