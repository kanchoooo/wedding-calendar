/**
 * 연결 시험 쪽 (공개 전 · 다른 집·다른 인터넷끼리 커플 연결이 되는지)
 * 앱과 같은 join()(방 규칙 · 릴레이 · STUN · 짝 확인) 을 쓰고, 앱처럼 64KB 조각을 요청해 받는다.
 * 주소: probe.html#<시험 비밀값 64자> · 결과는 화면과 window.__probe 에.
 * 시험이 끝나면 올린 곳(깃허브 Pages)에서 지운다 (사용자 2026-12-16).
 */
import type { JsonValue } from 'trystero'
import { join, selfId, sign, verify } from '../sync/net'

const $ = (id: string): HTMLElement => document.getElementById(id)!
const CHUNK = 64 * 1024
const SIZE = 10 * 1024 * 1024
const P = (window as unknown as { __probe: Record<string, unknown> }).__probe = { state: 'init', log: [] as string[] } as Record<string, unknown> & { log: string[] }
const say = (t: string): void => {
  P.state = t
  $('state').textContent = t
}
const line = (t: string): void => {
  const s = `${((performance.now() - t0) / 1000).toFixed(1)}s ${t}`
  ;(P.log as string[]).push(s)
  const li = document.createElement('li')
  li.textContent = s
  $('log').prepend(li)
  console.log('[probe] ' + s)
}
const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const t0 = performance.now()

