import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { overlayZIndex } from '@/composables/useOverlay'
import { readSource } from '@/test/read-source'
import { DialogPlugin, mcDialog } from './feedback'
import { pinZh, testPlugins } from './test-helpers'
import UiDialog from './UiDialog.vue'
import UiDialogHost from './UiDialogHost.vue'
import UiDrawer from './UiDrawer.vue'
import UiPopup from './UiPopup.vue'

/**
 * 「后开的一层在上」——被复核指出的真实缺陷：
 * 「管理」里再点「运营」，两个 UiDialog 共用同一个 z-index 令牌（实测两层遮罩都是 2500），
 * 后开的没有盖住先开的（用户以为按钮没反应）；从「管理」点「重置密码」的确认框时，
 * 新层要等下面那层的动画时长才看得见。
 *
 * UiPopup.layering.test.ts 的源码 zIndexOf 断言锁不住层叠结果，所以这里不读源码字符串，
 * 而是真实挂载组件后读浏览器层叠时使用的「声明值」：
 * - 行内 z-index（脚本按打开序号算出的最终层级），
 * - 规则里的 data-slot（= 打开序号 − 1），用来证明两层的差异来自打开顺序而不是碰巧。
 * happy-dom 不跑层叠计算，但它和 Chrome 一样按 `el.style.zIndex` 赋值：裸数字会被
 * 静默丢弃——这类错误这里会直接失败。
 */
pinZh()

const mainCss = readSource('src/assets/main.css')

const Z_TOKENS = ['--mc-z-modal', '--mc-z-modal-host', '--mc-z-float', '--mc-z-notice', '--mc-z-hint']

function tokenValue(token: string): number {
  const m = new RegExp(`${token}:\\s*(\\d+);`).exec(mainCss)
  const value = m?.[1]
  if (value === undefined) throw new Error(`main.css 未定义 ${token}`)
  return Number(value)
}

/** happy-dom 不读 <style> 里的自定义属性：挂载前把 main.css 的真值注入文档根 */
function injectZTokens() {
  for (const name of Z_TOKENS) {
    document.documentElement.style.setProperty(name, String(tokenValue(name)))
  }
}

afterEach(() => {
  mcDialog.visible = false
  document.body.innerHTML = ''
  for (const name of Z_TOKENS) document.documentElement.style.removeProperty(name)
})

/**
 * 元素上参与层叠的 z-index 声明值。
 *
 * 弹窗 / 抽屉 / 确认框：规则 `calc(基准 + 槽位变量)`，槽位变量由模板行内写入
 * （= 打开序号）。happy-dom 不展开 calc，这里按 main.css 的基准 + 槽位计算，
 * 与浏览器展开后的数值一致；槽位变量缺失就直接失败（不能兜底成 0，
 * 否则「没写变量」这种缺陷会被当成合法值放过）。
 */
type ZSpec = { rule: string; slotVar: string; baseToken: string }

const DIALOG_SPEC: ZSpec = { rule: '.ui-dialog__mask {', slotVar: '--ui-dialog-slot', baseToken: '--mc-z-modal' }
const DRAWER_SPEC: ZSpec = { rule: '.ui-drawer__mask {', slotVar: '--ui-drawer-slot', baseToken: '--mc-z-modal' }
const CONFIRM_SPEC: ZSpec = { rule: '.mc-fb-dialog__overlay {', slotVar: '--mc-fb-dialog-slot', baseToken: '--mc-z-modal-host' }

function zOf(el: Element | null, spec: ZSpec): number {
  if (!el) throw new Error('元素不存在')
  const rawSlot = (el as HTMLElement).style.getPropertyValue(spec.slotVar)
  if (!/^\d+$/.test(rawSlot)) {
    throw new Error(`${spec.rule} 的元素没有写入槽位变量 ${spec.slotVar}（值：${JSON.stringify(rawSlot)}），将停留在基准层`)
  }
  // 与规则 `calc(基准令牌 + 槽位)` 的展开值一致
  return tokenValue(spec.baseToken) + Number(rawSlot)
}

