<template>
  <div v-if="allowed" class="orders">
    <PageHeader :title="t('orders.title')">
      <template #actions>
        <el-button v-if="hasPermission('ORDERS_EDIT')" type="primary" @click="show('create')">{{ t('orders.create') }}</el-button>
      </template>
    </PageHeader>
    <section class="tools">
      <div class="top">
        <el-input v-model="search" :prefix-icon="Search" :placeholder="t('orders.search')" clearable />
        <nav :aria-label="t('orders.statuses')">
          <button v-for="group in groups" :key="group.label" :aria-pressed="matchesStatuses(group.values)"
            @click="filters.statuses = [...group.values]">{{ t('orders.' + group.label) }}</button>
        </nav>
        <el-button :icon="Refresh" :aria-label="t('common.actions.refresh')" @click="load(page)" />
      </div>
      <div class="filters">
        <OrganizationSelector v-model="party" :member-required="false" :placeholder="t('sales.buyer')" />
        <el-date-picker v-model="dates" type="datetimerange" range-separator="—" :shortcuts="shortcuts"
          :start-placeholder="t('sales.start')" :end-placeholder="t('sales.end')" />
        <el-select v-model="currency" clearable :placeholder="t('common.labels.currency')">
          <el-option v-for="c in currencies" :key="c.id" :label="c.code" :value="c.id" />
        </el-select>
        <el-select v-for="(choices, key) in options" :key="key" v-model="filters[key]" multiple collapse-tags clearable
          :placeholder="t('orders.' + key)">
          <el-option v-for="value in choices" :key="value" :label="t('orders.' + value)" :value="value" />
        </el-select>
        <el-button :icon="Plus" @click="picker = true">{{ t('common.labels.product') }}</el-button>
        <el-button v-if="hasFilters || search" link type="primary" @click="reset">{{ t('common.actions.reset') }}</el-button>
      </div>
      <div v-if="products.length" class="tags">
        <el-tag v-for="(product, index) in products" :key="product.id" closable @close="products.splice(index, 1)">{{ product.sku }}</el-tag>
      </div>
    </section>
    <div class="workspace">
      <section class="list">
        <DataLoadError v-if="listError" :error="listError" @retry="load(page)" />
        <el-table v-else ref="table" v-loading="loading" :data="rows" row-key="id" height="100%" tabindex="0"
          :aria-label="t('orders.title')" :empty-text="t('orders.empty')" highlight-current-row :current-row-key="selected?.id"
          @keydown="navigation.onKeydown" @row-click="onRowClick">
          <el-table-column :label="t('orders.order')" min-width="178">
            <template #default="{ row }">
              <strong :title="row.id">#{{ row.id.slice(-6) }} · {{ row.organization.name }}</strong>
              <div class="muted">{{ t('sales.positions') }} · {{ row.items.length }} · {{ row.storage?.code ?? t('orders.noStorage') }}</div>
            </template>
          </el-table-column>
          <el-table-column v-for="column in columns" :key="column.field" :min-width="column.width">
            <template #header>
              <SortableColumnHeader :field="column.field" :label="t('orders.' + column.label)" :sort-by="sortBy" @toggle="toggleSort" />
            </template>
            <template #default="{ row }">
              <template v-if="column.field === 'CREATED_AT'">
                {{ new Date(row.createdAt).toLocaleDateString(locale) }}
                <div class="muted">{{ new Date(row.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) }}</div>
              </template>
              <template v-else-if="column.field === 'STATUS'">
                <OrderStatusBadge :status="row.status" />
                <div class="muted">{{ t('orders.' + row.source) }}</div>
              </template>
              <template v-else>
                {{ progress(row).issued }} / {{ progress(row).count }}
                <progress :class="row.fulfillmentStatus" :value="progress(row).issued" :max="progress(row).count || 1" :aria-label="t('orders.' + row.fulfillmentStatus)" />
              </template>
            </template>
          </el-table-column>
          <el-table-column :label="t('sales.amount')" min-width="115" align="right">
            <template #default="{ row }">
              <strong v-if="orderTotal(row) != null">{{ orderTotal(row)?.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }} {{ row.currency.currencySign }}</strong>
              <span v-else :title="t('orders.unpriced')">—</span>
            </template>
          </el-table-column>
        </el-table>
        <ZeroPagination v-model:size="size" :page="page" :has-next="hasNext" @update:page="load($event, true)" />
      </section>
      <section class="detail" v-loading="detailsLoading">
        <DataLoadError v-if="detailError" :error="detailError" @retry="select(selected, true, selected?.id ?? routeOrderId())" />
        <OrderDetails v-else-if="detail" :key="detail.id" :order="detail" @open="show" @saved="saved" />
        <el-empty v-else-if="!detailsLoading" :description="t('orders.choose')" />
      </section>
    </div>
    <ProductSelectorDialog v-model="picker" @select="addProduct" />
    <OrderDialog v-if="dialog" v-model="dialog" :order="snapshot" :issuing="issuing" :currencies="currencies" @saved="saved" />
  </div>
  <DataLoadError v-else error="forbidden" />
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { refDebounced } from '@vueuse/core'
import { Search, Refresh, Plus } from '@element-plus/icons-vue'
import OrderStatusBadge from '@/components/orders/OrderStatusBadge.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import ZeroPagination from '@/components/common/ZeroPagination.vue'
import DataLoadError from '@/components/common/DataLoadError.vue'
import SortableColumnHeader from '@/components/common/SortableColumnHeader.vue'
import OrderDetails from '@/components/orders/OrderDetails.vue'
import OrderDialog from '@/components/orders/OrderDialog.vue'
import OrganizationSelector from '@/components/selectors/OrganizationSelector.vue'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import { useTableArrowNavigation } from '@/composables/useTableArrowNavigation'
import { useSelectionDebounce } from '@/composables/useSelectionDebounce'
import { usePermissions } from '@/composables/usePermissions'
import { useMultiSort, sortField } from '@/composables/useMultiSort'
import { useI18n } from '@/i18n'
import { getCurrencies } from '@/services/api/currencies'
import { getOrder, listOrders } from '@/services/api/orders'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'
import type { GetOrdersInput, OrderSortField, OrderStatus, OrderSource, OrderFulfillmentStatus } from '@/graphql/generated/graphql'
import type { CurrencyModel } from '@/models/currencyModel'
import type { OrganizationSelection } from '@/models/organizationModel'
import type { ProductSearchModel } from '@/models/productSearchModel'
import { type OrderRow, type Order, progress, orderTotal } from '@/models/order'

