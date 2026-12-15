import { useRef, useState, type JSX } from 'react'
import { db, setLocal, useLocal } from '@/store/db'
import { me, partner, setProfile, useProfile } from '@/store/profile'
import { DEFAULT_PETS, PET_FRAMES, petFrames, type PetSpec } from '@/common/art'
import { Seg, toast } from '@/common/ui'

/**
 * 화면 캐릭터 꾸미기 (설정): 기본 캐릭터 고르기 · 내 그림 올리기(배경 자동으로 빼고 4자세로 자름) · 그림 만들기 프롬프트
 * 고른 캐릭터는 결혼 정보(profile)의 pet.<기기> 에 들어가 상대 PC 에도 같은 모습으로 보인다.
 */
export const PET_PROMPT = `[여기에 원하는 캐릭터를 적어 주세요. 예: 작고 동그란 하얀 고양이 신부, 짧은 면사포와 작은 꽃] 캐릭터의 스프라이트 시트를 그려 줘.
같은 캐릭터를 3x3 격자에 아홉 번 그려 줘(왼쪽에서 오른쪽, 위에서 아래 순서).
1 정면으로 서 있기 / 2 오른쪽으로 걷기(왼발 앞) / 3 오른쪽으로 걷기(오른발 앞)
4 한 손 흔들기 / 5 바닥에 웅크리고 잠자기(눈 감음) / 6 작은 빨간 하트를 날리며 뽀뽀
7 바닥에 앉기 / 8 두 팔 들고 신나게 점프 / 9 눈물 한 방울 흘리며 시무룩
아홉 칸 모두 디자인·크기·비율이 같고 발이 같은 높이에 있게, 전신이 다 보이게.
작고 동글동글한 몸, 점 같은 작은 눈, 분홍 볼, 얇은 갈색 선, 부드러운 파스텔 단색(그림자 없음).
배경 전체는 그라데이션 없는 마젠타(#FF00FF) 한 가지 색으로, 바닥·그림자·글자는 넣지 말아 줘.`

export function PetSettings(): JSX.Element {
  const local = useLocal()
  const p = useProfile()
  const mine = (p as unknown as Record<string, PetSpec | undefined>)[`pet.${db.dev}`]
  const pDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  const myRole = me(p)?.role ?? 'bride'
  const myFrames = petFrames(mine, myRole, (id) => window.api.mediaUrl(id))
  const ptFrames = petFrames(pDev ? (p as unknown as Record<string, PetSpec | undefined>)[`pet.${pDev}`] : undefined, partner(p)?.role ?? (myRole === 'bride' ? 'groom' : 'bride'), (id) => window.api.mediaUrl(id))
  const [grid, setGrid] = useState<1 | 2 | 3>(3)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const setPet = (spec: PetSpec | null): void => void setProfile({ [`pet.${db.dev}`]: spec as never })

  const upload = async (f: File): Promise<void> => {
    setBusy(true)
    try {
      const frames = await cutSprite(f, grid)
      const ids: string[] = []
      for (const [i, png] of frames.entries()) ids.push(await window.api.mediaAddData('pets', `캐릭터-${i}.png`, png))
      setPet({ kind: 'custom', photos: ids })
      toast('내 캐릭터로 바꿨어요. 상대 화면에도 이 모습으로 보여요.')
    } catch (err) {
      toast('그림을 읽지 못했어요. PNG·JPG 그림으로 다시 해 주세요.')
      console.warn(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card pad set-sec">
      <h3>화면 캐릭터</h3>
      <label className="toggle-row">
        <input type="checkbox" checked={local.petsOn} onChange={(e) => void setLocal({ petsOn: e.target.checked, petsAuto: false })} />
        <span className="grow">
          화면에 캐릭터 띄우기
          <span className="hint" style={{ display: 'block' }}>
            둘의 캐릭터가 화면 아래를 걸어 다니고, 새 대화가 오면 캐릭터 말풍선으로 보여요. 캐릭터를 누르면 바로 답할 수 있고, 두 번 누르면 대화 창이 열려요. 끌어서 옮길 수도 있어요.
          </span>
        </span>
      </label>
      <div className="row" style={{ gap: 10, margin: '6px 0 14px' }}>
        <span className="small sub" style={{ width: 52 }}>
          크기
        </span>
        <input type="range" min={80} max={200} step={10} value={local.petSize} onChange={(e) => void setLocal({ petSize: Number(e.target.value) })} />
        <span className="small muted num">{local.petSize}px</span>
      </div>
      <div className="grid2">
        <div className="pet-card">
          <b>내 캐릭터</b>
          <div className="pet-frames">
            {myFrames.map((u, i) => (
              <img key={i} src={u} alt="" />
            ))}
          </div>
          <div className="chips">
            {DEFAULT_PETS.map((d) => (
              <button key={d.id} className={`chip${(!mine && (myRole === 'groom' ? 'tanuki' : 'puppy') === d.id) || (mine?.kind === 'default' && mine.id === d.id) ? ' on' : ''}`} onClick={() => setPet({ kind: 'default', id: d.id })}>
                <img src={PET_FRAMES[d.id]?.[0]} alt="" style={{ width: 18, height: 18, objectFit: 'contain', verticalAlign: -4, marginRight: 4 }} />
                {d.name}
              </button>
            ))}
            <button className={`chip${mine?.kind === 'custom' ? ' on' : ''}`} disabled={busy} onClick={() => file.current?.click()}>
              {busy ? '만드는 중' : '내 그림 올리기'}
            </button>
          </div>
          <div className="row small" style={{ gap: 8, marginTop: 8 }}>
            <span className="sub">올릴 그림</span>
            <Seg<'1' | '2' | '3'> value={String(grid) as '1' | '2' | '3'} onChange={(v) => setGrid(Number(v) as 1 | 2 | 3)} options={[['3', '3x3 아홉 자세'], ['2', '2x2 네 자세'], ['1', '한 장']]} />
          </div>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void upload(f)
              e.target.value = ''
            }}
          />
        </div>
        <div className="pet-card">
          <b>{partner(p)?.name || '상대'} 캐릭터</b>
          <div className="pet-frames">
            {ptFrames.map((u, i) => (
              <img key={i} src={u} alt="" />
            ))}
          </div>
          <span className="hint">상대가 자기 PC 에서 고른 캐릭터가 여기에도 보여요.</span>
        </div>
      </div>
      <div className="prompt-box">
        <div className="row">
          <b className="grow">나만의 캐릭터 그림 만들기</b>
          <button className="btn small" onClick={() => void window.api.copyText(PET_PROMPT).then(() => toast('프롬프트를 복사했어요'))}>
            프롬프트 복사
          </button>
        </div>
        <p className="hint" style={{ margin: '4px 0 8px' }}>
          ChatGPT·제미나이 같은 그림 만들기에 아래 글을 붙여 넣고 [ ] 안을 바꿔 보세요. 아홉 자세가 있으면 잠자기·하트·점프 같은 행동도 내 그림으로 보여요. 내 사진을 함께 올리고 「이 사진 속 사람을 닮게」라고 덧붙여도 돼요. 나온 그림을 「내 그림 올리기」로 넣으면 배경을 빼고 네 자세로 잘라 드려요.
        </p>
        <pre className="prompt">{PET_PROMPT}</pre>
      </div>
    </section>
  )
}

