<template>
  <el-dialog v-model="open" :title="t(issuing ? 'orders.issue' : order ? 'orders.edit' : 'orders.create')"
    width="min(1040px, 96vw)" align-center :before-close="guard.beforeClose" :close-on-click-modal="false">
    <el-form label-position="top" :disabled="busy" @submit.prevent>
      <div class="fields">
        <el-form-item :label="t('orders.organization')" required>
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
        <el-form-item :label="t('sales.storage')" :required="issuing">
          <StorageSelector v-model="storage" :auto-select-single="!order || issuing" />
        </el-form-item>
        <el-form-item :label="t('common.labels.currency')" required>
          <el-input v-if="issuing || hasIssued" :model-value="order?.currency.code" disabled />
          <el-select v-else v-model="currencyId">
            <el-option v-for="c in currencies" :key="c.id" :label="c.code" :value="c.id" />
          </el-select>
        </el-form-item>
        <template v-if="issuing">
          <el-form-item :label="t('common.labels.date')" required>
            <el-date-picker v-model="date" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss.SSS" />
          </el-form-item>
          <el-form-item :label="t('common.labels.comment')"><el-input v-model="comment" /></el-form-item>
        </template>
      </div>
      <div class="line-tools">
        <strong>{{ t('orders.contents') }}</strong>
        <el-button v-if="!issuing" plain type="primary" @click="pick()">{{ t('sales.addProduct') }}</el-button>
        <span v-else>{{ t('orders.skip') }}</span>
      </div>
      <el-table :data="lines" max-height="42vh" :empty-text="t('orders.addHint')">
        <el-table-column :label="t('common.labels.product')" min-width="200">
          <template #default="{ row }">
            <el-button v-if="!issuing && !row.issuedQuantity" type="primary" link :title="t('common.actions.change')" @click="pick(row)">{{ row.product.sku }}</el-button>
            <strong v-else>{{ row.product.sku }}</strong> · {{ row.product.producer.name }}
            <div class="muted">{{ row.product.name }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="issuedQuantity" :label="t('orders.issued')" width="95" align="right" />
        <el-table-column v-if="issuing" prop="remainingQuantity" :label="t('orders.left')" width="98" align="right" />
        <el-table-column :label="t(issuing ? 'orders.issueCount' : 'orders.count')" width="120">
          <template #default="{ row }">
            <el-input-number v-if="issuing" v-model="amounts[row.id]" :disabled="!row.remainingQuantity" :min="0"
              :max="row.remainingQuantity" :controls="false" :precision="0" :aria-label="row.product.sku" />
            <el-input-number v-else v-model="row.count" :min="Math.max(1, row.issuedQuantity)" :controls="false" :precision="0" :aria-label="row.product.sku" />
          </template>
        </el-table-column>
        <el-table-column v-if="issuing" :label="t('orders.price')" align="right">
          <template #default="{ row }">{{ row.effectivePrice?.toLocaleString(locale) }}</template>
        </el-table-column>
        <template v-else>
          <el-table-column v-for="key in priceKeys" :key="key" :label="t('orders.' + key)" min-width="145">
            <template #default="{ row }">
              <el-input-number v-model="row[key]" :disabled="!!row.issuedQuantity" :controls="false" :precision="2"
                :aria-label="t('orders.' + key) + ' ' + row.product.sku" placeholder="—" />
            </template>
          </el-table-column>
          <el-table-column width="50">
            <template #default="{ row, $index }">
              <el-button :icon="Delete" text :disabled="!!row.issuedQuantity" :aria-label="t('common.actions.delete')" @click="lines.splice($index, 1)" />
            </template>
          </el-table-column>
        </template>
      </el-table>
    </el-form>
    <p v-if="warning" class="warning" role="status">{{ warning }}</p>
    <template #footer>
      <div class="line-tools">
        <strong>{{ t('orders.total') }} · {{ total?.toLocaleString(locale) ?? '—' }} {{ currency?.code }}</strong>
        <div>
          <el-button :disabled="busy" @click="guard.requestClose">{{ t('common.actions.cancel') }}</el-button>
          <el-button type="primary" :disabled="!valid" :loading="busy" @click="issuing ? payment = true : save()">
            {{ t(issuing ? 'orders.continue' : 'common.actions.save') }}
          </el-button>
        </div>
      </div>
    </template>
    <ProductSelectorDialog v-if="!issuing" v-model="picker" :storage-code="storage" default-stock-sort @select="add" />
    <DocumentPaymentDialog v-if="issuing && currency" v-model="payment" kind="sale" :currency="currency"
      :total="total ?? 0" :can-submit="valid" :save="save" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Delete } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useI18n } from '@/i18n'
