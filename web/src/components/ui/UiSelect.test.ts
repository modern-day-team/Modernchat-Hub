import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { pinZh } from './test-helpers'
import UiSelect from './UiSelect.vue'

/**
 * UiSelect 替代原生 <select> 后必须自己提供 select 的键盘与读屏语义：
 * combobox ↔ listbox ↔ option 的关联、方向键移动、Enter 选中、清除。
 * 只测行为（aria 状态与 emitted 值），不测内部实现。
 */
pinZh()

const options = [
  { label: '通用', value: 'generic' },
  { label: 'Modernchat', value: 'modernchat' },
  { label: '停用项', value: 'off', disabled: true },
]

afterEach(() => {
  document.body.innerHTML = ''
})

function mountSelect(props: Record<string, unknown> = {}) {
  // UiSelect 现在用 useAppI18n（清除按钮的可访问名），需要真实 i18n 插件
  return mount(UiSelect, {
    props: { modelValue: 'generic', options, ...props },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
}

describe('UiSelect', () => {
  it('触发器是 combobox，并用 aria-controls 指向 listbox、aria-activedescendant 指向高亮项', async () => {
    const wrapper = mountSelect()
    const trigger = wrapper.get('button[role="combobox"]')
    expect(trigger.attributes('aria-expanded')).toBe('false')

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()

    expect(trigger.attributes('aria-expanded')).toBe('true')
    const listbox = document.getElementById(trigger.attributes('aria-controls')!)!
    expect(listbox.getAttribute('role')).toBe('listbox')
    const active = document.getElementById(trigger.attributes('aria-activedescendant')!)!
    expect(active.getAttribute('role')).toBe('option')
    // 打开时高亮当前选中的项
    expect(active.textContent?.trim()).toBe('通用')
    expect(active.getAttribute('aria-selected')).toBe('true')
    wrapper.unmount()
  })

  it('listbox 的直接子节点都是选项行，跳过的 disabled 项不会被方向键选中', async () => {
    const wrapper = mountSelect()
    const trigger = wrapper.get('button[role="combobox"]')
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    // 第二项；再按一次应跳过 disabled 的第三项、回到第一项
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    const active2 = document.getElementById(trigger.attributes('aria-activedescendant')!)!
    expect(active2.textContent?.trim()).toBe('Modernchat')
    expect(active2.getAttribute('aria-disabled')).toBeNull()

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    const active3 = document.getElementById(trigger.attributes('aria-activedescendant')!)!
    expect(active3.textContent?.trim()).toBe('通用')
    wrapper.unmount()
  })

  it('Enter 选中当前高亮项并回传 change，面板收起', async () => {
    const wrapper = mountSelect()
    const trigger = wrapper.get('button[role="combobox"]')
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await trigger.trigger('keydown', { key: 'Enter' })
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['modernchat'])
    expect(wrapper.emitted('change')?.at(-1)).toEqual(['modernchat'])
    expect(trigger.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('点击选项选中；点击禁用项无反应', async () => {
    const wrapper = mountSelect()
    await wrapper.get('button[role="combobox"]').trigger('click')
    await flushPromises()

    const rows = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
    rows[2]!.click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    rows[1]!.click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['modernchat'])
    wrapper.unmount()
  })

  it('clearable：清除回传空值，且清除键不进 Tab 序（不会在 combobox 内形成第二个焦点环）', async () => {
    const wrapper = mountSelect({ clearable: true })
    const clear = wrapper.get('[role="button"][aria-label="清除"]')
    expect(clear.attributes('tabindex')).toBe('-1')
    await clear.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    wrapper.unmount()
  })
})