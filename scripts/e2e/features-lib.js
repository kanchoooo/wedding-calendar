// 기능 점검 도우미 (화면을 실제로 누르고 입력한다)
window.__t = (() => {
  const api = window.api
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const $ = (s, root = document) => root.querySelector(s)
  const $$ = (s, root = document) => [...root.querySelectorAll(s)]
  const byText = (text, sel = 'button') => $$(sel).find((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().includes(text) && !b.disabled)
  const waitFor = async (fn, ms = 8000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < ms) {
      try {
        const v = await fn()
        if (v) return v
      } catch {}
      await sleep(150)
    }
    return null
  }
  const click = async (text, sel = 'button', ms = 6000) => {
    const b = await waitFor(() => byText(text, sel), ms)
    if (!b) throw new Error('단추 없음: ' + text)
    b.click()
    await sleep(350)
    return b
  }
  const clickEl = async (el) => {
    if (!el) throw new Error('요소 없음')
    el.click()
    await sleep(350)
  }
  const type = async (el, value) => {
    if (typeof el === 'string') el = await waitFor(() => $(el))
    if (!el) throw new Error('입력칸 없음')
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    el.focus()
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    await sleep(120)
    return el
  }
  const enter = async (el) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await sleep(400)
  }
  const blur = async (el) => {
    el.blur()
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    await sleep(300)
  }
  const go = async (route, ms = 900) => {
    location.hash = route
    await sleep(ms)
  }
  let n = 0
  const snap = async (name) => {
    console.log(`[shot:${String(++n).padStart(2, '0')}-${name}.png]`)
    await sleep(500)
  }
  const results = []
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail })
    console.log(`[check] ${ok ? 'ok' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`)
  }
  let snapDb = null
  const refresh = async () => (snapDb = await api.dbSnapshot())
  const rows = async (col) => {
    await refresh()
    return Object.values(snapDb.cols[col]).filter((d) => d.f._del !== true).map((d) => ({ id: d.id, ...d.f }))
  }
  const step = async (name, fn) => {
    try {
      await fn()
    } catch (e) {
      check(name + ' (오류)', false, String(e && e.message ? e.message : e))
    }
  }
  return { api, sleep, $, $$, byText, waitFor, click, clickEl, type, enter, blur, go, snap, check, rows, step, results }
})()
