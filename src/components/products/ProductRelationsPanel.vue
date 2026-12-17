<template>
  <DataLoadError v-if="error" :error="error" @retry="load" />
  <ProductContentPanel
    v-else
    :content="rows"
    :loading="loading"
    :summary="t(`products.details.${relation}Hint`)"
    :empty-text="t(relation === 'parents' ? 'products.details.noParents' : 'products.details.noDonors')"
    :row-key="relation === 'donors' ? 'path' : 'product.id'"
  >
    <template v-if="relation === 'donors'" #prefix="{ row }">
      <span class="branch" :style="{ marginInlineStart: Math.min(row.depth, 5) * 14 + 'px' }">
        <button
          v-if="row.expandable"
          type="button"
          :aria-label="t('products.details.toggleDonors', { sku: row.product.sku })"
          :aria-expanded="expanded.has(row.path)"
          @click="toggle(row.path)"
        >
          <el-icon><ArrowDown v-if="expanded.has(row.path)" /><ArrowRight v-else /></el-icon>
        </button>
      </span>
    </template>
  </ProductContentPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue'
import DataLoadError from '@/components/common/DataLoadError.vue'
import ProductContentPanel from './ProductContentPanel.vue'
import { useI18n } from '@/i18n'
import { visibleDonors, type DonorLink } from '@/models/productDonors'
import type { ProductContentModel } from '@/models/productModel'
import { getProductParentsGraphql, getProductDonorsGraphql } from '@/services/graphql/products'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

const props = defineProps<{ productId: number; relation: 'parents' | 'donors' }>()
const { t } = useI18n()
const parents = shallowRef<ProductContentModel[]>([])
const donors = shallowRef<DonorLink[]>([])
const expanded = ref(new Set<string>())
const rows = computed(() => props.relation === 'parents'
  ? parents.value
  : visibleDonors(props.productId, donors.value, expanded.value))

function toggle(path: string) {
  if (expanded.value.has(path)) expanded.value.delete(path)
  else expanded.value.add(path)
}

const loading = ref(true)
const error = ref<DataLoadErrorKind | null>(null)
const controller = new AbortController()

async function load() {
  loading.value = true
  error.value = null
  try {
    if (props.relation === 'parents') parents.value = await getProductParentsGraphql(props.productId, controller.signal)
    else donors.value = await getProductDonorsGraphql(props.productId, controller.signal)
  } catch (cause) {
    if (!controller.signal.aborted) error.value = classifyDataLoadError(cause)
  } finally {
    loading.value = false
  }
}

onMounted(load)
onScopeDispose(() => controller.abort())
</script>

<style scoped>
.branch { flex: 0 0 26px; }
.branch button {
  display: grid;
  place-items: center;
  width: 26px;
  height: 28px;
  border-radius: 4px;
  color: var(--app-primary);
  cursor: pointer;
}
.branch button:hover { background: var(--app-bg-soft); }
</style>
