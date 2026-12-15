import { useEffect, useMemo, useState, type JSX } from 'react'
import { addDays } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, todayYmd, useRow, useRows } from '@/store/db'
import { me, partnerName, useProfile } from '@/store/profile'
import { pickFairs, useFairs } from '@/data/feeds'
import { FairLines } from '@/common/FairBox'
import { Comments } from '@/common/Comments'
import { Icon } from '@/common/icons'
import { Modal, Seg, Stars, TextField, toast, isEnter } from '@/common/ui'
import { commas, man, parseWon } from '@/common/format'
import { go } from '@/app/router'
import { Sketch } from './Sketch'
import { PhoneUpload } from './PhoneUpload'

/** 앨범 (albums 모음) */
export type AlbumType = 'hall' | 'dress' | 'studio' | 'makeup' | 'etc'
export interface AlbumRow {
  name?: string
  type?: AlbumType
  item?: string | null
  visit?: string | null
  meal?: number | null
  minGuests?: number | null
  rental?: number | null
  mood?: string | null
  transport?: string | null
  memo?: string | null
  cover?: string | null
  [k: `qa.${string}`]: string | undefined
}

/** 사진 (photos 모음) */
export interface PhotoRow {
  album?: string
  slot?: string | null
  sha?: string
  ext?: string
  name?: string
  takenAt?: string
  kind?: 'photo' | 'sketch' | 'pdf'
  memo?: string | null
  best?: boolean
  use?: 'main' | 'shoot' | null
  silhouette?: string | null
  [k: `stars.${string}` | `heart.${string}`]: number | boolean | undefined
}

export const TYPE_KO: Record<AlbumType, string> = { hall: '웨딩홀', dress: '드레스숍', studio: '스튜디오', makeup: '메이크업', etc: '기타' }
const TYPE_ITEM: Record<AlbumType, string> = { hall: 'venue.tour', dress: 'sdm.dresstour', studio: 'sdm.studio', makeup: 'sdm.makeup', etc: '' }

export const HALL_SLOTS: [string, string][] = [
  ['lobby', '로비'],
  ['ceremony', '예식홀'],
  ['bride', '신부대기실'],
  ['banquet', '연회장(식사)'],
  ['outside', '주차·외관'],
  ['quote', '견적서'],
  ['etc', '기타']
]
const DRESS_SLOTS: [string, string][] = [
  ['sketch', '도안'],
  ['photo', '사진'],
  ['shop', '숍에서 준 사진']
]

/** 홀투어 현장 질문 (흔히 묻는 것 · 답은 앨범에 바로 적는다) */
export const HALL_QUESTIONS = [
  '식대(1인)와 메뉴 구성, 시식 가능 여부',
  '보증 인원과 줄일 수 있는 시기',
  '대관료·연출비·꽃장식 기본 포함 범위',
  '예식 간격(앞뒤 예식과 몇 분 차이)',
  '신부대기실 크기와 쓰는 시간',
  '주차 대수와 하객 무료 주차 시간',
  '폐백실 유무와 비용',
  '음향·영상·외부 스냅 반입',
  '계약금과 잔금 내는 때',
  '해지·날짜 변경 때 위약금',
  '식권·답례품 정산 방식',
  '이번 달 계약 혜택과 그 조건'
]

export function Album({ rest }: { rest: string[] }): JSX.Element {
  const id = rest[0]
  const [creating, setCreating] = useState<{ item?: string } | null>(null)
  useEffect(() => {
    const m = /^new:(.+)$/.exec(id ?? '')
    if (m) {
      setCreating({ item: m[1] })
      go('album')
    }
  }, [id])
  if (id && !id.startsWith('new:')) return <AlbumView id={id} />
  return (
    <>
      <AlbumList onNew={() => setCreating({})} />
      {creating && <NewAlbum item={creating.item} onClose={() => setCreating(null)} />}
    </>
  )
}

