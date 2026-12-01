/// <reference types="vite/client" />

// `?raw` 是 Vite 的内置查询（vite/client 已声明）。这里不重复声明：
// 全局兜底的 `declare module '*?raw'` 会把 Vite 的类型收窄成 universal 版本，
// 让 `import x from './a.vue?raw'` 报「Cannot find name」。Node 内置模块只在测试里用，
// 由 src/test/global.d.ts 显式声明（scope 限定在 src/test，不影响生产代码）。