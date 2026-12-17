<template>
  <div class="min-h-[calc(100vh-var(--app-viewport-offset,56px))] bg-slate-50">
    <header class="border-b border-slate-200 bg-white">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div class="min-w-0">
          <button
            class="mb-1 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
            type="button"
            @click="router.push({ name: 'products' })"
          >
            <ArrowLeft class="h-4 w-4" />
            <span>{{ t('products.title') }}</span>
          </button>
          <h1 class="truncate text-2xl font-semibold text-slate-900">{{ productHeader }}</h1>
        </div>

        <div class="flex items-center gap-2">
          <el-button
            v-if="product && canViewPriceOffers"
            :icon="Money"
            plain
            @click="priceOffersDialogOpen = true"
          >
            {{ t('priceOffers.open') }}
          </el-button>
          <el-button
            v-if="product && canViewPriceOffers"
            :icon="TrendCharts"
            plain
            @click="priceHistoryDialogOpen = true"
          >
            {{ t('priceHistory.open') }}
          </el-button>
          <el-button
            v-if="product && canReviewCatalogueCandidates"
            plain
            @click="openCatalogueCandidates"
          >
            {{ t('catalogueReview.productCandidates') }}
          </el-button>
          <el-dropdown trigger="click" :disabled="isLoading || isDeletingProduct" @command="handleProductAction">
            <el-button :icon="MoreFilled" :disabled="isLoading || isDeletingProduct" :loading="isDeletingProduct" circle plain :aria-label="t('common.labels.actions')" />
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="refresh" :icon="Refresh">{{ t('common.actions.refresh') }}</el-dropdown-item>
                <el-dropdown-item v-if="product && canEditProduct" command="edit" :icon="Edit">
                  {{ t('common.actions.edit') }}
                </el-dropdown-item>
                <el-dropdown-item v-if="canCreateCrosses" command="crosses" :icon="Plus">
                  {{ t('products.addCrosses') }}
                </el-dropdown-item>
                <el-dropdown-item v-if="product && canEditProduct" command="merge" :disabled="mergePending">
                  {{ t('products.merge.action') }}
                </el-dropdown-item>
                <el-dropdown-item v-if="product && canDeleteProduct" command="delete" :icon="Delete" divided class="text-red-600" :disabled="product.rowVersion === undefined">
                  {{ t('common.actions.delete') }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>
    </header>

    <main class="flex flex-col gap-4 p-4">
      <div v-loading="isLoading || isDeletingProduct">
        <div v-if="product" class="grid items-start gap-4 lg:grid-cols-[minmax(300px,420px)_minmax(0,1fr)]">
          <ProductImageGallery
            :images="productImages"
            :can-add="canAddImages"
            :can-delete="canDeleteImages"
            :uploading="isUploadingImages"
            :deleting-image="deletingImage"
            @upload="uploadImages"
            @delete="removeImage"
          />
          <ProductSummaryPanel
            :product="product"
            :pair="productPair"
            :product-size="productSize"
            :product-weight="productWeight"
            :can-edit-product="canEditProduct"
            :can-set-size="canSetSize"
            :can-delete-size="canDeleteSize"
            :can-set-weight="canSetWeight"
            :can-delete-weight="canDeleteWeight"
            @manage-size="sizeDialogOpen = true"
            @manage-weight="weightDialogOpen = true"
            @select-pair="openPairSelector"
            @clear-pair="clearPair"
            @open-pair="openProduct"
          >
            <template #side>
              <ProductCharacteristicsPanel
                :characteristics="product.characteristics ?? []"
                :can-create="canCreateCharacteristics"
                :can-edit="canEditCharacteristics"
                :can-delete="canDeleteCharacteristics"
                @create="openCharacteristicDialog()"
                @edit="openCharacteristicDialog"
                @delete="removeCharacteristic"
              />
            </template>
          </ProductSummaryPanel>
        </div>
        <el-empty v-else-if="!isLoading" :description="t('products.details.productNotFound')" />
      </div>

      <section v-if="product" class="product-workspace">
        <el-tabs v-model="activeTab" class="product-tabs">
          <el-tab-pane :label="t('products.details.productCrosses')" name="crosses" lazy>
            <ProductCrossesPanel
              v-model:page="page"
              v-model:size="size"
              v-model:query="crossesQuery"
              :crosses="crosses"
              :loading="isCrossesLoading"
              :summary="crossesSummary"
              :sort-by="crossesSortBy"
              :has-next="hasNext"
              :can-create="canCreateCrosses"
              @create="crossDialogOpen = true"
              @open="openProduct"
              @sort-toggle="handleCrossesSortToggle"
              @search="searchCrosses"
            />
          </el-tab-pane>

          <el-tab-pane
            v-if="canViewStorageContent"
            :label="t('products.details.storageStock')"
            name="storage"
            lazy
          >
            <ProductStoragePanel
              v-model:page="storageContentPage"
              v-model:size="storageContentSize"
              v-model:show-zero="showZeroStorageContent"
              :contents="storageContent"
              :loading="isStorageContentLoading"
              :summary="storageContentSummary"
              :sort-by="storageSortBy"
              :has-next="storageContentHasNext"
              :can-create="canCreateStorageContent"
              :can-edit="canEditStorageContent"
              :can-delete="canDeleteStorageContent"
              @create="addStorageContentDialogOpen = true"
              @edit="openEditStorageContentDialog"
              @delete="removeStorageContentItem"
              @sort-toggle="handleStorageSortToggle"
            />
          </el-tab-pane>

          <el-tab-pane :label="t('products.details.productContent')" name="content" lazy>
            <ProductContentPanel
              :content="productContent"
              :loading="isProductContentLoading"
              :summary="contentSummary"
              :can-create="canCreateProductContent"
              :can-edit="canEditProductContent"
              :can-delete="canDeleteProductContent"
              @create="openContentDialog()"
              @edit="openContentDialog"
              @delete="removeContentItem"
            />
          </el-tab-pane>

          <el-tab-pane v-for="relation in relationTabs" :key="relation" :label="t(`products.details.${relation}`)" :name="relation" lazy>
            <ProductRelationsPanel v-if="activeTab === relation" :key="product.id" :product-id="product.id" :relation="relation" />
          </el-tab-pane>

          <el-tab-pane :label="t('products.details.alsoBought')" name="also-bought" lazy>
            <ProductAlsoBoughtPanel v-if="activeTab === 'also-bought'" :key="product.id" :product-id="product.id" />
          </el-tab-pane>

          <el-tab-pane v-if="canViewSalesHistory" :label="t('sales.history.title')" name="history" lazy>
            <ProductSaleHistoryPanel v-if="activeTab === 'history'" :key="product.id" :model-value="true" :product="product" inline read-only />
          </el-tab-pane>

          <el-tab-pane v-if="canViewEans" label="EAN" name="eans" lazy>
            <ProductEansPanel
              :eans="product.eans ?? []"
              :can-edit="canEditEans"
              :busy="eanBusy"
              @add="addEan"
              @delete="removeEan"
            />
          </el-tab-pane>
        </el-tabs>
      </section>
    </main>

    <CreateProductsCrossesDialog
      v-if="canCreateCrosses"
      v-model="crossDialogOpen"
      :initial-product-id="product?.id"
      :initial-product-label="productLabel"
      @saved="refreshCrosses"
    />
    <ProductSizeDialog
      v-if="product && canManageSize"
      v-model="sizeDialogOpen"
      :product-id="product.id"
      :product-size="productSize"
      :can-save="canSetSize"
      :can-delete="canDeleteSize"
      @saved="loadProductMetrics"
    />
    <ProductWeightDialog
      v-if="product && canManageWeight"
      v-model="weightDialogOpen"
      :product-id="product.id"
      :product-weight="productWeight"
      :can-save="canSetWeight"
      :can-delete="canDeleteWeight"
      @saved="loadProductMetrics"
    />
    <ProductEditDialog
      v-if="product && canEditProduct"
      v-model="editDialogOpen"
      :product="product"
      :alternative-names="alternativeProductNames"
      @saved="refreshSummary"
    />
    <ProductPriceOffersDialog
      v-if="product && canViewPriceOffers"
      v-model="priceOffersDialogOpen"
      :product-id="product.id"
      :product-label="productLabel"
    />
    <ProductPriceHistoryDialog
      v-if="product && canViewPriceOffers && priceHistoryDialogOpen"
      :key="product.id"
      v-model="priceHistoryDialogOpen"
      :product-id="product.id"
      :product-label="productLabel"
    />
    <ProductMergeDialog
      v-if="product && canEditProduct && mergeDialogOpen"
      :key="product.id"
      v-model="mergeDialogOpen"
      :source="product"
      :include-eans="canViewEans"
      @queued="trackMerge"
    />
    <ProductSelectorDialog v-model="pairSelectorOpen" @select="handlePairSelected" />
    <AddProductStorageContentDialog
      v-if="product"
      v-model="addStorageContentDialogOpen"
      :product-id="product.id"
      :product-label="productLabel"
      @saved="refreshStorageContent"
    />
    <EditProductStorageContentDialog
      v-if="editingStorageContent"
      v-model="editStorageContentDialogOpen"
      :item="editingStorageContent"
      @saved="refreshStorageContent"
    />
    <ProductContentDialog
      v-if="product"
      v-model="contentDialogOpen"
      :product-id="product.id"
      :item="editingContentItem"
      @saved="refreshProductContent"
    />
    <ProductCharacteristicDialog
      v-if="product"
      v-model="characteristicDialogOpen"
      :product-id="product.id"
      :item="editingCharacteristic"
      @saved="refreshCharacteristics"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Delete, Edit, Money, MoreFilled, Plus, Refresh, TrendCharts } from '@element-plus/icons-vue'
