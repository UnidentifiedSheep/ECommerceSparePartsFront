<template>
  <el-select v-model="key" :loading="directory.loading" :disabled="disabled || !directory.allowed"
    :placeholder="directory.allowed ? t('market.source') : t('common.loadError.forbiddenTitle')"
    :clearable="clearable" filterable @visible-change="retry">
    <el-option v-for="source in sources" :key="source.key" :value="source.key" :label="source.name">
      {{ source.name }} <small v-if="roles.length !== 1">{{ source.roles.map(r => r.name).join(' · ') }}</small>
    </el-option>
    <template v-if="directory.failed" #empty>
      <el-button text @click="directory.load()">{{ t('common.loadError.retry') }}</el-button>
    </template>
  </el-select>
</template>
<script setup lang="ts">
import { useI18n } from '@/i18n'
import { useMarketSources } from '@/composables/useMarketSources'
import type { MarketSourceRole } from '@/models/marketSource'

const props = withDefaults(defineProps<{ roles?: MarketSourceRole[]; disabled?: boolean; clearable?: boolean }>(), {
  roles: () => [],
})
const key = defineModel<string>()
const { t } = useI18n()
const { directory, sources } = useMarketSources(props.roles)
function retry(open: boolean) {
  if (open && directory.failed) void directory.load()
}
</script>
<style scoped>
small { margin-left: 6px; color: var(--app-text-muted); }
</style>
