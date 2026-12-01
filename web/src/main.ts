import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import i18n from './i18n'

// 样式：本仓库自管的令牌与栅格（不再引入 TDesign 整库 CSS——组件已全部自研，
// 界面颜色只取 --td-* / --mc-* 变量，变量本身由 UnoCSS 主题与 main.css 提供）。
import './assets/main.css'
// 栅格系统（与主仓库 web/src/assets/grid.css 逐字节相同）
import './assets/grid.css'
// UnoCSS 工具类最后引入
import 'virtual:uno.css'

const app = createApp(App)

app.use(createPinia())
app.use(i18n)
app.use(router)

app.mount('#app')
