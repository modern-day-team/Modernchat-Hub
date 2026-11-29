import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { MotionPlugin } from '@vueuse/motion'

import App from './App.vue'
import router from './router'
import i18n from './i18n'

// 样式全量引入（与主仓库同一姿势，体积仅数十 KB 且避免漏样式）；
// 组件一律在 SFC 内按需 import（不 app.use(TDesign)），否则整库无法 tree-shake。
import 'tdesign-vue-next/es/style/index.css'
import './assets/main.css'
// 栅格系统（与主仓库 web/src/assets/grid.css 逐字节相同）
import './assets/grid.css'
// UnoCSS 工具类最后引入
import 'virtual:uno.css'

const app = createApp(App)

app.use(createPinia())
app.use(i18n)
app.use(router)
app.use(MotionPlugin) // v-motion 声明式动效指令（按需使用，无全局副作用）

app.mount('#app')
