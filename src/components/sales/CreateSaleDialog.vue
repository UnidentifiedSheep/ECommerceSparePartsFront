<template>
  <el-dialog v-model="isOpen" class="sale-editor-dialog" width="min(1480px, 97vw)" align-center
    :show-close="false" :before-close="closeGuard.beforeClose">
    <template #header>
      <div class="dialog-heading">
        <div class="min-w-0">
          <h2>{{ t('sales.createTitle') }}</h2>
        </div>
        <div class="sale-heading-actions">
          <el-dropdown v-if="canImportJson" trigger="click" placement="bottom-end">
            <el-button :icon="MoreFilled" :disabled="isSaving || jsonImportOpen" :aria-label="t('common.labels.actions')" circle text />
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item :disabled="!form.currencyId || !form.storageCode" @click="jsonImportOpen = true">{{ t('sales.jsonImport.title') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button :icon="Close" :disabled="isSaving || jsonImportOpen" :aria-label="t('common.actions.close')" circle text @click="closeGuard.requestClose" />
        </div>
      </div>
    </template>

    <div ref="lineNavigationRoot" class="editor-root" @keydown="lineNavigation.onKeydown">
      <SaleEditor v-if="isOpen" v-model:items="form.items" v-model:currency-id="form.currencyId"
        v-model:date="form.saleDateTime" v-model:comment="form.comment" v-model:discount="saleDiscount"
        v-model:apply-all="form.applySaleDiscountToAll" :currencies="currencies" :selection="selectedHistoryItemIndex"
        :stock-loading="isStockLoading" :stock-error="hasStockError"
        :disabled="isSaving" :locked="!!linked.length" :can-discount="!!saleBuyer" :has-storage="!!form.storageCode"
        :stock="item => item.availableStock" :max-count="quantityInputMax"
        :empty="t(form.storageCode ? 'sales.noPositionsHint' : 'sales.selectStorage')"
        @add="productSelectorOpen = true" @select="selectHistoryItem" @remove="removeItem"
        @batches="openStorageBatches" @mode="onItemDiscountModeChange">
        <template #buyer>
          <el-input v-if="draftSale" disabled :model-value="draftSale.buyer.organization.name + ' · ' + draftSale.buyerName" />
          <OrganizationSelector v-else v-model="form.buyer" :disabled="!!linked.length"
            :placeholder="t('sales.selectBuyer')" :clearable="false" />
        </template>
        <template #storage>
          <StorageSelector v-model="form.storageCode" :disabled="!!linked.length" auto-select-single :placeholder="t('sales.selectStorage')" />
        </template>
        <template #add>
          <el-button v-if="canIssue" :disabled="!saleBuyer?.member || !form.storageCode || !selectedCurrency || isStockLoading"
            @click="orderPicker = true">{{ t('orders.addFromOrders') }}</el-button>
        </template>
        <template #notice>
          <small v-if="orderLookupFailed" role="status">{{ t('orders.lookupFailed') }}</small>
          <small v-if="linked.length" class="order-note">
            <b>{{ t('orders.orderCount', { count: orderCount }) }}</b> · {{ t('orders.saleLocks') }}
          </small>
        </template>
        <template #product="{ item, index }">
          <div v-if="item.source" class="source">
            <RouterLink :to="{ name: 'orders', query: { orderId: item.source.order.id } }" target="_blank" rel="noopener" @click.stop>
              {{ t('orders.order') }} #{{ item.source.order.id.slice(-6) }} <el-icon><TopRight /></el-icon>
            </RouterLink>
            <el-button link size="small" @click.stop="detach(item)">{{ t('orders.detach') }}</el-button>
          </div>
          <OpenOrderHint v-else-if="item.product" :key="item.product.id" :items="openItems.get(item.product.id)"
            :can-issue="canIssue" :currency-id="form.currencyId" :linked="linked" :comment="item.comment"
            @attach="attachOrder(item, index, $event)" />
        </template>
        <template #quantity="{ item }">
          <small v-if="item.source">{{ t('orders.limit', { count: item.source.remainingQuantity }) }}</small>
        </template>
        <template #history="{ visible, close }">
          <ProductSaleHistoryPanel
            :model-value="visible" @update:model-value="close()"
            :product="selectedHistoryItem?.product"
            :storage-code="form.storageCode"
            :preferred-organization-id="saleBuyer?.organization.id"
            :currency-id="form.currencyId"
            :currency-sign="selectedCurrency?.currencySign"
            :selected-price="selectedHistoryItem ? effectivePriceWithDiscount(selectedHistoryItem) : undefined"
            :quantity="selectedHistoryItem?.count"
            :selection-key="selectedHistoryItemIndex ?? undefined"
            :disabled="isSaving"
            :read-only="!!selectedHistoryItem?.source"
            @apply-price="applyHistoryPrice"
            @apply-recommended-price="applyRecommendedPrice"
          />
        </template>
      </SaleEditor>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="summary">
          <p v-if="saveIssue" id="sale-create-validation" class="sale-create-validation" role="status">
            {{ t(`sales.validation.${saveIssue.code}`, { position: saveIssue.position ?? '' }) }}
            <el-button v-if="saveIssue.code === 'stockLoadFailed'" size="small" text @click="loadCurrentProductStocks">{{ t('common.actions.refresh') }}</el-button>
          </p>
          <span v-else>{{ itemsSummary }}</span>
        </div>
        <div v-if="totalDiscount > 0" class="savings">
          {{ t('sales.beforeDiscount') }} {{ formatCurrency(totalWithoutDiscount) }} · {{ t('sales.discount') }} −{{ formatCurrency(totalDiscount) }}
        </div>
        <strong>{{ t('orders.total') }} {{ formatCurrency(saleTotal, selectedCurrency?.code) }}</strong>
        <div class="footer-actions">
          <el-button :disabled="isSaving" @click="closeGuard.requestClose">{{ t('common.actions.cancel') }}</el-button>
          <el-button type="primary" :disabled="!canSave || !selectedCurrency || jsonImportOpen" :aria-describedby="saveIssue ? 'sale-create-validation' : undefined" :loading="isSaving" @click="paymentOpen = true">
            {{ t('sales.create') }}
          </el-button>
        </div>
      </div>
    </template>

    <DocumentPaymentDialog
      v-if="selectedCurrency"
      v-model="paymentOpen"
      kind="sale"
      :total="saleTotal"
      :currency="selectedCurrency"
      :can-submit="canSave"
      :save="save"
    />
    <SaleOrderPicker v-if="orderPicker && saleBuyer && form.storageCode && selectedCurrency"
      v-model="orderPicker" :organization-id="saleBuyer.organization.id" :buyer="saleBuyer.organization.name"
      :storage="form.storageCode" :currency="selectedCurrency" :existing="existingImportItems" :linked="linked" @add="addOrderLines" />
    <ProductSelectorDialog v-model="productSelectorOpen" :storage-code="form.storageCode" default-stock-sort @select="addProduct" @closed="lineNavigation.focusPending" />
    <SaleJsonImportDialog v-model="jsonImportOpen" :storage-code="form.storageCode" :currency-id="form.currencyId"
      :currency-label="selectedCurrency?.name" :currency-sign="selectedCurrency?.currencySign" :existing="existingImportItems" @import="addImportedItems" />
    <StorageContentBatchesDialog
      v-model="storageBatchesOpen"
      :storage-code="form.storageCode"
      :product-id="storageBatchesProduct?.id"
      :product-name="storageBatchesProduct?.name"
      :product-sku="storageBatchesProduct?.sku"
    />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Close, MoreFilled, TopRight } from '@element-plus/icons-vue'
import { ElMessage, ElNotification } from 'element-plus'
import DocumentPaymentDialog from '@/components/common/DocumentPaymentDialog.vue'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import ProductSaleHistoryPanel from '@/components/sales/ProductSaleHistoryPanel.vue'
import type { AppliedPriceRecommendation } from '@/services/api/priceRecommendation'
import SaleOrderPicker from './SaleOrderPicker.vue'
import { issueOrders, type OpenOrderItem } from '@/services/api/orders'
import { splitSaleLines, type PickedOrderLine, type OrderSaleDraft } from '@/models/orderSale'
import { toUtcDateTimeString } from '@/utils/dateTime'
import OpenOrderHint from './OpenOrderHint.vue'
import { useOpenOrderItems } from '@/composables/useOpenOrderItems'
import SaleJsonImportDialog from '@/components/sales/SaleJsonImportDialog.vue'
import StorageContentBatchesDialog from '@/components/sales/StorageContentBatchesDialog.vue'
import StorageSelector from '@/components/selectors/StorageSelector.vue'
import OrganizationSelector from '@/components/selectors/OrganizationSelector.vue'
import type { CurrencyModel } from '@/models/currencyModel.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import type { SaleModel } from '@/models/saleModel.ts'
import type { OrganizationSelection } from '@/models/organizationModel.ts'
import { getProductAvailableStock, getProductsAvailableStock } from '@/services/api/products.ts'
import { createSale, type ProductSaleHistoryModel } from '@/services/api/sales.ts'
import { toLocalDateTimeInputValue } from '@/utils/dateTime.ts'
import { resolveDefaultCurrencyId } from '@/utils/defaultCurrency.ts'
import { ApiError } from '@/models/errorModel'
import { useI18n } from '@/i18n'
import { useDialogGuard } from '@/composables/useDialogGuard.ts'
import { usePermissions } from '@/composables/usePermissions'
import { saleImportStockExceeded, type SaleImportRow } from '@/models/saleJsonImport'
import { saleCreationIssue } from '@/models/saleCreationValidation'
import { useDocumentLineNavigation } from '@/composables/useDocumentLineNavigation'
import SaleEditor from './SaleEditor.vue'

interface SaleItemForm {
  source?: OpenOrderItem
  previous?: Pick<SaleItemForm, 'price' | 'priceWithDiscount' | 'discountMode'>
  product?: ProductSearchModel
  availableStock: number
  count: number
  price: number
  priceWithDiscount?: number
  discountMode: DiscountMode
  comment: string
}

type DiscountMode = 'Manual' | 'Sale'

const props = defineProps<{
  draftSale?: OrderSaleDraft
  currencies: CurrencyModel[]
}>()

const { locale, t } = useI18n()
const { hasPermission, canReadOrders } = usePermissions()
const orderPicker = ref(false)
const canIssue = computed(() => canReadOrders.value && hasPermission('ORDERS_EDIT') && hasPermission('SALES_CREATE'))
const canImportJson = computed(() => hasPermission('SALES_CREATE') && hasPermission('ARTICLES_GET_MAIN'))
const isOpen = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  created: [sale: SaleModel]
}>()

