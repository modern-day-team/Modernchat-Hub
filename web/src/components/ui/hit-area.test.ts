import { describe, expect, it } from 'vitest'

import { readSource } from '@/test/read-source'

/**
 * 触控目标 ≥44px：小按钮的视觉底框可以更小，但命中区必须外扩到 44×44。
 * 这里锁住 UnoCSS 的两个快捷类定义（小按钮 / 图标按钮都靠它们），
 * 以及 UiMessageHost 等「接进去就会违规」的位置。
 */
const uno = readSource('uno.config.ts')

describe('44px 命中区快捷类', () => {
  it('hit-44 在上下左右各外扩 ≥8px（28px 高的按钮 → ≥44px）', () => {
    const m = uno.match(/'hit-44':\s*'([^']+)'/)
    expect(m).toBeTruthy()
    const cls = m![1]!
    expect(cls).toContain('after:absolute')
    expect(cls).toContain('after:top--8px')
    expect(cls).toContain('after:bottom--8px')
    expect(cls).toContain('after:left--8px')
    expect(cls).toContain('after:right--8px')
    // 只做命中区，不改变布局（不参与栅格 / 不撑高容器）
    expect(cls).toContain('after:content-[""]')
  })

  it('hit-44-square 居中放大到至少 44×44（28/32px 图标按钮）', () => {
    const m = uno.match(/'hit-44-square':\s*'([^']+)'/)
    expect(m).toBeTruthy()
    const cls = m![1]!
    expect(cls).toContain('after:min-w-44px')
    expect(cls).toContain('after:min-h-44px')
    expect(cls).toContain('after:left-50%')
    expect(cls).toContain('after:top-50%')
  })
})

describe('Use sites', () => {
  it('UiButton 带命中区类（small 28px / 图标按钮都有 44px 命中区）', () => {
    const btn = readSource('src/components/ui/UiButton.vue')
    expect(btn).toContain('hit-44')
    expect(btn).toContain('hit-44-square')
  })

  it('命中区伪元素不接收指针事件（不遮挡相邻按钮）', () => {
    expect(uno).toContain('after:pointer-events-none')
  })

  it('UiInput / UiSelect 的清除键都有命中区与可访问名', () => {
    const input = readSource('src/components/ui/UiInput.vue')
    expect(input).toContain('hit-44-square')
    expect(input).toMatch(/:aria-label="t\('common\.clear'\)"/)
    const select = readSource('src/components/ui/UiSelect.vue')
    expect(select).toContain('hit-44-square')
    expect(select).toContain(':aria-label="t(\'common.clear\')"')
  })

  it('UiTooltip 字号走 --mc-fs-sm，不再写 12px', () => {
    const tip = readSource('src/components/ui/UiTooltip.vue')
    expect(tip).toMatch(/font-size:\s*var\(--mc-fs-sm\)/)
    expect(tip).not.toMatch(/font-size:\s*12px/)
  })
})
