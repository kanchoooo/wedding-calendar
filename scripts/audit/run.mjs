// 레이아웃 전수 검사: 모든 화면 × 창 크기 · 거친 자료(긴 이름·띄어쓰기 없는 글·큰 금액) · 결과 test-output/audit/
// 사용법: node scripts/audit/run.mjs [크기들 예: 1040x680,1280x820,1680x1050]
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const electron = require('electron')
const sizes = (process.argv[2] ?? '1040x680,1280x820,1680x1050').split(',')
const root = resolve('test-output/audit')
rmSync(root, { recursive: true, force: true })
mkdirSync(root, { recursive: true })
const seed = readFileSync('scripts/shots/seed.js', 'utf8')
const check = readFileSync('scripts/audit/check.js', 'utf8')
const ROUTES = [
  'home', 'calendar', 'calendar#list', 'calendar#timeline', 'checklist', 'checklist/venue.tour', 'checklist/c.LONGITEM', 'wedding-date', 'wedding-date#detail',
  'pick', 'pick/hall', 'pick/hall#table', 'pick/hall/albHallDEMO', 'pick/hall/LONGVENDOR', 'pick/dress/albDressDEMO', 'pick/meeting',
  'records', 'records/recVenueDEMO', 'records/summary', 'budget', 'budget#cats', 'budget#schedule', 'budget#share', 'guests', 'guests#gift', 'guests#plan', 'guests#excel', 'calendar#phone',
  'chat', 'chat#emoji', 'fairs', 'tools', 'tools/guestbook', 'faq', 'faq#open', 'settings', 'search/웨딩', 'wedding-date'
]
const ONLY = process.env.AUDIT_ONLY ? new RegExp(process.env.AUDIT_ONLY) : null
const MINI = { '380x600': ['mini/panel/today', 'mini/panel/chat', 'mini/panel/add/event', 'mini/panel/add/expense', 'mini/panel/add/todo', 'mini/panel/add/link'], '440x700': ['mini/chat'], '360x480': ['mini/chat'] }
const LONG = `
window.__seedLong = async () => {
  const api = window.api
  const me = (await api.info()).dev
  await api.dbSetMany([
    { col: 'albums', id: 'LONGVENDOR', patch: { name: '더그랜드아펠가모웨딩컨벤션센터광화문본점라벤더홀', type: 'hall', status: 'contact', meal: 129000, minGuests: 450, rental: 12500000, mood: '아주긴분위기설명이띄어쓰기없이계속이어지는경우를시험합니다아주긴분위기설명', parking: '광화문역 2번 출구에서 도보 3분, 주차 500대 무료 2시간', pros: '좋은 점이 아주 많아요. '.repeat(8), contact: '010-1234-5678 김지현 실장님 (평일 10시~19시)' } },
    { col: 'checklist', id: 'c.LONGITEM', patch: { custom: true, stage: 'venue', title: '아주아주긴체크리스트항목이름이띄어쓰기없이들어간경우를시험합니다', from: 60, to: 30, order: 905, memo: 'https://example.com/'.padEnd(140, 'x') } },
    { col: 'expenses', id: 'LONGEXP', patch: { title: '웨딩홀 잔금 (식대 450명 + 대관료 + 꽃장식 업그레이드 + 폐백실)', amount: 1234567890, cat: 'cat.venue', kind: 'balance', due: '2027-10-09', paid: false, payer: 'groomFamily', discount: 12345678, service: '원판 무료' } },
    { col: 'guests', id: 'LONGGUEST', patch: { name: '남궁민수정아름다운', side: 'bride', relation: '대학교 동아리 선배님의 친구', group: '서울대학교 웨딩플래닝 동아리 12기', count: 3, gift: 1000000 } },
    { col: 'chat', id: 'LONGCHAT', patch: { by: 'demoPartner01', kind: 'text', text: '띄어쓰기없는아주긴메시지띄어쓰기없는아주긴메시지띄어쓰기없는아주긴메시지 https://example.com/very/long/path/that/goes/on/and/on/and/on?query=wedding-hall-review-2027-autumn' } },
    { col: 'events', id: 'LONGEV', patch: { title: '아주긴일정이름띄어쓰기없이드레스가봉및본식리허설', date: '2026-12-22', time: '오후 2시 30분', who: 'both' } },
    { col: 'records', id: 'LONGREC', patch: { kind: 'studio', name: '아주긴스튜디오이름포토그래피웨딩스냅앤필름', total: 987654321, date: '2027-04-12', balanceDate: '2027-04-12' } }
  ])
}`
let issues = {}
let pending = sizes.length + Object.keys(MINI).length
const done = () => {
  if (--pending) return
  writeFileSync(join(root, 'issues.json'), JSON.stringify(issues, null, 1))
  const n = Object.values(issues).reduce((s, l) => s + l.length, 0)
  console.log(`\n검사 끝: 문제 ${n}개 · ${join(root, 'issues.json')}`)
  setTimeout(() => process.exit(0), 300)
  for (const [k, l] of Object.entries(issues)) if (l.length) console.log(`- ${k}: ${l.map((o) => `${o.t} ${o.el} ${o.x ?? ''} (${o.d})`).slice(0, 6).join(' | ')}`)
}
function launch(size, routes, tag) {
  const steps = routes
    .map((r) => {
      const [route, mode] = r.split('#')
      let act = ''
      if (mode === 'list') act = `document.querySelectorAll('.seg button')[1]?.click()`
      if (mode === 'timeline') act = `document.querySelectorAll('.seg button')[2]?.click()`
      if (mode === 'detail') act = `document.querySelector('.wdt-pick')?.click()`
      if (mode === 'table') act = `[...document.querySelectorAll('.seg button')].find(b=>b.textContent==='나란히 비교')?.click()`
      if (mode === 'cats') act = `document.querySelectorAll('.seg button')[1]?.click()`
      if (mode === 'schedule') act = `document.querySelectorAll('.seg button')[2]?.click()`
      if (mode === 'share') act = `document.querySelectorAll('.seg button')[3]?.click()`
      if (mode === 'gift') act = `document.querySelectorAll('.seg')[0]?.querySelectorAll('button')[2]?.click()`
      if (mode === 'plan') act = `document.querySelectorAll('.seg')[0]?.querySelectorAll('button')[1]?.click()`
      if (mode === 'excel') act = `[...document.querySelectorAll('.btn')].find(b=>b.textContent.trim().startsWith('엑셀'))?.click()`
      if (mode === 'phone') act = `[...document.querySelectorAll('.btn')].find(b=>b.textContent.includes('휴대폰 달력으로'))?.click(); await sleep(400); document.querySelector('.phone-list .li')?.click()`
      if (mode === 'emoji') act = `[...document.querySelectorAll('.btn.ghost.icon')].find(b=>b.title==='이모티콘')?.click()`
      if (mode === 'open') act = `document.querySelector('.faq-q')?.click()`
      const name = `${tag}__${r.replace(/[\/#:]/g, '_')}`
      return `  location.hash = ${JSON.stringify(route)}; await sleep(${/fair|faq|tools|pick/.test(route) ? 1300 : 900});
  ${act ? `try { ${act} } catch {} ; await sleep(600);` : ''}
  console.log('[audit] ' + ${JSON.stringify(name)} + ' ' + JSON.stringify(window.__audit()));
  console.log('[shot:' + ${JSON.stringify(name)} + '.png]'); await sleep(500);`
    })
    .join('\n')
  const script = `${seed}\n${LONG}\n${check}\n(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms));\n await window.__seed(); await window.__seedLong(); await sleep(500);\n${steps}\n console.log('[done]') })()`
  const ud = join(root, 'ud-' + tag)
  mkdirSync(ud, { recursive: true })
  writeFileSync(join(ud, 'eval.js'), script)
  const p = spawn(electron, ['out/main/index.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WC_USERDATA: ud, WC_HEADLESS: '1', WC_NO_UPDATE: '1', WC_NO_SYNC: '1', WC_NO_PETS: '1', WC_PLAIN_SECRET: '1', WC_EVAL: join(ud, 'eval.js'), WC_EVAL_DELAY: '600', WC_SHOT_DIR: root, WC_LOG: '1', WC_SIZE: size, WC_TODAY: '' } })
  let buf = ''
  p.stdout.on('data', (b) => {
    buf += b.toString()
    const lines = buf.split('\n')
    buf = lines.pop()
    for (const l of lines) {
      const m = /\[audit\] (\S+) (.*)$/.exec(l)
      if (m) issues[m[1]] = JSON.parse(m[2])
      if (l.includes('[done]')) setTimeout(() => p.kill(), 800)
    }
  })
  p.on('exit', done)
  setTimeout(() => p.kill(), 400000).unref()
}
const pick = (l) => (ONLY ? l.filter((r) => ONLY.test(r)) : l)
pending = sizes.length + Object.values(MINI).filter((r) => pick(r).length).length
for (const s of sizes) launch(s, pick(ROUTES), s)
for (const [s, r] of Object.entries(MINI)) if (pick(r).length) launch(s, pick(r), s)
