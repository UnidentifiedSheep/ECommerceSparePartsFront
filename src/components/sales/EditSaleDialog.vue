<template>
  <el-dialog v-model="isOpen" class="sale-editor-dialog" width="min(1480px, 97vw)" align-center
    :show-close="false" :before-close="closeGuard.beforeClose">
    <template #header>
      <div class="dialog-heading">
        <div class="min-w-0">
          <h2>{{ t('sales.editTitle', { date: sale ? formatDate(sale.saleDatetime) : '' }) }}</h2>
        </div>
        <el-button :icon="Close" circle text :disabled="isSaving" @click="closeGuard.requestClose" />
      </div>
    </template>

    <DocumentChangeNotice
      :change="conflict.change.value"
      :check-failed="conflict.checkFailed.value"
      :loading="reloadingDocument || conflict.checking.value"
      @retry="conflict.verify"
      @reload="reloadDocument"
    />
    <div ref="lineNavigationRoot" class="editor-root" @keydown="lineNavigation.onKeydown">
      <SaleEditor v-if="isOpen" v-model:items="form.items" v-model:currency-id="form.currencyId"
        v-model:date="form.saleDateTime" v-model:comment="form.comment" v-model:discount="saleDiscount"
        v-model:apply-all="form.applySaleDiscountToAll" :currencies="currencies" :selection="selectedHistoryItemIndex"
        :stock-loading="isStockLoading" :stock-error="hasStockError"
        :disabled="isSaving || reloadingDocument" :locked="hasOrderItems" can-discount :has-storage="!!sale?.storageCode"
        :stock="availableProductStock" :empty="t('sales.editNoPositionsHint')"
        @add="productSelectorOpen = true" @select="selectHistoryItem" @remove="removeItem"
        @batches="openStorageBatches" @mode="onItemDiscountModeChange">
        <template #buyer><el-input :model-value="buyerName" disabled /></template>
        <template #storage><el-input :model-value="sale?.storageCode ?? ''" disabled /></template>
        <template #notice><small v-if="hasOrderItems" class="order-note">{{ t('orders.locked') }}</small></template>
        <template #product="{ item }">
          <small v-if="item.id == null">{{ t('sales.draftPosition') }}</small>
          <small v-else-if="hasDuplicateProduct(item.product.id)">{{ t('sales.separatePosition') }} #{{ item.id }}</small>
          <RouterLink v-if="item.fulfillment" class="source" :to="{ name: 'orders', query: { orderId: item.fulfillment.order.id } }"
            target="_blank" rel="noopener" @click.stop>{{ t('orders.fromOrder') }} #{{ item.fulfillment.order.id.slice(-6) }} ↗</RouterLink>
        </template>
        <template #quantity="{ item }">
          <small v-if="item.fulfillment" :class="{ error: overOrderLimit(item) }">
            <template v-if="overOrderLimit(item) || !item.count || item.count === item.fulfillment.quantity">
              {{ t('orders.limit', { count: item.fulfillment.maxQuantity }) }}
            </template>
            <template v-else>
              {{ t(item.count < item.fulfillment.quantity ? 'orders.returnCount' : 'orders.issueExtra', { count: Math.abs(item.count - item.fulfillment.quantity) }) }}
            </template>
          </small>
        </template>
        <template #history="{ visible, close }">
          <ProductSaleHistoryPanel
            :model-value="visible" @update:model-value="close()"
            :product="selectedHistoryItem?.product"
            :storage-code="props.sale?.storageCode"
            :preferred-organization-id="props.sale?.organization.id"
            :currency-id="form.currencyId"
            :currency-sign="selectedCurrency?.currencySign"
            :selected-price="selectedHistoryItem ? effectivePriceWithDiscount(selectedHistoryItem) : undefined"
            :quantity="selectedHistoryItem?.count"
            :selection-key="selectedHistoryItemIndex ?? undefined"
            :disabled="isSaving || reloadingDocument"
            :read-only="!!selectedHistoryItem?.fulfillment"
            @apply-price="applyHistoryPrice"
            @apply-recommended-price="applyRecommendedPrice"
          />
        </template>
      </SaleEditor>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="summary">

          <span>{{ itemsSummary }}</span>
        </div>
        <div v-if="totalDiscount > 0" class="savings">
          {{ t('sales.beforeDiscount') }} {{ formatCurrency(totalWithoutDiscount) }} · {{ t('sales.discount') }} −{{ formatCurrency(totalDiscount) }}
        </div>
        <strong>{{ t('orders.total') }} {{ formatCurrency(saleTotal, selectedCurrency?.code) }}</strong>
        <div class="footer-actions">
          <el-button :disabled="isSaving" @click="closeGuard.requestClose">{{ t('common.actions.cancel') }}</el-button>
          <el-button type="primary" :disabled="!canSave" :loading="isSaving" @click="save()">
            {{ t('common.actions.save') }}
          </el-button>
        </div>
      </div>
    </template>

    <ProductSelectorDialog v-model="productSelectorOpen" :storage-code="props.sale?.storageCode" default-stock-sort @select="addProduct" @closed="lineNavigation.focusPending" />
    <StorageContentBatchesDialog
      v-model="storageBatchesOpen"
      :storage-code="props.sale?.storageCode"
      :product-id="storageBatchesProduct?.id"
      :product-name="storageBatchesProduct?.name"
      :product-sku="storageBatchesProduct?.sku"
    />
  </el-dialog>
