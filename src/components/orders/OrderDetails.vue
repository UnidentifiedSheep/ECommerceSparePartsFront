<template>
  <div class="details">
    <header>
      <div>
        <h2>{{ order.organization.name }}</h2>
        <div class="muted">{{ order.user?.userName ?? '—' }} · {{ order.storage?.code ?? t('orders.noStorage') }} · {{ order.currency.code }}</div>
        <div class="muted">{{ t('orders.' + order.status) }} · {{ t('orders.' + order.fulfillmentStatus) }}</div>
        <div v-if="order.confirmedAt" class="muted">{{ t('orders.confirmedByUserIdRef') }} · {{ order.confirmedBy?.userName }} · {{ new Date(order.confirmedAt).toLocaleString(locale) }}</div>
      </div>
      <div v-if="editable" class="actions">
        <el-button v-if="canEdit" :disabled="busy" @click="emit('open', 'edit')">{{ t('common.actions.edit') }}</el-button>
        <el-button v-if="hasPermission('ORDERS_CANCEL')" :disabled="busy" text type="danger" @click="change('cancel')">{{ t('orders.cancel') }}</el-button>
        <el-button v-if="order.status === 'PENDING' && hasPermission('ORDERS_CONFIRM')" :disabled="busy || !priced" type="primary" @click="change('confirm')">{{ t('orders.confirm') }}</el-button>
        <el-button v-if="order.status === 'CONFIRMED' && canEdit && hasPermission('SALES_CREATE')" :disabled="busy || !order.items.some(i => i.remainingQuantity > 0)" type="primary" @click="emit('open', 'issue')">{{ t('orders.issueCount') }}</el-button>
      </div>
    </header>
    <nav>
      <button v-for="name in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name">{{ t('orders.' + name) }}</button>
    </nav>
    <OrderHistory v-if="tab === 'history'" :id="order.id" />
    <OrderSales v-else-if="tab === 'sales'" :id="order.id" :currency="order.currency.code" />
    <template v-else>
      <div class="items">
        <div v-for="line in order.items" :key="line.id" class="item">
          <div>
            <RouterLink :to="{ name: 'product-details', params: { id: line.product.id } }">{{ line.product.sku }}</RouterLink>
            · {{ line.product.producer.name }}
            <div class="muted">{{ line.product.name }}</div>
            <small>{{ t('orders.issued') }} {{ line.issuedQuantity }} / {{ line.count }} · {{ t('orders.left') }} {{ line.remainingQuantity }}</small>
          </div>
          <div class="price">
            <strong>{{ money(line.totalPrice) }}</strong>
            <div>{{ line.count }} × <del v-if="line.discountedPrice != null && line.discountedPrice !== line.unitPrice">{{ money(line.unitPrice) }}</del> {{ money(line.effectivePrice) }}</div>
          </div>
        </div>
      </div>
      <footer>{{ priced ? t('orders.total') : t('orders.unpriced') }}
        <strong v-if="priced">{{ money(order.items.reduce((sum, item) => sum + (item.totalPrice ?? 0), 0)) }}</strong>
      </footer>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePermissions } from '@/composables/usePermissions'
import { useI18n } from '@/i18n'
import type { Order } from '@/models/order'
import { changeOrderStatus } from '@/services/api/orders'
import OrderHistory from './OrderHistory.vue'
import OrderSales from './OrderSales.vue'

const props = defineProps<{ order: Order }>()
const emit = defineEmits<{ open: [mode: 'edit' | 'issue']; saved: [id: string] }>()
const { t, locale } = useI18n()
const { hasPermission } = usePermissions()
const tab = ref('contents')
const tabs = computed(() => hasPermission('SALES_GET') ? ['contents', 'sales', 'history'] : ['contents', 'history'])
const busy = ref(false)
const priced = computed(() => props.order.items.length > 0 && props.order.items.every(i => i.unitPrice != null))
const editable = computed(() => ['PENDING', 'CONFIRMED'].includes(props.order.status))
const canEdit = computed(() => hasPermission('ORDERS_EDIT'))
function money(value: number | null) {
  return value == null ? '—' : value.toLocaleString(locale.value, { maximumFractionDigits: 2 }) + ' ' + props.order.currency.currencySign
}
async function change(action: 'confirm' | 'cancel') {
  if (busy.value) return
  const order = props.order
  try {
    await ElMessageBox.confirm(t('orders.' + action + 'Hint', { name: order.organization.name }), t('orders.' + action), {
      confirmButtonText: t('orders.' + action), cancelButtonText: t('common.actions.back'), type: 'warning',
    })
  } catch { return }
  busy.value = true
  try {
    await changeOrderStatus({ orderId: order.id, rowVersion: order.rowVersion }, action)
    emit('saved', order.id)
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : t('orders.failed')) }
  finally { busy.value = false }
}
</script>
<style scoped>
.details { height: 100%; display: flex; flex-direction: column; min-height: 0; }
header, footer, .item, .actions, nav { display: flex; justify-content: space-between; gap: 8px; align-items: center; flex-wrap: wrap; }
header, footer, .item { padding: 14px; }
h2 { margin: 0; font-size: 17px; }
.actions .el-button { margin: 0; }
nav { justify-content: flex-start; padding: 0 12px; border-bottom: 1px solid var(--app-border); }
button[aria-pressed] { padding: 8px 4px; cursor: pointer; border-bottom: 2px solid transparent; }
button[aria-pressed=true] { border-color: var(--app-primary); color: var(--app-primary); font-weight: 600; }
.items { overflow: auto; flex: 1; }
.item { border-bottom: 1px solid var(--app-border); overflow-wrap: anywhere; }
.item > div:first-child { flex: 1 1 160px; }
.muted, small, del { color: var(--app-text-muted); font-size: 13px; }
.price { text-align: right; font-variant-numeric: tabular-nums; }
a { color: var(--app-primary); font-weight: 600; }
footer { border-top: 1px solid var(--app-border); }
</style>