const productSelectorOpen = ref(false)
const lineNavigation = useDocumentLineNavigation(() => productSelectorOpen.value)
const lineNavigationRoot = lineNavigation.root
const jsonImportOpen = ref(false)
const existingImportItems = computed(() => form.items.flatMap(item => item.product ? [{ productId: item.product.id, count: item.count }] : []))
const storageBatchesOpen = ref(false)
const storageBatchesProduct = ref<ProductSearchModel>()
const selectedHistoryItemIndex = ref<number | null>(null)
const isSaving = ref(false)
const paymentOpen = ref(false)
const isStockLoading = ref(false)
const stockLoadFailed = ref(false)
const saleDiscount = ref(0)
let stockRequestId = 0

const form = reactive({
  buyer: undefined as OrganizationSelection | undefined,
  currencyId: undefined as number | undefined,
  storageCode: undefined as string | undefined,
  saleDateTime: toLocalDateTimeInputValue(new Date()),
  comment: '',
  applySaleDiscountToAll: false,
  items: [] as SaleItemForm[],
})

const saleBuyer = computed(() => props.draftSale?.buyer ?? form.buyer)
const linked = computed(() => form.items.flatMap(item => item.source ? [item.source] : []))
const orderCount = computed(() => new Set(linked.value.map(line => line.order.id)).size)

