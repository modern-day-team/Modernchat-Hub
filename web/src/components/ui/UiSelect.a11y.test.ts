import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import UiSelect from './UiSelect.vue'

pinZh()

const options = [
  { label: '全部角色', value: '' },
  { label: '管理员', value: 'admin' },
]

afterEach(() => {
  document.body.innerHTML = ''
})

async function mountSelect(props: Record<string, unknown> = {}) {
  const { global } = await testPlugins('/')
  const wrapper = mount(UiSelect, { props: { modelValue: '', options, ...props }, global })
  await flushPromises()
  return wrapper
}

describe('UiSelect 读屏字段名', () => {
  it('aria-label 落到触发器（role=combobox）', async () => {
    const wrapper = await mountSelect({ ariaLabel: '角色筛选' })
    const trigger = wrapper.get('[role="combobox"]')
    expect(trigger.attributes('aria-label')).toBe('角色筛选')
    wrapper.unmount()
  })

  it('labelledby 指向外部可见标签', async () => {
    document.body.insertAdjacentHTML('beforeend', '<span id="field-label">服务类型</span>')
    const wrapper = await mountSelect({ labelledby: 'field-label' })
    expect(wrapper.get('[role="combobox"]').attributes('aria-labelledby')).toBe('field-label')
    wrapper.unmount()
  })

  it('triggerId 落在触发器上（可与 <label for> 配对）', async () => {
    const wrapper = await mountSelect({ triggerId: 'role-filter' })
    expect(wrapper.get('[role="combobox"]').attributes('id')).toBe('role-filter')
    wrapper.unmount()
  })

  it('字段名只落在 button 上：包装锚点 span 不承载可访问名', async () => {
    const wrapper = await mountSelect({ ariaLabel: '角色筛选', triggerId: 'tid' })
    const anchor = wrapper.get('.ui-popup__anchor')
    expect(anchor.attributes('aria-label')).toBeUndefined()
    expect(anchor.attributes('id')).toBeUndefined()
    wrapper.unmount()
  })

  it('invalid 时触发器标记 aria-invalid 与错误边框类', async () => {
    const wrapper = await mountSelect({ invalid: true })
    const trigger = wrapper.get('[role="combobox"]')
    expect(trigger.attributes('aria-invalid')).toBe('true')
    expect(trigger.classes()).toContain('border-danger')
    wrapper.unmount()
  })

  it('清除按钮有可访问名，选中值后出现', async () => {
    const wrapper = await mountSelect({ modelValue: 'admin', clearable: true })
    const clear = wrapper.get('[role="button"][aria-label="清除"]')
    expect(clear.attributes('title')).toBe('清除')
    await clear.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    wrapper.unmount()
  })
})