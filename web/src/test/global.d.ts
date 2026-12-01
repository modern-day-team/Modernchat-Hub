/**
 * 测试目录的 Node 内置模块声明。
 *
 * tsconfig.app.json 没有 `types: ["node"]`（前端代码不应看到 Node 全局），
 * 但单测需要直接读令牌/样式真源（happy-dom 不解析样式，--td-* 定义与浮层层级
 * 只能验文本；vitest 的 CSS 处理会把 `?raw`/`?inline` 读成空字符串）。
 * 只声明这里实际用到的入口，且只在 src/test/** 生效。
 */
declare module 'node:fs' {
  function readFileSync(path: string | URL, encoding: 'utf8'): string
  export { readFileSync }
}

declare module 'node:path' {
  function resolve(...segments: string[]): string
  function dirname(path: string): string
  export { resolve, dirname }
}

declare module 'node:url' {
  function fileURLToPath(url: string | URL): string
  export { fileURLToPath }
}