<template>
  <div v-if="items?.length" class="order-hint" @click.stop>
    <button v-if="items.length > 1" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? '▾' : '▸' }} {{ t('orders.openLines') }} · {{ items.length }}
    </button>
    <div v-if="items.length === 1 || expanded" class="matches">
      <div v-for="line in items" :key="line.id" class="match">
        <RouterLink :to="{ name: 'orders', query: { orderId: line.order.id } }"
          target="_blank" rel="noopener">
          <b>#{{ line.order.id.slice(-6) }} · {{ new Date(line.order.createdAt).toLocaleDateString(locale) }} <el-icon><TopRight /></el-icon></b>
          {{ t('orders.left') }} {{ line.remainingQuantity }} {{ t('sales.pieces') }}
          <span v-if="line.effectivePrice != null">· {{ line.effectivePrice.toLocaleString(locale) }} {{ line.order.currency.code }}</span>
        </RouterLink>
        <template v-if="canIssue">
          <small v-if="reason(line)">{{ reason(line) }}</small>
          <el-button v-else size="small" type="primary" link @click="emit('attach', line)">{{ t('orders.attach') }}</el-button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { TopRight } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import type { OpenOrderItem } from '@/services/api/orders'

const props = defineProps<{
  items?: OpenOrderItem[]
  canIssue: boolean
  currencyId?: number
  linked: OpenOrderItem[]
  comment: string
}>()
const emit = defineEmits<{ attach: [line: OpenOrderItem] }>()
function reason(line: OpenOrderItem) {
  if (props.linked.some(item => item.id === line.id)) return t('orders.alreadyAdded')
  if (line.order.currency.id !== props.currencyId) return t('orders.currencyMismatch')
  if (props.linked.some(item => item.order.id === line.order.id && item.order.rowVersion !== line.order.rowVersion)) return t('orders.changed')
  if (props.comment.trim()) return t('orders.clearComment')
  if (!line.unitPrice || !line.effectivePrice) return t('orders.needPrice')
}
const { t, locale } = useI18n()
const expanded = ref(false)
</script>

<style scoped>
.order-hint { margin-top: 6px; font-size: 12px; color: var(--app-primary); }
.matches { max-height: 120px; overflow: auto; }
button, a { cursor: pointer; color: inherit; }
.match { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 4px; background: var(--el-color-primary-light-9); border-radius: 6px; padding: 3px 6px; margin-top: 3px; }
small { color: var(--app-text-muted); }
a { display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center; }
a:hover b { text-decoration: underline; }
</style>