function addOrderLines(choices: { line: PickedOrderLine; count: number }[]) {
  const first = form.items.length
  for (const { line, count } of choices) {
    const { product } = line
    form.items.push({
      source: line, count, availableStock: 0, price: line.unitPrice!, priceWithDiscount: line.effectivePrice!,
      discountMode: 'Manual', comment: '',
      product: { ...product, producerId: product.producer.id, producerName: product.producer.name, stock: 0 },
    })
  }
  selectedHistoryItemIndex.value = first
  void loadCurrentProductStocks()
  void lineNavigation.focusQuantity(first)
}

function attachOrder(item: SaleItemForm, index: number, line: OpenOrderItem) {
  if (item.source || !canIssue.value || !saleBuyer.value?.member || !line.unitPrice || !line.effectivePrice ||
      item.comment.trim() || item.product?.id !== line.product.id || line.order.currency.id !== form.currencyId ||
      linked.value.some(l => l.id === line.id || (l.order.id === line.order.id && l.order.rowVersion !== line.order.rowVersion))) return
  const rest = item.count - line.remainingQuantity
  if (rest > 0) {
    form.items.splice(index + 1, 0, { ...item, count: rest })
    item.count = line.remainingQuantity
    ElMessage.info(t('orders.split', { count: rest }))
  }
  item.previous = { price: item.price, priceWithDiscount: item.priceWithDiscount, discountMode: item.discountMode }
  item.source = line
  item.price = line.unitPrice
  item.priceWithDiscount = line.effectivePrice
  item.discountMode = 'Manual'
  selectedHistoryItemIndex.value = index
}

