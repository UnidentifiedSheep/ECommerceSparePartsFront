<template>
  <el-dialog
    v-model="open"
    :title="t('priceHistory.title')"
    width="min(1040px, calc(100vw - 24px))"
    top="min(8vh, 68px)"
    append-to-body
  >
    <p class="price-history-product">{{ productLabel }}</p>
    <div class="price-history-controls">
      <el-radio-group v-model="role" :aria-label="t('market.role')" @change="source = undefined">
        <el-radio-button v-for="key in roles" :key="key" :value="key">{{ t(`market.${key}`) }}</el-radio-button>
      </el-radio-group>
      <el-select v-if="directory.allowed" v-model="source" clearable filterable style="width: 200px"
        :loading="directory.loading" :placeholder="t('priceOffers.allSources')" :aria-label="t('market.source')">
        <el-option v-for="item in options" :key="item.key" :label="item.name" :value="item.key" />
      </el-select>
    </div>
    <div class="price-history-controls">
      <el-radio-group v-model="preset" :aria-label="t('priceHistory.period')">
        <el-radio-button value="30">{{ t('priceHistory.days', { count: 30 }) }}</el-radio-button>
        <el-radio-button value="90">{{ t('priceHistory.days', { count: 90 }) }}</el-radio-button>
        <el-radio-button value="custom">{{ t('priceHistory.period') }}</el-radio-button>
      </el-radio-group>
      <el-select v-model="granularity" :aria-label="t('priceHistory.interval')" class="price-history-select">
        <el-option v-for="interval in intervals" :key="interval" :value="interval" :label="t(`priceHistory.intervals.${interval}`)" />
      </el-select>
      <el-select v-model="currencyId" :loading="currencyId === undefined" :aria-label="t('common.labels.currency')" class="price-history-select">
        <el-option v-if="!currencies.length" :value="0" :label="t('priceHistory.baseCurrency')" />
        <el-option v-for="currency in currencies" :key="currency.id" :value="currency.id" :label="currency.code" />
      </el-select>
      <div v-if="canListStorages && role !== 'COMPETITOR'" class="price-history-storage">
        <StorageSelector v-model="storageCode" :placeholder="t('priceHistory.allWarehouses')" />
      </div>
      <div v-if="preset === 'custom'" class="price-history-dates">
        <el-date-picker
          v-model="customDates"
          type="daterange"
          value-format="YYYY-MM-DD"
          :clearable="false"
          :start-placeholder="t('priceHistory.from')"
          :end-placeholder="t('priceHistory.to')"
        />
      </div>
    </div>

    <el-skeleton v-if="(loading || currencyId === undefined) && !points.length" :rows="7" animated />
    <DataLoadError v-else-if="loadError && !points.length" :error="loadError" @retry="loadPage()" />
    <el-empty v-else-if="!points.length" :description="t('priceHistory.empty')" />
    <template v-else>
      <ProductPriceHistoryChart
        :points="chartPoints"
        :granularity="granularity"
        :currency="currencyLabel"
        :initial-start="visibleStart"
        :has-more="Boolean(nextCursor) && !loadError"
        :loading-more="loading"
        @load-more="loadPage(nextCursor)"
      />
      <div v-if="loadError || nextCursor || loading" class="price-history-more">
        <span v-if="loading" role="status">{{ t('priceHistory.loadingOlder') }}</span>
        <template v-else-if="loadError">
          <span role="alert">{{ t('priceHistory.olderError') }}</span>
          <el-button link type="primary" @click="loadPage(nextCursor)">{{ t('common.loadError.retry') }}</el-button>
        </template>
        <el-button v-else link type="primary" @click="loadPage(nextCursor)">{{ t('priceHistory.older') }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n'
import { useMarketSources } from '@/composables/useMarketSources'
import { withRoles } from '@/models/marketSource'
import { usePermissions } from '@/composables/usePermissions'
import DataLoadError from '@/components/common/DataLoadError.vue'
import StorageSelector from '@/components/selectors/StorageSelector.vue'
import ProductPriceHistoryChart from './ProductPriceHistoryChart.vue'
import { getBaseCurrency, getCurrencies } from '@/services/api/currencies'
import { getProductPriceHistory, type PriceHistoryPoint } from '@/services/api/priceOffers'
import type { CurrencyModel } from '@/models/currencyModel'
import type { PriceOfferHistoryInput, TimeGranularity } from '@/graphql/generated/graphql'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'
import { resolveDefaultCurrencyId } from '@/utils/defaultCurrency'
import { fillTimeSeriesGaps, type TimeSeriesGranularity } from '@/utils/timeSeries'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ productId: number; productLabel: string; initialCurrency?: number; initialRole?: 'ALL' | 'COMPETITOR' }>()
const { t } = useI18n()
const { hasPermission } = usePermissions()
const { directory, sources } = useMarketSources(['SUPPLIER', 'COMPETITOR'])
const roles = ['ALL', 'SUPPLIER', 'COMPETITOR'] as const
const role = ref<typeof roles[number]>(props.initialRole ?? 'ALL')
const source = ref<string>()
const options = computed(() => withRoles(sources.value, role.value === 'ALL' ? [] : [role.value]))
const canListStorages = computed(() => hasPermission('STORAGES_GET'))
const intervals: TimeSeriesGranularity[] = ['Day', 'Month', 'Year']
const gqlIntervals = { Day: 'DAY', Month: 'MONTH', Year: 'YEAR' } as const satisfies Record<TimeSeriesGranularity, TimeGranularity>
const granularity = ref<TimeSeriesGranularity>('Day')
const preset = ref<'30' | '90' | 'custom'>('30')
const customDates = ref<[string, string]>([daysAgo(29), daysAgo(0)])
const currencyId = ref<number>()
const storageCode = ref<string>()
const currencies = ref<CurrencyModel[]>([])
const currencyLabel = computed(() => {
  const currency = currencies.value.find(item => item.id === currencyId.value)
  return currency?.currencySign || currency?.code || t('priceHistory.baseCurrency')
})
const points = ref<PriceHistoryPoint[]>([])
const loading = ref(false)
const loadError = ref<DataLoadErrorKind | null>(null)
const nextCursor = ref<string | null>(null)
let scope: AbortController | undefined

