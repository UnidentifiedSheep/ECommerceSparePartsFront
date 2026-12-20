<template>
  <CreateSaleDialog v-if="extended && draftSale" v-model="extended" :draft-sale="draftSale"
    :currencies="currencies" @created="finishIssue" />
  <el-dialog v-else v-model="open" class="order-dialog"
    width="min(1080px, 96vw)" align-center :before-close="guard.beforeClose" :close-on-click-modal="false">
    <template #header="{ titleId }">
      <div class="heading">
        <h2 :id="titleId">{{ t(issuing ? 'orders.issue' : order ? 'orders.edit' : 'orders.newTitle') }}</h2>
        <el-tag round type="info">{{ t(draft ? 'orders.draft' : 'orders.CONFIRMED') }}</el-tag>
      </div>
      <small v-if="issuing">{{ t('orders.saleNote', { currency: currency?.code ?? '' }) }}</small>
    </template>
    <el-form label-position="top" :disabled="busy" @submit.prevent>
      <div class="fields" :class="{ editing: order }">
        <el-form-item :label="t(order ? 'orders.organization' : 'sales.buyer')" required>
          <el-input v-if="order" :model-value="order.organization.name" disabled />
          <OrganizationSelector v-else v-model="party" :member-required="false" />
        </el-form-item>
        <el-form-item v-if="order" :label="t('sales.buyer')" :required="issuing">
          <el-select v-model="buyer" :disabled="!issuing && order.status !== 'PENDING'" clearable
            popper-class="order-members" :loading="loading && !members.length"
            @visible-change="$event ? scroll.attach() : scroll.detach()">
            <el-option v-for="user in members" :key="user.id" :label="user.label" :value="user.id" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('common.labels.currency')" required>
          <el-input v-if="issuing || hasIssued" :model-value="order?.currency.code" disabled />
          <el-select v-else v-model="currencyId">
            <el-option v-for="c in currencies" :key="c.id" :label="c.code" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('sales.storage')" :required="issuing">
          <StorageSelector v-model="storage" :auto-select-single="!order || issuing" />
        </el-form-item>
        <template v-if="issuing">
          <el-form-item :label="t('common.labels.date')" required>
            <el-date-picker v-model="date" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss.SSS" />
          </el-form-item>
          <el-form-item :label="t('common.labels.comment')"><el-input v-model="comment" /></el-form-item>
        </template>
      </div>
      <div class="toolbar">
        <h3>{{ t('sales.positions') }} <span>· {{ lines.length }}</span></h3>
        <span v-if="stockError" class="warning">{{ t('orders.stockError') }}</span>
        <span v-else-if="storage" class="muted">{{ t('orders.stock') }} · {{ storage }}</span>
        <el-button v-if="issuing" :disabled="!stocks.size" @click="fillAvailable">{{ t('orders.available') }}</el-button>
        <el-button v-else type="primary" plain :icon="Plus" @click="pick()">{{ t('sales.addProduct') }}</el-button>
      </div>
      <div class="scroll">
        <table>
          <thead><tr>
            <th>#</th>
            <th>{{ t('common.labels.product') }}</th>
            <th v-if="issuing">{{ t('orders.left') }}</th>
            <th v-if="storage">{{ t('orders.stock') }}</th>
            <th>{{ t(issuing ? 'orders.issueCount' : 'orders.shortCount') }}</th>
            <template v-if="!issuing">
              <th>{{ t('orders.price') }}</th>
              <th>{{ t('orders.discountedPrice') }}</th>
            </template>
            <th>{{ t('sales.amount') }}</th>
            <th v-if="!issuing" :aria-label="t('common.actions.delete')"></th>
          </tr></thead>
          <tbody>
            <tr v-if="!lines.length"><td colspan="8" class="empty">{{ t('orders.addHint') }}</td></tr>
            <tr v-for="(row, index) in lines" :key="row.id ?? 'new-' + index">
              <td class="muted">{{ index + 1 }}</td>
              <td class="product">
                <el-button v-if="!issuing && !row.issuedQuantity" type="primary" link :title="t('common.actions.change')" @click="pick(row)">{{ row.product.sku }}</el-button>
                <strong v-else>{{ row.product.sku }}</strong>
                <span class="muted"> · {{ row.product.producer.name }}</span>
                <div class="name">{{ row.product.name }}</div>
                <small v-if="issuing">{{ t('orders.unitPrice') }} · {{ money(row.effectivePrice) }}</small>
                <SaleComment v-if="issuing && row.id != null && quantity(row) > 0" compact
                  :model-value="lineComments[row.id] ?? ''" @update:model-value="lineComments[row.id] = $event"
                  :placeholder="t('sales.addComment')" :label="t('sales.itemCommentPlaceholder') + ' ' + row.product.sku" />
              </td>
              <td v-if="issuing">{{ row.remainingQuantity }}</td>
              <td v-if="storage" :class="{ warning: exceeds(row) }">{{ stocks.get(row.product.id) ?? '—' }}</td>
              <td class="qty">
                <el-input-number v-if="issuing && row.id != null" v-model="amounts[row.id]" :disabled="!row.remainingQuantity" :min="0"
                  :max="row.remainingQuantity" :controls="false" :precision="0" :aria-label="row.product.sku" />
                <el-input-number v-else v-model="row.count" :min="Math.max(1, row.issuedQuantity)" :controls="false" :precision="0" :aria-label="row.product.sku" />
                <small v-if="exceeds(row)" class="warning">{{ t('orders.over') }}</small>
                <small v-if="!issuing && row.issuedQuantity">{{ t('orders.issued') }} · {{ row.issuedQuantity }}</small>
              </td>
              <template v-if="!issuing">
                <td class="price">
                  <el-input-number v-model="row.unitPrice" :disabled="!!row.issuedQuantity" :controls="false" :precision="2"
                    :aria-label="t('orders.price') + ' ' + row.product.sku" placeholder="—" />
                  <small v-if="row.unitPrice == null" class="warning" :title="t('orders.unpriced')">{{ t('orders.needPrice') }}</small>
                </td>
                <td class="price">
                  <el-input-number v-model="row.discountedPrice" :disabled="!!row.issuedQuantity" :controls="false" :precision="2"
                    :aria-label="t('orders.discountedPrice') + ' ' + row.product.sku" placeholder="—" />
                </td>
              </template>
              <td class="sum">
                <strong>{{ money(lineTotal(row)) }}</strong>
              </td>
              <td v-if="!issuing"><el-button :icon="Delete" text :disabled="!!row.issuedQuantity" :aria-label="t('common.actions.delete')" @click="lines.splice(index, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </el-form>
    <div class="summary" role="status">
      <span v-if="warning" class="warning">{{ warning }}</span>
      <span v-else-if="unpriced" class="warning">{{ t('orders.noPrice', { count: unpriced }) }}</span>
      <span v-if="discount > 0" class="muted">{{ t('sales.discount') }} −{{ money(discount) }}</span>
      <span>{{ t(unpriced ? 'orders.partial' : 'orders.total') }} <strong>{{ money(total) }} {{ currency?.code }}</strong></span>
    </div>
    <template #footer>
      <div class="actions">
        <el-button :disabled="busy" @click="guard.requestClose">{{ t('common.actions.cancel') }}</el-button>
        <el-button v-if="issuing" :icon="Plus" :disabled="busy || !valid" @click="extended = true">
          {{ t('orders.extend') }}
        </el-button>
        <el-button :type="canConfirm && !unpriced ? 'default' : 'primary'" :disabled="!valid" :loading="busy" @click="issuing ? payment = true : save()">
          {{ t(issuing ? 'orders.continue' : draft ? 'orders.saveDraft' : 'common.actions.save') }}
        </el-button>
        <el-button v-if="canConfirm" type="primary" :disabled="!valid || !!unpriced" :loading="busy" @click="save(null, true)">
          {{ t('orders.saveConfirm') }}
        </el-button>
      </div>
    </template>
    <ProductSelectorDialog v-if="!issuing" v-model="picker" :storage-code="storage" default-stock-sort @select="add" />
    <DocumentPaymentDialog v-if="issuing && currency" v-model="payment" kind="sale" :currency="currency"
      :total="total ?? 0" :can-submit="valid" :save="save" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { Delete, Plus } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useI18n } from '@/i18n'
