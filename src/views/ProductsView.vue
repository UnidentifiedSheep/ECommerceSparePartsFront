<template>
  <div class="product-page">
    <PageHeader :title="t('products.title')" :description="t('products.description')">
      <template #actions>
        <el-dropdown trigger="click" placement="bottom-end" @command="handleProductsAction">
          <el-button :icon="MoreFilled" circle plain :aria-label="t('common.labels.actions')" />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-if="canCreateProducts" command="create" :icon="Plus">
                {{ t('products.createProduct') }}
              </el-dropdown-item>
              <el-dropdown-item v-if="canImportGroups" command="import" :icon="Upload">
                {{ t('products.groupImport.title') }}
              </el-dropdown-item>
              <el-dropdown-item command="groups" :divided="canCreateProducts">
                {{ t('products.manageGroups') }}
              </el-dropdown-item>
              <el-dropdown-item v-if="canViewCharacteristics" command="characteristics">
                {{ t('products.manageCharacteristics') }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>
    </PageHeader>

    <div class="product-content">
      <section class="product-panel product-search-panel">
        <button
          v-if="isMobileViewport && mobileSearchCollapsed"
          class="product-mobile-search-toggle"
          type="button"
          aria-expanded="false"
          :aria-label="t('products.filters')"
          @click="mobileSearchCollapsed = false"
        >
          <span>
            <strong>{{ t('products.filters') }}</strong>
            <em>{{ mobileSearchSummary }}</em>
          </span>
          <el-icon><ArrowDown /></el-icon>
        </button>

        <div v-show="!isMobileViewport || !mobileSearchCollapsed" class="product-panel__body">
          <div class="product-filter-heading">
            <h2>{{ t('products.filters') }}</h2>
          </div>
          <ProductFilterSection v-if="canReviewCandidates" v-model:open="searchSettingsOpen" :title="t('products.searchSettings')">
            <div class="catalogue-search-toolbar">
              <fieldset class="catalogue-search-targets">
                <legend>{{ t('products.searchTargets') }}</legend>
                <el-checkbox-group v-model="form.targets" @change="applySearchConfiguration">
                  <el-checkbox
                    v-for="target in targetOptions"
                    :key="target.value"
                    :label="target.value"
                    :disabled="form.targets.length === 1 && form.targets.includes(target.value)"
                  >
                    {{ target.label }}
                    <span v-if="form.targets.includes(target.value)" class="catalogue-search-target-count">
                      {{ targetCount(target.value).toLocaleString(locale) }}
                    </span>
                  </el-checkbox>
                </el-checkbox-group>
              </fieldset>
            </div>
            <div class="catalogue-search-matching">
              <div class="catalogue-search-presets">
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

              <fieldset class="catalogue-search-option-group">
                <legend>{{ t('products.skuMatching') }}</legend>
                <el-checkbox-group v-model="form.skuModes" @change="applySearchConfiguration">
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

              <fieldset class="catalogue-search-option-group">
                <legend>{{ t('products.nameMatching') }}</legend>
                <el-checkbox-group v-model="form.nameModes" @change="applySearchConfiguration">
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
          </ProductFilterSection>
          <ProductFilterSection v-model:open="catalogueFiltersOpen" :title="t('products.catalogueFilters')">
            <div class="catalogue-search-filters">
              <div class="catalogue-search-producers">
                <label class="product-field-label">{{ t('common.labels.producer') }}</label>
                <ProducerMultiSelector
                  v-if="canReviewCandidates"
                  v-model="form.producerIds"
                  size="small"
                  :placeholder="t('products.allProducers')"
                />
                <ProducerSelector
                  v-else
                  :model-value="form.producerIds[0]"
                  size="small"
                  :placeholder="t('products.allProducers')"
                  @update:model-value="setSingleProducer"
                />
              </div>
              <div class="catalogue-search-groups">
                <label class="product-field-label">{{ t('products.productGroups') }}</label>
                <ProductGroupMultiSelector
                  :key="productGroupsRevision"
                  v-model="form.productGroupIds"
                  size="small"
                  :placeholder="t('products.allProductGroups')"
                />
              </div>
            </div>
          </ProductFilterSection>
          <ProductFilterSection
            v-if="form.targets.includes('Products') || countProductCriteria(form.criteria) > 0"
            v-model:open="characteristicsFiltersOpen"
            :title="t('products.criteria.title')"
          >
            <ProductCriteriaFilters v-model="form.criteria" :can-view-characteristics="canViewCharacteristics">
              <CatalogueCharacteristicFilters
                v-if="canLoadCharacteristicFacets"
                v-model="form.criteria.characteristics"
                :filter="characteristicFacetFilter"
                :facets="characteristicFacets"
                :facets-loading="facetsLoading"
                :facet-error="facetError"
                @retry-facets="refreshCharacteristicFacets(characteristicFacetFilter, true)"
              />
            </ProductCriteriaFilters>
          </ProductFilterSection>

          <p v-if="searchValidationMessage" class="catalogue-search-validation">{{ searchValidationMessage }}</p>
        </div>
        <div v-show="!isMobileViewport || !mobileSearchCollapsed" class="product-filter-footer">
          <el-button plain @click="resetFilters">{{ t('products.resetFilters') }}</el-button>
        </div>
      </section>

      <section class="product-panel product-results-panel">
        <div class="product-results-search">
          <div class="catalogue-search-primary">
            <div class="catalogue-search-query">
              <label class="product-field-label">{{ t('common.labels.search') }}</label>
              <el-autocomplete
                v-model="form.query"
                :fetch-suggestions="querySearchHistory"
                :prefix-icon="Search"
                clearable
                size="large"
                value-key="value"
                class="w-full"
                :placeholder="t('products.catalogueSearchPlaceholder')"
                @select="selectSearchHistory"
                @keyup.enter="submitSearch"
              >
                <template #default="{ item }">
                  <div class="product-search-history-option">
                    <el-icon><Clock /></el-icon>
                    <span>{{ item.value }}</span>
                  </div>
                </template>
              </el-autocomplete>
            </div>

            <div class="catalogue-search-actions">
              <el-button type="primary" size="large" :disabled="Boolean(searchValidationMessage)" @click="submitSearch">
                {{ t('products.find') }}
              </el-button>
            </div>
          </div>
        </div>
        <header class="product-results-header">
          <div>
            <h2>{{ t('products.results') }}</h2>
            <p>{{ resultTitle }}</p>
          </div>
          <div class="product-results-aside">
            <div v-if="!loadError && !isLoading" class="product-results-meta">
              {{ t(hasExactTotal ? 'products.foundCount' : 'products.shownCount', { count: totalResults.toLocaleString(locale) }) }}
            </div>
            <div class="product-results-tools">
              <div class="product-highlight-toggle">
                <span class="product-highlight-toggle__sample" aria-hidden="true">Aa</span>
                <span>{{ t('products.displayHighlights') }}</span>
                <el-switch
                  v-model="form.includeHighlights"
                  size="small"
                  :aria-label="t('products.includeHighlights')"
                  @change="applySearchConfiguration"
                />
              </div>
              <div class="product-sort-hint"><kbd>Shift</kbd> + {{ t('products.multiSortShort') }}</div>
            </div>
          </div>
        </header>

        <div
          ref="resultsScroll"
          v-loading="isLoading"
          class="catalogue-results-scroll"
          tabindex="0"
          :aria-label="t('products.results')"
          :aria-description="t('products.keyboardNavigation')"
          @focus="ensureSelectedResult"
          @keydown="handleResultsKeydown"
        >
        <DataLoadError v-if="loadError" :error="loadError" @retry="loadProducts" />
        <template v-else>
        <el-table
          :data="catalogueResults"
          :row-class-name="catalogueResultRowClass"
          height="100%"
          class="products-table products-table--desktop"
          @row-click="openCatalogueResult"
          @row-dblclick="openCatalogueResultDetails"
        >
          <el-table-column prop="sku" :label="t('products.productColumn')" min-width="300">
            <template #header>
              <SortableColumnHeader :label="t('products.productColumn')" field="sku" :sort-by="activeSort()" :title="t('products.multiSortHint')" @toggle="toggleSort" />
            </template>
            <template #default="{ row }">
              <button class="product-identity" type="button" @click.stop="openCatalogueResult(row)">
                <span class="product-identity__primary">
                  <ProductSkuCell
                    v-if="row.kind === 'product'"
                    :sku="row.sku"
                    :indicator="row.product.indicator"
                    :highlight="resultSkuHighlight(row)"
                  />
                  <strong v-else class="candidate-sku"><SearchHighlightedText :text="resultSkuHighlight(row)" /></strong>
                  <span v-if="row.kind === 'candidate'" class="catalogue-source-label catalogue-source-label--candidate">
                    {{ t('products.catalogueSourceCandidate') }}
                  </span>
                </span>
                <span class="product-identity__name">
                  <template v-for="(fragment, index) in resultNameFragments(row)" :key="`${fragment}-${index}`">
                    <span v-if="index > 0"> · </span><SearchHighlightedText :text="fragment" />
                  </template>
                </span>
              </button>
            </template>
          </el-table-column>
          <el-table-column prop="producerId" :label="t('common.labels.producer')" min-width="150">
            <template #header>
              <SortableColumnHeader :label="t('common.labels.producer')" field="producerId" :sort-by="activeSort()" :title="t('products.multiSortHint')" @toggle="toggleSort" />
            </template>
            <template #default="{ row }">
              {{ producerName(row.producerId) }}
            </template>
          </el-table-column>
          <el-table-column prop="stock" :label="t('products.stock')" min-width="120">
            <template #header>
              <SortableColumnHeader :label="t('products.stock')" field="stock" :sort-by="activeSort()" :title="t('products.multiSortHint')" :disabled="!form.targets.includes('Products')" @toggle="toggleSort" />
            </template>
            <template #default="{ row }">
              <ProductStockCell v-if="row.kind === 'product'" :stock="row.product.stock" />
              <span v-else class="text-slate-400">—</span>
            </template>
          </el-table-column>
          <el-table-column fixed="right" :label="t('common.labels.actions')" width="104" align="right">
            <template #default="{ row }">
              <div class="flex justify-end gap-1" @click.stop>
                <ActionIconButton
                  v-if="row.kind === 'product' && canViewPriceOffers"
                  :label="t('priceOffers.open')"
                  :icon="Money"
                  @click="openPriceOffers(row.product)"
                />
                <ActionIconButton :label="row.kind === 'product' ? t('products.openProduct') : t('products.openCandidate')" :icon="View" @click="openCatalogueResultDetails(row)" />
              </div>
            </template>
          </el-table-column>
        </el-table>

        <div class="products-mobile-list">
          <article
            v-for="row in catalogueResults"
            :key="row.key"
            :class="[
              'product-mobile-row',
              {
                'product-mobile-row--candidate': row.kind === 'candidate',
                'product-mobile-row--selected': selectedResultKey === row.key,
              },
            ]"
            role="button"
            tabindex="0"
            @click="openCatalogueResult(row)"
            @focus="selectedResultKey = row.key"
            @keydown.enter.self.prevent="openCatalogueResult(row)"
            @keydown.space.self.prevent="openCatalogueResult(row)"
          >
            <div class="product-mobile-row__header">
              <button class="product-identity" type="button" @click.stop="openCatalogueResult(row)">
                <span class="product-identity__primary">
                <ProductSkuCell
                  v-if="row.kind === 'product'"
                  :sku="row.sku"
                  :indicator="row.product.indicator"
                  :highlight="resultSkuHighlight(row)"
                />
                <strong v-else class="candidate-sku"><SearchHighlightedText :text="resultSkuHighlight(row)" /></strong>
                  <span v-if="row.kind === 'candidate'" class="catalogue-source-label catalogue-source-label--candidate">
                    {{ t('products.catalogueSourceCandidate') }}
                  </span>
                </span>
                <span class="product-identity__name">
                  <template v-for="(fragment, index) in resultNameFragments(row)" :key="`${fragment}-${index}`">
                    <span v-if="index > 0"> · </span><SearchHighlightedText :text="fragment" />
                  </template>
                </span>
              </button>
              <div class="product-mobile-row__actions" @click.stop>
                <ActionIconButton
                  v-if="row.kind === 'product' && canViewPriceOffers"
                  :label="t('priceOffers.open')"
                  :icon="Money"
                  @click="openPriceOffers(row.product)"
                />
                <ActionIconButton :label="row.kind === 'product' ? t('products.openProduct') : t('products.openCandidate')" :icon="View" @click="openCatalogueResultDetails(row)" />
              </div>
            </div>

            <dl class="product-mobile-row__meta">
              <div>
                <dt>{{ t('common.labels.producer') }}</dt>
                <dd>{{ producerName(row.producerId) }}</dd>
              </div>
              <div>
                <dt>{{ t('products.stock') }}</dt>
                <dd><ProductStockCell v-if="row.kind === 'product'" :stock="row.product.stock" /><span v-else>—</span></dd>
              </div>
            </dl>
          </article>

          <el-empty
            v-if="!isLoading && catalogueResults.length === 0"
            :description="t('products.notFound')"
            :image-size="64"
          />
        </div>
        </template>
        </div>

        <footer v-if="!loadError" class="product-results-footer">
          <ZeroPagination v-model:page="page" v-model:size="size" :has-next="hasNext" />
        </footer>
      </section>
    </div>

    <CreateProductsCrossesDialog v-if="canCreateProducts" v-model="createDialogOpen" @saved="loadProducts" />
    <ProductGroupImportDialog v-if="canImportGroups" v-model="importDialogOpen" @saved="loadProducts" />
    <ProductGroupsDrawer v-model="groupsDrawerOpen" :can-edit="canManageDetails" @saved="onProductGroupSaved" />
    <CharacteristicsDrawer v-if="canViewCharacteristics" v-model="characteristicsDrawerOpen" :can-edit="canManageDetails" />
    <ProductQuickViewDrawer
      v-model="quickViewOpen"
      :product="selectedQuickProduct"
      :producer-name="selectedQuickProduct ? producerName(selectedQuickProduct.producerId) : undefined"
      :can-view-price-offers="canViewPriceOffers"
      @closed="restoreCatalogueFocus"
      @open-product="openCrosses"
      @open-prices="openPricesFromQuickView"
    />
    <ProductPriceOffersDialog
      v-if="selectedPriceProduct && canViewPriceOffers"
      v-model="priceOffersDialogOpen"
      :product-id="selectedPriceProduct.id"
      :product-label="`${selectedPriceProduct.sku} - ${selectedPriceProduct.name}`"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowDown, Clock, Money, MoreFilled, Plus, Search, Upload, View } from '@element-plus/icons-vue'
