<template>
  <el-dialog
    v-model="open"
    :title="t('products.merge.action')"
    width="min(940px, calc(100vw - 24px))"
    top="min(7vh, 60px)"
    append-to-body
    :show-close="!busy"
    :close-on-press-escape="!busy && !pickerOpen"
    :close-on-click-modal="false"
  >
    <div class="merge-form">
      <div class="merge-products">
        <div class="merge-product">
          <el-image v-if="source.images[0]" :src="source.images[0]" alt="" fit="contain" class="merge-product-photo" />
          <div class="merge-product-copy">
            <el-tag type="info" size="small">{{ t('products.merge.source') }}</el-tag>
            <strong>{{ source.sku }} · {{ source.producerName }}</strong>
          </div>
        </div>
        <el-icon class="merge-direction" aria-hidden="true"><Right /></el-icon>
        <div class="merge-product">
          <el-image v-if="targetSnapshot?.images[0]" :src="targetSnapshot.images[0]" alt="" fit="contain" class="merge-product-photo" />
          <div v-if="target" class="merge-product-copy">
            <el-tag type="success" size="small">{{ t('products.merge.target') }}</el-tag>
            <strong>{{ target.sku }} · {{ target.producerName }}</strong>
          </div>
          <el-button :disabled="busy" link type="primary" @click="pickerOpen = true">
            {{ t(target ? 'products.merge.changeTarget' : 'products.merge.selectTarget') }}
          </el-button>
        </div>
      </div>
      <p v-if="previewLoading" role="status" class="merge-preview-status">{{ t('products.merge.previewLoading') }}</p>
      <div v-else-if="previewError" class="merge-preview-error">
        <el-alert :title="previewError" type="error" :closable="false" />
        <el-button :disabled="busy" @click="previewAttempt++">{{ t('common.loadError.retry') }}</el-button>
      </div>
      <template v-else-if="preview && targetSnapshot">
        <ProductMergePreviewCard :product="preview.product" :target="targetSnapshot" :source="source" />
        <div v-if="affectedRows.length" class="merge-affected">
          <h3>{{ t('products.merge.affectedRows') }}</h3>
          <dl>
            <div v-for="row in affectedRows" :key="row.participant">
              <dt>{{ row.label }}</dt>
              <dd>{{ numberFormatter.format(row.count) }}</dd>
            </div>
          </dl>
        </div>
        <el-alert
          v-for="(warning, index) in preview.warnings"
          :key="`${warning.key}-${index}`"
          :title="warning.message"
          type="warning"
          show-icon
          :closable="false"
        />
      </template>
    </div>
    <div class="merge-confirmation-notices">
      <el-alert type="error" show-icon :closable="false" :title="t('products.merge.irreversible')" />
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </div>
    <template #footer>
      <div class="merge-footer">
        <el-checkbox v-model="notify" :disabled="busy">{{ t('products.merge.notify') }}</el-checkbox>
        <div class="merge-actions">
          <el-button :disabled="busy" @click="open = false">{{ t('common.actions.cancel') }}</el-button>
          <el-button type="danger" :disabled="!canMerge" :loading="busy" @click="merge">
            {{ t('products.merge.confirm') }}
          </el-button>
        </div>
      </div>
    </template>
    <ProductSelectorDialog v-model="pickerOpen" @select="selectTarget" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Right } from '@element-plus/icons-vue'
import { ElNotification } from 'element-plus'
import { useI18n } from '@/i18n'
import type { ProductModel } from '@/models/productModel'
import type { ProductSearchModel } from '@/models/productSearchModel'
import { mapJob, type JobModel } from '@/services/api/jobs'
import { MergeProductsDocument, ProductMergePreviewDocument, type ProductMergePreviewQuery } from '@/graphql/generated/graphql'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import ProductMergePreviewCard from './ProductMergePreviewCard.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ source: ProductModel; includeEans: boolean }>()
const emit = defineEmits<{ queued: [job: JobModel, sourceId: number, targetId: number] }>()
const { locale, t } = useI18n()
const target = ref<ProductSearchModel>()
const pickerOpen = ref(false)
const notify = ref(true)
const busy = ref(false)
const error = ref('')
const previewData = ref<ProductMergePreviewQuery['products']>()
const preview = computed(() => previewData.value?.mergePreview)
const targetSnapshot = computed(() => previewData.value?.byId)
const affectedRows = computed(() => preview.value?.affectedRows.filter((row) => row.participant !== 'crosses') ?? [])
const previewLoading = ref(false)
const previewError = ref('')
const previewAttempt = ref(0)
const canMerge = computed(() => Boolean(preview.value && preview.value.product.id === target.value?.id))

