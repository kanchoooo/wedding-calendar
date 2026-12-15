// 두 인스턴스 e2e 시험 (미니미 광장 scripts/e2e 처럼): 같은 맥에서 다른 userData 로 두 사람을 띄워
//  1) 짝짓기(연결 코드) · 확인 숫자 같음
//  2) 실시간: 체크리스트 상태 · 대화 · 사진(조각 전송, sha256 확인)
//  3) 오프라인 변경 → 재연결 병합 · 같은 칸을 따로 고치면 양쪽에 충돌 표시
//  4) 끝나고 두 PC 의 기록(state.json)이 칸 단위로 같은지 비교
// 사용법: npm run e2e   (공개 Nostr 릴레이로 서로를 찾으므로 인터넷이 필요하다)
import { spawn, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const electron = require('electron')
const root = resolve('test-output/e2e')
const shots = join(root, 'shots')
const udA = join(root, 'A')
const udB = join(root, 'B')
rmSync(root, { recursive: true, force: true })
mkdirSync(shots, { recursive: true })
if (!process.argv.includes('--no-build')) execSync('npx electron-vite build', { stdio: 'inherit' })

const lib = readFileSync('scripts/e2e/lib.js', 'utf8')
const t0 = Date.now()
const sec = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5)
const procs = new Set()
const failures = []

function launch(name, ud, script, extraEnv = {}) {
  const f = join(root, `${name}.js`)
  writeFileSync(f, lib + '\n' + script)
  const p = spawn(electron, ['out/main/index.js'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WC_USERDATA: ud, WC_HEADLESS: '1', WC_NO_UPDATE: '1', WC_PLAIN_SECRET: '1', WC_EVAL: f, WC_EVAL_DELAY: '1200', WC_SHOT_DIR: shots, WC_LOG: '1', ...extraEnv }
  })
  procs.add(p)
  const waiters = []
  p.lines = []
  const onLine = (line) => {
    if (!line.trim()) return
    if (/\[e2e\]|\[shot\]|\[sync\]|error|Error/.test(line) && !/sandbox_extension|feeds\]|stun_port|webrtc/.test(line)) console.log(`${sec()} ${name} ${line.replace(/^\[renderer:\w+\] /, '')}`)
    p.lines.push(line)
    for (const w of [...waiters]) if (w.re.test(line)) (waiters.splice(waiters.indexOf(w), 1), w.res(line))
  }
  let buf = ''
  const feed = (b) => {
    buf += b.toString()
    const parts = buf.split('\n')
    buf = parts.pop()
    parts.forEach(onLine)
  }
  p.stdout.on('data', feed)
  p.stderr.on('data', feed)
  p.wait = (re, ms = 120000, what = String(re)) =>
    new Promise((res, rej) => {
      const hit = p.lines.find((l) => re.test(l))
      if (hit) return res(hit)
      const w = { re, res }
      waiters.push(w)
      setTimeout(() => rej(new Error(`${name}: ${what} 를 ${ms / 1000}초 안에 못 봄`)), ms)
    })
  p.stop = () =>
    new Promise((res) => {
      if (p.exitCode !== null) return res()
      p.once('exit', res)
      p.kill()
    })
  p.on('exit', () => procs.delete(p))
  return p
}