/** 气泡面板：脚本算出的层级必须带单位写进行内样式（裸数字会被 el.style.zIndex 静默丢弃） */
function panelZ(el: Element | null): number {
  if (!el) throw new Error('气泡面板不存在')
  const inline = (el as HTMLElement).style.zIndex
  if (!/^\d+(px)?$/.test(inline)) throw new Error(`气泡面板没有有效的行内 z-index：${JSON.stringify(inline)}`)
  return Number.parseInt(inline, 10)
}

/** data-slot 必须与槽位变量同值（两处都以打开序号为真源） */
function expectSlotSync(el: Element, spec: ZSpec, expected: number) {
  expect(Number.parseInt((el as HTMLElement).style.getPropertyValue(spec.slotVar), 10)).toBe(expected)
  expect(Number.parseInt(el.getAttribute('data-slot') ?? '', 10)).toBe(expected)
}

type Global = Awaited<ReturnType<typeof testPlugins>>['global']

function mountClosedDialog(global: Global, header: string) {
  return mount(UiDialog, { props: { visible: false, header }, global, attachTo: document.body })
}

describe('叠开的浮层：后开的一层真的在上', () => {
  it('「管理」之上再开「运营」（两个同层模态框）：后开的严格压住先开的，关掉后交还', async () => {
    injectZTokens()
    const { global } = await testPlugins('/services')
    const admin = mountClosedDialog(global, '远程管理')
    await admin.setProps({ visible: true })
    await flushPromises()
    const ops = mountClosedDialog(global, '远程运营')
    await ops.setProps({ visible: true })
    await flushPromises()

    const masks = Array.from(document.body.querySelectorAll<HTMLElement>('.ui-dialog__mask'))
    expect(masks).toHaveLength(2)
    const [adminMask, opsMask] = masks as [HTMLElement, HTMLElement]
    expect(adminMask.textContent).toContain('远程管理')
    expect(opsMask.textContent).toContain('远程运营')
    // 两层的基准相同（都取 --mc-z-modal），必须靠打开序号分开
    expectSlotSync(adminMask, DIALOG_SPEC, 0)
    expectSlotSync(opsMask, DIALOG_SPEC, 1)
    expect(zOf(adminMask, DIALOG_SPEC)).toBe(tokenValue('--mc-z-modal'))
    expect(zOf(opsMask, DIALOG_SPEC)).toBeGreaterThan(zOf(adminMask, DIALOG_SPEC))
    // 任何叠层都停在 toast 之下（操作回执不能被模态层盖住）
    expect(zOf(opsMask, DIALOG_SPEC)).toBeLessThan(tokenValue('--mc-z-notice'))

    // 关掉上层：关闭动画期间遮罩立即隐藏、序号被回收（见下一个用例）——
    // 再开一层时它仍然严格高于仍在打开的下层
    await ops.setProps({ visible: false })
    await flushPromises()
    const reopened = mountClosedDialog(global, '远程运营')
    await reopened.setProps({ visible: true })
    await flushPromises()
    const live = Array.from(document.body.querySelectorAll<HTMLElement>('.ui-dialog__mask:not(.is-leaving)'))
    expect(live).toHaveLength(2)
    expect(zOf(live[1]!, DIALOG_SPEC)).toBeGreaterThan(zOf(live[0]!, DIALOG_SPEC))
    expect(zOf(live[1]!, DIALOG_SPEC)).toBeLessThan(tokenValue('--mc-z-notice'))

    reopened.unmount()
    ops.unmount()
    admin.unmount()
  })

  it('「管理」里点「重置密码」：确认框与它下面的弹窗同基准，确认框严格在上、关闭即让出遮挡', async () => {
    injectZTokens()
    const { global } = await testPlugins('/services')
    const host = mount(UiDialogHost, { global, attachTo: document.body })
    const admin = mountClosedDialog(global, '远程管理')
    await admin.setProps({ visible: true })
    await flushPromises()

    const handle = DialogPlugin.confirm({ header: '重置密码？', cancelBtn: '取消' })
    await flushPromises()
    const dialogMask = document.body.querySelector<HTMLElement>('.ui-dialog__mask')!
    const confirmMask = document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay')!
    expect(confirmMask).not.toBeNull()
    expect(zOf(confirmMask, CONFIRM_SPEC)).toBeGreaterThan(zOf(dialogMask, DIALOG_SPEC))

    // 危险确认 → 结果 alert（与 ServiceAdminDialog.askReset 同一顺序）：
    // 确认框关掉后，队列里的 alert 立刻成为可见的那一张，仍然在「管理」弹窗之上
    handle.destroy()
    const alert = DialogPlugin.alert({ header: '新密码', body: 'x' })
    await flushPromises()
    expect(mcDialog.visible).toBe(true)
    expect(mcDialog.header).toBe('新密码')
    const live = document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay:not(.is-leaving)')
    expect(live).not.toBeNull()
    expect(live!.textContent).toContain('新密码')
    expect(zOf(live, CONFIRM_SPEC)).toBeGreaterThan(zOf(dialogMask, DIALOG_SPEC))
    alert.destroy()

    admin.unmount()
    host.unmount()
  })

  it('抽屉与弹窗叠开（共用基准层）：后开的抽屉压住先开的弹窗', async () => {
    injectZTokens()
    const { global } = await testPlugins('/services')
    const dialog = mountClosedDialog(global, '用户详情')
    await dialog.setProps({ visible: true })
    await flushPromises()
    const drawer = mount(UiDrawer, { props: { visible: false, header: '编辑' }, global, attachTo: document.body })
    await drawer.setProps({ visible: true })
    await flushPromises()

    const drawerMask = document.body.querySelector<HTMLElement>('.ui-drawer__mask')!
    const dialogMask = document.body.querySelector<HTMLElement>('.ui-dialog__mask')!
    expect(zOf(drawerMask, DRAWER_SPEC)).toBeGreaterThan(zOf(dialogMask, DIALOG_SPEC))

    drawer.unmount()
    dialog.unmount()
  })

  it('两个气泡叠开、且都在模态遮罩之上：后开的压住先开的，仍低于 toast', async () => {
    injectZTokens()
    const { global } = await testPlugins('/services')

    const openPopup = async () => {
      const Host = defineComponent({
        components: { UiPopup },
        setup() {
          return { shown: true }
        },
        template:
          '<UiPopup v-model:visible="shown" :auto-focus="false"><template #content><div class="p">panel</div></template></UiPopup>',
      })
      const wrapper = mount(Host, { global, attachTo: document.body })
      await flushPromises()
      return wrapper
    }
    const first = await openPopup()
    const second = await openPopup()
    const panels = Array.from(document.body.querySelectorAll<HTMLElement>('.ui-popup__panel'))
    expect(panels).toHaveLength(2)
    expect(panelZ(panels[1]!)).toBeGreaterThan(panelZ(panels[0]!))
    // 气泡层叠起来也不能盖住 toast / tooltip（操作回执、悬停提示永远可见）
    expect(panelZ(panels[1]!)).toBeLessThan(tokenValue('--mc-z-notice'))

    // 单层面板仍高于模态遮罩：UiSelect 放在弹窗里可直接看到、点到
    const admin = mountClosedDialog(global, '远程管理')
    await admin.setProps({ visible: true })
    await flushPromises()
    expect(panelZ(panels[0]!)).toBeGreaterThan(zOf(document.body.querySelector('.ui-dialog__mask'), DIALOG_SPEC))

    first.unmount()
    second.unmount()
    admin.unmount()
  })

  it('行内层级不被 !important 规则压住；弹窗 / 抽屉 / 确认框的位置由规则里的槽位严格决定', () => {
    // 行内 z-index 若被 !important 的规则压住，上面所有断言就没有意义
    for (const [file, selector] of [
      ['UiDialog.vue', '.ui-dialog__mask {'],
      ['UiDialogHost.vue', '.mc-fb-dialog__overlay {'],
      ['UiDrawer.vue', '.ui-drawer__mask {'],
      ['UiPopup.vue', '.ui-popup__panel {'],
    ] as const) {
      const src = readSource(`src/components/ui/${file}`)
      const start = src.indexOf(selector)
      expect(start, `${file} 缺少 ${selector}`).toBeGreaterThan(0)
      const rule = src.slice(start, src.indexOf('}', start))
      expect(rule, `${file} 的层级规则会压过行内层级`).not.toContain('!important')
    }
    // 气泡的行内层级（含单位）是脚本算出的：裸数字会被 el.style.zIndex 静默丢弃
    expect(readSource('src/components/ui/UiPopup.vue')).toContain('zIndex: panelZ === null ? undefined : String(panelZ)')
  })
})