const visibleStart = computed(() => {
  const start = preset.value === 'custom' ? customDates.value[0] : daysAgo(Number(preset.value) - 1)
  if (granularity.value === 'Year') return `${start.slice(0, 4)}-01-01`
  if (granularity.value === 'Month') return `${start.slice(0, 7)}-01`
  return start
})
const filters = computed<Omit<PriceOfferHistoryInput, 'cursor'>>(() => ({
  granularity: gqlIntervals[granularity.value],
  descending: true,
  roles: role.value === 'ALL' ? undefined : [role.value],
  source: source.value || undefined,
  startDate: preset.value === 'custom' ? `${customDates.value[0]}T00:00:00.000Z` : undefined,
  endDate: preset.value === 'custom' ? `${customDates.value[1]}T00:00:00.000Z` : undefined,
  currencyId: currencyId.value || undefined,
  storageCode: canListStorages.value && role.value !== 'COMPETITOR' ? storageCode.value || undefined : undefined,
}))

const chartPoints = computed(() => {
  if (!points.value.length) return []
  const oldest = points.value[0]!.periodStart.slice(0, 10)
  const latest = points.value[points.value.length - 1]!.periodStart.slice(0, 10)
  const today = daysAgo(0)
  const chartEnd = preset.value === 'custom' ? customDates.value[1] : (latest > today ? latest : today)
  return fillTimeSeriesGaps({
    points: points.value,
    startDate: nextCursor.value ? oldest : [oldest, visibleStart.value].sort()[0]!,
    endDate: chartEnd,
    granularity: granularity.value,
    createEmptyPoint: periodStart => ({ periodStart, sources: [] }),
  })
})

function daysAgo(days: number) {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - days)).toISOString().slice(0, 10)
}

watch([open, () => props.productId, filters], ([isOpen], _, onCleanup) => {
  points.value = []
  nextCursor.value = null
  loadError.value = null
  loading.value = false
  if (!isOpen || currencyId.value === undefined) return
  const controller = new AbortController()
  scope = controller
  onCleanup(() => controller.abort())
  void loadPage()
}, { immediate: true })

async function loadPage(cursor: string | null = null) {
  const controller = scope
  if (!open.value || !controller || controller.signal.aborted || loading.value) return
  loading.value = true
  loadError.value = null
  try {
    const page = await getProductPriceHistory(props.productId, {
      ...filters.value,
      cursor: { value: cursor, size: 100 },
    }, controller.signal)
    if (controller.signal.aborted) return
    const byPeriod = new Map(points.value.map(point => [point.periodStart, point]))
    for (const point of page.points) byPeriod.set(point.periodStart, point)
    points.value = [...byPeriod.values()].sort((left, right) => left.periodStart.localeCompare(right.periodStart))
    nextCursor.value = page.nextCursor === cursor ? null : page.nextCursor
  } catch (error) {
    if (!controller.signal.aborted) loadError.value = classifyDataLoadError(error)
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

onMounted(async () => {
  const [base, all] = await Promise.allSettled([getBaseCurrency(), getCurrencies()])
  const available = all.status === 'fulfilled' ? all.value.currencies : []
  if (base.status === 'fulfilled') {
    const currency = base.value.currency
    currencies.value = [currency, ...available.filter(item => item.id !== currency.id)]
  } else {
    currencies.value = available
  }
  currencyId.value = props.initialCurrency ?? resolveDefaultCurrencyId(currencies.value) ?? 0
})
</script>

<style scoped>
.price-history-product { margin: -8px 0 14px; color: var(--app-text-muted); }
.price-history-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.price-history-select { width: 130px; }
.price-history-storage { width: 180px; }
.price-history-dates { max-width: 100%; }
.price-history-dates :deep(.el-date-editor) { max-width: 100%; }
.price-history-more { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; min-height: 26px; color: var(--app-text-muted); }
</style>
