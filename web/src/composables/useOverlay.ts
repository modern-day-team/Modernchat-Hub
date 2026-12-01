/**
 * 浮层（对话框 / 抽屉）的公共行为：body 滚动锁 + Tab 焦点环。
 *
 * 为什么需要：
 * - 不锁滚动时，鼠标滚轮滚遮罩会把背后的页面滚走，弹层看起来「飘」；
 * - 不环住焦点时，Tab 会直接走到背景页的按钮上，键盘用户会误触后面的列表。
 */

let lockCount = 0
let prevOverflow = ''

/** 打开浮层时锁住页面滚动（可嵌套：多个浮层同时打开只在最后一个关闭时解锁） */
export function lockBodyScroll() {
  if (lockCount === 0) {
    prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  lockCount += 1
}

export function unlockBodyScroll() {
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount === 0) document.body.style.overflow = prevOverflow
}

/**
 * 浮层注册栈：后打开的层在栈顶。
 *
 * 为什么需要：UiDialog / UiDrawer / 全局确认框各自在 document（或 window）上监听 keydown。
 * 没有「最上层」这一层判断时，按一次 Esc 会把**所有打开着的弹窗一起关掉**——
 * 在「表单弹窗 → 删除确认框」这种嵌套里，确认框关了，外层表单（连同用户填的内容）也一起没了。
 *
 * 「谁在栈顶」不能靠 observer 注册先后决定：
 * - 子组件的打开回调可能早于父组件（Vue flush 顺序不保证），例如「表单弹窗」与叠在它上面的「确认框」；
 * - Drawer 与 Dialog 共用同一个 z-index 令牌，DOM 顺序不一定等于视觉顺序。
 *
 * 所以每个浮层在每次按键时**现场上报自己的视觉层级**（overlay layer key）：
 * 数值大者在上；同层时后打开的（栈中靠后）在上。没有任何浮层上报（例如只有
 * UiPopup 自己处理 Esc）时返回 true —— 单一浮层不参与比较，保持原有行为。
 */
const overlayStack: { token: symbol; layer: () => number }[] = []

/** 登记一个打开的浮层，返回它的 token（交给 isTopOverlay / unregisterOverlay） */
export function registerOverlay(layer: () => number = () => 0): symbol {
  const token = Symbol('overlay')
  overlayStack.push({ token, layer })
  return token
}

export function unregisterOverlay(token: symbol) {
  const i = overlayStack.findIndex((e) => e.token === token)
  if (i >= 0) overlayStack.splice(i, 1)
}

/**
 * 浮层打开序号：打开即分配，关闭时回收，任意时刻只有一个「当前最高」。
 *
 * 为什么需要（层级）：UiDialog / UiDrawer 共用一个 z-index 令牌时，两个遮罩同层，
 * 谁在上只取决于 DOM 顺序——「管理」里再开「运营」，后开的并不一定盖住先开的。
 * 每个打开中的层把序号叠加在基准层之上（z-index: calc(基准 + N)，N 为该层序号减 1），
 * 「后开的一层在上」就成了确定的事实，与 DOM 顺序、Teleport 插入时机无关。
 *
 * 序号保持在很小的范围（同时打开的层不会超过个位数）：单层 = 基准值本身，
 * 三层叠起来也只多 2，远低于 toast / tooltip 层，令牌表的相对约束不被打乱。
 */
let layerSeq = 0
const layerSlots = new Map<symbol, number>()

/** 为浮层分配一个打开序号（从 0 开始）；重复分配返回同一个 */
export function acquireOverlayLayer(token: symbol): number {
  const existing = layerSlots.get(token)
  if (existing !== undefined) return existing
  const slot = layerSeq
  layerSeq += 1
  layerSlots.set(token, slot)
  return slot
}

/**
 * 释放打开序号并回收空格（取已分配序号里的最小未用值）。
 * 之所以打洞回收而不是计数器递增：悬停提示 / 下拉这类浮层会反复开关，
 * 递增会让 z-index 无限变大，最终越过 toast / tooltip 层。
 */
export function releaseOverlayLayer(token: symbol) {
  if (!layerSlots.delete(token)) return
  const used = new Set(layerSlots.values())
  let slot = 0
  while (used.has(slot)) slot += 1
  layerSeq = slot
}

/**
 * 打开序号 → 槽位变量值（模板行内绑定；模态 / 抽屉的层级规则 `calc(基准 + 槽位)` 取它）。
 * 两层谁在上，看的就是各自的槽位变量：后开的大。
 */
export function overlaySlotValue(slot: number | null): string {
  return String(slot ?? 0)
}

/**
 * 该浮层的 z-index：基准层 + 打开序号（单层时就是基准值本身）。
 *
 * 上限 = 更高的那一个令牌 − 基准 − 1：叠起来的模态层永远停在「toast 之下、
 * tooltip 之下」，不会因为叠的层多就盖住操作回执。两个相邻令牌至少相差 2，
 * 所以任何打开中的层都严格低于高一级的令牌。
 */
export function overlayZIndex(base: number, slot: number, ceiling: number): number {
  const maxSlot = Math.max(0, ceiling - base - 1)
  return base + Math.min(slot, maxSlot)
}

/** 读文档根上的 --mc-z-* 令牌；基础层取 --mc-z-modal（与 --mc-layer-dialog 同值） */
export function overlayBaseZ(): number {
  return (
    Number.parseInt(getComputedStyle(document.documentElement).getPropertyValue('--mc-z-modal'), 10) ||
    2500
  )
}

/** 模态层不得越过的天花板：toast 与 tooltip 中的较低者 */
export function overlayCeilingZ(): number {
  const style = getComputedStyle(document.documentElement)
  const toast = Number.parseInt(style.getPropertyValue('--mc-z-notice'), 10) || 2800
  const tooltip = Number.parseInt(style.getPropertyValue('--mc-z-hint'), 10) || 3200
  return Math.min(toast, tooltip)
}

/** 该浮层是否在最上层：只有最上层才响应 Esc */
export function isTopOverlay(token: symbol): boolean {
  let top: symbol | null = null
  let topLayer = Number.NEGATIVE_INFINITY
  for (const entry of overlayStack) {
    const layer = entry.layer()
    // 同层时后登记的在上面：>= 让靠后的条目覆盖前面的
    if (layer >= topLayer) {
      topLayer = layer
      top = entry.token
    }
  }
  return top === token
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** 容器内可聚焦元素（过滤不可见项） */
export function focusablesIn(container: HTMLElement | null): HTMLElement[] {
  if (!container) return []
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false
    return el.offsetParent !== null || el === document.activeElement
  })
}

/**
 * Tab / Shift+Tab 焦点环：在容器首尾之间循环。
 * 返回 true 表示已接管本次按键（调用方无需再处理）。
 */
export function handleTabKey(e: KeyboardEvent, container: HTMLElement | null): boolean {
  if (e.key !== 'Tab' || !container) return false
  const list = focusablesIn(container)
  if (!list.length) {
    // 容器内没有可聚焦元素：把焦点留在容器上，别让它跑到背景页
    e.preventDefault()
    container.focus()
    return true
  }
  const first = list[0]!
  const last = list[list.length - 1]!
  const active = document.activeElement as HTMLElement | null

  if (!e.shiftKey && (active === last || !container.contains(active))) {
    e.preventDefault()
    first.focus()
    return true
  }
  if (e.shiftKey && (active === first || !container.contains(active))) {
    e.preventDefault()
    last.focus()
    return true
  }
  return false
}
