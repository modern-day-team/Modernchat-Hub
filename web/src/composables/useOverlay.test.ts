import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  acquireOverlayLayer,
  handleTabKey,
  isTopOverlay,
  lockBodyScroll,
  registerOverlay,
  releaseOverlayLayer,
  unregisterOverlay,
  unlockBodyScroll,
} from './useOverlay'
import { readSource } from '@/test/read-source'

/**
 * 滚动锁（原 bodyScrollLock.ts 的死代码已删除，这里覆盖真正在用的 useOverlay 实现）
 * 与 Tab 焦点环。
 */
const style = { overflow: '' }

/**
 * 只替换 document.body.style（覆盖 v5 内置的 happy-dom document，其他 API 仍旧是真实实现）：
 * 完整替换 document 会让 createElement 一并消失。
 */
beforeEach(() => {
  style.overflow = ''
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('lockBodyScroll / unlockBodyScroll', () => {
  // 只在这个 describe 里替换 body（保留它的 appendChild 等方法，否则 handleTabKey 的挂载会失败）
  beforeEach(() => {
    vi.spyOn(document, 'body', 'get').mockReturnValue({
      style,
      appendChild: (n: Node) => document.documentElement.appendChild(n),
    } as unknown as HTMLElement)
  })

  it('嵌套浮层按计数锁，最后一次关闭才恢复', () => {
    lockBodyScroll()
    lockBodyScroll()
    expect(style.overflow).toBe('hidden')

    unlockBodyScroll()
    expect(style.overflow).toBe('hidden')

    unlockBodyScroll()
    expect(style.overflow).toBe('')
  })

  it('多余的解锁不改变页面状态', () => {
    unlockBodyScroll()
    expect(style.overflow).toBe('')
  })

  it('解锁恢复到锁定前的原值（而不是硬编码为空）', () => {
    style.overflow = 'scroll'
    lockBodyScroll()
    expect(style.overflow).toBe('hidden')
    unlockBodyScroll()
    expect(style.overflow).toBe('scroll')
  })
})

describe('浮层栈（Esc 只归最上层）', () => {
  it('同层时后打开的是最上层；关掉它之后下层重新成为最上层', () => {
    const lower = registerOverlay()
    const upper = registerOverlay()
    expect(isTopOverlay(lower)).toBe(false)
    expect(isTopOverlay(upper)).toBe(true)

    unregisterOverlay(upper)
    expect(isTopOverlay(lower)).toBe(true)
    unregisterOverlay(lower)
  })

  it('按视觉层级判定，而不是登记先后：层级高的即使先登记也在上面', () => {
    // 子组件的打开回调可能早于父组件：确认框(1100) 先登记，表单弹窗(1000) 后登记
    const confirm = registerOverlay(() => 1100)
    const form = registerOverlay(() => 1000)
    expect(isTopOverlay(confirm)).toBe(true)
    expect(isTopOverlay(form)).toBe(false)
    unregisterOverlay(confirm)
    unregisterOverlay(form)
  })

  it('按 token 精确移除：乱序关闭不会误删别人的条目', () => {
    const a = registerOverlay()
    const b = registerOverlay()
    // b 先关（例如子弹窗关闭早于外层 watcher 的顺序反转）
    unregisterOverlay(b)
    expect(isTopOverlay(a)).toBe(true)
    // a 重复移除是幂等的，且已移除的 token 永远不是最上层
    unregisterOverlay(a)
    unregisterOverlay(a)
    expect(isTopOverlay(a)).toBe(false)
    expect(isTopOverlay(b)).toBe(false)
  })

  it('打开序号：先开为 0、后开递增；关闭后回收空格，反复开关不会无限变大', () => {
    const a = registerOverlay()
    const b = registerOverlay()
    expect(acquireOverlayLayer(a)).toBe(0)
    expect(acquireOverlayLayer(b)).toBe(1)
    // 重复取返回同一格
    expect(acquireOverlayLayer(a)).toBe(0)

    releaseOverlayLayer(b)
    const c = registerOverlay()
    expect(acquireOverlayLayer(c)).toBe(1)
    // 两个都关掉后，下一个重新从 0 开始（悬停提示反复开关不会越过 toast 层）
    releaseOverlayLayer(a)
    releaseOverlayLayer(c)
    const d = registerOverlay()
    expect(acquireOverlayLayer(d)).toBe(0)

    unregisterOverlay(a)
    unregisterOverlay(b)
    unregisterOverlay(c)
    releaseOverlayLayer(d)
    unregisterOverlay(d)
    const e = registerOverlay()
    expect(acquireOverlayLayer(e)).toBe(0)
    // 全部清掉，别影响同一文件后面的用例
    for (const t of [a, b, c, d, e]) {
      unregisterOverlay(t)
      releaseOverlayLayer(t)
    }
  })

  it('空栈时任何 token 都不是最上层', () => {
    const token = registerOverlay()
    unregisterOverlay(token)
    expect(isTopOverlay(token)).toBe(false)
  })
})

describe('浮动层级令牌与 z-index 令牌一致（main.css）', () => {
  it('--mc-layer-dialog / --mc-layer-dialog-host 分别等于 --mc-z-modal / --mc-z-modal-host', () => {
    const css = readSource('src/assets/main.css')
    const value = (name: string) => css.match(new RegExp(`${name}:\\s*(\\d+);`))?.[1]
    // 先确认令牌真的存在：正则没命中时两边都是 undefined，toBe 会假通过
    // （误删 --mc-layer-dialog 后 UiDialog.vue 静默回退基准层，测试却仍是绿的）
    for (const name of ['--mc-layer-dialog', '--mc-layer-dialog-host', '--mc-z-modal', '--mc-z-modal-host']) {
      expect(value(name), `${name} 必须在 main.css 中定义`).toBeTypeOf('string')
    }
    expect(value('--mc-layer-dialog')).toBe(value('--mc-z-modal'))
    expect(value('--mc-layer-dialog-host')).toBe(value('--mc-z-modal-host'))
    // 确认框必须高于普通弹窗，否则叠在表单上时会被遮罩盖住
    expect(Number(value('--mc-layer-dialog-host'))).toBeGreaterThan(Number(value('--mc-layer-dialog')))
  })
})

describe('handleTabKey', () => {
  function containerWithButtons(n: number) {
    const container = document.createElement('div')
    for (let i = 0; i < n; i += 1) {
      const b = document.createElement('button')
      b.textContent = `b${i}`
      container.appendChild(b)
    }
    document.body.appendChild(container)
    return container
  }

  it('焦点在最后一个元素时 Tab 回到第一个', () => {
    const c = containerWithButtons(2)
    const buttons = Array.from(c.querySelectorAll('button'))
    buttons[1]!.focus()
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    const handled = handleTabKey(e, c)
    expect(handled).toBe(true)
    expect(document.activeElement).toBe(buttons[0])
  })
})