// e2e 도우미 (WC_EVAL 로 본 창에 넣음 · window.api 로 조작)
window.__e2e = (() => {
  const api = window.api
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const log = (...a) => console.log('[e2e] ' + a.join(' '))
  const waitFor = async (fn, ms = 30000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < ms) {
      try {
        if (await fn()) return true
      } catch {}
      await sleep(400)
    }
    return false
  }
  const shot = async (name) => {
    console.log('[shot:' + name + '.png]')
    await sleep(800)
  }
  const syncState = async () => (await api.syncStatus()).state
  let snap = null
  const refresh = async () => (snap = await api.dbSnapshot())
  const rowsOf = (st, col) => Object.values(st.cols[col]).filter((d) => d.f._del !== true).map((d) => ({ id: d.id, ...d.f }))
  // 동기로 쓰기 위해 늘 새로 읽어 둔다
  setInterval(refresh, 300)
  const rows = (col) => (snap ? rowsOf(snap, col) : [])
  const row = (col, id) => rows(col).find((r) => r.id === id)
  /** 잡음 섞인 큰 PNG (조각 여러 개로 나뉘게) */
  const makePhoto = async (w, h) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const x = c.getContext('2d')
    const img = x.createImageData(w, h)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = (i * 13) % 255
      img.data[i + 1] = Math.random() * 255
      img.data[i + 2] = (i >> 7) % 255
      img.data[i + 3] = 255
    }
    x.putImageData(img, 0, 0)
    const b = await new Promise((r) => c.toBlob(r, 'image/png'))
    return new Uint8Array(await b.arrayBuffer())
  }
  return { api, sleep, log, waitFor, shot, syncState, rows, row, makePhoto, refresh }
})()