import { useDebounceFn, useMediaQuery } from '@vueuse/core'
import ActionIconButton from '@/components/common/ActionIconButton.vue'
import SearchHighlightedText from '@/components/common/SearchHighlightedText.vue'
import ZeroPagination from '@/components/common/ZeroPagination.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'
import CreateProductsCrossesDialog from '@/components/products/CreateProductsCrossesDialog.vue'
import ProductGroupImportDialog from '@/components/products/ProductGroupImportDialog.vue'
import ProductGroupsDrawer from '@/components/products/ProductGroupsDrawer.vue'
import CatalogueCharacteristicFilters from '@/components/products/CatalogueCharacteristicFilters.vue'
import CharacteristicsDrawer from '@/components/products/CharacteristicsDrawer.vue'
import ProductCriteriaFilters from '@/components/products/ProductCriteriaFilters.vue'
import ProductFilterSection from '@/components/products/ProductFilterSection.vue'
import ProductQuickViewDrawer from '@/components/products/ProductQuickViewDrawer.vue'
import ProductPriceOffersDialog from '@/components/pricing/ProductPriceOffersDialog.vue'
import ProductSkuCell from '@/components/products/ProductSkuCell.vue'
import ProductStockCell from '@/components/products/ProductStockCell.vue'
import SortableColumnHeader from '@/components/common/SortableColumnHeader.vue'
import ProducerMultiSelector from '@/components/selectors/ProducerMultiSelector.vue'
import ProducerSelector from '@/components/selectors/ProducerSelector.vue'
import ProductGroupMultiSelector from '@/components/selectors/ProductGroupMultiSelector.vue'
import type { CatalogueProductFilterInput } from '@/graphql/generated/graphql.ts'
import { getCatalogueCharacteristicFacets, type CatalogueCharacteristicFacet } from '@/services/graphql/products.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import {
  type CatalogueCandidateSearchModel,
  type CatalogueSearchFieldsRequest,
  type SearchMatchType,
  type SearchTarget,
  catalogueProductFilter,
  searchCatalogue,
  searchProducts,
  searchProductsBySku,
} from '@/services/api/search.ts'
import { usePermissions } from '@/composables/usePermissions.ts'
import { useProductSearchHistory } from '@/composables/useProductSearchHistory.ts'
import { nextSortValues, sortField } from '@/composables/useMultiSort.ts'
import { useI18n } from '@/i18n'
import { loadCatalogueSearchPreferences, saveCatalogueSearchPreferences } from '@/utils/catalogueSearchPreferences.ts'
import { resolveSkuHighlight } from '@/utils/searchHighlights.ts'
import {
  countProductCriteria,
  emptyProductCriteria,
  parseProductCriteriaDraft,
  toProductCriteriaInput,
  validateProductCriteria,
  type ProductCriteriaDraft,
} from '@/models/productCriteriaModel.ts'