</template>

<script setup lang="ts">
import { useDialogGuard } from '@/composables/useDialogGuard'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import ProductSaleHistoryPanel from '@/components/sales/ProductSaleHistoryPanel.vue'
import type { AppliedPriceRecommendation } from '@/services/api/priceRecommendation'
import StorageContentBatchesDialog from '@/components/sales/StorageContentBatchesDialog.vue'
import type { CurrencyModel } from '@/models/currencyModel.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import type { SaleContentModel, SaleModel } from '@/models/saleModel.ts'
import { getProductAvailableStock, getProductsAvailableStock } from '@/services/api/products.ts'
import { editSale, getSale, getSaleContent, type ProductSaleHistoryModel } from '@/services/api/sales.ts'
import DocumentChangeNotice from '@/components/common/DocumentChangeNotice.vue'
import { useDocumentLineNavigation } from '@/composables/useDocumentLineNavigation'
import SaleEditor from './SaleEditor.vue'
import { checkSaleEdit } from '@/services/graphql/documentEditCheck'
import { usePermissions } from '@/composables/usePermissions'
import { useDocumentEditConflict } from '@/composables/useDocumentEditConflict'
import { formatLocalDateTime, toLocalDateTimeInputValue } from '@/utils/dateTime.ts'
import { resolveDefaultCurrencyId } from '@/utils/defaultCurrency.ts'
import { ApiError } from '@/models/errorModel'
import { useI18n } from '@/i18n'

type DiscountMode = 'Manual' | 'Sale'

interface EditSaleProductForm {
  id: number
  sku: string
  name: string
  producerName?: string
}

interface EditSaleItemForm {
  fulfillment?: SaleContentModel['orderFulfillment']
  id?: number | null
  product: EditSaleProductForm
  availableStock: number
  count: number
  price: number
  priceWithDiscount?: number
  discountMode: DiscountMode
  comment: string
}

const props = defineProps<{
  sale?: SaleModel
  content: SaleContentModel[]
  currencies: CurrencyModel[]
}>()

const { locale, t } = useI18n()
const isOpen = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  updated: [saleId: string]
  reloaded: [sale: SaleModel, content: SaleContentModel[]]
}>()

const productSelectorOpen = ref(false)
const lineNavigation = useDocumentLineNavigation(() => productSelectorOpen.value)
const lineNavigationRoot = lineNavigation.root
const storageBatchesOpen = ref(false)
const storageBatchesProduct = ref<EditSaleProductForm>()
const selectedHistoryItemIndex = ref<number | null>(null)
const isSaving = ref(false)
const reloadingDocument = ref(false)
const { canReadOrders } = usePermissions()
const conflict = useDocumentEditConflict(
  'sale',
  () => isOpen.value ? props.sale?.id : undefined,
  () => isSaving.value,
  () => checkSaleEdit(props.sale!),
  () => props.sale?.rowVersion,
)
const isStockLoading = ref(false)
const saleDiscount = ref(0)
const initialCountsByProductId = ref<Record<number, number>>({})
let stockRequestId = 0

const form = reactive({
  currencyId: undefined as number | undefined,
  saleDateTime: toLocalDateTimeInputValue(new Date()),
  comment: '',
  applySaleDiscountToAll: false,
  items: [] as EditSaleItemForm[],
})

