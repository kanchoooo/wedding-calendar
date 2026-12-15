import { useEffect, useRef, useState, type JSX } from 'react'
import { db } from '@/store/db'
import { Icon } from '@/common/icons'
import { Modal, Seg, toast } from '@/common/ui'

/**
 * 드레스 도안 틀 (기획서 3-6): 촬영이 안 되는 숍이 많아 신랑이 도안을 그린다.
 * 실루엣 기본형(옅은 선) 위에 펜으로 그리고, 라인·소재·비즈·네크라인을 메모한다.
 */
type Sil = 'aline' | 'mermaid' | 'ball' | 'slim' | 'none'
const SIL_KO: Record<Sil, string> = { aline: 'A라인', mermaid: '머메이드', ball: '벨라인', slim: '슬림', none: '빈 종이' }
const W = 520
const H = 700

function drawGuide(ctx: CanvasRenderingContext2D, sil: Sil): void {
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  if (sil === 'none') return
  ctx.save()
  ctx.strokeStyle = '#e2d6cb'
  ctx.lineWidth = 2
  ctx.setLineDash([6, 6])
  const cx = W / 2
  // 머리·목·어깨·팔 (얼굴은 그리지 않음)
  ctx.beginPath()
  ctx.ellipse(cx, 70, 26, 32, 0, 0, Math.PI * 2)
  ctx.moveTo(cx - 10, 100)
  ctx.lineTo(cx - 10, 118)
  ctx.moveTo(cx + 10, 100)
  ctx.lineTo(cx + 10, 118)
  ctx.moveTo(cx - 62, 132)
  ctx.quadraticCurveTo(cx, 112, cx + 62, 132)
  ctx.moveTo(cx - 62, 132)
  ctx.lineTo(cx - 80, 270)
  ctx.moveTo(cx + 62, 132)
  ctx.lineTo(cx + 80, 270)
  ctx.stroke()
  // 몸통(보디스)
  ctx.beginPath()
  ctx.moveTo(cx - 52, 140)
  ctx.lineTo(cx - 40, 250)
  ctx.lineTo(cx + 40, 250)
  ctx.lineTo(cx + 52, 140)
  ctx.stroke()
  // 치마
  ctx.beginPath()
  if (sil === 'aline') {
    ctx.moveTo(cx - 40, 250)
    ctx.lineTo(cx - 175, 660)
    ctx.quadraticCurveTo(cx, 680, cx + 175, 660)
    ctx.lineTo(cx + 40, 250)
  } else if (sil === 'mermaid') {
    ctx.moveTo(cx - 40, 250)
    ctx.quadraticCurveTo(cx - 62, 400, cx - 44, 500)
    ctx.quadraticCurveTo(cx - 150, 610, cx - 170, 665)
    ctx.quadraticCurveTo(cx, 680, cx + 170, 665)
    ctx.quadraticCurveTo(cx + 150, 610, cx + 44, 500)
    ctx.quadraticCurveTo(cx + 62, 400, cx + 40, 250)
  } else if (sil === 'ball') {
    ctx.moveTo(cx - 40, 250)
    ctx.bezierCurveTo(cx - 200, 290, cx - 225, 560, cx - 210, 660)
    ctx.quadraticCurveTo(cx, 690, cx + 210, 660)
    ctx.bezierCurveTo(cx + 225, 560, cx + 200, 290, cx + 40, 250)
  } else {
    ctx.moveTo(cx - 40, 250)
    ctx.lineTo(cx - 78, 665)
    ctx.quadraticCurveTo(cx, 675, cx + 78, 665)
    ctx.lineTo(cx + 40, 250)
  }
  ctx.stroke()
  ctx.restore()
}