async function main(): Promise<void> {
  const secret = location.hash.slice(1)
  if (!/^[0-9a-f]{64}$/.test(secret)) return say('주소 끝에 시험 비밀값(#…)이 없어요')
  const os = /Windows/.test(navigator.userAgent) ? 'Windows' : /Mac/.test(navigator.userAgent) ? 'Mac' : navigator.platform
  $('me').textContent = `${os} · ${selfId.slice(0, 6)}`
  P.me = os
  // 보낼 시험 자료 (무작위 10MB) · 받는 쪽은 sha256 으로 확인
  const data = new Uint8Array(SIZE)
  for (let o = 0; o < SIZE; o += 65536) crypto.getRandomValues(data.subarray(o, o + 65536))
  const sha = hex(await crypto.subtle.digest('SHA-256', data))
  say('상대를 찾는 중')
  line('join')
  let peer: string | null = null
  const j = await join(secret, {
    maxReceiveBytes: CHUNK + 8192,
    onError: (m) => {
      line('join error ' + m)
      say('방에 못 들어갔어요: ' + m)
    },
    onVerified: (id) => {
      peer = id
      const took = (performance.now() - t0) / 1000
      P.connectedSec = took
      $('took').textContent = `${took.toFixed(1)}초`
      say('연결됐어요 (짝 확인 통과)')
      line('verified ' + id.slice(0, 6))
      ;($('get') as HTMLButtonElement).disabled = false
      void pathInfo()
    }
  })
  j.room.onPeerJoin = (id) => line('peer join ' + id.slice(0, 6))
  j.room.onPeerLeave = (id) => {
    line('peer leave ' + id.slice(0, 6))
    if (id === peer) {
      peer = null
      say('상대가 나갔어요')
    }
  }

  // 연결 길: 고른 후보 쌍의 종류 (host = 같은 망 · srflx/prflx = NAT 넘어 직접 · relay = 중계) · 주소는 보이지 않는다
  async function pathInfo(): Promise<void> {
    for (let i = 0; i < 10 && peer; i++) {
      const pc = (j.room.getPeers() as Record<string, RTCPeerConnection>)[peer]
      if (pc) {
        const st = await pc.getStats()
        let pair: RTCStats & Record<string, unknown> | undefined
        st.forEach((r) => {
          if (r.type === 'transport' && (r as Record<string, unknown>).selectedCandidatePairId) pair = st.get((r as Record<string, unknown>).selectedCandidatePairId as string)
        })
        if (!pair) st.forEach((r) => r.type === 'candidate-pair' && (r as Record<string, unknown>).nominated && (r as Record<string, unknown>).state === 'succeeded' && (pair = r as never))
        if (pair) {
          const l = st.get(pair.localCandidateId as string) as Record<string, unknown> | undefined
          const r = st.get(pair.remoteCandidateId as string) as Record<string, unknown> | undefined
          const path = `내 쪽 ${l?.candidateType}/${l?.protocol} ↔ 상대 쪽 ${r?.candidateType}/${r?.protocol}`
          P.path = { local: l?.candidateType, remote: r?.candidateType, protocol: l?.protocol }
          $('path').textContent = path
          line('path ' + path)
          return
        }
      }
      await new Promise((res) => setTimeout(res, 1000))
    }
  }

  // 왕복 시간 (Trystero 내장 ping)
  const rtts: number[] = []
  setInterval(async () => {
    if (!peer) return
    try {
      rtts.push(await j.room.ping(peer))
      const sorted = [...rtts].sort((x, y) => x - y)
      P.rttMs = Math.round(sorted[Math.floor(sorted.length / 2)])
      $('rtt').textContent = `${P.rttMs}ms (중앙값 · ${rtts.length}번)`
    } catch (e) {
      line('ping fail ' + e)
    }
  }, 1000)

  // 파일: meta 요청 → 64KB 조각 요청 (앱과 같은 방식) → sha256 확인
  const meta = j.request('meta')
  const chunk = j.request('chunk')
  meta.onRequest = async (raw, { peerId }) => (j.verified.has(peerId) && (await verify(j.keys, raw)) ? await sign(j.keys, { size: SIZE, sha }) : null)
  chunk.onReceive = (c) => j.verified.has(c.peerId) && (c.kind === 'response' ? c.byteLength <= CHUNK + 4096 : c.byteLength < 4096)
  chunk.onRequest = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return new ArrayBuffer(0)
    const d = (await verify(j.keys, raw)) as { off?: number } | undefined
    const off = d?.off ?? 0
    return data.slice(off, off + CHUNK).buffer
  }
  const get = async (): Promise<void> => {
    if (!peer) return
    ;($('get') as HTMLButtonElement).disabled = true
    const target = peer
    const m = (await verify(j.keys, await meta.request(await sign(j.keys, {}), { target, timeoutMs: 20000 }))) as { size: number; sha: string }
    line('meta ' + m.size)
    const out = new Uint8Array(m.size)
    const s = performance.now()
    let got = 0
    let next = 0
    const worker = async (): Promise<void> => {
      while (next < m.size) {
        const off = next
        next += CHUNK
        let buf: unknown
        for (let tries = 0; tries < 3; tries++) {
          try {
            buf = await chunk.request(await sign(j.keys, { off }), { target, timeoutMs: 20000 })
            break
          } catch (e) {
            line(`chunk ${off} retry ${tries + 1}: ${e}`)
          }
        }
        const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : ArrayBuffer.isView(buf) ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) : null
        if (!b) throw new Error('chunk failed ' + off)
        out.set(b, off)
        got += b.length
        $('xfer').textContent = `${(got / 1048576).toFixed(1)} / ${(m.size / 1048576).toFixed(0)}MB`
      }
    }
    try {
      await Promise.all([worker(), worker(), worker(), worker()])
      const sec = (performance.now() - s) / 1000
      const ok = hex(await crypto.subtle.digest('SHA-256', out)) === m.sha
      P.xfer = { ok, sec: +sec.toFixed(1), mbps: +((m.size * 8) / 1e6 / sec).toFixed(1) }
      $('xfer').textContent = `${ok ? '받음 · sha256 일치' : 'sha256 다름'} · ${sec.toFixed(1)}초 · ${((m.size * 8) / 1e6 / sec).toFixed(1)}Mbps`
      line('xfer ' + JSON.stringify(P.xfer))
    } catch (e) {
      P.xfer = { ok: false, error: String(e) }
      $('xfer').textContent = '실패: ' + e
      line('xfer fail ' + e)
    }
    ;($('get') as HTMLButtonElement).disabled = false
  }
  $('get').onclick = () => void get()
  ;(P as Record<string, unknown>).get = get
}

void main()
