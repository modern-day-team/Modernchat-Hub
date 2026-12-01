import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * feedback.ts 是模块级单例；每个用例 resetModules 拿到干净状态，
 * 并伪时钟控制 TTL 出队（不依赖 DOM 渲染）。
 */
let fb: typeof import('./feedback')

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers()
  // feedback.ts 用 window.setTimeout 做 TTL 出队（需要浏览器环境）
  vi.stubGlobal('window', { setTimeout })
  fb = await import('./feedback')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('MessagePlugin', () => {
  it('success / error 入队，3200ms 后出队', () => {
    fb.MessagePlugin.success('已保存')
    fb.MessagePlugin.error('保存失败')
    expect(fb.mcMessages.map((m) => [m.kind, m.text])).toEqual([
      ['success', '已保存'],
      ['error', '保存失败'],
    ])

    vi.advanceTimersByTime(3199)
    expect(fb.mcMessages).toHaveLength(2)

    vi.advanceTimersByTime(1)
    expect(fb.mcMessages).toHaveLength(0)
  })

  it('超过上限（6 条）时丢弃最早的，只保留最新 6 条', () => {
    for (let i = 1; i <= 8; i += 1) fb.MessagePlugin.info(`第 ${i} 条`)
    expect(fb.mcMessages).toHaveLength(6)
    expect(fb.mcMessages.map((m) => m.text)).toEqual([
      '第 3 条',
      '第 4 条',
      '第 5 条',
      '第 6 条',
      '第 7 条',
      '第 8 条',
    ])
  })
})

describe('DialogPlugin.confirm', () => {
  it('返回 { destroy }，destroy 幂等', () => {
    const handle = fb.DialogPlugin.confirm({ header: '删除服务？' })
    expect(typeof handle.destroy).toBe('function')
    expect(fb.mcDialog.visible).toBe(true)
    expect(fb.mcDialog.header).toBe('删除服务？')

    handle.destroy()
    expect(fb.mcDialog.visible).toBe(false)

    // 第二次 destroy 不应抛错，也不应改变已关闭的状态
    expect(() => handle.destroy()).not.toThrow()
    expect(fb.mcDialog.visible).toBe(false)
  })
})