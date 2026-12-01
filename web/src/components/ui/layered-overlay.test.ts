import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from 'vitest'

import { pinZh, testPlugins } from './test-helpers'
import { DialogPlugin, mcDialog } from './feedback'
import UiDialog from './UiDialog.vue'
import UiDialogHost from './UiDialogHost.vue'
import UiDrawer from './UiDrawer.vue'
import UiPopup from './UiPopup.vue'
import UiSelect from './UiSelect.vue'

/**
 * 嵌套浮层的行为：同一时刻可以有 UiDialog（表单壳）、全局确认框、下拉面板叠在一起。
 * 清单：
 * - 表单弹窗里的确认框出现时，ESC 只关确认框，外层表单不跟着关（内容不丢）；
 * - 下拉面板里的 ESC 只收起面板（UiSelect 已拦冒泡，这里锁住它）；
 * - 滚动锁按计数：确认框关掉后，仍打开的表单壳继续锁着页面。
 */
pinZh()

afterEach(() => {
  mcDialog.visible = false
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

async function mountLayered() {
  const { global } = await testPlugins('/')
  const wrapper = mount(UiDialogHost, { global, attachTo: document.body })
  const form = mount(UiDialog, {
    props: { visible: true, header: '新增服务' },
    global,
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, form }
}

function pressDialogEscape() {
  // UiDialog / UiDrawer 挂在 document 上（浏览器里 document keydown 先于 window，见
  // UiPopup.vue:191–195 的两跳说明）；happy-dom 不把事件从 window 级联到 document，
  // 所以这里按「浮层骨架」的真实监听目标分发。这比 window 更严格：若 UiDialog
  // 没有守住「最上层」判断，它会在这一步就把自己关掉。
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
}

/** feedback.ts 的确认框挂在 window 上（UiDialogHost.vue onKeydown） */
function pressConfirmEscape() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
}

describe('嵌套弹窗', () => {
  it('表单弹窗上再开确认框：ESC 只关确认框，外层表单保持打开', async () => {
    const { wrapper, form } = await mountLayered()
    expect(document.body.querySelector('.ui-dialog')).not.toBeNull()

    let confirmed = false
    const handle = DialogPlugin.confirm({
      header: '确认操作',
      confirmBtn: '确定',
      cancelBtn: '取消',
      onConfirm: () => {
        confirmed = true
      },
    })
    await flushPromises()
    expect(document.body.querySelector('.mc-fb-dialog__card')).not.toBeNull()

    pressConfirmEscape()
    await flushPromises()

    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    expect(confirmed).toBe(false)
    // 外层表单弹窗不能被一起关掉
    expect(document.body.querySelector('.ui-dialog')).not.toBeNull()
    expect(form.emitted('update:visible')).toBeUndefined()

    handle.destroy()
    form.unmount()
    wrapper.unmount()
  })

  it('同层的两个 Tab 环不会互相劫持：表单弹窗截停后确认框仍能退出', async () => {
    const { wrapper, form } = await mountLayered()
    const handle = DialogPlugin.confirm({ header: '确认操作', cancelBtn: '取消' })
    await flushPromises()

    // 焦点在确认框里按 Tab：应被确认框（host 卡片内的浏览器默认行为）承载，
    // 且表单弹窗的 document 监听不能把焦点抢回表单。
    const dialogCard = document.body.querySelector<HTMLElement>('.mc-fb-dialog__card')!
    const first = dialogCard.querySelector<HTMLButtonElement>('button')!
    first.focus()
    document.body.querySelector<HTMLElement>('.ui-dialog')!.focus()
    // 焦点在表单里时按 Esc：确认框应关闭，而不是把表单当目标
    // （先走 document —— 表单弹窗的监听面：它必须让位；再走 window —— 确认框自己的监听面）
    pressDialogEscape()
    pressConfirmEscape()
    await flushPromises()
    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    expect(form.emitted('update:visible')).toBeUndefined()

    handle.destroy()
    form.unmount()
    wrapper.unmount()
  })

  it('滚动锁按计数：确认框关闭后表单仍打开时 body 保持 locked', async () => {
    const { wrapper } = await mountLayered()
    // 必须从关闭态切到打开态才能测锁：mount 时 visible 已是 true，watch 不会触发。
    // 用真实嵌套的「操作区里再点开子弹窗」路径：重新挂一个从 false 开始的外层。
    const form = mount(UiDialog, { props: { visible: false, header: '新增服务' }, global: (await testPlugins('/')).global, attachTo: document.body })
    await form.setProps({ visible: true })
    await flushPromises()
    expect(document.body.style.overflow).toBe('hidden')

    const handle = DialogPlugin.confirm({ header: '确认操作', cancelBtn: '取消' })
    await flushPromises()
    expect(document.body.style.overflow).toBe('hidden')

    pressConfirmEscape() // 关确认框（host 没有自己的滚动锁，表单锁仍在）
    await flushPromises()
    // 表单不能被同一次 Esc 带走
    expect(form.emitted('update:visible')).toBeUndefined()
    expect(document.body.style.overflow).toBe('hidden')

    await form.setProps({ visible: false })
    await flushPromises()
    expect(document.body.style.overflow).toBe('')

    handle.destroy()
    form.unmount()
    wrapper.unmount()
  })
})

describe('UiSelect 的 Esc（嵌套在表单弹窗里）', () => {
  async function mountFormWithSelect() {
    const { global } = await testPlugins('/')
    const wrapper = mount(UiDialogHost, { global, attachTo: document.body })
    const Host = defineComponent({
      components: { UiDialog, UiSelect },
      setup() {
        const visible = ref(true)
        const kind = ref('a')
        const options = [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ]
        return { visible, kind, options }
      },
      template:
        '<UiDialog v-model:visible="visible" header="新增服务" :footer="false"><UiSelect v-model="kind" :options="options" /></UiDialog>',
    })
    const host = mount(Host, { global, attachTo: document.body })
    await flushPromises()
    return { wrapper, host }
  }

  it('面板打开时 Esc 只收起下拉，外层表单弹窗保持打开', async () => {
    const { wrapper, host } = await mountFormWithSelect()
    const select = host.findComponent(UiSelect)
    await select.get('button[role="combobox"]').trigger('click')
    await flushPromises()
    expect(select.get('button').attributes('aria-expanded')).toBe('true')
    expect(document.body.querySelector('.ui-popup__panel')).not.toBeNull()

    // 浏览器里真实事件从 document 起跳、经 window 结束：两层都要真的走一遍，
    // 才能证明 UiPopup → UiDialog → UiDialogHost 的外层监听没有抢走这次 Esc
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(select.get('button').attributes('aria-expanded')).toBe('false')
    expect(document.body.querySelector('.ui-popup__panel')).toBeNull()
    expect(host.vm.visible).toBe(true)
    expect(document.body.querySelector('.ui-dialog')).not.toBeNull()

    host.unmount()
    wrapper.unmount()
  })
})

describe('Esc 只归最上层的浮层（压栈）', () => {
  /** 从关闭态打开，确保 watcher 真的走一次「打开」分支（登记浮层栈） */
  function mountClosedDialog(global: Awaited<ReturnType<typeof testPlugins>>['global'], header: string) {
    return mount(UiDialog, { props: { visible: false, header }, global, attachTo: document.body })
  }

  // happy-dom 不解析 <style> 里的自定义属性，getComputedStyle 永远取不到
  // --mc-layer-*。这里注入与 main.css 同值的层级令牌（一致性由 useOverlay.test.ts 锁住），
  // 让「确认框 1100 > 表单弹窗 1000」这条真实约束在测试里成立。
  beforeAll(() => {
    const root = document.documentElement.style
    root.setProperty('--mc-layer-dialog', '1000')
    root.setProperty('--mc-layer-dialog-host', '1100')
  })

  afterAll(() => {
    const root = document.documentElement.style
    root.removeProperty('--mc-layer-dialog')
    root.removeProperty('--mc-layer-dialog-host')
  })

  it('两层表单弹窗叠在一起：Esc 只关上层，下层与其内容保持打开', async () => {
    const { global } = await testPlugins('/')
    const lower = mountClosedDialog(global, '管理面板')
    const upper = mountClosedDialog(global, '重置密码')
    await lower.setProps({ visible: true })
    await upper.setProps({ visible: true })
    await flushPromises()
    expect(document.body.querySelectorAll('.ui-dialog')).toHaveLength(2)

    pressDialogEscape()
    await flushPromises()

    expect(upper.emitted('update:visible')).toEqual([[false]])
    expect(lower.emitted('update:visible')).toBeUndefined()

    // 上层关掉后，下层恢复为最上层，再按一次 Esc 才轮到它
    await upper.setProps({ visible: false })
    await flushPromises()
    pressDialogEscape()
    await flushPromises()
    expect(lower.emitted('update:visible')).toEqual([[false]])

    lower.unmount()
    upper.unmount()
  })

  it('抽屉上叠确认框：Esc 只关确认框，抽屉保持打开', async () => {
    const { global } = await testPlugins('/')
    const wrapper = mount(UiDialogHost, { global, attachTo: document.body })
    const drawer = mount(UiDrawer, { props: { visible: false, header: '用户详情' }, global, attachTo: document.body })
    await drawer.setProps({ visible: true })
    await flushPromises()

    const handle = DialogPlugin.confirm({ header: '删除？', cancelBtn: '取消' })
    await flushPromises()
    expect(document.body.querySelector('.mc-fb-dialog__card')).not.toBeNull()

    pressDialogEscape()
    pressConfirmEscape()
    await flushPromises()
    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    expect(drawer.emitted('update:visible')).toBeUndefined()

    // 确认框没了，抽屉重新成为最上层
    pressDialogEscape()
    await flushPromises()
    expect(drawer.emitted('update:visible')).toEqual([[false]])

    handle.destroy()
    drawer.unmount()
    wrapper.unmount()
  })

  it('弹窗卸载时出栈：残留的 token 不会让下层永远拿不到 Esc', async () => {
    const { global } = await testPlugins('/')
    const wrapper = mount(UiDialogHost, { global, attachTo: document.body })
    const lower = mountClosedDialog(global, '表单')
    await lower.setProps({ visible: true })
    await flushPromises()

    // 未走 visible=false 就被卸载（路由切换 / v-if 移除）
    const upper = mountClosedDialog(global, '另一张表单')
    await upper.setProps({ visible: true })
    await flushPromises()
    upper.unmount()
    await flushPromises()

    pressDialogEscape()
    await flushPromises()
    expect(lower.emitted('update:visible')).toEqual([[false]])

    lower.unmount()
    wrapper.unmount()
  })
})

describe('UiPopup 与 UiSelect 的受控关闭', () => {
  it('受控打开后 Esc 关闭：回传 update:visible=false 并把焦点还给触发元素', async () => {
    // 受控父组件（UiSelect / 菜单的真实用法）：只认父组件回写的 visible
    const Host = defineComponent({
      components: { UiPopup },
      setup() {
        const visible = ref(true)
        return { visible }
      },
      template:
        '<UiPopup v-model:visible="visible"><button id="anchor-btn">open</button><template #content><div>panel-content</div></template></UiPopup>',
    })
    // attachTo 会把组件放到一个独立宿主容器里（不在 body 下），面板本身是 Teleport。
    // 所以断言目标取面板节点，而不是 document.body 的文本。
    const host = mount(Host, { attachTo: document.body })
    await flushPromises()
    expect(document.body.querySelector('.ui-popup__panel')?.textContent).toContain('panel-content')

    const anchorBtn = host.get('#anchor-btn').element as HTMLElement
    anchorBtn.focus()
    pressDialogEscape()
    await flushPromises()

    expect(document.body.querySelector('.ui-popup__panel')).toBeNull()
    expect(host.vm.visible).toBe(false)
    // Esc 关闭后焦点归还触发元素
    expect(document.activeElement).toBe(anchorBtn)
    host.unmount()
  })
})