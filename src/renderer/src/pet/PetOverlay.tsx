import { useEffect, useRef, useState, type JSX } from 'react'
import { isEnter } from '@/common/ui'
import type { PetWire, SyncStatus } from '@shared/api'
import { newId } from '@shared/db'
import { db, useDbVersion, useLocal } from '@/store/db'
import { me, partner, useProfile } from '@/store/profile'
import { F, petFrames, stickerUrl, type PetSpec } from '@/common/art'

/**
 * 화면 캐릭터 (마이펫처럼 · 사용자 요청 2026-12-15)
 * - 캐릭터는 각자 모니터에 보이지만 위치·행동은 둘 사이에 맞춰진다:
 *   내 캐릭터는 이 PC 가 움직이고 상태(화면 너비 대비 위치·방향·행동)를 상대에게 보낸다 → 상대 화면의 「상대 캐릭터」가 그대로 따라 한다.
 * - 내 캐릭터를 누르면 행동 고르기: 말하기 · 하트 보내기 · 손 흔들기 · 점프 · 앉기 · 잠자기 · 상대에게 가기 (두 번 누르면 대화 창)
 * - 상대 캐릭터를 누르면: 하트 보내기 · 말 걸기 · 대화 창
 * - 상대 PC 가 꺼져 있거나 자리를 비우면 상대 캐릭터는 잔다 · 내가 10분 동안 자리를 비우면 내 캐릭터도 잔다
 * - 새 대화는 보낸 사람 캐릭터 위 말풍선 · 끌어서 옮길 수 있음(내 캐릭터만)
 */
type Mode = 'idle' | 'walk' | 'wave' | 'jump' | 'sit' | 'sleep' | 'heart' | 'sad' | 'drag' | 'fall'
interface Body {
  who: 'me' | 'partner'
  x: number
  y: number
  vy: number
  dir: 1 | -1
  mode: Mode
  target: number
  until: number
  step: number
  /** 사람이 고른 행동이면 저절로 바꾸지 않는 시간 */
  hold: number
}
interface Bubble {
  id: string
  who: 'me' | 'partner'
  text?: string
  img?: string
  until: number
}
interface Flying {
  from: 'me' | 'partner'
  at: number
}

const WALK = 40
const ACT_MS: Partial<Record<Mode, number>> = { wave: 1600, jump: 1300, heart: 1800, sad: 2500 }