function detach(item: SaleItemForm) {
  item.source = undefined
  if (item.previous) Object.assign(item, item.previous)
  item.previous = undefined
  applyDiscountModesToItems()
}

const { items: openItems, failed: orderLookupFailed } = useOpenOrderItems(() => {
  if (!isOpen.value || !canReadOrders.value || !saleBuyer.value?.member || !form.storageCode) return
  return {
    organizationId: saleBuyer.value.organization.id,
    storageCode: form.storageCode,
    productIds: form.items.flatMap(item => item.product && !item.source ? [item.product.id] : []),
  }
})

const selectedCurrency = computed(() => (
  props.currencies.find((currency) => currency.id === form.currencyId)
))
const selectedHistoryItem = computed(() => (
  selectedHistoryItemIndex.value === null
    ? undefined
    : form.items[selectedHistoryItemIndex.value]
))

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

const saveIssue = computed(() => saleCreationIssue({
  buyerSelected: Boolean(saleBuyer.value),
  buyerMemberSelected: Boolean(saleBuyer.value?.member?.user.id),
  currencyId: form.currencyId,
  storageCode: form.storageCode,
  date: form.saleDateTime,
  stockLoading: isStockLoading.value,
  stockLoadFailed: stockLoadFailed.value,
  importing: jsonImportOpen.value,
  items: form.items.map(item => ({ productId: item.product?.id, count: item.count, available: availableStockForItem(item), price: item.price, discountedPrice: item.priceWithDiscount })),
}))
const canSave = computed(() => !saveIssue.value && (!linked.value.length || canIssue.value))

const closeGuard = useDialogGuard(isOpen, computed(() => isSaving.value || jsonImportOpen.value), () => ({ ...form, saleDiscount: saleDiscount.value, items: form.items.map(({ product, count, price, priceWithDiscount, discountMode, comment, source }) => ({ orderItemId: source?.id, productId: product?.id, count, price, priceWithDiscount, discountMode, comment })) }))

