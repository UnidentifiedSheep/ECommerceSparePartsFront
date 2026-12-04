<template>
  <el-dialog
    v-model="isOpen"
    append-to-body
    :title="t('products.selectorTitle')"
    width="min(1040px, calc(100vw - 24px))"
    top="min(8vh, 64px)"
    class="product-selector-dialog"
    @closed="emit('closed')"
  >
    <ProductCrossPicker
      v-if="isOpen && crossProduct"
      :key="crossProduct.id"
      :product="crossProduct"
      :storage-code="storageCode"
      @back="closeCrosses"
      @select="selectProduct"
    />
    <div v-show="!crossProduct" ref="selectorLayout" class="product-selector-layout">
      <form class="product-selector-search" @submit.prevent="loadProducts(true)">
        <div class="product-selector-field product-selector-field--query">
          <label>{{ t('common.labels.search') }}</label>
          <el-input
            v-model="query"
            :prefix-icon="Search"
            clearable
            :placeholder="t('products.catalogueSearchPlaceholder')"
          />
        </div>

        <div class="product-selector-actions">
          <el-button native-type="submit" type="primary" :disabled="Boolean(searchValidationMessage)">
            {{ t('products.find') }}
          </el-button>
          <el-tooltip :content="t('common.actions.reset')" placement="top">
            <el-button :icon="RefreshLeft" :aria-label="t('common.actions.reset')" @click="resetFilters" />
          </el-tooltip>
        </div>
      </form>

      <button
        class="product-selector-settings-toggle"
        type="button"
        :aria-expanded="searchSettingsOpen"
        @click="searchSettingsOpen = !searchSettingsOpen"
      >
        <span>
          <strong>{{ t('products.filters') }}</strong>
          <em>{{ searchSettingsSummary }}</em>
        </span>
        <el-icon :class="{ 'is-open': searchSettingsOpen }"><ArrowDown /></el-icon>
      </button>

      <div v-show="searchSettingsOpen" class="product-selector-settings">
        <div class="product-selector-filters">
          <div class="product-selector-field">
            <label>{{ t('common.labels.producer') }}</label>
            <ProducerMultiSelector
              v-if="canUseCatalogueSearch"
              v-model="producerIds"
              :placeholder="t('products.allProducers')"
            />
            <ProducerSelector
              v-else
              :model-value="producerIds[0]"
              :placeholder="t('products.allProducers')"
              @update:model-value="setSingleProducer"
            />
          </div>
          <div class="product-selector-field">
            <label>{{ t('products.productGroups') }}</label>
            <ProductGroupMultiSelector v-model="productGroupIds" :placeholder="t('products.allProductGroups')" />
          </div>
        </div>

        <div v-if="canUseCatalogueSearch" class="product-selector-matching">
          <div class="product-selector-presets">
            <span>{{ t('products.searchPreset') }}</span>
            <div role="group" :aria-label="t('products.searchPreset')">
              <button
                v-for="preset in searchPresetOptions"
                :key="preset.value"
                type="button"
                :class="{ 'is-active': currentSearchPreset === preset.value }"
                @click="applySearchPreset(preset.value)"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>

          <fieldset class="product-selector-mode-group">
            <legend>{{ t('products.skuMatching') }}</legend>
            <el-checkbox-group v-model="skuModes" @change="handleModesChanged">
              <el-checkbox
                v-for="mode in matchTypeOptions"
                :key="mode.value"
                :label="mode.value"
                :disabled="isLastSearchMode('sku', mode.value)"
              >
                {{ mode.label }}
              </el-checkbox>
            </el-checkbox-group>
          </fieldset>

          <fieldset class="product-selector-mode-group">
            <legend>{{ t('products.nameMatching') }}</legend>
            <el-checkbox-group v-model="nameModes" @change="handleModesChanged">
              <el-checkbox
                v-for="mode in matchTypeOptions"
                :key="mode.value"
                :label="mode.value"
                :disabled="isLastSearchMode('name', mode.value)"
              >
                {{ mode.label }}
              </el-checkbox>
            </el-checkbox-group>
          </fieldset>
        </div>
      </div>

      <p v-if="searchValidationMessage" class="product-selector-validation">{{ searchValidationMessage }}</p>

      <div class="product-selector-results-header">
        <span>{{ t(hasExactTotal ? 'products.foundCount' : 'products.shownCount', { count: total.toLocaleString(locale) }) }}</span>
        <div class="product-selector-results-tools">
          <div class="product-highlight-toggle">
            <span class="product-highlight-toggle__sample" aria-hidden="true">Aa</span>
            <span>{{ t('products.displayHighlights') }}</span>
            <el-switch
              v-model="includeHighlights"
              size="small"
              :aria-label="t('products.includeHighlights')"
              @change="handleHighlightSettingChanged"
            />
          </div>
          <span><kbd>Shift</kbd> + {{ t('products.multiSortShort') }}</span>
        </div>
      </div>

      <el-table
        v-loading="isLoading"
        :data="products"
        :row-class-name="productRowClass"
        class="product-selector-results"
        height="min(420px, calc(100dvh - 330px))"
        :empty-text="t('products.notFound')"
        @row-click="handleProductClick"
      >
        <el-table-column prop="sku" :label="t('products.sku')" min-width="180">
          <template #header>
            <SortableColumnHeader :label="t('products.sku')" field="sku" :sort-by="sortBy" :title="t('products.multiSortHint')" @toggle="toggleSort" />
          </template>
          <template #default="{ row }">
            <span
              class="product-selector-pick-target"
              role="button"
              tabindex="0"
              :aria-label="`${t('products.pick')} ${row.sku}`"
              @keydown.enter.prevent.stop="selectProduct(row)"
              @keydown.space.prevent.stop="selectProduct(row)"
            ><ProductSkuCell :sku="row.sku" :indicator="row.indicator" :highlight="highlightedSku(row)" /></span>
          </template>
        </el-table-column>
        <el-table-column prop="name" :label="t('common.labels.name')" min-width="300" show-overflow-tooltip>
          <template #default="{ row }">
            <SearchHighlightedText :text="highlightedValue(row, 'name', row.name)" />
          </template>
        </el-table-column>
        <el-table-column prop="producerId" :label="t('common.labels.producer')" min-width="180">
          <template #header>
            <SortableColumnHeader :label="t('common.labels.producer')" field="producerId" :sort-by="sortBy" :title="t('products.multiSortHint')" @toggle="toggleSort" />
          </template>
          <template #default="{ row }">
            {{ producerName(row.producerId) }}
          </template>
        </el-table-column>
        <el-table-column prop="stock" :label="t('products.stock')" min-width="140">
          <template #header>
            <el-tooltip v-if="storageCode" :content="t('products.storageStockSortHint')" :popper-style="{ maxWidth: 'min(360px, calc(100vw - 32px))' }" placement="top">
              <span><SortableColumnHeader :label="t('sales.available')" field="stock" :sort-by="sortBy" @toggle="toggleSort" /></span>
            </el-tooltip>
            <SortableColumnHeader v-else :label="t('products.stock')" field="stock" :sort-by="sortBy" :title="t('products.multiSortHint')" @toggle="toggleSort" />
          </template>
          <template #default="{ row }">
            <ProductStockCell :stock="storageCode ? row.availableStock ?? 0 : row.stock" />
          </template>
        </el-table-column>
        <el-table-column fixed="right" column-key="actions" class-name="product-selector-actions-cell" label="" width="94" align="right">
          <template #default="{ row }">
            <div class="product-selector-row-actions" @click.stop @dblclick.stop>
              <el-button size="small" plain :data-crosses-for="row.id" :aria-label="t('products.crossPicker.open', { sku: row.sku })" @click="openCrosses(row)">{{ t('products.crosses') }}</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <ZeroPagination v-model:page="page" v-model:size="size" :has-next="hasNext" />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowDown, RefreshLeft, Search } from '@element-plus/icons-vue'
