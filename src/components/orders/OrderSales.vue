<template>
  <div class="sales">
    <el-skeleton v-if="busy" :rows="3" animated />
    <DataLoadError v-else-if="error" :error="error" @retry="load" />
    <el-empty v-else-if="!groups.length" :description="t('orders.noSales')" :image-size="64" />
    <article v-for="sale in groups" :key="sale.id">
      <RouterLink :to="{ name: 'sales', query: { saleId: sale.id } }">
        {{ t('orders.sale') }} · {{ new Date(sale.saleDatetime).toLocaleString(locale) }} ↗
      </RouterLink>
      <div v-for="line in sale.lines" :key="line.id">
        <strong>{{ line.sku }}</strong><span>× {{ line.quantity }}</span><span>{{ line.sum.toLocaleString(locale) }} {{ currency }}</span>
      </div>
    </article>
  </div>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { getOrderSales } from '@/services/api/orders'
import { groupOrderSales } from '@/models/order'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'
import { useI18n } from '@/i18n'

const props = defineProps<{ id: string; currency: string }>()
const { t, locale } = useI18n()
const groups = ref<ReturnType<typeof groupOrderSales>>([])
const error = ref<DataLoadErrorKind>()
const busy = ref(true)
async function load() {
  busy.value = true
  error.value = undefined
  try { groups.value = groupOrderSales(await getOrderSales(props.id)) }
  catch (cause) { error.value = classifyDataLoadError(cause) }
  finally { busy.value = false }
}
onMounted(load)
</script>
<style scoped>
.sales { min-height: 0; overflow: auto; }
article { padding: 12px; border-bottom: 1px solid var(--app-border); }
article div { display: grid; grid-template-columns: 1fr auto auto; gap: 18px; margin-top: 6px; }
a { color: var(--app-primary); }
</style>