function addImportedItems(rows: SaleImportRow[]) {
  if (isSaving.value || !canImportJson.value || !form.currencyId || !form.storageCode || rows.some(row => !row.product || saleImportStockExceeded(row))) return
  const start = form.items.length
  const stocks = new Map(rows.flatMap(row => row.product ? [[row.product.id, row.availableStock] as const] : []))
  form.items.forEach(item => { if (item.product && stocks.has(item.product.id)) item.availableStock = stocks.get(item.product.id)! })
  form.items.push(...rows.map(row => ({
    product: row.product, availableStock: row.availableStock, count: row.count, price: row.price,
    priceWithDiscount: undefined, discountMode: 'Manual' as const, comment: '',
  })))
  // Imported prices are explicit; a sale-wide discount must not rewrite them.
  selectedHistoryItemIndex.value = start
}

function resetForm() {
  ++stockRequestId
  isStockLoading.value = false
  stockLoadFailed.value = false
  form.buyer = undefined
  form.currencyId = resolveDefaultCurrencyId(props.currencies)
  form.storageCode = undefined
  form.saleDateTime = toLocalDateTimeInputValue(new Date())
  form.comment = ''
  form.applySaleDiscountToAll = false
  form.items = []
  selectedHistoryItemIndex.value = null
  saleDiscount.value = 0
}

