import { Fragment, useEffect, useMemo, useState, type JSX } from 'react'
import { addDays } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, todayYmd, useLocal, useRow, useRows } from '@/store/db'
import { me, partnerName, useProfile, type Profile } from '@/store/profile'
import { catOf, COMMON_FIELDS, normCat, PICK_CATS, STATUS_KO, type PickCat, type PickField, type VendorStatus } from '@/data/pick'
import { pickFairs, useFairs } from '@/data/feeds'
import { FairLines } from '@/common/FairBox'
import { Comments } from '@/common/Comments'
import { Icon } from '@/common/icons'
import { Empty, Modal, Seg, Stars, TextField, toast, isEnter } from '@/common/ui'
import { commas, euro, man, parseWon } from '@/common/format'
import { go } from '@/app/router'
import { BestThree, GroupByTime, HALL_QUESTIONS, Thumb, Viewer, type AlbumType, type PhotoRow } from './Album'
import { Sketch } from './Sketch'
import { PhoneUpload } from './PhoneUpload'

/**
 * 정하기 (앨범 · 링크 · 비교를 하나로 · 사용자 요청 2026-12-15)
 * 항목(웨딩홀·스튜디오·드레스 …)마다 업체를 넣고 사진·링크·정보·둘의 점수를 모아 비교 → 「이걸로 결정」 → 확정 기록
 * 업체는 albums 모음 기록(type = 항목) · 사진은 photos(album = 업체 id) · 링크는 links(vendor = 업체 id)
 */
export interface Vendor {
  name?: string
  type?: string
  status?: VendorStatus
  item?: string | null
  pros?: string
  cons?: string
  memo?: string
  cover?: string | null
  record?: string | null
  [k: string]: Json | undefined
}
interface LinkRow {
  url?: string
  title?: string
  image?: string | null
  site?: string
  vendor?: string | null
  item?: string | null
  by?: string
  memo?: string
  star?: boolean
}

const isVendor = (a: { id: string }): boolean => !a.id.startsWith('rec-')

export function Pick({ rest }: { rest: string[] }): JSX.Element {
  const vendors = useRows<Vendor>('albums').filter(isVendor)
  const photos = useRows<PhotoRow>('photos')
  const links = useRows<LinkRow>('links')
  const [grouping, setGrouping] = useState<string[] | null>(null)
  const [phone, setPhone] = useState(false)
  const [loose, setLoose] = useState(false)
  const firstWith = PICK_CATS.find((c) => vendors.some((v) => normCat(v.type) === c.key))?.key ?? 'hall'
  const cat = rest[0] && PICK_CATS.some((c) => c.key === rest[0]) ? rest[0] : firstWith
  const vid = rest[1]
  const inbox = photos.filter((p) => p.album === 'inbox').map((p) => p.id)
  const looseLinks = links.filter((l) => !l.vendor)

  const bulk = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (paths.length) setGrouping(await window.api.mediaAdd('inbox', paths))
  }

  return (
    <div className="pick-page">
      <aside className="pick-side">
        {[...new Set(PICK_CATS.map((c) => c.group))].map((g) => (
          <div key={g} className="pick-group">
            <span className="pick-gname">{g}</span>
            {PICK_CATS.filter((c) => c.group === g).map((c) => {
              const list = vendors.filter((v) => normCat(v.type) === c.key)
              const decided = list.find((v) => v.status === 'decided')
              return (
                <button key={c.key} className={`pick-cat${cat === c.key ? ' on' : ''}`} onClick={() => go('pick/' + c.key)}>
                  <span className="grow ellipsis">{c.name}</span>
                  {decided ? <span className="tag sage">결정</span> : list.length ? <span className="pick-n num">{list.length}</span> : null}
                </button>
              )
            })}
          </div>
        ))}
        <div className="pick-tools">
          <button className="btn small" onClick={() => setPhone(true)}>
            <Icon name="phone" size={14} /> 휴대폰에서 사진
          </button>
          <button className="btn small" onClick={() => void bulk()}>
            <Icon name="upload" size={14} /> 사진 한꺼번에
          </button>
          {looseLinks.length > 0 && (
            <button className="btn small" onClick={() => setLoose(true)}>
              <Icon name="link" size={14} /> 분류 안 한 링크 {looseLinks.length}
            </button>
          )}
          {inbox.length > 0 && (
            <button className="btn small" onClick={() => setGrouping(inbox)}>
              앨범 안 고른 사진 {inbox.length}
            </button>
          )}
        </div>
      </aside>
      <div className="pick-main">
        <ClipLink vendor={vid ?? null} />
        {vid ? <VendorView id={vid} cat={catOf(cat)} /> : <CategoryView cat={catOf(cat)} vendors={vendors.filter((v) => normCat(v.type) === cat)} photos={photos} links={links} />}
      </div>
      {grouping && <GroupByTime ids={grouping} onClose={() => setGrouping(null)} />}
      {phone && <PhoneUpload onClose={() => setPhone(false)} />}
      {loose && <LooseLinks links={looseLinks} vendors={vendors} onClose={() => setLoose(false)} />}
    </div>
  )
}

