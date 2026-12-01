import { defineConfig, presetWind3, presetIcons } from 'unocss'

/**
 * UnoCSS 配置（与主仓库 Modernchat-new 同体系）
 *
 * 颜色值全部指向产品的 CSS 变量（--td-* / --mc-*），因此：
 * - 亮/暗主题切换自动生效（变量由 TDesign 主题体系维护）
 * - 原子类与手写样式取同一套色值，未来可整站换肤
 *
 * 用法示例：`bg-surface text-ink-2 border-line rounded-lg px-3 py-2`
 * 图标示例：`<i class="i-lucide-eye" />`（任意 Iconify 图标集按需加载，颜色继承 currentColor）
 */
export default defineConfig({
  presets: [
    presetWind3(),
    presetIcons({ scale: 1.15, extraProperties: { display: 'inline-block', 'vertical-align': 'middle' } }),
  ],
  theme: {
    colors: {
      // 品牌
      brand: 'var(--td-brand-color)',
      'brand-hover': 'var(--td-brand-color-hover)',
      'brand-active': 'var(--td-brand-color-active)',
      'brand-light': 'var(--td-brand-color-light)',
      // 文本
      ink: 'var(--td-text-color-primary)',
      'ink-2': 'var(--td-text-color-secondary)',
      'ink-3': 'var(--td-text-color-placeholder)',
      'ink-4': 'var(--td-text-color-disabled)',
      // 表面
      surface: 'var(--td-bg-color-container)',
      page: 'var(--td-bg-color-page)',
      hover: 'var(--td-bg-color-container-hover)',
      active: 'var(--td-bg-color-container-active)',
      line: 'var(--mc-hairline)',
      // 表单控件边框：白卡片上的输入框用 hairline 会隐形，需更明显的一档
      'line-strong': 'color-mix(in srgb, var(--td-text-color-primary) 18%, transparent)',
      // 语义
      danger: 'var(--td-error-color)',
      success: 'var(--td-success-color)',
      warning: 'var(--td-warning-color)',
      info: 'var(--td-brand-color)',

      // ===== 带透明度的衍生档位 =====
      // 上面的色值都是 CSS 变量，UnoCSS 的 `/12` 透明度修饰对 var() 无效：
      // `bg-success/12` 会退化成实心色，配合同色文字就变成「看不见的字」。
      // 所以这里用 color-mix 预先把常用档位算好（主仓库同值）。
      'brand-soft': 'color-mix(in srgb, var(--td-brand-color) 10%, transparent)',
      'brand-line': 'color-mix(in srgb, var(--td-brand-color) 40%, transparent)',
      'brand-line-strong': 'color-mix(in srgb, var(--td-brand-color) 50%, transparent)',
      // 焦点环与手写 CSS 同取 --mc-brand-ring（实心品牌色），不再出现第二套 45% 档
      'brand-ring': 'var(--mc-brand-ring)',
      'danger-soft': 'color-mix(in srgb, var(--td-error-color) 12%, transparent)',
      'danger-line': 'color-mix(in srgb, var(--td-error-color) 40%, transparent)',
      'danger-line-strong': 'var(--td-error-color)',
      'success-soft': 'color-mix(in srgb, var(--td-success-color) 12%, transparent)',
      'success-line': 'color-mix(in srgb, var(--td-success-color) 40%, transparent)',
      'warning-soft': 'color-mix(in srgb, var(--td-warning-color) 12%, transparent)',
      'warning-line': 'color-mix(in srgb, var(--td-warning-color) 40%, transparent)',
    },
    // 圆角统一走 main.css 的 --mc-radius-*（与主仓库一致，避免两套圆角口径）
    borderRadius: {
      sm: 'var(--mc-radius-sm)',
      DEFAULT: 'var(--mc-radius-md)',
      md: 'var(--mc-radius-md)',
      lg: 'var(--mc-radius-lg)',
      xl: 'var(--mc-radius-xl)',
      pill: '999px',
    },
    // 与产品既有的节奏对齐（4 的倍数）
    spacing: {
      px: '1px',
    },
  },
  shortcuts: {
    // 面板（卡片/浮层）统一观感
    'ui-panel': 'bg-surface border border-line rounded-lg',
    // 次要说明文字
    'ui-hint': 'text-[12px] leading-[1.45] text-ink-3',
    // 表单字段标签
    'ui-label': 'text-[13px] text-ink-2',
    // 触控目标 ≥44px：底框可以更小，命中区用透明伪元素外扩到 44×44
    // （small 按钮 28px + 上下各 8px；左右各 8px）
    'hit-44': 'relative after:absolute after:content-[""] after:pointer-events-none after:left--8px after:right--8px after:top--8px after:bottom--8px',
    // 图标按钮：居中放大到至少 44×44，保证 28/32px 的方块也有 44×44 命中区
    'hit-44-square': 'relative after:absolute after:content-[""] after:pointer-events-none after:left-50% after:top-50% after:-translate-x-50% after:-translate-y-50% after:min-w-44px after:min-h-44px',
  },
  // 扫描范围（默认已覆盖 src，这里显式声明避免 node_modules 误扫）
  content: {
    pipeline: {
      include: [/\.(vue|ts|html)($|\?)/],
    },
  },
})