const hasOrderItems = computed(() => form.items.some(item => item.fulfillment))
const selectedCurrency = computed(() => (
  props.currencies.find((currency) => currency.id === form.currencyId)
))
const selectedHistoryItem = computed(() => (
  selectedHistoryItemIndex.value === null
    ? undefined
    : form.items[selectedHistoryItemIndex.value]
))

const buyerName = computed(() => {
  if (!props.sale) return '—'
  const memberName = `${props.sale.buyer.surname} ${props.sale.buyer.name}`.trim()
  return `${props.sale.organization.name} · ${memberName}`
})

const saleTotal = computed(() => (
  form.items.reduce((sum, item) => sum + item.count * effectivePriceWithDiscount(item), 0)
))

const totalWithoutDiscount = computed(() => (
  form.items.reduce((sum, item) => sum + item.count * item.price, 0)
))

const totalDiscount = computed(() => (
  Math.max(totalWithoutDiscount.value - saleTotal.value, 0)
))

const totalItemCount = computed(() => (
  form.items.reduce((sum, item) => sum + item.count, 0)
))

const itemsSummary = computed(() => {
  return form.items.length === 0
    ? t('sales.addItemsHint')
    : t('sales.itemsSummary', { positions: form.items.length, count: totalItemCount.value })
})

const canSave = computed(() => (
  !conflict.change.value && !conflict.checking.value && !conflict.checkFailed.value && !reloadingDocument.value &&
  !!props.sale
  && props.sale.state !== 'Deleted'
  && !!form.currencyId
  && form.saleDateTime !== ''
  && form.items.length > 0
  && form.items.every((item) => (
    item.product.id > 0
    && Number.isInteger(item.count) && item.count > 0 && !overOrderLimit(item)
    && !hasStockError(item)
    && item.price > 0
    && effectivePriceWithDiscount(item) > 0
    && effectivePriceWithDiscount(item) <= item.price
  ))
))
const closeGuard = useDialogGuard(isOpen, isSaving, formSnapshot)

function resetForm() {
  form.currencyId = props.sale?.currency.id ?? resolveDefaultCurrencyId(props.currencies)
  form.saleDateTime = props.sale
    ? toLocalDateTimeInputValue(new Date(props.sale.saleDatetime))
    : toLocalDateTimeInputValue(new Date())
  form.comment = props.sale?.comment ?? ''
  form.applySaleDiscountToAll = false
  initialCountsByProductId.value = props.content.reduce<Record<number, number>>((acc, item) => {
    if (item.product.id === undefined) return acc
    acc[item.product.id] = (acc[item.product.id] ?? 0) + item.count
    return acc
  }, {})
  form.items = props.content
    .filter((item) => item.product.id !== undefined)
    .map((item) => {
      const priceWithDiscount = item.discountedPrice
      return {
        id: item.id,
        fulfillment: item.orderFulfillment,
        product: {
          id: item.product.id!,
          sku: item.product.sku ?? '',
          name: item.product.name ?? t('sales.unnamed'),
          producerName: item.product.producerName,
        },
        availableStock: 0,
        count: item.count,
        price: item.originalPrice,
        priceWithDiscount,
        discountMode: 'Manual',
        comment: item.comment ?? '',
      }
    })
  selectedHistoryItemIndex.value = form.items.length > 0 ? 0 : null
  saleDiscount.value = 0
  closeGuard.markClean()
  void loadCurrentProductStocks()
}

async function loadCurrentProductStocks() {
  const ids = [...new Set(form.items.map((item) => item.product.id))]
  const requestId = ++stockRequestId
  const storageCode = props.sale?.storageCode

  if (ids.length === 0 || !storageCode) return

  isStockLoading.value = true
  try {
    const stocksById = await getProductsAvailableStock(ids, storageCode)
    if (requestId !== stockRequestId) return
    form.items.forEach((item) => {
      item.availableStock = stocksById.get(item.product.id) ?? item.availableStock
    })
  } catch (error) {
    if (requestId === stockRequestId) {
      ElMessage.error(error instanceof Error ? error.message : t('sales.loadStockError'))
    }
  } finally {
    if (requestId === stockRequestId) {
      isStockLoading.value = false
    }
  }
}

