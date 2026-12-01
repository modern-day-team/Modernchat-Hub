<script lang="ts">
/**
 * 抽屉的两种宽度档（语义令牌）：默认 420px，宽档 560px。
 * number 传参保留给需要精确值的调用方（如根据内容测算），
 * 令牌走 props 默认值之外的两档字符串，不把 px 散落到样式表里。
 */
export type UiDrawerSize = 'default' | 'wide' | number
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

import { useAppI18n } from '@/i18n'
import {
  acquireOverlayLayer,
  handleTabKey,
  isTopOverlay,
  lockBodyScroll,
  overlayBaseZ,
  overlayCeilingZ,
  overlaySlotValue,
  overlayZIndex,
  registerOverlay,
  releaseOverlayLayer,
  unregisterOverlay,
  unlockBodyScroll,
} from '@/composables/useOverlay'

/**
 * 右侧抽屉（UnoCSS 实现，替代 TDesign Drawer）。
 * 关闭途径：右上角 ×、点遮罩、Esc。
 *
 * 与 UiDialog 同口径：关闭按钮 44×44 热区 + 可见焦点环；头/体间距与内边距走 --mc-sp-*；
 * 标题同时作为对话框可访问名（aria-labelledby），打开时焦点落在面板上，Tab 环限制在抽屉内。
 */
const props = withDefaults(
  defineProps<{
    visible?: boolean
    header?: string
    /** 宽度：'default'（420）/ 'wide'（560）；数字按 px 处理 */
    size?: UiDrawerSize
  }>(),
  { size: 'default' },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()
const { t } = useAppI18n()
const titleId = `ui-drawer${useId()}`

const widthStyle = computed(() => {
  if (typeof props.size === 'number') return `${props.size}px`
  return props.size === 'wide' ? 'min(var(--ui-drawer-wide), 100vw)' : 'min(var(--ui-drawer-default), 100vw)'
})

function close() {
  emit('update:visible', false)
}

const panelEl = ref<HTMLElement | null>(null)
let restoreFocus: HTMLElement | null = null
let scrollLocked = false
let overlayToken: symbol | null = null
/** 打开序号：抽屉与 UiDialog 共用基准层，靠它决定「后开的一层在上」（同 UiDialog） */
const slot = ref<number | null>(null)
/** 关闭动画期间遮罩立即隐藏，交还背景（纯渲染态，随 visible 推导） */
const leaving = computed(() => !props.visible)

watch(
  () => props.visible,
  async (v) => {
    if (v) {
      restoreFocus = document.activeElement as HTMLElement | null
      if (!overlayToken) {
        // 抽屉与 UiDialog 共用 --mc-z-modal 基准层；天花板取 toast / tooltip 中较低者
        const base = overlayBaseZ()
        const ceiling = overlayCeilingZ()
        overlayToken = registerOverlay(() => overlayZIndex(base, slot.value ?? 0, ceiling))
        slot.value = acquireOverlayLayer(overlayToken)
      }
      if (!scrollLocked) {
        lockBodyScroll()
        scrollLocked = true
      }
      await nextTick()
      panelEl.value?.focus()
    } else {
      if (overlayToken) {
        unregisterOverlay(overlayToken)
        releaseOverlayLayer(overlayToken)
        overlayToken = null
        slot.value = null
      }
      if (scrollLocked) {
        unlockBodyScroll()
        scrollLocked = false
      }
      restoreFocus?.focus?.()
      restoreFocus = null
    }
  },
)

function onKeydown(e: KeyboardEvent) {
  if (!props.visible || !overlayToken) return
  // 抽屉上再叠确认框时，Esc 归确认框，抽屉（及其中的内容）保持打开
  if (!isTopOverlay(overlayToken)) return
  if (e.key === 'Escape') {
    close()
    return
  }
  // Tab 环在抽屉内：否则焦点会走到背后页面的列表上，误触切换会话
  handleTabKey(e, panelEl.value)
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  if (overlayToken) {
    unregisterOverlay(overlayToken)
    releaseOverlayLayer(overlayToken)
    overlayToken = null
  }
  if (scrollLocked) {
    unlockBodyScroll()
    scrollLocked = false
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="ui-dw">
      <div
        v-if="visible"
        class="ui-drawer__mask"
        :class="{ 'is-leaving': leaving }"
        :style="{ '--ui-drawer-slot': overlaySlotValue(slot) }"
        :data-slot="slot ?? 0"
        @click.self="close"
      >
        <aside
          ref="panelEl"
          class="ui-drawer"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="header ? titleId : undefined"
          tabindex="-1"
          :style="{ width: widthStyle }"
        >
          <header class="ui-drawer__head">
            <span :id="titleId" class="ui-drawer__title">{{ header }}</span>
            <button
              type="button"
              class="ui-drawer__close"
              :aria-label="t('common.close')"
              :title="t('common.close')"
              @click="close"
            >
              ×
            </button>
          </header>
          <div class="ui-drawer__body">
            <slot />
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ui-drawer__mask {
  position: fixed;
  inset: 0;
  /* 基准令牌 + 打开序号（同 UiDialog；模板写入 --ui-drawer-slot） */
  z-index: calc(var(--mc-z-modal) + var(--ui-drawer-slot, 0));
  display: flex;
  justify-content: flex-end;
  background: var(--mc-overlay);
}

/* 宽度档（抽屉只支持这两档；壳里不带裸 px） */
.ui-drawer {
  --ui-drawer-default: calc(var(--mc-container-narrow) + var(--mc-sp-1)); /* 标准档：窄容器 + 1 格 */
  --ui-drawer-wide: calc(var(--mc-container-form) - var(--mc-sp-8)); /* 宽档：表单容器 − 2 格 */
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--mc-material);
  backdrop-filter: var(--mc-blur);
  box-shadow: var(--mc-elev-3);
}

.ui-drawer__head {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  /* 右侧留 4px：44px 的关闭热区自带内边距，视觉上与正文对齐 */
  padding: var(--mc-sp-3) var(--mc-sp-1) var(--mc-sp-3) var(--mc-sp-4);
  border-bottom: 1px solid var(--mc-hairline);
}

.ui-drawer__title {
  flex: 1;
  min-width: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.ui-drawer__close {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--mc-radius-sm);
  background: transparent;
  color: var(--td-text-color-placeholder);
  font-size: var(--mc-fs-title);
  line-height: 1;
  cursor: pointer;
}

.ui-drawer__close:hover {
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-primary);
}

.ui-drawer__close:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: -2px;
}

.ui-drawer__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 var(--mc-sp-4) var(--mc-sp-4);
}

.ui-dw-enter-active,
.ui-dw-leave-active {
  transition: opacity var(--mc-dur-base) var(--mc-ease-in-out);
}

.ui-dw-enter-active .ui-drawer,
.ui-dw-leave-active .ui-drawer {
  transition: transform var(--mc-dur-base) var(--mc-ease-out);
}

/* 关闭动画期间遮罩立即隐藏：抽屉上叠开的下一层不必等这段动画 */
.ui-drawer__mask.is-leaving {
  visibility: hidden;
}

.ui-dw-enter-from,
.ui-dw-leave-to {
  opacity: 0;
}

.ui-dw-enter-from .ui-drawer,
.ui-dw-leave-to .ui-drawer {
  transform: translateX(16px);
}

@media (prefers-reduced-motion: reduce) {
  .ui-dw-enter-active,
  .ui-dw-leave-active,
  .ui-dw-enter-active .ui-drawer,
  .ui-dw-leave-active .ui-drawer {
    transition: none;
  }
}
</style>