import { useDebounceFn } from '@vueuse/core'
import { ElMessage } from 'element-plus'
import { loadSelectionStock } from '@/services/productSelection'
import ProductSkuCell from '@/components/products/ProductSkuCell.vue'
import ProductStockCell from '@/components/products/ProductStockCell.vue'
import SearchHighlightedText from '@/components/common/SearchHighlightedText.vue'
import SortableColumnHeader from '@/components/common/SortableColumnHeader.vue'
import ProducerMultiSelector from '@/components/selectors/ProducerMultiSelector.vue'
import ProducerSelector from '@/components/selectors/ProducerSelector.vue'
import ProductGroupMultiSelector from '@/components/selectors/ProductGroupMultiSelector.vue'
import ZeroPagination from '@/components/common/ZeroPagination.vue'
import ProductCrossPicker from '@/components/selectors/ProductCrossPicker.vue'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import { usePermissions } from '@/composables/usePermissions.ts'
import { nextSortValues } from '@/composables/useMultiSort.ts'
import {
  type SearchMatchType,
  searchCatalogue,
  searchProducts,
  searchProductsBySku,
} from '@/services/api/search.ts'
import { useI18n } from '@/i18n'
import {
  loadProductSearchPreferences,
  productDialogSearchPreferencesKey,
  saveProductSearchPreferences,
} from '@/utils/productSearchPreferences.ts'
import { resolveSkuHighlight } from '@/utils/searchHighlights.ts'

