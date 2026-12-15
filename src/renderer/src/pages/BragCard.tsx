import { useEffect, useRef, useState, type JSX } from 'react'
import { dday, fmtLong, type Ymd } from '@shared/date'
import { Modal, Seg, toast } from '@/common/ui'
import { Icon } from '@/common/icons'
import { F, PET_FRAMES } from '@/common/art'
import JUA from '@/assets/fonts/Jua-Regular.ttf?url'

/**
 * 자랑 카드 (기획서 3-17): D-day·진행률을 인스타 피드 크기(1080×1350) 그림으로 저장
 * 글꼴 주아(OFL · 앱에 함께 넣음) · 캐릭터는 기본 강아지 신부·너구리 신랑
 */
type Theme = 'pink' | 'cream' | 'blue'
const THEMES: Record<Theme, { bg: [string, string]; ink: string; sub: string; accent: string; bar: string }> = {
  pink: { bg: ['#FCE9EC', '#F6D3DA'], ink: '#5A2E38', sub: '#8E5F69', accent: '#C2566E', bar: '#FFFFFF' },
  cream: { bg: ['#FBF6EE', '#F1E6D4'], ink: '#4A3B2C', sub: '#86735E', accent: '#B5566A', bar: '#FFFFFF' },
  blue: { bg: ['#E8F1FE', '#CFE2FB'], ink: '#1F3554', sub: '#56708F', accent: '#2F6FD0', bar: '#FFFFFF' }
}
const W = 1080
const H = 1350

let fontReady: Promise<void> | null = null
function loadFont(): Promise<void> {
  if (!fontReady) {
    const f = new FontFace('BragJua', `url(${JUA})`)
    fontReady = f.load().then((ff) => void document.fonts.add(ff))
  }
  return fontReady
}

function img(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = rej
    i.src = src
  })
}

export function BragCard({ wd, today, done, total, names, onClose }: { wd: Ymd; today: Ymd; done: number; total: number; names: string; onClose: () => void }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const [theme, setTheme] = useState<Theme>('pink')
  const [line, setLine] = useState('우리 결혼해요')
  const [showProg, setShowProg] = useState(true)

  useEffect(() => {
    let off = false
    void (async () => {
      await loadFont()
      const [bride, groom] = await Promise.all([img(PET_FRAMES.puppy[F.heart]), img(PET_FRAMES.tanuki[F.wave])])
      const c = ref.current
      if (!c || off) return
      const g = c.getContext('2d')!
      const t = THEMES[theme]
      const grad = g.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, t.bg[0])
      grad.addColorStop(1, t.bg[1])
      g.fillStyle = grad
      g.fillRect(0, 0, W, H)
      // 옅은 동그라미 무늬
      g.fillStyle = 'rgba(255,255,255,0.35)'
      for (const [x, y, r] of [
        [140, 180, 90],
        [960, 260, 60],
        [900, 1120, 110],
        [120, 1000, 50]
      ])
        g.beginPath(), g.arc(x, y, r, 0, Math.PI * 2), g.fill()
      g.textAlign = 'center'
      g.fillStyle = t.sub
      g.font = '52px BragJua'
      g.fillText(line.slice(0, 18), W / 2, 210)
      g.fillStyle = t.accent
      g.font = '300px BragJua'
      g.fillText(dday(wd, today), W / 2, 500)
      g.fillStyle = t.ink
      g.font = '56px BragJua'
      g.fillText(fmtLong(wd), W / 2, 600)
      if (names) {
        g.fillStyle = t.sub
        g.font = '46px BragJua'
        g.fillText(names.slice(0, 20), W / 2, 680)
      }
      // 캐릭터
      const size = 360
      g.drawImage(bride, W / 2 - size - 10, 720, size, size)
      g.drawImage(groom, W / 2 + 10, 720, size, size)
      if (showProg && total) {
        const pct = Math.round((done / total) * 100)
        const bx = 190
        const bw = W - 380
        const by = 1150
        g.fillStyle = 'rgba(255,255,255,0.7)'
        g.beginPath()
        g.roundRect(bx, by, bw, 34, 17)
        g.fill()
        g.fillStyle = t.accent
        g.beginPath()
        g.roundRect(bx, by, Math.max(34, (bw * pct) / 100), 34, 17)
        g.fill()
        g.fillStyle = t.ink
        g.font = '42px BragJua'
        g.fillText(`결혼 준비 ${pct}%`, W / 2, by - 24)
      }
      g.fillStyle = t.sub
      g.globalAlpha = 0.7
      g.font = '32px BragJua'
      g.fillText('웨딩캘린더', W / 2, H - 54)
      g.globalAlpha = 1
    })()
    return () => {
      off = true
    }
  }, [theme, line, showProg, wd, today, done, total, names])

  const save = async (): Promise<void> => {
    const c = ref.current
    if (!c) return
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
    if (!blob) return
    const f = await window.api.saveFile(`웨딩캘린더 ${dday(wd, today)}.png`, new Uint8Array(await blob.arrayBuffer()), [{ name: '그림', extensions: ['png'] }])
    if (f) toast('그림으로 저장했어요. 휴대폰으로 보내 인스타에 올려 보세요')
  }

  return (
    <Modal
      title="자랑 카드 만들기"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" onClick={() => void save()}>
            <Icon name="download" size={15} /> 그림으로 저장
          </button>
        </>
      }
    >
      <div className="brag">
        <canvas ref={ref} width={W} height={H} className="brag-canvas" />
        <div className="stack" style={{ gap: 12 }}>
          <div className="field">
            <label>색</label>
            <Seg<Theme>
              value={theme}
              onChange={setTheme}
              options={[
                ['pink', '분홍'],
                ['cream', '크림'],
                ['blue', '하늘']
              ]}
            />
          </div>
          <div className="field">
            <label>위 문구</label>
            <input className="input" value={line} maxLength={18} onChange={(e) => setLine(e.target.value)} />
          </div>
          <label className="toggle-row" style={{ padding: 0 }}>
            <input type="checkbox" checked={showProg} onChange={(e) => setShowProg(e.target.checked)} />
            <span>준비 진행률 넣기</span>
          </label>
          <span className="hint">인스타 피드 크기(1080×1350)예요. 이름은 설정의 이름으로 들어가요.</span>
        </div>
      </div>
    </Modal>
  )
}