const numberFormatter = computed(() => new Intl.NumberFormat(locale.value))

watch(
  [open, () => props.source.id, () => target.value?.id, () => props.includeEans, locale, previewAttempt],
  async ([isOpen, sourceId, targetId, includeEans], _, onCleanup) => {
    previewData.value = undefined
    previewError.value = ''
    error.value = ''
    previewLoading.value = Boolean(isOpen && targetId && targetId !== sourceId)
    if (!isOpen || !targetId || targetId === sourceId) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const { data } = await operationRequest(graphqlClient.query({
        query: ProductMergePreviewDocument,
        variables: { sourceId, targetId, includeEans },
        fetchPolicy: 'no-cache',
        context: { fetchOptions: { signal: request.signal }, queryDeduplication: false },
      }))
      if (request.signal.aborted) return
      if (data?.products.mergePreview.product.id !== targetId || data.products.byId?.id !== targetId) {
        throw new Error(t('products.merge.previewFailed'))
      }
      previewData.value = data.products
    } catch (cause) {
      if (!request.signal.aborted) {
        previewError.value = cause instanceof Error ? cause.message : t('products.merge.previewFailed')
      }
    } finally {
      if (!request.signal.aborted) previewLoading.value = false
    }
  },
  { flush: 'sync' },
)

function selectTarget(product: ProductSearchModel) {
  if (product.id === props.source.id) {
    target.value = undefined
    error.value = t('products.merge.sameProduct')
    return
  }
  target.value = product
  error.value = ''
}

async function merge() {
  const sourceId = props.source.id
  const targetId = target.value?.id
  if (busy.value || !canMerge.value || !targetId || targetId === sourceId) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await operationRequest(graphqlClient.mutate({
      mutation: MergeProductsDocument,
      variables: { input: { sourceId, targetId, notify: notify.value } },
    }))
    if (!data) throw new Error(t('products.merge.failed'))
    emit('queued', mapJob(data.products.merge), sourceId, targetId)
    ElNotification({ title: t('products.merge.queued'), type: 'success' })
    open.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t('products.merge.failed')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.merge-form {
  display: grid;
  gap: 12px;
  max-height: 68vh;
  max-height: 68dvh;
  overflow: auto;
  padding: 1px;
}

.merge-products {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}

.merge-product {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding: 8px 12px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface-tinted);
}

.merge-product-copy {
  display: grid;
  flex: 1;
  justify-items: start;
  gap: 3px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.merge-product-photo { flex: 0 0 42px; height: 40px; }
.merge-direction { color: var(--app-text-muted); font-size: 19px; }
.merge-preview-status { margin: 0; color: var(--app-text-muted); }
.merge-preview-error { display: flex; align-items: flex-start; gap: 8px; }

.merge-affected {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 14px;
  padding: 7px 12px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface-tinted);
}

.merge-affected h3 { margin: 0; font-size: inherit; font-weight: 650; }
.merge-affected dl { display: flex; flex-wrap: wrap; gap: 3px 12px; margin: 0; }
.merge-affected dl > div { display: flex; gap: 5px; }
.merge-affected dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.merge-confirmation-notices { display: grid; gap: 6px; margin-top: 12px; }
.merge-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.merge-actions { display: flex; margin-inline-start: auto; }

@media (max-width: 600px) {
  .merge-form { max-height: 58dvh; }
  .merge-products { grid-template-columns: minmax(0, 1fr); gap: 5px; }
  .merge-direction { justify-self: center; transform: rotate(90deg); }
}
</style>
