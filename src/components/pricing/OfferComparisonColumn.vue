<template>
  <section class="column" :class="{ rival }">
    <div class="heading">
      <strong>{{ t(rival ? 'market.COMPETITOR' : 'compare.ours') }}</strong>
      <el-select v-if="directory.allowed" v-model="filters" multiple clearable collapse-tags collapse-tags-tooltip
        filterable :loading="directory.loading" :aria-label="t(rival ? 'compare.allRivals' : 'priceOffers.allSources')"
        :placeholder="t(rival ? 'compare.allRivals' : 'priceOffers.allSources')"
        @visible-change="$event && directory.failed && directory.load()">
        <el-option v-for="source in sources" :key="source.key" :label="source.name" :value="source.key" />
      </el-select>
    </div>
    <div ref="viewport" class="viewport" :aria-busy="loading">
      <div class="line labels">
        <span>{{ t(rival ? 'market.competitor' : 'market.source') }} / {{ t('common.labels.storage') }}</span>
        <span>{{ t('priceOffers.stock') }}</span>
        <span>{{ t('market.delivery') }}</span>
        <template v-if="rival">
          <button type="button" class="sort" @click="descending = !descending">{{ t('market.price') }} {{ descending ? '↓' : '↑' }}</button>
          <span>{{ t('compare.relative') }}</span>
        </template>
        <template v-else>
          <span>{{ t('compare.cost') }}</span>
          <span>{{ t('compare.sale') }}</span>
        </template>
      </div>
      <template v-for="row in rows" :key="row.id">
        <div class="entry" :class="{ chosen: selected?.id === row.id }">
          <button type="button" class="line pick" :aria-pressed="selected?.id === row.id" @click="selected = row">
            <span class="source" :title="[row.name, row.warehouse].filter(Boolean).join(' · ')">
              <strong>{{ row.name }}</strong><small>{{ row.warehouse }}</small>
            </span>
            <span class="qty">{{ row.quantity.toLocaleString(locale) }}<small>&nbsp;{{ t('sales.pieces') }}</small></span>
            <span class="delivery">{{ row.delivery }}</span>
            <span v-if="row.cost" class="cost"><small>{{ t('compare.cost') }}&nbsp;</small>{{ money(row.cost.value, row.cost.currencyId) }}</span>
            <strong class="price">{{ money(row.price, currency.id) }}</strong>
            <span v-if="rival" class="delta" :class="tone(row.price)">{{ relative(row.price) }}</span>
          </button>
          <button type="button" class="expand" :aria-expanded="expanded === row.id"
            :aria-label="t('compare.details') + ' · ' + row.name" @click="expanded = expanded === row.id ? null : row.id">
            <el-icon><ArrowDown /></el-icon>
          </button>
        </div>
        <div v-if="expanded === row.id" class="details">
          <span v-for="detail in row.details" :key="detail">{{ detail }}</span>
        </div>
      </template>
      <DataLoadError v-if="error" :error="error" @retry="loadNext" />
      <el-skeleton v-else-if="loading" animated :rows="rows.length ? 1 : 3" class="p-3" />
      <div v-else-if="!rows.length" class="empty">{{ t(rival ? 'market.empty' : 'priceOffers.empty') }}</div>
      <div v-else-if="hasMore" ref="end" class="end" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { useOfferPages } from '@/composables/useOfferPages'
import { useMarketSources } from '@/composables/useMarketSources'
import { useI18n } from '@/i18n'
import { comparePrices, type ComparisonRow } from '@/models/priceComparison'
import type { CurrencyModel } from '@/models/currencyModel'
import { getCompetitorOffers, getPriceOffersForProduct } from '@/services/api/priceOffers'

const props = defineProps<{
  productId: number
  currency: CurrencyModel
  currencies: CurrencyModel[]
  storageCode: string
  rival?: boolean
  reference?: number
}>()
const filters = defineModel<string[]>('filters', { required: true })
const selected = defineModel<ComparisonRow>('selected')
const { t, locale } = useI18n()
const { directory, sources } = useMarketSources(props.rival ? ['COMPETITOR'] : ['SUPPLIER', 'OWN'])
const viewport = ref<HTMLElement>()
const expanded = ref<string | null>(null)
const descending = ref(false)
const size = 20

