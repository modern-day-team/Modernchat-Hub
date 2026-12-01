import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { pinZh, testPlugins } from './test-helpers'
import { DialogPlugin, mcDialog } from './feedback'
import UiDialogHost from './UiDialogHost.vue'

pinZh()

async function mountHost() {
  const { global } = await testPlugins('/')
  const wrapper = mount(UiDialogHost, { global, attachTo: document.body })
  return wrapper
}

afterEach(() => {
  mcDialog.visible = false
  mcDialog.body = ''
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('UiDialogHost', () => {
  it('没有挂载点时 DialogPlugin.confirm 只是改状态（这正是 App.vue 必须挂 host 的原因）', () => {
    const handle = DialogPlugin.confirm({ header: '删除？' })
    expect(mcDialog.visible).toBe(true)
    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    handle.destroy()
  })

  it('挂载后渲染 alertdialog；确认触发 onConfirm（调用点自行 destroy）', async () => {
    const wrapper = await mountHost()
    const onConfirm = vi.fn()
    const handle = DialogPlugin.confirm({
      header: '删除服务',
      body: '确定删除「主站」？',
      theme: 'danger',
      confirmBtn: { content: '删除', theme: 'danger' },
      cancelBtn: '取消',
      onConfirm,
    })
    await flushPromises()

    const card = document.body.querySelector('.mc-fb-dialog__card')!
    expect(card.getAttribute('role')).toBe('alertdialog')
    expect(card.getAttribute('aria-label')).toBe('删除服务')
    expect(card.textContent).toContain('确定删除「主站」？')

    const buttons = [...card.querySelectorAll<HTMLButtonElement>('button')]
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['取消', '删除'])
    buttons[1]!.click()
    await flushPromises()
    expect(onConfirm).toHaveBeenCalledTimes(1)
    // 调用点没 destroy 前弹窗保持（异步确认中不闪退）
    expect(mcDialog.visible).toBe(true)
    handle.destroy()
    await flushPromises()
    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    wrapper.unmount()
  })

  it('取消：先关闭再触发 onCancel / onClose', async () => {
    const wrapper = await mountHost()
    const onCancel = vi.fn()
    const onClose = vi.fn()
    DialogPlugin.confirm({ header: 'h', cancelBtn: '取消', onCancel, onClose })
    await flushPromises()
    const cancel = document.body.querySelector<HTMLButtonElement>('.mc-fb-dialog__card button')!
    cancel.click()
    await flushPromises()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector('.mc-fb-dialog__card')).toBeNull()
    wrapper.unmount()
  })

  it('ESC：只触发 onClose', async () => {
    const wrapper = await mountHost()
    const onClose = vi.fn()
    const onConfirm = vi.fn()
    DialogPlugin.confirm({ header: 'h', onClose, onConfirm })
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('alert 只有一个按钮', async () => {
    const wrapper = await mountHost()
    DialogPlugin.alert({ header: '新密码', body: 'abc' })
    await flushPromises()
    const buttons = document.body.querySelectorAll('.mc-fb-dialog__card button')
    expect(buttons).toHaveLength(1)
    wrapper.unmount()
  })
})