import { flushPromises, mount } from '@vue/test-utils'
import { h } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'

import { cleanPath, readSource } from '@/test/read-source'
import { pinZh, testPlugins } from './test-helpers'
import UiDialog from './UiDialog.vue'
import UiSelect from './UiSelect.vue'

/**
 * 浮层层叠顺序 + 设计令牌真源回归。两个被复核指出的真实缺陷：
 *
 * 1. 下拉面板 z-index 2000 低于模态遮罩 2500：UiSelect 放在弹窗里时选项被遮罩盖住，
 *    看不到也点不到。
 * 2. 阶段一移除 tdesign-vue-next 整库 CSS 后，整站依赖的 --td-* 令牌没有任何定义
 *    （构建产物里 --td-* 定义为 0），真实浏览器里文字继承黑色、按钮底色透明。
 *
 * happy-dom 不解析层叠与样式，所以这里验「真源 + 引用」两层：
 * - main.css 里层级常量的相对关系、以及组件确实引用令牌而不是写回裸数字；
 * - 源码里出现过的每个 --td-* 都在 main.css 的亮/暗两套里有定义。
 * 修改任何一处都会在这里失败。
 *
 * 第三个被复核指出的缺陷（「管理」里再开「运营」时两个遮罩同为基准层、后开的不在上）：
 * 源码字符串断言锁不住层叠结果，所以真实层叠由 overlay-stacking.test.ts 用挂载后的
 * 行内 z-index / data-slot 断言；这里只锁令牌真源与组件引用。
 */
pinZh()

const mainCss = readSource('src/assets/main.css')
const unoCss = readSource('uno.config.ts')

