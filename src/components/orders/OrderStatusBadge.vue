<template>
  <span :class="status">{{ t(status === 'PENDING' ? 'orders.draft' : 'orders.' + status) }}</span>
</template>
<script setup lang="ts">
import type { OrderStatus } from '@/graphql/generated/graphql'
import { useI18n } from '@/i18n'
defineProps<{ status: OrderStatus }>()
const { t } = useI18n()
</script>
<style scoped>
span { display: inline-block; font-size: 12px; font-weight: 600; line-height: 20px; padding: 1px 9px; border-radius: 20px; background: var(--el-fill-color); color: var(--el-text-color-regular); }
.CONFIRMED { color: var(--el-color-primary-dark-2); background: var(--el-color-primary-light-9); }
.CANCELLED { color: var(--el-color-danger-dark-2); background: var(--el-color-danger-light-9); }
.COMPLETED { color: var(--el-color-success-dark-2); background: var(--el-color-success-light-9); }
</style>