export function PetOverlay(): JSX.Element {
  const local = useLocal()
  const p = useProfile()
  useDbVersion()
  const H = Math.max(70, Math.min(220, local.petSize || 120))
  const [, frame] = useState(0)
  const bodies = useRef<Body[]>([])
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [input, setInput] = useState<string | null>(null)
  const [menu, setMenu] = useState<'me' | 'partner' | null>(null)
  const [flying, setFlying] = useState<Flying[]>([])
  const [typingAt, setTypingAt] = useState(0)
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [paired, setPaired] = useState(false)
  const partnerSeen = useRef(0)
  const partnerTarget = useRef<{ x: number; dir: 1 | -1; mode: Mode } | null>(null)
  const away = useRef(false)
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null)
  const lastClick = useRef(0)
  const interactive = useRef(false)
  const seen = useRef<Set<string> | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const sent = useRef({ at: 0, key: '' })
  const sendHeartRef = useRef<() => void>(() => {})
  const sync0 = useRef(false)
  const pairedRef = useRef(false)

  const myDev = db.dev
  const pDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${myDev}`)?.slice(4) ?? null
  const myRole = me(p)?.role ?? 'bride'
  const ptRole = partner(p)?.role ?? (myRole === 'bride' ? 'groom' : 'bride')
  const frames = {
    me: petFrames((p as unknown as Record<string, PetSpec>)[`pet.${myDev}`], myRole, (id) => window.api.mediaUrl(id)),
    partner: petFrames(pDev ? (p as unknown as Record<string, PetSpec>)[`pet.${pDev}`] : undefined, ptRole, (id) => window.api.mediaUrl(id))
  }
  const names = { me: me(p)?.name || '나', partner: partner(p)?.name || '상대' }
  const span = (): number => Math.max(1, window.innerWidth - H)

  if (!bodies.current.length) {
    let saved = 0.62
    try {
      saved = Number(localStorage.getItem('wc.pet.x') ?? '0.62') || 0.62
    } catch {
      /* 없음 */
    }
    const ground = window.innerHeight - H
    const now = performance.now()
    bodies.current = [
      { who: 'me', x: saved * span(), y: ground, vy: 0, dir: -1, mode: 'idle', target: 0, until: now + 1500, step: 0, hold: 0 },
      { who: 'partner', x: Math.min(span(), saved * span() + H * 1.2), y: ground, vy: 0, dir: -1, mode: 'sleep', target: 0, until: now + 2500, step: 0, hold: 0 }
    ]
  }
  const meB = (): Body => bodies.current[0]
  const ptB = (): Body => bodies.current[1]

  /** 내 행동 (사람이 골랐거나 저절로) */
  const act = (mode: Mode, holdMs = 0): void => {
    const b = meB()
    const now = performance.now()
    b.mode = mode
    b.until = now + (ACT_MS[mode] ?? 0)
    b.hold = holdMs ? now + holdMs : 0
    broadcast(true)
  }

  /** 내 캐릭터 상태를 상대에게 (바뀌었거나 2초마다) */
  const broadcast = (force = false, ev: PetWire['ev'] = null): void => {
    const b = meB()
    const x = Math.round((b.x / span()) * 1000) / 1000
    const mode = b.mode === 'drag' || b.mode === 'fall' ? 'idle' : b.mode
    const key = `${Math.round(x * 100)}|${b.dir}|${mode}`
    const now = performance.now()
    if (!force && !ev && key === sent.current.key && now - sent.current.at < 2000) return
    if (!force && !ev && now - sent.current.at < 200) return
    sent.current = { at: now, key }
    window.api.petSend({ x, dir: b.dir, mode, ev })
  }

  useEffect(() => {
    void window.api.syncStatus().then(setSync)
    void window.api.pairInfo().then((pi) => setPaired(pi.paired))
    const offs = [
      window.api.onPairChange((pi) => setPaired(pi.paired)),
      window.api.onSyncStatus(setSync),
      window.api.onPartnerTyping((at) => setTypingAt(at)),
      window.api.onPetBlur(() => {
        setInput(null)
        setMenu(null)
      }),
      window.api.onAway((a) => {
        away.current = a
        if (a) act('sleep')
        else if (meB().mode === 'sleep') act('wave')
      }),
      window.api.onPartnerPet((st) => {
        partnerSeen.current = performance.now()
        if (typeof st.x === 'number') partnerTarget.current = { x: st.x, dir: st.dir === -1 ? -1 : 1, mode: (st.mode as Mode) ?? 'idle' }
        if (st.ev === 'heart') {
          // 상대가 하트를 보냄 → 상대 캐릭터에서 내 캐릭터로 날아오고 내 캐릭터가 좋아함
          setFlying((f) => [...f, { from: 'partner', at: performance.now() }])
          setTimeout(() => act('jump'), 1100)
        }
      })
    ]
    // 시험 전용: 행동 시키기 · 상태 기록 (숨은 창 시험 때만)
    let hearts = 0
    let test = false
    void window.api.info().then((i) => (test = i.test))
    offs.push(
      window.api.onPartnerPet((st) => {
        if (st.ev === 'heart') hearts++
      }),
      window.api.onTestPet((a) => {
        if (a === 'heart') sendHeartRef.current()
        else if (a.startsWith('goto:')) {
          const b = meB()
          b.target = Number(a.slice(5)) * span()
          b.mode = 'walk'
          b.hold = 0
        } else act(a as Mode, a === 'sleep' || a === 'sit' ? 60000 : 0)
      })
    )
    const logT = setInterval(() => {
      if (!test) return
      const r = (b: Body): string => `${(b.x / span()).toFixed(2)}/${b.mode}`
      console.log(`[e2e] pet me=${r(meB())} partner=${r(ptB())} online=${sync0.current} heartsIn=${hearts}`)
    }, 1000)
    offs.push(() => clearInterval(logT))
    const t = setInterval(() => setBubbles((bs) => (bs.some((b) => b.until < performance.now()) ? bs.filter((b) => b.until >= performance.now()) : bs)), 500)
    return () => {
      offs.forEach((o) => o())
      clearInterval(t)
    }
  }, [])

  // 움직임 (초당 30번)
  useEffect(() => {
    let last = performance.now()
    let raf = 0
    let acc = 0
    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      acc += dt
      if (acc < 1 / 30) return
      const d = acc
      acc = 0
      const ground = window.innerHeight - H
      const W = span()
      // ── 내 캐릭터: 이 PC 가 움직인다
      const b = meB()
      if (b.mode === 'fall') {
        b.vy += 2200 * d
        b.y += b.vy * d
        if (b.y >= ground) {
          b.y = ground
          b.vy = 0
          act('wave')
        }
      } else if (b.mode !== 'drag') {
        b.y = ground
        if (b.mode === 'walk') {
          const dx = b.target - b.x
          if (Math.abs(dx) < 3) {
            b.mode = 'idle'
            b.until = now + 2500 + Math.random() * 5000
          } else {
            b.dir = dx > 0 ? 1 : -1
            b.x += Math.sign(dx) * Math.min(Math.abs(dx), WALK * d)
            b.step += d
          }
        } else if ((b.mode === 'sleep' || b.mode === 'sit') && (away.current || now < b.hold)) {
          // 자는 중·앉아 있는 중
        } else if (now > b.until && now > b.hold) {
          if (ACT_MS[b.mode]) {
            b.mode = 'idle'
            b.until = now + 1500 + Math.random() * 3000
          } else {
            const r = Math.random()
            const other = ptB()
            if (r < 0.5) {
              b.target = Math.max(0, Math.min(W, 40 + Math.random() * (W - 80)))
              b.mode = 'walk'
            } else if (r < 0.72 && pairedRef.current) {
              b.target = Math.max(0, Math.min(W, other.x + (other.x > b.x ? -H * 0.8 : H * 0.8)))
              b.mode = 'walk'
            } else if (r < 0.84) {
              b.mode = 'sit'
              b.hold = now + 5000 + Math.random() * 6000
            } else if (r < 0.9) {
              b.mode = 'wave'
              b.until = now + 1600
            } else {
              b.mode = 'idle'
              b.until = now + 3000 + Math.random() * 4000
            }
          }
        }
        b.x = Math.max(0, Math.min(W, b.x))
      }
      // ── 상대 캐릭터: 상대 PC 가 보낸 상태를 따라간다 (안 오면 잔다)
      const o = ptB()
      o.y = ground
      const fresh = sync?.state === 'connected' && now - partnerSeen.current < 8000
      const t = partnerTarget.current
      if (!fresh || !t) {
        o.mode = 'sleep'
      } else {
        const tx = t.x * W
        const dx = tx - o.x
        if (Math.abs(dx) > W * 0.5) o.x = tx // 처음이거나 크게 벌어지면 바로
        else if (Math.abs(dx) > 2) {
          o.dir = dx > 0 ? 1 : -1
          o.x += Math.sign(dx) * Math.min(Math.abs(dx), WALK * 1.3 * d)
          o.step += d
          o.mode = 'walk'
        } else {
          o.mode = t.mode === 'walk' ? 'idle' : t.mode
          o.dir = t.dir
        }
      }
      broadcast()
      frame((n) => (n + 1) % 1e9)
    }
    raf = requestAnimationFrame(loop)
    const save = setInterval(() => {
      try {
        localStorage.setItem('wc.pet.x', String(meB().x / span()))
      } catch {
        /* 없음 */
      }
    }, 5000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(save)
    }
  }, [H, sync?.state])

  // 새 대화 → 말풍선
  const msgs = db.rows<{ text?: string; by?: string; kind?: string; refs?: string[]; ref?: string | null; label?: string; deleted?: boolean }>('chat')
  const votes = db.rows<{ q?: string; by?: string }>('votes')
  useEffect(() => {
    const ids = [...msgs.map((m) => 'm' + m.id), ...votes.map((v) => 'v' + v.id)]
    if (!seen.current) {
      seen.current = new Set(ids)
      return
    }
    const fresh: Bubble[] = []
    for (const m of msgs) {
      if (seen.current.has('m' + m.id) || m.deleted) continue
      seen.current.add('m' + m.id)
      const who = m.by === myDev ? 'me' : 'partner'
      const img = m.kind === 'sticker' ? stickerUrl(m.ref) : m.refs?.length ? window.api.mediaUrl(m.refs[0], true) : null
      const text = m.kind === 'sticker' ? undefined : m.refs?.length ? `사진 ${m.refs.length}장` : m.kind === 'item' ? `항목 카드: ${m.label ?? ''}` : (m.text ?? '').slice(0, 140)
      fresh.push({ id: m.id, who, text, img: img ?? undefined, until: performance.now() + 4500 + Math.min(8000, (text?.length ?? 0) * 90) })
    }
    for (const v of votes) {
      if (seen.current.has('v' + v.id)) continue
      seen.current.add('v' + v.id)
      fresh.push({ id: v.id, who: v.by === myDev ? 'me' : 'partner', text: `투표: ${v.q ?? ''}`, until: performance.now() + 7000 })
    }
    if (!fresh.length) return
    setBubbles((bs) => [...bs.filter((b) => !fresh.some((f) => f.who === b.who)), ...fresh.slice(-2)])
    if (fresh.some((f) => f.who === 'me') && meB().mode !== 'drag') act('wave')
  })

  // 마우스가 캐릭터·말풍선·메뉴 위에 있을 때만 클릭을 받는다
  useEffect(() => {
    const move = (e: MouseEvent): void => {
      if (drag.current) return onDragMove(e)
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const want = !!el?.closest('.pet, .pbub, .pinput, .pmenu') || input !== null || menu !== null
      if (want !== interactive.current) {
        interactive.current = want
        window.api.petInteractive(want)
      }
    }
    const up = (): void => onDragEnd()
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  })

  function onDown(e: React.MouseEvent, who: 'me' | 'partner'): void {
    e.preventDefault()
    if (who === 'partner') {
      setMenu(menu === 'partner' ? null : 'partner')
      setInput(null)
      return
    }
    const b = meB()
    drag.current = { dx: e.clientX - b.x, dy: e.clientY - b.y, sx: e.clientX, sy: e.clientY, moved: false }
  }
  function onDragMove(e: MouseEvent): void {
    const d = drag.current!
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) {
      d.moved = true
      setMenu(null)
    }
    if (!d.moved) return
    const b = meB()
    b.mode = 'drag'
    b.x = Math.max(0, Math.min(span(), e.clientX - d.dx))
    b.y = Math.max(0, Math.min(window.innerHeight - H, e.clientY - d.dy))
  }
  function onDragEnd(): void {
    const d = drag.current
    if (!d) return
    drag.current = null
    const b = meB()
    if (d.moved) {
      b.mode = 'fall'
      b.vy = 0
      return
    }
    const now = performance.now()
    if (now - lastClick.current < 350) {
      setMenu(null)
      setInput(null)
      void window.api.openChatWindow()
    } else {
      setMenu(menu === 'me' ? null : 'me')
      setInput(null)
    }
    lastClick.current = now
  }

  const sendHeart = (): void => {
    act('heart')
    setFlying((f) => [...f, { from: 'me', at: performance.now() }])
    broadcast(true, 'heart')
    setMenu(null)
  }
  sendHeartRef.current = sendHeart
  pairedRef.current = paired
  sync0.current = sync?.state === 'connected' && performance.now() - partnerSeen.current < 8000
  const openInput = (): void => {
    setMenu(null)
    setInput('')
    window.api.petFocus()
    setTimeout(() => inputRef.current?.focus(), 30)
  }
  const closeAll = (): void => {
    setMenu(null)
    setInput(null)
    interactive.current = false
    window.api.petInteractive(false)
  }
  const send = (): void => {
    const t = (input ?? '').trim()
    if (t) void db.set('chat', newId(), { text: t.slice(0, 4000), by: myDev, kind: 'text' })
    closeAll()
  }

  const now = performance.now()
  // 날아가는 하트 정리
  if (flying.some((f) => now - f.at > 1300)) setTimeout(() => setFlying((fs) => fs.filter((f) => performance.now() - f.at <= 1300)), 0)
  const mb = meB()
  const pb = ptB()
  const ptOnline = sync?.state === 'connected' && now - partnerSeen.current < 8000

  return (
    <div className="pet-layer">
      {bodies.current.map((b, i) => {
        // 혼자 쓸 때(짝이 없을 때)는 상대 캐릭터를 띄우지 않는다
        if (b.who === 'partner' && !paired) return null
        const f = frames[b.who]
        const m = b.mode
        let src = f[F.idle]
        if (m === 'walk') src = f[Math.floor(b.step * 4) % 2 ? F.walkB : F.walkA]
        else if (m === 'wave' || m === 'drag' || m === 'fall') src = f[F.wave]
        else if (m === 'jump') src = f[F.jump]
        else if (m === 'sit') src = f[F.sit]
        else if (m === 'sleep') src = f[F.sleep]
        else if (m === 'heart') src = f[F.heart]
        else if (m === 'sad') src = f[F.sad]
        const flip = m === 'walk' && b.dir < 0 ? -1 : 1
        const jumpY = m === 'jump' ? Math.abs(Math.sin(((now % 650) / 650) * Math.PI)) * H * 0.28 : 0
        const bob = m === 'idle' ? Math.sin(now / 600 + i) * 1.2 : 0
        const bub = bubbles.find((x) => x.who === b.who)
        const other = i === 0 ? pb : mb
        const otherBub = bubbles.find((x) => x.who !== b.who)
        const raise = b.who === 'partner' && bub && otherBub && Math.abs(other.x - b.x) < 240 ? (otherBub.img ? 128 : 52) : 0
        const typing = b.who === 'partner' && now - typingAt < 4500 && typingAt > 0
        return (
          <div key={b.who} className={`pet${m === 'drag' ? ' dragging' : ''}${b.who === 'partner' && !ptOnline ? ' offline' : ''}`} style={{ left: b.x, top: b.y - bob - jumpY, width: H, height: H }} onMouseDown={(e) => onDown(e, b.who)} title={b.who === 'me' ? `${names.me} · 누르면 행동 고르기 · 두 번 누르면 대화 창 · 끌어서 옮기기` : `${names.partner}${ptOnline ? '' : ' · 상대 PC 가 꺼져 있거나 자리를 비웠어요'}`}>
            <img src={src} alt="" draggable={false} style={{ transform: `scaleX(${flip})` }} />
            {m === 'sleep' && (
              <span className="pzz">
                <i>z</i>
                <i>z</i>
                <i>Z</i>
              </span>
            )}
            {bub ? (
              <div className={`pbub${bub.img ? ' img' : ''}`} style={raise ? { marginBottom: raise } : undefined} onMouseDown={(e) => e.stopPropagation()} onClick={() => void window.api.openChatWindow()}>
                {bub.img && <img src={bub.img} alt="" />}
                {bub.text && <span>{bub.text}</span>}
              </div>
            ) : typing ? (
              <div className="pbub typing">
                <i />
                <i />
                <i />
              </div>
            ) : null}
          </div>
        )
      })}
      {flying.map((fl, k) => {
        const t = Math.min(1, (now - fl.at) / 1100)
        const from = fl.from === 'me' ? mb : pb
        const to = fl.from === 'me' ? pb : mb
        const x = from.x + H / 2 + (to.x - from.x) * t
        const y = from.y + H * 0.3 - Math.sin(t * Math.PI) * H * 0.9
        return (
          <div key={k} className="pheart" style={{ left: x - 14, top: y, opacity: t < 0.9 ? 1 : 1 - (t - 0.9) * 10, transform: `scale(${0.8 + Math.sin(t * Math.PI) * 0.6})` }}>
            ♥
          </div>
        )
      })}
      {menu && (
        <div className="pmenu" style={{ left: Math.max(8, Math.min(window.innerWidth - 220, (menu === 'me' ? mb : pb).x + H / 2 - 110)), top: Math.max(8, (menu === 'me' ? mb : pb).y - 64) }} onMouseDown={(e) => e.stopPropagation()}>
          {menu === 'me' ? (
            <>
              <button onClick={openInput}>말하기</button>
              {paired && <button onClick={sendHeart}>하트 보내기</button>}
              <button onClick={() => (act('wave'), setMenu(null))}>손 흔들기</button>
              <button onClick={() => (act('jump'), setMenu(null))}>점프</button>
              <button onClick={() => (act('sit', 30000), setMenu(null))}>앉기</button>
              <button onClick={() => (act(mb.mode === 'sleep' ? 'wave' : 'sleep', mb.mode === 'sleep' ? 0 : 10 * 60000), setMenu(null))}>{mb.mode === 'sleep' ? '일어나기' : '잠자기'}</button>
              {paired && <button
                onClick={() => {
                  const b = meB()
                  b.target = Math.max(0, Math.min(span(), pb.x + (pb.x > b.x ? -H * 0.75 : H * 0.75)))
                  b.mode = 'walk'
                  b.hold = 0
                  setMenu(null)
                }}
              >
                옆으로 가기
              </button>}
              <button onClick={() => (setMenu(null), void window.api.openChatWindow())}>대화 창</button>
            </>
          ) : (
            <>
              <span className="pmenu-name">
                {names.partner}
                {ptOnline ? '' : ' · 자는 중'}
              </span>
              <button onClick={sendHeart}>하트 보내기</button>
              <button onClick={openInput}>말 걸기</button>
              <button onClick={() => (setMenu(null), void window.api.openChatWindow())}>대화 창</button>
            </>
          )}
          <button className="x" onClick={closeAll} aria-label="닫기">
            닫기
          </button>
        </div>
      )}
      {input !== null && (
        <div className="pinput" style={{ left: Math.max(8, Math.min(window.innerWidth - 300, mb.x + H / 2 - 150)), top: Math.max(8, mb.y - 96) }}>
          <textarea
            ref={inputRef}
            value={input}
            rows={2}
            placeholder={`${names.partner}에게 한마디 (Enter 보내기 · Esc 닫기)`}
            onChange={(e) => {
              setInput(e.target.value)
              void window.api.typing()
            }}
            onKeyDown={(e) => {
              if (isEnter(e) && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
              if (e.key === 'Escape') closeAll()
            }}
          />
          <div className="pinput-row">
            <button onClick={() => void window.api.openChatWindow()}>대화 창</button>
            <span style={{ flex: 1 }} />
            <button onClick={closeAll}>닫기</button>
            <button className="on" onClick={send}>
              보내기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