async function addProduct(product: ProductSearchModel) {
  if (!form.storageCode) {
    ElMessage.warning(t('sales.selectStorage'))
    return
  }

  const storageCode = form.storageCode
  const storageStock = await loadProductStorageStock(product.id)
  if (storageCode !== form.storageCode || !isOpen.value) return
  if (storageStock <= 0) {
    ElMessage.warning(t('sales.noStock'))
    return
  }

  const selectedCount = selectedProductCountById(product.id)
  if (selectedCount >= storageStock) {
    ElMessage.warning(t('sales.allStockAdded'))
    return
  }

  form.items.push({
    product,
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
  if (!form.storageCode) return 0

  try {
    const resp = await getProductAvailableStock(productId, form.storageCode)
    return resp.availableStock
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('sales.loadStockError'))
    return 0
  }
}

async function loadCurrentProductStocks() {
  const storageCode = form.storageCode
  const ids = [...new Set(form.items.map((item) => item.product?.id).filter((id): id is number => Boolean(id)))]
  const requestId = ++stockRequestId
  stockLoadFailed.value = false
  form.items.forEach(item => { item.availableStock = 0 })

  if (!storageCode || ids.length === 0) {
    isStockLoading.value = false
    if (!storageCode) {
      form.items.forEach((item) => {
        item.availableStock = 0
      })
    }
    return
  }

  isStockLoading.value = true
  try {
    const stocksById = await getProductsAvailableStock(ids, storageCode)
    if (requestId !== stockRequestId) return
    form.items.forEach((item) => {
      if (!item.product) return
      item.availableStock = stocksById.get(item.product.id) ?? 0
    })
  } catch (error) {
    if (requestId === stockRequestId) {
      stockLoadFailed.value = true
      ElMessage.error(error instanceof Error ? error.message : t('sales.loadStockError'))
    }
  } finally {
    if (requestId === stockRequestId) {
      isStockLoading.value = false
    }
  }
}

function removeItem(index: number) {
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
  if (!item || item.source || isSaving.value || entry.currencyId !== form.currencyId) return
  item.price = entry.originalPrice
  item.priceWithDiscount = entry.discountedPrice
  item.discountMode = 'Manual'
}

function applyRecommendedPrice(value: AppliedPriceRecommendation) {
  const item = selectedHistoryItem.value
  if (!item || item.source || isSaving.value || value.productId !== item.product?.id || value.currencyId !== form.currencyId
    || value.storageCode !== form.storageCode || value.quantity !== item.count || value.selectionKey !== selectedHistoryItemIndex.value) return
  item.discountMode = 'Manual'
  item.price = value.unitPrice
  item.priceWithDiscount = undefined
}

function openStorageBatches(item: SaleItemForm) {
  if (!item.product || !form.storageCode) return
  storageBatchesProduct.value = item.product
  storageBatchesOpen.value = true
}

function effectivePriceWithDiscount(item: SaleItemForm) {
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
    if (item.discountMode === 'Sale') {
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

function onItemDiscountModeChange(item: SaleItemForm) {
  if (item.discountMode === 'Sale') {
    item.priceWithDiscount = calculateSaleDiscountPrice(item.price)
    return
  }

  item.priceWithDiscount = undefined
}

function selectedProductCountById(productId: number) {
  return form.items.reduce((sum, item) => (
    item.product?.id === productId ? sum + item.count : sum
  ), 0)
}

function otherItemsProductCount(item: SaleItemForm) {
  const productId = item.product?.id
  if (!productId) return 0

  return form.items.reduce((sum, current) => (
    current !== item && current.product?.id === productId ? sum + current.count : sum
  ), 0)
}

function availableStockForItem(item: SaleItemForm) {
  return Math.max(item.availableStock - otherItemsProductCount(item), 0)
}

function quantityInputMax(item: SaleItemForm) {
  // Keep the draft quantity when stock is loading or decreases; validation blocks overselling.
  const available = availableStockForItem(item)
  return Math.min(item.source?.remainingQuantity ?? Infinity, Math.max(1, Number.isFinite(available) ? available : 0, Number.isFinite(item.count) ? item.count : 1))
}

function hasStockError(item: SaleItemForm) {
  return item.count > availableStockForItem(item)
}

function formatCurrency(value: number, sign?: string) {
  return `${value.toLocaleString(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${sign ?? ''}`.trim()
}

async function save(payedSum: number | null) {
  if (!canSave.value || !saleBuyer.value?.member || !form.currencyId || !form.storageCode || isSaving.value) return

  fillMissingManualDiscountPrices()
  isSaving.value = true
  try {
    const shared = {
      organizationId: saleBuyer.value.organization.id,
      storageCode: form.storageCode,
      comment: form.comment.trim() || null,
      payedSum,
    }
    const contents = form.items.map(item => ({
      productId: item.product!.id,
      count: item.count,
      price: item.price,
      priceWithDiscount: effectivePriceWithDiscount(item),
      comment: item.comment.trim() || null,
    }))
    const buyerUserId = saleBuyer.value.member.user.id
    let sale: SaleModel
    if (linked.value.length) {
      const split = splitSaleLines(contents.map((line, index) => ({ ...line, source: form.items[index]?.source })))
      if (!split) throw new Error(t('orders.changed'))
      sale = await issueOrders({
        ...shared, ...split, buyerUserId, forcePayment: true, saleDateTime: toUtcDateTimeString(form.saleDateTime),
      })
    } else {
      const response = await createSale({
        ...shared, contents, userId: buyerUserId, currencyId: form.currencyId, saleDateTime: form.saleDateTime,
      })
      sale = response.sale
    }

    ElNotification({
      title: t('common.labels.success'),
      message: t('sales.created'),
      type: 'success',
    })

    isOpen.value = false
    emit('created', sale)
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
  if (!open) {
    paymentOpen.value = false
    orderPicker.value = false
  }
  if (open) {
    resetForm()
    const draft = props.draftSale
    if (draft) {
      form.currencyId = draft.currencyId
      form.storageCode = draft.storageCode
      form.saleDateTime = draft.saleDateTime
      form.comment = draft.comment
      addOrderLines(draft.choices)
    }
    return
  }

  selectedHistoryItemIndex.value = null
}, { immediate: true })

watch(saleDiscount, applyDiscountModesToItems)

watch(() => form.applySaleDiscountToAll, (enabled) => {
  if (enabled) {
    form.items.forEach((item) => {
      if (!item.source) item.discountMode = 'Sale'
    })
    applyDiscountModesToItems()
    return
  }

  form.items.forEach((item) => {
    if (item.discountMode === 'Sale') {
      item.discountMode = 'Manual'
      item.priceWithDiscount = undefined
    }
  })
})

watch(() => form.storageCode, () => {
  productSelectorOpen.value = false
  storageBatchesOpen.value = false
  void loadCurrentProductStocks()
})

watch(
  () => form.items.map((item) => item.price),
  () => applyDiscountModesToItems(),
  { deep: true },
)

</script>