import { useDialogGuard } from '@/composables/useDialogGuard'
import { useSelectInfiniteScroll } from '@/composables/useSelectInfiniteScroll'
import OrganizationSelector from '@/components/selectors/OrganizationSelector.vue'
import StorageSelector from '@/components/selectors/StorageSelector.vue'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import SaleComment from '@/components/sales/SaleComment.vue'
import DocumentPaymentDialog from '@/components/common/DocumentPaymentDialog.vue'
import { getProductsAvailableStock } from '@/services/api/products'
import { usePermissions } from '@/composables/usePermissions'
import { changeOrderStatus, issueOrders, upsertOrder } from '@/services/api/orders'
import { getOrganizationMembers } from '@/services/api/organizations'
import { toLocalDateTimeInputValue, toUtcDateTimeString } from '@/utils/dateTime'
import { resolveDefaultCurrencyId } from '@/utils/defaultCurrency'
import { orderLineTotal, availableIssue, issueSelection, validOrderLine, type Order, type OrderLine } from '@/models/order'
import type { CurrencyModel } from '@/models/currencyModel'
import type { OrganizationSelection } from '@/models/organizationModel'
import type { ProductSearchModel } from '@/models/productSearchModel'

import type { OrderSaleDraft } from '@/models/orderSale'

const CreateSaleDialog = defineAsyncComponent(() => import('@/components/sales/CreateSaleDialog.vue'))
const props = defineProps<{ order?: Order; issuing: boolean; currencies: CurrencyModel[] }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [id: string, confirmationFailed: boolean] }>()
const { t, locale } = useI18n()
const party = ref<OrganizationSelection>()
const buyer = ref(props.order?.user?.id)
const storage = ref(props.order?.storage?.code)
const currencyId = ref(props.order?.currency.id ?? resolveDefaultCurrencyId(props.currencies))
watch(() => props.currencies, currencies => {
  currencyId.value ??= resolveDefaultCurrencyId(currencies)
})
const currency = computed(() => props.currencies.find(c => c.id === currencyId.value) ?? props.order?.currency)
const date = ref(toLocalDateTimeInputValue())
const comment = ref('')
const picker = ref(false)
const payment = ref(false)
const busy = ref(false)
type Draft = Pick<OrderLine, 'product' | 'issuedQuantity' | 'count' | 'unitPrice' | 'discountedPrice'> & Partial<Pick<OrderLine, 'id' | 'remainingQuantity' | 'effectivePrice'>>
const lines = ref<Draft[]>(props.order?.items.map(item => ({ ...item })) ?? [])
const lineComments = ref<Record<number, string>>({})
const amounts = ref<Record<number, number>>(Object.fromEntries(lines.value.map(item => [item.id, item.remainingQuantity ?? 0])))
const hasIssued = lines.value.some(line => line.issuedQuantity > 0)
const selection = computed(() => props.issuing && props.order ? issueSelection(props.order.items, amounts.value, lineComments.value) : undefined)
const { hasPermission } = usePermissions()
const draft = !props.order || props.order.status === 'PENDING'
const canConfirm = computed(() => draft && !props.issuing && hasPermission('ORDERS_CONFIRM'))
const stocks = ref(new Map<number, number>())
const stockError = ref(false)
watch([storage, () => lines.value.map(row => row.product.id)], async ([code, ids], _, cleanup) => {
  let stale = false
  cleanup(() => { stale = true })
  stocks.value = new Map()
  stockError.value = false
  if (!code || !ids.length) return
  try {
    const result = await getProductsAvailableStock(ids, code)
    if (!stale) stocks.value = result
  } catch {
    if (!stale) stockError.value = true
  }
}, { immediate: true })
function fillAvailable() {
  if (props.order) amounts.value = availableIssue(props.order.items, stocks.value)
}
function quantity(row: Draft) {
  return props.issuing && row.id != null ? amounts.value[row.id] ?? 0 : row.count ?? 0
}
const requested = computed(() => {
  const sums = new Map<number, number>()
  for (const row of lines.value) {
    const id = row.product.id
    sums.set(id, (sums.get(id) ?? 0) + Math.max(0, quantity(row) - (props.issuing ? 0 : row.issuedQuantity)))
  }
  return sums
})
function exceeds(row: Draft) {
  const stock = stocks.value.get(row.product.id)
  return stock != null && (requested.value.get(row.product.id) ?? 0) > stock
}
const formatter = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
function money(value?: number | null) {
  return value == null ? '—' : formatter.value.format(value)
}
function lineTotal(row: Draft) {
  return props.issuing
    ? orderLineTotal(quantity(row), row.effectivePrice)
    : orderLineTotal(quantity(row), row.unitPrice, row.discountedPrice)
}
const unpriced = computed(() => props.issuing ? 0 : lines.value.filter(row => row.unitPrice == null).length)
const discount = computed(() => lines.value.reduce((sum, row) => {
  if (row.discountedPrice == null || row.unitPrice == null) return sum
  return sum + Math.round((row.unitPrice - row.discountedPrice) * 100) * quantity(row)
}, 0) / 100)
const total = computed(() => {
  if (props.issuing) return selection.value?.total
  if (unpriced.value === lines.value.length) return
  return lines.value.reduce((sum, row) => sum + Math.round((lineTotal(row) ?? 0) * 100), 0) / 100
})
const warning = computed(() => {
  if (props.issuing) return !buyer.value || !storage.value || !date.value || !selection.value ? t('orders.issueHint') : ''
  if (lines.value.some(line => !validOrderLine(line, props.order?.status === 'CONFIRMED'))) return t('orders.invalid')
  return ''
})
const valid = computed(() => props.issuing ? !warning.value : Boolean((props.order || party.value) && currencyId.value && lines.value.length
  && lines.value.every(line => validOrderLine(line, props.order?.status === 'CONFIRMED'))))
