import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { servicesApi } from '@/api'
import { mcDialog } from '@/components/ui/feedback'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import AnnouncePanel from './AnnouncePanel.vue'

pinZh()

async function mountPanel(session = 1) {
  const { global } = await testPlugins('/services')
  const wrapper = mount(AnnouncePanel, { props: { serviceId: 9, session }, global })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  mcDialog.visible = false
  vi.restoreAllMocks()
})

describe('AnnouncePanel（公告确认流程）', () => {
  it('空内容提交：内联错误，不弹确认、不发请求', async () => {
    const announce = vi.spyOn(servicesApi, 'adminAnnounce')
    const wrapper = await mountPanel()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('#ops-announce-error').text()).toBe('请输入公告内容')
    expect(mcDialog.visible).toBe(false)
    expect(announce).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('有内容提交：先弹确认（mcDialog），确认后才发送并清空草稿', async () => {
    const announce = vi.spyOn(servicesApi, 'adminAnnounce').mockResolvedValue({ ok: true, recipients: 12 })
    const wrapper = await mountPanel()
    await wrapper.get('textarea').setValue('今晚 22:00 维护')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(announce).not.toHaveBeenCalled()
    expect(mcDialog.visible).toBe(true)
    expect(mcDialog.header).toBe('全站公告')
    expect(mcDialog.body).toContain('所有在线用户')

    // 与 UiDialogHost 相同的交互：确认 → 回调 → 调用点 destroy
    const { dialogInternals } = await import('@/components/ui/feedback')
    dialogInternals.onConfirmClick()
    await flushPromises()
    expect(announce).toHaveBeenCalledWith(9, '今晚 22:00 维护')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')
    wrapper.unmount()
  })

  it('超长内容：内联错误', async () => {
    const wrapper = await mountPanel()
    const long = 'a'.repeat(1001)
    await wrapper.get('textarea').setValue(long)
    // maxlength 只在用户输入时生效；直接赋值模拟粘贴后程序化写入
    const el = wrapper.get('textarea').element as HTMLTextAreaElement
    el.value = long
    await wrapper.get('textarea').trigger('input')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('#ops-announce-error').text()).toBe('公告最多 1000 字')
    wrapper.unmount()
  })
})