/**
 * 测试里读取源码/样式真源文本。
 *
 * 为什么不用 `import '...?raw'`：vitest 默认把 CSS 当空字符串处理
 * （实测 `main.css?raw`、`?inline` 都拿到长度 0），会让「令牌都有定义」
 * 这类断言变成空集恒真。vitest 跑在 Node 里，直接按文件系统读取，
 * 路径相对 web 根目录（与本文件固定的相对位置）解析，不依赖 cwd。
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

/** web 根目录：src/test/read-source.ts → web/ */
const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

export function readSource(relFromWebRoot: string): string {
  return readFileSync(resolve(WEB_ROOT, relFromWebRoot), 'utf8')
}

/** 把 `?raw` 之类的查询串去掉，返回仓库内相对路径 */
export function cleanPath(id: string): string {
  return id.replace(/\?.*$/, '')
}