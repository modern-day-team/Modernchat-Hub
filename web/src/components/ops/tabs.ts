/**
 * 运营弹窗页签的键盘行为（WAI-ARIA Tabs：自动激活 + 方向键 / Home / End + 焦点跟随）。
 *
 * 抽成纯函数：外壳只负责把键盘事件转成「下一个页签」，焦点与激活由同一处逻辑决定，
 * 不会出现「焦点动了但面板没换」或反过来的半套实现。
 */
export type OpsTabKey = 'plugins' | 'announce' | 'audits' | 'settings'

export const OPS_TABS: readonly OpsTabKey[] = ['plugins', 'announce', 'audits', 'settings']

/** 处理一次按键：返回下一个页签；不是页签导航键时返回 null（Tab 键交还给焦点环） */
export function nextTabOnKey(current: OpsTabKey, key: string): OpsTabKey | null {
  const n = OPS_TABS.length
  const i = Math.max(0, OPS_TABS.indexOf(current))
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return OPS_TABS[(i + 1) % n]!
    case 'ArrowLeft':
    case 'ArrowUp':
      return OPS_TABS[(i - 1 + n) % n]!
    case 'Home':
      return OPS_TABS[0]!
    case 'End':
      return OPS_TABS[n - 1]!
    default:
      return null
  }
}

/** 页签 / 面板的 DOM id（aria-controls ↔ aria-labelledby 必须成对） */
export const tabId = (k: OpsTabKey) => `ops-tab-${k}`
export const panelId = (k: OpsTabKey) => `ops-panel-${k}`