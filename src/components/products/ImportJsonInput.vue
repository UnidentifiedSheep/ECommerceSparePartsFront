<template>
  <div class="import-input">
    <el-input
      ref="input"
      v-model="raw"
      type="textarea"
      :rows="4"
      :disabled="busy"
      :aria-label="t('products.groupImport.jsonLabel')"
      :placeholder="t('products.groupImport.pasteHint')"
      spellcheck="false"
      @paste="onPaste"
      @keydown.ctrl.enter.prevent="emit('check')"
    />
    <div class="input-actions">
      <el-button :icon="DocumentCopy" :disabled="busy" @click="pasteClipboard">
        {{ t('products.groupImport.paste') }}
      </el-button>
      <el-button v-if="raw.trim() || busy" type="primary" :loading="busy" @click="emit('check')">
        {{ t('products.groupImport.check') }}
      </el-button>
    </div>
    <p v-if="clipboardFailed" role="status">{{ t('products.groupImport.manualPaste') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { DocumentCopy } from '@element-plus/icons-vue'
import type { InputInstance } from 'element-plus'
import { useI18n } from '@/i18n'

const props = defineProps<{ busy: boolean }>()
const raw = defineModel<string>({ required: true })
const emit = defineEmits<{ check: [] }>()
const { t } = useI18n()
const input = ref<InputInstance>()
const clipboardFailed = ref(false)

onMounted(() => input.value?.focus())

function onPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain')
  const field = event.target as HTMLTextAreaElement
  if (!text || props.busy || field.selectionEnd - field.selectionStart !== field.value.length) return
  event.preventDefault()
  raw.value = text
  emit('check')
}

async function pasteClipboard() {
  const before = raw.value
  try {
    const text = await navigator.clipboard.readText()
    if (!input.value || props.busy || raw.value !== before) return
    if (text.trim()) {
      raw.value = text
      emit('check')
      return
    }
  } catch {
    // Browsers may only allow a native paste gesture.
  }
  clipboardFailed.value = true
  input.value?.focus()
}
</script>

<style scoped>
.import-input { display: grid; gap: 12px; }
.input-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.input-actions .el-button { margin: 0; }
.import-input p { margin: 0; color: var(--app-text-muted); }
</style>