export function Sketch({ albumId, onClose }: { albumId: string; onClose: () => void }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const [sil, setSil] = useState<Sil>('aline')
  const [color, setColor] = useState('#2a2420')
  const [size, setSize] = useState(3)
  const [eraser, setEraser] = useState(false)
  const [notes, setNotes] = useState({ line: '', fabric: '', beads: '', neck: '', memo: '' })
  const [dirty, setDirty] = useState(false)
  const strokes = useRef<{ c: string; s: number; e: boolean; pts: [number, number][] }[]>([])

  const redraw = (): void => {
    const ctx = ref.current!.getContext('2d')!
    drawGuide(ctx, sil)
    for (const st of strokes.current) {
      ctx.save()
      ctx.strokeStyle = st.e ? '#fff' : st.c
      ctx.lineWidth = st.e ? st.s * 5 : st.s
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      st.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
      ctx.restore()
    }
  }
  useEffect(redraw, [sil])

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]
  }
  const down = (e: React.PointerEvent): void => {
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    strokes.current.push({ c: color, s: size, e: eraser, pts: [pos(e)] })
    setDirty(true)
    redraw()
  }
  const move = (e: React.PointerEvent): void => {
    if (!e.buttons) return
    const st = strokes.current[strokes.current.length - 1]
    if (!st) return
    st.pts.push(pos(e))
    redraw()
  }

  const save = async (): Promise<void> => {
    const blob: Blob = await new Promise((r) => ref.current!.toBlob((b) => r(b!), 'image/png'))
    const id = await window.api.mediaAddData(albumId, `도안-${Date.now()}.png`, new Uint8Array(await blob.arrayBuffer()), 'sketch')
    const memo = [notes.line && `라인: ${notes.line}`, notes.fabric && `소재: ${notes.fabric}`, notes.beads && `비즈·장식: ${notes.beads}`, notes.neck && `네크라인: ${notes.neck}`, notes.memo].filter(Boolean).join(' · ')
    await db.set('photos', id, { kind: 'sketch', silhouette: sil === 'none' ? null : sil, memo: memo.slice(0, 300) || null })
    toast('도안을 앨범에 넣었어요')
    onClose()
  }

  return (
    <Modal
      wide
      title="드레스 도안 그리기"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!dirty && !Object.values(notes).some(Boolean)} onClick={() => void save()}>
            앨범에 넣기
          </button>
        </>
      }
    >
      <div className="sketch">
        <div>
          <canvas ref={ref} width={W} height={H} className="sketch-canvas" onPointerDown={down} onPointerMove={move} />
        </div>
        <div className="stack">
          <div className="field">
            <label>실루엣</label>
            <Seg<Sil> value={sil} onChange={setSil} options={(Object.keys(SIL_KO) as Sil[]).map((k) => [k, SIL_KO[k]])} />
          </div>
          <div className="field">
            <label>펜</label>
            <div className="row" style={{ gap: 6 }}>
              {['#2a2420', '#b5566a', '#3f6fa8', '#b57a1e', '#5d8a68'].map((c) => (
                <button key={c} className={`swatch${color === c && !eraser ? ' on' : ''}`} style={{ background: c }} onClick={() => (setColor(c), setEraser(false))} aria-label="펜 색" />
              ))}
              <button className={`chip${eraser ? ' on' : ''}`} onClick={() => setEraser(!eraser)}>
                지우개
              </button>
            </div>
            <input type="range" min={1} max={12} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button
              className="btn small"
              onClick={() => {
                strokes.current.pop()
                redraw()
              }}
            >
              <Icon name="refresh" size={14} /> 한 획 되돌리기
            </button>
            <button
              className="btn small"
              onClick={() => {
                strokes.current = []
                redraw()
              }}
            >
              다 지우기
            </button>
          </div>
          {(
            [
              ['line', '라인', '예: 허리선 높음, 뒤 트레인 길게'],
              ['fabric', '소재', '예: 실크, 미카도, 레이스'],
              ['beads', '비즈·장식', '예: 가슴에 비즈, 치마는 깔끔'],
              ['neck', '네크라인', '예: 오프숄더, 스위트하트'],
              ['memo', '메모', '숍 이름, 피팅 번호']
            ] as const
          ).map(([k, n, ph]) => (
            <div key={k} className="field">
              <label>{n}</label>
              <input className="input" value={notes[k]} placeholder={ph} onChange={(e) => setNotes({ ...notes, [k]: e.target.value })} />
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