const route = useRoute()
const { t, locale } = useI18n()
const { hasPermission, canReadOrders: allowed } = usePermissions()
const defaultStatuses = ['PENDING', 'CONFIRMED', 'COMPLETED'] as const
const groups = [
  { label: 'withoutCancelled', values: defaultStatuses },
  { label: 'active', values: ['CONFIRMED'] },
  { label: 'drafts', values: ['PENDING'] },
  { label: 'completed', values: ['COMPLETED'] },
  { label: 'cancelled', values: ['CANCELLED'] },
  { label: 'all', values: [] },
] as const
const shortcuts = computed(() => ['today', 'yesterday', '7', '30', 'month'].map(key => ({
  text: key === '7' || key === '30' ? t('orders.days', { count: key }) : t('orders.' + key),
  value: () => {
    const end = new Date()
    if (key === 'yesterday') end.setDate(end.getDate() - 1)
    end.setHours(23, 59, 59, 999)
    const start = new Date(end)
    start.setHours(0, 0, 0, 0)
    if (key === 'month') start.setDate(1)
    if (key === '7' || key === '30') start.setDate(start.getDate() - Number(key) + 1)
    return [start, end]
  },
})))
const options = {
  statuses: [...defaultStatuses, 'CANCELLED'],
  fulfillmentStatuses: ['NONE', 'PARTIAL', 'FULL'],
  sources: ['MANUAL', 'ONLINE'],
}
const filters = reactive<{ statuses: OrderStatus[]; fulfillmentStatuses: OrderFulfillmentStatus[]; sources: OrderSource[] }>({
  statuses: [...defaultStatuses], fulfillmentStatuses: [], sources: [],
})
const columns = [
  { field: 'CREATED_AT', label: 'created', width: 110 },
  { field: 'STATUS', label: 'status', width: 128 },
  { field: 'FULFILLMENT_STATUS', label: 'issued', width: 95 },
]
const { sortBy, toggleSort } = useMultiSort(['-CREATED_AT'])
const picker = ref(false)
const party = ref<OrganizationSelection>()
const dates = ref<[Date, Date] | null>(null)
const currency = ref<number>()
const currencies = ref<CurrencyModel[]>([])
const products = ref<ProductSearchModel[]>([])
const search = ref<string>()
const term = refDebounced(search, 300)
function matchesStatuses(statuses: readonly OrderStatus[]) {
  return filters.statuses.length === statuses.length && statuses.every(status => filters.statuses.includes(status))
}
const hasFilters = computed(() => Boolean(
  party.value || dates.value || currency.value || products.value.length ||
  filters.fulfillmentStatuses.length || filters.sources.length || !matchesStatuses(defaultStatuses)
))
function addProduct(product: ProductSearchModel) {
  if (!products.value.some(p => p.id === product.id)) products.value.push(product)
}
function reset() {
  search.value = undefined
  party.value = undefined
  currency.value = undefined
  dates.value = null
  products.value = []
  Object.assign(filters, { statuses: [...defaultStatuses], fulfillmentStatuses: [], sources: [] })
}

