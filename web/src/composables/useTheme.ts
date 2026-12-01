import { computed, ref } from 'vue'

/**
 * 主题（亮/暗/跟随系统）。
 *
 * 语义对齐 Modernchat-new/web/src/stores/prefs.ts 的 theme 部分：
 * - 偏好持久化到 localStorage 的 "mc_prefs"（JSON，项目组跨仓库同源键）；
 * - 解析结果写到 documentElement 的 theme-mode 属性，TDesign 按它切亮暗变量；
 * - "auto" 跟随 prefers-color-scheme，系统切换时实时生效。
 *
 * 与基准的差异（Hub 适配）：保留 Hub 既有的 useTheme() / initTheme 导出形状；
 * 不做主题色 <meta name="theme-color"> 改写（Hub 页面没有移动端地址栏配色需求）。
 */

export type Theme = 'auto' | 'light' | 'dark'

/** 偏好存储键（跨仓库同源） */
export const PREFS_KEY = 'mc_prefs'

interface StoredPrefs {
  theme?: Theme
  [key: string]: unknown
}

function isTheme(v: unknown): v is Theme {
  return v === 'auto' || v === 'light' || v === 'dark'
}

function readPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as StoredPrefs) : {}
  } catch {
    // 隐私模式禁用 / 被写成非 JSON：视为无偏好，不打断启动
    return {}
  }
}

/** 写回偏好：只替换 theme 字段，保留其他偏好（跨仓库同键共享） */
function writeTheme(theme: Theme) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), theme }))
  } catch {
    // 配额满 / 隐私模式：本次会话内仍生效，下次启动回退默认
  }
}

function systemDark(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false
}

// 模块级单例状态：多个组件拿到的是同一份偏好
const theme = ref<Theme>('auto')
const darkQuery = ref(false)

const resolved = computed<'light' | 'dark'>(() =>
  theme.value === 'auto' ? (darkQuery.value ? 'dark' : 'light') : theme.value,
)

/**
 * 经 docEl() 惰性访问 document：模块加载时不触碰 DOM，
 * 这样启动顺序（main.ts 先 initTheme 再 mount）与测试环境都无需预置全局。
 */
function docEl() {
  return document.documentElement
}

function apply() {
  docEl().setAttribute('theme-mode', resolved.value)
}

/** 设置主题并持久化；立即应用到 documentElement */
export function setTheme(t: Theme) {
  theme.value = t
  writeTheme(t)
  apply()
}

/** 三态循环：跟随系统 → 亮 → 暗 → 跟随系统 */
export function cycleTheme() {
  const order: Theme[] = ['auto', 'light', 'dark']
  setTheme(order[(order.indexOf(theme.value) + 1) % order.length]!)
}

/**
 * 启动时调用一次：读偏好、写 theme-mode、监听系统主题变化。
 * 幂等（重复调用不会重复注册监听，因为只在首次 init 时挂载）。
 */
let initialized = false
export function initTheme() {
  if (initialized) return
  initialized = true

  const saved = readPrefs().theme
  theme.value = isTheme(saved) ? saved : 'auto'
  darkQuery.value = systemDark()
  apply()

  if (typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      darkQuery.value = e.matches
      if (theme.value === 'auto') apply()
    })
  }
}

/** 组合式入口（与 Hub 既有 useTheme 同形） */
export function useTheme() {
  return {
    /** 用户偏好：auto / light / dark */
    theme,
    /** 实际生效：light / dark */
    resolved,
    setTheme,
    cycleTheme,
    initTheme,
  }
}