import { ElMessageBox, ElNotification } from 'element-plus'
import AddProductStorageContentDialog from '@/components/products/AddProductStorageContentDialog.vue'
import CreateProductsCrossesDialog from '@/components/products/CreateProductsCrossesDialog.vue'
import EditProductStorageContentDialog from '@/components/products/EditProductStorageContentDialog.vue'
import ProductCharacteristicDialog from '@/components/products/ProductCharacteristicDialog.vue'
import ProductCharacteristicsPanel from '@/components/products/ProductCharacteristicsPanel.vue'
import ProductContentDialog from '@/components/products/ProductContentDialog.vue'
import ProductRelationsPanel from '@/components/products/ProductRelationsPanel.vue'
import ProductContentPanel from '@/components/products/ProductContentPanel.vue'
import ProductMergeDialog from '@/components/products/ProductMergeDialog.vue'
import { useAnalysisJob } from '@/composables/useAnalysisJob'
import type { JobModel } from '@/services/api/jobs'
import ProductCrossesPanel from '@/components/products/ProductCrossesPanel.vue'
import ProductAlsoBoughtPanel from '@/components/products/ProductAlsoBoughtPanel.vue'
import ProductSaleHistoryPanel from '@/components/sales/ProductSaleHistoryPanel.vue'
import ProductEditDialog from '@/components/products/ProductEditDialog.vue'
import ProductEansPanel from '@/components/products/ProductEansPanel.vue'
import ProductImageGallery from '@/components/products/ProductImageGallery.vue'
import ProductPriceOffersDialog from '@/components/pricing/ProductPriceOffersDialog.vue'
import ProductPriceHistoryDialog from '@/components/pricing/ProductPriceHistoryDialog.vue'
import ProductSizeDialog from '@/components/products/ProductSizeDialog.vue'
import ProductStoragePanel from '@/components/products/ProductStoragePanel.vue'
import ProductSummaryPanel from '@/components/products/ProductSummaryPanel.vue'
import ProductWeightDialog from '@/components/products/ProductWeightDialog.vue'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import type {
  ProductCharacteristicModel,
  ProductContentModel,
  ProductModel,
  ProductSizeModel,
  ProductWeightModel,
} from '@/models/productModel.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import type { CatalogueCandidateReviewModel } from '@/models/catalogueCandidateModel.ts'
import type { StorageContentModel } from '@/models/storageContentModel.ts'
import {
  deleteProduct,
  deleteProductCharacteristic,
  deleteProductContent,
  deleteProductImage,
  editProduct,
  getProductById,
  getProductContent,
  getProductCrosses,
  uploadProductImages,
} from '@/services/api/products.ts'
import { deleteStorageContent, getStorageContent } from '@/services/api/storages.ts'
import { usePermissions } from '@/composables/usePermissions.ts'
import { useConfirmedDelete } from '@/composables/useConfirmedDelete'
import { useI18n } from '@/i18n'
import { groupCatalogueCandidateNames, type CatalogueNameGroup } from '@/utils/catalogueCandidateNames.ts'
import { useMultiSort } from '@/composables/useMultiSort.ts'
import { createProductEanGraphql, deleteProductEanGraphql } from '@/services/graphql/products.ts'