describe('新开的浮层第一帧就可见（入场不打暂停）', () => {
  it('各浮层的入场起始态都在，且不写 visibility / transition-delay 之类的延迟出现', () => {
    for (const [file, enterFrom, prop] of [
      ['UiDialog.vue', '.ui-dlg-enter-from,', 'opacity'],
      ['UiDialogHost.vue', '.mc-fb-dialog-enter-from,', 'opacity'],
      ['UiDrawer.vue', '.ui-dw-enter-from,', 'opacity'],
      ['UiPopup.vue', '.ui-pop-enter-from,', 'opacity'],
    ] as const) {
      const css = readSource(`src/components/ui/${file}`)
      expect(css, `${file} 缺少入场起始态`).toContain(enterFrom)
      const start = css.indexOf(enterFrom)
      expect(css.slice(start)).toMatch(new RegExp(`${prop}:\\s*0;`))
      const enterBlock = css.slice(start, css.indexOf('}', start))
      expect(enterBlock).not.toContain('visibility')
      expect(enterBlock).not.toContain('transition-delay')
      // 入场与出场过渡只由 -active 提供
      expect(css).toMatch(/-enter-active,?\s*\n[\s\S]{0,120}?transition:/)
    }
  })

  it('叠层的 z-index 计算封顶：序号再大也停在下一层之下', () => {
    const base = tokenValue('--mc-z-modal')
    const ceiling = tokenValue('--mc-z-notice')
    expect(overlayZIndex(base, 0, ceiling)).toBe(base)
    expect(overlayZIndex(base, 1, ceiling)).toBe(base + 1)
    // 序号被夹在「下一基准层 − 本层基准 − 1」以内：任何数量的叠层都停在 toast 之下、
    // 也停在 tooltip 之下（相邻基准至少差 2，所以上限至少是 1）。
    // 用大步长（同时打开的浮层不会超过个位数）而不是 +1，锁住「封顶」而不是缓存里的旧实现。
    const maxSlot = ceiling - base - 1
    expect(overlayZIndex(base, 1, ceiling)).toBe(base + 1)
    expect(overlayZIndex(base, 5, ceiling)).toBe(base + 5)
    expect(overlayZIndex(base, maxSlot + 50, ceiling)).toBe(base + maxSlot)
    expect(overlayZIndex(base, 999, ceiling)).toBeLessThan(ceiling)
  })

  // 组件测试里 VTU 把 <Transition> 换成不渲染子节点的 stub：关闭时元素随 v-if 直接消失，
  // 「关闭动画期间遮罩继续挡着」这条路径渲染不出来。这里挂一张真实的类名样式，
  // 关闭前的元素标记成「正在关闭」，用计算样式读它是否已让出遮挡（happy-dom 会做
  // 选择器匹配与可见性计算，读不到样式表时这个断言会直接失败）。
  describe('关闭期间立即让出遮挡（is-leaving）', () => {
    beforeAll(() => {
      const style = document.createElement('style')
      style.textContent = '.is-leaving { visibility: hidden; }'
      document.head.appendChild(style)
    })

    afterAll(() => {
      document.head.querySelectorAll('style').forEach((s) => s.remove())
    })

    /** 把元素标记成「正在关闭」，返回读取其可见性的函数 */
    function leavingProbe(el: HTMLElement | null) {
      if (!el) throw new Error('浮层元素不存在')
      el.classList.add('is-leaving')
      return () => getComputedStyle(el).visibility
    }

    it('关闭中的 UiDialog 遮罩立即 hidden；关掉再打开不残留关闭态', async () => {
      injectZTokens()
      const { global } = await testPlugins('/services')
      const dialog = mountClosedDialog(global, '远程管理')
      await dialog.setProps({ visible: true })
      await flushPromises()
      expect(leavingProbe(document.body.querySelector<HTMLElement>('.ui-dialog__mask'))()).toBe('hidden')

      // 同一实例关掉再打开：关闭态跟着 visible 回落，不会带着 visibility:hidden 重新出现
      await dialog.setProps({ visible: false })
      await flushPromises()
      await dialog.setProps({ visible: true })
      await flushPromises()
      const reopened = document.body.querySelector<HTMLElement>('.ui-dialog__mask:not(.is-leaving)')
      expect(reopened).not.toBeNull()
      expect(getComputedStyle(reopened!).visibility).toBe('')
      expectSlotSync(reopened!, DIALOG_SPEC, 0)
      dialog.unmount()
    })

    it('确认框关掉后再打开（同一个挂载点）：新确认框不是关闭态、层级仍是确认框层', async () => {
      injectZTokens()
      const { global } = await testPlugins('/services')
      const host = mount(UiDialogHost, { global, attachTo: document.body })
      const first = DialogPlugin.confirm({ header: '第一次', cancelBtn: '取消' })
      await flushPromises()
      leavingProbe(document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay'))
      first.destroy()
      await flushPromises()
      const second = DialogPlugin.confirm({ header: '第二次', cancelBtn: '取消' })
      await flushPromises()
      const overlay = document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay')!
      expect(overlay.textContent).toContain('第二次')
      expect(overlay.classList.contains('is-leaving')).toBe(false)
      expect(getComputedStyle(overlay).visibility).toBe('')
      expect(zOf(overlay, CONFIRM_SPEC)).toBe(tokenValue('--mc-z-modal-host'))
      second.destroy()
      await flushPromises()
      host.unmount()
    })

    it('关闭中的确认框遮罩立即 hidden（「管理」里关掉确认框后，下面的弹窗马上可操作）', async () => {
      injectZTokens()
      const { global } = await testPlugins('/services')
      const host = mount(UiDialogHost, { global, attachTo: document.body })
      const handle = DialogPlugin.confirm({ header: '重置密码？', cancelBtn: '取消' })
      await flushPromises()
      expect(leavingProbe(document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay'))()).toBe('hidden')
      handle.destroy()
      host.unmount()
    })

    it('关闭中的抽屉遮罩与气泡面板同样立即 hidden', async () => {
      injectZTokens()
      const { global } = await testPlugins('/services')
      const drawer = mount(UiDrawer, { props: { visible: false, header: '编辑' }, global, attachTo: document.body })
      await drawer.setProps({ visible: true })
      await flushPromises()
      expect(leavingProbe(document.body.querySelector<HTMLElement>('.ui-drawer__mask'))()).toBe('hidden')
      drawer.unmount()

      const Host = defineComponent({
        components: { UiPopup },
        setup() {
          return { shown: true }
        },
        template:
          '<UiPopup v-model:visible="shown" :auto-focus="false"><template #content><div class="p">panel</div></template></UiPopup>',
      })
      const popup = mount(Host, { global, attachTo: document.body })
      await flushPromises()
      expect(leavingProbe(document.body.querySelector<HTMLElement>('.ui-popup__panel'))()).toBe('hidden')
      popup.unmount()
    })
  })

  it('确认框刚打开：已经出现在 DOM（未被入场态拖住），且不带关闭态', async () => {
    injectZTokens()
    const { global } = await testPlugins('/services')
    const host = mount(UiDialogHost, { global, attachTo: document.body })
    const handle = DialogPlugin.confirm({ header: '重置密码？', cancelBtn: '取消' })
    // 等一帧渲染（Vue 在微任务里 flush）：h 持牌时 DOM 里必须有可交互的确认框
    await flushPromises()
    const overlay = document.body.querySelector<HTMLElement>('.mc-fb-dialog__overlay')
    expect(overlay).not.toBeNull()
    expect(overlay!.classList.contains('is-leaving')).toBe(false)
    expect(document.body.querySelector('.mc-fb-dialog__card')).not.toBeNull()
    handle.destroy()
    await flushPromises()
    host.unmount()
  })
})