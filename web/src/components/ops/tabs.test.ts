import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import { OPS_TABS, nextTabOnKey, panelId, type OpsTabKey } from './tabs'

// 面板进入时都会请求目标端；这里只测页签结构，请求永远挂起即可（不产生真实网络）
vi.mock('@/api', () => {
  const pending = () => new Promise(() => {})
  return {
    servicesApi: {
      adminPlugins: pending,
      adminAudits: pending,
      adminSettings: pending,
      adminAnnounce: pending,
    },
  }
})

import ServiceOpsDialog from '@/components/admin/ServiceOpsDialog.vue'
import type { ServiceInstance } from '@/types'

pinZh()

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function inst(): ServiceInstance {
  return {
    id: 7,
    name: '主站',
    baseUrl: 'https://chat.example.com',
    kind: 'modernchat-new',
    authType: 'bearer',
    hasToken: true,
    healthPath: '/api/health',
    versionPath: '/api/version',
    enabled: true,
    lastStatus: 'ok',
    lastVersion: '0.5.0',
    lastCheckAt: '2026-11-30T00:00:00Z',
    createdAt: '2026-11-01T00:00:00Z',
  }
}

describe('页签键盘规则（纯函数）', () => {
  it('方向键循环，Home / End 跳首尾，其余键不拦', () => {
    expect(nextTabOnKey('plugins', 'ArrowRight')).toBe('announce')
    expect(nextTabOnKey('settings', 'ArrowRight')).toBe('plugins')
    expect(nextTabOnKey('plugins', 'ArrowLeft')).toBe('settings')
    expect(nextTabOnKey('audits', 'ArrowDown')).toBe('settings')
    expect(nextTabOnKey('announce', 'ArrowUp')).toBe('plugins')
    expect(nextTabOnKey('audits', 'Home')).toBe('plugins')
    expect(nextTabOnKey('plugins', 'End')).toBe('settings')
    expect(nextTabOnKey('plugins', 'Tab')).toBeNull()
    expect(nextTabOnKey('plugins', 'Enter')).toBeNull()
    expect(OPS_TABS).toHaveLength(4)
  })
})

/** 页签与面板都在 UiDialog 的 Teleport 里（挂到 body），查询 document 而不是 wrapper */
function tabsInDom() {
  return Array.from(document.body.querySelectorAll<HTMLElement>('[role="tab"]'))
}

function domWrapper(el: HTMLElement | undefined) {
  if (!el) throw new Error('页签未渲染')
  return new DOMWrapper(el)
}

describe('ServiceOpsDialog 页签语义', () => {
  async function mountDialog() {
    const { global } = await testPlugins('/')
    const wrapper = mount(ServiceOpsDialog, {
      props: { visible: true, instance: inst() },
      global,
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  it('每个 tab 的 aria-controls 都能在 DOM 中找到 role=tabpanel，且回指该 tab', async () => {
    const wrapper = await mountDialog()
    const tabs = tabsInDom().map((el) => domWrapper(el))
    expect(tabs).toHaveLength(4)
    for (const tab of tabs) {
      const controls = tab.attributes('aria-controls')
      const id = tab.attributes('id')
      expect(controls).toBeTruthy()
      expect(id).toBeTruthy()
      expect(controls).toBe(panelId(tabKeyOf(tab)))
      // tabpanel 在 body 里（UiDialog Teleport 到 body）
      const panel = document.body.querySelector(`[role="tabpanel"][id="${controls}"]`)
      expect(panel, `缺少 id=${controls} 的 tabpanel`).not.toBeNull()
      expect(panel!.getAttribute('aria-labelledby')).toBe(id)
    }
    wrapper.unmount()
  })

  it('方向键切换页签并让焦点跟到新页签；roving tabindex 只有激活项为 0', async () => {
    const wrapper = await mountDialog()
    const tabs = () => tabsInDom().map((el) => domWrapper(el))
    expect(tabs().map((t) => t.attributes('tabindex'))).toEqual(['0', '-1', '-1', '-1'])

    await tabs()[0]!.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(tabs()[1]!.attributes('aria-selected')).toBe('true')
    expect(tabs()[1]!.attributes('tabindex')).toBe('0')
    expect(tabs()[0]!.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(tabs()[1]!.element)

    // 继续往右：announce → audits → settings
    const active = () => tabs().findIndex((t) => t.attributes('aria-selected') === 'true')
    await tabs()[active()]!.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    await tabs()[active()]!.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(tabs()[3]!.attributes('aria-selected')).toBe('true')

    // 循环：在最后一个再往右回到第一个
    await tabs()[active()]!.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(tabs()[0]!.attributes('aria-selected')).toBe('true')

    // End 跳到最后一个
    await tabs()[active()]!.trigger('keydown', { key: 'End' })
    await flushPromises()
    expect(tabs()[3]!.attributes('aria-selected')).toBe('true')
    wrapper.unmount()
  })

  it('切换页签后对应的 tabpanel 可见，其余隐藏（v-show），内容只渲染当前页签', async () => {
    const wrapper = await mountDialog()
    const panelOf = (k: OpsTabKey) => document.body.querySelector(`[role="tabpanel"][id="${panelId(k)}"]`) as HTMLElement
    expect(panelOf('plugins').style.display).not.toBe('none')
    expect(panelOf('audits').style.display).toBe('none')

    await domWrapper(tabsInDom()[2]).trigger('click')
    await flushPromises()
    expect(panelOf('audits').style.display).not.toBe('none')
    expect(panelOf('plugins').style.display).toBe('none')
    wrapper.unmount()
  })

  /** 从 tab 的 DOM id 反推页签键（id 形如 ops-tab-audits） */
  function tabKeyOf(tab: { attributes: (n: string) => string | undefined }): OpsTabKey {
    return (tab.attributes('id') ?? '').replace(/^ops-tab-/, '') as OpsTabKey
  }
})