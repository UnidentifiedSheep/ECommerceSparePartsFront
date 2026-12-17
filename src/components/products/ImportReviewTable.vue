<template>
  <div class="review">
    <div class="filters">
      <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="filter === tab.key"
        :class="{ attention: tab.key === 'issues' && tab.count }" @click="filter = tab.key">
        {{ t(`products.groupImport.${tab.key}`) }} <b>{{ tab.count }}</b>
      </button>
    </div>
    <el-table ref="table" :data="visible" row-key="key" size="small" :max-height="height"
      :aria-busy="busy" @scroll="loadMore">
      <el-table-column :label="t('products.sku')" min-width="130">
        <template #default="{ row }">
          <strong>{{ row.sku }}</strong>
          <div v-if="row.returnedCount" class="warning">{{ t('purchases.jsonImport.returned', { count: row.returnedCount }) }}</div>
        </template>
      </el-table-column>
      <el-table-column :label="t('common.labels.producer')" min-width="160">
        <template #default="{ row }">
          <span v-if="row.productId || done">{{ row.producerLabel || row.producer }}</span>
          <ProducerSelector v-else-if="editing === row.key" ref="producerInput"
            :model-value="row.manualProducerId ?? row.producerId" allow-create :disabled="busy"
            size="small" :placeholder="row.producer" :aria-label="t('products.groupImport.producerFor', { sku: row.sku })"
            @update:model-value="changeProducer(row, $event)" />
          <button v-else type="button" class="producer-choice" :disabled="busy" @click="editProducer(row)">
            {{ row.producerLabel || row.producer }} <el-icon><ArrowDown /></el-icon>
          </button>
        </template>
      </el-table-column>
      <el-table-column :label="t('common.labels.name')" min-width="175">
        <template #default="{ row }">
          <span v-if="row.productId">{{ row.productName || row.name }}</span>
          <el-input v-else :model-value="row.name" @change="row.name = $event" size="small" maxlength="255" :disabled="busy || done"
            :aria-label="t('products.groupImport.nameFor', { sku: row.sku })"
            :aria-invalid="row.name.trim().length < 3" />
        </template>
      </el-table-column>
      <slot />
      <el-table-column :label="t('products.groupImport.status')" min-width="135">
        <template #default="{ row }">
          <span :class="{ warning: hasIssue(row), fresh: !row.productId && !hasIssue(row) }">
            {{ t(`products.groupImport.${status(row)}`) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column v-if="!locked" fixed="right" width="42">
        <template #default="{ row }">
          <el-button :icon="Close" text :disabled="busy" size="small"
            :aria-label="t('products.groupImport.removeRow')" @click="emit('remove', row)" />
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown, Close } from '@element-plus/icons-vue'
import type { TableInstance } from 'element-plus'
import ProducerSelector from '@/components/selectors/ProducerSelector.vue'
import { useI18n } from '@/i18n'
import type { ProductImportRow } from '@/models/productGroupImport'
import { importPriceCents, importQuantity } from '@/utils/importNumbers'

const props = defineProps<{ rows: ProductImportRow[]; busy: boolean; locked: boolean; done?: boolean }>()
const emit = defineEmits<{ producer: [row: ProductImportRow, id?: number]; remove: [row: ProductImportRow] }>()
const { t } = useI18n()
const table = ref<TableInstance>()
const filter = ref<'allRows' | 'matched' | 'newRows' | 'issues'>('allRows')
const limit = ref(40)
const height = 'min(42dvh, 420px)'
const editing = ref<string>()
const producerInput = ref<InstanceType<typeof ProducerSelector>>()

async function editProducer(row: ProductImportRow) {
  editing.value = row.key
  await nextTick()
  const input = producerInput.value?.$el.querySelector('input')
  input?.focus()
  input?.click()
}

function changeProducer(row: ProductImportRow, id?: number) {
  editing.value = undefined
  emit('producer', row, id)
}

function status(row: ProductImportRow) {
  if (!row.producerId) return 'unknownProducer'
  if (!row.productId && row.name.trim().length < 3) return 'needName'
  if ('count' in row && importQuantity(row.count) === undefined) return 'needCount'
  if ('price' in row && importPriceCents(row.price, true) === undefined) return 'needPrice'
  if ('returnedCount' in row && row.returnedCount) return 'reviewReturn'
  return row.productId ? row.created ? 'created' : 'found' : 'newProduct'
}

function hasIssue(row: ProductImportRow) {
  return !['found', 'created', 'newProduct'].includes(status(row))
}

const buckets = computed(() => {
  const issues: ProductImportRow[] = []
  const matched: ProductImportRow[] = []
  const newRows: ProductImportRow[] = []
  for (const row of props.rows) {
    if (hasIssue(row)) issues.push(row)
    else if (row.productId) matched.push(row)
    else newRows.push(row)
  }
  return { allRows: [...issues, ...newRows, ...matched], issues, newRows, matched }
})
const tabs = computed(() => (['allRows', 'matched', 'newRows', 'issues'] as const)
  .map(key => ({ key, count: buckets.value[key].length })))
const visible = computed(() => buckets.value[filter.value].slice(0, limit.value))

watch(() => buckets.value[filter.value].length, length => {
  if (!length) filter.value = 'allRows'
})
watch(filter, () => {
  editing.value = undefined
  limit.value = 40
  table.value?.setScrollTop(0)
})
function loadMore({ scrollTop }: { scrollTop: number }) {
  const wrap = table.value?.$el.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
  if (wrap && scrollTop + wrap.clientHeight >= wrap.scrollHeight - 100 && limit.value < buckets.value[filter.value].length) {
    limit.value += 40
  }
}
</script>

<style scoped>
.review { min-width: 0; }
.filters { display: flex; flex-wrap: wrap; gap: 5px; margin: 10px 0; }
.filters button { color: var(--el-text-color-regular); border: 0; background: transparent; padding: 6px 9px; cursor: pointer; border-radius: 5px; font-size: 13px; }
.filters button:hover { background: var(--el-fill-color-light); }
.filters button[aria-pressed=true] { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.filters b { margin-inline-start: 4px; font-variant-numeric: tabular-nums; }
.warning, .filters .attention { color: #a44c09; }
.fresh { color: var(--el-color-primary); }
.producer-choice { display: flex; justify-content: space-between; align-items: center; gap: 4px; background: transparent; padding: 3px 6px; border: 1px solid var(--el-border-color); border-radius: 4px; width: 100%; color: var(--el-text-color-primary); cursor: pointer; }
</style>
