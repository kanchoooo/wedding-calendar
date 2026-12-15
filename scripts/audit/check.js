// 레이아웃 검사 (화면 안에서 돈다): 가로 넘침 · 화면 밖 · 잘린 글자 · 단추 글자 넘침 · 카드 밖으로 나간 요소
window.__audit = () => {
  const out = []
  const vw = innerWidth
  const vh = innerHeight
  const desc = (el) => {
    const c = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
    return el.tagName.toLowerCase() + c
  }
  const txt = (el) => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const scrollers = [document.querySelector('.main-scroll'), document.querySelector('.room-list'), document.querySelector('.panel-body'), document.scrollingElement].filter(Boolean)
  for (const s of scrollers) if (s.scrollWidth > s.clientWidth + 2) {
    // 가장 넓게 나간 요소를 같이 알려 준다
    let worst = null
    for (const el of s.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && (!worst || r.right > worst.r)) worst = { r: r.right, el } }
    out.push({ t: '가로 넘침', el: desc(s), d: `${s.scrollWidth} > ${s.clientWidth}`, x: worst ? desc(worst.el) + ' ' + Math.round(worst.r) : '' })
  }
  const ok = (el) => el.closest('.cmp-wrap, .emoji-tabs, .viewer, .lightbox, .overlay .modal, .pet-layer, .mtools, .react-pick, .pop-menu, .emoji-pop')
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    if (r.right > vw + 1 && !ok(el)) out.push({ t: '화면 오른쪽 밖', el: desc(el), d: `${Math.round(r.right)} > ${vw}`, x: txt(el) })
    const leaf = el.children.length === 0 || el.matches('button, .btn, .chip, .tag')
    if (leaf && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && !['INPUT', 'TEXTAREA', 'SELECT', 'IMG', 'svg', 'CANVAS'].includes(el.tagName) && !(el instanceof SVGElement)) {
      if (cs.overflowX === 'hidden' || cs.overflow === 'hidden' || cs.whiteSpace === 'nowrap' || el.matches('.btn, .chip, .tag, .seg button')) out.push({ t: '글자 잘림·넘침', el: desc(el), d: `${el.scrollWidth} > ${el.clientWidth}`, x: txt(el) })
    }
    if (el.matches('.btn, .chip, .seg button, .tag') && r.height > 40 && !el.matches('.wdt-pick, .tool-card, .rec-card, .vcard, .alb-card, .ph, .ph-add, .bg-sw')) out.push({ t: '단추 두 줄', el: desc(el), d: `높이 ${Math.round(r.height)}`, x: txt(el) })
    // 글자가 한두 자씩 세로로 꺾인 칸 (좁은 칸에 글자가 2줄 넘게)
    if (el.children.length === 0 && (el.textContent || '').trim().length >= 2 && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) {
      const fs = parseFloat(cs.fontSize) || 14
      const lh = parseFloat(cs.lineHeight) || fs * 1.4
      const rg = document.createRange()
      rg.selectNodeContents(el)
      const lines = new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size
      void lh
      if (lines >= 2 && r.width < fs * 3.2) out.push({ t: '세로로 꺾인 글자', el: desc(el), d: `${Math.round(r.width)}×${Math.round(r.height)}`, x: txt(el) })
    }
    const card = el.parentElement?.closest('.card, .modal, .pinput, .panel')
    if (card && !ok(el) && getComputedStyle(card).overflow === 'visible') {
      const c = card.getBoundingClientRect()
      if (r.right > c.right + 2 || r.left < c.left - 2) out.push({ t: '카드 밖으로', el: desc(el), d: `${Math.round(r.left)}~${Math.round(r.right)} / 카드 ${Math.round(c.left)}~${Math.round(c.right)}`, x: txt(el) })
    }
  }
  // 같은 문제 줄이기
  const seen = new Set()
  return out.filter((o) => {
    const k = o.t + o.el + (o.x || '')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