const table = ref<{ $el: HTMLElement }>()
const rows = shallowRef<OrderRow[]>([])
const selected = shallowRef<OrderRow>()
const detail = shallowRef<Order>()
const page = ref(0)
const size = ref(20)
const hasNext = ref(false)
const listError = ref<DataLoadErrorKind>()
const detailError = ref<DataLoadErrorKind>()
const loading = ref(false)
const detailsLoading = ref(false)
const delay = useSelectionDebounce()
let selectionVersion = 0
let listVersion = 0
const navigation = useTableArrowNavigation({
  rows, selected, busy: loading, root: () => table.value?.$el, select: row => select(row),
  onBoundary: async direction => {
    if (direction === 1 ? hasNext.value : page.value > 0) await load(page.value + direction, true)
  },
})
function onRowClick(row: OrderRow, column: unknown, event: MouseEvent) {
  navigation.onRowClick(row, column, event)
  void select(row, true)
}
async function select(row?: OrderRow, immediate = false, id = row?.id) {
  const request = ++selectionVersion
  delay.cancel()
  selected.value = row
  detail.value = undefined
  detailError.value = undefined
  detailsLoading.value = !!id
  if (!id || (!immediate && !await delay.wait())) return
  try {
    const order = await getOrder(id)
    if (request !== selectionVersion) return
    detail.value = order
    rows.value = rows.value.map(entry => entry.id === order.id ? order : entry)
    selected.value = order
  } catch (error) {
    if (request === selectionVersion) detailError.value = classifyDataLoadError(error)
  } finally { if (request === selectionVersion) detailsLoading.value = false }
}