const relationTabs = ['parents', 'donors'] as const
type ProductTab = typeof relationTabs[number] | 'crosses' | 'storage' | 'content' | 'eans' | 'history' | 'also-bought'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { hasPermission } = usePermissions()

const product = ref<ProductModel>()
const catalogueCandidate = ref<CatalogueCandidateReviewModel | null>(null)
const productPair = ref<ProductModel | null>(null)
const productSize = ref<ProductSizeModel | null>(null)
const productWeight = ref<ProductWeightModel | null>(null)
const crosses = ref<ProductModel[]>([])
const storageContent = ref<StorageContentModel[]>([])
const productContent = ref<ProductContentModel[]>([])
const alternativeProductNames = ref<CatalogueNameGroup[]>([])
const activeTab = ref<ProductTab>('crosses')
const loadedTabs = ref<Record<Exclude<ProductTab, 'also-bought' | typeof relationTabs[number]>, boolean>>({
  crosses: false,
  storage: false,
  content: false,
  eans: false,
  history: false,
})

const page = ref(0)
const size = ref(20)
const hasNext = ref(false)
const crossesQuery = ref('')
let crossesRequestId = 0
const searchCrossesDebounced = useDebounceFn((requestId: number) => {
  if (requestId === crossesRequestId) searchCrosses()
}, 350)

