<script setup lang="ts">
/**
 * 卡片网格的就近状态区：加载 / 错误（可重试）/ 空（带主操作 CTA）三态，外加卡片网格本身。
 * 服务管理页与概览页「最近探测」共用，避免各写一套空态。
 */
import UiButton from '@/components/ui/UiButton.vue'

defineProps<{
  /** 首次加载中（已有数据时不遮挡列表） */
  loading: boolean
  /** 页面级错误文案（非空即错误态） */
  error?: string
  /** 当前是否有数据 */
  hasItems: boolean
  /** 空态标题 */
  emptyTitle: string
  /** 空态说明 */
  emptyHint?: string
  /** 空态主操作按钮文案（不传则不渲染按钮） */
  emptyAction?: string
  loadingText: string
  retryText: string
}>()

const emit = defineEmits<{ retry: []; create: [] }>()
</script>

<template>
  <div v-if="error" class="svc-state mc-panel" role="alert">
    <p class="svc-state__title">{{ error }}</p>
    <UiButton variant="outline" size="large" @click="emit('retry')">{{ retryText }}</UiButton>
  </div>

  <div v-else-if="loading && !hasItems" class="svc-state mc-panel" aria-busy="true" aria-live="polite">
    <span class="svc-state__spinner" aria-hidden="true" />
    <p class="svc-state__muted">{{ loadingText }}</p>
  </div>

  <div v-else-if="!hasItems" class="svc-state mc-panel">
    <span class="svc-state__icon" aria-hidden="true">
      <i class="i-lucide-plus" />
    </span>
    <h2 class="svc-state__title">{{ emptyTitle }}</h2>
    <p v-if="emptyHint" class="svc-state__muted">{{ emptyHint }}</p>
    <UiButton v-if="emptyAction" theme="primary" size="large" @click="emit('create')">{{ emptyAction }}</UiButton>
  </div>

  <div v-else class="svc-grid">
    <slot />
  </div>
</template>

<style scoped>
/* 三态面板：与卡片同宽 × 占满整行（grid 内 grid-column: 1/-1 由页面套栅格决定） */
.svc-state {
  min-height: var(--mc-container-narrow);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-6);
  text-align: center;
}

.svc-state__title {
  margin: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.svc-state__muted {
  margin: 0;
  max-width: var(--mc-container-narrow);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.svc-state__icon {
  width: var(--mc-sp-12);
  height: var(--mc-sp-12);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mc-radius-lg);
  background: var(--mc-brand-soft);
  color: var(--td-brand-color);
  font-size: var(--mc-fs-heading);
}

.svc-state__spinner {
  width: var(--mc-sp-4);
  height: var(--mc-sp-4);
  border-radius: 50%;
  border: 2px solid var(--mc-hairline);
  border-top-color: var(--td-brand-color);
  animation: svc-spin 700ms linear infinite;
}

@keyframes svc-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .svc-state__spinner {
    animation: none;
  }
}

</style>
<!-- 非 scoped：网格类同时被概览「最近探测」使用（<480 单列 / ≥480 两列 / ≥1024 三列） -->
<style>
.svc-grid,
.svc-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--mc-gutter-y) var(--mc-gutter);
  min-width: 0;
}

@media (min-width: 480px) {
  .svc-grid,
  .svc-cols {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1024px) {
  .svc-grid,
  .svc-cols {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>