function AlbumList({ onNew }: { onNew: () => void }): JSX.Element {
  const albums = useRows<AlbumRow>('albums').filter((a) => !a.id.startsWith('rec-'))
  const photos = useRows<PhotoRow>('photos')
  const [tab, setTab] = useState<AlbumType | 'all'>('all')
  const [grouping, setGrouping] = useState<string[] | null>(null)
  const [phone, setPhone] = useState(false)
  const shown = albums.filter((a) => tab === 'all' || a.type === tab).sort((a, b) => b._t - a._t)
  const count = (aid: string): number => photos.filter((p) => p.album === aid).length
  const cover = (a: AlbumRow & { id: string }): string | null => {
    const ph = (a.cover && photos.find((p) => p.id === a.cover)) || photos.find((p) => p.album === a.id && p.kind !== 'pdf')
    return ph ? window.api.mediaUrl(ph.id, true) : null
  }
  const bulk = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (!paths.length) return
    const ids = await window.api.mediaAdd('inbox', paths)
    setGrouping(ids)
  }
  const inbox = photos.filter((p) => p.album === 'inbox').map((p) => p.id)
  return (
    <div className="page wide">
      <div className="row wrap" style={{ gap: 10, marginBottom: 14 }}>
        <Seg<AlbumType | 'all'>
          value={tab}
          onChange={setTab}
          options={[
            ['all', '전체'],
            ['hall', '웨딩홀'],
            ['dress', '드레스'],
            ['studio', '스튜디오'],
            ['makeup', '메이크업']
          ]}
        />
        <div className="grow" />
        <button className="btn small" onClick={() => setPhone(true)}>
          <Icon name="phone" size={15} /> 휴대폰에서 올리기
        </button>
        <button className="btn small" onClick={() => void bulk()}>
          <Icon name="upload" size={15} /> 사진 한꺼번에 넣기
        </button>
        <button className="btn primary small" onClick={onNew}>
          <Icon name="plus" size={15} /> 앨범
        </button>
      </div>
      {inbox.length > 0 && !grouping && (
        <div className="ck-tip row" style={{ marginBottom: 12 }}>
          <span className="grow">아직 앨범을 고르지 않은 사진이 {inbox.length}장 있어요.</span>
          <button className="btn small" onClick={() => setGrouping(inbox)}>
            앨범 나누기
          </button>
        </div>
      )}
      {shown.length ? (
        <div className="alb-grid">
          {shown.map((a) => (
            <button key={a.id} className="alb-card card" onClick={() => go('album/' + a.id)}>
              <div className="alb-cover">{cover(a) ? <img src={cover(a)!} alt="" /> : <Icon name="album" size={30} />}</div>
              <div className="alb-meta">
                <b className="ellipsis">{a.name}</b>
                <span className="muted small">
                  {TYPE_KO[a.type ?? 'etc']} · {count(a.id)}장{a.meal ? ` · 식대 ${commas(a.meal)}원` : ''}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyAlbums type={tab} onNew={onNew} />
      )}
      {grouping && <GroupByTime ids={grouping} onClose={() => setGrouping(null)} />}
      {phone && <PhoneUpload onClose={() => setPhone(false)} />}
    </div>
  )
}

function EmptyAlbums({ type, onNew }: { type: AlbumType | 'all'; onNew: () => void }): JSX.Element {
  const p = useProfile()
  const fairs = useFairs()
  const today = todayYmd()
  const showFair = type === 'all' || type === 'hall'
  const list = showFair ? pickFairs(fairs, { from: today, to: addDays(today, 16), kinds: ['wedding'], region: p.region ?? null, limit: 2, place: 'album' }) : []
  return (
    <div className="card pad">
      <div className="empty">
        <img src={new URL('../assets/empty-album.png', import.meta.url).href} alt="" />
        <b>홀투어·드레스투어 사진을 모아 보세요</b>
        <span>홀마다 앨범을 만들면 로비·예식홀·신부대기실·연회장 칸에 나눠 담고, 현장에서 물어본 것도 옆에 적어 둘 수 있어요.</span>
        <button className="btn primary" onClick={onNew}>
          첫 앨범 만들기
        </button>
      </div>
      {list.length > 0 && (
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
          <p className="sub small" style={{ marginBottom: 4 }}>
            아직 투어 전이라면, 가까운 웨딩박람회에서 여러 홀 조건을 먼저 들어 볼 수 있어요.
          </p>
          <FairLines fairs={list} place="album" />
        </div>
      )}
    </div>
  )
}

function NewAlbum({ item, onClose, presetIds }: { item?: string; onClose: () => void; presetIds?: string[] }): JSX.Element {
  const guess: AlbumType = item?.startsWith('venue') ? 'hall' : item === 'sdm.studio' ? 'studio' : item === 'sdm.makeup' ? 'makeup' : item?.startsWith('sdm') ? 'dress' : 'hall'
  const [type, setType] = useState<AlbumType>(guess)
  const [name, setName] = useState('')
  const make = async (): Promise<void> => {
    const id = newId()
    await db.set('albums', id, { name: name.trim().slice(0, 40), type, item: item ?? (TYPE_ITEM[type] || null), visit: todayYmd() })
    if (presetIds?.length) await db.setMany(presetIds.map((pid) => ({ col: 'photos' as const, id: pid, patch: { album: id } })))
    onClose()
    go('album/' + id)
  }
  return (
    <Modal
      title="새 앨범"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!name.trim()} onClick={() => void make()}>
            만들기
          </button>
        </>
      }
    >
      <div className="stack">
        <Seg<AlbumType> value={type} onChange={setType} options={(Object.keys(TYPE_KO) as AlbumType[]).map((k) => [k, TYPE_KO[k]])} />
        <input className="input" autoFocus value={name} placeholder={type === 'hall' ? '예: 아펠가모 광화문' : type === 'dress' ? '예: 라포레 드레스' : '이름'} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => isEnter(e) && name.trim() && void make()} />
      </div>
    </Modal>
  )
}

