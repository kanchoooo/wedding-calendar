// 웨딩엑스포 /app/upload (관제 관리자가 만든 실제 쪽) ↔ PC 앱 시험
// 사용법: node scripts/e2e/site-upload.mjs [쪽 주소 앞부분]   기본 = 테일넷 미리보기
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const electron = require('electron')
const BASE = process.argv[2] ?? 'https://macmini.tail26a4eb.ts.net:8447/app/upload'
const root = resolve('test-output/site-upload')
rmSync(root, { recursive: true, force: true })
mkdirSync(join(root, 'shots'), { recursive: true })
const lib = readFileSync('scripts/e2e/lib.js', 'utf8')
const t0 = Date.now()
const sec = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5)
const kids = []
function run(name, args, env, script) {
  if (script) writeFileSync(join(root, name + '.js'), script)
  const p = spawn(electron, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } })
  kids.push(p)
  p.out = ''
  const on = (b) => {
    p.out += b.toString()
    for (const l of b.toString().split('\n')) if (/\[e2e\]|\[phone\]|\[page\]|\[shot\]/.test(l) && !/stun_port|webrtc/.test(l)) console.log(`${sec()} ${name} ${l.replace(/^\[renderer:\w+\] /, '')}`)
  }
  p.stdout.on('data', on)
  p.stderr.on('data', on)
  p.until = (re, ms) => new Promise((res, rej) => { const iv = setInterval(() => { const m = re.exec(p.out); if (m) { clearInterval(iv); res(m) } }, 300); setTimeout(() => { clearInterval(iv); rej(new Error(`${name}: ${re} 못 봄`)) }, ms) })
  return p
}
let ok = false
try {
  const pc = run('PC', ['out/main/index.js'], { WC_USERDATA: join(root, 'pc'), WC_HEADLESS: '1', WC_NO_UPDATE: '1', WC_PLAIN_SECRET: '1', WC_LOG: '1', WC_EVAL: join(root, 'pc.js'), WC_SHOT_DIR: join(root, 'shots') }, lib + `
;(async () => {
  const { api, log, sleep, waitFor, rows } = window.__e2e
  await api.localSet({ onboarded: true })
  await api.dbSet('albums', 'albSite', { name: '아펠가모 광화문', type: 'hall' })
  await sleep(500)
  log('upload ' + (await api.uploadOpen()))
  if (!(await waitFor(() => rows('photos').length >= 2, 240000))) return log('FAIL photos ' + rows('photos').length)
  await sleep(1000)
  log('got ' + JSON.stringify(rows('photos').map((p) => [p.album, p.name, p.size])))
  log('albums ' + JSON.stringify(rows('albums').map((a) => a.name)))
})()`)
  const code = (await pc.until(/upload https:\/\/wedding-expo\.kr\/app\/upload#(WCU1-[A-Za-z0-9_-]{43})/, 60000))[1]
  const phoneJs = `
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const log = (t) => console.log('[phone] ' + t)
  const q = (s) => document.querySelector(s)
  log('title ' + document.title + ' · hash left=' + JSON.stringify(location.hash))
  // 앨범 목록이 올 때까지
  let sel = null
  for (let i = 0; i < 240 && !sel; i++) { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent.includes('아펠가모'))); if (s) sel = s; else await sleep(500) }
  if (!sel) { log('FAIL no album list · body=' + document.body.innerText.slice(0, 300)); return }
  log('albums ' + [...sel.options].map((o) => o.textContent).join(' | '))
  console.log('[shot:phone-ready.png]'); await sleep(600)
  sel.value = [...sel.options].find((o) => o.textContent.includes('아펠가모')).value
  sel.dispatchEvent(new Event('change', { bubbles: true }))
  const mk = async (w, h, c) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { x.fillStyle = 'hsl(' + (i % 360) + ',50%,60%)'; x.fillRect(Math.random() * w, Math.random() * h, 6, 6) } return new Promise((r) => cv.toBlob((b) => r(new File([b], 'IMG_' + c.slice(1) + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9)) }
  const files = [await mk(2000, 1500, '#c9a68f'), await mk(1600, 1200, '#8ea596')]
  const input = document.querySelector('input[type=file]')
  for (let i = 0; i < 60 && input.disabled; i++) await sleep(500)
  const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
  log('picked ' + files.map((f) => f.name + ':' + f.size).join(', '))
  await sleep(15000)
  console.log('[shot:phone-done.png]'); await sleep(800)
  log('done · page says: ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300))
})()`
  writeFileSync(join(root, 'phone.js'), phoneJs)
  run('PHONE', ['scripts/e2e/phone-main.cjs'], { PHONE_URL: BASE + '#' + code, PHONE_JS: join(root, 'phone.js'), PHONE_SHOT_DIR: join(root, 'shots') })
  const got = await pc.until(/\[e2e\] got (\[.*\])/, 260000)
  const list = JSON.parse(got[1])
  ok = list.length >= 2 && list.every((p) => p[0] === 'albSite' && p[2] > 10000)
  console.log(ok ? `✓ 실제 /app/upload 쪽 → PC 앱: 사진 ${list.length}장이 고른 앨범에 들어옴` : `✗ 받은 것: ${got[1]}`)
} catch (e) {
  console.log('✗ ' + (e.message ?? e))
} finally {
  await new Promise((r) => setTimeout(r, 1500))
  for (const k of kids) k.kill()
}
process.exit(ok ? 0 : 1)