/** 그림 → (배경 빼기) → 2x2 면 네 칸으로 잘라 → 같은 크기 캔버스 아래 가운데 → PNG 4장 */
export async function cutSprite(f: File, grid: boolean | number): Promise<Uint8Array[]> {
  const bmp = await createImageBitmap(f)
  const W = bmp.width
  const H = bmp.height
  const cv = new OffscreenCanvas(W, H)
  const ctx = cv.getContext('2d')!
  ctx.drawImage(bmp, 0, 0)
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  // 이미 투명한 그림이 아니면 네 귀퉁이 색을 배경으로 보고 뺀다
  const corner = (x: number, y: number): number[] => {
    const i = (y * W + x) * 4
    return [d[i], d[i + 1], d[i + 2], d[i + 3]]
  }
  const cs = [corner(2, 2), corner(W - 3, 2), corner(2, H - 3), corner(W - 3, H - 3)]
  if (cs.every((c) => c[3] > 200)) {
    const key = [0, 1, 2].map((k) => cs.reduce((s, c) => s + c[k], 0) / 4)
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - key[0], d[i + 1] - key[1], d[i + 2] - key[2])
      const a = Math.max(0, Math.min(1, (dist - 60) / 70))
      if (a < 1) {
        // 가장자리 번짐 빼기
        for (let k = 0; k < 3; k++) d[i + k] = a > 0 ? Math.max(0, Math.min(255, (d[i + k] - (1 - a) * key[k]) / a)) : 0
        d[i + 3] = Math.round(d[i + 3] * a)
      }
    }
    ctx.putImageData(img, 0, 0)
  }
  const cells: { x: number; y: number; w: number; h: number }[] = []
  const n = typeof grid === 'number' ? Math.max(1, Math.min(3, grid)) : grid ? 2 : 1
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x0 = Math.floor((W * i) / n)
      const y0 = Math.floor((H * j) / n)
      const x1 = Math.floor((W * (i + 1)) / n)
      const y1 = Math.floor((H * (j + 1)) / n)
      // 칸 안에서 그림이 있는 곳만
      let minX = x1,
        minY = y1,
        maxX = x0,
        maxY = y0
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++)
          if (d[(y * W + x) * 4 + 3] > 24) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
      if (maxX > minX && maxY > minY) cells.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 })
    }
  if (!cells.length) throw new Error('빈 그림')
  const mw = Math.max(...cells.map((c) => c.w))
  const mh = Math.max(...cells.map((c) => c.h))
  const s = 256 / Math.max(mw, mh)
  const out: Uint8Array[] = []
  for (const c of cells) {
    const o = new OffscreenCanvas(Math.round(mw * s), Math.round(mh * s))
    const oc = o.getContext('2d')!
    oc.imageSmoothingQuality = 'high'
    const w = c.w * s
    const h = c.h * s
    oc.drawImage(cv, c.x, c.y, c.w, c.h, (o.width - w) / 2, o.height - h, w, h)
    out.push(new Uint8Array(await (await o.convertToBlob({ type: 'image/png' })).arrayBuffer()))
  }
  return out
}

// 시험용 (화면 찍기 스크립트가 부름)
;(window as unknown as Record<string, unknown>).__cutSprite = cutSprite
