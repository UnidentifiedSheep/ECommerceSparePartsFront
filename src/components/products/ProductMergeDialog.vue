<template>
  <el-dialog
    v-model="open"
    :title="t('products.merge.action')"
    width="min(600px, calc(100vw - 24px))"
    append-to-body
    :show-close="!busy"
    :close-on-press-escape="!busy && !pickerOpen"
    :close-on-click-modal="false"
  >
    <div class="merge-form">
      <el-alert type="error" show-icon :closable="false" :title="t('products.merge.irreversible')" />
      <dl class="merge-products">
        <dt>{{ t('products.merge.source') }}</dt>
        <dd><strong>{{ source.sku }} · {{ source.producerName }}</strong><div>{{ source.name }}</div></dd>
        <dt>{{ t('products.merge.target') }}</dt>
        <dd>
          <template v-if="target">
            <strong>{{ target.sku }} · {{ target.producerName }}</strong><div>{{ target.name }}</div>
          </template>
          <el-button :disabled="busy" @click="pickerOpen = true">{{ t('products.merge.selectTarget') }}</el-button>
        </dd>
      </dl>
      <p v-if="previewLoading" role="status" class="merge-preview-status">{{ t('products.merge.previewLoading') }}</p>
      <div v-else-if="previewError" class="merge-preview-error">
        <el-alert :title="previewError" type="error" :closable="false" />
        <el-button :disabled="busy" @click="previewAttempt++">{{ t('common.actions.retry') }}</el-button>
      </div>
      <section v-else-if="preview" class="merge-preview">
        <h3>{{ t('products.merge.previewTitle') }}</h3>
        <div>
          <strong>{{ preview.product.sku }} · {{ preview.product.producer.name }}</strong>
          <div>{{ preview.product.name }}</div>
        </div>
        <details v-if="productDetails.length">
          <summary>{{ t('products.merge.previewDetails') }}</summary>
          <dl class="merge-preview-values">
            <template v-for="(field, index) in productDetails" :key="index">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </template>
          </dl>
        </details>
        <div v-if="preview.affectedRows.length">
          <h4>{{ t('products.merge.affectedRows') }}</h4>
          <dl class="merge-preview-values">
            <template v-for="row in preview.affectedRows" :key="row.participant">
              <dt>{{ row.label }}</dt>
              <dd>{{ formatNumber(row.count) }}</dd>
            </template>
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
      </section>
      <el-checkbox v-model="notify" :disabled="busy">{{ t('products.merge.notify') }}</el-checkbox>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="open = false">{{ t('common.actions.cancel') }}</el-button>
      <el-button type="danger" :disabled="!canMerge" :loading="busy" @click="merge">
        {{ t('products.merge.confirm') }}
      </el-button>
    </template>
    <ProductSelectorDialog v-model="pickerOpen" @select="selectTarget" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElNotification } from 'element-plus'
import { useI18n } from '@/i18n'
import type { ProductModel } from '@/models/productModel'
import type { ProductSearchModel } from '@/models/productSearchModel'
import { mapJob, type JobModel } from '@/services/api/jobs'
import { MergeProductsDocument, ProductMergePreviewDocument, type ProductMergePreviewQuery } from '@/graphql/generated/graphql'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'
import { dimensionMeasureUnitLabel, weightMeasureUnitLabel } from '@/utils/measurementUnits'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ source: ProductModel }>()
const emit = defineEmits<{ queued: [job: JobModel, sourceId: number, targetId: number] }>()
const { locale, t } = useI18n()
const target = ref<ProductSearchModel>()
const pickerOpen = ref(false)
const notify = ref(true)
const busy = ref(false)
const error = ref('')
const preview = ref<ProductMergePreviewQuery['products']['mergePreview']>()
const previewLoading = ref(false)
const previewError = ref('')
const previewAttempt = ref(0)
const canMerge = computed(() => Boolean(preview.value && preview.value.product.id === target.value?.id))

const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 6 }))
const formatNumber = (value: number) => numberFormatter.value.format(value)
const productDetails = computed(() => {
  const product = preview.value?.product
  if (!product) return []

  const { size, weight, pair } = product
  return [
    { label: t('products.merge.description'), value: product.description },
    { label: t('products.details.indicator'), value: product.indicator },
    { label: t('products.merge.packingUnit'), value: product.packingUnit == null ? null : formatNumber(product.packingUnit) },
    { label: t('products.merge.group'), value: product.group?.name },
    { label: t('products.details.size'), value: size && `${[size.length, size.width, size.height].map(formatNumber).join(' × ')} ${dimensionMeasureUnitLabel(size.unit)}` },
    { label: t('products.criteria.weight'), value: weight && `${formatNumber(weight.weight)} ${weightMeasureUnitLabel(weight.unit, weight.weight)}` },
    { label: t('products.details.pairProduct'), value: pair && `${pair.sku} · ${pair.producer.name}` },
    { label: 'EAN', value: product.eans.join(', ') },
    { label: t('products.details.images'), value: product.images.length ? formatNumber(product.images.length) : null },
    ...product.characteristics.map(({ characteristic, value }) => ({ label: characteristic.name, value })),
  ].filter(({ value }) => value)
})

watch(
  [open, () => props.source.id, () => target.value?.id, locale, previewAttempt],
  async ([isOpen, sourceId, targetId], _, onCleanup) => {
    preview.value = undefined
    previewError.value = ''
    error.value = ''
    previewLoading.value = Boolean(isOpen && targetId && targetId !== sourceId)
    if (!isOpen || !targetId || targetId === sourceId) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const { data } = await operationRequest(graphqlClient.query({
        query: ProductMergePreviewDocument,
        variables: { sourceId, targetId },
        fetchPolicy: 'no-cache',
        context: { fetchOptions: { signal: request.signal }, queryDeduplication: false },
      }))
      if (request.signal.aborted) return
      if (data?.products.mergePreview.product.id !== targetId) {
        throw new Error(t('products.merge.previewFailed'))
      }
      preview.value = data.products.mergePreview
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
.merge-form, .merge-products { display: grid; gap: 8px; }
.merge-products { margin: 4px 0; }
.merge-products dt { color: var(--app-text-muted); }
.merge-products dd {
  margin: 0 0 4px;
  padding: 8px 10px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.merge-products dd .el-button:not(:first-child) { margin-top: 6px; }
.merge-preview {
  display: grid;
  gap: 8px;
  max-height: min(45vh, 360px);
  overflow: auto;
  padding: 10px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.merge-preview h3, .merge-preview h4 { margin: 0; font-weight: 600; }
.merge-preview summary { cursor: pointer; }
.merge-preview-status { margin: 0; color: var(--app-text-muted); }
.merge-preview-error { display: flex; align-items: flex-start; gap: 8px; }
.merge-preview-values { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 3px 12px; margin: 4px 0 0; }
.merge-preview-values dt { color: var(--app-text-muted); }
.merge-preview-values dd { margin: 0; }
</style>