interface ProductSearchHistoryItem {
  value: string
}

interface ProductSearchForm {
  query: string
  targets: SearchTarget[]
  skuModes: SearchMatchType[]
  nameModes: SearchMatchType[]
  includeHighlights: boolean
  producerIds: number[]
  productGroupIds: number[]
  criteria: ProductCriteriaDraft
}

type SearchPreset = 'Exact' | 'Normal' | 'Broad'

type CatalogueResultRow =
  | {
      key: string
      kind: 'product'
      sku: string
      producerId: number
      product: ProductSearchModel
    }
  | {
      key: string
      kind: 'candidate'
      sku: string
      producerId: number
      candidate: CatalogueCandidateSearchModel
    }

const route = useRoute()
const router = useRouter()
const { locale, t } = useI18n()

const products = ref<ProductSearchModel[]>([])
const catalogueCandidates = ref<CatalogueCandidateSearchModel[]>([])
const productsTotal = ref(0)
const candidatesTotal = ref(0)
const page = ref(0)
const size = ref(20)
const productSortBy = ref<string[]>([])
const candidateSortBy = ref<string[]>([])
const hasNext = ref(false)
const isLoading = ref(false)
const loadError = ref<DataLoadErrorKind | null>(null)
const producerNames = ref<Record<number, string>>({})
const createDialogOpen = ref(false)
const importDialogOpen = ref(false)
const groupsDrawerOpen = ref(false)
const characteristicsDrawerOpen = ref(false)
const productGroupsRevision = ref(0)
let resultsScrollPosition: number | null = null
const priceOffersDialogOpen = ref(false)
const selectedPriceProduct = ref<ProductSearchModel | null>(null)
const quickViewOpen = ref(false)
const selectedQuickProduct = ref<ProductSearchModel | null>(null)
const mobileSearchCollapsed = ref(false)
const searchSettingsOpen = ref(true)
const catalogueFiltersOpen = ref(false)
const characteristicsFiltersOpen = ref(false)
const selectedResultKey = ref<string | null>(null)
const resultsScroll = ref<HTMLElement | null>(null)
const isMobileViewport = useMediaQuery('(max-width: 760px)')
const { hasPermission } = usePermissions()
const canCreateProducts = computed(() => hasPermission('ARTICLES_CREATE'))
const canImportGroups = computed(() => hasPermission('ARTICLES_GET_MAIN') && hasPermission('ARTICLES_CREATE', 'ARTICLE_CROSSES_CREATE'))
const canManageDetails = computed(() => hasPermission('ARTICLES_DETAILS_EDIT'))
const canViewCharacteristics = computed(() => hasPermission('ARTICLES_DETAILS_GET'))
const canViewPriceOffers = computed(() => hasPermission('PRICES_GET_DETAILED'))
const canReviewCandidates = computed(() => hasPermission('CATALOGUE_CANDIDATES_REVIEW'))
const { searchHistory, rememberSearch: rememberSearchInHistory } = useProductSearchHistory()
let productsRequestId = 0
let suspendAutoSearch = false
let searchPreferences = loadCatalogueSearchPreferences()