import { useDialogGuard } from '@/composables/useDialogGuard'
import { useSelectInfiniteScroll } from '@/composables/useSelectInfiniteScroll'
import OrganizationSelector from '@/components/selectors/OrganizationSelector.vue'
import StorageSelector from '@/components/selectors/StorageSelector.vue'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import DocumentPaymentDialog from '@/components/common/DocumentPaymentDialog.vue'
import { issueOrder, upsertOrder } from '@/services/api/orders'
import { getOrganizationMembers } from '@/services/api/organizations'
import { toLocalDateTimeInputValue, toUtcDateTimeString } from '@/utils/dateTime'
import { resolveDefaultCurrencyId } from '@/utils/defaultCurrency'
import { issueSelection, validOrderLine, type Order, type OrderLine } from '@/models/order'
import type { CurrencyModel } from '@/models/currencyModel'
import type { OrganizationSelection } from '@/models/organizationModel'
import type { ProductSearchModel } from '@/models/productSearchModel'

const props = defineProps<{ order?: Order; issuing: boolean; currencies: CurrencyModel[] }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [id: string] }>()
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
const priceKeys = ['unitPrice', 'discountedPrice'] as const
type Draft = Pick<OrderLine, 'product' | 'issuedQuantity' | 'count' | 'unitPrice' | 'discountedPrice'> & Partial<Pick<OrderLine, 'id' | 'remainingQuantity' | 'effectivePrice'>>
const lines = ref<Draft[]>(props.order?.items.map(item => ({ ...item })) ?? [])
const amounts = ref<Record<number, number>>(Object.fromEntries(lines.value.map(item => [item.id, item.remainingQuantity ?? 0])))
const hasIssued = lines.value.some(line => line.issuedQuantity > 0)
const selection = computed(() => props.issuing && props.order ? issueSelection(props.order.items, amounts.value) : undefined)
const total = computed(() => {
  if (props.issuing) return selection.value?.total
  if (lines.value.some(line => line.unitPrice == null)) return
  return lines.value.reduce((sum, line) => sum + Math.round((line.discountedPrice ?? line.unitPrice ?? 0) * line.count * 100), 0) / 100
})
const warning = computed(() => {
  if (props.issuing) return !buyer.value || !storage.value || !date.value || !selection.value ? t('orders.issueHint') : ''
  if (lines.value.some(line => !validOrderLine(line, props.order?.status === 'CONFIRMED'))) return t('orders.invalid')
  return lines.value.some(line => line.unitPrice == null) ? t('orders.unpriced') : ''
})
const valid = computed(() => props.issuing ? !warning.value : Boolean((props.order || party.value) && currencyId.value && lines.value.length
  && lines.value.every(line => validOrderLine(line, props.order?.status === 'CONFIRMED'))))
const guard = useDialogGuard(open, busy, () => [party.value, buyer.value, storage.value, currencyId.value, date.value, comment.value, lines.value, amounts.value])

let replacement: Draft | undefined
function pick(row?: Draft) {
  replacement = row
  picker.value = true
}
function add(product: ProductSearchModel) {
  const selected = { id: product.id, name: product.name, sku: product.sku, producer: { name: product.producerName ?? '' } }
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

async function save(amount: number | null = null) {
  if (busy.value || !valid.value) return
  busy.value = true
  try {
    const order = props.order
    const id = props.issuing && order && selection.value
      ? await issueOrder({
        orderId: order.id, rowVersion: order.rowVersion, buyerUserId: buyer.value!, storageCode: storage.value,
        saleDateTime: toUtcDateTimeString(date.value), items: selection.value.lines, comment: comment.value.trim() || null,
        payedSum: amount, forcePayment: true,
      })
      : await upsertOrder({
        id: order?.id, rowVersion: order?.rowVersion, organizationId: order?.organization.id ?? party.value!.organization.id,
        userId: order ? buyer.value || null : party.value?.member?.user.id, currencyId: currencyId.value!, storageCode: storage.value || null,
        items: lines.value.map(line => ({ id: line.id, productId: line.product.id, count: line.count, unitPrice: line.unitPrice ?? null, discountedPrice: line.discountedPrice ?? null })),
      })
    guard.markClean()
    open.value = false
    emit('saved', id)
  } catch (error) {
    if (props.issuing) throw error
    ElMessage.error(error instanceof Error ? error.message : t('orders.failed'))
  } finally { busy.value = false }
}
</script>

<style scoped>
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr)); gap: 0 12px; }
.fields :deep(.el-form-item__content) { min-width: 0; }
.line-tools { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.muted, .line-tools span { font-size: 13px; color: var(--app-text-muted); }
.warning { color: var(--el-color-warning-dark-2); margin: 10px 0 0; }
.el-input-number { width: 100%; }
</style>
