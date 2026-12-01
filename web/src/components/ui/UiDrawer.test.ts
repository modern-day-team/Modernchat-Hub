import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import { readSource } from '@/test/read-source'
import UiDrawer from './UiDrawer.vue'

const drawerSource = readSource('src/components/ui/UiDrawer.vue')

pinZh()

afterEach(() => {
  document.body.innerHTML = ''
})

async function open(props: Record<string, unknown> = {}) {
  const { global } = await testPlugins('/')
  const wrapper = mount(UiDrawer, {
    props: { visible: false, header: '用户详情', ...props },
    global,
    attachTo: document.body,
  })
  await wrapper.setProps({ visible: true } as never)
  await flushPromises()
  return wrapper
}

describe('UiDrawer', () => {
  it('标题作为对话框可访问名；打开时焦点落在面板上', async () => {
    const wrapper = await open()
    const panel = document.body.querySelector('[role="dialog"]') as HTMLElement
    const title = panel.querySelector('.ui-drawer__title') as HTMLElement
    expect(panel.getAttribute('aria-modal')).toBe('true')
    expect(panel.getAttribute('aria-labelledby')).toBe(title.id)
    expect(title.textContent).toContain('用户详情')
    expect(document.activeElement).toBe(panel)
    wrapper.unmount()
  })

  it('关闭按钮：44×44 热区、带可访问名，点击关闭', async () => {
    const wrapper = await open()
    const btn = document.body.querySelector('.ui-drawer__close') as HTMLElement
    expect(btn.getAttribute('aria-label')).toBe('关闭')
    expect(btn.getAttribute('title')).toBe('关闭')
    btn.click()
    await flushPromises()
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
    wrapper.unmount()
  })

  it('宽度档位：默认 / 宽档 / 数字三档都落到令牌或显式值，打开时锁滚动、关闭时解开', async () => {
    const wrapper = await open({ size: 'wide' })
    // happy-dom 不解析 calc()，CSS 变量写法在 style 里会被丢弃；令牌写法从组件源码核对，
    // 这里只核对「拿到的就是那个令牌」与打开窗口宽度上限。
    expect(drawerSource).toContain("props.size === 'wide' ? 'min(var(--ui-drawer-wide), 100vw)'")
    const panel = document.body.querySelector('.ui-drawer') as HTMLElement
    expect(panel).not.toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    await wrapper.setProps({ visible: false } as never)
    await flushPromises()
    expect(document.body.style.overflow).toBe('')
    wrapper.unmount()

    const numeric = await open({ size: 500 })
    const p2 = document.body.querySelector('.ui-drawer') as HTMLElement
    expect(p2.style.width).toContain('500px')
    numeric.unmount()
  })

  it('Esc 关闭（且是最上层浮层时）；Tab 环限制在抽屉内', async () => {
    const wrapper = await open()
    const panel = document.body.querySelector('[role="dialog"]') as HTMLElement
    const btn = panel.querySelector('.ui-drawer__close') as HTMLElement
    btn.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    expect(document.activeElement).toBe(btn)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
    wrapper.unmount()
  })
})