const form = reactive<ProductSearchForm>({
  query: '',
  targets: [...searchPreferences.targets],
  skuModes: [...searchPreferences.skuModes],
  nameModes: [...searchPreferences.nameModes],
  includeHighlights: searchPreferences.includeHighlights,
  producerIds: [],
  productGroupIds: [],
  criteria: emptyProductCriteria(),
})

const canLoadCharacteristicFacets = computed(() => hasPermission('ARTICLES_GET_MAIN') && form.targets.includes('Products'))
const characteristicFacetFilter = shallowRef<CatalogueProductFilterInput | null>(null)
const characteristicFacets = shallowRef<CatalogueCharacteristicFacet[]>([])
const facetsLoading = ref(false)
const facetError = ref(false)
let facetRequest: AbortController | undefined

onScopeDispose(() => facetRequest?.abort())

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
const targetOptions = computed<{ value: SearchTarget; label: string }[]>(() => [
  { value: 'Products', label: t('products.catalogueProducts') },
  { value: 'CatalogueCandidates', label: t('products.catalogueCandidates') },
])
const searchPresetOptions = computed<{ value: SearchPreset; label: string }[]>(() => [
  { value: 'Exact', label: t('products.searchPresets.Exact') },
  { value: 'Normal', label: t('products.searchPresets.Normal') },
  { value: 'Broad', label: t('products.searchPresets.Broad') },
])
const currentSearchPreset = computed<SearchPreset | 'Custom'>(() => {
  const preset = (Object.entries(searchPresets) as [SearchPreset, (typeof searchPresets)[SearchPreset]][])
    .find(([, modes]) => sameModes(form.skuModes, modes.sku) && sameModes(form.nameModes, modes.name))
  return preset?.[0] ?? 'Custom'
})
const catalogueResults = computed<CatalogueResultRow[]>(() => [
  ...(form.targets.includes('Products')
    ? products.value.map((product) => ({
        key: `product-${product.id}`,
        kind: 'product' as const,
        sku: product.sku,
        producerId: product.producerId,
        product,
      }))
    : []),
  ...(form.targets.includes('CatalogueCandidates')
    ? catalogueCandidates.value.map((candidate) => ({
        key: `candidate-${candidate.id}`,
        kind: 'candidate' as const,
        sku: candidate.sku,
        producerId: candidate.producerId,
        candidate,
      }))
    : []),
])
const totalResults = computed(() => (
  (form.targets.includes('Products') ? productsTotal.value : 0)
  + (form.targets.includes('CatalogueCandidates') ? candidatesTotal.value : 0)
))
const hasExactTotal = computed(() => canReviewCandidates.value)

const resultTitle = computed(() => {
  const query = form.query.trim()
  if (query) return t('products.queryResult', { query })
  return form.producerIds.length > 0 || form.productGroupIds.length > 0 || countProductCriteria(form.criteria) > 0
    ? t('products.filteredProducts') : t('products.allProducts')
})

const searchValidationMessage = computed(() => {
  if (form.targets.length === 0) return t('products.selectSearchTarget')
  if (countProductCriteria(form.criteria) > 0 && !form.targets.includes('Products')) return t('products.criteria.requiresProducts')
  const criteriaError = validateProductCriteria(form.criteria)
  if (criteriaError) return t(`products.criteria.${criteriaError}`)
  if (form.skuModes.length === 0 && form.nameModes.length === 0) return t('products.selectSearchField')
  const queryLength = form.query.trim().length
  const selectedModes = [...form.skuModes, ...form.nameModes]
  if (queryLength > 0 && queryLength < 4 && selectedModes.every((mode) => mode === 'Fuzzy')) {
    return t('products.fuzzyMinimum')
  }
  return ''
})

const mobileSearchSummary = computed(() => {
  const parts = [form.targets.map((target) => targetOptions.value.find((option) => option.value === target)?.label).join(', ')]
  if (form.producerIds.length > 0) parts.push(t('products.producersSelected', { count: form.producerIds.length }))
  if (form.productGroupIds.length > 0) parts.push(t('products.productGroupsSelected', { count: form.productGroupIds.length }))
  if (countProductCriteria(form.criteria) > 0) parts.push(t('products.criteria.criteriaCount', { count: countProductCriteria(form.criteria) }))
  return parts.join(' · ')
})

const debouncedProductSearch = useDebounceFn(async () => {
  if (suspendAutoSearch || searchValidationMessage.value) return

  const query = form.query.trim()
  if (query === (queryString('query') ?? '').trim()) return

  rememberSearch(query)
  await applyFilters(true)
}, 450)

function sameModes(left: SearchMatchType[], right: SearchMatchType[]) {
  return left.length === right.length && right.every((mode) => left.includes(mode))
}

function targetCount(target: SearchTarget) {
  return target === 'Products' ? productsTotal.value : candidatesTotal.value
}

async function applySearchPreset(preset: SearchPreset) {
  form.skuModes = [...searchPresets[preset].sku]
  form.nameModes = [...searchPresets[preset].name]
  await applySearchConfiguration()
}

function rememberSearch(query: string) {
  rememberSearchInHistory(query, locale.value)
}

function querySearchHistory(query: string, callback: (items: ProductSearchHistoryItem[]) => void) {
  const normalizedQuery = query.trim().toLocaleLowerCase(locale.value)
  const items = searchHistory.value
    .filter((item) => !normalizedQuery || item.toLocaleLowerCase(locale.value).includes(normalizedQuery))
    .map((value) => ({ value }))
  callback(items)
}

function selectSearchHistory(item: ProductSearchHistoryItem) {
  suspendAutoSearch = true
  form.query = item.value
  void submitSearch()
  void nextTick(() => {
    suspendAutoSearch = false
  })
}

function producerName(id: number) {
  return producerNames.value[id] ?? '—'
}

function candidateNames(candidate: CatalogueCandidateSearchModel) {
  return candidate.names.length > 0
    ? candidate.names.join(' · ')
    : t('products.noCandidateNames')
}

function highlightFragments(
  highlights: Record<string, string[]> | null | undefined,
  field: string,
  fallback: string,
) {
  const fragments = highlights?.[field]?.filter(Boolean)
  return fragments && fragments.length > 0 ? fragments : [fallback]
}

