<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import UiButton from './UiButton.vue'

/**
 * 模态对话框（UnoCSS 实现，与项目组基准 Modernchat-new/web 的 UiDialog 视觉与行为对齐）。
 *
 * - `v-model:visible`、`header`、`width`、`footer`
 * - 兼容两套 props：基准 API `confirm-btn`（对象）/ `confirm-btn-loading` / `cancel-btn`（字符串），
 *   以及本仓库历史 API `confirm-theme` / `confirm-text` / `confirm-loading` / `cancel-text`（扁平 props，
 *   保留以不动既有调用点；新代码用基准 API）。
 * - 关闭途径：右上角 ×、点遮罩、Esc；关闭后把焦点还给打开前的元素
 * - Tab 焦点环在弹窗内；body 滚动锁可嵌套；遮罩与面板走 Transition（reduced-motion 下停用）
 */
const props = withDefaults(
  defineProps<{
    visible?: boolean
    header?: string
    width?: string | number
    /** false 时不渲染底部按钮区（纯展示型弹窗） */
    footer?: boolean
    /** 基准 API：确认按钮（文案 + 主题） */
    confirmBtn?: { content?: string; theme?: 'primary' | 'danger' | 'default' }
    confirmBtnLoading?: boolean
    cancelBtn?: string
    /** 历史 API（扁平 props）：与上面的基准 props 二选一，基准优先 */
    confirmTheme?: 'primary' | 'danger'
    confirmText?: string
    confirmLoading?: boolean
    cancelText?: string
  }>(),
  {
    footer: true,
    width: 480,
    confirmBtnLoading: false,
    confirmTheme: 'primary',
    confirmText: '',
    confirmLoading: false,
    cancelText: '',
  },
)

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: []
  close: []
}>()

const panelEl = ref<HTMLElement | null>(null)
let restoreFocus: HTMLElement | null = null

const widthStyle = computed(() =>
  typeof props.width === 'number' ? `${props.width}px` : props.width,
)

// 基准 props 优先；未给时用历史 props 兜底，再缺省回退 i18n
const confirmTheme = computed<'primary' | 'danger' | 'default'>(() => {
  if (props.confirmBtn?.theme) return props.confirmBtn.theme
  if (props.confirmTheme) return props.confirmTheme
  return 'primary'
})
const confirmText = computed(
  () => props.confirmBtn?.content ?? props.confirmText ?? t('common.confirm'),
)
const cancelText = computed(() => props.cancelBtn ?? props.cancelText ?? t('common.cancel'))
const confirmLoading = computed(() => props.confirmBtnLoading || props.confirmLoading)

// 极简 i18n：优先用全局注入的 $t（vue-i18n），没有则回退内置中文
function t(key: string): string {
  const i18n = (globalThis as unknown as { __mcI18n?: { t: (k: string) => string } }).__mcI18n
  return i18n?.t(key) ?? ({ 'common.confirm': '确认', 'common.cancel': '取消' } as Record<string, string>)[key] ?? key
}

function close() {
  emit('update:visible', false)
  emit('close')
}

function onConfirm() {
  if (confirmLoading.value) return
  emit('confirm')
}

let scrollLocked = false

function onKeydown(e: KeyboardEvent) {
  if (!props.visible) return
  if (e.key === 'Escape') {
    close()
    return
  }
  // Tab 环在弹窗内：否则键盘用户会 Tab 到背景页的按钮上
  handleTabKey(e, panelEl.value)
}

/** 极简 Tab 环（与基准 composables/useOverlay.ts 同语义） */
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function handleTabKey(e: KeyboardEvent, container: HTMLElement | null): boolean {
  if (e.key !== 'Tab' || !container) return false
  const list = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  )
  if (!list.length) {
    e.preventDefault()
    container.focus()
    return true
  }
  const first = list[0]!
  const last = list[list.length - 1]!
  const active = document.activeElement as HTMLElement | null
  if (e.shiftKey && (active === first || !container.contains(active))) {
    e.preventDefault()
    last.focus()
    return true
  }
  if (!e.shiftKey && (active === last || !container.contains(active))) {
    e.preventDefault()
    first.focus()
    return true
  }
  return false
}

watch(
  () => props.visible,
  async (v) => {
    if (v) {
      restoreFocus = document.activeElement as HTMLElement | null
      if (!scrollLocked) {
        scrollLocked = true
        document.body.style.overflow = 'hidden'
      }
      await nextTick()
      panelEl.value?.focus()
    } else {
      if (scrollLocked) {
        scrollLocked = false
        document.body.style.overflow = ''
      }
      restoreFocus?.focus?.()
      restoreFocus = null
    }
  },
)

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  if (scrollLocked) {
    scrollLocked = false
    document.body.style.overflow = ''
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="ui-dlg">
      <div v-if="visible" class="ui-dialog__mask" @click.self="close">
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
              :aria-label="t('common.confirm') === '确认' ? '关闭' : 'Close'"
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
            <UiButton :theme="confirmTheme" :loading="confirmLoading" @click="onConfirm">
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
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--mc-overlay);
}

.ui-dialog {
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: calc(100vh - 48px);
  border-radius: 12px;
  background: var(--mc-material);
  backdrop-filter: var(--mc-blur);
  box-shadow: var(--mc-elev-3);
  /* tabindex="-1" 仅作编程聚焦容器，不参与 Tab 序，去默认轮廓 */
  outline: none;
}

.ui-dialog__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 18px 8px;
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
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--mc-radius-sm);
  background: transparent;
  color: var(--td-text-color-placeholder);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.ui-dialog__close:hover {
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-primary);
}

.ui-dialog__body {
  padding: 8px 18px 4px;
  overflow: auto;
  color: var(--td-text-color-primary);
  font-size: 14px;
}

.ui-dialog__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 18px 16px;
}

.ui-dlg-enter-active,
.ui-dlg-leave-active {
  transition: opacity var(--mc-dur-instant) var(--mc-ease-in-out);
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