const A_SCRIPT = `
;(async () => {
  const { api, log, sleep, waitFor, shot, syncState, rows, row } = window.__e2e
  await api.dbSetMany([{ col: 'profile', id: 'main', patch: { weddingDate: '2027-10-16', region: '서울', guests: 200, ['who.' + (await api.info()).dev]: { name: '지민', role: 'bride' } } }])
  await api.localSet({ onboarded: true })
  const code = await api.pairCreate()
  log('code ' + code)
  const t = Date.now()
  if (!(await waitFor(async () => (await syncState()) === 'connected', 150000))) return log('FAIL A not connected')
  log('A connected after ' + (Date.now() - t) + 'ms')
  log('confirm ' + (await api.pairInfo()).confirm)
  // 실시간 변경
  await api.dbSet('checklist', 'venue.tour', { status: 'doing' })
  await api.dbSet('chat', 'msgA1', { text: '안녕 나 지민', by: (await api.info()).dev, kind: 'text' })
  const png = await window.__e2e.makePhoto(900, 700)
  const pid = await api.mediaAddData('albE2E', 'hall.png', png, 'lobby')
  await api.dbSet('albums', 'albE2E', { name: '시험 홀', type: 'hall' })
  log('A sent edits photo=' + pid + ' bytes=' + png.length)
  for (let i = 0; i < 6; i++) { await api.typing(); await sleep(1000) }
  if (!(await waitFor(async () => rows('chat').some((m) => m.text === '안녕 나 도윤'), 90000))) return log('FAIL A no reply')
  log('A got reply')
  await sleep(800)
  log('A unread ' + (await api.chatUnread()))
  await api.openChatWindow(); await api.openPanel('today'); await sleep(2500)
  log('A mini windows opened')
  // 화면 캐릭터: 내 캐릭터를 왼쪽(0.15)으로 보내고 하트 · 잠자기 → B 화면의 상대 캐릭터가 따라 하는지
  await sleep(1500)
  api.testPet('goto:0.40'); await sleep(10000)
  api.testPet('heart'); await sleep(2500)
  api.testPet('sleep'); await sleep(3500)
  log('A pet acted')
  location.hash = 'chat'; await sleep(1500); await shot('A-chat')
  // B 가 꺼지기를 기다렸다가 오프라인 변경
  if (!(await waitFor(async () => (await syncState()) !== 'connected', 90000))) return log('FAIL B never left')
  await api.dbSet('checklist', 'venue.tour', { memo: 'A 오프라인 메모' })
  await api.dbSet('checklist', 'venue.contract', { due: '2027-01-05' })
  await api.dbSet('expenses', 'expE2E', { title: '웨딩홀 계약금', amount: 1000000, cat: 'cat.venue', kind: 'deposit', payer: 'both', paid: true })
  log('A offline edits')
  if (!(await waitFor(async () => (await syncState()) === 'connected', 150000))) return log('FAIL A not reconnected')
  if (!(await waitFor(async () => row('checklist', 'sdm.studio')?.status === 'done', 60000))) return log('FAIL A missing B offline edit')
  await sleep(3000)
  const cs = (await api.dbSnapshot()).conflicts
  log('A conflicts ' + JSON.stringify(cs.map((c) => [c.key, c.other])))
  log('A due ' + row('checklist', 'venue.contract')?.due)
  location.hash = 'settings'; await sleep(1500); await shot('A-settings')
  log('A done')
})()
`

const B_JOIN = (code) => `
;(async () => {
  const { api, log, sleep, waitFor, shot, syncState, rows, row } = window.__e2e
  await api.dbSetMany([{ col: 'profile', id: 'main', patch: { ['who.' + (await api.info()).dev]: { name: '도윤', role: 'groom' } } }])
  await api.localSet({ onboarded: true })
  const info = await api.pairJoin(${JSON.stringify(code)})
  log('confirm ' + info.confirm)
  const t = Date.now()
  if (!(await waitFor(async () => (await syncState()) === 'connected', 150000))) return log('FAIL B not connected')
  log('B connected after ' + (Date.now() - t) + 'ms')
  let typed = 0
  api.onPartnerTyping(() => typed++)
  if (!(await waitFor(async () => rows('chat').some((m) => m.text === '안녕 나 지민'), 60000))) return log('FAIL B no chat')
  await waitFor(async () => typed > 0, 15000)
  log('B saw typing ' + typed)
  log('B got chat · venue.tour=' + row('checklist', 'venue.tour')?.status + ' · profile date=' + row('profile', 'main')?.weddingDate)
  const tp = Date.now()
  if (!(await waitFor(async () => { const l = await window.syncApi.fileList(); return l.length > 0 && l.every((f) => f.have === f.size) }, 90000))) return log('FAIL B no photo')
  log('B got photo after ' + (Date.now() - tp) + 'ms')
  await api.dbSet('chat', 'msgB1', { text: '안녕 나 도윤', by: (await api.info()).dev, kind: 'text' })
  location.hash = 'album/albE2E'; await sleep(1800); await shot('B-album')
  await sleep(4000)
  log('B phase1 ok')
})()
`