type SearchPreset = 'Exact' | 'Normal' | 'Broad'

const props = defineProps<{ storageCode?: string; defaultStockSort?: boolean }>()
const { locale, t } = useI18n()
const { hasPermission } = usePermissions()
const isOpen = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  select: [product: ProductSearchModel]
  closed: []
}>()

const canUseCatalogueSearch = computed(() => hasPermission('CATALOGUE_CANDIDATES_REVIEW'))
const products = ref<ProductSearchModel[]>([])
const producerNames = ref<Record<number, string>>({})
const query = ref('')
const producerIds = ref<number[]>([])
const productGroupIds = ref<number[]>([])
const defaultSort = () => props.defaultStockSort ? ['stock_desc'] : []
const sortBy = ref<string[]>(defaultSort())
const page = ref(0)
const size = ref(20)
const total = ref(0)
const hasExactTotal = ref(false)
const hasNext = ref(false)
const isLoading = ref(false)
const searchSettingsOpen = ref(false)
const selectedProductId = ref<number>()
const crossProduct = ref<ProductSearchModel | null>(null)
const selectorLayout = ref<HTMLElement>()
let productsRequestId = 0
let isResetting = false
let searchPreferences = loadProductSearchPreferences(productDialogSearchPreferencesKey)
const skuModes = ref<SearchMatchType[]>([...searchPreferences.skuModes])
const nameModes = ref<SearchMatchType[]>([...searchPreferences.nameModes])
const includeHighlights = ref(searchPreferences.includeHighlights)

const searchMatchTypes: SearchMatchType[] = ['Exact', 'StartsWith', 'Contains', 'Fuzzy']
const searchPresets: Record<SearchPreset, { sku: SearchMatchType[]; name: SearchMatchType[] }> = {
  Exact: { sku: ['Exact'], name: ['Exact'] },
  Normal: { sku: ['Exact', 'StartsWith', 'Contains'], name: ['Exact', 'StartsWith', 'Fuzzy'] },
  Broad: { sku: [...searchMatchTypes], name: [...searchMatchTypes] },
}
const matchTypeOptions = computed(() => searchMatchTypes.map((value) => ({
  value,
  label: t(`products.skuSearchModes.${value}`),
})))
const searchPresetOptions = computed<{ value: SearchPreset; label: string }[]>(() => [
  { value: 'Exact', label: t('products.searchPresets.Exact') },
  { value: 'Normal', label: t('products.searchPresets.Normal') },
  { value: 'Broad', label: t('products.searchPresets.Broad') },
])
const currentSearchPreset = computed<SearchPreset | 'Custom'>(() => {
  const preset = (Object.entries(searchPresets) as [SearchPreset, (typeof searchPresets)[SearchPreset]][])
    .find(([, modes]) => sameModes(skuModes.value, modes.sku) && sameModes(nameModes.value, modes.name))
  return preset?.[0] ?? 'Custom'
})
const searchSettingsSummary = computed(() => {
  const parts: string[] = []
  if (producerIds.value.length) parts.push(t('products.producersSelected', { count: producerIds.value.length }))
  if (productGroupIds.value.length) parts.push(t('products.productGroupsSelected', { count: productGroupIds.value.length }))
  if (canUseCatalogueSearch.value) {
    parts.push(t('products.searchSettingsSummary', {
      preset: t(`products.searchPresets.${currentSearchPreset.value}`),
      sku: skuModes.value.length,
      name: nameModes.value.length,
    }))
  }
  return parts.join(' · ') || t('products.noFilters')
})
const searchValidationMessage = computed(() => {
  if (skuModes.value.length === 0 && nameModes.value.length === 0) return t('products.selectSearchField')
  const selectedModes = [...skuModes.value, ...nameModes.value]
  if (query.value.trim().length > 0 && query.value.trim().length < 4 && selectedModes.every((mode) => mode === 'Fuzzy')) {
    return t('products.fuzzyMinimum')
  }
  return ''
})