async function addProduct(product: ProductSearchModel) {
  const storageStock = await loadProductStorageStock(product.id)
  if (storageStock <= 0) {
    ElMessage.warning(t('sales.noStock'))
    return
  }

  const selectedCount = selectedProductCountById(product.id)
  const initialCount = initialProductCountById(product.id)
  if (selectedCount >= storageStock + initialCount) {
    ElMessage.warning(t('sales.allStockAdded'))
    return
  }

  form.items.push({
    id: null,
    product: {
      id: product.id,
      sku: product.sku,
      name: product.name,
      producerName: product.producerName,
    },
    availableStock: storageStock,
    count: 1,
    price: 0,
    priceWithDiscount: undefined,
    discountMode: form.applySaleDiscountToAll ? 'Sale' : 'Manual',
    comment: '',
  })
  selectedHistoryItemIndex.value = form.items.length - 1
  applyDiscountModesToItems()
  void lineNavigation.focusQuantity(form.items.length - 1)
}

async function loadProductStorageStock(productId: number) {
  if (!props.sale?.storageCode) return 0

  try {
    const resp = await getProductAvailableStock(productId, props.sale.storageCode)
    return resp.availableStock
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('sales.loadStockError'))
    return 0
  }
}

async function removeItem(index: number) {
  const item = form.items[index]
  if (item?.fulfillment) {
    try {
      await ElMessageBox.confirm(t('orders.removeLine', { sku: item.product.sku, count: item.fulfillment.quantity }), t('common.actions.delete'), {
        type: 'warning', confirmButtonText: t('common.actions.delete'), cancelButtonText: t('common.actions.cancel'),
      })
    } catch { return }
    if (!isOpen.value || isSaving.value || form.items[index] !== item) return
  }
  form.items.splice(index, 1)
  if (form.items.length === 0) {
    selectedHistoryItemIndex.value = null
    return
  }

  if (selectedHistoryItemIndex.value === index) {
    selectedHistoryItemIndex.value = Math.min(index, form.items.length - 1)
  } else if (
    selectedHistoryItemIndex.value !== null
    && selectedHistoryItemIndex.value > index
  ) {
    selectedHistoryItemIndex.value -= 1
  }
}

function selectHistoryItem(index: number) {
  selectedHistoryItemIndex.value = index
}

function applyHistoryPrice(entry: ProductSaleHistoryModel) {
  const item = selectedHistoryItem.value
  if (!item || item.fulfillment || isSaving.value || entry.currencyId !== form.currencyId) return
  item.price = entry.originalPrice
  item.priceWithDiscount = entry.discountedPrice
  item.discountMode = 'Manual'
}

function applyRecommendedPrice(value: AppliedPriceRecommendation) {
  const item = selectedHistoryItem.value
  if (!item || item.fulfillment || isSaving.value || value.productId !== item.product.id || value.currencyId !== form.currencyId
    || value.storageCode !== props.sale?.storageCode || value.quantity !== item.count || value.selectionKey !== selectedHistoryItemIndex.value) return
  item.discountMode = 'Manual'
  item.price = value.unitPrice
  item.priceWithDiscount = undefined
}

function openStorageBatches(item: EditSaleItemForm) {
  if (!props.sale?.storageCode) return
  storageBatchesProduct.value = item.product
  storageBatchesOpen.value = true
}

function effectivePriceWithDiscount(item: EditSaleItemForm) {
  return item.priceWithDiscount ?? item.price
}

function calculateSaleDiscountPrice(price: number) {
  if (price <= 0) return undefined
  return Math.max(roundMoney(price * (1 - saleDiscount.value)), 0)
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100
}

function applyDiscountModesToItems() {
  form.items.forEach((item) => {
    if (!item.fulfillment && item.discountMode === 'Sale') {
      item.priceWithDiscount = calculateSaleDiscountPrice(item.price)
    }
  })
}

function fillMissingManualDiscountPrices() {
  form.items.forEach((item) => {
    if (item.priceWithDiscount === undefined) {
      item.priceWithDiscount = item.price
    }
  })
}

function onItemDiscountModeChange(item: EditSaleItemForm) {
  if (item.discountMode === 'Sale') {
    item.priceWithDiscount = calculateSaleDiscountPrice(item.price)
    return
  }

  item.priceWithDiscount = undefined
}

function selectedProductCountById(productId: number) {
  return form.items.reduce((sum, item) => (
    item.product.id === productId ? sum + item.count : sum
  ), 0)
}

