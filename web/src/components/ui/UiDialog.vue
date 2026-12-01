<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useAppI18n } from '@/i18n'

import UiButton from './UiButton.vue'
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
 * 模态对话框（UnoCSS 实现，替代 TDesign Dialog）。
 *
 * - `v-model:visible`、`header`、`width`、`footer`
 * - 按钮 API 对齐基准：`confirm-btn`（{ content, theme }）/ `confirm-btn-loading` / `cancel-btn`
 * - 关闭途径：右上角 ×、点遮罩、Esc；关闭后把焦点还给打开前的元素
 *
 * 职责边界（设计准则「危险动作唯一出口」）：**UiDialog 只承载表单**；
 * 删除 / 踢下线 / 重置密码 / 全局下架等确认一律走 DialogPlugin.confirm（feedback.ts）。
 */
const props = withDefaults(
  defineProps<{
    visible?: boolean
    header?: string
    width?: string | number
    /** false 时不渲染底部按钮区（纯展示 / 自定义页脚的弹窗） */
    footer?: boolean
    /** 确认按钮（文案 + 主题；不传文案时取 common.confirm） */
    confirmBtn?: { content?: string; theme?: 'primary' | 'danger' | 'default' }
    confirmBtnLoading?: boolean
    cancelBtn?: string
  }>(),
  { footer: true, width: 480, confirmBtnLoading: false },
)

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: []
  close: []
}>()

const { t } = useAppI18n()
const panelEl = ref<HTMLElement | null>(null)
let restoreFocus: HTMLElement | null = null

const widthStyle = computed(() => (typeof props.width === 'number' ? `${props.width}px` : props.width))

const confirmTheme = computed<'primary' | 'danger' | 'default'>(() => props.confirmBtn?.theme ?? 'primary')
const confirmText = computed(() => props.confirmBtn?.content || t('common.confirm'))
const cancelText = computed(() => props.cancelBtn || t('common.cancel'))

function close() {
  emit('update:visible', false)
  emit('close')
}

function onConfirm() {
  if (props.confirmBtnLoading) return
  emit('confirm')
}

let scrollLocked = false
let overlayToken: symbol | null = null
/**
 * 打开序号（useOverlay.acquireOverlayLayer）：决定本层压在哪一层之上，
 * 同层的两个弹窗也能做到「后开的一层在上」。打开期间保持不变，关闭时立即回收。
 */
const slot = ref<number | null>(null)
/** 正在走关闭动画：遮罩立即隐藏，背景交还下面那一层（纯渲染态，随 visible 推导） */
const leaving = computed(() => !props.visible)

function onKeydown(e: KeyboardEvent) {
  if (!props.visible || !overlayToken) return
  // 被上层的确认框 / 子弹窗盖住时，Esc 归上层（否则一次 Esc 会把整摞弹窗一起关掉）
  if (!isTopOverlay(overlayToken)) return
  if (e.key === 'Escape') {
    close()
    return
  }
  // Tab 环在弹窗内：否则键盘用户会 Tab 到背景页的按钮上
  handleTabKey(e, panelEl.value)
}