function searchCrosses() {
  crossesRequestId += 1
  if (!product.value || activeTab.value !== 'crosses') return
  if (page.value !== 0) page.value = 0
  else void refreshCrosses()
}
const storageContentPage = ref(0)
const storageContentSize = ref(20)
const storageContentHasNext = ref(false)
const showZeroStorageContent = ref(false)
const { sortBy: crossesSortBy, toggleSort: toggleCrossesSort } = useMultiSort(['-stock'])
const { sortBy: storageSortBy, toggleSort: toggleStorageSort } = useMultiSort()

const isLoading = ref(false)
const isCrossesLoading = ref(false)
const isStorageContentLoading = ref(false)
const isProductContentLoading = ref(false)
const isUploadingImages = ref(false)
const deletingImage = ref<string | null>(null)
const deletingStorageContentId = ref<number>()
const eanBusy = ref(false)

const crossDialogOpen = ref(false)
const sizeDialogOpen = ref(false)
const weightDialogOpen = ref(false)
const editDialogOpen = ref(false)
const priceOffersDialogOpen = ref(false)
const priceHistoryDialogOpen = ref(false)
const pairSelectorOpen = ref(false)
const addStorageContentDialogOpen = ref(false)
const editStorageContentDialogOpen = ref(false)
const contentDialogOpen = ref(false)
const characteristicDialogOpen = ref(false)
const editingStorageContent = ref<StorageContentModel>()
const editingContentItem = ref<ProductContentModel>()
const editingCharacteristic = ref<ProductCharacteristicModel>()

const canEditProduct = computed(() => hasPermission('ARTICLES_EDIT'))
const mergeDialogOpen = ref(false)
const pendingMerge = ref<{ job: JobModel; sourceId: number; targetId: number }>()
const canTrackMerge = computed(() => hasPermission('JOBS_GET'))
const mergeTracker = useAnalysisJob(computed(() => pendingMerge.value?.job), canTrackMerge)
const mergePending = computed(() => pendingMerge.value?.sourceId === productId.value && !mergeTracker.terminal.value)

function trackMerge(job: JobModel, sourceId: number, targetId: number) {
  if (canTrackMerge.value && productId.value === sourceId) pendingMerge.value = { job, sourceId, targetId }
}

watch(mergeTracker.job, async (job) => {
  const request = pendingMerge.value
  if (!request || job?.id !== request.job.id || !mergeTracker.terminal.value) return
  pendingMerge.value = undefined
  if (productId.value !== request.sourceId || route.name !== 'product-details') return
  if (job.status === 'Succeeded') {
    ElNotification({ title: t('products.merge.completed'), type: 'success' })
    await router.replace({ name: 'product-details', params: { id: request.targetId } })
  } else {
    ElNotification({ title: t('products.merge.failed'), message: job.errorMessage || undefined, type: 'error' })
  }
})

