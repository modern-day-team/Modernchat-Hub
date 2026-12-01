<script setup lang="ts">
/**
 * 全局确认弹窗挂载点（App.vue 挂一次）：渲染 feedback.ts 的 mcDialog 状态。
 * 行为对齐 TDesign DialogPlugin：确认后由调用点自行 destroy；取消触发
 * onCancel → onClose；ESC / 遮罩只触发 onClose。焦点进卡片、ESC 可退出。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useAppI18n } from '@/i18n'

import UiButton from './UiButton.vue'
import { dialogInternals, mcDialog } from './feedback'
import {
  acquireOverlayLayer,
  isTopOverlay,
  overlayBaseZ,
  overlayCeilingZ,
  overlaySlotValue,
  overlayZIndex,
  registerOverlay,
  releaseOverlayLayer,
  unregisterOverlay,
} from '@/composables/useOverlay'

const { t } = useAppI18n()
const cardRef = ref<HTMLElement | null>(null)
/** 本层在浮层栈里的位置：确认框可能叠在 UiDialog 之上，只有最上层响应 Esc */
let overlayToken: symbol | null = null
/**
 * 打开序号：与它下面的弹窗共用基准层，靠它做到「后开的一层在上」。
 * 风险操作的确认框正是打开在表单弹窗之上，同层会互相盖住。
 */
const slot = ref<number | null>(null)
/** 关闭动画期间遮罩立即隐藏：确认框关掉后下面那一层马上可操作（纯渲染态，随 mcDialog.visible 推导） */
const leaving = computed(() => !mcDialog.visible)

/**
 * 基准层：--mc-z-modal-host（与 --mc-layer-dialog-host 同值），缺失时取
 * --mc-z-modal；天花板取 toast / tooltip 中较低者。
 */
function dialogHostBase(): number {
  return (
    Number.parseInt(getComputedStyle(document.documentElement).getPropertyValue('--mc-z-modal-host'), 10) ||
    overlayBaseZ()
  )
}

function onKeydown(e: KeyboardEvent) {
  if (!overlayToken || !isTopOverlay(overlayToken)) return
  if (e.key === 'Escape') dialogInternals.onDismiss()
}

/** 打开时登记本层（序号 + Esc 归属 + 焦点）；挂载即已打开时也要走一次 */
function onOpen() {
  const base = dialogHostBase()
  const ceiling = overlayCeilingZ()
  overlayToken = registerOverlay(() => overlayZIndex(base, slot.value ?? 0, ceiling))
  slot.value = acquireOverlayLayer(overlayToken)
  window.addEventListener('keydown', onKeydown)
  void nextTick(() => cardRef.value?.focus())
}

onMounted(() => {
  if (mcDialog.visible) onOpen()
})

watch(
  () => mcDialog.visible,
  (v) => {
    if (v) {
      onOpen()
    } else {
      // 关闭动画期间遮罩立即隐藏（leaving 由 visible 推导），同步出栈
      window.removeEventListener('keydown', onKeydown)
      if (overlayToken) {
        unregisterOverlay(overlayToken)
        releaseOverlayLayer(overlayToken)
        overlayToken = null
        slot.value = null
      }
    }
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (overlayToken) {
    unregisterOverlay(overlayToken)
    releaseOverlayLayer(overlayToken)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="mc-fb-dialog">
      <div
        v-if="mcDialog.visible"
        class="mc-fb-dialog__overlay"
        :class="{ 'is-leaving': leaving }"
        :style="{ '--mc-fb-dialog-slot': overlaySlotValue(slot) }"
        :data-slot="slot ?? 0"
        @click.self="dialogInternals.onDismiss()"
      >
        <div
          ref="cardRef"
          class="mc-fb-dialog__card"
          role="alertdialog"
          aria-modal="true"
          :aria-label="mcDialog.header"
          tabindex="-1"
        >
          <div class="mc-fb-dialog__title">{{ mcDialog.header }}</div>
          <div class="mc-fb-dialog__body">{{ mcDialog.body }}</div>
          <div class="mc-fb-dialog__foot">
            <UiButton v-if="mcDialog.cancelText" variant="outline" size="small" @click="dialogInternals.onCancelClick()">
              {{ mcDialog.cancelText }}
            </UiButton>
            <UiButton
              size="small"
              :theme="mcDialog.danger ? 'danger' : 'primary'"
              @click="dialogInternals.onConfirmClick()"
            >
              {{ mcDialog.confirmText || t('common.confirm') }}
            </UiButton>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mc-fb-dialog__overlay {
  position: fixed;
  inset: 0;
  /* 基准令牌 + 打开序号（模板写入 --mc-fb-dialog-slot） */
  z-index: calc(var(--mc-z-modal-host) + var(--mc-fb-dialog-slot, 0));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--mc-sp-6);
  background: var(--mc-overlay);
}

.mc-fb-dialog__card {
  width: min(var(--mc-container-narrow), 100%);
  max-height: calc(100vh - var(--mc-sp-16) - var(--mc-sp-8));
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  padding: var(--mc-sp-5);
  border-radius: var(--mc-radius-lg);
  background: var(--td-bg-color-container);
  border: 1px solid var(--mc-hairline);
  box-shadow: var(--mc-elev-3);
  /* tabindex="-1" 仅作编程聚焦容器，不参与 Tab 序，去默认轮廓 */
  outline: none;
}

.mc-fb-dialog__title {
  font-size: var(--mc-fs-body);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.mc-fb-dialog__body {
  font-size: var(--mc-fs-sm);
  line-height: 1.7;
  color: var(--td-text-color-secondary);
  /* 权限清单等 body 用 \n 分段（对齐原 TDesign 调用点的多行文案） */
  white-space: pre-line;
  word-break: break-word;
}

.mc-fb-dialog__foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
  margin-top: var(--mc-sp-1);
}

.mc-fb-dialog-enter-active,
.mc-fb-dialog-leave-active {
  transition: opacity var(--mc-dur-fast) var(--mc-ease-out);
}

/* 关闭动画期间遮罩立即隐藏：下面的弹窗马上可操作，不必等这 120ms */
.mc-fb-dialog__overlay.is-leaving {
  visibility: hidden;
}

.mc-fb-dialog-enter-from,
.mc-fb-dialog-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .mc-fb-dialog-enter-active,
  .mc-fb-dialog-leave-active {
    transition: none;
  }
}
</style>
