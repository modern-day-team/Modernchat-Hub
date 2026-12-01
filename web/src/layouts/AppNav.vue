<script setup lang="ts">
/**
 * 面板导航：概览 / 服务管理。计数读 instances store（页面加载后侧栏自动同步），
 * 不再为侧栏计数单独发一次全量请求。
 * <768 时横排在顶部；≥768 起由 DashboardLayout 摆进左侧竖栏。
 */
import { useI18n } from 'vue-i18n'

import { useInstancesStore } from '@/stores/instances'

const { t } = useI18n()
const instances = useInstancesStore()
</script>

<template>
  <nav class="app-nav" :aria-label="t('nav.workspace')">
    <RouterLink to="/" class="app-nav__item" :exact-active-class="'app-nav__item--active'">
      <i class="i-lucide-layout-dashboard app-nav__icon" aria-hidden="true" />
      <span class="app-nav__label">{{ t('nav.overview') }}</span>
    </RouterLink>
    <RouterLink to="/services" class="app-nav__item" :active-class="'app-nav__item--active'">
      <i class="i-lucide-server app-nav__icon" aria-hidden="true" />
      <span class="app-nav__label">{{ t('nav.services') }}</span>
      <span class="app-nav__count" :aria-label="t('adm.totalN', { n: instances.list.length })">
        {{ instances.list.length }}
      </span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.app-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mc-sp-1);
  min-width: 0;
}

.app-nav__item {
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  padding: 0 var(--mc-sp-3);
  border-radius: var(--mc-radius-md);
  font-size: var(--mc-fs-body);
  line-height: var(--mc-lh-snug);
  color: var(--td-text-color-secondary);
  transition:
    background-color var(--mc-dur-instant) var(--mc-ease-out),
    color var(--mc-dur-instant) var(--mc-ease-out);
}

.app-nav__item:hover {
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-primary);
}

.app-nav__item:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: 1px;
}

/* 选中态：品牌浅底 + 品牌字重（层次来自前景色，不再加阴影点） */
.app-nav__item--active,
.app-nav__item--active:hover {
  background: var(--td-brand-color-light);
  color: var(--td-brand-color);
  font-weight: 600;
}

.app-nav__icon {
  font-size: var(--mc-fs-title);
  flex-shrink: 0;
}

.app-nav__label {
  flex: 1;
  min-width: 0;
}

.app-nav__count {
  min-width: var(--mc-sp-5);
  padding: 0 var(--mc-sp-1);
  border-radius: var(--mc-radius-pill);
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-caption);
  line-height: var(--mc-lh-normal);
  text-align: center;
}
</style>