const B_OFFLINE = `
;(async () => {
  const { api, log, sleep } = window.__e2e
  await api.dbSet('checklist', 'sdm.studio', { status: 'done' })
  await api.dbSet('checklist', 'venue.contract', { due: '2027-01-20' })
  await sleep(800)
  log('B offline edits')
})()
`

const B_BACK = `
;(async () => {
  const { api, log, sleep, waitFor, shot, syncState, row } = window.__e2e
  if (!(await waitFor(async () => (await syncState()) === 'connected', 150000))) return log('FAIL B not reconnected')
  if (!(await waitFor(async () => row('checklist', 'venue.tour')?.memo === 'A 오프라인 메모', 60000))) return log('FAIL B missing A offline edit')
  await sleep(3000)
  const cs = (await api.dbSnapshot()).conflicts
  log('B conflicts ' + JSON.stringify(cs.map((c) => [c.key, c.other])))
  log('B due ' + row('checklist', 'venue.contract')?.due)
  location.hash = 'settings'; await sleep(1500); await shot('B-settings')
  log('B done')
})()
`

const A_UPLOAD = `
;(async () => {
  const { api, log, sleep, waitFor, rows } = window.__e2e
  await sleep(1500)
  const before = rows('photos').length
  const url = await api.uploadOpen()
  log('upload ' + url)
  if (!(await waitFor(async () => rows('photos').length >= before + 3, 150000))) return log('FAIL A4 photos ' + (rows('photos').length - before))
  const got = rows('photos').slice(-3)
  log('A4 got 3 · albums ' + JSON.stringify(got.map((p) => p.album)))
  location.hash = 'album'; await sleep(1500); console.log('[shot:A-album-after-phone.png]'); await sleep(800)
})()
`

const PHONE = `
;(async () => {
  const { log, sleep, waitFor, makePhoto } = window.__e2e
  if (!(await waitFor(() => window.__phone && window.__phone.ready(), 120000))) return log('FAIL phone not connected')
  log('phone connected')
  if (!(await waitFor(() => window.__phone.albums().some((a) => a[1] === '시험 홀'), 30000))) return log('FAIL phone no albums')
  await window.__phone.newAlbum('휴대폰 앨범')
  if (await waitFor(() => window.__phone.albums().some((a) => a[1] === '휴대폰 앨범'), 30000)) log('new album ok')
  const hall = window.__phone.albums().find((a) => a[1] === '시험 홀')[0]
  let n = 0
  for (const [alb, name] of [[hall, 'IMG_0001.png'], [hall, 'IMG_0002.png'], ['inbox', 'IMG_0003.png']]) {
    const bytes = await makePhoto(1200, 900)
    if (await window.__phone.send(alb, name, bytes.buffer)) n++
  }
  console.log('[shot:P-phone.png]'); await sleep(800)
  log('phone sent ' + n)
})()
`

function check(cond, msg) {
  console.log(`${cond ? '✓' : '✗'} ${msg}`)
  if (!cond) failures.push(msg)
}