function resultSkuHighlight(row: CatalogueResultRow) {
  const source = row.kind === 'product' ? row.product : row.candidate
  return resolveSkuHighlight(
    row.sku,
    source.highlights?.sku ?? source.highlights?.normalizedSku,
  )
}

function resultNameFragments(row: CatalogueResultRow) {
  return row.kind === 'product'
    ? highlightFragments(row.product.highlights, 'name', row.product.name)
    : highlightFragments(row.candidate.highlights, 'names', candidateNames(row.candidate))
}

function catalogueResultRowClass({ row }: { row: CatalogueResultRow }) {
  return [
    row.kind === 'candidate' ? 'catalogue-result-row--candidate' : 'catalogue-result-row--product',
    selectedResultKey.value === row.key ? 'catalogue-result-row--selected' : '',
  ].filter(Boolean).join(' ')
}

function openCatalogueResult(row: CatalogueResultRow) {
  selectedResultKey.value = row.key
  if (row.kind === 'product') {
    openQuickView(row.product)
    return
  }
  openCandidate(row.candidate)
}

function openCatalogueResultDetails(row: CatalogueResultRow) {
  selectedResultKey.value = row.key
  if (row.kind === 'product') {
    openCrosses(row.product.id)
    return
  }
  openCandidate(row.candidate)
}

function ensureSelectedResult() {
  if (!catalogueResults.value.some((row) => row.key === selectedResultKey.value)) {
    selectedResultKey.value = catalogueResults.value[0]?.key ?? null
  }
}

function selectResultAt(index: number) {
  const row = catalogueResults.value[index]
  if (!row) return
  selectedResultKey.value = row.key
  void nextTick(() => {
    const selected = resultsScroll.value?.querySelector<HTMLElement>(isMobileViewport.value
      ? '.product-mobile-row--selected' : '.catalogue-result-row--selected')
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (isMobileViewport.value) selected?.focus({ preventScroll: true })
  })
}

function handleResultsKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const isResult = event.target === event.currentTarget || target?.matches('.product-mobile-row')
  if (!isResult || event.defaultPrevented || isLoading.value || loadError.value || event.altKey
    || catalogueResults.value.length === 0) return
  const currentIndex = Math.max(0, catalogueResults.value.findIndex((row) => row.key === selectedResultKey.value))

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (event.key === 'Home') selectResultAt(0)
    else if (event.key === 'End') selectResultAt(catalogueResults.value.length - 1)
    else selectResultAt(Math.min(
      catalogueResults.value.length - 1,
      Math.max(0, currentIndex + (event.key === 'ArrowDown' ? 1 : -1)),
    ))
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    if (event.repeat) return
    const row = catalogueResults.value[currentIndex]
    if (!row) return
    if (event.ctrlKey || event.metaKey) openCatalogueResultDetails(row)
    else openCatalogueResult(row)
    return
  }

  if (event.key === 'Escape' && quickViewOpen.value) {
    event.preventDefault()
    quickViewOpen.value = false
    resultsScroll.value?.focus()
  }
}

function restoreCatalogueFocus() {
  // Run after the drawer has restored its own saved focus (which may be a row button).
  requestAnimationFrame(() => {
    if (route.name !== 'products' || quickViewOpen.value || priceOffersDialogOpen.value) return
    resultsScroll.value?.focus({ preventScroll: true })
  })
}

function openCandidate(candidate: CatalogueCandidateSearchModel) {
  router.push({
    name: 'catalogue-enrichment',
    query: {
      sku: candidate.sku,
      candidateId: candidate.id,
    },
  })
}

function openCrosses(productId: number) {
  quickViewOpen.value = false
  router.push({
    name: 'product-details',
    params: { id: productId },
  })
}

function openQuickView(product: ProductSearchModel) {
  selectedQuickProduct.value = product
  quickViewOpen.value = true
}

function openPriceOffers(product: ProductSearchModel) {
  selectedPriceProduct.value = product
  priceOffersDialogOpen.value = true
}

function openPricesFromQuickView(product: ProductSearchModel) {
  quickViewOpen.value = false
  openPriceOffers(product)
}

function queryString(name: string) {
  const value = route.query[name]
  return typeof value === 'string' ? value : undefined
}

