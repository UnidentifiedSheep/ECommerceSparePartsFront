<template>
  <el-dialog
    v-model="open"
    :title="t('products.merge.action')"
    width="min(520px, calc(100vw - 24px))"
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
      <el-checkbox v-model="notify" :disabled="busy">{{ t('products.merge.notify') }}</el-checkbox>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="open = false">{{ t('common.actions.cancel') }}</el-button>
      <el-button type="danger" :disabled="!target || target.id === source.id" :loading="busy" @click="merge">
        {{ t('products.merge.confirm') }}
      </el-button>
    </template>
    <ProductSelectorDialog v-model="pickerOpen" @select="selectTarget" />
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElNotification } from 'element-plus'
import { useI18n } from '@/i18n'
import type { ProductModel } from '@/models/productModel'
import type { ProductSearchModel } from '@/models/productSearchModel'
import { mapJob, type JobModel } from '@/services/api/jobs'
import { MergeProductsDocument } from '@/graphql/generated/graphql'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import ProductSelectorDialog from '@/components/selectors/ProductSelectorDialog.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ source: ProductModel }>()
const emit = defineEmits<{ queued: [job: JobModel, sourceId: number, targetId: number] }>()
const { t } = useI18n()
const target = ref<ProductSearchModel>()
const pickerOpen = ref(false)
const notify = ref(true)
const busy = ref(false)
const error = ref('')

function selectTarget(product: ProductSearchModel) {
  if (product.id === props.source.id) {
    error.value = t('products.merge.sameProduct')
    return
  }
  target.value = product
  error.value = ''
}

async function merge() {
  const sourceId = props.source.id
  const targetId = target.value?.id
  if (busy.value || !targetId || targetId === sourceId) return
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
</style>