const searchProductsDebounced = useDebounceFn(async (requestId: number) => {
  if (requestId !== productsRequestId) return
  if (!searchValidationMessage.value) await loadProducts(true)
}, 350)

function sameModes(left: SearchMatchType[], right: SearchMatchType[]) {
  return left.length === right.length && right.every((mode) => left.includes(mode))
}

function producerName(id: number) {
  return producerNames.value[id] ?? '—'
}

function highlightedValue(product: ProductSearchModel, field: string, fallback: string) {
  return product.highlights?.[field]?.find(Boolean) ?? fallback
}

function highlightedSku(product: ProductSearchModel) {
  return resolveSkuHighlight(
    product.sku,
    product.highlights?.sku ?? product.highlights?.normalizedSku,
  )
}

function setSingleProducer(producerId?: number) {
  producerIds.value = producerId ? [producerId] : []
}

function selectProduct(product: ProductSearchModel) {
  if (isLoading.value) return
  emit('select', product)
  isOpen.value = false
}

function handleProductClick(product: ProductSearchModel, column: { columnKey?: string }) {
  if (column.columnKey === 'actions' || window.getSelection()?.isCollapsed === false) return
  selectedProductId.value = product.id
  selectProduct(product)
}

function openCrosses(product: ProductSearchModel) {
  productsRequestId += 1
  isLoading.value = false
  crossProduct.value = product
}

async function closeCrosses() {
  const productId = crossProduct.value?.id
  crossProduct.value = null
  await nextTick()
  selectorLayout.value?.querySelector<HTMLButtonElement>(`[data-crosses-for="${productId}"]`)?.focus()
}

function productRowClass({ row }: { row: ProductSearchModel }) {
  return row.id === selectedProductId.value ? 'product-selector-row--selected' : ''
}

async function toggleSort(field: string, event: MouseEvent) {
  sortBy.value = nextSortValues(sortBy.value, field, event.shiftKey, 'suffix')
  await loadProducts(true)
}

function isLastSearchMode(field: 'sku' | 'name', mode: SearchMatchType) {
  const modes = field === 'sku' ? skuModes.value : nameModes.value
  return modes.includes(mode) && skuModes.value.length + nameModes.value.length === 1
}

async function applySearchPreset(preset: SearchPreset) {
  skuModes.value = [...searchPresets[preset].sku]
  nameModes.value = [...searchPresets[preset].name]
  rememberSearchPreferences()
  await loadProducts(true)
}

async function handleModesChanged() {
  rememberSearchPreferences()
  await loadProducts(true)
}

async function handleHighlightSettingChanged() {
  rememberSearchPreferences()
  await loadProducts(true)
}

function rememberSearchPreferences() {
  searchPreferences = {
    skuModes: [...skuModes.value],
    nameModes: [...nameModes.value],
    includeHighlights: includeHighlights.value,
  }
  saveProductSearchPreferences(productDialogSearchPreferencesKey, searchPreferences)
}

function resetSelectorState() {
  isResetting = true
  productsRequestId += 1
  query.value = ''
  producerIds.value = []
  productGroupIds.value = []
  sortBy.value = defaultSort()
  page.value = 0
  size.value = 20
  total.value = 0
  hasExactTotal.value = false
  products.value = []
  crossProduct.value = null
  selectedProductId.value = undefined
  searchSettingsOpen.value = false
  searchPreferences = loadProductSearchPreferences(productDialogSearchPreferencesKey)
  skuModes.value = [...searchPreferences.skuModes]
  nameModes.value = [...searchPreferences.nameModes]
  includeHighlights.value = searchPreferences.includeHighlights
  queueMicrotask(() => {
    isResetting = false
  })
}

async function resetFilters() {
  isResetting = true
  query.value = ''
  producerIds.value = []
  productGroupIds.value = []
  sortBy.value = defaultSort()
  page.value = 0
  selectedProductId.value = undefined
  queueMicrotask(async () => {
    isResetting = false
    await loadProducts(true)
  })
}