const guard = useDialogGuard(open, busy, () => [party.value, buyer.value, storage.value, currencyId.value, date.value, comment.value, lines.value, amounts.value, lineComments.value])

let replacement: Draft | undefined
function pick(row?: Draft) {
  replacement = row
  picker.value = true
}
function add(product: ProductSearchModel) {
  const selected = { id: product.id, name: product.name, sku: product.sku, producer: { id: product.producerId, name: product.producerName ?? '' } }
  if (replacement) {
    if (replacement.product.id !== product.id) {
      replacement.product = selected
      replacement.unitPrice = null
      replacement.discountedPrice = null
    }
    return
  }
  lines.value.push({ product: selected,
    count: 1, unitPrice: null, discountedPrice: null, issuedQuantity: 0 })
}

const members = ref(props.order?.user ? [{ id: props.order.user.id, label: props.order.user.userName }] : [])
const loading = ref(false)
let page = 0
let more = true
async function loadMembers() {
  if (!props.order || loading.value || !more) return
  loading.value = true
  try {
    const { members: batch } = await getOrganizationMembers({ organizationId: props.order.organization.id, page, limit: 50 })
    if (!page && batch.length === 1 && !buyer.value && props.issuing) buyer.value = batch[0]!.user.id
    for (const { user } of batch) {
      if (!members.value.some(item => item.id === user.id)) members.value.push({ id: user.id, label: [user.surname, user.name, user.userName].filter(Boolean).join(' ') })
    }
    page++
    more = batch.length === 50
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : t('orders.failed')) }
  finally { loading.value = false }
}
const scroll = useSelectInfiniteScroll('order-members', loadMembers)
if (props.order && (props.issuing || props.order.status === 'PENDING')) void loadMembers()

