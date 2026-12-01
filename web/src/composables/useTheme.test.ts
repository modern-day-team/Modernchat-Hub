import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * useTheme 是模块级单例；每个用例 resetModules 取干净实例。
 * localStorage / matchMedia / documentElement 用 stub 模拟浏览器环境。
 */
let store: Map<string, string>
let attrs: Map<string, string>
const docEl = {
  setAttribute: (k: string, v: string) => void attrs.set(k, v),
  removeAttribute: (k: string) => void attrs.delete(k),
  getAttribute: (k: string) => attrs.get(k) ?? null,
}

let utils: typeof import('vue') | undefined

beforeEach(async () => {
  vi.resetModules()
  // Vue 运行时会在模块内访问全局 document（resolveQueue / createElement）：
  // 模块加载前先把 document stub 好；调 setTheme 前再 ref 一次本用例的新 document
  if (!utils) utils = await import('vue')
  store = new Map()
  attrs = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
  vi.stubGlobal('document', { documentElement: docEl, createElement: () => ({}) })
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useTheme', () => {
  it("setTheme('dark') 写 theme-mode 属性并持久化到 mc_prefs", async () => {
    const { useTheme } = await import('./useTheme')
    useTheme().setTheme('dark')

    expect(attrs.get('theme-mode')).toBe('dark')
    expect(JSON.parse(store.get('mc_prefs') ?? '{}')).toMatchObject({ theme: 'dark' })
  })

  it('切回 light 后 theme-mode 为 light（不保留 dark）', async () => {
    const { useTheme } = await import('./useTheme')
    const theme = useTheme()

    theme.setTheme('dark')
    theme.setTheme('light')

    expect(attrs.get('theme-mode')).toBe('light')
    expect(theme.theme.value).toBe('light')
    expect(JSON.parse(store.get('mc_prefs') ?? '{}')).toMatchObject({ theme: 'light' })
  })
})