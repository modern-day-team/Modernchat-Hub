<script setup lang="ts">
/**
 * 远程管理概览统计：8 块小统计卡（复用 .mc-stat），窄屏两列。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { TargetAdminStats } from '@/types'
import { uptimeText } from './admin-meta'

const props = defineProps<{
  stats: TargetAdminStats | null
  loading?: boolean
}>()

const { t } = useI18n()

const tiles = computed(() => [
  { key: 'total', label: t('adm.total'), value: props.stats?.usersTotal },
  { key: 'today', label: t('adm.today'), value: props.stats?.usersToday },
  { key: 'banned', label: t('adm.bannedTile'), value: props.stats?.usersBanned },
  { key: 'admins', label: t('adm.admins'), value: props.stats?.usersAdmins },
  { key: 'convs', label: t('adm.convs'), value: props.stats?.conversations },
  { key: 'msgs', label: t('adm.msgs'), value: props.stats?.messagesTotal },
  { key: 'online', label: t('adm.online'), value: props.stats?.online },
  { key: 'uptime', label: t('adm.uptime'), value: uptimeText(props.stats?.uptimeSeconds) },
])
</script>

<template>
  <div class="adm-stats" :aria-busy="loading || undefined">
    <div v-for="tile in tiles" :key="tile.key" class="mc-stat adm-stats__tile">
      <div class="adm-stats__value">{{ tile.value ?? '—' }}</div>
      <div class="adm-stats__label">{{ tile.label }}</div>
    </div>
  </div>
</template>

<style scoped>
.adm-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mc-sp-2);
}

@media (min-width: 640px) {
  .adm-stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* 面板里的统计卡比页面级轻一档：字号降一级、内边距收紧 */
.adm-stats__tile {
  padding: var(--mc-sp-3);
  gap: 0;
}

.adm-stats__value {
  font-size: var(--mc-fs-title);
  font-weight: 600;
  line-height: var(--mc-lh-tight);
  font-variant-numeric: tabular-nums;
  color: var(--td-text-color-primary);
  overflow-wrap: anywhere;
}

.adm-stats__label {
  margin-top: var(--mc-sp-1);
  font-size: var(--mc-fs-caption);
  line-height: var(--mc-lh-snug);
  color: var(--td-text-color-secondary);
}
</style>