try {
  const A = launch('A', udA, A_SCRIPT)
  const codeLine = await A.wait(/\[e2e\] code (WC1-\S+)/, 60000, '연결 코드')
  const code = /WC1-\S+/.exec(codeLine)[0]
  const B1 = launch('B1', udB, B_JOIN(code))
  const ca = /confirm (\d{6})/.exec(await A.wait(/\[e2e\] confirm \d{6}/, 200000, 'A 확인 숫자'))[1]
  const cb = /confirm (\d{6})/.exec(await B1.wait(/\[e2e\] confirm \d{6}/, 60000, 'B 확인 숫자'))[1]
  check(ca === cb, `두 화면의 확인 숫자가 같음 (${ca})`)
  await B1.wait(/\[e2e\] B connected/, 200000, 'B 연결')
  check(true, '짝짓기·연결')
  await B1.wait(/\[e2e\] B got chat/, 90000, 'B 대화 받음')
  check(/venue\.tour=doing/.test(B1.lines.find((l) => l.includes('B got chat'))), '체크리스트 상태가 실시간으로 넘어감')
  await B1.wait(/\[e2e\] B got photo/, 120000, 'B 사진 받음')
  check(true, '사진 조각 전송 + sha256 확인')
  await A.wait(/\[e2e\] A got reply/, 90000, 'A 답장 받음')
  check(true, '양방향 대화')
  check(/B saw typing [1-9]/.test(B1.lines.join('\n')), '상대 입력 중 표시가 P2P 로 전달됨')
  await A.wait(/\[e2e\] A mini windows opened/, 30000, '작은 창 열기')
  check(/A unread [1-9]/.test(A.lines.join('\n')), '안 읽은 대화 수가 셈해짐')
  check(!A.lines.some((l) => /\[mini:(error|3)\]/.test(l)), '대화 창·빠른 패널이 오류 없이 열림')
  await B1.wait(/\[e2e\] B phase1 ok/, 60000)
  await A.wait(/\[e2e\] A pet acted/, 60000, 'A 캐릭터 행동')
  await new Promise((r) => setTimeout(r, 1500))
  const petLines = B1.lines.filter((l) => l.includes('[e2e] pet '))
  const last = petLines[petLines.length - 1] ?? ''
  const px = petLines.map((l) => Number(/partner=([\d.]+)/.exec(l)?.[1] ?? 'NaN'))
  check(petLines.some((l) => /online=true/.test(l)), '상대 캐릭터가 연결된 상대를 따라 움직임')
  // A 캐릭터는 0.40 에 간 뒤 혼자 돌아다닐 수 있다 → 「잠든 뒤(멈춘 자리)」 A 의 실제 자리와 B 화면의 상대 자리를 견준다
  const aMe = A.lines.filter((l) => l.includes('[e2e] pet me=')).map((l) => Number(/me=([\d.]+)/.exec(l)?.[1] ?? 'NaN')).filter((x) => !isNaN(x))
  const aLast = aMe[aMe.length - 1]
  const bLast = px.filter((x) => !isNaN(x)).slice(-1)[0]
  check(aLast !== undefined && bLast !== undefined && Math.abs(aLast - bLast) <= 0.03, `상대 캐릭터 위치가 맞춰짐 (A 캐릭터가 멈춘 자리 ${aLast?.toFixed(2)} → B 화면 상대 ${bLast?.toFixed(2)})`)
  check(/heartsIn=[1-9]/.test(last), 'A 가 보낸 하트가 B 화면에 날아옴')
  check(/partner=[\d.]+\/sleep/.test(last), 'A 캐릭터가 자면 B 화면에서도 잠')
  await B1.stop()
  await A.wait(/\[e2e\] A offline edits/, 120000, 'A 오프라인 변경')
  const B2 = launch('B2', udB, B_OFFLINE, { WC_NO_SYNC: '1' })
  await B2.wait(/\[e2e\] B offline edits/, 60000)
  await B2.stop()
  const B3 = launch('B3', udB, B_BACK)
  await B3.wait(/\[e2e\] B done/, 240000, 'B 재연결 병합')
  await A.wait(/\[e2e\] A done/, 120000, 'A 재연결 병합')
  check(true, '오프라인 변경 뒤 재연결하면 서로 받음')
  const confA = A.lines.find((l) => l.includes('A conflicts'))
  const confB = B3.lines.find((l) => l.includes('B conflicts'))
  check(/checklist\/venue\.contract\/due/.test(confA) && /checklist\/venue\.contract\/due/.test(confB), '같은 칸을 따로 고친 것이 양쪽에 충돌로 표시됨')
  const dueA = /due (\S+)/.exec(A.lines.find((l) => l.includes('A due')))[1]
  const dueB = /due (\S+)/.exec(B3.lines.find((l) => l.includes('B due')))[1]
  check(dueA === dueB && dueA === '2027-01-20', `충돌한 칸은 나중에 고친 값으로 같아짐 (${dueA} / ${dueB})`)
  await A.stop()
  await B3.stop()
  // 두 PC 의 기록 비교 (칸 값과 시각 · 충돌 목록 제외)
  const norm = (ud) => {
    const st = JSON.parse(readFileSync(join(ud, 'data', 'state.json'), 'utf8'))
    const out = {}
    for (const [col, docs] of Object.entries(st.cols)) for (const [id, d] of Object.entries(docs)) for (const [k, v] of Object.entries(d.f)) out[`${col}/${id}/${k}`] = JSON.stringify([v, d.m[k][0], d.m[k][1]])
    return out
  }
  const nA = norm(udA)
  const nB = norm(udB)
  const keys = new Set([...Object.keys(nA), ...Object.keys(nB)])
  const diff = [...keys].filter((k) => nA[k] !== nB[k])
  check(diff.length === 0, `두 PC 의 기록이 칸 단위로 같음 (${keys.size}칸${diff.length ? ' · 다른 칸: ' + diff.slice(0, 5).join(', ') : ''})`)
  // 사진 파일
  const files = (ud) => {
    const out = []
    const walk = (d) => existsSync(d) && readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? e.name !== '.partial' && walk(join(d, e.name)) : out.push(join(d, e.name))))
    walk(join(ud, 'media'))
    return out.map((f) => createHash('sha256').update(readFileSync(f)).digest('hex')).sort()
  }
  const fA = files(udA)
  const fB = files(udB)
  check(fA.length > 0 && JSON.stringify(fA) === JSON.stringify(fB), `사진 파일이 같음 (${fA.length}개)`)
  // 5) 휴대폰 업로드: A 가 QR 창을 열고, 참고 구현 쪽(휴대폰 대신)이 사진을 보낸다
  const A4 = launch('A4', udA, A_UPLOAD, { WC_NO_SYNC: '' })
  const url = /\[e2e\] upload (\S+)/.exec(await A4.wait(/\[e2e\] upload https:\/\/wedding-expo\.kr\/app\/upload#WCU1-/, 60000, '업로드 주소'))[1]
  const hash = url.split('#')[1]
  const P = launch('P', join(root, 'phone'), PHONE, { WC_PAGE: 'upload-ref', WC_ROUTE: hash, WC_NO_SYNC: '1' })
  await P.wait(/\[e2e\] phone sent 3/, 180000, '휴대폰 사진 3장')
  await A4.wait(/\[e2e\] A4 got 3/, 60000, 'PC 가 휴대폰 사진 받음')
  check(true, '휴대폰 업로드: 짝 확인 · 앨범 목록 · 새 앨범 · 사진 3장(앨범 2 · 나중에 고르기 1)')
  check(/new album ok/.test(P.lines.join('\n')), '휴대폰에서 만든 새 앨범이 PC 에 생기고 목록이 다시 옴')
  await P.stop()
  await A4.stop()
} catch (e) {
  failures.push(String(e.message ?? e))
  console.error('✗', e.message ?? e)
} finally {
  for (const p of procs) p.kill()
}
console.log(failures.length ? `\n✗ ${failures.length}개 실패 (${sec()}초)` : `\n✓ e2e 모두 통과 (${sec()}초) · 화면: ${shots}`)
process.exit(failures.length ? 1 : 0)
