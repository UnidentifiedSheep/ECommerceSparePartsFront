<template>
  <div ref="root" class="history">
    <article v-for="group in groups" :key="group.id">
      <header><strong>{{ group.actor?.userName ?? t('orders.system') }}</strong>
        <time>{{ new Date(group.occurredAt).toLocaleString(locale) }}</time>
      </header>
      <section v-for="entry in group.entries" :key="entry.id">
        <slot :entry="entry" />
        <p v-for="(reason, index) in entry.reasons" :key="reason.key + index" class="reason">{{ reason.text || reason.key }}</p>
      </section>
    </article>
    <el-skeleton v-if="busy" :rows="2" animated />
    <DataLoadError v-else-if="error" :error="error" @retry="more" />
    <el-empty v-else-if="!groups.length && done" :description="t('orders.noHistory')" :image-size="64" />
    <div ref="end" class="end" />
  </div>
</template>

<script setup lang="ts" generic="T extends { id: string; occurredAt: string; actor: { userName: string } | null; entries: { id: string; reasons: { key: string; text: string }[] }[] }">
import { nextTick, ref, shallowRef } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useI18n } from '@/i18n'
import DataLoadError from './DataLoadError.vue'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

const props = defineProps<{ load: (page: number, size: number) => Promise<T[]> }>()
defineSlots<{ default(props: { entry: T['entries'][number] }): unknown }>()
const { t, locale } = useI18n()
const root = ref<HTMLElement>()
const end = ref<HTMLElement>()
const groups = shallowRef<T[]>([])
const error = ref<DataLoadErrorKind>()
const busy = ref(false)
const done = ref(false)
const size = 15
let page = 0
async function more() {
  if (busy.value || done.value) return
  busy.value = true
  error.value = undefined
  try {
    const batch = await props.load(page, size)
    const seen = new Set(groups.value.map(group => group.id))
    const fresh = batch.filter(group => !seen.has(group.id))
    groups.value = [...groups.value, ...fresh]
    done.value = batch.length < size || !fresh.length
    page++
  } catch (cause) { error.value = classifyDataLoadError(cause) }
  finally { busy.value = false }
  await nextTick()
  if (!error.value && root.value && root.value.scrollHeight <= root.value.clientHeight) void more()
}
useIntersectionObserver(end, ([entry]) => {
  if (entry?.isIntersecting && !error.value) void more()
}, { root })
</script>

<style scoped>
.history { min-height: 0; overflow: auto; padding: 0 12px; }
article { padding: 14px 0; border-bottom: 1px solid var(--app-border); }
header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
time { color: var(--app-text-muted); font-size: 13px; }
section { margin-top: 12px; padding-left: 12px; border-left: 2px solid var(--app-border); overflow-wrap: anywhere; }
.reason { margin: 4px 0 0; color: var(--app-text); white-space: pre-wrap; }
.end { height: 1px; }
</style>
