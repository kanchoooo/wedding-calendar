// 전체 기능 점검 (사용성 검수용): 한 사람 PC 에서 화면을 실제로 누르고 입력하며 모든 기능을 차례로 확인하고 단계마다 화면을 찍는다.
// 파일 고르기·저장 창은 WC_TEST_DIR 로 우회 (src/main/dialogs.ts). 커플 동기화는 npm run e2e 가 따로 본다.
// 사용법: node scripts/e2e/features.mjs   → test-output/features/ (화면 · 결과 · 저장된 파일)
import { spawn, execSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const electron = require('electron')
const root = resolve('test-output/features')
const files = join(root, 'files')
rmSync(root, { recursive: true, force: true })
mkdirSync(files, { recursive: true })
if (!process.argv.includes('--no-build')) execSync('npx electron-vite build', { stdio: 'ignore' })
const PHOTOS = ['art-src/empty-album_20261215-180655.png', 'art-src/empty-guests_20261215-180749.png'].map((p) => resolve(p))

const SCRIPT = `
;(async () => {
  const T = window.__t
  const { api, sleep, $, $$, byText, waitFor, click, clickEl, type, enter, blur, go, snap, check, rows, step } = T
  const PHOTOS = ${JSON.stringify(PHOTOS)}
  const FILES = ${JSON.stringify(files)}
  const labelInput = (label, root = document) => {
    const l = [...root.querySelectorAll('label')].find((x) => x.textContent.trim() === label)
    if (!l) return null
    const n = l.nextElementSibling
    return n && (n.matches('input,textarea,select') ? n : n.querySelector('input,textarea,select'))
  }

  // ── 처음 설정 (날짜 미정으로)
  await step('처음 설정', async () => {
    await waitFor(() => byText('나중에 연결할게요'))
    await snap('처음설정')
    await type($('input[placeholder="예: 지민"]'), '지민')
    await click('신부', '.seg button')
    await click('아직 몰라요', '.chip')
    await type($('.onb select'), '서울')
    await type($$('.onb select')[1], '송파구')
    await click('나중에 연결할게요')
    await sleep(1200)
    const p = (await rows('profile'))[0] || {}
    check('처음 설정이 저장됨 (이름·지역·동네)', p['who.' + (await api.info()).dev]?.name === '지민' && p.region === '서울' && p.area === '송파구', JSON.stringify({ region: p.region, area: p.area }))
    check('날짜 미정이면 결혼 날짜 고르기로 감', location.hash.includes('wedding-date'), location.hash)
    const l = await api.localGet()
    check('혼자 쓸 때 캐릭터는 기본으로 꺼짐', l.petsOn === false)
  })

  // ── 날짜 미정 대시보드
  await step('날짜 미정 대시보드', async () => {
    await go('home', 1300)
    await snap('대시보드-날짜미정')
    const txt = document.body.innerText
    check('메뉴 이름이 대시보드', $$('.nav button')[0].textContent.includes('대시보드'))
    check('날짜 미정이면 「지금 할 일」·D-day 를 보이지 않음', !txt.includes('지금 할 일') && !/D-\\d+/.test(txt) && !txt.includes('결혼식까지'))
    check('날짜 고르기를 권하는 카드가 있음', txt.includes('결혼 날짜부터 천천히'))
    await click('대화에 꺼내기')
    check('「대화에 꺼내기」가 대화에 글을 남김', (await rows('chat')).length === 1)
  })

  // ── 결혼 날짜 고르기 → 후보 · 투표 · 정하기
  await step('결혼 날짜 고르기', async () => {
    await go('wedding-date', 1200)
    await clickEl($('.wdt-pick'))
    await click('후보에 넣기')
    await snap('날짜고르기-상세')
    check('후보에 들어감', (await rows('dates')).length === 1)
    await click('좋아요', '.chip')
    const d = (await rows('dates'))[0]
    check('내 투표가 기록됨', d['vote.' + (await api.info()).dev] === 'up')
    await click('이 날로 정하기')
    const p = (await rows('profile'))[0]
    check('결혼 날짜가 정해짐', /^\\d{4}-\\d{2}-\\d{2}$/.test(p.weddingDate || ''), p.weddingDate)
  })

  await step('날짜 정한 뒤 대시보드', async () => {
    await go('home', 1200)
    await snap('대시보드-날짜정함')
    await click('자랑 카드 만들기')
    await sleep(1500)
    const cv = $('.brag-canvas')
    check('자랑 카드 그림이 그려짐', !!cv && cv.toDataURL().length > 50000)
    await snap('자랑카드')
    await click('그림으로 저장')
    await sleep(800)
    await clickEl($('.modal .btn.ghost.icon'))
    check('날짜를 정하면 「지금 할 일」과 D-day 가 보임', document.body.innerText.includes('지금 할 일') && /D-\\d+/.test(document.body.innerText))
  })

  // ── 체크리스트
  await step('체크리스트', async () => {
    await go('checklist/venue.tour', 1100)
    await click('알아보는 중', '.ck-panel .seg button')
    const ta = $$('.ck-panel textarea')
    await type(ta[0], '토요일 3곳 투어')
    await blur(ta[0])
    await type(ta[1], '나만 아는 메모')
    await blur(ta[1])
    const it = (await rows('checklist')).find((x) => x.id === 'venue.tour') || {}
    check('상태·메모가 저장됨', it.status === 'doing' && it.memo === '토요일 3곳 투어', JSON.stringify(it))
    const priv = await api.privateGet()
    check('나만 보는 메모는 기록(동기화)에 안 들어가고 따로 저장', priv['checklist:venue.tour'] === '나만 아는 메모' && !JSON.stringify(await rows('checklist')).includes('나만 아는 메모'))
    await snap('체크리스트-항목')
    const before = (await rows('checklist')).filter((x) => x.custom).length
    await clickEl($$('.ck-stage-h .btn')[0])
    await sleep(600)
    check('항목 더하기', (await rows('checklist')).filter((x) => x.custom).length === before + 1)
  })

  // ── 달력: 일정 · 휴대폰으로(QR·파일)
  await step('달력', async () => {
    await go('calendar', 1000)
    const n0 = (await rows('events')).length
    await click('일정', '.btn.primary')
    await type($('input[placeholder="예: 드레스 가봉"]'), '드레스 가봉')
    await type($('input[placeholder="14:00"]'), '15:00')
    await snap('달력-일정넣기')
    await click('저장', '.modal button')
    check('일정 넣기', (await rows('events')).length === n0 + 1)
    await click('휴대폰 달력으로')
    await clickEl($('.phone-list .li'))
    await sleep(500)
    check('일정 QR 이 나옴', !!$('.phone-qr img'))
    await snap('달력-휴대폰QR')
    await click('달력 파일 저장')
    await sleep(600)
    await clickEl($('.modal .btn.ghost.icon'))
    await snap('달력-월')
  })

  // ── 정하기: 업체 넣기(한 번만) · 정보 · 사진 · 링크(중복 막기) · 지우기 확인 · 비교 · 결정
  let vid = ''
  await step('정하기', async () => {
    await go('pick/hall', 1100)
    const inp = $('input[placeholder*="웨딩홀 업체 이름"]')
    await type(inp, '그랜드홀')
    await enter(inp)
    await sleep(800)
    const vs = (await rows('albums')).filter((a) => a.name === '그랜드홀')
    check('업체 넣기가 한 번만 들어감 (두 번 들어가던 문제)', vs.length === 1, String(vs.length))
    vid = vs[0]?.id
    check('넣으면 업체 화면으로 감', location.hash.includes(vid))
    await type(labelInput('식대(1인)'), '72,000')
    await blur(labelInput('식대(1인)'))
    await type(labelInput('보증 인원'), '200')
    await blur(labelInput('보증 인원'))
    await type(labelInput('대관료'), '300만')
    await blur(labelInput('대관료'))
    const v = (await rows('albums')).find((a) => a.id === vid)
    check('업체 정보 저장 (300만 → 3,000,000)', v.meal === 72000 && v.minGuests === 200 && v.rental === 3000000, JSON.stringify({ meal: v.meal, rental: v.rental }))
    api.testSetOpen(PHOTOS)
    await clickEl($$('.vbody button').find((b) => b.textContent.trim() === '사진'))
    await waitFor(async () => (await rows('photos')).filter((p) => p.album === vid).length === 2, 8000)
    check('사진 2장이 업체에 들어감', (await rows('photos')).filter((p) => p.album === vid).length === 2)
    await sleep(800)
    check('사진 미리보기가 보임', $$('.vbody .ph img').length === 2 && $$('.vbody .ph img').every((i) => i.naturalWidth > 0))
    const li = $('input[placeholder*="링크 붙여 넣기"]')
    await type(li, 'https://wedding-expo.kr/')
    await click('저장', '.vbody button')
    await waitFor(async () => (await rows('links')).some((l) => l.vendor === vid && l.title && l.title !== 'https://wedding-expo.kr/'), 9000)
    const lk = (await rows('links')).filter((l) => l.vendor === vid)
    check('링크 저장 + 제목 미리보기', lk.length === 1 && lk[0].title && !lk[0].title.startsWith('http'), lk[0]?.title)
    await type(li, 'https://www.wedding-expo.kr/?utm_source=insta')
    await click('저장', '.vbody button')
    await sleep(800)
    check('같은 링크는 다시 안 들어감', (await rows('links')).filter((l) => l.vendor === vid).length === 1)
    await clickEl($('.vlink-star'))
    const memo = $('.vlink-memo')
    await type(memo, '식대 후기')
    await blur(memo)
    const l1 = (await rows('links')).find((l) => l.vendor === vid)
    check('링크 중요 표시·한 줄 메모', l1.star === true && l1.memo === '식대 후기', JSON.stringify({ star: l1.star, memo: l1.memo }))
    const bar = await waitFor(() => $('.clip-bar'), 3000)
    check('복사해 둔 링크를 저장할지 물음', !!bar)
    if (bar) {
      await clickEl(bar.querySelector('.btn.primary'))
      await waitFor(async () => (await rows('links')).some((l) => (l.url || '').includes('example-clip')), 6000)
      check('복사한 링크를 지금 업체에 저장', (await rows('links')).some((l) => (l.url || '').includes('example-clip') && l.vendor === vid))
    }
    await snap('정하기-업체')
    // 두 번째 업체(내용 없음) → 카드에서 바로 지워짐
    await go('pick/hall', 900)
    const inp2 = $('input[placeholder*="웨딩홀 업체 이름"]')
    await type(inp2, '빈홀')
    await enter(inp2)
    await go('pick/hall', 900)
    const empty = $$('.vcard').find((c) => c.textContent.includes('빈홀'))
    await clickEl(empty.querySelector('.vdel'))
    await sleep(500)
    check('내용 없는 업체는 카드의 지우기로 바로 지워짐', !(await rows('albums')).some((a) => a.name === '빈홀'))
    // 내용 있는 업체 → 한 번 더 물음
    await clickEl($$('.vcard').find((c) => c.textContent.includes('그랜드홀')).querySelector('.vdel'))
    await sleep(400)
    check('내용 있는 업체는 지우기 전에 한 번 더 물음', !!$('.modal') && $('.modal').textContent.includes('사진 2장'), $('.modal')?.textContent.slice(0, 60))
    await snap('정하기-지우기확인')
    await click('그만두기')
    check('그만두면 그대로 있음', (await rows('albums')).some((a) => a.id === vid))
    // 비교 · 결정
    const inp3 = $('input[placeholder*="웨딩홀 업체 이름"]')
    await type(inp3, '루체홀')
    await enter(inp3)
    const v2 = (await rows('albums')).find((a) => a.name === '루체홀')
    await api.dbSet('albums', v2.id, { meal: 65000, minGuests: 250, rental: 0 })
    await go('pick/hall', 900)
    await click('나란히 비교')
    await sleep(500)
    check('나란히 비교 표', $$('.cmp-col-h').length === 2)
    await snap('정하기-비교')
    await clickEl($$('.cmp .btn.primary').find((b) => b.textContent.includes('이걸로 결정')))
    await sleep(800)
    const rec = (await rows('records')).find((r) => r.vendor === vid || r.vendor === v2.id)
    check('결정하면 확정 기록이 생기고 그리로 감', !!rec && location.hash.includes('records/' + rec.id))
  })

  // ── 확정 기록 → 가계부
  await step('확정 기록', async () => {
    await sleep(500)
    const dep = labelInput('계약금')
    await type(dep, '1,000,000')
    await blur(dep)
    await sleep(500)
    const rec = (await rows('records'))[0]
    check('계약금을 적으면 가계부에 저절로 들어감', (await rows('expenses')).some((x) => x.id === 'rec:' + rec.id + ':deposit' && x.amount === 1000000))
    await snap('확정기록')
  })

  // ── 가계부 · 엑셀
  await step('가계부', async () => {
    await go('budget', 1000)
    const n0 = (await rows('expenses')).length
    await click('지출', '.btn.primary')
    await type($('input[placeholder="예: 웨딩홀 계약금"]'), '드레스 계약금')
    await type($('input[placeholder="1,000,000 또는 100만"]'), '100만')
    await click('저장', '.modal button')
    check('지출 적기 (100만 → 1,000,000)', (await rows('expenses')).some((x) => x.title === '드레스 계약금' && x.amount === 1000000) && (await rows('expenses')).length === n0 + 1)
    await snap('가계부')
    await click('엑셀로')
    await sleep(1200)
    api.testSetOpen([FILES + '/웨딩캘린더 가계부.xlsx'])
    const n1 = (await rows('expenses')).length
    await click('엑셀 가져오기')
    await sleep(1500)
    check('엑셀로 저장한 파일을 다시 불러올 수 있음', (await rows('expenses')).length === n1 * 2, n1 + ' → ' + (await rows('expenses')).length)
  })

  // ── 하객: 여러 명 · 청첩장 계획 · 청모 → 달력 · 엑셀
  await step('하객', async () => {
    await go('guests', 1000)
    await click('여러 명 넣기')
    await type($('.modal textarea'), '김민수, 친구, 대학 동기\\n박서준, 친구, 대학 동기\\n이하은, 직장, 개발팀\\n최지우, 직장, 개발팀')
    await click('4명 넣기')
    check('여러 명 넣기', (await rows('guests')).length === 4)
    await click('청첩장 계획', '.seg button')
    await sleep(500)
    await snap('하객-청첩장계획')
    const row = $$('.table tbody tr').find((r) => r.textContent.includes('개발팀'))
    await type(row.querySelector('select'), 'mobile')
    await sleep(500)
    check('모임 한꺼번에 「모바일」로', (await rows('guests')).filter((g) => g.group === '개발팀').every((g) => g.invite === 'mobile'))
    const row2 = $$('.table tbody tr').find((r) => r.textContent.includes('대학 동기'))
    await clickEl([...row2.querySelectorAll('button')].find((b) => b.textContent.includes('청모 잡기')))
    await type($('.modal input[type=date]'), '2027-01-15')
    await snap('하객-청모잡기')
    await click('달력에 넣기')
    const ev = (await rows('events')).find((e) => e.meet)
    check('청모가 「둘이 같이」 일정으로 달력에 들어감', ev && ev.who === 'both' && ev.date === '2027-01-15' && (ev.guests || []).length === 2)
    check('청모 잡은 모임은 청첩장 「청모」로', (await rows('guests')).filter((g) => g.group === '대학 동기').every((g) => g.invite === 'meet'))
    await click('명단', '.seg button')
    await click('엑셀')
    await click('명단을 엑셀로 저장')
    await sleep(1200)
    api.testSetOpen([FILES + '/웨딩캘린더 하객 명단.xlsx'])
    await click('엑셀')
    await click('엑셀에서 명단 불러오기')
    await sleep(1200)
    check('같은 명단을 다시 불러와도 겹쳐 들어가지 않음', (await rows('guests')).length === 4)
    await snap('하객-명단')
  })

  // ── 대화
  await step('대화', async () => {
    await go('chat', 1000)
    const ta = $('.composer textarea')
    const n0 = (await rows('chat')).length
    await type(ta, '안녕')
    await enter(ta)
    check('엔터로 한 번만 보냄', (await rows('chat')).filter((m) => m.text === '안녕').length === 1 && (await rows('chat')).length === n0 + 1)
    await type(ta, '여기 봐봐 https://wedding-expo.kr/')
    await enter(ta)
    await waitFor(async () => (await rows('chat')).some((m) => m.lp && m.lp.title), 9000)
    check('링크를 보내면 미리보기 카드가 붙음', (await rows('chat')).some((m) => m.lp && m.lp.title))
    await clickEl($('button[title="이모티콘"]'))
    await clickEl($('.sticker-grid button'))
    check('그림 이모티콘 보내기', (await rows('chat')).some((m) => m.kind === 'sticker'))
    api.testSetOpen(PHOTOS)
    await clickEl($('button[title="사진 보내기"]'))
    await waitFor(async () => (await rows('chat')).some((m) => (m.refs || []).length === 2), 8000)
    check('사진 2장을 한 묶음으로 보냄', (await rows('chat')).some((m) => (m.refs || []).length === 2))
    await sleep(800)
    const first = $$('.mrow .mwrap')[0]
    await clickEl(first.querySelector('button[title="공감"]'))
    await clickEl($('.react-pick button'))
    check('공감 달기', (await rows('chat')).some((m) => Object.keys(m).some((k) => k.startsWith('react.') && m[k])))
    await clickEl(first.querySelector('button[title="답장"]'))
    await type(ta, '답장이에요')
    await enter(ta)
    check('답장', (await rows('chat')).some((m) => m.text === '답장이에요' && m.reply))
    const mine = $$('.mrow.mine .mwrap').find((w) => w.textContent.includes('안녕'))
    await clickEl(mine.querySelector('button[title="지우기"]'))
    check('내 메시지 지우기', (await rows('chat')).some((m) => m.deleted))
    await snap('대화')
    await clickEl($('button[title="대화 찾기"]'))
    await type($('.room-head input'), '답장')
    await sleep(400)
    check('대화 찾기', $$('.mrow').length >= 1 && $$('.mrow').length < (await rows('chat')).length)
    await snap('대화-찾기')
  })

  // ── FAQ · 박람회 · 도구 · 검색
  await step('FAQ', async () => {
    await go('faq', 1200)
    await type($('.faq-search input'), 'ㅊㅊㅈ')
    await sleep(500)
    check('FAQ 초성 검색', $$('.faq-item').length > 3 && $$('.faq-q')[0].textContent.includes('청첩장'))
    await clickEl($('.faq-q'))
    await snap('FAQ')
  })
  await step('박람회', async () => {
    await go('fairs', 1500)
    const n0 = (await rows('events')).length
    check('박람회 카드', $$('.fcard').length > 0 && $$('.fcard-thumb img').length > 0)
    await snap('박람회')
    const b = $$('.fcard button').find((x) => x.textContent.includes('둘이 같이 가기'))
    if (b) {
      await clickEl(b)
      check('「둘이 같이 가기」가 달력에 들어감', (await rows('events')).length === n0 + 1)
    }
  })
  await step('웨딩 도구', async () => {
    await go('tools', 1300)
    const t = $$('.tool-card').map((c) => c.textContent)
    check('웨딩 도구에서 결혼 준비 가이드·장소별 보기·이번 주말 박람회를 뺌', t.length > 0 && !t.some((x) => /결혼 준비 가이드|장소별 보기|이번 주말 박람회/.test(x)), t.length + '개')
    await snap('웨딩도구')
  })
  await step('검색', async () => {
    const s = $('.search-box input')
    await type(s, '드레스')
    await enter(s)
    await sleep(700)
    check('위쪽 검색칸', location.hash.includes('search') && document.body.innerText.includes('드레스'))
    await snap('검색')
  })

  // ── 설정 · 백업 · 캐릭터
  await step('설정', async () => {
    await go('settings', 1000)
    const b0 = (await api.backupList()).length
    await click('지금 백업')
    await sleep(800)
    check('지금 백업', (await api.backupList()).length === b0 + 1)
    await clickEl($('.pet-toggle'))
    await sleep(300)
    const on = (await api.localGet()).petsOn
    await clickEl($('.pet-toggle'))
    await sleep(300)
    check('위쪽 단추로 캐릭터 켜고 끄기', on === true && (await api.localGet()).petsOn === false)
    await snap('설정')
  })

  // ── 트레이 빠른 패널 (본 창에서 같은 화면으로)
  await step('빠른 패널', async () => {
    await go('mini/panel/add/expense', 1000)
    const n0 = (await rows('expenses')).length
    await type($('input[placeholder="항목 (예: 드레스 계약금)"]'), '청첩장 샘플')
    await type($('input[placeholder="금액 (100만 또는 1,000,000)"]'), '3만')
    await click('가계부에 적기')
    check('빠른 패널에서 지출 적기', (await rows('expenses')).length === n0 + 1)
    await snap('빠른패널-지출')
    await go('home', 800)
  })

  const ok = T.results.filter((r) => r.ok).length
  console.log('[summary] ' + ok + '/' + T.results.length)
  console.log('[done]')
})()
`

const lib = readFileSync('scripts/e2e/features-lib.js', 'utf8')
writeFileSync(join(root, 'eval.js'), lib + '\n' + SCRIPT)
const p = spawn(electron, ['out/main/index.js'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, WC_USERDATA: join(root, 'ud'), WC_HEADLESS: '1', WC_NO_UPDATE: '1', WC_NO_SYNC: '1', WC_NO_PETS: '1', WC_PLAIN_SECRET: '1', WC_EVAL: join(root, 'eval.js'), WC_EVAL_DELAY: '1500', WC_SHOT_DIR: root, WC_TEST_DIR: files, WC_CLIP: 'https://example.com/example-clip', WC_LOG: '1', WC_SIZE: '1280x820' }
})
let out = ''
const lines = []
const on = (b) => {
  out += b.toString()
  const ls = out.split('\n')
  out = ls.pop()
  for (const l of ls) {
    if (/\[check\]|\[summary\]|\[eval error\]|Uncaught|TypeError/.test(l)) console.log(l.replace(/^\[renderer:\w+\] /, ''))
    lines.push(l)
    if (l.includes('[done]')) setTimeout(() => p.kill(), 1000)
  }
}
p.stdout.on('data', on)
p.stderr.on('data', on)
setTimeout(() => p.kill(), 300000).unref()
let fails0 = 0
p.on('exit', () => {
  const ics = join(files, '웨딩캘린더.ics')
  const hasIcs = existsSync(ics) && readFileSync(ics, 'utf8').includes('BEGIN:VEVENT')
  console.log(`[check] ${hasIcs ? 'ok' : 'FAIL'} 달력 파일(.ics) 저장`)
  const png = (readdirSync(files).find((f) => f.endsWith('.png')))
  console.log(`[check] ${png ? 'ok' : 'FAIL'} 자랑 카드 그림 저장${png ? ': ' + png : ''}`)
  if (!png) fails0++
  for (const f of ['웨딩캘린더 가계부.xlsx', '웨딩캘린더 하객 명단.xlsx']) console.log(`[check] ${existsSync(join(files, f)) ? 'ok' : 'FAIL'} 엑셀 저장: ${f}`)
  const fails = lines.filter((l) => /\[check\] FAIL/.test(l)).length + (hasIcs ? 0 : 1) + fails0
  console.log(fails ? `\n✗ ${fails}개 실패 · 화면 ${root}` : `\n✓ 모두 통과 · 화면 ${root}`)
  process.exit(fails ? 1 : 0)
})
