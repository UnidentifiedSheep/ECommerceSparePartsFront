<template>
  <label class="sale-comment" :class="{ compact, filled: comment.trim() }">
    <el-icon aria-hidden="true"><ChatLineSquare v-if="!compact || comment.trim()" /><Plus v-else /></el-icon>
    <el-input
      v-model="comment"
      type="textarea"
      :autosize="{ minRows: 1, maxRows: compact ? 6 : 4 }"
      resize="none"
      :maxlength="compact ? 256 : undefined"
      :placeholder="placeholder"
      :aria-label="label || placeholder"
      @focus="onFocus"
      @keydown="onKeydown"
    />
  </label>
</template>

<script setup lang="ts">
import { ChatLineSquare, Plus } from '@element-plus/icons-vue'

defineProps<{ placeholder: string; label?: string; compact?: boolean }>()
const comment = defineModel<string>({ required: true })
let original = ''

function onFocus() {
  original = comment.value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' && event.key !== 'Enter') return
  event.stopPropagation()
  if (event.isComposing || (event.key === 'Enter' && event.shiftKey)) return
  event.preventDefault()
  if (event.key === 'Escape') comment.value = original
  if (event.target instanceof HTMLTextAreaElement) event.target.blur()
}
</script>

<style scoped>
.sale-comment {
  display: flex;
  align-items: flex-start;
  flex: none;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px var(--app-border);
  color: var(--app-text-muted);
  font-size: 14px;
  font-weight: 400;
  cursor: text;
}
.compact { margin-top: 3px; padding: 0; gap: 4px; font-size: 12px; box-shadow: none; }
.el-icon { margin-top: 3px; flex: none; }
.el-textarea { min-width: 0; font-size: inherit; }
.sale-comment :deep(.el-textarea__inner) {
  padding: 0;
  line-height: 20px;
  box-shadow: none;
  background: transparent;
  color: var(--app-text);
}
.sale-comment :deep(.el-textarea__inner::placeholder) { color: var(--app-text-muted); }
.sale-comment:hover, .filled, .sale-comment:focus-within { color: var(--app-primary); }
.sale-comment:focus-within { outline: 1px solid var(--app-primary); }
.compact:focus-within { outline-offset: 2px; background: var(--app-surface); }
</style>