async function loadProducts(resetPage: boolean) {
  if (!isOpen.value || crossProduct.value || searchValidationMessage.value) return
  if (resetPage) page.value = 0

  const requestId = ++productsRequestId
  isLoading.value = true
  try {
    const normalizedQuery = query.value.trim()
    if (canUseCatalogueSearch.value) {
      const response = await searchCatalogue({
        storageCode: props.storageCode,
        query: normalizedQuery || undefined,
        targets: ['Products'],
        fields: {
          sku: skuModes.value,
          name: nameModes.value,
        },
        producerIds: producerIds.value,
        productGroupIds: productGroupIds.value,
        includeHighlights: includeHighlights.value && Boolean(normalizedQuery),
        page: page.value,
        size: size.value,
        sortBy: {
          products: sortBy.value,
          catalogueCandidates: [],
        },
      })
      if (requestId !== productsRequestId) return
      const items = await loadSelectionStock(response.products.items, props.storageCode)
      if (requestId !== productsRequestId) return
      products.value = items
      total.value = response.products.total
      hasExactTotal.value = true
    } else {
      const useSkuSearch = nameModes.value.length === 0 && skuModes.value.length > 0
      const response = useSkuSearch
        ? await searchProductsBySku({
            storageCode: props.storageCode,
            sku: normalizedQuery,
            producerId: producerIds.value[0],
            productGroupIds: productGroupIds.value,
            searchMode: skuModes.value.length === 1 ? skuModes.value[0] : 'Full',
            page: page.value,
            size: size.value,
            sortBy: sortBy.value,
          })
        : await searchProducts({
            storageCode: props.storageCode,
            query: normalizedQuery || undefined,
            producerId: producerIds.value[0],
            productGroupIds: productGroupIds.value,
            page: page.value,
            size: size.value,
            sortBy: sortBy.value,
          })
      if (requestId !== productsRequestId) return
      const items = await loadSelectionStock(response.products, props.storageCode)
      if (requestId !== productsRequestId) return
      products.value = items
      total.value = response.total ?? response.products.length
      hasExactTotal.value = response.total !== undefined
    }

    selectedProductId.value = undefined
    hasNext.value = hasExactTotal.value
      ? (page.value + 1) * size.value < total.value
      : products.value.length === size.value
    loadProducerNames(products.value)
  } catch (error) {
    if (requestId !== productsRequestId) return
    products.value = []
    hasNext.value = false
    total.value = 0
    ElMessage.error(error instanceof Error ? error.message : t('sales.loadStockError'))
  } finally {
    if (requestId === productsRequestId) isLoading.value = false
  }
}

function loadProducerNames(items: ProductSearchModel[]) {
  items.forEach((product) => {
    if (product.producerName) producerNames.value[product.producerId] = product.producerName
  })
}

watch(isOpen, async (open) => {
  if (!open) {
    productsRequestId += 1
    crossProduct.value = null
    isLoading.value = false
    return
  }
  resetSelectorState()
  await loadProducts(true)
})
watch(page, async () => {
  if (!isResetting) await loadProducts(false)
})
watch(size, async () => {
  if (!isResetting) await loadProducts(true)
})
watch(producerIds, async () => {
  if (!isResetting) await loadProducts(true)
}, { deep: true })
watch(productGroupIds, async () => {
  if (!isResetting) await loadProducts(true)
}, { deep: true })
watch(query, () => {
  if (isResetting) return
  isLoading.value = false
  void searchProductsDebounced(++productsRequestId)
})
watch(() => props.storageCode, () => {
  productsRequestId += 1
  products.value = []
  crossProduct.value = null
  void loadProducts(true)
})

onBeforeUnmount(() => { productsRequestId += 1 })

onMounted(async () => {
  if (isOpen.value) await loadProducts(true)
})
</script>

<style scoped>
:deep(.product-selector-dialog .el-dialog__header) {
  padding: 18px 20px 12px;
}

:deep(.product-selector-dialog .el-dialog__body) {
  padding: 10px 20px 18px;
}

.product-selector-layout {
  display: grid;
  gap: 10px;
}

.product-selector-search {
  display: grid;
  grid-template-columns: minmax(300px, 1fr) auto;
  align-items: end;
  gap: 12px;
}

.product-selector-field {
  min-width: 0;
}