/** 여러 장을 한꺼번에 넣으면 찍은 시각 사이가 40분 넘게 벌어진 곳에서 나눠 홀별로 묶자고 제안한다 */
export function GroupByTime({ ids, onClose }: { ids: string[]; onClose: () => void }): JSX.Element {
  const photos = useRows<PhotoRow>('photos')
  const albums = useRows<AlbumRow>('albums').filter((a) => !a.id.startsWith('rec-'))
  const mine = photos.filter((p) => ids.includes(p.id) && p.album === 'inbox').sort((a, b) => ((a.takenAt ?? '') < (b.takenAt ?? '') ? -1 : 1))
  const groups = useMemo(() => {
    const out: (PhotoRow & { id: string })[][] = []
    let prev = ''
    for (const p of mine) {
      const t = p.takenAt ?? ''
      const gap = prev && t ? (Date.parse(t.replace(' ', 'T')) - Date.parse(prev.replace(' ', 'T'))) / 60000 : 0
      if (!out.length || gap > 40) out.push([])
      out[out.length - 1].push(p)
      prev = t
    }
    return out
  }, [mine.map((p) => p.id).join()])
  const [names, setNames] = useState<string[]>(() => groups.map((_, i) => `홀 ${i + 1}`))
  const [targets, setTargets] = useState<string[]>(() => groups.map(() => ''))
  const apply = async (): Promise<void> => {
    const changes: { col: 'albums' | 'photos'; id: string; patch: Record<string, Json> }[] = []
    groups.forEach((g, i) => {
      let aid = targets[i]
      if (!aid) {
        aid = newId()
        changes.push({ col: 'albums', id: aid, patch: { name: (names[i] || `홀 ${i + 1}`).slice(0, 40), type: 'hall', item: 'venue.tour', visit: g[0]?.takenAt?.slice(0, 10) ?? todayYmd() } })
      }
      for (const p of g) changes.push({ col: 'photos', id: p.id, patch: { album: aid } })
    })
    await db.setMany(changes)
    toast(`${groups.length}개 앨범으로 나눴어요`)
    onClose()
  }
  if (!mine.length) {
    return (
      <Modal title="사진 나누기" onClose={onClose}>
        <p className="sub">나눌 사진이 없어요.</p>
      </Modal>
    )
  }
  return (
    <Modal
      wide
      title={`찍은 시각으로 ${groups.length}곳으로 나눴어요`}
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            나중에
          </button>
          <button className="btn primary" onClick={() => void apply()}>
            이대로 넣기
          </button>
        </>
      }
    >
      <p className="sub" style={{ marginTop: 0 }}>
        하루에 여러 홀을 돌았다면 사진 사이가 크게 벌어진 곳에서 나눴어요. 홀 이름을 적거나 있던 앨범을 골라 주세요.
      </p>
      <div className="stack">
        {groups.map((g, i) => (
          <div key={i} className="grp">
            <div className="row" style={{ gap: 8 }}>
              <b className="num" style={{ width: 150 }}>
                {g[0].takenAt?.slice(5).replace('-', '/')} ~ {g[g.length - 1].takenAt?.slice(11)}
              </b>
              <span className="muted small" style={{ width: 50 }}>
                {g.length}장
              </span>
              <select className="select" style={{ width: 180 }} value={targets[i]} onChange={(e) => setTargets(targets.map((t, j) => (j === i ? e.target.value : t)))}>
                <option value="">새 앨범</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {!targets[i] && <input className="input grow" value={names[i]} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />}
            </div>
            <div className="grp-thumbs">
              {g.slice(0, 10).map((p) => (
                <img key={p.id} src={window.api.mediaUrl(p.id, true)} alt="" />
              ))}
              {g.length > 10 && <span className="muted small">+{g.length - 10}</span>}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}

function AlbumView({ id }: { id: string }): JSX.Element {
  const a = useRow<AlbumRow>('albums', id)
  const photos = useRows<PhotoRow>('photos').filter((p) => p.album === id)
  const [slot, setSlot] = useState<string>('all')
  const [view, setView] = useState<string | null>(null)
  const [sketch, setSketch] = useState(false)
  const [, setReady] = useState(0)
  useEffect(() => window.api.onMediaReady(() => setReady((n) => n + 1)), [])
  if (!a) {
    return (
      <div className="page">
        <button className="btn ghost" onClick={() => go('album')}>
          <Icon name="chevronLeft" /> 앨범
        </button>
      </div>
    )
  }
  const type = a.type ?? 'etc'
  const slots = type === 'hall' ? HALL_SLOTS : type === 'dress' ? DRESS_SLOTS : []
  const list = photos.filter((p) => slot === 'all' || (p.slot ?? (type === 'hall' ? 'etc' : 'photo')) === slot).sort((x, y) => ((x.takenAt ?? '') < (y.takenAt ?? '') ? -1 : 1))
  const set = (patch: Record<string, Json>): void => void db.set('albums', id, patch)
  const add = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (paths.length) await window.api.mediaAdd(id, paths, slot !== 'all' ? slot : undefined)
  }
  const onDrop = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    const files = [...e.dataTransfer.files]
    for (const f of files) await window.api.mediaAddData(id, f.name, new Uint8Array(await f.arrayBuffer()), slot !== 'all' ? slot : undefined)
  }
  return (
    <div className="page wide alb-view" onDragOver={(e) => e.preventDefault()} onDrop={(e) => void onDrop(e)}>
      <div className="row" style={{ marginBottom: 12, gap: 10 }}>
        <button className="btn ghost small" onClick={() => go('album')}>
          <Icon name="chevronLeft" size={15} /> 앨범
        </button>
        <span className="tag accent">{TYPE_KO[type]}</span>
        <TextField className="input alb-name" value={a.name ?? ''} onSave={(v) => v.trim() && set({ name: v.trim().slice(0, 40) })} />
        <div className="grow" />
        {type === 'dress' && (
          <button className="btn small" onClick={() => setSketch(true)}>
            <Icon name="pen" size={15} /> 도안 그리기
          </button>
        )}
        <button className="btn primary small" onClick={() => void add()}>
          <Icon name="plus" size={15} /> 사진
        </button>
        <button
          className="btn ghost small danger"
          onClick={() => {
            if (photos.length && !confirmDelete(photos.length)) return
            void db.remove('albums', id)
            go('album')
          }}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
      <div className="alb-body">
        <div className="alb-main">
          {slots.length > 0 && (
            <div className="chips" style={{ marginBottom: 12 }}>
              <button className={`chip${slot === 'all' ? ' on' : ''}`} onClick={() => setSlot('all')}>
                전체 {photos.length}
              </button>
              {slots.map(([k, n]) => (
                <button key={k} className={`chip${slot === k ? ' on' : ''}`} onClick={() => setSlot(k)}>
                  {n} {photos.filter((p) => (p.slot ?? (type === 'hall' ? 'etc' : 'photo')) === k).length || ''}
                </button>
              ))}
            </div>
          )}
          {list.length ? (
            <div className="ph-grid">
              {list.map((p) => (
                <Thumb key={p.id} p={p} onClick={() => setView(p.id)} />
              ))}
            </div>
          ) : (
            <div className="card drop">
              <Icon name="upload" size={26} />
              <span>사진을 여기로 끌어 오거나 「사진」을 눌러 넣어 주세요{type === 'dress' ? '. 촬영이 안 되는 숍이면 도안을 그려 두세요' : ''}</span>
            </div>
          )}
        </div>
        <aside className="alb-side">
          {type === 'hall' && <HallInfo a={a} id={id} />}
          {type !== 'hall' && (
            <div className="card pad">
              <h4 className="ck-h" style={{ marginTop: 0 }}>
                메모
              </h4>
              <TextField multiline value={a.memo ?? ''} placeholder="견적, 분위기, 기억할 것" onSave={(v) => set({ memo: v.slice(0, 5000) || null })} />
              {type === 'dress' && <BestThree photos={photos} />}
            </div>
          )}
        </aside>
      </div>
      {view && <Viewer ids={list.map((p) => p.id)} start={view} onClose={() => setView(null)} albumType={type} />}
      {sketch && <Sketch albumId={id} onClose={() => setSketch(false)} />}
    </div>
  )
}

function confirmDelete(n: number): boolean {
  // 브라우저 확인 창 대신 두 번 누르기
  const k = '__delAlbum'
  const w = window as unknown as Record<string, number>
  if (w[k] && Date.now() - w[k] < 4000) return true
  w[k] = Date.now()
  toast(`사진 ${n}장이 같이 숨겨져요. 지우려면 한 번 더 눌러 주세요.`)
  return false
}

export function Thumb({ p, onClick }: { p: PhotoRow & { id: string }; onClick: () => void }): JSX.Element {
  const hearts = Object.entries(p).filter(([k, v]) => k.startsWith('heart.') && v === true).length
  const stars = Object.entries(p)
    .filter(([k, v]) => k.startsWith('stars.') && typeof v === 'number' && v > 0)
    .map(([, v]) => v as number)
  const avg = stars.length ? stars.reduce((s, x) => s + x, 0) / stars.length : 0
  return (
    <button className="ph" onClick={onClick}>
      {p.kind === 'pdf' ? (
        <div className="ph-pdf">
          <Icon name="record" size={28} />
          <span className="small ellipsis">{p.name}</span>
        </div>
      ) : (
        <img src={window.api.mediaUrl(p.id, true)} alt="" loading="lazy" />
      )}
      <span className="ph-badges">
        {p.best && <span className="tag accent">베스트</span>}
        {p.kind === 'sketch' && <span className="tag">도안</span>}
        {hearts > 0 && (
          <span className="tag accent">
            <Icon name="heart" size={11} /> {hearts}
          </span>
        )}
        {avg > 0 && <span className="tag amber">{avg.toFixed(1)}</span>}
      </span>
    </button>
  )
}

function HallInfo({ a, id }: { a: AlbumRow; id: string }): JSX.Element {
  const p = useProfile()
  const set = (patch: Record<string, Json>): void => void db.set('albums', id, patch)
  const guests = p.guests ?? a.minGuests ?? 0
  const est = a.meal && guests ? a.meal * guests + (a.rental ?? 0) : null
  return (
    <>
      <div className="card pad">
        <h4 className="ck-h" style={{ marginTop: 0 }}>
          홀 정보
        </h4>
        <div className="hall-info">
          <label>식대(1인)</label>
          <TextField className="input num" value={a.meal ? commas(a.meal) : ''} placeholder="원" onSave={(v) => set({ meal: parseWon(v) })} />
          <label>보증 인원</label>
          <TextField className="input num" value={a.minGuests ? String(a.minGuests) : ''} onSave={(v) => set({ minGuests: parseInt(v.replace(/\D/g, ''), 10) || null })} />
          <label>대관료</label>
          <TextField className="input num" value={a.rental ? commas(a.rental) : ''} placeholder="원" onSave={(v) => set({ rental: parseWon(v) })} />
          <label>분위기</label>
          <TextField value={a.mood ?? ''} placeholder="밝음, 층고 높음" onSave={(v) => set({ mood: v || null })} />
          <label>교통</label>
          <TextField value={a.transport ?? ''} placeholder="역에서 5분, 주차 200대" onSave={(v) => set({ transport: v || null })} />
        </div>
        {est && (
          <p className="sub small" style={{ marginBottom: 0 }}>
            총액 추정 {man(est)} (하객 {guests}명 기준)
          </p>
        )}
      </div>
      <div className="card pad" style={{ marginTop: 12 }}>
        <h4 className="ck-h" style={{ marginTop: 0 }}>
          현장에서 물어볼 것
        </h4>
        <div className="qa">
          {HALL_QUESTIONS.map((q, i) => (
            <div key={i} className="qa-row">
              <span className="small">{q}</span>
              <TextField className="input qa-in" value={(a[`qa.${i}`] as string) ?? ''} placeholder="답" onSave={(v) => set({ [`qa.${i}`]: v.slice(0, 300) || null })} />
            </div>
          ))}
        </div>
      </div>
      <div className="card pad" style={{ marginTop: 12 }}>
        <h4 className="ck-h" style={{ marginTop: 0 }}>
          메모
        </h4>
        <TextField multiline value={a.memo ?? ''} onSave={(v) => set({ memo: v.slice(0, 5000) || null })} />
      </div>
    </>
  )
}

export function BestThree({ photos }: { photos: (PhotoRow & { id: string })[] }): JSX.Element {
  const best = photos.filter((p) => p.best)
  return (
    <>
      <h4 className="ck-h">베스트 {best.length}/3</h4>
      {best.length ? (
        <div className="grp-thumbs">
          {best.map((p) => (
            <img key={p.id} src={window.api.mediaUrl(p.id, true)} alt="" />
          ))}
        </div>
      ) : (
        <p className="hint">사진을 크게 열어 「베스트」를 누르면 여기에 모여요.</p>
      )}
    </>
  )
}

/** 크게 보기 · 넘겨 보기 · 둘의 별점·하트·한 줄 메모·댓글 */
export function Viewer({ ids, start, onClose, albumType }: { ids: string[]; start: string; onClose: () => void; albumType: AlbumType }): JSX.Element {
  const [i, setI] = useState(Math.max(0, ids.indexOf(start)))
  const pid = ids[i]
  const p = useRow<PhotoRow>('photos', pid)
  const prof = useProfile()
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
      if (e.key === 'ArrowRight') setI((x) => Math.min(ids.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [ids.length, onClose])
  if (!p) return <></>
  const set = (patch: Record<string, Json>): void => void db.set('photos', pid, patch)
  const partnerDev = Object.keys(prof).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  const slots = albumType === 'hall' ? HALL_SLOTS : albumType === 'dress' ? DRESS_SLOTS : []
  return (
    <div className="viewer">
      <div className="viewer-img" onClick={onClose}>
        {p.kind === 'pdf' ? (
          <button className="btn" onClick={(e) => (e.stopPropagation(), void window.api.mediaOpen(pid))}>
            PDF 열기
          </button>
        ) : (
          <img src={window.api.mediaUrl(pid)} alt="" onClick={(e) => e.stopPropagation()} />
        )}
        {i > 0 && (
          <button className="vnav l" onClick={(e) => (e.stopPropagation(), setI(i - 1))} aria-label="이전">
            <Icon name="chevronLeft" size={26} />
          </button>
        )}
        {i < ids.length - 1 && (
          <button className="vnav r" onClick={(e) => (e.stopPropagation(), setI(i + 1))} aria-label="다음">
            <Icon name="chevronRight" size={26} />
          </button>
        )}
      </div>
      <aside className="viewer-side">
        <div className="row">
          <span className="muted small grow num">
            {i + 1} / {ids.length} · {p.takenAt}
          </span>
          <button className="btn ghost icon" onClick={onClose} aria-label="닫기">
            <Icon name="close" />
          </button>
        </div>
        <div className="vrow">
          <span className="small sub">{me(prof)?.name || '나'}</span>
          <Stars value={(p[`stars.${db.dev}`] as number) ?? 0} onChange={(v) => set({ [`stars.${db.dev}`]: v })} />
          <button className={`btn ghost icon heart${p[`heart.${db.dev}`] ? ' on' : ''}`} onClick={() => set({ [`heart.${db.dev}`]: !p[`heart.${db.dev}`] })} aria-label="하트">
            <Icon name="heart" />
          </button>
        </div>
        <div className="vrow">
          <span className="small sub">{partnerName(prof)}</span>
          <Stars value={partnerDev ? ((p[`stars.${partnerDev}`] as number) ?? 0) : 0} />
          {partnerDev && p[`heart.${partnerDev}`] && <Icon name="heart" className="heart-on" />}
        </div>
        {slots.length > 0 && (
          <select className="select" value={p.slot ?? ''} onChange={(e) => set({ slot: e.target.value || null })}>
            <option value="">칸 고르기</option>
            {slots.map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        )}
        {albumType === 'dress' && (
          <div className="row" style={{ gap: 6 }}>
            <button className={`chip${p.best ? ' on' : ''}`} onClick={() => set({ best: !p.best })}>
              베스트
            </button>
            <button className={`chip${p.use === 'main' ? ' on' : ''}`} onClick={() => set({ use: p.use === 'main' ? null : 'main' })}>
              본식용
            </button>
            <button className={`chip${p.use === 'shoot' ? ' on' : ''}`} onClick={() => set({ use: p.use === 'shoot' ? null : 'shoot' })}>
              촬영용
            </button>
          </div>
        )}
        <TextField value={p.memo ?? ''} placeholder="한 줄 메모" onSave={(v) => set({ memo: v.slice(0, 300) || null })} />
        <h4 className="ck-h">댓글</h4>
        <Comments target={'photo:' + pid} label="사진" />
        <div className="grow" />
        <button
          className="btn ghost small danger"
          onClick={() => {
            void db.remove('photos', pid)
            if (ids.length <= 1) onClose()
            else setI(Math.max(0, i - 1))
          }}
        >
          <Icon name="trash" size={14} /> 이 사진 빼기
        </button>
      </aside>
    </div>
  )
}

/** 확정 기록 등에 붙는 작은 사진 줄 */
export function PhotoStrip({ albumId, emptyText }: { albumId: string; emptyText: string }): JSX.Element {
  const photos = useRows<PhotoRow>('photos').filter((p) => p.album === albumId)
  const [view, setView] = useState<string | null>(null)
  const add = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (paths.length) await window.api.mediaAdd(albumId, paths, 'quote')
  }
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {photos.map((p) => (
        <Thumb key={p.id} p={p} onClick={() => setView(p.id)} />
      ))}
      <button className="ph ph-add" onClick={() => void add()}>
        <Icon name="plus" size={22} />
      </button>
      {!photos.length && <span className="hint">{emptyText}</span>}
      {view && <Viewer ids={photos.map((p) => p.id)} start={view} onClose={() => setView(null)} albumType="etc" />}
    </div>
  )
}

export { NewAlbum }