const canDeleteProduct = computed(() => hasPermission('ARTICLES_DELETE'))
const canViewEans = computed(() => hasPermission('ARTICLE_EANS_GET'))
const canViewSalesHistory = computed(() => hasPermission('SALES_GET'))
const canEditEans = computed(() => canViewEans.value && hasPermission('ARTICLE_EANS_EDIT'))
const canCreateCrosses = computed(() => hasPermission('ARTICLE_CROSSES_CREATE'))
const canAddImages = computed(() => hasPermission('ARTICLE_IMAGES_CREATE'))
const canDeleteImages = computed(() => hasPermission('ARTICLE_IMAGES_DELETE'))
const canViewStorageContent = computed(() => hasPermission('STORAGES_CONTENT_GET_ALL'))
const canViewPriceOffers = computed(() => hasPermission('PRICES_GET_DETAILED'))
const canReviewCatalogueCandidates = computed(() => hasPermission('CATALOGUE_CANDIDATES_REVIEW'))
const canCreateStorageContent = computed(() => hasPermission('STORAGES_CONTENT_CREATE'))
const canEditStorageContent = computed(() => hasPermission('STORAGES_CONTENT_EDIT'))
const canDeleteStorageContent = computed(() => hasPermission('STORAGES_CONTENT_DELETE'))
const canSetSize = computed(() => hasPermission('ARTICLE_SIZES_CREATE'))
const canSetWeight = computed(() => hasPermission('ARTICLE_WEIGHT_CREATE'))
const canDeleteSize = computed(() => hasPermission('ARTICLE_SIZES_DELETE'))
const canDeleteWeight = computed(() => hasPermission('ARTICLE_WEIGHT_DELETE'))
const canCreateProductContent = computed(() => hasPermission('ARTICLE_CONTENT_CREATE'))
const canEditProductContent = computed(() => hasPermission('ARTICLE_CONTENT_EDIT'))
const canDeleteProductContent = computed(() => hasPermission('ARTICLE_CONTENT_DELETE'))
const canCreateCharacteristics = computed(() => hasPermission('ARTICLES_DETAILS_GET')
  && hasPermission('ARTICLE_CHARACTERISTICS_CREATE') && hasPermission('ARTICLE_CHARACTERISTICS_UPDATE'))
const canEditCharacteristics = computed(() => hasPermission('ARTICLE_CHARACTERISTICS_CREATE')
  && hasPermission('ARTICLE_CHARACTERISTICS_UPDATE'))
const canDeleteCharacteristics = computed(() => hasPermission('ARTICLE_CHARACTERISTICS_DELETE'))
const canManageSize = computed(() => canSetSize.value || Boolean(productSize.value && canDeleteSize.value))
const canManageWeight = computed(() => canSetWeight.value || Boolean(productWeight.value && canDeleteWeight.value))

const productId = computed(() => Number(route.params.id))
const deletion = useConfirmedDelete()
const isDeletingProduct = computed(() => deletion.isPending(String(productId.value)))
const productLabel = computed(() => product.value ? `${product.value.sku} - ${product.value.name}` : '')
const productImages = computed(() => product.value?.images.filter(Boolean) ?? [])
const productHeader = computed(() => product.value?.name ?? t('products.details.productHeader', { id: String(route.params.id) }))
const crossesSummary = computed(() => {
  if (isCrossesLoading.value) return t('products.details.loading')
  return crosses.value.length
    ? t('products.details.positionsOnPage', { count: crosses.value.length })
    : t('products.details.noLinkedPositions')
})
const storageContentSummary = computed(() => {
  if (isStorageContentLoading.value) return t('products.details.loading')
  return storageContent.value.length
    ? t('products.details.positionsOnPage', { count: storageContent.value.length })
    : t('products.details.noStoragePositions')
})
const contentSummary = computed(() => {
  if (isProductContentLoading.value) return t('products.details.loading')
  return productContent.value.length
    ? t('products.details.contentPositions', { count: productContent.value.length })
    : t('products.details.noContent')
})
function openProduct(id: number) {
  router.push({ name: 'product-details', params: { id } })
}

function openCatalogueCandidates() {
  if (!product.value) return
  router.push({
    name: 'catalogue-enrichment',
    query: { productId: String(product.value.id) },
  })
}

function openPairSelector() {
  pairSelectorOpen.value = true
}

async function handlePairSelected(selected: ProductSearchModel) {
  if (!product.value) return
  if (selected.id === product.value.id) {
    ElNotification({
      title: t('products.details.fillDataTitle'),
      message: t('products.details.sameProductForbidden'),
      type: 'warning',
    })
    return
  }
  await setPair(selected.id)
}

async function setPair(pairId: number | null) {
  if (!product.value || !canEditProduct.value) return
  await editProduct({ id: product.value.id, pairId })
  ElNotification({
    title: t('products.details.pairSavedTitle'),
    message: t('products.details.pairSavedMessage'),
    type: 'success',
  })
  await loadPair()
}