function queryNumber(name: string) {
  const value = queryString(name)
  if (!value) return undefined

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function queryValues<T extends string>(name: string, allowed: T[]) {
  const value = queryString(name)
  if (!value) return []
  return [...new Set(value.split(',').filter((item): item is T => allowed.includes(item as T)))]
}

function queryNumbers(name: string) {
  return (queryString(name) ?? '')
    .split(',')
    .map(Number)
    .filter((value) => Number.isInteger(value) && value > 0)
}

function syncFormFromRoute() {
  form.query = queryString('query') ?? ''
  const routeTargets = queryValues('targets', ['Products', 'CatalogueCandidates'] satisfies SearchTarget[])
  form.targets = canReviewCandidates.value
    ? routeTargets.length > 0 ? routeTargets : [...searchPreferences.targets]
    : ['Products']
  const routeSkuModes = queryValues('skuModes', searchMatchTypes)
  const routeNameModes = queryValues('nameModes', searchMatchTypes)
  form.skuModes = routeSkuModes.length > 0 || routeNameModes.length > 0
    ? routeSkuModes
    : [...searchPreferences.skuModes]
  form.nameModes = routeSkuModes.length > 0 || routeNameModes.length > 0
    ? routeNameModes
    : [...searchPreferences.nameModes]
  form.includeHighlights = searchPreferences.includeHighlights
  const requestedProducerIds = queryNumbers('producerIds')
  form.producerIds = canReviewCandidates.value ? requestedProducerIds : requestedProducerIds.slice(0, 1)
  form.productGroupIds = queryNumbers('productGroupIds')
  form.criteria = parseProductCriteriaDraft(queryString('criteria') ?? null)
  page.value = queryNumber('page') ?? 0
  size.value = queryNumber('size') ?? 20
  productSortBy.value = (queryString('productSort') ?? '').split(',').filter(Boolean)
  candidateSortBy.value = (queryString('candidateSort') ?? '').split(',').filter(Boolean)
}

function buildRouteQuery(resetPage: boolean) {
  return {
    query: form.query.trim() || undefined,
    targets: canReviewCandidates.value ? form.targets.join(',') : undefined,
    skuModes: canReviewCandidates.value ? form.skuModes.join(',') : undefined,
    nameModes: canReviewCandidates.value ? form.nameModes.join(',') : undefined,
    producerIds: form.producerIds.length > 0 ? form.producerIds.join(',') : undefined,
    productGroupIds: form.productGroupIds.length > 0 ? form.productGroupIds.join(',') : undefined,
    criteria: countProductCriteria(form.criteria) > 0 ? JSON.stringify(form.criteria) : undefined,
    productSort: productSortBy.value.length > 0 ? productSortBy.value.join(',') : undefined,
    candidateSort: candidateSortBy.value.length > 0 ? candidateSortBy.value.join(',') : undefined,
    page: resetPage ? 0 : page.value,
    size: size.value,
  }
}

async function applyFilters(replaceRoute = false) {
  const previousPath = route.fullPath
  const navigate = replaceRoute ? router.replace : router.push
  await navigate({
    name: 'products',
    query: buildRouteQuery(true),
  })
  if (route.fullPath === previousPath) await loadProducts()
}

async function applySearchConfiguration() {
  rememberSearchPreferences()
  await applyFilters(true)
}

function rememberSearchPreferences() {
  searchPreferences = {
    targets: [...form.targets],
    skuModes: [...form.skuModes],
    nameModes: [...form.nameModes],
    includeHighlights: form.includeHighlights,
  }
  saveCatalogueSearchPreferences(searchPreferences)
}

function isLastSearchMode(field: 'sku' | 'name', mode: SearchMatchType) {
  const modes = field === 'sku' ? form.skuModes : form.nameModes
  return modes.includes(mode) && form.skuModes.length + form.nameModes.length === 1
}

function setSingleProducer(producerId?: number) {
  form.producerIds = producerId ? [producerId] : []
}

function handleProductsAction(command: string) {
  if (command === 'import' && canImportGroups.value) {
    importDialogOpen.value = true
  } else if (command === 'create' && canCreateProducts.value) {
    createDialogOpen.value = true
  } else if (command === 'groups') {
    resultsScrollPosition = resultsScroll.value?.scrollTop ?? null
    groupsDrawerOpen.value = true
  } else if (command === 'characteristics' && canViewCharacteristics.value) {
    resultsScrollPosition = resultsScroll.value?.scrollTop ?? null
    characteristicsDrawerOpen.value = true
  }
}

function onProductGroupSaved() {
  productGroupsRevision.value += 1
}

function restoreProductsScroll() {
  if (resultsScrollPosition === null) return
  const position = resultsScrollPosition
  void nextTick(() => {
    if (resultsScroll.value) resultsScroll.value.scrollTop = position
  })
}

async function submitSearch() {
  if (searchValidationMessage.value) return
  rememberSearch(form.query)
  await applyFilters()
  if (isMobileViewport.value) {
    mobileSearchCollapsed.value = true
  }
}

async function resetFilters() {
  suspendAutoSearch = true
  form.query = ''
  form.producerIds = []
  form.productGroupIds = []
  form.criteria = emptyProductCriteria()
  productSortBy.value = []
  candidateSortBy.value = []

  await router.push({
    name: 'products',
    query: { page: 0, size: size.value },
  })
  suspendAutoSearch = false
}

function activeSort() {
  return form.targets.includes('Products') ? productSortBy.value : candidateSortBy.value
}

async function toggleSort(field: string, event: MouseEvent) {
  const currentSort = activeSort()
  const nextSort = nextSortValues(currentSort, field, event.shiftKey, 'suffix')
  const candidateFields = new Set(['sku', 'producerId'])

  productSortBy.value = form.targets.includes('Products') ? nextSort : []
  candidateSortBy.value = form.targets.includes('CatalogueCandidates')
    ? nextSort.filter((item) => candidateFields.has(sortField(item)))
    : []

  await router.push({
    name: 'products',
    query: buildRouteQuery(true),
  })
}

async function refreshCharacteristicFacets(filter: CatalogueProductFilterInput | null, retry = false) {
  if (!retry && JSON.stringify(filter) === JSON.stringify(characteristicFacetFilter.value)) return
  facetRequest?.abort()
  characteristicFacetFilter.value = filter
  facetError.value = false
  facetsLoading.value = filter !== null

  if (!filter) {
    characteristicFacets.value = []
    return
  }

  const request = new AbortController()
  facetRequest = request
  try {
    const facets = await getCatalogueCharacteristicFacets(filter, request.signal)
    if (!request.signal.aborted) characteristicFacets.value = facets
  } catch {
    if (!request.signal.aborted) facetError.value = true
  } finally {
    if (!request.signal.aborted) facetsLoading.value = false
  }
}

async function loadProducts() {
  const currentRequestId = ++productsRequestId
  isLoading.value = true
  loadError.value = null
  try {
    if (searchValidationMessage.value) return
    const query = form.query.trim()
    const onlySku = form.nameModes.length === 0 && form.skuModes.length > 0
    const searchMode = (form.skuModes.length === 1 ? form.skuModes[0] : undefined) ?? 'Full'
    let fields: CatalogueSearchFieldsRequest | undefined
    if (canReviewCandidates.value) {
      fields = { sku: form.skuModes, name: form.nameModes }
    } else if (onlySku) {
      fields = { sku: searchMode === 'Full' ? ['Exact', 'StartsWith', 'Contains'] : [searchMode], name: [] }
    }
    const filters = {
      query: query || undefined,
      fields,
      producerIds: [...form.producerIds],
      productGroupIds: [...form.productGroupIds],
      productCriteria: toProductCriteriaInput(form.criteria),
    }
    void refreshCharacteristicFacets(canLoadCharacteristicFacets.value ? catalogueProductFilter(filters) : null)

    if (canReviewCandidates.value) {
      const response = await searchCatalogue({
        ...filters,
        targets: form.targets,
        candidateMappingStatus: 'UNMAPPED',
        includeHighlights: form.includeHighlights && Boolean(query),
        page: page.value,
        size: size.value,
        sortBy: {
          products: productSortBy.value,
          catalogueCandidates: candidateSortBy.value,
        },
      })

      if (currentRequestId !== productsRequestId) return
      products.value = response.products.items
      catalogueCandidates.value = response.catalogueCandidates.items
      productsTotal.value = response.products.total
      candidatesTotal.value = response.catalogueCandidates.total
      const nextOffset = (page.value + 1) * size.value
      hasNext.value = (
        form.targets.includes('Products') && nextOffset < response.products.total
      ) || (
        form.targets.includes('CatalogueCandidates') && nextOffset < response.catalogueCandidates.total
      )
      loadProducerNames(response.products.items, response.catalogueCandidates.items)
      return
    }

    const resp = onlySku
      ? await searchProductsBySku({
          sku: query,
          producerId: form.producerIds[0],
          productGroupIds: filters.productGroupIds,
          productCriteria: filters.productCriteria,
          searchMode,
          page: page.value,
          size: size.value,
          sortBy: productSortBy.value,
        })
      : await searchProducts({
          query: query || undefined,
          producerId: form.producerIds[0],
          productGroupIds: filters.productGroupIds,
          productCriteria: filters.productCriteria,
          page: page.value,
          size: size.value,
          sortBy: productSortBy.value,
        })

    if (currentRequestId !== productsRequestId) return

    products.value = resp.products
    catalogueCandidates.value = []
    productsTotal.value = resp.products.length
    candidatesTotal.value = 0
    hasNext.value = resp.products.length === size.value
    loadProducerNames(resp.products)
  } catch (error) {
    if (currentRequestId === productsRequestId) loadError.value = classifyDataLoadError(error)
  } finally {
    if (currentRequestId === productsRequestId) {
      isLoading.value = false
    }
  }
}

function loadProducerNames(
  items: ProductSearchModel[],
  candidates: CatalogueCandidateSearchModel[] = [],
) {
  items.forEach((product) => {
    if (product.producerName) producerNames.value[product.producerId] = product.producerName
  })
  candidates.forEach((candidate) => {
    if (candidate.producerName) producerNames.value[candidate.producerId] = candidate.producerName
  })
}

watch(
  () => route.query,
  async () => {
    syncFormFromRoute()
    await loadProducts()
  },
)

watch(() => form.query, (query) => {
  if (suspendAutoSearch || query === (queryString('query') ?? '')) return
  void debouncedProductSearch()
})

watch(() => form.producerIds, (producerIds) => {
  if (suspendAutoSearch || producerIds.join(',') === (queryString('producerIds') ?? '')) return
  void applyFilters(true)
}, { deep: true })

watch(() => form.productGroupIds, (groupIds) => {
  if (suspendAutoSearch || groupIds.join(',') === (queryString('productGroupIds') ?? '')) return
  void applyFilters(true)
}, { deep: true })

const debouncedCriteriaSearch = useDebounceFn(() => {
  if (suspendAutoSearch || searchValidationMessage.value) return
  const serialized = countProductCriteria(form.criteria) > 0 ? JSON.stringify(form.criteria) : ''
  if (serialized === (queryString('criteria') ?? '')) return
  void applyFilters(true)
}, 400)

watch(() => form.criteria, () => {
  if (suspendAutoSearch) return
  void debouncedCriteriaSearch()
}, { deep: true })

watch(catalogueResults, (rows) => {
  if (!rows.some((row) => row.key === selectedResultKey.value)) {
    selectedResultKey.value = null
  }
})

watch(groupsDrawerOpen, (open) => {
  if (!open) restoreProductsScroll()
})

watch(characteristicsDrawerOpen, (open) => {
  if (!open) restoreProductsScroll()
})

watch(page, async () => {
  await router.push({
    name: 'products',
    query: buildRouteQuery(false),
  })
})

watch(size, async () => {
  page.value = 0
  await router.push({
    name: 'products',
    query: buildRouteQuery(true),
  })
})

onMounted(async () => {
  syncFormFromRoute()
  await loadProducts()
  if (isMobileViewport.value && (
    form.query.trim()
    || form.producerIds.length > 0
    || form.productGroupIds.length > 0
    || countProductCriteria(form.criteria) > 0
  )) {
    mobileSearchCollapsed.value = true
  }
})
</script>

<style scoped>
.product-page {
  display: flex;
  height: calc(100dvh - var(--app-viewport-offset, 56px));
  min-height: 560px;
  flex-direction: column;
  overflow: hidden;
  background: #f7f8fa;
}

.product-content {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 12px;
  padding: 16px;
}

.product-panel {
  overflow: hidden;
  border: 1px solid #dfe3e8;
  border-radius: 7px;
  background: #ffffff;
}

.product-panel__body {
  padding: 14px 16px;
}

.product-search-panel {
  display: flex;
  min-height: 0;
  flex-direction: column;
}

.product-search-panel .product-panel__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.product-filter-footer {
  flex: 0 0 auto;
  border-top: 1px solid #e2e8f0;
  padding: 10px 16px;
  background: #ffffff;
}

.product-filter-footer :deep(.el-button) {
  width: 100%;
  margin: 0;
}

.product-filter-heading h2 {
  margin: 0;
  color: #0f172a;
  font-size: 15px;
  font-weight: 700;
}

.product-mobile-search-toggle {
  display: none;
}

.product-field-label {
  display: block;
  margin-bottom: 6px;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.product-results-panel {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

.product-results-search {
  flex: 0 0 auto;
  border-bottom: 1px solid #dfe3e8;
  padding: 14px 16px;
}

.product-results-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid #dfe3e8;
  padding: 12px 16px;
}

.product-results-header h2 {
  margin: 0;
  color: #0f172a;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
}

.product-results-header p {
  margin: 3px 0 0;
  color: #64748b;
  font-size: 13px;
}

.product-results-meta {
  flex: 0 0 auto;
  color: #64748b;
  font-size: 12px;
  font-weight: 600;
}

.product-results-aside {
  display: grid;
  justify-items: end;
  gap: 4px;
}

.product-results-tools {
  display: flex;
  align-items: center;
  gap: 16px;
}

.product-highlight-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #475569;
  font-size: 11px;
}

.product-highlight-toggle__sample {
  color: #047857;
  font-size: 12px;
  font-weight: 750;
}

.product-sort-hint {
  color: #64748b;
  font-size: 11px;
}

.product-sort-hint kbd {
  border: 1px solid #cbd5e1;
  border-bottom-color: #94a3b8;
  border-radius: 4px;
  background: #f8fafc;
  padding: 1px 5px;
  color: #334155;
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
}

.catalogue-results-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.catalogue-results-scroll:focus-visible {
  outline: 2px solid #86bda4;
  outline-offset: -2px;
}

.product-results-footer {
  flex: 0 0 auto;
  border-top: 1px solid #dfe3e8;
  background: #fafafa;
  padding: 10px 16px;
}

.products-table {
  width: 100%;
}

.products-table :deep(.el-table__header th) {
  height: 42px;
  background: #f6f7f8;
  color: #475569;
  font-size: 12px;
  font-weight: 650;
}

.products-table :deep(.el-table__row) {
  cursor: pointer;
}

.products-table :deep(.el-table__row:hover > td.el-table__cell) {
  background: #fafbfc;
}

.products-table :deep(.catalogue-result-row--selected > td.el-table__cell) {
  background: #eef6f1;
}

.products-table :deep(.el-table__cell) {
  padding-top: 9px;
  padding-bottom: 9px;
  color: #1e293b;
}

.catalogue-search-primary {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
}

.catalogue-search-query,
.catalogue-search-producers,
.catalogue-search-groups {
  min-width: 0;
}

.catalogue-search-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.catalogue-search-targets {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

.catalogue-search-targets legend,
.catalogue-search-option-group legend {
  margin-bottom: 6px;
  color: #475569;
  font-size: 12px;
  font-weight: 650;
}

.catalogue-search-targets :deep(.el-checkbox-group),
.catalogue-search-option-group :deep(.el-checkbox-group) {
  display: flex;
  flex-direction: column;
  row-gap: 3px;
}

.catalogue-search-targets :deep(.el-checkbox),
.catalogue-search-option-group :deep(.el-checkbox) {
  height: 24px;
  margin-right: 0;
}

.catalogue-search-targets :deep(.el-checkbox__label),
.catalogue-search-option-group :deep(.el-checkbox__label) {
  padding-left: 6px;
  color: #334155;
  font-size: 12px;
}

.catalogue-search-target-count {
  margin-left: 4px;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.catalogue-search-filters {
  display: grid;
  gap: 14px;
}

.catalogue-search-filters .product-field-label {
  font-weight: 650;
}

.catalogue-search-matching {
  display: grid;
  gap: 12px;
  margin-top: 14px;
}

.catalogue-search-option-group {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

.catalogue-search-presets {
  min-width: 0;
}

.catalogue-search-presets > span {
  display: block;
  margin-bottom: 6px;
  color: #475569;
  font-size: 12px;
  font-weight: 650;
}

.catalogue-search-presets > div {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
}

.catalogue-search-presets button {
  border: 0;
  border-right: 1px solid #cbd5e1;
  background: #ffffff;
  padding: 5px 9px;
  color: #475569;
  font-size: 12px;
  cursor: pointer;
}

.catalogue-search-presets button:last-child {
  border-right: 0;
}

.catalogue-search-presets button:hover,
.catalogue-search-presets button:focus-visible {
  background: #f8fafc;
  color: #0f172a;
}

.catalogue-search-presets button:focus-visible {
  outline: 2px solid #86bda4;
  outline-offset: -2px;
}

.catalogue-search-presets button.is-active {
  background: #eef6f1;
  color: #047857;
  font-weight: 650;
}

.catalogue-search-validation {
  margin: 8px 0 0;
  color: #b42318;
  font-size: 12px;
  font-weight: 600;
}

.catalogue-search-filters :deep(.el-select),
.catalogue-search-primary :deep(.el-autocomplete) {
  min-width: 0;
}

.product-search-history-option {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.product-search-history-option .el-icon {
  flex: 0 0 auto;
  color: #94a3b8;
}

.product-search-history-option span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-identity {
  display: grid;
  min-width: 0;
  max-width: 100%;
  gap: 4px;
  border: 0;
  background: transparent;
  padding: 0;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.product-identity:hover :deep(.product-sku__text),
.product-identity:focus-visible :deep(.product-sku__text) {
  color: #047857;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.product-identity:focus-visible {
  outline: 2px solid #86bda4;
  outline-offset: 3px;
}

.product-identity__primary {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.catalogue-source-label {
  flex: 0 0 auto;
  border: 1px solid;
  border-radius: 4px;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 650;
  line-height: 1.4;
  white-space: nowrap;
}

.catalogue-source-label--candidate {
  border-color: #dbe3ef;
  background: #f8fafc;
  color: #002fa7;
}

.product-identity__name {
  overflow: hidden;
  color: #475569;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.candidate-sku {
  color: #0f172a;
  font-size: 13px;
  font-weight: 750;
}

.products-mobile-list {
  display: none;
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.product-mobile-row {
  border-bottom: 1px solid #eceff2;
  padding: 14px;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.product-mobile-row:last-child {
  border-bottom: 0;
}

.product-mobile-row:hover {
  background: #fafbfc;
}

.product-mobile-row--selected {
  background: #eef6f1;
}

.product-mobile-row:focus-visible {
  outline: 2px solid #86bda4;
  outline-offset: -2px;
}

.product-mobile-row__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.product-mobile-row__header .product-identity {
  flex: 1;
}

.product-mobile-row__actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
}

.product-mobile-row__meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
  margin: 14px 0 0;
  border-top: 1px solid #eceff2;
  padding-top: 12px;
}

.product-mobile-row__meta div {
  min-width: 0;
}

.product-mobile-row__meta dt {
  margin-bottom: 4px;
  color: #64748b;
  font-size: 11px;
  font-weight: 600;
}

.product-mobile-row__meta dd {
  overflow: hidden;
  margin: 0;
  color: #1e293b;
  font-size: 13px;
  font-weight: 550;
  text-overflow: ellipsis;
}

@media (max-width: 760px) {
  .product-page {
    height: auto;
    min-height: calc(100dvh - var(--app-viewport-offset, 56px));
    overflow: visible;
  }

  .product-content {
    flex: none;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto;
    gap: 10px;
    padding: 12px;
  }

  .product-search-panel {
    max-height: min(38dvh, 360px);
  }

  .product-panel__body {
    padding: 12px;
  }

  .product-mobile-search-toggle {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 0;
    background: #ffffff;
    padding: 12px;
    color: #1e293b;
    text-align: left;
    cursor: pointer;
  }

  .product-mobile-search-toggle span {
    display: grid;
    min-width: 0;
    gap: 3px;
  }

  .product-mobile-search-toggle strong {
    font-size: 13px;
    font-weight: 650;
  }

  .product-mobile-search-toggle em {
    overflow: hidden;
    color: #64748b;
    font-size: 12px;
    font-style: normal;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .product-mobile-search-toggle > .el-icon {
    flex: 0 0 auto;
    color: #64748b;
  }

  .product-search-panel .product-panel__body {
    border-top: 1px solid #eceff2;
  }

  .product-results-header {
    align-items: center;
    padding: 12px;
  }

  .product-results-footer {
    padding: 12px;
  }

  .catalogue-results-scroll {
    flex: 0 1 auto;
    min-height: 120px;
    max-height: 60dvh;
  }

  .catalogue-search-primary {
    grid-template-columns: 1fr;
  }

  .catalogue-search-actions :deep(.el-button:first-child) {
    flex: 1;
  }

  .catalogue-search-filters,
  .catalogue-search-matching {
    grid-template-columns: 1fr;
  }

  .catalogue-search-option-group {
    border: 0;
    padding: 0;
  }

  .products-table--desktop {
    display: none;
  }

  .products-mobile-list {
    display: block;
  }

  .product-results-footer :deep(.flex) {
    flex-wrap: wrap;
    gap: 8px;
  }

  .product-results-footer :deep(.page-size-select) {
    width: 4.5rem;
    flex-basis: 4.5rem;
  }

  .product-results-footer :deep(.min-w-24) {
    min-width: 76px;
    white-space: nowrap;
  }

}

@media (min-width: 761px) and (max-width: 1180px) {
  .product-content {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .product-search-panel {
    max-height: min(38dvh, 360px);
  }

  .catalogue-search-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .catalogue-search-primary {
    grid-template-columns: minmax(280px, 1fr) auto;
  }

  .catalogue-search-matching {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .catalogue-search-presets { grid-column: 1 / -1; }
}
</style>
