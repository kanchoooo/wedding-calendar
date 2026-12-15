import { useEffect, useRef, useState, type JSX } from 'react'
import { newId } from '@shared/db'
import { db, useDbVersion, useLocal } from '@/store/db'
import { me, partner, useProfile } from '@/store/profile'
import { petFrames, stickerUrl, type PetSpec } from '@/common/art'

/**
 * 화면 캐릭터 (마이펫처럼 · 사용자 요청 2026-12-15)
 * - 나와 상대 캐릭터가 화면 바닥을 걸어 다니고, 가끔 서로에게 다가가 하트를 띄운다
 * - 새 대화는 보낸 사람 캐릭터 위 말풍선으로 · 캐릭터를 누르면 말풍선 입력 → 대화로 보냄 · 두 번 누르면 대화 창
 * - 끌어서 옮길 수 있고 놓으면 바닥으로 떨어진다
 * 투명 창이라 마우스가 캐릭터·말풍선 위에 있을 때만 클릭을 받는다(pet:interactive).
 */
type Mode = 'idle' | 'walk' | 'wave' | 'drag' | 'fall'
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
}
interface Bubble {
  id: string
  who: 'me' | 'partner'
  text?: string
  img?: string
  until: number
}

const WALK = 38 // px/초

export function PetOverlay(): JSX.Element {
  const local = useLocal()
  const p = useProfile()
  useDbVersion()
  const H = Math.max(70, Math.min(220, local.petSize || 120))
  const [, frame] = useState(0)
  const bodies = useRef<Body[]>([])
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [input, setInput] = useState<string | null>(null)
  const [heart, setHeart] = useState<{ x: number; at: number } | null>(null)
  const [typingAt, setTypingAt] = useState(0)
  const drag = useRef<{ i: number; dx: number; dy: number; sx: number; sy: number; moved: boolean; at: number } | null>(null)
  const lastClick = useRef(0)
  const interactive = useRef(false)
  const seen = useRef<Set<string> | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const myDev = db.dev
  const pDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${myDev}`)?.slice(4) ?? null
  const myRole = me(p)?.role ?? 'bride'
  const ptRole = partner(p)?.role ?? (myRole === 'bride' ? 'groom' : 'bride')
  const frames = {
    me: petFrames((p as unknown as Record<string, PetSpec>)[`pet.${myDev}`], myRole, (id) => window.api.mediaUrl(id)),
    partner: petFrames(pDev ? (p as unknown as Record<string, PetSpec>)[`pet.${pDev}`] : undefined, ptRole, (id) => window.api.mediaUrl(id))
  }
  const names = { me: me(p)?.name || '나', partner: partner(p)?.name || '상대' }

  // 처음 자리
  if (!bodies.current.length) {
    const W = window.innerWidth
    const ground = window.innerHeight - H
    bodies.current = [
      { who: 'me', x: W * 0.62, y: ground, vy: 0, dir: -1, mode: 'idle', target: 0, until: performance.now() + 1500, step: 0 },
      { who: 'partner', x: W * 0.74, y: ground, vy: 0, dir: -1, mode: 'idle', target: 0, until: performance.now() + 2500, step: 0 }
    ]
  }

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
      const W = window.innerWidth
      const ground = window.innerHeight - H
      const bs = bodies.current
      for (const b of bs) {
        if (b.mode === 'drag') continue
        if (b.mode === 'fall') {
          b.vy += 2200 * d
          b.y += b.vy * d
          if (b.y >= ground) {
            b.y = ground
            b.vy = 0
            b.mode = 'wave'
            b.until = now + 900
          }
          continue
        }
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
        } else if (now > b.until) {
          // 다음 할 일: 아무 데나 걷기 · 상대에게 가기 · 그대로 쉬기
          const other = bs.find((o) => o !== b)!
          const r = Math.random()
          if (r < 0.55) b.target = 40 + Math.random() * (W - 80 - H)
          else if (r < 0.8) b.target = other.x + (other.x > b.x ? -H * 0.75 : H * 0.75)
          else {
            b.until = now + 3000 + Math.random() * 4000
            b.mode = 'idle'
            continue
          }
          b.target = Math.max(10, Math.min(W - H - 10, b.target))
          b.mode = 'walk'
        }
      }
      // 둘이 가까이 쉬고 있으면 가끔 하트
      const [a, c] = bs
      if (a.mode === 'idle' && c.mode === 'idle' && Math.abs(a.x - c.x) < H * 1.1 && Math.random() < 0.004) {
        setHeart({ x: (a.x + c.x) / 2 + H / 2, at: now })
        a.mode = c.mode = 'wave'
        a.until = c.until = now + 1400
        a.dir = c.x > a.x ? 1 : -1
        c.dir = a.x > c.x ? 1 : -1
      }
      frame((n) => (n + 1) % 1e9)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [H])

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
      fresh.push({ id: m.id, who, text, img: img ?? undefined, until: performance.now() + 4000 + Math.min(8000, (text?.length ?? 0) * 90) })
    }
    for (const v of votes) {
      if (seen.current.has('v' + v.id)) continue
      seen.current.add('v' + v.id)
      fresh.push({ id: v.id, who: v.by === myDev ? 'me' : 'partner', text: `투표: ${v.q ?? ''}`, until: performance.now() + 7000 })
    }
    if (!fresh.length) return
    setBubbles((bs) => [...bs.filter((b) => !fresh.some((f) => f.who === b.who)), ...fresh.slice(-2)])
    for (const f of fresh) {
      const b = bodies.current.find((x) => x.who === f.who)
      if (b && b.mode !== 'drag') {
        b.mode = 'wave'
        b.until = performance.now() + 1600
      }
    }
  })
  useEffect(() => {
    const t = setInterval(() => setBubbles((bs) => (bs.some((b) => b.until < performance.now()) ? bs.filter((b) => b.until >= performance.now()) : bs)), 500)
    const off = window.api.onPartnerTyping((at) => setTypingAt(at))
    const offBlur = window.api.onPetBlur(() => setInput(null))
    return () => {
      clearInterval(t)
      off()
      offBlur()
    }
  }, [])

  // 마우스가 캐릭터·말풍선 위에 있을 때만 클릭을 받는다
  useEffect(() => {
    const move = (e: MouseEvent): void => {
      if (drag.current) return onDragMove(e)
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const hit = !!el?.closest('.pet, .pbub, .pinput')
      if (hit !== interactive.current || input !== null) {
        interactive.current = hit || input !== null
        window.api.petInteractive(interactive.current)
      }
    }
    const up = (e: MouseEvent): void => onDragEnd(e)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  })

  function onDown(e: React.MouseEvent, i: number): void {
    e.preventDefault()
    const b = bodies.current[i]
    drag.current = { i, dx: e.clientX - b.x, dy: e.clientY - b.y, sx: e.clientX, sy: e.clientY, moved: false, at: performance.now() }
  }
  function onDragMove(e: MouseEvent): void {
    const d = drag.current!
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.moved = true
    if (!d.moved) return
    const b = bodies.current[d.i]
    b.mode = 'drag'
    b.x = Math.max(0, Math.min(window.innerWidth - H, e.clientX - d.dx))
    b.y = Math.max(0, Math.min(window.innerHeight - H, e.clientY - d.dy))
  }
  function onDragEnd(_e: MouseEvent): void {
    const d = drag.current
    if (!d) return
    drag.current = null
    const b = bodies.current[d.i]
    if (d.moved) {
      b.mode = 'fall'
      b.vy = 0
      return
    }
    // 누름: 두 번이면 대화 창, 한 번이면 말풍선 입력
    const now = performance.now()
    if (now - lastClick.current < 350) {
      setInput(null)
      void window.api.openChatWindow()
    } else {
      setInput('')
      window.api.petFocus()
      setTimeout(() => inputRef.current?.focus(), 30)
    }
    lastClick.current = now
    b.mode = 'wave'
    b.until = now + 1200
  }

  const send = (): void => {
    const t = (input ?? '').trim()
    if (t) void db.set('chat', newId(), { text: t.slice(0, 4000), by: myDev, kind: 'text' })
    setInput(null)
    interactive.current = false
    window.api.petInteractive(false)
  }

  const meBody = bodies.current.find((b) => b.who === 'me')!
  const now = performance.now()
  return (
    <div className="pet-layer">
      {bodies.current.map((b, i) => {
        const f = frames[b.who]
        const walking = b.mode === 'walk' && f[1] !== f[0]
        const src = b.mode === 'wave' || b.mode === 'drag' ? f[3] : walking ? f[Math.floor(b.step * 4) % 2 ? 2 : 1] : f[0]
        const flip = b.mode === 'walk' && b.dir < 0 ? -1 : 1
        const bob = b.mode === 'walk' && f[1] === f[0] ? Math.abs(Math.sin(b.step * 9)) * 6 : b.mode === 'idle' ? Math.sin(now / 600 + i) * 1.2 : 0
        const bub = bubbles.find((x) => x.who === b.who)
        // 둘이 붙어 있고 둘 다 말풍선이 있으면 상대 말풍선을 위로 올린다
        const other = bodies.current.find((o) => o !== b)!
        const otherBub = bubbles.find((x) => x.who === other.who)
        const raise = b.who === 'partner' && bub && otherBub && Math.abs(other.x - b.x) < 240 ? (otherBub.img ? 128 : 52) : 0
        const typing = b.who === 'partner' && now - typingAt < 4500 && typingAt > 0
        return (
          <div key={b.who} className={`pet${b.mode === 'drag' ? ' dragging' : ''}`} style={{ left: b.x, top: b.y - bob, width: H, height: H }} onMouseDown={(e) => onDown(e, i)} title={`${names[b.who]} · 누르면 말하기 · 두 번 누르면 대화 창`}>
            <img src={src} alt="" draggable={false} style={{ transform: `scaleX(${flip})` }} />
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
      {heart && now - heart.at < 1600 && (
        <div className="pheart" style={{ left: heart.x - 14, top: window.innerHeight - H - 30 - ((now - heart.at) / 1600) * 50, opacity: 1 - (now - heart.at) / 1600 }}>
          ♥
        </div>
      )}
      {input !== null && (
        <div className="pinput" style={{ left: Math.max(8, Math.min(window.innerWidth - 300, meBody.x + H / 2 - 150)), top: Math.max(8, meBody.y - 96) }}>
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
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
              if (e.key === 'Escape') {
                setInput(null)
                window.api.petInteractive(false)
              }
            }}
          />
          <div className="pinput-row">
            <button onClick={() => void window.api.openChatWindow()}>대화 창</button>
            <span style={{ flex: 1 }} />
            <button onClick={() => (setInput(null), window.api.petInteractive(false))}>닫기</button>
            <button className="on" onClick={send}>
              보내기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