async function load(target = 0, navigating = false, focusId = selected.value?.id) {
  if (!allowed.value) return
  const version = ++listVersion
  loading.value = true
  listError.value = undefined
  const input: GetOrdersInput = {
    ...filters, pagination: { page: target, size: size.value }, searchTerm: term.value?.trim() || null,
    userIds: party.value?.member ? [party.value.member.user.id] : [],
    organizationIds: party.value ? [party.value.organization.id] : [],
    currencyIds: currency.value ? [currency.value] : [], productIds: products.value.map(p => p.id),
    rangeStartDate: dates.value?.[0].toISOString(), rangeEndDate: dates.value?.[1].toISOString(),
    sortBy: sortBy.value.map(s => ({ field: sortField(s) as OrderSortField, isDescending: s.startsWith('-') })),
  }
  try {
    const result = await listOrders(input)
    if (version !== listVersion) return
    if (!result.length && target > 0) {
      if (navigating && target > page.value) { hasNext.value = false; return }
      return await load(target - 1, false, focusId)
    }
    const previous = target < page.value
    page.value = target
    rows.value = result
    hasNext.value = result.length === size.value
    const next = navigating ? result[previous ? result.length - 1 : 0] : result.find(row => row.id === focusId)
    const linked = !navigating && focusId === route.query.orderId && !hasFilters.value && !term.value ? focusId : undefined
    const active = next ?? (linked ? undefined : result[0])
    void select(active, true, active?.id ?? linked)
    if (navigating) navigation.scrollToSelected()
  } catch (error) {
    if (version === listVersion) listError.value = classifyDataLoadError(error)
  } finally { if (version === listVersion) loading.value = false }
}
const dialog = ref(false)
const issuing = ref(false)
const snapshot = shallowRef<Order>()
function show(mode: 'create' | 'edit' | 'issue') {
  snapshot.value = mode === 'create' ? undefined : detail.value
  issuing.value = mode === 'issue'
  dialog.value = true
}
function saved(id: string, confirmationFailed = false) {
  if (!confirmationFailed) ElMessage.success(t('orders.saved'))
  void load(selected.value?.id === id ? page.value : 0, false, id)
}
function routeOrderId() {
  return typeof route.query.orderId === 'string' ? route.query.orderId : undefined
}
watch(() => route.query.orderId, () => load(0, false, routeOrderId()))
watch([party, dates, currency, products, term, filters, sortBy, size], () => load(), { deep: true })
onMounted(async () => {
  if (!allowed.value) return
  void load(0, false, routeOrderId())
  try { currencies.value = (await getCurrencies()).currencies }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : t('orders.failed')) }
})
</script>
<style scoped>
.orders { height: calc(100dvh - var(--app-viewport-offset, 56px)); display: flex; flex-direction: column; min-height: 0; gap: 12px; }
.tools, .workspace { margin-inline: 16px; }
.workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(420px, min(40%, 620px)); gap: 12px; min-height: 0; flex: 1; padding-bottom: 16px; }
.list, .detail { background: var(--app-surface); border: 1px solid var(--app-border); border-radius: 8px; min-width: 0; min-height: 0; overflow: hidden; }
.list { display: grid; grid-template-rows: minmax(0, 1fr) auto; padding: 10px; gap: 10px; }
.list :deep(.el-table__row) { cursor: pointer; }
.muted { color: var(--app-text-muted); font-size: 13px; }

.tools { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--app-border); border-radius: 10px; background: var(--app-surface); }
.top, .filters, .tags { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.top .el-input { flex: 1 1 220px; }
nav { display: flex; overflow: auto; padding: 3px; border-radius: 8px; background: var(--el-fill-color-light); }
nav button { padding: 5px 12px; font-size: 13px; font-weight: 500; border-radius: 6px; cursor: pointer; white-space: nowrap; }
nav button[aria-pressed=true] { color: var(--app-primary); background: var(--app-surface); box-shadow: 0 1px 4px #0002; }
nav button:hover { color: var(--app-primary); }
.filters > :first-child { flex: 1.5 1 180px; min-width: 0; }
.filters .el-select { flex: 1 1 120px; }
.filters :deep(.el-date-editor) { flex: 2 1 320px; min-width: 0; }
.filters .el-button { margin: 0; }
.list :deep(.current-row td:first-child) { box-shadow: inset 3px 0 var(--app-primary); }
.list :deep(.cell) { padding-inline: 8px; }
progress { display: block; width: 100%; height: 6px; appearance: none; border: 0; margin: 4px 0; color: var(--app-primary); overflow: hidden; border-radius: 6px; background: var(--el-fill-color-dark); }
progress.PARTIAL { color: var(--el-color-warning); }
progress::-webkit-progress-bar { background: var(--el-fill-color-dark); }
progress::-webkit-progress-value { background: currentColor; }
progress::-moz-progress-bar { background: currentColor; }
@media (max-width: 1100px) {
  .orders { height: auto; }
  .workspace { grid-template-columns: minmax(0, 1fr); grid-template-rows: 52dvh 70dvh; }
}
</style>
