import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { servicesApi } from '@/api'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import type { ServiceInstance } from '@/types'
import ServiceFormDialog from './ServiceFormDialog.vue'

pinZh()

const inst: ServiceInstance = {
  id: 4,
  name: '主站',
  baseUrl: 'https://chat.example.com',
  kind: 'modernchat-new',
  authType: 'bearer',
  hasToken: true,
  healthPath: '/api/health',
  versionPath: '/api/version',
  enabled: true,
  lastStatus: 'ok',
  createdAt: '2026-11-01T00:00:00Z',
}

function inputById(id: string) {
  return document.body.querySelector<HTMLInputElement>(`#${id}`)!
}

async function mountForm(instance: ServiceInstance | null = null) {
  const { global } = await testPlugins('/services')
  const wrapper = mount(ServiceFormDialog, { props: { visible: true, instance }, global, attachTo: document.body })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('ServiceFormDialog', () => {
  it('必填校验贴字段：名称与 Base URL 为空时内联报错，不发请求', async () => {
    const create = vi.spyOn(servicesApi, 'create')
    const wrapper = await mountForm()
    const form = document.body.querySelector<HTMLFormElement>('form')!
    form.requestSubmit()
    await flushPromises()
    const errors = [...document.body.querySelectorAll('[role="alert"]')].map((e) => e.textContent?.trim())
    expect(errors).toEqual(['请输入服务名称', '请输入 Base URL'])
    expect(create).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('Base URL 必须以 http(s):// 开头', async () => {
    const wrapper = await mountForm()
    const name = inputById('svc-name')
    name.value = 'x'
    name.dispatchEvent(new Event('input'))
    const url = inputById('svc-base-url')
    url.value = 'chat.example.com'
    url.dispatchEvent(new Event('input'))
    await flushPromises()
    document.body.querySelector<HTMLFormElement>('form')!.requestSubmit()
    await flushPromises()
    expect(document.body.textContent).toContain('Base URL 必须以 http:// 或 https:// 开头')
    wrapper.unmount()
  })

  it('编辑态：凭据不回填，留空提交不带 token；保存成功后关闭并通知页面', async () => {
    const update = vi.spyOn(servicesApi, 'update').mockResolvedValue({ ...inst, name: '主站 2' })
    const wrapper = await mountForm(inst)
    expect(inputById('svc-token').value).toBe('')
    expect(document.body.textContent).toContain('留空表示保持原凭据不变')

    document.body.querySelector<HTMLFormElement>('form')!.requestSubmit()
    await flushPromises()
    expect(update).toHaveBeenCalledWith(4, expect.objectContaining({ name: '主站', token: undefined }))
    expect(wrapper.emitted('saved')?.[0]).toEqual([expect.objectContaining({ name: '主站 2' }), false])
    wrapper.unmount()
  })

  it('服务端错误贴提交按钮上方（内联、不关弹窗）', async () => {
    const { ApiError } = await import('@/api/client')
    vi.spyOn(servicesApi, 'create').mockRejectedValue(new ApiError(400, '服务名称已存在'))
    const wrapper = await mountForm()
    const name = inputById('svc-name')
    name.value = '主站'
    name.dispatchEvent(new Event('input'))
    const url = inputById('svc-base-url')
    url.value = 'https://x.example.com'
    url.dispatchEvent(new Event('input'))
    await flushPromises()
    document.body.querySelector<HTMLFormElement>('form')!.requestSubmit()
    await flushPromises()
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('服务名称已存在')
    expect(wrapper.emitted('update:visible')).toBeUndefined()
    wrapper.unmount()
  })
})