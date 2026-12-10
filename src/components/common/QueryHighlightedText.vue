<template>
  <span v-if="segments.length"><template v-for="(segment, index) in segments" :key="index"><mark v-if="segment.highlighted" class="query-highlight">{{ segment.text }}</mark><template v-else>{{ segment.text }}</template></template></span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { queryPreviewSegments, queryTextSegments } from '@/utils/queryHighlights'

const props = defineProps<{ text: string; query?: string; sku?: boolean; preview?: boolean; matchOnly?: boolean }>()
const segments = computed(() => {
  const segments = props.preview
    ? queryPreviewSegments(props.text, props.query, props.sku)
    : queryTextSegments(props.text, props.query, props.sku)
  if (props.matchOnly && !segments?.some(segment => segment.highlighted)) return []
  return segments ?? [{ text: props.text, highlighted: false }]
})
</script>

<style scoped>
.query-highlight { border-radius: 2px; padding: 0 1px; background: #fde047; color: #422006; font: inherit; font-weight: 700; }
</style>
