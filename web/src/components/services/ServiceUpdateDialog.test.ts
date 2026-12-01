import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { servicesApi } from '@/api'
import { DialogPlugin, mcDialog } from '@/components/ui/feedback'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import type { ServiceInstance } from '@/types'
import ServiceUpdateDialog from './ServiceUpdateDialog.vue'

pinZh()

const inst: ServiceInstance = {
  id: 3,
  name: 'SSO',
  baseUrl: 'https://sso.example.com',
  kind: 'modernchat-sso',
  authType: 'none',
  hasToken: false,
  healthPath: '/api/health',
  versionPath: '/api/v1/version',
  enabled: true,
  lastStatus: 'ok',
  lastVersion: '1.0.0',
  createdAt: '2026-11-01T00:00:00Z',
}

async function mountDialog() {
  const { global } = await testPlugins('/services')
  const wrapper = mount(ServiceUpdateDialog, { props: { visible: true, instance: inst }, global, attachTo: document.body })
  await flushPromises()
  return wrapper
}

/** 弹窗内容由 UiDialog Teleport 到 body（Transition 未关闭）：按文本在文档里找按钮 */
function buttonByText(text: string): HTMLButtonElement | undefined {
  return [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent?.trim() === text,
  )
}

afterEach(() => {
  mcDialog.visible = false
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ServiceUpdateDialog', () => {
  it('开始更新是危险动作：先 danger 确认，确认后才调用 update/start', async () => {
    vi.spyOn(servicesApi, 'updateStatus').mockResolvedValue({ available: true, busy: false, phase: 'idle' })
    const start = vi.spyOn(servicesApi, 'updateStart').mockResolvedValue({ started: true })
    const confirm = vi.spyOn(DialogPlugin, 'confirm')
    const wrapper = await mountDialog()

    const btn = buttonByText('开始更新')!
    expect(btn.disabled).toBe(false)
    btn.click()
    await flushPromises()
    expect(start).not.toHaveBeenCalled()
    expect(confirm.mock.calls[0]![0]).toMatchObject({ theme: 'danger', header: '开始更新' })
    expect(confirm.mock.calls[0]![0].body).toContain('SSO')

    await confirm.mock.calls[0]![0].onConfirm?.()
    await flushPromises()
    expect(start).toHaveBeenCalledWith(3)
    wrapper.unmount()
  })

  it('进行中 / 不支持在线更新：开始按钮禁用', async () => {
    vi.spyOn(servicesApi, 'updateStatus').mockResolvedValue({ available: true, busy: true, phase: 'pulling' })
    const wrapper = await mountDialog()
    const btn = buttonByText('开始更新')!
    expect(btn.disabled).toBe(true)
    expect(document.body.textContent).toContain('更新进行中')
    wrapper.unmount()
  })

  it('状态加载失败：面板内错误可重试（不是只 toast 后留白）', async () => {
    const status = vi
      .spyOn(servicesApi, 'updateStatus')
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ available: false, busy: false, phase: 'n/a' })
    const wrapper = await mountDialog()
    const alert = document.body.querySelector('[role="alert"]')
    expect(alert).toBeTruthy()
    const retry = [...alert!.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('重试'),
    )!
    retry.click()
    await flushPromises()
    expect(status).toHaveBeenCalledTimes(2)
    expect(document.body.textContent).toContain('不支持在线更新')
    wrapper.unmount()
  })

  it('关闭时停止轮询（不再调用 update/status）', async () => {
    vi.useFakeTimers()
    const status = vi.spyOn(servicesApi, 'updateStatus').mockResolvedValue({ available: true, busy: false, phase: 'idle' })
    const wrapper = await mountDialog()
    const calls = status.mock.calls.length
    vi.advanceTimersByTime(3000)
    await flushPromises()
    expect(status.mock.calls.length).toBeGreaterThan(calls)

    await wrapper.setProps({ visible: false })
    const afterClose = status.mock.calls.length
    vi.advanceTimersByTime(9000)
    await flushPromises()
    expect(status.mock.calls.length).toBe(afterClose)
    wrapper.unmount()
  })
})