async function clearPair() {
  if (!productPair.value) return
  try {
    await ElMessageBox.confirm(t('products.details.clearPairConfirm'), t('products.details.clearPairTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  await setPair(null)
}

async function handleProductAction(command: string) {
  if (isDeletingProduct.value) return
  if (command === 'refresh') await refreshDetails()
  if (command === 'edit') editDialogOpen.value = true
  if (command === 'crosses') crossDialogOpen.value = true
  if (command === 'merge' && canEditProduct.value && !mergePending.value) mergeDialogOpen.value = true
  if (command === 'delete') await removeProduct()
}

async function removeProduct() {
  const target = product.value
  if (!target || !canDeleteProduct.value || isLoading.value || target.rowVersion === undefined) return
  const rowVersion = target.rowVersion
  try {
    await deletion.remove(String(target.id), `${target.sku} — ${target.name}`, async () => {
      if (!canDeleteProduct.value || productId.value !== target.id) return
      await deleteProduct(target.id, rowVersion)
      ElNotification({ title: t('products.productDeleted'), type: 'success' })
      if (route.name === 'product-details' && productId.value === target.id) {
        await router.replace({ name: 'products' })
      }
    })
  } catch (error) {
    ElNotification({ title: t('products.productDeleteError'), message: error instanceof Error ? error.message : undefined, type: 'error' })
  }
}

async function uploadImages(files: File[]) {
  if (!product.value || !files.length) return
  isUploadingImages.value = true
  try {
    await uploadProductImages(product.value.id, files)
    ElNotification({
      title: t('products.details.imagesAddedTitle'),
      message: t('products.details.uploadedCount', { count: files.length }),
      type: 'success',
    })
    await loadProduct()
  } finally {
    isUploadingImages.value = false
  }
}

async function removeImage(image: string) {
  if (!product.value || deletingImage.value) return
  try {
    await ElMessageBox.confirm(t('products.details.deleteImageConfirm'), t('products.details.deleteImageTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  deletingImage.value = image
  try {
    await deleteProductImage(product.value.id, image)
    ElNotification({
      title: t('products.details.imageDeletedTitle'),
      message: t('products.details.galleryUpdated'),
      type: 'success',
    })
    await loadProduct()
  } finally {
    deletingImage.value = null
  }
}

async function addEan(ean: string) {
  if (!product.value || !canEditEans.value || eanBusy.value) return
  eanBusy.value = true
  try {
    await createProductEanGraphql(product.value.id, ean)
    await loadProduct()
    ElNotification({ title: t('products.details.eanAdded'), type: 'success' })
  } catch (error) {
    ElNotification({
      title: t('products.details.eanSaveFailed'),
      message: error instanceof Error ? error.message : undefined,
      type: 'error',
    })
  } finally {
    eanBusy.value = false
  }
}

async function removeEan(ean: string) {
  if (!product.value || !canEditEans.value || eanBusy.value) return
  try {
    await ElMessageBox.confirm(t('products.details.deleteEanConfirm', { ean }), t('products.details.deleteEanTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  eanBusy.value = true
  try {
    await deleteProductEanGraphql(product.value.id, ean)
    await loadProduct()
    ElNotification({ title: t('products.details.eanDeleted'), type: 'success' })
  } catch (error) {
    ElNotification({
      title: t('products.details.eanDeleteFailed'),
      message: error instanceof Error ? error.message : undefined,
      type: 'error',
    })
  } finally {
    eanBusy.value = false
  }
}

function openEditStorageContentDialog(item: StorageContentModel) {
  editingStorageContent.value = item
  editStorageContentDialogOpen.value = true
}

function openContentDialog(item?: ProductContentModel) {
  editingContentItem.value = item
  contentDialogOpen.value = true
}

function openCharacteristicDialog(item?: ProductCharacteristicModel) {
  editingCharacteristic.value = item
  characteristicDialogOpen.value = true
}

async function removeStorageContentItem(item: StorageContentModel) {
  if (deletingStorageContentId.value) return
  try {
    await ElMessageBox.confirm(t('products.details.deleteStockConfirm'), t('products.details.deleteStockTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  deletingStorageContentId.value = item.id
  try {
    await deleteStorageContent(item.id, item.rowVersion)
    ElNotification({
      title: t('products.details.stockDeletedTitle'),
      message: t('products.details.stockDeletedMessage'),
      type: 'success',
    })
    await refreshStorageContent()
  } finally {
    deletingStorageContentId.value = undefined
  }
}

async function removeContentItem(item: ProductContentModel) {
  if (!product.value) return
  try {
    await ElMessageBox.confirm(t('products.details.deleteContentConfirm'), t('products.details.deleteContentTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  await deleteProductContent(product.value.id, item.product.id)
  ElNotification({
    title: t('products.details.contentDeletedTitle'),
    message: t('products.details.contentDeletedMessage'),
    type: 'success',
  })
  await refreshProductContent()
}

async function removeCharacteristic(item: ProductCharacteristicModel) {
  if (!product.value) return
  try {
    await ElMessageBox.confirm(t('products.details.deleteCharacteristicConfirm'), t('products.details.deleteCharacteristicTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  await deleteProductCharacteristic(product.value.id, item.characteristicId)
  ElNotification({
    title: t('products.details.characteristicDeletedTitle'),
    message: t('products.details.characteristicDeletedMessage'),
    type: 'success',
  })
  await refreshCharacteristics()
}

async function handleCrossesSortToggle(field: string, event: MouseEvent) {
  toggleCrossesSort(field, event)
  if (page.value !== 0) {
    page.value = 0
    return
  }
  await refreshCrosses()
}

async function handleStorageSortToggle(field: string, event: MouseEvent) {
  toggleStorageSort(field, event)
  if (storageContentPage.value !== 0) {
    storageContentPage.value = 0
    return
  }
  await refreshStorageContent()
}

async function loadProduct(includeCrosses = false) {
  const response = await getProductById(
    productId.value,
    canReviewCatalogueCandidates.value && canEditProduct.value,
    includeCrosses ? size.value : undefined,
    canViewEans.value,
    crossesSortBy.value,
  )
  product.value = response.product
  catalogueCandidate.value = response.catalogueCandidate
  productPair.value = response.product.pair ?? null
  if (includeCrosses && response.product.crosses) {
    crosses.value = response.product.crosses
    hasNext.value = crosses.value.length === size.value
    loadedTabs.value.crosses = true
  }
}

async function loadAlternativeProductNames() {
  alternativeProductNames.value = []
  if (!canReviewCatalogueCandidates.value || !canEditProduct.value) return

  if (catalogueCandidate.value) {
    alternativeProductNames.value = groupCatalogueCandidateNames([catalogueCandidate.value])
  }
}

async function loadPair() {
  productPair.value = product.value?.pair ?? null
}

async function loadProductMetrics() {
  productSize.value = null
  productWeight.value = null
  productSize.value = product.value?.size ?? null
  productWeight.value = product.value?.weight ?? null
}

async function loadCrosses() {
  const requestId = ++crossesRequestId
  isCrossesLoading.value = true
  try {
    const resp = await getProductCrosses({
      productId: productId.value,
      page: page.value,
      size: size.value,
      sortBy: crossesSortBy.value,
      searchTerm: crossesQuery.value.trim() || undefined,
    })
    if (requestId !== crossesRequestId) return false
    crosses.value = resp.crosses
    hasNext.value = resp.crosses.length === size.value
    return true
  } catch (error) {
    if (requestId === crossesRequestId) {
      crosses.value = []
      hasNext.value = false
      ElNotification({ title: t('common.labels.error'), message: error instanceof Error ? error.message : t('common.loadError.failedDescription'), type: 'error' })
    }
    return false
  } finally {
    if (requestId === crossesRequestId) isCrossesLoading.value = false
  }
}

async function loadStorageContent() {
  if (!canViewStorageContent.value) return
  isStorageContentLoading.value = true
  try {
    const resp = await getStorageContent({
      productId: productId.value,
      page: storageContentPage.value,
      size: storageContentSize.value,
      showZeroContent: showZeroStorageContent.value,
      sortBy: storageSortBy.value,
    })
    storageContent.value = resp.contents
    storageContentHasNext.value = resp.contents.length === storageContentSize.value
  } finally {
    isStorageContentLoading.value = false
  }
}

async function loadProductContent() {
  productContent.value = product.value?.contents ?? []
}

async function ensureTabLoaded(tab: ProductTab, force = false) {
  if (tab === 'also-bought' || tab === 'parents' || tab === 'donors') return
  if (loadedTabs.value[tab] && !force) return
  if (tab === 'crosses' && !await loadCrosses()) return
  if (tab === 'storage') await loadStorageContent()
  if (tab === 'content') await loadProductContent()
  loadedTabs.value[tab] = true
}

async function refreshSummary(includeCrosses = false) {
  await loadProduct(includeCrosses)
  await Promise.all([loadPair(), loadProductMetrics(), loadAlternativeProductNames()])
}

async function refreshCrosses() {
  await ensureTabLoaded('crosses', true)
}

async function refreshStorageContent() {
  loadedTabs.value.storage = false
  storageContentPage.value = 0
  await ensureTabLoaded('storage', true)
}

async function refreshProductContent() {
  const id = productId.value
  isProductContentLoading.value = true
  try {
    const response = await getProductContent(id)
    if (productId.value !== id || !product.value) return
    product.value.contents = response.content
    productContent.value = response.content
    loadedTabs.value.content = true
  } catch (error) {
    if (productId.value === id) ElNotification({ title: t('products.details.contentLoadError'), message: error instanceof Error ? error.message : undefined, type: 'error' })
  } finally {
    if (productId.value === id) isProductContentLoading.value = false
  }
}

async function refreshCharacteristics() {
  await loadProduct()
}

async function refreshDetails() {
  isLoading.value = true
  try {
    await refreshSummary()
    await ensureTabLoaded(activeTab.value, true)
  } finally {
    isLoading.value = false
  }
}

function resetPageState() {
  crossesRequestId += 1
  product.value = undefined
  crossesQuery.value = ''
  isCrossesLoading.value = false
  catalogueCandidate.value = null
  productPair.value = null
  productSize.value = null
  productWeight.value = null
  crosses.value = []
  storageContent.value = []
  productContent.value = []
  alternativeProductNames.value = []
  page.value = 0
  crossesSortBy.value = ['-stock']
  storageContentPage.value = 0
  storageSortBy.value = []
  hasNext.value = false
  storageContentHasNext.value = false
  loadedTabs.value = { crosses: false, storage: false, content: false, eans: false, history: false }
}

async function loadInitialDetails() {
  if (!Number.isFinite(productId.value) || productId.value <= 0) {
    resetPageState()
    return
  }
  isLoading.value = true
  try {
    await refreshSummary(activeTab.value === 'crosses' && page.value === 0)
  } finally {
    isLoading.value = false
  }
  await ensureTabLoaded(activeTab.value)
}

watch(productId, async () => {
  mergeDialogOpen.value = false
  pendingMerge.value = undefined
  resetPageState()
  await loadInitialDetails()
})
watch(activeTab, async (tab) => ensureTabLoaded(tab))
watch(page, async () => {
  if (product.value && activeTab.value === 'crosses') await refreshCrosses()
})
watch(size, async () => {
  if (page.value !== 0) {
    page.value = 0
    return
  }
  if (product.value && activeTab.value === 'crosses') await refreshCrosses()
})
watch(crossesQuery, () => {
  const requestId = ++crossesRequestId
  loadedTabs.value.crosses = false
  if (!product.value || activeTab.value !== 'crosses') return
  isCrossesLoading.value = true
  void searchCrossesDebounced(requestId)
}, { flush: 'sync' })
watch(storageContentPage, async () => {
  if (loadedTabs.value.storage) await ensureTabLoaded('storage', true)
})
watch(storageContentSize, async () => {
  if (storageContentPage.value !== 0) {
    storageContentPage.value = 0
    return
  }
  if (loadedTabs.value.storage) await ensureTabLoaded('storage', true)
})
watch(showZeroStorageContent, async () => {
  if (storageContentPage.value !== 0) {
    storageContentPage.value = 0
    return
  }
  if (loadedTabs.value.storage) await ensureTabLoaded('storage', true)
})

onMounted(loadInitialDetails)
onBeforeUnmount(() => { crossesRequestId += 1 })
</script>

<style scoped>
.product-workspace {
  min-width: 0;
  border: 1px solid rgb(226 232 240);
  border-radius: 8px;
  background: white;
  padding: 0 16px 16px;
}

:deep(.product-tabs > .el-tabs__header) {
  margin-bottom: 0;
}

:deep(.product-tabs > .el-tabs__header .el-tabs__item) {
  height: 48px;
  padding: 0 18px;
  font-weight: 600;
}

:deep(.product-tabs > .el-tabs__content) {
  overflow: visible;
}
</style>