const extended = ref(false)
const draftSale = computed<OrderSaleDraft | undefined>(() => {
  const order = props.order
  if (!props.issuing || !order || !buyer.value || !storage.value || !selection.value) return
  const { id, rowVersion, createdAt, currency } = order
  return {
    buyer: { organization: order.organization, member: { user: { id: buyer.value } } },
    buyerName: members.value.find(user => user.id === buyer.value)?.label ?? '',
    currencyId: currency.id, storageCode: storage.value, comment: comment.value, saleDateTime: date.value,
    choices: order.items.flatMap(item => {
      const count = amounts.value[item.id]
      if (!count || !item.remainingQuantity) return []
      return [{ line: { ...item, order: { id, rowVersion, createdAt, currency } }, count, comment: lineComments.value[item.id] }]
    }),
  }
})
function finishIssue() {
  guard.markClean()
  open.value = false
  emit('saved', props.order!.id, false)
}

async function save(amount: number | null = null, confirm = false) {
  if (busy.value || !valid.value) return
  busy.value = true
  try {
    const order = props.order
    const result = props.issuing && order && selection.value
      ? await issueOrders({
        organizationId: order.organization.id, buyerUserId: buyer.value!, storageCode: storage.value!,
        orders: [{ orderId: order.id, rowVersion: order.rowVersion, items: selection.value.lines }],
        saleDateTime: toUtcDateTimeString(date.value), comment: comment.value.trim() || null,
        payedSum: amount, forcePayment: true,
      })
      : await upsertOrder({
        id: order?.id, rowVersion: order?.rowVersion, organizationId: order?.organization.id ?? party.value!.organization.id,
        userId: order ? buyer.value || null : party.value?.member?.user.id, currencyId: currencyId.value!, storageCode: storage.value || null,
        items: lines.value.map(line => ({ id: line.id, productId: line.product.id, count: line.count, unitPrice: line.unitPrice ?? null, discountedPrice: line.discountedPrice ?? null })),
      })
    let confirmationFailed = false
    if (confirm && !props.issuing) {
      try {
        await changeOrderStatus({ orderId: result.id, rowVersion: result.rowVersion }, 'confirm')
      } catch (error) {
        confirmationFailed = true
        ElMessage.error([t('orders.confirmFailed'), error instanceof Error ? error.message : ''].join(' · '))
      }
    }
    guard.markClean()
    open.value = false
    emit('saved', props.issuing ? order!.id : result.id, confirmationFailed)
  } catch (error) {
    if (props.issuing) throw error
    ElMessage.error(error instanceof Error ? error.message : t('orders.failed'))
  } finally { busy.value = false }
}
</script>

