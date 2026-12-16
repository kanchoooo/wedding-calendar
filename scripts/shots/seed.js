// 화면 확인용 견본 자료 (시험 전용 · 실제 앱에는 들어가지 않음)
window.__seed = async () => {
  const api = window.api
  const info = await api.info()
  const me = info.dev
  const P = 'demoPartner01'
  const id = (() => { let n = 0; return (p) => `${p}${String(++n).padStart(4, '0')}DEMO` })()
  const ch = []
  const set = (col, i, patch) => ch.push({ col, id: i, patch })
  set('profile', 'main', { weddingDate: '2027-10-16', weddingTime: '오후 1시', region: '서울', guests: 250, budget: 35000000, [`who.${me}`]: { name: '지민', role: 'bride' }, [`who.${P}`]: { name: '도윤', role: 'groom' } })
  for (const k of ['budget.plan', 'budget.date', 'budget.share', 'budget.book', 'budget.guests', 'meeting.greet', 'meeting.place', 'meeting.gift', 'meeting.day', 'venue.list']) set('checklist', k, { status: 'done' })
  set('checklist', 'venue.fair', { status: 'doing', memo: '12월 27일 코엑스 같이 가기로 함' })
  set('checklist', 'venue.tour', { status: 'doing', memo: '토요일 점심 3곳: 더채플앳청담, 아펠가모 광화문, 라비두스\n식대 6만 원대 안쪽으로', owner: 'both' })
  set('checklist', 'budget.planner', { status: 'skip' })
  set('events', id('ev'), { title: '웨딩홀 투어 3곳', date: '2026-12-20', time: '11:00', who: 'both' })
  set('events', id('ev'), { title: '코엑스 웨딩박람회', date: '2026-12-27', time: '13:00', who: 'both' })
  set('events', id('ev'), { title: '도윤 회식', date: '2026-12-23', who: 'groom' })
  set('events', id('ev'), { title: '드레스 상담', date: '2027-01-09', time: '15:00', who: 'bride' })
  await api.dbSetMany(ch)
  if (window.__seedMore) await window.__seedMore(api, me, P, id)
  await api.localSet({ onboarded: true })
  await new Promise((r) => setTimeout(r, 400))
}
// 화면별 견본 더하기
window.__seedMore = async (api, me, P, id) => {
  const ch = []
  const set = (col, i, patch) => ch.push({ col, id: i, patch })
  // 가계부·확정 기록
  set('records', 'recVenueDEMO', { kind: 'venue', name: '아펠가모 광화문', hall: '라벤더홀', date: '2027-10-16', time: '오후 1시', meal: 69000, minGuests: 200, rental: 3300000, total: 18600000, deposit: 1000000, depositDate: '2026-12-21', balance: 17600000, balanceDate: '2027-10-09', contact: '김지현 실장 010-0000-0000', penalty: '예식 150일 전까지 계약금 환불, 이후 단계별 위약금', includes: '꽃장식 기본, 폐백실, 원판 촬영' })
  const ex = (t, cat, amount, due, paid, payer, kind = 'once') => set('expenses', id('ex'), { title: t, cat, amount, due, paid, payer, method: 'card', kind })
  ex('스튜디오 계약금', 'cat.sdm.studio', 500000, '2026-12-10', true, 'bride', 'deposit')
  ex('상견례 식사', 'cat.etc', 420000, '2026-11-29', true, 'groomFamily')
  ex('드레스 계약금', 'cat.sdm.dress', 1000000, '2027-01-09', false, 'bride', 'deposit')
  ex('예물 반지', 'cat.yemul', 2800000, '2027-03-02', false, 'both')
  ex('신혼여행 항공권', 'cat.honeymoon', 3200000, '2027-02-14', false, 'groom')
  set('expenses', 'rec:recVenueDEMO:deposit', { title: '아펠가모 광화문 계약금', cat: 'cat.venue', amount: 1000000, kind: 'deposit', due: '2026-12-21', paid: false, payer: 'both', method: 'card', record: 'recVenueDEMO' })
  set('budget', 'cat.venue', { name: '웨딩홀', order: 1, plan: 20000000 })
  set('budget', 'cat.sdm', { name: '스드메', order: 2, plan: 3500000 })
  // 하객
  const g = (name, side, relation, group, attend, invite) => set('guests', id('gu'), { name, side, relation, group, attend, invite, count: 1 })
  g('김민수', 'groom', '친구', '대학 동기', 'yes', 'mobile'); g('박서준', 'groom', '직장', '개발팀', 'maybe', 'paper'); g('이하은', 'bride', '친구', '고등학교', 'yes', 'mobile'); g('정유진', 'bride', '친척', '이모', 'yes', 'paper'); g('최지우', 'bride', '직장', '마케팅팀', null, null)
  // 링크
  set('links', id('li'), { url: 'https://example.com/hall-review', title: '광화문 웨딩홀 3곳 투어 후기 정리', site: 'example.com', item: 'venue.tour', by: P, memo: '주차 정보 좋음 #주차', [`stars.${P}`]: 4 })
  set('links', id('li'), { url: 'https://example.com/dress', title: '머메이드 드레스 실착 사진 모음', site: 'example.com', item: 'sdm.dress', by: me, memo: '#드레스' })
  // 대화·투표
  set('chat', id('ch'), { text: '토요일 투어 11시 맞지? 아펠가모부터 가자', by: P, kind: 'text' })
  set('chat', id('ch'), { text: '응! 주차는 지하 2층이래', by: me, kind: 'text' })
  set('chat', id('ch'), { by: P, kind: 'item', ref: 'checklist:venue.contract', label: '웨딩홀 계약', text: '여기 계약금 이번 주에 낼까?' })
  set('votes', id('vo'), { q: '본식 시간 어느 쪽?', by: me, options: [{ id: 'o0', label: '오후 1시' }, { id: 'o1', label: '오후 3시 30분' }], [`v.${me}`]: 'o0', [`v.${P}`]: 'o0' })
  set('dates', '2027-10-16', { date: '2027-10-16', [`vote.${me}`]: 'up', [`vote.${P}`]: 'up' })
  set('dates', '2027-11-06', { date: '2027-11-06', [`vote.${me}`]: 'up' })
  // 앨범 (견본 사진은 캔버스로 그림)
  set('albums', 'albHallDEMO', { name: '아펠가모 광화문', type: 'hall', item: 'venue.tour', meal: 69000, minGuests: 200, rental: 3300000, mood: '층고 높고 밝음', transport: '광화문역 2분', 'qa.0': '6.9만, 시식 2인 무료', 'qa.3': '90분 간격' })
  set('albums', 'albHall2DEMO', { name: '더채플앳청담', type: 'hall', item: 'venue.tour', meal: 82000, minGuests: 250, rental: 0 })
  set('albums', 'albDressDEMO', { name: '라포레 드레스', type: 'dress', item: 'sdm.dresstour' })
  await api.dbSetMany(ch)
  const colors = [['#d9c2b0', '#a98b78'], ['#e8d9cf', '#c9a68f'], ['#cfd8d0', '#8ea596'], ['#efe3d8', '#b8957d'], ['#d7cbd9', '#9b87a3']]
  const slots = ['lobby', 'ceremony', 'bride', 'banquet', 'outside']
  for (let i = 0; i < 5; i++) {
    let bytes
    // 견본 홀투어 사진(art-src/demo-hall-*.png 를 run.mjs 가 넣어 줌)이 있으면 그것, 없으면 단색 그림
    if (window.__DEMO_PHOTOS?.[i]) bytes = Uint8Array.from(atob(window.__DEMO_PHOTOS[i].split(',')[1]), (ch) => ch.charCodeAt(0))
    else {
      const c = document.createElement('canvas'); c.width = 640; c.height = 480
      const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 640, 480); gr.addColorStop(0, colors[i][0]); gr.addColorStop(1, colors[i][1]); x.fillStyle = gr; x.fillRect(0, 0, 640, 480)
      x.fillStyle = 'rgba(255,255,255,.55)'; for (let k = 0; k < 6; k++) x.fillRect(60 + k * 90, 120, 50, 260)
      const b = await new Promise((r) => c.toBlob(r, 'image/png'))
      bytes = new Uint8Array(await b.arrayBuffer())
    }
    const pid = await api.mediaAddData('albHallDEMO', `hall${i}.${window.__DEMO_PHOTOS?.[i] ? 'jpg' : 'png'}`, bytes, slots[i])
    await api.dbSet('photos', pid, { [`stars.${me}`]: 4 - (i % 3), [`heart.${P}`]: i === 1, [`stars.${P}`]: 5 - i })
    ;(window.__pids ??= []).push(pid)
  }
  // 대화방 견본: 링크 미리보기 · 답장 · 공감 · 큰 이모티콘 · 사진 묶음 · 공지
  const now = Date.now()
  await api.dbSetMany([
    { col: 'chat', id: 'chatL1DEMO', patch: { text: '여기 후기 봐봐 https://example.com/hall-review 주차 설명 잘 돼 있어', by: P, kind: 'text', lp: { url: 'https://example.com/hall-review', title: '광화문 웨딩홀 3곳 투어 후기 정리', image: null, site: 'example.com' }, [`react.${me}`]: '👍' } },
    { col: 'chat', id: 'chatL2DEMO', patch: { text: '오 좋다 토요일에 물어볼 것도 적어 갈게', by: me, kind: 'text', reply: 'chatL1DEMO' } },
    { col: 'chat', id: 'chatL3DEMO', patch: { by: me, kind: 'photo', refs: window.__pids.slice(0, 3), text: '' } },
    { col: 'chat', id: 'chatL4DEMO', patch: { text: '💍🥰', by: P, kind: 'text', [`react.${me}`]: '❤️' } },
    { col: 'profile', id: 'main', patch: { chatPin: 'chatL2DEMO', [`readAt.${P}`]: now - 60000 } }
  ])
}
