<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import {
  acquireOverlayLayer,
  overlayZIndex,
  releaseOverlayLayer,
} from '@/composables/useOverlay'


/**
 * 浮层（UnoCSS 实现，替代 TDesign Popup）。
 *
 * - 受控：`v-model:visible`；非受控：不传 visible 时内部自己管理
 * - 定位：Teleport 到 body + fixed，按触发元素 rect 计算，自动做视口内翻转
 * - 关闭：点外部 / Esc / 滚动 / 窗口尺寸变化
 *
 * 模板里的 anchor 即触发元素本身：高级组件把 role=combobox 的 button 放进这里，
 * aria-label 就直接落在真控件上。
 */
const props = withDefaults(
  defineProps<{
    visible?: boolean
    /** 相对触发元素的位置 */
    placement?: 'right-top' | 'right-bottom' | 'bottom-right' | 'bottom-left' | 'top-right'
    minWidth?: number
    /** 面板的无障碍名称（菜单/资料卡等浮层应传入） */
    label?: string
    /** 打开时是否把焦点移进面板；自行管理焦点的高级组件（如 UiSelect）可关闭 */
    autoFocus?: boolean
    /** 触发元素是否补 aria-haspopup/aria-expanded；内部已提供完整 combobox 语义时可关闭 */
    anchorAria?: boolean
  }>(),
  // Boolean prop 未传时 Vue 默认会 cast 成 false；显式 default: undefined
  // 才能区分「非受控（不传 visible）」与「受控且当前关闭（visible=false）」。
  {
    visible: undefined,
    placement: 'bottom-right',
    minWidth: 0,
    label: undefined,
    autoFocus: true,
    anchorAria: true,
  },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

/**
 * 组件有两个根节点（触发元素 + Teleport 浮层），默认不会自动继承 attrs。
 * 手动把 attrs 绑到触发元素上，既消除 Vue 的 "Extraneous non-props attributes"
 * 警告，也让外部传入的 style（例如 UiSelect 的宽度）真正生效。
 */
defineOptions({ inheritAttrs: false })

const anchorEl = ref<HTMLElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const innerOpen = ref(false)
/** Esc 关闭时把焦点归还触发元素；其它关闭途径（点外部）不抢焦点 */
let restoreFocusOnClose = false

const open = computed(() => (props.visible === undefined ? innerOpen.value : props.visible))

const pos = ref({ left: 0, top: 0 })

/**
 * 面板层级 = --mc-z-float + 打开序号。
 *
 * 为什么要序号：下拉 / 气泡高于模态遮罩，但两个气泡叠在一起时（表单弹窗里的下拉
 * 再弹出确认框），后开的若还是基准值，就压不住先开的。反向约束同样要守：所有气泡
 * 都停在 toast / tooltip 之下，操作回执与悬停提示永远可见。
 */
const overlaySlot = ref<number | null>(null)
/** 关闭动画期间面板立即隐藏，不继续接住点击 / 遮挡下面那一层 */
const leaving = ref(false)
const panelZ = ref<number | null>(null)

function readZ(name: string, fallback: number): number {
  return Number.parseInt(getComputedStyle(document.documentElement).getPropertyValue(name), 10) || fallback
}

function setOpen(v: boolean) {
  innerOpen.value = v
  // 受控模式（传了 visible）下父组件才是真源：每次关闭（Esc / 点外部 / 滚动）
  // 都必须把落点回传。否则父组件仍认为 open=true，下一次点击 toggle 只是
  // 「宣告已打开」——浮层要么关不掉，要么再也打不开。
  emit('update:visible', v)
}

function toggle() {
  setOpen(!open.value)
}

function close() {
  if (open.value) setOpen(false)
}

// capture 阶段的 scroll 对任意后代滚动元素都会触发（不依赖 bubbles），
// 浮层自身内部滚动（如长选项下拉的内滚列表）不是关闭信号
function onDocScroll(e: Event) {
  if (panelEl.value?.contains(e.target as Node)) return
  close()
}

async function place() {
  await nextTick()
  const a = anchorEl.value?.getBoundingClientRect()
  if (!a) return
  const pw = panelEl.value?.offsetWidth ?? 0
  const ph = panelEl.value?.offsetHeight ?? 0
  const gap = 6
  const pad = 8
  let left = 0
  let top = 0

  switch (props.placement) {
    case 'right-top':
      left = a.right + gap
      top = a.top
      break
    case 'right-bottom':
      left = a.right + gap
      top = a.bottom - ph
      break
    case 'bottom-left':
      left = a.left
      top = a.bottom + gap
      break
    case 'top-right':
      left = a.right - pw
      top = a.top - ph - gap
      break
    default: // bottom-right
      left = a.right - pw
      top = a.bottom + gap
  }

  // 视口内翻转，避免被裁掉
  if (left + pw > window.innerWidth - pad) left = Math.max(pad, window.innerWidth - pw - pad)
  if (left < pad) left = pad
  if (top + ph > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - ph - pad)
  if (top < pad) top = pad

  pos.value = { left, top }
}

/**
 * 面板里的首个可聚焦元素。没有可聚焦内容时退化为面板自身
 * （面板 tabindex=-1），至少让键盘焦点离开文档流末尾的触发位置。
 */
function focusPanel() {
  const panel = panelEl.value
  if (!panel) return
  const first = panel.querySelector<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )
  ;(first ?? panel).focus()
}

