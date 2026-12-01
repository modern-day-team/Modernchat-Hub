import { createI18n, useI18n } from 'vue-i18n'

import enUS from './en-US'
import zhCN from './zh-CN'

/**
 * 语言与文案入口。
 *
 * 基准：Modernchat-new/web/src/composables/useAppI18n.ts（以 useAppI18n 提供 t）。
 * Hub 适配：文案仍是本仓库的 zh-CN.ts / en-US.ts；语言选择的持久化键保持 Hub 既有
 * 'hub_lang'，setLang / detectLang / Lang / 默认导出的 i18n 全部保留（顶栏语言开关在用）。
 *
 * 注意：语言状态是模块级 ref，而 useAppI18n 是普通的组合式函数，**只能在 setup 中调用**
 * （它内部依赖当前组件实例的 inject）。异步逻辑需要当前语言时用 currentLang()。
 */
export type Lang = 'zh-CN' | 'en-US'

const LANG_KEY = 'hub_lang'

/** 默认语言：已保存 → 浏览器语言（zh 开头为中文，其余英文）。 */
export function detectLang(): Lang {
  const saved = localStorage.getItem(LANG_KEY)
  if (saved === 'zh-CN' || saved === 'en-US') return saved
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

const i18n = createI18n({
  legacy: false,
  locale: detectLang(),
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})

/** 当前语言（非响应式读取；在 setup 内需要响应式请用 useI18n().locale）。 */
export function currentLang(): Lang {
  return i18n.global.locale.value as Lang
}

/** 切换语言并持久化（顶栏语言开关用）。 */
export function setLang(lang: Lang) {
  localStorage.setItem(LANG_KEY, lang)
  i18n.global.locale.value = lang
}

/**
 * 统一入口：t 取文案；te 给出当前语言下可展示的错误文本。
 *
 * Hub 后端错误统一为中文 {"error"}（ApiError.message）。文案表里若提供同文映射
 * （key 即该中文原文）就取译文，否则原样返回——原样中文也比把键名弹给用户好。
 */
export function useAppI18n() {
  const { t } = useI18n()

  const te = (e: unknown): string => {
    const msg = e instanceof Error ? e.message : String(e ?? '')
    if (!msg || currentLang() === 'zh-CN') return msg
    return i18n.global.te(msg) ? t(msg) : msg
  }

  return { t, te }
}

export { i18n }
export default i18n