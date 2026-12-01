#!/usr/bin/env node
/**
 * UI 冒烟（构建产物）：守卫 / 渲染 / 窄屏 / 无致命运行时错误。
 *
 * 用法（在 web/ 下，需已 npm run build）：
 *   npm run smoke
 *   node scripts/verify-auth-flow.mjs [端口=5199]
 *
 * 检查项：
 * 1. 匿名访问 `/`、`/services` 被登录守卫重定向到 `/login?redirect=…`（Hub 面板没有公开首页）
 * 2. 登录 / 注册页渲染出表单控件
 * 3. 390px 窄屏无横向溢出
 * 4. 无致命运行时错误（Vue 解析失败 / TypeError / 动态 import 失败等）
 *
 * 登录成功 / 失败要连真实后端，属于另一类验收，这里不做（静态服务没有 /api 代理）。
 *
 * playwright 不在本仓库依赖里（本机通过 NODE_PATH 解析，工作流运行器负责提供）。
 * 解析不到时以退出码 2 明确报告「未运行」，绝不冒充通过。
 * 截图写到 .zcode/visual-check/（gitignore）。
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const webDir = path.resolve(import.meta.dirname, '..')
const root = path.join(webDir, 'dist')

const args = process.argv.slice(2)
let port = 5199
for (const a of args) {
  if (/^\d+$/.test(a)) port = Number(a)
}

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.log('DIST_MISSING ' + root + '（先 npm run build）')
  process.exit(2)
}

/** 与 vite preview 同语义的静态服务：命中文件就回文件，其余一律回 index.html（SPA 回退） */
const staticCode = `
const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path');
const root = ${JSON.stringify(root)};
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.html': 'text/html', '.ico': 'image/x-icon', '.webp': 'image/webp' };
http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const f = path.join(root, u);
  if (u !== '/' && f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) {
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(fs.readFileSync(path.join(root, 'index.html')));
}).listen(${port}, () => console.log('READY'));
`

const require = createRequire(path.join(webDir, 'package.json'))
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  console.log('PLAYWRIGHT_UNAVAILABLE：本机解析不到 playwright，冒烟未运行（退出码 2，不是通过）')
  process.exit(2)
}

const outDir = path.join(webDir, '.zcode', 'visual-check')
fs.mkdirSync(outDir, { recursive: true })

const server = spawn(process.execPath, ['-e', staticCode], { stdio: ['ignore', 'pipe', 'pipe'] })
let serverErr = ''
server.stderr.on('data', (d) => {
  serverErr += String(d)
})

const ready = await new Promise((resolve) => {
  server.stdout.once('data', () => resolve(true))
  setTimeout(() => resolve(false), 5000)
})
if (!ready) {
  console.log('SERVER_FAILED ' + serverErr.slice(0, 300))
  server.kill()
  process.exit(1)
}

const results = []
function note(name, ok, detail) {
  results.push({ name, ok })
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''))
}

const base = 'http://127.0.0.1:' + port
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text())
  })

  // 1. 匿名守卫：面板所有页面都需要登录
  for (const from of ['/', '/services']) {
    await page.goto(base + from, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const u = new URL(page.url())
    const guarded = u.pathname === '/login' && u.searchParams.get('redirect') === from
    note(`匿名访问 ${from} 被守卫到 /login?redirect=${from}`, guarded, u.pathname + u.search)
  }
  await page.screenshot({ path: path.join(outDir, 'hub-login-anonymous.png') })

  // 2. 登录 / 注册页渲染
  await page.goto(base + '/login', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const loginInputs = await page.locator('input:visible').count()
  note('登录页渲染出表单控件', loginInputs >= 2, loginInputs + ' 个可见输入框')
  await page.screenshot({ path: path.join(outDir, 'hub-login.png') })

  await page.goto(base + '/register', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const regInputs = await page.locator('input:visible').count()
  note('注册页渲染出表单控件', regInputs >= 3, regInputs + ' 个可见输入框')
  await page.screenshot({ path: path.join(outDir, 'hub-register.png') })

  // 3. 窄屏：390px 下无横向溢出
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  note('390px 窄屏无横向溢出', !overflow, overflow ? '出现横向滚动' : '')
  await page.screenshot({ path: path.join(outDir, 'hub-register-390.png') })

  // 4. 致命运行时错误
  const fatal = errors.filter(
    (e) => /TypeError|ReferenceError|is not a function|Cannot read|Failed to resolve component|Failed to fetch dynamically/.test(e),
  )
  note('无致命运行时错误', fatal.length === 0, fatal.slice(0, 3).join(' | ').slice(0, 400))
} catch (e) {
  note('流程执行', false, String(e).slice(0, 300))
} finally {
  await browser.close()
  server.kill()
}

const failed = results.filter((r) => !r.ok)
console.log('AUTH_FLOW_RESULT ' + JSON.stringify({ passed: results.length - failed.length, failed: failed.length }))
process.exit(failed.length === 0 ? 0 : 1)