// ───────── 항목 (업체 카드 · 비교표) ─────────

function money(v: Json | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

export function vendorTotal(v: Vendor, cat: PickCat, guests: number): number | null {
  if (cat.total === 'hall') {
    const meal = money(v.meal)
    const n = Math.max(guests, money(v.minGuests) ?? 0)
    if (meal && n) return meal * n + (money(v.rental) ?? 0)
  }
  if (cat.total === 'price' && money(v.unit) && money(v.qty)) return money(v.unit)! * money(v.qty)!
  return money(v.price)
}

function cover(v: Vendor & { id: string }, photos: (PhotoRow & { id: string })[]): string | null {
  const ph = (v.cover && photos.find((p) => p.id === v.cover)) || photos.find((p) => p.album === v.id && (p.slot === 'ceremony' || p.slot === 'photo')) || photos.find((p) => p.album === v.id && p.kind !== 'pdf')
  return ph ? window.api.mediaUrl(ph.id, true) : null
}

function scores(v: Vendor, p: Profile): { mine: number; partner: number } {
  const pd = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  return { mine: money(v[`score.${db.dev}`]) ?? 0, partner: pd ? (money(v[`score.${pd}`]) ?? 0) : 0 }
}

function CategoryView({ cat, vendors, photos, links }: { cat: PickCat; vendors: (Vendor & { id: string })[]; photos: (PhotoRow & { id: string })[]; links: (LinkRow & { id: string })[] }): JSX.Element {
  const p = useProfile()
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [name, setName] = useState('')
  const [showDropped, setShowDropped] = useState(false)
  const [del, setDel] = useState<(Vendor & { id: string }) | null>(null)
  const guests = p.guests ?? 0
  const live = vendors.filter((v) => v.status !== 'dropped' || showDropped).sort((a, b) => (a.status === 'decided' ? -1 : b.status === 'decided' ? 1 : (b._t as number) - (a._t as number)))
  const dropped = vendors.filter((v) => v.status === 'dropped').length
  const decided = vendors.find((v) => v.status === 'decided')
  const add = async (): Promise<void> => {
    const n = name.trim()
    if (!n) return
    const id = newId()
    await db.set('albums', id, { name: n.slice(0, 40), type: cat.key, status: 'idea', item: cat.item || null, visit: null })
    setName('')
    go(`pick/${cat.key}/${id}`)
  }
  return (
    <div className="pick-body">
      <div className="row wrap" style={{ gap: 10, marginBottom: 14 }}>
        <h2 style={{ fontSize: 19 }}>{cat.name}</h2>
        {decided && (
          <button className="tag sage click" style={{ border: 0 }} onClick={() => go(`pick/${cat.key}/${decided.id}`)}>
            {euro(decided.name ?? '')} 결정
          </button>
        )}
        <div className="grow" />
        {vendors.length > 1 && (
          <Seg<'cards' | 'table'>
            value={view}
            onChange={setView}
            options={[
              ['cards', '업체'],
              ['table', '나란히 비교']
            ]}
          />
        )}
        {dropped > 0 && (
          <label className="row small sub" style={{ gap: 5 }}>
            <input type="checkbox" checked={showDropped} onChange={(e) => setShowDropped(e.target.checked)} /> 탈락 {dropped}곳 보기
          </label>
        )}
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <input className="input" style={{ maxWidth: 340 }} value={name} placeholder={`${cat.name} 업체 이름 (예: ${example(cat.key)})`} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => isEnter(e) && void add()} />
        <button className="btn primary" disabled={!name.trim()} onClick={() => void add()}>
          <Icon name="plus" size={15} /> 업체 넣기
        </button>
      </div>
      {live.length === 0 ? (
        <EmptyCat cat={cat} />
      ) : view === 'cards' ? (
        <div className="vgrid">
          {live.map((v) => {
            const c = cover(v, photos)
            const t = vendorTotal(v, cat, guests)
            const s = scores(v, p)
            const nPh = photos.filter((x) => x.album === v.id).length
            const nLn = links.filter((x) => x.vendor === v.id).length
            return (
              <div key={v.id} role="button" tabIndex={0} className={`vcard card st-${v.status ?? 'idea'}`} onClick={() => go(`pick/${cat.key}/${v.id}`)}>
                <button
                  className="vdel"
                  title="이 업체 지우기"
                  onClick={(e) => {
                    e.stopPropagation()
                    setDel(v)
                  }}
                >
                  <Icon name="trash" size={15} />
                </button>
                <div className="vcover">{c ? <img src={c} alt="" /> : <Icon name="album" size={28} />}</div>
                <div className="vmeta">
                  <div className="row" style={{ gap: 6 }}>
                    <b className="grow ellipsis">{v.name}</b>
                    <span className={`tag ${v.status === 'decided' ? 'sage' : v.status === 'dropped' ? '' : v.status === 'visited' ? 'blue' : v.status === 'contact' ? 'amber' : 'accent'}`}>{STATUS_KO[v.status ?? 'idea']}</span>
                  </div>
                  <span className="sub small">{t !== null ? `${cat.total === 'hall' ? '총액 추정 ' : ''}${man(t)}` : '금액 미정'}</span>
                  <div className="row small muted" style={{ gap: 8 }}>
                    <span>
                      {me(p)?.name || '나'} {s.mine || '-'} · {partnerName(p)} {s.partner || '-'}
                    </span>
                    <span className="grow" />
                    <span>
                      사진 {nPh} · 링크 {nLn}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <CompareTable cat={cat} vendors={live} photos={photos} links={links} p={p} />
      )}
      {del && <DeleteVendor v={del} onClose={() => setDel(null)} />}
    </div>
  )
}

/** 업체 지우기: 넣어 둔 것이 있으면 무엇이 같이 지워지는지 보여 주고 한 번 더 묻는다 */
export function DeleteVendor({ v, onClose, after }: { v: Vendor & { id: string }; onClose: () => void; after?: () => void }): JSX.Element {
  const nPh = db.rows<PhotoRow>('photos').filter((x) => x.album === v.id).length
  const nLn = db.rows<LinkRow>('links').filter((x) => x.vendor === v.id).length
  const filled = Object.entries(v).filter(([k, x]) => !['id', '_t', 'name', 'type', 'status', 'item', 'visit', 'record'].includes(k) && x !== null && x !== '' && x !== undefined).length
  const what = [nPh && `사진 ${nPh}장`, nLn && `링크 ${nLn}개`, filled && `적어 둔 정보 ${filled}칸`].filter(Boolean).join(', ')
  const go2 = (): void => {
    void db.remove('albums', v.id)
    for (const l of db.rows<LinkRow>('links').filter((x) => x.vendor === v.id)) void db.remove('links', l.id)
    toast(`${v.name ?? '업체'}를 지웠어요`)
    onClose()
    after?.()
  }
  if (!what) {
    // 내용이 없으면 바로
    setTimeout(go2, 0)
    return <></>
  }
  return (
    <Modal
      title={`「${v.name}」를 지울까요?`}
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            그만두기
          </button>
          <button className="btn primary danger-fill" onClick={go2}>
            지우기
          </button>
        </>
      }
    >
      <p className="sub" style={{ margin: 0 }}>
        {what}이 함께 지워져요. 상대 PC 에서도 지워져요.
      </p>
    </Modal>
  )
}

function example(k: string): string {
  return ({ hall: '아펠가모 광화문', studio: '○○ 스튜디오', dress: '○○ 드레스', makeup: '○○ 메이크업', meeting: '○○ 한정식', honeymoon: '발리 7일', house: '○○ 아파트 84', appliance: '○○ 냉장고' } as Record<string, string>)[k] ?? '이름'
}

function EmptyCat({ cat }: { cat: PickCat }): JSX.Element {
  const p = useProfile()
  const fairs = useFairs()
  const today = todayYmd()
  const list = cat.fair ? pickFairs(fairs, { from: today, to: addDays(today, 16), kinds: [cat.fair], region: p.region ?? null, limit: 2, place: 'album', long: cat.fair !== 'wedding' }) : []
  return (
    <div className="card pad">
      <Empty art={new URL('../assets/empty-compare.png', import.meta.url).href} title={`${cat.name} 후보를 모아 비교해요`} text="업체를 넣으면 사진·링크·견적·둘의 점수를 한곳에 모으고, 여러 곳을 나란히 비교할 수 있어요. 정하면 확정 기록으로 넘어가요." />
      {list.length > 0 && (
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
          <p className="sub small" style={{ marginBottom: 4 }}>
            아직 알아보기 전이라면, 가까운 박람회에서 여러 곳 조건을 한 번에 들어 볼 수 있어요.
          </p>
          <FairLines fairs={list} place="album" />
        </div>
      )}
    </div>
  )
}

function CompareTable({ cat, vendors, photos, links, p }: { cat: PickCat; vendors: (Vendor & { id: string })[]; photos: (PhotoRow & { id: string })[]; links: (LinkRow & { id: string })[]; p: Profile }): JSX.Element {
  const guests = p.guests ?? 0
  const totals = vendors.map((v) => vendorTotal(v, cat, guests))
  const min = Math.min(...totals.filter((x): x is number => x !== null))
  const fields: PickField[] = [...cat.fields.filter((f) => f.kind !== 'text' || ['times', 'mood', 'parking', 'pack', 'count', 'includes', 'when', 'hotel', 'items', 'type'].includes(f.k)), COMMON_FIELDS[3]]
  const show = (v: Vendor, f: PickField): string => {
    const x = v[f.k]
    if (x === null || x === undefined || x === '') return '-'
    if (f.kind === 'money' && typeof x === 'number') return man(x)
    return String(x)
  }
  const row = (label: string, cells: (v: Vendor & { id: string }, i: number) => React.ReactNode): JSX.Element => (
    <>
      <div className="cmp-label">{label}</div>
      {vendors.map((v, i) => (
        <div key={v.id} className={`cmp-cell${v.status === 'decided' ? ' chosen' : ''}`}>
          {cells(v, i)}
        </div>
      ))}
    </>
  )
  return (
    <div className="cmp-wrap">
      <div className="cmp" style={{ gridTemplateColumns: `130px repeat(${vendors.length}, minmax(180px, 1fr))` }}>
        <div className="cmp-h" />
        {vendors.map((v) => {
          const c = cover(v, photos)
          return (
            <div key={v.id} className={`cmp-col-h${v.status === 'decided' ? ' chosen' : ''}`}>
              <div className="cmp-cover">{c ? <img src={c} alt="" /> : <Icon name="album" size={24} />}</div>
              <button className="linkbtn" style={{ fontWeight: 700, color: 'var(--text)' }} onClick={() => go(`pick/${cat.key}/${v.id}`)}>
                {v.name}
              </button>
            </div>
          )
        })}
        {row('상태', (v) => <span className="tag">{STATUS_KO[v.status ?? 'idea']}</span>)}
        {row(cat.total === 'hall' ? `총액 추정 (${guests || '?'}명)` : '금액', (_v, i) => <b className={`num${totals[i] !== null && totals[i] === min && vendors.length > 1 ? ' best-val' : ''}`}>{totals[i] !== null ? man(totals[i]) : '-'}</b>)}
        {fields.map((f) => (
          <Fragment key={f.k}>{row(f.label, (v) => <span className="small">{show(v, f)}</span>)}</Fragment>
        ))}
        {row(me(p)?.name || '내 점수', (v) => <Stars value={scores(v, p).mine} onChange={(n) => void db.set('albums', v.id, { [`score.${db.dev}`]: n })} size={14} />)}
        {row(partnerName(p), (v) => <Stars value={scores(v, p).partner} size={14} />)}
        {row('좋은 점', (v) => <span className="small pre">{v.pros || '-'}</span>)}
        {row('아쉬운 점', (v) => <span className="small pre">{v.cons || '-'}</span>)}
        {row('사진·링크', (v) => (
          <span className="small muted">
            사진 {photos.filter((x) => x.album === v.id).length} · 링크 {links.filter((x) => x.vendor === v.id).length}
          </span>
        ))}
        {row('', (v) =>
          v.status === 'decided' ? (
            <span className="tag sage">결정</span>
          ) : (
            <button className="btn primary small" onClick={() => void decide(v, cat)}>
              이걸로 결정
            </button>
          )
        )}
      </div>
    </div>
  )
}

/** 결정 → 확정 기록 (이미 있으면 그리로) */
export async function decide(v: Vendor & { id: string }, cat: PickCat): Promise<void> {
  const exist = db.rows<{ vendor?: string }>('records').find((r) => r.vendor === v.id)
  if (exist) return go('records/' + exist.id)
  const rid = newId()
  const p = db.row<{ guests?: number; weddingDate?: string; weddingTime?: string }>('profile', 'main')
  const patch: Record<string, Json> = {
    kind: cat.rec,
    name: v.name ?? '',
    vendor: v.id,
    item: cat.item || null,
    contact: (v.contact as string) ?? null,
    total: vendorTotal(v, cat, p?.guests ?? 0),
    memo: [v.pros && `좋은 점: ${v.pros}`, v.cons && `아쉬운 점: ${v.cons}`, v.memo].filter(Boolean).join('\n') || null
  }
  if (cat.key === 'hall') Object.assign(patch, { meal: money(v.meal), minGuests: money(v.minGuests), rental: money(v.rental), date: p?.weddingDate ?? null, time: p?.weddingTime ?? null })
  if (cat.key === 'honeymoon') patch.dest = v.name ?? null
  if (cat.key === 'house') patch.address = (v.address as string) ?? null
  await db.setMany([
    { col: 'records', id: rid, patch },
    { col: 'albums', id: v.id, patch: { status: 'decided', record: rid } },
    ...(cat.item ? [{ col: 'checklist' as const, id: cat.item, patch: { status: 'done' } as Record<string, Json> }] : [])
  ])
  toast(`${euro(v.name ?? '')} 정했어요. 확정 기록에서 계약서와 계약금을 적어 주세요.`)
  go('records/' + rid)
}

// ───────── 업체 한 곳 ─────────

function VendorView({ id, cat: cat0 }: { id: string; cat: PickCat }): JSX.Element {
  const v = useRow<Vendor>('albums', id)
  const p = useProfile()
  const photos = useRows<PhotoRow>('photos').filter((x) => x.album === id)
  const links = useRows<LinkRow>('links').filter((x) => x.vendor === id)
  const [slot, setSlot] = useState('all')
  const [view, setView] = useState<string | null>(null)
  const [sketch, setSketch] = useState(false)
  const [del, setDel] = useState(false)
  const [, setReady] = useState(0)
  useEffect(() => window.api.onMediaReady(() => setReady((n) => n + 1)), [])
  if (!v) return <div className="pick-body sub">지운 업체예요.</div>
  const cat = catOf(normCat(v.type) || cat0.key)
  const set = (patch: Record<string, Json>): void => void db.set('albums', id, patch)
  const slots = cat.slots ?? []
  const defSlot = slots.length ? slots[slots.length - 1][0] : null
  const list = photos.filter((x) => slot === 'all' || (x.slot ?? defSlot) === slot).sort((a, b) => ((a.takenAt ?? '') < (b.takenAt ?? '') ? -1 : 1))
  const s = scores(v, p)
  const total = vendorTotal(v, cat, p.guests ?? 0)
  const add = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (paths.length) await window.api.mediaAdd(id, paths, slot !== 'all' ? slot : undefined)
  }
  const drop = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    const url = e.dataTransfer.getData('text/uri-list') || (/^https?:\/\//.test(e.dataTransfer.getData('text/plain')) ? e.dataTransfer.getData('text/plain') : '')
    if (url && !e.dataTransfer.files.length) return void addLink(id, url)
    for (const f of [...e.dataTransfer.files]) await window.api.mediaAddData(id, f.name, new Uint8Array(await f.arrayBuffer()), slot !== 'all' ? slot : undefined)
  }
  return (
    <div className="pick-body" onDragOver={(e) => e.preventDefault()} onDrop={(e) => void drop(e)}>
      <div className="row wrap" style={{ gap: 8, marginBottom: 14 }}>
        <button className="btn ghost small" onClick={() => go('pick/' + cat.key)}>
          <Icon name="chevronLeft" size={15} /> {cat.name}
        </button>
        <TextField className="input alb-name v-name" value={v.name ?? ''} onSave={(x) => x.trim() && set({ name: x.trim().slice(0, 40) })} />
        <Seg<VendorStatus> value={v.status ?? 'idea'} onChange={(st) => set({ status: st })} options={(['idea', 'contact', 'visited', 'dropped'] as VendorStatus[]).map((k) => [k, STATUS_KO[k]])} />
        <div className="grow" />
        {v.status === 'decided' || v.record ? (
          <button className="btn small" onClick={() => void decide(v as Vendor & { id: string }, cat)}>
            <Icon name="record" size={14} /> 확정 기록 보기
          </button>
        ) : (
          <button className="btn primary small" onClick={() => void decide(v as Vendor & { id: string }, cat)}>
            이걸로 결정
          </button>
        )}
        <select className="mini-sel" value={normCat(v.type)} title="항목 옮기기" onChange={(e) => (set({ type: e.target.value }), go(`pick/${e.target.value}/${id}`))}>
          {PICK_CATS.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn small danger" onClick={() => setDel(true)}>
          <Icon name="trash" size={14} /> 업체 지우기
        </button>
      </div>
      <div className="vbody">
        <div className="stack" style={{ gap: 16 }}>
          <section className="card pad">
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              <h4 className="grow" style={{ fontSize: 14 }}>
                사진 {photos.length}
              </h4>
              {cat.key === 'dress' && (
                <button className="btn small" onClick={() => setSketch(true)}>
                  <Icon name="pen" size={14} /> 도안 그리기
                </button>
              )}
              <button className="btn small" onClick={() => void add()}>
                <Icon name="plus" size={14} /> 사진
              </button>
            </div>
            {slots.length > 0 && (
              <div className="chips" style={{ marginBottom: 10 }}>
                <button className={`chip${slot === 'all' ? ' on' : ''}`} onClick={() => setSlot('all')}>
                  전체
                </button>
                {slots.map(([k, n]) => (
                  <button key={k} className={`chip${slot === k ? ' on' : ''}`} onClick={() => setSlot(k)}>
                    {n} {photos.filter((x) => (x.slot ?? defSlot) === k).length || ''}
                  </button>
                ))}
              </div>
            )}
            {list.length ? (
              <div className="ph-grid">
                {list.map((x) => (
                  <Thumb key={x.id} p={x} onClick={() => setView(x.id)} />
                ))}
              </div>
            ) : (
              <div className="drop" style={{ padding: 26 }}>
                <Icon name="upload" size={22} />
                <span className="small">사진·견적서를 끌어다 놓거나 「사진」을 눌러 주세요{cat.key === 'dress' ? '. 촬영이 안 되면 도안을 그려 두세요' : ''}</span>
              </div>
            )}
            {cat.key === 'dress' && <BestThree photos={photos} />}
          </section>
          <section className="card pad">
            <h4 style={{ fontSize: 14, marginBottom: 10 }}>링크 {links.length}</h4>
            <LinkAdder vendor={id} />
            <div className="vlinks">
              {[...links].sort((a, b) => Number(!!b.star) - Number(!!a.star)).map((l) => (
                <div key={l.id} className={`vlink${l.star ? ' star' : ''}`}>
                  <button className="vlink-main" onClick={() => l.url && void window.api.openExternal(l.url)}>
                    {l.image ? <img src={l.image} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /> : <span className="vlink-ph">{(l.site ?? '').slice(0, 1).toUpperCase()}</span>}
                    <span className="grow" style={{ minWidth: 0 }}>
                      <b className="ellipsis" style={{ display: 'block' }}>
                        {l.title}
                      </b>
                      <span className="muted small ellipsis" style={{ display: 'block' }}>
                        {l.site}
                        {l.by && l.by !== db.dev ? ` · ${partnerName(p)}` : ''}
                      </span>
                    </span>
                  </button>
                  <button className={`btn ghost icon vlink-star${l.star ? ' on' : ''}`} title={l.star ? '중요 표시 빼기' : '중요한 링크로 위에 두기'} onClick={() => void db.set('links', l.id, { star: !l.star })}>
                    <Icon name="heart" size={14} />
                  </button>
                  <button className="btn ghost icon" title="빼기" onClick={() => void db.remove('links', l.id)}>
                    <Icon name="close" size={14} />
                  </button>
                  <TextField className="input vlink-memo" value={l.memo ?? ''} placeholder="한 줄 메모 (예: 식대 7만 원 후기)" onSave={(v) => void db.set('links', l.id, { memo: v.trim().slice(0, 200) })} />
                </div>
              ))}
            </div>
          </section>
          <section className="card pad">
            <h4 style={{ fontSize: 14, marginBottom: 8 }}>댓글</h4>
            <Comments target={'vendor:' + id} label={v.name ?? '업체'} />
          </section>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card pad">
            <div className="row" style={{ marginBottom: 10 }}>
              <h4 className="grow" style={{ fontSize: 14 }}>
                정보
              </h4>
              {total !== null && <b className="num">{cat.total === 'hall' ? `총액 추정 ${man(total)}` : man(total)}</b>}
            </div>
            <div className="vfields">
              {[...COMMON_FIELDS, ...cat.fields].map((f) => (
                <FieldRow key={f.k} f={f} v={v} onSave={(x) => set({ [f.k]: x })} />
              ))}
            </div>
          </section>
          <section className="card pad">
            <h4 style={{ fontSize: 14, marginBottom: 10 }}>둘의 점수</h4>
            <div className="vrow">
              <span className="small sub">{me(p)?.name || '나'}</span>
              <Stars value={s.mine} onChange={(n) => set({ [`score.${db.dev}`]: n })} />
            </div>
            <div className="vrow">
              <span className="small sub">{partnerName(p)}</span>
              <Stars value={s.partner} />
            </div>
            <div className="grid2" style={{ marginTop: 12, gap: 10 }}>
              <div className="field">
                <label>좋은 점</label>
                <TextField multiline value={v.pros ?? ''} onSave={(x) => set({ pros: x.slice(0, 2000) })} />
              </div>
              <div className="field">
                <label>아쉬운 점</label>
                <TextField multiline value={v.cons ?? ''} onSave={(x) => set({ cons: x.slice(0, 2000) })} />
              </div>
            </div>
            <div className="field" style={{ marginTop: 10 }}>
              <label>메모</label>
              <TextField multiline value={v.memo ?? ''} onSave={(x) => set({ memo: x.slice(0, 5000) })} />
            </div>
          </section>
          {cat.key === 'hall' && (
            <section className="card pad">
              <h4 style={{ fontSize: 14, marginBottom: 10 }}>현장에서 물어볼 것</h4>
              <div className="qa">
                {HALL_QUESTIONS.map((q, i) => (
                  <div key={i} className="qa-row">
                    <span className="small">{q}</span>
                    <TextField className="input qa-in" value={(v[`qa.${i}`] as string) ?? ''} placeholder="답" onSave={(x) => set({ [`qa.${i}`]: x.slice(0, 300) || null })} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      {view && <Viewer ids={list.map((x) => x.id)} start={view} onClose={() => setView(null)} albumType={(cat.key === 'hall' || cat.key === 'dress' ? cat.key : 'etc') as AlbumType} />}
      {sketch && <Sketch albumId={id} onClose={() => setSketch(false)} />}
      {del && <DeleteVendor v={{ ...v, id } as Vendor & { id: string }} onClose={() => setDel(false)} after={() => go('pick/' + cat.key)} />}
    </div>
  )
}

function FieldRow({ f, v, onSave }: { f: PickField; v: Vendor; onSave: (x: Json) => void }): JSX.Element {
  const x = v[f.k]
  return (
    <>
      <label title={f.hint}>{f.label}</label>
      {f.kind === 'money' ? (
        <div className="row">
          <TextField className="input num" value={typeof x === 'number' ? commas(x) : ''} placeholder={f.hint ?? '원'} onSave={(s) => onSave(parseWon(s))} />
          {typeof x === 'number' && <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{man(x)}</span>}
        </div>
      ) : f.kind === 'number' ? (
        <TextField className="input num" value={typeof x === 'number' ? String(x) : ''} onSave={(s) => onSave(parseInt(s.replace(/\D/g, ''), 10) || null)} />
      ) : (
        <TextField value={typeof x === 'string' ? x : ''} placeholder={f.hint ?? ''} onSave={(s) => onSave(s.trim().slice(0, 300) || null)} />
      )}
    </>
  )
}

/** 같은 링크인지 (끝의 / · # · utm 같은 추적 값은 무시) */
export function sameUrl(a: string, b: string): boolean {
  const n = (x: string): string => {
    try {
      const u = new URL(x.trim())
      for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igshid|si$)/.test(k)) u.searchParams.delete(k)
      u.hash = ''
      return (u.host.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + (u.search || '')).toLowerCase()
    } catch {
      return x.trim().toLowerCase()
    }
  }
  return n(a) === n(b)
}

async function addLink(vendor: string | null, raw: string): Promise<void> {
  const u = raw.trim().match(/https?:\/\/\S+/)?.[0]
  if (!u) return toast('http 로 시작하는 주소를 넣어 주세요')
  const same = db.rows<LinkRow>('links').find((l) => l.url && sameUrl(l.url, u) && (l.vendor ?? null) === vendor)
  if (same) return toast('이미 저장한 링크예요')
  const id = newId()
  await db.set('links', id, { url: u.slice(0, 2000), title: u, vendor, by: db.dev })
  const pv = await window.api.linkPreview(u)
  if (pv) await db.set('links', id, { title: pv.title, image: pv.image, desc: pv.desc, site: pv.site })
}

function LinkAdder({ vendor }: { vendor: string }): JSX.Element {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (u: string): Promise<void> => {
    setBusy(true)
    await addLink(vendor, u)
    setBusy(false)
    setUrl('')
  }
  return (
    <div className="row" style={{ gap: 6, marginBottom: 8 }}>
      <input
        className="input grow"
        value={url}
        placeholder="후기·인스타·홈페이지 링크 붙여 넣기"
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => isEnter(e) && url.trim() && void save(url)}
        onPaste={(e) => {
          const t = e.clipboardData.getData('text')
          if (/^https?:\/\//.test(t.trim())) {
            e.preventDefault()
            void save(t)
          }
        }}
      />
      <button className="btn" disabled={busy || !url.trim()} onClick={() => void save(url)}>
        {busy ? '읽는 중' : '저장'}
      </button>
    </div>
  )
}

/**
 * 복사해 둔 링크 알림 (기획서 3-11 「클립보드 링크 감지」 · 정하기 화면에서만 · 설정에서 끔)
 * 창으로 돌아왔을 때 클립보드에 아직 저장 안 한 http 주소가 있으면 위에 한 줄로 묻는다. 한 번 넘긴 주소는 다시 묻지 않는다.
 */
const seenClips = new Set<string>()
function ClipLink({ vendor }: { vendor: string | null }): JSX.Element | null {
  const local = useLocal()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!local.clipLinks) return
    const check = async (): Promise<void> => {
      const t = (await window.api.clipboardText()).trim()
      const u = /^https?:\/\/\S+$/.test(t) ? t : null
      if (!u || seenClips.has(u) || db.rows<LinkRow>('links').some((l) => l.url && sameUrl(l.url, u))) return setUrl(null)
      setUrl(u)
    }
    void check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [local.clipLinks])
  if (!url || !local.clipLinks) return null
  const done = (): void => {
    seenClips.add(url)
    setUrl(null)
  }
  const vname = vendor ? db.row<Vendor>('albums', vendor)?.name : null
  return (
    <div className="clip-bar">
      <Icon name="link" size={15} />
      <span className="grow ellipsis">
        복사한 링크가 있어요 <span className="muted">{url}</span>
      </span>
      <button
        className="btn small primary"
        onClick={() => {
          done()
          void addLink(vendor, url).then(() => toast(vname ? `「${vname}」에 저장했어요` : '「분류 안 한 링크」에 저장했어요. 나중에 업체를 골라요'))
        }}
      >
        {vname ? `「${vname.slice(0, 12)}」에 저장` : '저장해 두기'}
      </button>
      <button className="btn small ghost" onClick={done}>
        괜찮아요
      </button>
    </div>
  )
}

/** 예전 링크 보관함에서 업체를 안 고른 링크: 업체에 붙이기 */
function LooseLinks({ links, vendors, onClose }: { links: (LinkRow & { id: string })[]; vendors: (Vendor & { id: string })[]; onClose: () => void }): JSX.Element {
  const sorted = useMemo(() => [...vendors].sort((a, b) => PICK_CATS.findIndex((c) => c.key === normCat(a.type)) - PICK_CATS.findIndex((c) => c.key === normCat(b.type))), [vendors])
  return (
    <Modal wide title={`업체를 안 고른 링크 ${links.length}개`} onClose={onClose}>
      <div className="list">
        {links.map((l) => (
          <div key={l.id} className="li">
            <button className="linkbtn grow ellipsis" style={{ textAlign: 'left' }} onClick={() => l.url && void window.api.openExternal(l.url)}>
              {l.title ?? l.url}
            </button>
            <select className="mini-sel" value="" onChange={(e) => e.target.value && void db.set('links', l.id, { vendor: e.target.value })}>
              <option value="">업체 고르기</option>
              {sorted.map((v) => (
                <option key={v.id} value={v.id}>
                  {catOf(normCat(v.type)).name} · {v.name}
                </option>
              ))}
            </select>
            <button className="btn ghost icon" onClick={() => void db.remove('links', l.id)} title="지우기">
              <Icon name="trash" size={14} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/** 체크리스트 항목 → 정하기 항목 */
export function catForItem(item: string): string | null {
  const c = PICK_CATS.find((x) => x.item === item)
  if (c) return c.key
  const map: Record<string, string> = { 'venue.list': 'hall', 'venue.fair': 'hall', 'venue.tour': 'hall', 'venue.compare': 'hall', 'venue.contract': 'hall', 'sdm.dresstour': 'dress', 'sdm.maindress': 'dress', 'sdm.shoot': 'studio', 'sdm.select': 'studio', 'honeymoon.book': 'honeymoon', 'meeting.day': 'meeting', 'invitation.mobile': 'invitation', 'home.move': 'house' }
  return map[item] ?? null
}
