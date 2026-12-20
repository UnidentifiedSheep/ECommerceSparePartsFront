<template>
  <div v-if="items?.length" class="order-hint" @click.stop>
    <button v-if="items.length > 1" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? '▾' : '▸' }} {{ t('orders.openLines') }} · {{ items.length }}
    </button>
    <div v-if="items.length === 1 || expanded" class="matches">
      <RouterLink v-for="line in items" :key="line.id" :to="{ name: 'orders', query: { orderId: line.order.id } }"
        target="_blank" rel="noopener">
        <b>{{ t('orders.order') }} · {{ new Date(line.order.createdAt).toLocaleDateString(locale) }} ↗</b>
        {{ t('orders.left') }} {{ line.remainingQuantity }} {{ t('sales.pieces') }}
        <span v-if="line.effectivePrice != null">· {{ line.effectivePrice.toLocaleString(locale) }} {{ line.order.currency.code }}</span>
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '@/i18n'
import type { OpenOrderItem } from '@/services/api/orders'

defineProps<{ items?: OpenOrderItem[] }>()
const { t, locale } = useI18n()
const expanded = ref(false)
</script>

<style scoped>
.order-hint { margin-top: 6px; font-size: 12px; color: var(--app-primary); }
.matches { max-height: 120px; overflow: auto; }
button, a { cursor: pointer; color: inherit; }
a { display: flex; flex-wrap: wrap; gap: 2px 6px; padding: 4px 7px; background: var(--el-color-primary-light-9); border-radius: 5px; margin-top: 2px; }
a:hover b { text-decoration: underline; }
</style>
