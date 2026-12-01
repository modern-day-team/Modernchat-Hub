import { describe, expect, it } from 'vitest'

import { readSource } from '@/test/read-source'

/**
 * 令牌一致性（单测锁住「设计准则只取令牌」里最容易回退的几条）：
 * - 焦点环只有一个来源 --mc-brand-ring，且必须是不透明色（叠在遮罩/浅卡片上 ≥3:1）；
 * - Uno 的 ring-brand-ring 与手写 outline 指向同一令牌；
 * - UiSelect 的触发器拿到真正的字段名（aria-label / aria-labelledby 至少其一）；
 * - 抽屉关闭按钮 44×44 且有焦点环。
 * 断言失败时打印命中的原文，方便定位是哪一行回退。
 */
const mainCss = readSource('src/assets/main.css')
const unoCfg = readSource('uno.config.ts')
const drawer = readSource('src/components/ui/UiDrawer.vue')
const select = readSource('src/components/ui/UiSelect.vue')

function cssVar(name: string): string | undefined {
  return mainCss.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim()
}

describe('焦点环令牌', () => {
  it('--mc-brand-ring 存在且是实心品牌色（不允许半透明档）', () => {
    const v = cssVar('--mc-brand-ring')
    expect(v, '--mc-brand-ring 必须在 main.css 定义').toBeTruthy()
    expect(v).toBe('var(--td-brand-color)')
    // 24% / 45% 这类半透明值叠在遮罩上是 1.5–2:1，键盘用户看不见
    expect(v).not.toMatch(/transparent|rgba\(/)
  })

  it('主题辅助令牌在亮/暗两套里都有定义（暗色下 hairline-strong 不能悬空）', () => {
    // 主题辅助令牌段的亮色块以 --mc-text-faint 开头（前面是 :root 选择器），
    // 暗色块从紧接着的下一个 theme-mode='dark' 块开始。
    // 用 search 而不是带引号的 indexOf 字面量：仓库里单引号/双引号写法都可能出现。
    const helperStart = mainCss.indexOf('--mc-text-faint')
    expect(helperStart, '找不到主题辅助令牌段').toBeGreaterThan(0)
    const darkOffset = mainCss.slice(helperStart).search(/theme-mode=(['"])dark\1/)
    expect(darkOffset, '主题辅助令牌段缺少暗色块').toBeGreaterThan(0)
    const lightHelpers = mainCss.slice(helperStart, helperStart + darkOffset)
    const dark = mainCss.slice(helperStart + darkOffset)
    // 名字后必须是冒号：否则 --mc-hairline 会命中 --mc-hairline-strong，定义缺失也会假通过
    const declared = (block: string, name: string) =>
      new RegExp(String.raw`(^|[^-\w])` + name + String.raw`:\s*[^;]+;`).test(block)
    for (const name of ['--mc-hairline', '--mc-hairline-strong', '--mc-app-pattern', '--mc-brand-ring']) {
      expect(declared(lightHelpers, name), `${name} 亮色块`).toBe(true)
    }
    for (const name of ['--mc-hairline', '--mc-hairline-strong', '--mc-app-pattern', '--mc-shadow-1', '--mc-shadow-2']) {
      expect(declared(dark, name), `${name} 暗色块`).toBe(true)
    }
    // 反向自检：只有 -strong 时，普通档必须判为缺失。
    // 值与主题无关（只验证名字边界），这里取任意合法 CSS 值，避免测试里出现原生颜色字面量
    expect(declared('  --mc-hairline-strong: var(--mc-hairline);\n', '--mc-hairline')).toBe(false)
    // 浮层层级令牌必须存在（缺失时 UiDialog / UiDrawer / 确认框会静默回退硬编码值）
    for (const name of [
      '--mc-z-float',
      '--mc-z-modal',
      '--mc-z-modal-host',
      '--mc-z-notice',
      '--mc-z-hint',
      '--mc-layer-dialog',
      '--mc-layer-dialog-host',
    ]) {
      expect(mainCss, name).toMatch(new RegExp(`${name}:\\s*\\d+;`))
    }
  })

  it('Uno 的 ring-brand-ring 与手写 CSS 同取 --mc-brand-ring（全站一套焦点样式）', () => {
    expect(unoCfg).toMatch(/'brand-ring':\s*'var\(--mc-brand-ring\)'/)
    expect(unoCfg).not.toMatch(/brand-ring':\s*color-mix/)
  })

  it('所有手写 focus-visible 轮廓都取 --mc-brand-ring，不再写死色值', () => {
    const files = ['src/assets/auth.css', 'src/assets/main.css', 'src/components/ui/UiDrawer.vue']
    for (const f of files) {
      const src = readSource(f)
      for (const m of src.matchAll(/focus-visible[^{]*\{[^}]*outline:\s*[^;]+;/g)) {
        expect(m[0], `${f}: ${m[0]}`).toContain('var(--mc-brand-ring)')
      }
    }
  })
})

describe('触控目标', () => {
  it('抽屉关闭按钮 44×44，带 aria-label / title 与焦点环', () => {
    expect(drawer).toMatch(/\.ui-drawer__close\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s)
    expect(drawer).toMatch(/class="ui-drawer__close"[\s\S]{0,200}:aria-label="t\('common\.close'\)"[\s\S]{0,120}:title="t\('common\.close'\)"/)
    expect(drawer).toMatch(/\.ui-drawer__close:focus-visible\s*\{[^}]*var\(--mc-brand-ring\)/s)
  })

  it('抽屉壳里不再有裸 px 间距（gap / padding / 头部字号走令牌）', () => {
    const style = drawer.slice(drawer.indexOf('<style'))
    expect(style).not.toMatch(/(gap|padding(-[a-z]+)?|font-size):\s*[0-9.]+px/)
  })

  it('UiSelect 把字段名直接绑在 role=combobox 的按钮上，并带 44px 命中区', () => {
    expect(select).toMatch(/role="combobox"\s+:id="triggerId"\s+:aria-label="ariaLabel"\s+:aria-labelledby="labelledby"/)
    expect(select).toMatch(/hit-44/)
  })

  it('服务表单的两个下拉都给了字段名（labelledby 指向可见标签）', () => {
    const form = readSource('src/components/services/ServiceFormDialog.vue')
    expect(form).toContain(':labelledby="\'svc-kind-label\'"')
    expect(form).toContain(':labelledby="\'svc-auth-label\'"')
  })
})