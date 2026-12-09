<template>
  <el-select-v2
    ref="selectRef"
    v-model="characteristicId"
    :options="options"
    :loading="loading"
    :placeholder="t('products.details.selectCharacteristic')"
    :popper-class="popperClass"
    :remote-method="search"
    :debounce="0"
    :disabled="disabled"
    clearable
    filterable
    remote
    class="w-full"
    @visible-change="onVisibleChange"
  >
    <template #empty>{{ t(loadError ? 'products.filterOptionsLoadError' : 'products.noFilterOptions') }}</template>
    <template v-if="canRetry || canOfferCreation" #footer>
      <el-button v-if="canRetry" link @click="loadMore">{{ t('common.actions.loadMore') }}</el-button>
      <el-button
        v-if="canOfferCreation"
        :icon="Plus"
        link
        type="primary"
        class="characteristic-create-action"
        :loading="creating"
        @mousedown.prevent
        @click="createFromQuery"
      >
        {{ t('products.characteristicsManager.createNamed', { name: activeQuery }) }}
      </el-button>
    </template>
  </el-select-v2>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage, useFormDisabled, type SelectV2Instance } from 'element-plus'
import { usePermissions } from '@/composables/usePermissions.ts'
import { useSelectInfiniteScroll } from '@/composables/useSelectInfiniteScroll.ts'
import { getCharacteristicsByIdsGraphql, searchCharacteristicsGraphql, upsertCharacteristicGraphql, type Characteristic } from '@/services/graphql/products.ts'
import { useI18n } from '@/i18n'

const props = withDefaults(defineProps<{ disabled?: boolean; selectedName?: string; allowCreate?: boolean }>(), {
  disabled: undefined,
})
const characteristicId = defineModel<number | undefined>()
const { t } = useI18n()
const { hasPermission } = usePermissions()
const isDisabled = useFormDisabled()
const selectRef = ref<SelectV2Instance>()
const pageSize = 50
const items = ref<Characteristic[]>([])
const knownNames = ref<Record<number, string>>({})
const loading = ref(false)
const creating = ref(false)
const loadError = ref(false)
const hasMore = ref(true)
const nextPage = ref(0)
const activeQuery = ref('')
const popperClass = `characteristic-select-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
let requestId = 0
const { attach, detach } = useSelectInfiniteScroll(popperClass, loadMore)

const canOfferCreation = computed(() => {
  const name = activeQuery.value
  return props.allowCreate && !isDisabled.value && hasPermission('ARTICLES_DETAILS_EDIT')
    && name.length > 0 && name.length <= 128 && !loading.value && !loadError.value && !hasMore.value
    && !items.value.some((item) => item.name.trim().toLowerCase() === name.toLowerCase())
})

const options = computed(() => {
  const values = new Map<number, { value: number; label: string }>()
  if (characteristicId.value !== undefined) {
    values.set(characteristicId.value, {
      value: characteristicId.value,
      label: props.selectedName ?? knownNames.value[characteristicId.value] ?? `#${characteristicId.value}`,
    })
  }
  items.value.forEach((item) => values.set(item.id, { value: item.id, label: item.name }))
  return [...values.values()]
})

async function loadMore() {
  if (loading.value || !hasMore.value) return
  const currentRequest = requestId
  const page = nextPage.value
  loading.value = true
  loadError.value = false
  try {
    const result = await searchCharacteristicsGraphql({ searchTerm: activeQuery.value, page, size: pageSize })
    if (currentRequest !== requestId) return
    const ids = new Set(items.value.map((item) => item.id))
    items.value = [...items.value, ...result.filter((item) => !ids.has(item.id))]
    knownNames.value = { ...knownNames.value, ...Object.fromEntries(result.map((item) => [item.id, item.name])) }
    nextPage.value = page + 1
    hasMore.value = result.length === pageSize
  } catch {
    if (currentRequest === requestId) loadError.value = true
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

const debouncedLoad = useDebounceFn(() => loadMore(), 250)
function search(query: string) {
  const normalized = query.trim()
  if (normalized === activeQuery.value && items.value.length > 0) return
  requestId += 1
  activeQuery.value = normalized
  items.value = []
  nextPage.value = 0
  hasMore.value = true
  loading.value = false
  loadError.value = false
  void debouncedLoad()
}

function onVisibleChange(open: boolean) {
  if (open) {
    void attach()
    if (items.value.length === 0 && !loading.value) void loadMore()
  } else {
    detach()
  }
}

async function createFromQuery() {
  if (!canOfferCreation.value || creating.value) return
  const name = activeQuery.value
  const previousSelection = characteristicId.value
  creating.value = true
  try {
    const characteristic = await upsertCharacteristicGraphql({ name })
    knownNames.value = { ...knownNames.value, [characteristic.id]: characteristic.name }
    if (activeQuery.value === name && characteristicId.value === previousSelection) {
      items.value = [...items.value, characteristic]
      await nextTick()
      characteristicId.value = characteristic.id
      await nextTick()
      selectRef.value?.blur()
    }
    ElMessage.success(t('products.characteristicsManager.saved'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('products.characteristicsManager.saveError'))
  } finally {
    creating.value = false
  }
}

const canRetry = computed(() => loadError.value && items.value.length > 0)
watch(characteristicId, async (id) => {
  if (id === undefined || props.selectedName || knownNames.value[id]) return
  try {
    const result = await getCharacteristicsByIdsGraphql([id])
    if (result[0]) knownNames.value = { ...knownNames.value, [id]: result[0].name }
  } catch {
    // Preserve the selected ID if its label cannot be loaded.
  }
}, { immediate: true })
</script>

<style scoped>
.characteristic-create-action { max-width: 100%; height: auto; padding: 6px 0; text-align: left; }
.characteristic-create-action :deep(span) { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
</style>