function hasDuplicateProduct(productId: number) {
  return form.items.filter((item) => item.product.id === productId).length > 1
}

function initialProductCountById(productId: number) {
  return initialCountsByProductId.value[productId] ?? 0
}

function otherItemsProductCount(item: EditSaleItemForm) {
  return form.items.reduce((sum, current) => (
    current !== item && current.product.id === item.product.id ? sum + current.count : sum
  ), 0)
}

function availableProductStock(item: EditSaleItemForm) {
  return item.availableStock + initialProductCountById(item.product.id)
}

function availableStockForItem(item: EditSaleItemForm) {
  return Math.max(availableProductStock(item) - otherItemsProductCount(item), 0)
}

function overOrderLimit(item: EditSaleItemForm) {
  return !!item.fulfillment && item.count > item.fulfillment.maxQuantity
}

function hasStockError(item: EditSaleItemForm) {
  return item.count > availableStockForItem(item)
}

function formatDate(value?: string | null) {
  return formatLocalDateTime(value, t('sales.noData'))
}

function formatCurrency(value: number, sign?: string) {
  return `${value.toLocaleString(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${sign ?? ''}`.trim()
}

function formSnapshot() {
  return JSON.stringify({
    currencyId: form.currencyId,
    saleDateTime: form.saleDateTime,
    comment: form.comment,
    applySaleDiscountToAll: form.applySaleDiscountToAll,
    items: form.items.map((item) => ({
      id: item.id,
      productId: item.product.id,
      count: item.count,
      price: item.price,
      priceWithDiscount: item.priceWithDiscount,
      discountMode: item.discountMode,
      comment: item.comment,
    })),
  })
}

async function reloadDocument() {
  if (reloadingDocument.value || isSaving.value || !props.sale || conflict.change.value === 'deleted') return
  try { await ElMessageBox.confirm(t('common.live.reloadConfirm'), t('common.messages.unsavedTitle'), { type: 'warning', confirmButtonText: t('common.live.reloadDocument'), cancelButtonText: t('common.actions.cancel') }) } catch { return }
  if (!isOpen.value || !props.sale) return
  const id = props.sale.id
  const version = conflict.version()
  reloadingDocument.value = true
  try {
    const [document, content] = await Promise.all([getSale(id), getSaleContent(id, canReadOrders.value)])
    if (!isOpen.value || props.sale?.id !== id) return
    emit('reloaded', document.sale, content.contents)
    await nextTick()
    resetForm()
    conflict.acknowledge(version)
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : t('sales.loadContentError')) }
  finally { reloadingDocument.value = false }
}

async function save() {
  if (!canSave.value || !props.sale || !form.currencyId || isSaving.value) return

  fillMissingManualDiscountPrices()
  isSaving.value = true
  try {
    await editSale(props.sale.id, props.sale.rowVersion, {
      currencyId: form.currencyId,
      saleDateTime: form.saleDateTime,
      content: form.items.map((item) => ({
        id: item.id ?? null,
        productId: item.product.id,
        count: item.count,
        price: item.price,
        priceWithDiscount: effectivePriceWithDiscount(item),
        comment: item.comment.trim() || null,
      })),
      comment: form.comment.trim() || null,
    })

    ElNotification({
      title: t('common.labels.success'),
      message: t('sales.updated'),
      type: 'success',
    })

    isOpen.value = false
    emit('updated', props.sale.id)
  } catch (error) {
    if (error instanceof ApiError && error.type === 'NotEnoughCountOnStorageException') {
      await loadCurrentProductStocks()
    }
    throw error
  } finally {
    isSaving.value = false
  }
}

watch(isOpen, (open) => {
  if (open) {
    resetForm()
    return
  }

  selectedHistoryItemIndex.value = null
})

watch(saleDiscount, applyDiscountModesToItems)

watch(() => form.applySaleDiscountToAll, (enabled) => {
  if (enabled) {
    form.items.forEach((item) => {
      if (!item.fulfillment) item.discountMode = 'Sale'
    })
    applyDiscountModesToItems()
    return
  }

  form.items.forEach((item) => {
    if (!item.fulfillment && item.discountMode === 'Sale') {
      item.discountMode = 'Manual'
      item.priceWithDiscount = undefined
    }
  })
})

watch(
  () => form.items.map((item) => item.price),
  () => applyDiscountModesToItems(),
  { deep: true },
)
</script>
