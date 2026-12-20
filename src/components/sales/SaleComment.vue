<template>
  <button
    v-if="compact && !editing"
    type="button"
    class="comment-preview"
    :class="{ filled: comment.trim() }"
    :disabled="disabled"
    :aria-label="[label, comment.trim() || placeholder].filter(Boolean).join(', ')"
    @click="startEditing"
  >
    <el-icon aria-hidden="true"><ChatLineSquare v-if="comment.trim()" /><Plus v-else /></el-icon>
    <span>{{ comment.trim() || placeholder }}</span>
    <el-icon v-if="comment.trim()" aria-hidden="true"><EditPen /></el-icon>
  </button>
  <label v-else class="sale-comment" :class="{ compact, filled: comment.trim() }">
    <el-icon aria-hidden="true"><ChatLineSquare /></el-icon>
    <el-input
      ref="input"
      v-model="comment"
      type="textarea"
      :autosize="{ minRows: 1, maxRows: compact ? 6 : 4 }"
      resize="none"
      :maxlength="compact ? 256 : undefined"
      :placeholder="placeholder"
      :aria-label="label || placeholder"
      @focus="onFocus"
      @blur="editing = false"
      @keydown="onKeydown"
    />
  </label>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useFormDisabled, type InputInstance } from 'element-plus'
import { ChatLineSquare, EditPen, Plus } from '@element-plus/icons-vue'

defineProps<{ placeholder: string; label?: string; compact?: boolean }>()
const comment = defineModel<string>({ required: true })
const disabled = useFormDisabled()
const editing = ref(false)
const input = ref<InputInstance>()
let original = ''

async function startEditing() {
  editing.value = true
  await nextTick()
  input.value?.focus()
}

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
.compact, .comment-preview {
  display: flex;
  gap: 5px;
  margin-top: 4px;
  padding: 3px 7px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 20px;
}
.comment-preview {
  width: fit-content;
  max-width: 100%;
  text-align: left;
  align-items: flex-start;
  font-weight: 600;
  color: var(--app-primary);
  background: var(--app-primary-soft);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 32%, transparent);
  cursor: pointer;
}
.comment-preview.filled {
  color: #a16207;
  background: #fffbeb;
  font-weight: 400;
}
.comment-preview.filled span {
  color: var(--app-text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.comment-preview:hover:not(:disabled), .comment-preview:focus-visible {
  box-shadow: inset 0 0 0 1px currentColor;
}
.comment-preview:disabled { cursor: default; }
.comment-preview .el-icon { font-size: 14px; }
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
.compact:focus-within { outline-offset: -1px; background: var(--app-surface); }
</style>