<style scoped>
:global(.el-dialog.order-dialog) { padding: 0; border-radius: 12px; }
:global(.order-dialog > .el-dialog__header) { padding: 16px 44px 16px 20px; border-bottom: 1px solid var(--el-border-color-lighter); }
:global(.order-dialog > .el-dialog__body) { padding: 16px 20px; }
:global(.order-dialog > .el-dialog__footer) { padding: 14px 20px; border-top: 1px solid var(--el-border-color-lighter); }
.heading, .toolbar, .summary, .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
h2, h3 { margin: 0; color: var(--el-text-color-primary); font-size: 18px; font-weight: 600; }
h3 { font-size: 15px; margin-right: auto; }
h3 span { color: var(--app-text-muted); font-weight: 400; }
.fields { display: grid; grid-template-columns: minmax(0, 5fr) minmax(120px, 1.5fr) minmax(0, 3fr); gap: 0 16px; }
.fields.editing { grid-template-columns: minmax(0, 3fr) minmax(0, 3fr) minmax(110px, 1fr) minmax(0, 2fr); }
.fields.editing > :nth-child(n+5) { grid-column: span 2; }
.fields :deep(.el-form-item__content) { min-width: 0; }
.fields :deep(.el-form-item__label) { font-size: 13px; font-weight: 500; margin-bottom: 6px; }
.scroll { overflow: auto; max-height: clamp(150px, 100dvh - 420px, 46dvh); margin-top: 10px; border: 1px solid var(--el-border-color-light); border-radius: 8px; }
table { width: 100%; border-spacing: 0; font-variant-numeric: tabular-nums; color: var(--el-text-color-primary); }
th, td { padding: 10px 9px; text-align: right; white-space: nowrap; }
th { position: sticky; top: 0; background: var(--el-fill-color-light); z-index: 2; font-size: 12px; text-transform: uppercase; letter-spacing: .03em; color: var(--el-text-color-regular); }
td { border-top: 1px solid var(--el-border-color-lighter); }
td.empty { text-align: center; padding: 24px; white-space: normal; color: var(--app-text-muted); }
th:nth-child(2), .product { text-align: left; }
.product { min-width: 200px; white-space: normal; overflow-wrap: anywhere; }
.product .el-button { font-weight: 600; padding: 0; }
.name { margin-top: 3px; font-size: 13px; color: var(--el-text-color-regular); }
.qty { width: 118px; }
.price { width: 142px; }
.sum { min-width: 96px; }
.el-input-number { width: 100%; min-width: 76px; }
.price .el-input-number { min-width: 112px; }
.el-input-number :deep(.el-input__inner) { text-align: right; font-variant-numeric: tabular-nums; }
small, .muted { font-size: 12px; color: var(--app-text-muted); }
small { display: block; margin-top: 4px; white-space: normal; }
.warning { color: var(--el-color-warning-dark-2); }
.summary, .actions { justify-content: flex-end; }
.summary { gap: 18px; padding-top: 16px; font-variant-numeric: tabular-nums; }
.summary strong { font-size: 18px; color: var(--el-text-color-primary); margin-left: 6px; }
.summary .warning { margin-right: auto; font-size: 13px; }
.actions .el-button { margin: 0; }
@media (max-width: 800px) {
  .fields, .fields.editing { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fields:not(.editing) > :first-child { grid-column: span 2; }
  .summary { gap: 8px; }
}
</style>