/** 把焦点还给触发元素（UiButton 等实际可聚焦的节点在锚点内部） */
function focusAnchor() {
  const anchor = anchorEl.value
  if (!anchor) return
  const first = anchor.querySelector<HTMLElement>('button, [href], input, [tabindex]')
  ;(first ?? anchor).focus()
}

/** 本面板在浮层打开序号表里的位置（关闭 / 卸载时回收） */
let layerToken: symbol | null = null

function openEffect() {
  // 打开即定层（不受 flush 时机影响：层级与挂载先后无关，序号在打开这一刻分配）
  layerToken = layerToken ?? Symbol('ui-popup')
  overlaySlot.value = acquireOverlayLayer(layerToken)
  const ceiling = Math.min(readZ('--mc-z-notice', 2800), readZ('--mc-z-hint', 3200))
  panelZ.value = overlayZIndex(readZ('--mc-z-float', 3100), overlaySlot.value, ceiling)
  // 滚动/尺寸监听只在浮层打开期间挂载：关闭时不该为每个 UiPopup
  // 都留一对全局监听（页面上十几个气泡菜单，累积起来是真实开销）
  window.addEventListener('resize', close)
  window.addEventListener('scroll', onDocScroll, { capture: true, passive: true })
  void place().then(() => {
    if (open.value && props.autoFocus) focusPanel()
  })
}

/**
 * 打开 / 关闭的副作用。flush: 'sync' 让「关闭」那半段在同一拍内完成：
 * 如果延到微任务，用户在浮层刚关闭的瞬间按下 Esc（或另一个浮层的 Esc 同拍关闭），
 * 监听仍挂在 window 上、open 已为 false，却还会截停事件——外层弹窗收不到 Esc。
 * 「打开」那半段（measure / focus）要等 DOM，用 Promise 包住。
 *
 * immediate：挂载时若已是打开态（例如在弹窗里渲染时下拉默认展开、或父组件先渲染后
 * 传 visible），「打开」分支也必须执行——否则首帧缺层级、缺滚动关闭监听。
 */
