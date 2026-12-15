import { useState, type JSX } from "react"
import { newId, type Json } from '@shared/db'
import { db, useRow, useRows } from '@/store/db'
import { me, partnerName, useProfile } from '@/store/profile'
import { Icon } from '@/common/icons'
import { Empty, Modal, Seg, Stars, TextField, toast } from '@/common/ui'
import { commas, euro, man, parseWon } from "@/common/format"
import { go } from '@/app/router'
import type { AlbumRow, PhotoRow } from './Album'

/**
 * 비교 보드 (boards 모음 · 기획서 3-7)
 * 칸마다 e.<칸id> = { name, album, … } · 둘의 점수 score.<칸id>.<기기> = 1~5 · 정한 칸 chosen
 */
type BoardType = 'hall' | 'sdm' | 'honeymoon' | 'etc'
const BT_KO: Record<BoardType, string> = { hall: '웨딩홀', sdm: '스드메 패키지', honeymoon: '신혼여행지', etc: '기타' }
const BT_ITEM: Record<BoardType, string> = { hall: 'venue.compare', sdm: 'sdm.contract', honeymoon: 'honeymoon.plan', etc: '' }
const BT_REC: Record<BoardType, string> = { hall: 'venue', sdm: 'sdm', honeymoon: 'honeymoon', etc: 'etc' }

interface Entry {
  name?: string
  album?: string | null
  price?: number | null
  meal?: number | null
  minGuests?: number | null
  rental?: number | null
  pros?: string
  cons?: string
  memo?: string
  order?: number
}
interface Board {
  name?: string
  type?: BoardType
  item?: string | null
  chosen?: string | null
  [k: string]: Json | undefined
}

const FIELDS: Record<BoardType, [keyof Entry, string, 'money' | 'number' | 'text'][]> = {
  hall: [
    ['meal', '식대(1인)', 'money'],
    ['minGuests', '보증 인원', 'number'],
    ['rental', '대관료', 'money']
  ],
  sdm: [['price', '패키지 값', 'money']],
  honeymoon: [['price', '2인 예상 비용', 'money']],
  etc: [['price', '값', 'money']]
}

