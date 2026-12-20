<template>
  <el-dialog v-model="open" append-to-body align-center width="min(820px, 96vw)" :title="t('orders.addFromOrders')">
    <div class="context"><strong>{{ buyer }}</strong> · {{ storage }} · {{ currency.code }}</div>
    <div class="orders-list" v-loading="busy">
      <el-empty v-if="!groups.length && !busy && !error" :description="t('orders.noMatches')" :image-size="64" />
      <section v-for="group in groups" :key="group.id">
        <header>
          <strong>#{{ group.id.slice(-6) }}</strong>
          <span>{{ new Date(group.createdAt).toLocaleDateString(locale) }}</span>
          <el-button v-if="group.lines.some(line => capacity(line) && !selected.has(line.id))" type="primary" link
            @click="group.lines.forEach(line => select(line, true))">{{ t('orders.pickAvailable') }}</el-button>
          <el-button v-else-if="group.lines.some(line => selected.has(line.id))" link
            @click="group.lines.forEach(line => select(line, false))">{{ t('orders.unselect') }}</el-button>
        </header>
        <div v-for="line in group.lines" :key="line.id" class="line" :class="{ chosen: selected.has(line.id) }">
          <el-checkbox :model-value="selected.has(line.id)" :disabled="!capacity(line) && !selected.has(line.id)"
            @change="select(line, !!$event)">
            <b>{{ line.product.sku }}</b> · {{ line.product.producer.name }}
            <small>{{ line.product.name }}</small>
          </el-checkbox>
          <div class="numbers">
            {{ line.effectivePrice?.toLocaleString(locale) }} {{ currency.currencySign }}
            <small>{{ t('orders.left') }} {{ line.remainingQuantity }} · {{ t('sales.available') }} {{ free(line) }}</small>
          </div>
          <el-input-number v-if="selected.has(line.id)" :model-value="selected.get(line.id)?.count" :min="1"
            :max="capacity(line)" :precision="0" :controls="false" :aria-label="line.product.sku"
            @update:model-value="setCount(line, $event)" />
          <small v-else>{{ reason(line) }}</small>
        </div>
      </section>
      <div v-if="error" role="alert">{{ error }} <el-button link @click="load">{{ t('common.actions.refresh') }}</el-button></div>
      <el-button v-else-if="more && !busy" text @click="load">{{ t('common.actions.loadMore') }}</el-button>
    </div>
    <template #footer>
      <div class="actions">
        <strong>{{ t('orders.total') }} · {{ total.toLocaleString(locale) }} {{ currency.currencySign }}</strong>
        <el-button @click="open = false">{{ t('common.actions.cancel') }}</el-button>
        <el-button type="primary" :disabled="busy || !selected.size" @click="apply">
          {{ t('orders.addToSale') }} · {{ selected.size }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n'
import { ordersForSale, type OpenOrderItem } from '@/services/api/orders'
import { getProductsAvailableStock } from '@/services/api/products'
import { remainingStock, type PickedOrderLine } from '@/models/orderSale'
import type { CurrencyModel } from '@/models/currencyModel'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  organizationId: string; buyer: string; storage: string; currency: CurrencyModel
  existing: { productId: number; count: number }[]
  linked: OpenOrderItem[]
}>()
type Choice = { line: PickedOrderLine; count: number }
const emit = defineEmits<{ add: [choices: Choice[]] }>()
const { t, locale } = useI18n()
const groups = ref<{ id: string; createdAt: string; lines: PickedOrderLine[] }[]>([])
const selected = ref(new Map<number, Choice>())
const stocks = ref(new Map<number, number>())
const busy = ref(false)
const more = ref(true)
const error = ref('')
let page = 0
const total = computed(() => [...selected.value.values()].reduce((sum, { line, count }) =>
  sum + Math.round(line.effectivePrice! * 100) * count, 0) / 100)
const available = computed(() => remainingStock(stocks.value, [
  ...props.existing, ...[...selected.value.values()].map(({ line, count }) => ({ productId: line.product.id, count })),
]))
function free(line: PickedOrderLine) {
  return (available.value.get(line.product.id) ?? 0) + (selected.value.get(line.id)?.count ?? 0)
}
function reason(line: PickedOrderLine) {
  if (props.linked.some(item => item.id === line.id)) return t('orders.alreadyAdded')
  if (props.linked.some(item => item.order.id === line.order.id && item.order.rowVersion !== line.order.rowVersion)) return t('orders.changed')
  if (!line.unitPrice || !line.effectivePrice) return t('orders.needPrice')
  return !free(line) ? t('sales.noStock') : ''
}
function capacity(line: PickedOrderLine) {
  return reason(line) ? 0 : Math.min(line.remainingQuantity, free(line))
}
function select(line: PickedOrderLine, checked: boolean) {
  if (!checked) selected.value.delete(line.id)
  else if (!selected.value.has(line.id) && capacity(line)) selected.value.set(line.id, { line, count: capacity(line) })
}
function setCount(line: PickedOrderLine, count?: number | null) {
  if (!count) selected.value.delete(line.id)
  else if (count <= capacity(line)) selected.value.set(line.id, { line, count })
}
function apply() {
  emit('add', [...selected.value.values()])
  open.value = false
}
async function load() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const size = 10
    do {
      const result = await ordersForSale(props.organizationId, props.currency.id, page, size)
      const batch = result.flatMap(({ items, storage, ...order }) => {
        if (storage && storage.code !== props.storage) return []
        const lines = items.filter(item => item.remainingQuantity > 0).map(item => ({ ...item, order }))
        return lines.length ? [{ id: order.id, createdAt: order.createdAt, lines }] : []
      })
      const ids = [...new Set(batch.flatMap(group => group.lines.map(line => line.product.id)))].filter(id => !stocks.value.has(id))
      for (let i = 0; i < ids.length; i += 100) {
        const stock = await getProductsAvailableStock(ids.slice(i, i + 100), props.storage)
        stock.forEach((value, id) => stocks.value.set(id, value))
      }
      groups.value.push(...batch.filter(group => !groups.value.some(existing => existing.id === group.id)))
      page++
      more.value = result.length === size
      if (batch.length) break
    } while (open.value && more.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('orders.lookupFailed')
  } finally { busy.value = false }
}
onMounted(load)
</script>

<style scoped>
.context, small, header span { color: var(--app-text-muted); font-size: 13px; }
.orders-list { min-height: 120px; max-height: 58dvh; overflow: auto; margin: 12px 0 0; }
section { border: 1px solid var(--app-border); border-radius: 9px; overflow: hidden; margin-bottom: 10px; }
header, .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
header { background: var(--el-fill-color-light); padding: 8px 12px; }
header .el-button { margin-left: auto; }
.line { display: grid; grid-template-columns: minmax(0, 1fr) auto 96px; padding: 10px 12px; gap: 12px; align-items: center; border-top: 1px solid var(--app-border); }
.line.chosen { background: var(--el-color-primary-light-9); }
.el-checkbox { height: auto; white-space: normal; margin: 0; }
.el-checkbox :deep(.el-checkbox__label) { overflow-wrap: anywhere; min-width: 0; }
small { display: block; font-size: 12px; }
.numbers { text-align: right; font-variant-numeric: tabular-nums; }
.el-input-number { width: 100%; }
.actions strong { margin-right: auto; }
.actions .el-button { margin: 0; }
@media (max-width: 600px) {
  .line { grid-template-columns: 1fr 85px; }
  .el-checkbox { grid-column: 1 / -1; }
  .numbers { text-align: left; }
}
</style>