watch(
  () => props.visible,
  async (v) => {
    if (v) {
      restoreFocus = document.activeElement as HTMLElement | null
      if (!overlayToken) {
        // 打开时读一次令牌：基准层 --mc-z-modal（与 --mc-layer-dialog 同值），
        // 天花板取 toast / tooltip 中较低者
        const base = overlayBaseZ()
        const ceiling = overlayCeilingZ()
        overlayToken = registerOverlay(() => overlayZIndex(base, slot.value ?? 0, ceiling))
        // 打开序号决定本层压在哪一层之上：后开的一层永远在上
        slot.value = acquireOverlayLayer(overlayToken)
      }
      if (!scrollLocked) {
        lockBodyScroll()
        scrollLocked = true
      }
      await nextTick()
      panelEl.value?.focus()
    } else {
      // 关闭动画期间遮罩立即隐藏（leaving 由 visible 推导），且同步出栈：
      // 下面那一层马上成为可用遮挡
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
    <Transition name="ui-dlg">
      <div
        v-if="visible"
        class="ui-dialog__mask"
        :class="{ 'is-leaving': leaving }"
        :style="{ '--ui-dialog-slot': overlaySlotValue(slot) }"
        :data-slot="slot ?? 0"
        @click.self="close"
      >
        <div
          ref="panelEl"
          class="ui-dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :style="{ width: widthStyle }"
        >
          <header v-if="header" class="ui-dialog__head">
            <span class="ui-dialog__title">{{ header }}</span>
            <button
              type="button"
              class="ui-dialog__close"
              :aria-label="t('common.close')"
              @click="close"
            >
              ×
            </button>
          </header>

          <div class="ui-dialog__body">
            <slot />
          </div>

          <footer v-if="footer" class="ui-dialog__foot">
            <UiButton variant="outline" @click="close">
              {{ cancelText }}
            </UiButton>
            <UiButton :theme="confirmTheme" :loading="confirmBtnLoading" @click="onConfirm">
              {{ confirmText }}
            </UiButton>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ui-dialog__mask {
  position: fixed;
  inset: 0;
  /* 基准令牌 + 打开序号（模板 :style 写入 --ui-dialog-slot）。
     只写 var(--mc-z-modal) 时所有弹窗同层，「后开的一层在上」落空；
     UiPopup.layering.test.ts 对这一段源码做精确断言。 */
  z-index: calc(var(--mc-z-modal) + var(--ui-dialog-slot, 0));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--mc-sp-6);
  background: var(--mc-overlay);
}

.ui-dialog {
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: calc(100vh - 48px);
  border-radius: var(--mc-radius-lg);
  background: var(--mc-material);
  backdrop-filter: var(--mc-blur);
  box-shadow: var(--mc-elev-3);
  /* tabindex="-1" 仅作编程聚焦容器，不参与 Tab 序，去默认轮廓 */
  outline: none;
}

.ui-dialog__head {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  padding: var(--mc-sp-4) var(--mc-sp-4) var(--mc-sp-2);
}

.ui-dialog__title {
  flex: 1;
  min-width: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.ui-dialog__close {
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

.ui-dialog__close:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: -2px;
}

.ui-dialog__close:hover {
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-primary);
}

.ui-dialog__body {
  padding: var(--mc-sp-2) var(--mc-sp-4) var(--mc-sp-1);
  overflow: auto;
  color: var(--td-text-color-primary);
  font-size: var(--mc-fs-body);
}

.ui-dialog__foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
  padding: var(--mc-sp-4);
}

/* 遮罩只有一个 opacity 过渡：-active 与 -from 写在同一拍里无法产生过渡，
   入场必须从 0 渐变到 1，否则新遮罩「啪」地跳出来，看起来像卡顿了一下 */
.ui-dlg-enter-active,
.ui-dlg-leave-active {
  transition: opacity var(--mc-dur-instant) var(--mc-ease-in-out);
}

/* 关闭动画期间立即交还遮挡：后开的一层若在这段动画里打开，
   它能马上被看见、被点到，不必等下面那层淡出 */
.ui-dialog__mask.is-leaving {
  visibility: hidden;
}

.ui-dlg-enter-active .ui-dialog,
.ui-dlg-leave-active .ui-dialog {
  transition: transform var(--mc-dur-instant) var(--mc-ease-in-out);
}

.ui-dlg-enter-from,
.ui-dlg-leave-to {
  opacity: 0;
}

.ui-dlg-enter-from .ui-dialog,
.ui-dlg-leave-to .ui-dialog {
  transform: scale(0.96) translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .ui-dlg-enter-active,
  .ui-dlg-leave-active,
  .ui-dlg-enter-active .ui-dialog,
  .ui-dlg-leave-active .ui-dialog {
    transition: none;
  }
}
</style>