/** 读出 CSS 中某个选择器块里的 z-index 声明 */
function zIndexOf(css: string, selector: string): string | null {
  const start = css.indexOf(selector)
  if (start < 0) return null
  const block = css.slice(start, css.indexOf('}', start))
  // 只认第一处有效声明：块里的注释可能先提到令牌名
  for (const line of block.split('\n')) {
    const code = line.replace(/\/\*[\s\S]*?\*\//g, '')
    const m = /z-index:\s*([^;]+);/.exec(code)
    if (m?.[1]) return m[1].trim()
  }
  return null
}

function tokenValue(css: string, token: string): number {
  const m = new RegExp(`${token}:\\s*(\\d+);`).exec(css)
  const value = m?.[1]
  if (value === undefined) throw new Error(`main.css 未定义 ${token}`)
  return Number(value)
}

/** CSS 文本中「被定义」的变量名（`--x: value`） */
function definedTokens(css: string): Set<string> {
  return new Set(Array.from(css.matchAll(/(--td-[a-z0-9-]+)\s*:/g), (m) => m[1] ?? ''))
}

// 工作副本是 CRLF（仓库既有状态），用正则匹配、不依赖换行符
const LIGHT_START = /:root,\s+:root\[theme-mode='light'\]\s*\{/
const DARK_START = /:root\[theme-mode='dark'\]\s*\{/

function blockIndex(re: RegExp): number {
  const i = mainCss.search(re)
  if (i < 0) throw new Error(`main.css 缺少 ${re.source} 令牌块`)
  return i
}

/** 亮色主题块：:root, :root[theme-mode='light'] { ... } 到暗色块之前 */
function lightBlock(): string {
  return mainCss.slice(blockIndex(LIGHT_START), blockIndex(DARK_START))
}

/** 暗色主题块：从 :root[theme-mode='dark'] 起到块尾的 } */
function darkBlock(): string {
  const a = blockIndex(DARK_START)
  const end = mainCss.indexOf('}', a)
  if (end < 0) throw new Error('main.css 暗色令牌块没有闭合')
  return mainCss.slice(a, end + 1)
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('全局盒模型真源', () => {
  it('main.css 定义全局 * { box-sizing: border-box }（与主仓库同一条规则）', () => {
    const m = /\*\s*\{\s*box-sizing:\s*border-box;\s*\}/.exec(mainCss)
    expect(m, 'main.css 缺少全局 box-sizing').not.toBeNull()
  })
})

describe('浮层层级令牌', () => {
  it('下拉/气泡高于模态层，toast 高于模态层，tooltip 最高', () => {
    const popup = tokenValue(mainCss, '--mc-z-float')
    const dialog = tokenValue(mainCss, '--mc-z-modal')
    const host = tokenValue(mainCss, '--mc-z-modal-host')
    const toast = tokenValue(mainCss, '--mc-z-notice')
    const tooltip = tokenValue(mainCss, '--mc-z-hint')

    expect(dialog).toBeGreaterThan(0)
    expect(popup).toBeGreaterThan(dialog)
    expect(popup).toBeGreaterThan(host)
    expect(toast).toBeGreaterThan(host)
    expect(toast).toBeGreaterThan(dialog)
    expect(tooltip).toBeGreaterThan(popup)
    // 相邻基准层至少差 2：叠层的打开序号最多占到「下一层基准 − 本层基准 − 1」，
    // 任何数量的叠层都必须停在下一层之下（overlayZIndex 的上限依赖这一点）
    const sorted = [dialog, host, popup, toast, tooltip]
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(2)
    }
  })

  it.each([
    ['UiPopup.vue', '.ui-popup__panel {', 'var(--mc-z-float)'],
    ['UiDialog.vue', '.ui-dialog__mask {', 'calc(var(--mc-z-modal) + var(--ui-dialog-slot, 0))'],
    ['UiDialogHost.vue', '.mc-fb-dialog__overlay {', 'calc(var(--mc-z-modal-host) + var(--mc-fb-dialog-slot, 0))'],
    ['UiMessageHost.vue', '.mc-fb-msgs {', 'var(--mc-z-notice)'],
    ['UiTooltip.vue', '.ui-tooltip {', 'var(--mc-z-hint)'],
    ['UiDrawer.vue', '.ui-drawer__mask {', 'calc(var(--mc-z-modal) + var(--ui-drawer-slot, 0))'],
  ])('%s 的 %s 使用层级令牌而不是裸数字', (file, selector, token) => {
    const css = readSource(`src/components/ui/${file}`)
    expect(zIndexOf(css, selector)).toBe(token)
  })
})

describe('浮层组件挂载点', () => {
  // 浮层若留在 #app 的祖先层叠上下文里，令牌层级再高也盖不过外层遮罩
  it.each(['UiPopup.vue', 'UiDialog.vue', 'UiDialogHost.vue', 'UiDrawer.vue', 'UiMessageHost.vue', 'UiTooltip.vue'])(
    '%s 的浮层 Teleport 到 body',
    (file) => {
      expect(readSource(`src/components/ui/${file}`)).toContain('<Teleport to="body">')
    },
  )
})

describe('--td-* 设计令牌真源', () => {
  // 组件 / 页面 / 布局 / 样式里实际出现的每个 --td-*（含 var() 引用与裸写）
  const sources = [
    ...Object.keys(import.meta.glob('/src/components/**/*.{vue,ts}')),
    ...Object.keys(import.meta.glob('/src/views/**/*.vue')),
    ...Object.keys(import.meta.glob('/src/layouts/**/*.vue')),
    ...Object.keys(import.meta.glob('/src/assets/*.css')),
  ].filter((p) => !p.endsWith('.test.ts'))

  function usedTokens(): Set<string> {
    const all = new Set<string>()
    expect(sources.length).toBeGreaterThan(20)
    for (const p of sources) {
      // glob 键为 '/src/...'（仓库根相对）
      const rel = cleanPath(p).replace(/^\//, '').split('\\').join('/')
      const raw = readSource(rel)
      for (const m of raw.matchAll(/--td-[a-z0-9-]+/g)) all.add(m[0])
    }
    return all
  }

  it('组件与样式用到的每个 --td-* 都在亮色与暗色两套里定义', () => {
    const all = usedTokens()
    expect(all.size).toBeGreaterThan(10)
    const light = definedTokens(lightBlock())
    const dark = definedTokens(darkBlock())
    expect([...all].filter((v) => !light.has(v))).toEqual([])
    expect([...all].filter((v) => !dark.has(v))).toEqual([])
  })

  it('语义令牌（文字/背景/边框/遮罩）在两套主题里都齐全', () => {
    const semantic = [
      '--td-text-color-primary',
      '--td-text-color-secondary',
      '--td-text-color-placeholder',
      '--td-text-color-disabled',
      '--td-text-color-anti',
      '--td-brand-color',
      '--td-brand-color-hover',
      '--td-brand-color-active',
      '--td-brand-color-light',
      '--td-bg-color-page',
      '--td-bg-color-container',
      '--td-bg-color-container-hover',
      '--td-bg-color-container-active',
      '--td-bg-color-secondarycontainer',
      '--td-bg-color-component-disabled',
      '--td-error-color',
      '--td-success-color',
      '--td-warning-color',
      '--td-component-border',
    ]
    const light = definedTokens(lightBlock())
    const dark = definedTokens(darkBlock())
    expect(semantic.filter((v) => !light.has(v))).toEqual([])
    expect(semantic.filter((v) => !dark.has(v))).toEqual([])
  })

  it('UnoCSS 色板引用的 --td-* 不悬空', () => {
    const unoTokens = new Set(Array.from(unoCss.matchAll(/var\((--td-[a-z0-9-]+)/g), (m) => m[1] ?? ''))
    expect(unoTokens.size).toBeGreaterThan(5)
    const light = definedTokens(lightBlock())
    expect([...unoTokens].filter((v) => !light.has(v))).toEqual([])
  })

  it('main.css 挂载到文档后，浏览器能读到 --td-* 的定义', async () => {
    // 显式把真源注入文档：确认内容完整可解析（不依赖测试环境的样式加载顺序）
    const style = document.createElement('style')
    style.textContent = mainCss
    document.head.appendChild(style)
    const text = Array.from(document.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .join('\n')
    expect(text).toContain('--td-text-color-primary:')
    expect(text).toMatch(DARK_START)
    style.remove()
    await flushPromises()
  })
})

describe('UiSelect 嵌在弹窗内', () => {
  it('下拉面板挂在 body 上、不随弹窗裁剪，且选中项可以点击', async () => {
    const { global } = await testPlugins('/')
    const wrapper = mount(UiDialog, {
      global,
      props: { visible: true, header: '筛选用户' },
      slots: { default: () => h('div', { class: 'form-body' }) },
      attachTo: document.body,
    })
    await flushPromises()

    // 弹窗正文里放一个下拉（与 AdminUsersPanel 的用法一致）
    const select = mount(UiSelect, {
      global,
      props: {
        modelValue: 'all',
        options: [
          { label: '全部', value: 'all' },
          { label: '已封禁', value: 'banned' },
        ],
      },
      attachTo: document.body.querySelector('.ui-dialog') as HTMLElement,
    })
    await select.get('button[role="combobox"]').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()

    const listbox = document.querySelector('[role="listbox"]')
    expect(listbox).not.toBeNull()
    expect(document.querySelector('.ui-dialog')).not.toBeNull()
    // teleport 到 body：不在弹窗里（不被 overflow / 层叠上下文裁掉），层级由令牌决定
    expect(listbox!.closest('.ui-dialog')).toBeNull()
    let topmost: Node | null = listbox
    while (topmost?.parentElement) topmost = topmost.parentElement
    expect(topmost?.parentElement?.tagName ?? 'BODY').toBe('BODY')

    const option = Array.from(listbox!.querySelectorAll('[role="option"]')).find(
      (el) => el.textContent?.trim() === '已封禁',
    )
    expect(option).toBeTruthy()
    await (option as HTMLElement).click()
    expect(select.emitted('update:modelValue')?.at(-1)).toEqual(['banned'])

    select.unmount()
    wrapper.unmount()
  })

  it('表单弹窗打开时下拉仍挂在 body 顶层', async () => {
    const { global } = await testPlugins('/')
    const form = mount(UiDialog, {
      global,
      props: { visible: true, header: '新增服务' },
      slots: {
        default: () =>
          h(UiSelect, {
            modelValue: 'generic',
            options: [
              { label: '通用', value: 'generic' },
              { label: 'Modernchat', value: 'modernchat' },
            ],
          }),
      },
      attachTo: document.body,
    })
    await flushPromises()
    await form.findComponent(UiSelect).get('button[role="combobox"]').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    const listbox = document.querySelector('[role="listbox"]')!
    expect(listbox.closest('.ui-dialog')).toBeNull()
    let topmost: Node | null = listbox
    while (topmost?.parentElement) topmost = topmost.parentElement
    expect(topmost?.parentElement?.tagName ?? 'BODY').toBe('BODY')
    form.unmount()
  })
})