export function Compare({ rest }: { rest: string[] }): JSX.Element {
  const boards = useRows<Board>('boards')
  const [making, setMaking] = useState(false)
  const id = rest[0]
  if (id) return <BoardView id={id} />
  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 14 }}>
        <p className="sub grow" style={{ margin: 0 }}>
          후보를 2~4곳 나란히 놓고 둘이 점수를 매겨 보세요. 정하면 확정 기록으로 옮겨져요.
        </p>
        <button className="btn primary small" onClick={() => setMaking(true)}>
          <Icon name="plus" size={15} /> 비교 보드
        </button>
      </div>
      {boards.length ? (
        <div className="rec-grid">
          {boards.map((b) => {
            const n = Object.keys(b).filter((k) => k.startsWith('e.') && b[k]).length
            return (
              <button key={b.id} className="card pad rec-card" onClick={() => go('compare/' + b.id)}>
                <span className="tag accent">{BT_KO[b.type ?? 'etc']}</span>
                <b>{b.name}</b>
                <span className="sub small">
                  후보 {n}곳{b.chosen ? ' · 정했어요' : ''}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="card">
          <Empty art={new URL('../assets/empty-compare.png', import.meta.url).href} title="아직 비교 보드가 없어요" text="홀투어를 다녀왔다면 웨딩홀 비교 보드를 만들어 앨범과 같이 비교해 보세요.">
            <button className="btn primary" onClick={() => setMaking(true)}>
              비교 보드 만들기
            </button>
          </Empty>
        </div>
      )}
      {making && <NewBoard onClose={() => setMaking(false)} />}
    </div>
  )
}

function NewBoard({ onClose }: { onClose: () => void }): JSX.Element {
  const [type, setType] = useState<BoardType>('hall')
  const albums = useRows<AlbumRow>('albums').filter((a) => a.type === 'hall')
  const make = async (): Promise<void> => {
    const id = newId()
    const patch: Record<string, Json> = { name: `${BT_KO[type]} 비교`, type, item: BT_ITEM[type] || null }
    // 웨딩홀이면 홀 앨범을 후보로 바로 넣는다
    if (type === 'hall')
      albums.slice(0, 4).forEach((a, i) => {
        patch['e.' + newId()] = { name: a.name ?? '', album: a.id, meal: a.meal ?? null, minGuests: a.minGuests ?? null, rental: a.rental ?? null, order: i }
      })
    await db.set('boards', id, patch)
    onClose()
    go('compare/' + id)
  }
  return (
    <Modal
      title="무엇을 비교할까요?"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" onClick={() => void make()}>
            만들기
          </button>
        </>
      }
    >
      <Seg<BoardType> value={type} onChange={setType} options={(Object.keys(BT_KO) as BoardType[]).map((k) => [k, BT_KO[k]])} />
      {type === 'hall' && albums.length > 0 && <p className="hint">홀 앨범 {Math.min(4, albums.length)}곳을 후보로 바로 넣어 드려요.</p>}
    </Modal>
  )
}

function BoardView({ id }: { id: string }): JSX.Element {
  const b = useRow<Board>('boards', id)
  const p = useProfile()
  const photos = useRows<PhotoRow>('photos')
  const albums = useRows<AlbumRow>('albums')
  if (!b) return <div className="page" />
  const type = b.type ?? 'etc'
  const entries = Object.entries(b)
    .filter(([k, v]) => k.startsWith('e.') && v && typeof v === 'object')
    .map(([k, v]) => ({ eid: k.slice(2), ...(v as Entry) }))
    .sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
  const setE = (eid: string, patch: Partial<Entry>): void => {
    const cur = (b['e.' + eid] as Entry) ?? {}
    void db.set('boards', id, { ['e.' + eid]: { ...cur, ...patch } as unknown as Json })
  }
  const guests = p.guests ?? 0
  const partnerDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  const total = (e: Entry): number | null => (type === 'hall' ? (e.meal && (guests || e.minGuests) ? e.meal * Math.max(guests, e.minGuests ?? 0) + (e.rental ?? 0) : null) : (e.price ?? null))
  const cover = (e: Entry): string | null => {
    if (!e.album) return null
    const a = albums.find((x) => x.id === e.album)
    const ph = (a?.cover && photos.find((x) => x.id === a.cover)) || photos.find((x) => x.album === e.album && x.slot === 'ceremony') || photos.find((x) => x.album === e.album && x.kind !== 'pdf')
    return ph ? window.api.mediaUrl(ph.id, true) : null
  }
  const choose = async (e: Entry & { eid: string }): Promise<void> => {
    const rid = newId()
    const patch: Record<string, Json> = { kind: BT_REC[type], name: e.name ?? '', item: null, memo: [e.pros && `좋은 점: ${e.pros}`, e.cons && `아쉬운 점: ${e.cons}`].filter(Boolean).join('\n') || null }
    if (type === 'hall') Object.assign(patch, { meal: e.meal ?? null, minGuests: e.minGuests ?? null, rental: e.rental ?? null, total: total(e) })
    else patch.total = e.price ?? null
    await db.set('records', rid, patch)
    await db.set('boards', id, { chosen: e.eid })
    toast(`${euro(e.name ?? "")} 정했어요. 확정 기록에서 계약 내용을 채워 주세요.`)
    go('records/' + rid)
  }
  return (
    <div className="page wide">
      <div className="row" style={{ marginBottom: 12, gap: 10 }}>
        <button className="btn ghost small" onClick={() => go('compare')}>
          <Icon name="chevronLeft" size={15} /> 비교
        </button>
        <TextField className="input alb-name" value={b.name ?? ''} onSave={(v) => v.trim() && void db.set('boards', id, { name: v.trim().slice(0, 40) })} />
        <div className="grow" />
        {type === 'hall' && <span className="sub small">하객 {guests || '?'}명 기준 총액</span>}
        <button className="btn small" disabled={entries.length >= 4} onClick={() => setE(newId(), { name: '새 후보', order: entries.length })}>
          <Icon name="plus" size={15} /> 후보
        </button>
        <button
          className="btn ghost small danger"
          onClick={() => {
            void db.remove('boards', id)
            go('compare')
          }}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
      <div className="cmp" style={{ gridTemplateColumns: `140px repeat(${Math.max(1, entries.length)}, minmax(0, 1fr))` }}>
        <div className="cmp-h" />
        {entries.map((e) => (
          <div key={e.eid} className={`cmp-col-h${b.chosen === e.eid ? ' chosen' : ''}`}>
            <div className="cmp-cover">{cover(e) ? <img src={cover(e)!} alt="" /> : <Icon name="album" size={26} />}</div>
            <TextField className="input cmp-name" value={e.name ?? ''} onSave={(v) => setE(e.eid, { name: v.slice(0, 40) })} />
            {e.album && (
              <button className="linkbtn small" onClick={() => go('album/' + e.album)}>
                앨범 보기
              </button>
            )}
          </div>
        ))}
        {FIELDS[type].map(([k, label, t]) => (
          <Row key={k} label={label}>
            {entries.map((e) => (
              <div key={e.eid} className="cmp-cell">
                <TextField
                  className="input num"
                  value={typeof e[k] === 'number' ? (t === 'money' ? commas(e[k] as number) : String(e[k])) : ''}
                  placeholder={t === 'money' ? '원' : ''}
                  onSave={(v) => setE(e.eid, { [k]: t === 'money' ? parseWon(v) : parseInt(v.replace(/\D/g, ''), 10) || null })}
                />
              </div>
            ))}
          </Row>
        ))}
        <Row label="총액 추정">
          {entries.map((e) => {
            const tt = total(e)
            const min = Math.min(...entries.map(total).filter((x): x is number => x !== null))
            return (
              <div key={e.eid} className="cmp-cell">
                <b className={`num${tt !== null && tt === min && entries.length > 1 ? ' best-val' : ''}`}>{tt !== null ? man(tt) : '-'}</b>
              </div>
            )
          })}
        </Row>
        <Row label={me(p)?.name || '내 점수'}>
          {entries.map((e) => (
            <div key={e.eid} className="cmp-cell">
              <Stars value={(b[`score.${e.eid}.${db.dev}`] as number) ?? 0} onChange={(v) => void db.set('boards', id, { [`score.${e.eid}.${db.dev}`]: v })} />
            </div>
          ))}
        </Row>
        <Row label={partnerName(p)}>
          {entries.map((e) => (
            <div key={e.eid} className="cmp-cell">
              <Stars value={partnerDev ? ((b[`score.${e.eid}.${partnerDev}`] as number) ?? 0) : 0} />
            </div>
          ))}
        </Row>
        <Row label="좋은 점">
          {entries.map((e) => (
            <div key={e.eid} className="cmp-cell">
              <TextField multiline className="textarea cmp-ta" value={e.pros ?? ''} onSave={(v) => setE(e.eid, { pros: v.slice(0, 1000) })} />
            </div>
          ))}
        </Row>
        <Row label="아쉬운 점">
          {entries.map((e) => (
            <div key={e.eid} className="cmp-cell">
              <TextField multiline className="textarea cmp-ta" value={e.cons ?? ''} onSave={(v) => setE(e.eid, { cons: v.slice(0, 1000) })} />
            </div>
          ))}
        </Row>
        <Row label="">
          {entries.map((e) => (
            <div key={e.eid} className="cmp-cell row" style={{ gap: 6 }}>
              {b.chosen === e.eid ? (
                <span className="tag sage">정했어요</span>
              ) : (
                <button className="btn primary small" onClick={() => void choose(e)}>
                  이걸로 확정
                </button>
              )}
              <button className="btn ghost small" onClick={() => void db.set('boards', id, { ['e.' + e.eid]: null })}>
                빼기
              </button>
            </div>
          ))}
        </Row>
      </div>
      {entries.length === 0 && <p className="sub">「후보」를 눌러 비교할 곳을 넣어 주세요.</p>}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <>
      <div className="cmp-label">{label}</div>
      {children}
    </>
  )
}