.product-selector-field > label {
  display: block;
  margin-bottom: 6px;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.product-selector-actions {
  display: flex;
  gap: 8px;
}

.product-selector-settings-toggle {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 0;
  border-top: 1px solid #e2e8f0;
  background: transparent;
  padding: 9px 0 0;
  color: #334155;
  text-align: left;
  cursor: pointer;
}

.product-selector-settings-toggle > span {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 8px;
}

.product-selector-settings-toggle strong {
  font-size: 12px;
  font-weight: 650;
}

.product-selector-settings-toggle em {
  overflow: hidden;
  color: #64748b;
  font-size: 11px;
  font-style: normal;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-selector-settings-toggle > .el-icon {
  transition: transform 140ms ease;
}

.product-selector-settings-toggle > .el-icon.is-open {
  transform: rotate(180deg);
}

.product-selector-settings-toggle:focus-visible {
  outline: 2px solid #86bda4;
  outline-offset: 2px;
}

.product-selector-settings {
  display: grid;
  gap: 12px;
  border-top: 1px solid #e2e8f0;
  padding-top: 10px;
}

.product-selector-filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.product-selector-matching {
  display: grid;
  grid-template-columns: auto 1fr 1fr;
  gap: 16px;
  border-top: 1px solid #e2e8f0;
  padding-top: 10px;
}

.product-selector-presets > span,
.product-selector-mode-group legend {
  display: block;
  margin-bottom: 6px;
  color: #475569;
  font-size: 12px;
  font-weight: 650;
}

.product-selector-presets > div {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
}

.product-selector-presets button {
  border: 0;
  border-right: 1px solid #cbd5e1;
  background: #ffffff;
  padding: 5px 9px;
  color: #475569;
  font-size: 12px;
  cursor: pointer;
}

.product-selector-presets button:last-child {
  border-right: 0;
}

.product-selector-presets button:hover,
.product-selector-presets button:focus-visible {
  background: #f8fafc;
  color: #0f172a;
}

.product-selector-presets button.is-active {
  background: #eef6f1;
  color: #047857;
  font-weight: 650;
}

.product-selector-mode-group {
  min-width: 0;
  margin: 0;
  border: 0;
  border-left: 1px solid #e2e8f0;
  padding: 0 0 0 16px;
}

.product-selector-mode-group :deep(.el-checkbox-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 12px;
}

.product-selector-mode-group :deep(.el-checkbox) {
  height: 24px;
  margin-right: 0;
}

.product-selector-mode-group :deep(.el-checkbox__label) {
  padding-left: 5px;
  font-size: 12px;
}

.product-selector-validation {
  margin: 0;
  color: #b42318;
  font-size: 12px;
  font-weight: 600;
}

.product-selector-results-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-top: 1px solid #e2e8f0;
  padding-top: 8px;
  color: #64748b;
  font-size: 11px;
}

.product-selector-results-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.product-highlight-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #475569;
  white-space: nowrap;
}

.product-highlight-toggle__sample {
  background: #fde047;
  color: #422006;
  border-radius: 2px;
  padding: 0 2px;
  font-size: 12px;
  font-weight: 750;
}

.product-selector-results-header kbd {
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #f8fafc;
  padding: 1px 5px;
  color: #334155;
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
}

.product-selector-results {
  width: 100%;
}

.product-selector-row-actions { display: flex; justify-content: flex-end; gap: 4px; }
.product-selector-row-actions .el-button + .el-button { margin-left: 0; }

.product-selector-results :deep(.el-table__header th) {
  background: #f6f7f8;
  color: #475569;
  font-size: 12px;
}

.product-selector-results :deep(.el-table__row) {
  cursor: pointer;
}

.product-selector-results :deep(td.product-selector-actions-cell) { cursor: default; }
.product-selector-pick-target { display: inline-flex; max-width: 100%; border-radius: 2px; }
.product-selector-pick-target:focus-visible { outline: 2px solid var(--app-primary); outline-offset: 2px; }

.product-selector-results :deep(.product-selector-row--selected > td.el-table__cell) {
  background: #eef6f1;
}

@media (max-width: 760px) {
  :deep(.product-selector-dialog) {
    margin-top: 12px;
  }

  :deep(.product-selector-dialog .el-dialog__header) {
    padding: 14px 14px 10px;
  }

  :deep(.product-selector-dialog .el-dialog__body) {
    padding: 10px 14px 14px;
  }

  .product-selector-search,
  .product-selector-filters,
  .product-selector-matching {
    grid-template-columns: 1fr;
  }

  .product-selector-mode-group {
    border-top: 1px solid #e2e8f0;
    border-left: 0;
    padding: 8px 0 0;
  }

  .product-selector-settings-toggle > span {
    display: grid;
    gap: 2px;
  }
}
</style>
