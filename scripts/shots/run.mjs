// 화면 찍기: 견본 자료를 넣은 새 userData 로 앱을 숨은 창으로 띄워 여러 화면을 찍는다 (시험 전용)
// 사용법: node scripts/shots/run.mjs [화면1,화면2,…]   → test-output/shots/<화면>.png
//   화면 이름 = 라우트 (예: home, checklist/venue.tour, calendar). 「onboarding」은 처음 설정 화면.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const electron = require('electron')
// 단계는 「 ;; 」로 나눈다. eval:코드 = 화면 조작 · snap:이름 = 지금 화면 찍기 · 나머지 = 그 화면으로 가서 찍기
const routes = (process.argv[2] ?? 'onboarding ;; home ;; checklist/venue.tour').split(' ;; ').map((x) => x.trim()).filter(Boolean)
const out = resolve('test-output/shots')
const ud = resolve('test-output/ud-shots')
const ud0 = resolve('test-output/shots-tmp')
mkdirSync(ud0, { recursive: true })
rmSync(ud, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
// 견본 홀투어 사진: art-src/demo-hall-*.png 를 작은 jpg 로 줄여 data URL 로 넣는다 (없으면 단색 그림)
const demo = ['lobby', 'ceremony', 'bride', 'banquet', 'outside'].map((k) => {
  const src = readdirSync('art-src').filter((f) => f.startsWith(`demo-hall-${k}_`)).sort().pop()
  if (!src) return null
  const out = join(ud0, `demo-${k}.jpg`)
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1024', join('art-src', src), '--out', out], { stdio: 'ignore' })
  return 'data:image/jpeg;base64,' + readFileSync(out).toString('base64')
})
const seed = `window.__DEMO_PHOTOS = ${JSON.stringify(demo)};\n` + readFileSync('scripts/shots/seed.js', 'utf8')
const steps = routes
  .map((r, i) => {
    if (i === 0 && r === 'onboarding') return ''
    if (r.startsWith('eval:')) return `  try { await (async () => { ${r.slice(5)} })(); } catch (e) { console.log('[eval error] ' + e); }\n  await sleep(700);`
    if (r.startsWith('snap:')) return `  await shot(${JSON.stringify(r.slice(5))});`
    return `  location.hash = ${JSON.stringify(r)}; await sleep(${/fair|faq|tools/.test(r) ? 1500 : 900}); await shot(${JSON.stringify(r)});`
  })
  .join('\n')
const script = `
${seed}
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => { console.log('[shot:' + name.replace(/[\\/:]/g, '_') + '.png]'); await sleep(700); };
  ${routes[0] === 'onboarding' ? "await sleep(600); await shot('onboarding');" : ''}
  await window.__seed();
${steps}
  console.log('[done]');
})();`
const evalFile = join(ud, 'eval.js')
mkdirSync(ud, { recursive: true })
writeFileSync(evalFile, script)
const p = spawn(electron, ['out/main/index.js'], {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, WC_USERDATA: ud, WC_HEADLESS: '1', WC_NO_UPDATE: '1', WC_NO_SYNC: '1', WC_PLAIN_SECRET: '1', WC_EVAL: evalFile, WC_EVAL_DELAY: '600', WC_SHOT_DIR: out, WC_LOG: '1', WC_SIZE: process.env.WC_SIZE ?? '1280x820', WC_TODAY: process.env.WC_TODAY ?? '' }
})
p.stdout.on('data', (b) => {
  const s = b.toString()
  for (const line of s.split('\n')) if (/\[shot\]|\[e2e\]|error|Error|\[done\]/.test(line)) console.log(line)
  if (s.includes('[done]')) setTimeout(() => p.kill(), 1200)
})
setTimeout(() => p.kill(), 120_000)