function money(value: number, currencyId: number) {
  const sign = props.currencies.find(item => item.id === currencyId)?.currencySign
  return [value.toLocaleString(locale.value, { maximumFractionDigits: 2 }), sign].filter(Boolean).join(' ')
}
function tone(price: number) {
  if (props.reference == null) return ''
  const { difference } = comparePrices(props.reference, price)
  return difference < 0 ? 'lower' : difference > 0 ? 'higher' : ''
}
function relative(price: number) {
  if (props.reference == null) return '—'
  const { relative, difference } = comparePrices(props.reference, price)
  if (difference === 0) return t('compare.equal')
  if (relative == null) return '—'
  return relative.toLocaleString(locale.value, { style: 'percent', maximumFractionDigits: 2, signDisplay: 'always' })
}
function days(count: number | null) { return count == null ? '—' : t('market.days', { count }) }
function date(value: string) {
  return new Date(value).toLocaleString(locale.value, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}
const { rows, end, hasMore, loading, error, loadNext, reload } = useOfferPages(
  () => ({
    productId: props.productId, currencyId: props.currency.id, sources: filters.value,
    storageCode: props.rival ? '' : props.storageCode, descending: descending.value,
  }),
  async (params, page, signal): Promise<ComparisonRow[]> => {
    const { productId, currencyId, sources, storageCode, descending } = params
    const input = { productId, currencyId, sources, page, size }
    if (props.rival) {
      const offers = await getCompetitorOffers({ ...input, sortBy: [descending ? '-purchasePrice' : 'purchasePrice'] }, signal)
      return offers.map(offer => ({
        id: offer.id, name: offer.source.name, warehouse: offer.warehouseName, quantity: offer.availableQuantity,
        delivery: days(offer.deliveryDays), price: offer.purchasePrice,
        details: [
          t('priceOffers.probability') + ' ' + offer.deliveryProbability + '%',
          t('market.guaranteed') + ' · ' + days(offer.guaranteedDeliveryDays),
          t('market.updated') + ' · ' + date(offer.updatedAt),
        ],
      }))
    }
    const { priceOptions } = await getPriceOffersForProduct({ ...input, storageCode, sortBy: ['score_desc'] }, signal)
    return priceOptions.map(option => {
      const { offer } = option
      const own = offer.source.roles.some(info => info.role === 'OWN')
      return {
        id: offer.id, name: offer.source.name, warehouse: offer.warehouseName || offer.offerForStorage,
        quantity: offer.availableQuantity, price: option.sellPrice,
        delivery: own && offer.availableQuantity > 0 ? t('compare.now') : days(option.deliveryDays),
        cost: { value: offer.purchasePrice, currencyId: offer.currencyId },
        details: [
          t('priceOffers.minimumCompact', { count: offer.minimumPurchaseQuantity }),
          t('priceOffers.multipleCompact', { count: offer.quantityCoefficient }),
          t('priceOffers.probability') + ' ' + option.deliveryProbability + '%',
          offer.orderTill && t('priceOffers.orderTill') + ' ' + date(offer.orderTill),
          offer.deliveryDate && t('market.delivery') + ' ' + date(offer.deliveryDate),
          offer.guaranteedDeliveryDate && t('market.guaranteed') + ' ' + date(offer.guaranteedDeliveryDate),
          t('market.updated') + ' · ' + date(offer.updatedAt),
        ].filter((detail): detail is string => !!detail),
      }
    })
  },
  size,
)
watch(rows, items => {
  if (!items.length) {
    selected.value = undefined
    expanded.value = null
    viewport.value?.scrollTo(0, 0)
  } else if (!selected.value) selected.value = items[0]
})
defineExpose({ loading, reload })
</script>
<style scoped>
.column { min-width: 0; --accent: var(--el-color-primary); --tint: var(--el-color-primary-light-9); }
.rival { --accent: #406bb5; --tint: #eef5ff; border-left: 1px solid var(--app-border); }
.heading, .heading strong, .source, .details { display: flex; align-items: center; gap: 8px; }
.heading { justify-content: space-between; padding: 10px 16px; }
.heading strong { color: var(--app-text); font-size: 15px; }
.heading strong::before { content: ''; width: 4px; height: 15px; background: var(--accent); border-radius: 3px; }
.heading .el-select { width: min(46%, 190px); }
.viewport { height: clamp(200px, 44vh, 480px); overflow: auto; overscroll-behavior: contain; font-variant-numeric: tabular-nums; }
.line { display: grid; grid-template-columns: minmax(110px, 1fr) 11% 14% 17% 18%; align-items: center; gap: 6px; min-width: 510px; width: 100%; padding: 0 32px 0 14px; text-align: right; }
.line > :first-child { text-align: left; }
.line > *,.source > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.labels { position: sticky; top: 0; z-index: 1; background: var(--app-bg-soft); min-height: 34px; font-size: 12px; font-weight: 600; color: var(--app-text-muted); border-block: 1px solid var(--app-border); }
.sort { color: var(--el-color-primary); cursor: pointer; text-align: right; }
.entry { position: relative; min-width: 510px; border-bottom: 1px solid var(--app-border); }
.pick { min-height: 45px; font-size: 14px; cursor: pointer; color: var(--app-text); }
.pick:hover,.details { background: var(--app-bg-soft); }
.chosen .pick { background: var(--tint); box-shadow: inset 3px 0 var(--accent); }
.chosen .pick > strong { color: var(--accent); }
.source strong { flex-shrink: 0; max-width: 100%; }
.source small,.details,.empty,.expand,.delta { color: var(--app-text-muted); }
.expand { position: absolute; inset: 0 0 0 auto; width: 30px; cursor: pointer; display: grid; place-items: center; }
.expand[aria-expanded=true] { transform: rotate(180deg); }
.details,.empty { padding: 10px 14px; font-size: 13px; flex-wrap: wrap; gap: 4px 16px; }
.delta { font-weight: 600; font-size: 13px; }
.lower { color: #b74031; }
.higher { color: #047455; }
.end { height: 1px; }
@media (max-width: 1150px) {
  .viewport { height: clamp(164px, calc(47vh - 196px), 320px); }
  .rival { border-left: 0; border-top: 1px solid var(--app-border); }
}
.qty small, .cost small { display: none; }
.price,.cost,.delta { white-space: normal; overflow-wrap: anywhere; }
@media (max-width: 580px) {
  .heading { padding: 8px; }
  .heading strong { font-size: 13px; }
  .heading .el-select { width: 45%; }
  .entry,.line { min-width: 0; }
  .labels { display: none; }
  .rival .labels { display: flex; justify-content: flex-end; padding: 0 12px; }
  .rival .labels span { display: none; }
  .pick { grid-template-columns: auto 1fr auto; gap: 2px 8px; padding: 6px 30px 6px 10px; }
  .source { grid-column: 1 / 3; min-width: 0; }
  .price { grid-column: 3; grid-row: 1; }
  .qty,.delivery,.cost,.delta { font-size: 12px; }
  .qty,.delivery { text-align: left; color: var(--app-text-muted); }
  .qty small, .cost small { display: inline; font-size: inherit; }
}
</style>
