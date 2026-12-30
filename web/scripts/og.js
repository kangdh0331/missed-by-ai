// 링크를 보낼 때 보이는 그림(og.png)을 첫 화면과 물건마다 만든다. 컴퓨터에 있는 크롬으로 찍는다.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { cardAnswers } from '../src/pick.js'

const preview = process.argv.includes('--preview')
const dist = new URL('../dist/', import.meta.url)
const { items } = JSON.parse(
  readFileSync(new URL(`../data/items${preview ? '.preview' : ''}.json`, import.meta.url), 'utf8'),
)
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// 화면에 쓰는 얼굴을 그대로 쓴다. faces[AI 번호][손 들었으면 1]
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' })
const { default: Face } = await vite.ssrLoadModule('/src/Face.vue')
const faces = await Promise.all(
  [0, 1, 2, 3, 4, 5].map((i) =>
    Promise.all([false, true].map((on) => renderToString(createSSRApp(Face, { i, on })))),
  ),
)
await vite.close()

const css = `
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; color: #1d1b16; word-break: keep-all; font: 400 30px/1.2 Jua, 'Noto Sans KR'; }
.card { display: none; width: 1200px; height: 630px; background: #ffd02b; }
.card.on { display: flex; flex-direction: column; }
svg { display: block; overflow: visible; }
svg .arm { transform-origin: 62px 62px; transform: rotate(150deg); }
svg.on .arm { transform: none; }
.top { position: relative; padding: 34px 60px 26px; }
.top b { position: absolute; right: 60px; bottom: 36px; font-size: 32px; font-weight: 400; }
.top h1 { font-size: 72px; font-weight: 400; line-height: 1.14; }
.list { flex: 1; background: #fff; padding: 14px 60px 0; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 28px; height: 96px; }
.name { flex: 1; min-width: 0; font-size: 46px; white-space: nowrap; }
.name.two { white-space: normal; line-height: 1.15; }
.name.cut { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.who { display: flex; gap: 6px; }
.who svg { width: 66px; }
.foot { display: flex; justify-content: space-between; background: #fff; padding: 0 60px 26px; font-size: 27px; }
.home { padding: 76px 64px 0; }
.home h1 { font-size: 124px; font-weight: 400; line-height: 1.1; }
.home p { font-size: 48px; margin-top: 18px; }
.home .who { margin-top: auto; padding-bottom: 40px; justify-content: space-between; }
.home .who svg { width: 160px; }`

const home = `<section class="card home"><h1>AI가 빼놓은 답</h1><p>받은 추천 답을 붙여 넣으면<br>빠진 제품을 찾아 드려요</p>
<div class="who">${faces.map((f, i) => f[i === 0 ? 0 : 1]).join('')}</div></section>`

const card = (item) => {
  const rows = cardAnswers(item).map(
    (a) => `<div class="row"><div class="name">${esc(a.name)}</div>
<div class="who">${item.asked.map((ai) => faces[ai][a.by.includes(ai) ? 1 : 0]).join('')}</div></div>`,
  )
  return `<section class="card"><div class="top"><h1>${esc(item.item)} 추천,<br>이 답도 들었나요?</h1><b>AI가 빼놓은 답</b></div>
<div class="list">${rows.join('')}</div>
<div class="foot"><span>손 든 AI가 한 답이에요 (${item.week} 주)</span><span>출처: GenRank.com</span></div></section>`
}

const NO_FONT = '글꼴을 받지 못했습니다'
const html = `<!doctype html><html lang="ko"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&family=Noto+Sans+KR:wght@700&display=block">
<style>${css}</style>${home}${items.map(card).join('')}
<script>
const cards = [...document.querySelectorAll('.card')]
async function show(n) {
  document.querySelector('.card.on')?.classList.remove('on')
  cards[n].classList.add('on')
  await document.fonts.load('30px Jua', cards[n].textContent)
  await document.fonts.ready
  if (![...document.fonts].some((f) => f.family.includes('Jua') && f.status === 'loaded')) return '${NO_FONT}'
  for (const name of cards[n].querySelectorAll('.name')) {
    let size = 46
    while (name.scrollWidth > name.clientWidth && size > 36) name.style.fontSize = --size + 'px'
    if (name.scrollWidth > name.clientWidth) name.classList.add('two')
    // 매주 자동으로 돌기 때문에, 이름 하나가 길다고 배포를 멈추지 않고 끝을 줄인다.
    if (name.scrollWidth > name.clientWidth || name.offsetHeight > 96) name.classList.add('cut')
  }
  const title = cards[n].querySelector('h1')
  if (title.offsetHeight > 280 || title.scrollWidth > title.clientWidth) return '제목이 칸을 넘습니다: ' + title.textContent
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  return ''
}
</script></html>`

const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p))
if (!chrome) throw new Error('공유 그림을 만들 크롬이 없습니다. CHROME_PATH에 위치를 적어 주세요.')

const work = mkdtempSync(join(tmpdir(), 'og-'))
writeFileSync(join(work, 'cards.html'), html)
const browser = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'profile')}`,
  '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630', 'about:blank',
])
try {
  const address = await new Promise((done, fail) => {
    let log = ''
    browser.stderr.on('data', (d) => {
      log += d
      const found = log.match(/DevTools listening on (ws:\S+)/)
      if (found) done(found[1])
    })
    browser.on('error', fail)
    browser.on('exit', () => fail(new Error(`크롬이 바로 꺼졌습니다.\n${log}`)))
    setTimeout(() => fail(new Error(`크롬이 켜지지 않습니다.\n${log}`)), 30000).unref()
  })
  const socket = new WebSocket(address)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  const waiting = new Map()
  let loaded
  let count = 0
  socket.onmessage = ({ data }) => {
    const { id, method, result, error } = JSON.parse(data)
    if (method === 'Page.loadEventFired') loaded?.()
    const call = waiting.get(id)
    waiting.delete(id)
    if (error) call?.fail(new Error(error.message))
    else call?.done(result)
  }
  let sessionId
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      waiting.set(++count, { done, fail })
      socket.send(JSON.stringify({ id: count, method, params, sessionId }))
    })
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  ;({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }))
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false })
  // 글꼴을 한 번 못 받았다고 배포가 멈추면 그 주의 새 답이 올라가지 않으므로 몇 번 다시 연다.
  for (let turn = 1; ; turn++) {
    const pageLoaded = new Promise((done) => (loaded = done))
    await send('Page.navigate', { url: `file:///${join(work, 'cards.html').replaceAll('\\', '/').replace(/^\//, '')}` })
    await pageLoaded
    const { result } = await send('Runtime.evaluate', { expression: 'show(0)', awaitPromise: true })
    if (result.value !== NO_FONT || turn === 4) break
    await new Promise((done) => setTimeout(done, turn * 5000))
  }
  for (const [n, item] of [null, ...items].entries()) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `show(${n})`, awaitPromise: true })
    if (exceptionDetails || result.value) throw new Error(result.value || exceptionDetails.exception?.description)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    const dir = new URL(item ? `q/${item.slug}/` : '', dist)
    mkdirSync(dir, { recursive: true })
    writeFileSync(new URL('og.png', dir), Buffer.from(data, 'base64'))
  }
  await send('Browser.close').catch(() => {})
  console.log(`공유 그림 ${items.length + 1}개: ${fileURLToPath(dist)}`)
} finally {
  if (browser.exitCode === null) {
    const gone = new Promise((done) => browser.once('exit', done))
    browser.kill()
    await gone
  }
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch {
    // 임시 폴더를 못 지워도 그림은 이미 만들어졌다.
  }
}
process.exit(0)