watch(
  open,
  (v) => {
    if (v) {
      openEffect()
      return
    }
    leaving.value = true
    if (layerToken) {
      releaseOverlayLayer(layerToken)
      layerToken = null
      overlaySlot.value = null
    }
    window.removeEventListener('resize', close)
    window.removeEventListener('scroll', onDocScroll, true)
    // 只有键盘关闭（Esc）才归还焦点；点外部关闭时用户已把焦点移走，不能抢回来
    if (restoreFocusOnClose) {
      restoreFocusOnClose = false
      focusAnchor()
    }
  },
  { flush: 'sync', immediate: true },
)

function onDocPointerDown(e: MouseEvent) {
  if (!open.value) return
  const target = e.target as Node
  if (panelEl.value?.contains(target) || anchorEl.value?.contains(target)) return
  close()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    restoreFocusOnClose = true
    e.stopImmediatePropagation()
    close()
  }
}

function onWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    restoreFocusOnClose = true
    e.stopImmediatePropagation()
    close()
  }
}

onMounted(() => {
  // pointerdown 必须常驻：它负责判断「点击是否落在浮层外」
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onKeydown)
  // 两跳：document → window。浏览器里二者都处于冒泡阶段（window 在其后），
  // stopImmediatePropagation 只截停「同一个目标」上的剩余监听，截不断下一跳；
  // 后注册的浮层先响应，Esc 只交给最上层的浮层 / 确认框。
  window.addEventListener('keydown', onWindowKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('keydown', onWindowKeydown)
  window.removeEventListener('resize', close)
  window.removeEventListener('scroll', onDocScroll, true)
  if (layerToken) {
    releaseOverlayLayer(layerToken)
    layerToken = null
    overlaySlot.value = null
  }
})
</script>

<template>
  <span
    ref="anchorEl"
    class="ui-popup__anchor"
    tabindex="-1"
    :aria-haspopup="anchorAria ? 'dialog' : undefined"
    :aria-expanded="anchorAria ? open : undefined"
    v-bind="$attrs"
    @click="toggle"
  >
    <slot name="anchor">
      <slot />
    </slot>
  </span>

  <Teleport to="body">
    <Transition name="ui-pop" @before-enter="leaving = false">
      <div
        v-if="open"
        ref="panelEl"
        class="ui-popup__panel"
        :class="{ 'is-leaving': leaving }"
        role="dialog"
        tabindex="-1"
        :aria-label="label"
        :data-slot="overlaySlot ?? 0"
        :style="{
          left: `${pos.left}px`,
          top: `${pos.top}px`,
          minWidth: minWidth ? `${minWidth}px` : undefined,
          // 必须带单位：Vue 对字符串型 style 值不做 px 归一化，裸数字经
          // el.style.zIndex 赋值会被判为非法而静默丢弃（Chrome 与 happy-dom 一致）
          zIndex: panelZ === null ? undefined : String(panelZ),
        }"
        @pointerdown.stop
      >
        <slot name="content" :close="close" />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ui-popup__anchor {
  display: inline-flex;
  align-items: center;
}

.ui-popup__panel {
  position: fixed;
  /* 基准令牌兜底：脚本按打开序号算出的层级（基准 + 序号）写在行内样式里，
     压过这一条；单层打开时两者同值 */
  z-index: var(--mc-z-float);
  /* 浮层材质：半透明 + 模糊，让下方内容透出来，层次比纯色更真 */
  background: var(--mc-material);
  backdrop-filter: var(--mc-blur);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  box-shadow: var(--mc-elev-2);
}

.ui-pop-enter-active,
.ui-pop-leave-active {
  transition:
    opacity var(--mc-dur-instant) var(--mc-ease-in-out),
    transform var(--mc-dur-instant) var(--mc-ease-in-out);
}

.ui-pop-enter-from,
.ui-pop-leave-to {
  opacity: 0;
  transform: scale(0.97);
}

/* 关闭动画期间面板立即隐藏、不再接住点击：叠在它上面的新一层马上可操作 */
.ui-popup__panel.is-leaving {
  visibility: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .ui-pop-enter-active,
  .ui-pop-leave-active {
    transition: none;
  }
}
</style>
