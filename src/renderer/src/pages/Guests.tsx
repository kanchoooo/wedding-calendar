import { useMemo, useState, type JSX } from 'react'
import { fmtLong, fmtShort, isYmd, type Ymd } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, todayYmd, useRows } from '@/store/db'
import { me, ownerLabel, useProfile, type Profile } from '@/store/profile'
import { Icon } from '@/common/icons'
import { Empty, isEnter, Modal, Seg, toast } from '@/common/ui'
import { commas, man, parseWon, won } from '@/common/format'
import { search } from '@/common/hangul'
import { go } from '@/app/router'
import type { Rec } from './Records'

/**
 * 하객·축의금 (guests 모음 · 기획서 3-10 + 2026-12-15 사용자: 청첩장 계획·청모 약속을 달력에)
 * 청첩장 전하는 방법(invite): paper 종이 · mobile 모바일 · meet 청모(청첩장 모임) · none 안 줌 · sent 전달함
 * 청모 = events 기록(meet: true · group · guests[]) → 달력에 그대로 보이고, who 가 both 면 둘의 일정
 */
type Side = 'groom' | 'bride'
type Attend = 'yes' | 'maybe' | 'no'
type Plan = 'paper' | 'mobile' | 'meet' | 'none'
interface Guest {
  name?: string
  side?: Side
  relation?: string
  group?: string
  invite?: Plan | null
  sent?: boolean
  attend?: Attend | null
  count?: number
  gift?: number | null
  thanked?: boolean
  memo?: string
}
interface Meet {
  title?: string
  date?: Ymd
  time?: string
  who?: 'both' | 'groom' | 'bride'
  memo?: string
  meet?: boolean
  group?: string
  guests?: string[]
}
const ATTEND_KO: Record<Attend, string> = { yes: '올 것 같아요', maybe: '모르겠어요', no: '못 와요' }
const PLAN_KO: Record<Plan, string> = { paper: '종이', mobile: '모바일', meet: '청모', none: '안 줌' }
type Tab = 'list' | 'plan' | 'gift'

export function Guests(): JSX.Element {
  const p = useProfile()
  const guests = useRows<Guest>('guests')
  const venue = useRows<Rec>('records').find((r) => r.kind === 'venue')
  const [side, setSide] = useState<Side | 'all'>('all')
  const [tab, setTab] = useState<Tab>('list')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<(Guest & { id: string }) | null>(null)
  const [bulk, setBulk] = useState(false)
  const [excel, setExcel] = useState(false)

  const list = useMemo(() => {
    const base = guests.filter((g) => side === 'all' || g.side === side)
    const found = q.trim() ? search(q, base, (g) => ({ title: g.name ?? '', body: `${g.relation ?? ''} ${g.group ?? ''} ${g.memo ?? ''}` })) : base
    return [...found].sort((a, b) => (a.side === b.side ? (a.group ?? '').localeCompare(b.group ?? '') || (a.name ?? '').localeCompare(b.name ?? '') : a.side === 'groom' ? -1 : 1))
  }, [guests, side, q])

  const people = (g: Guest): number => g.count ?? 1
  const sum = (f: (g: Guest) => boolean): number => guests.filter(f).reduce((s, g) => s + people(g), 0)
  const expected = sum((g) => g.attend === 'yes') + Math.round(sum((g) => g.attend === 'maybe' || !g.attend) * 0.6)
  const minGuests = typeof venue?.minGuests === 'number' ? venue.minGuests : null
  const giftSum = guests.reduce((s, g) => s + (g.gift ?? 0), 0)
  const set = (id: string, patch: Record<string, Json>): void => void db.set('guests', id, patch)

  return (
    <div className="page wide">
      <div className="bud-top four">
        <div className="card pad stat">
          <span className="sub small">명단</span>
          <b className="num">{sum(() => true)}명</b>
          <span className="muted small">
            신랑측 {sum((g) => g.side === 'groom')} · 신부측 {sum((g) => g.side === 'bride')}
          </span>
        </div>
        <div className="card pad stat">
          <span className="sub small">참석 예상</span>
          <b className="num">{expected}명</b>
          <span className="muted small">「모르겠어요」는 60%로 셈</span>
        </div>
        <div className={`card pad stat${minGuests && expected < minGuests ? ' warn' : ''}`}>
          <span className="sub small">보증 인원</span>
          <b className="num">{minGuests ? `${minGuests}명` : '-'}</b>
          <span className="muted small">{minGuests ? (expected < minGuests ? `명단 기준 ${minGuests - expected}명 더 필요해요` : `${expected - minGuests}명 여유`) : '확정 기록의 웨딩홀에서 정해요'}</span>
        </div>
        <div className="card pad stat">
          <span className="sub small">받은 축의금</span>
          <b className="num">{man(giftSum)}</b>
          <span className="muted small">
            답례 {guests.filter((g) => g.thanked).length}/{guests.filter((g) => g.gift).length}
          </span>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 10, margin: '6px 0 14px' }}>
        <Seg<Tab>
          value={tab}
          onChange={setTab}
          options={[
            ['list', '명단'],
            ['plan', '청첩장 계획'],
            ['gift', '축의금·답례']
          ]}
        />
        {tab !== 'plan' && (
          <>
            <Seg<Side | 'all'>
              value={side}
              onChange={setSide}
              options={[
                ['all', '전체'],
                ['groom', '신랑측'],
                ['bride', '신부측']
              ]}
            />
            <input className="input" style={{ width: 170, height: 32 }} placeholder="이름·모임 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
          </>
        )}
        <div className="grow" />
        <div style={{ position: 'relative' }}>
          <button className="btn small" onClick={() => setExcel(!excel)}>
            <Icon name="download" size={15} /> 엑셀 <Icon name="chevronDown" size={13} />
          </button>
          {excel && <ExcelMenu guests={list} onClose={() => setExcel(false)} />}
        </div>
        <button className="btn small" onClick={() => setBulk(true)}>
          여러 명 넣기
        </button>
        <button className="btn primary small" onClick={() => setEdit({ id: newId(), side: side === 'all' ? 'groom' : side, count: 1 })}>
          <Icon name="plus" size={15} /> 하객
        </button>
      </div>

      {tab === 'plan' ? (
        <InvitePlan guests={guests} p={p} />
      ) : list.length ? (
        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>이름</th>
                <th>측</th>
                <th className="wrap">관계·모임</th>
                <th>인원</th>
                {tab === 'list' ? (
                  <>
                    <th>청첩장</th>
                    <th>전달함</th>
                    <th>참석</th>
                  </>
                ) : (
                  <>
                    <th className="r">축의금</th>
                    <th>답례</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((g) => (
                <tr key={g.id} className="click" onClick={() => setEdit({ ...g })}>
                  <td>
                    <b style={{ fontWeight: 600 }}>{g.name}</b>
                  </td>
                  <td className="sub">{g.side === 'groom' ? '신랑측' : '신부측'}</td>
                  <td className="sub wrap">{[g.relation, g.group].filter(Boolean).join(' · ')}</td>
                  <td className="num">{people(g)}</td>
                  {tab === 'list' ? (
                    <>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select className="mini-sel" value={g.invite ?? ''} onChange={(e) => set(g.id, { invite: e.target.value || null })}>
                          <option value="">정하지 않음</option>
                          {(Object.keys(PLAN_KO) as Plan[]).map((k) => (
                            <option key={k} value={k}>
                              {PLAN_KO[k]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={!!g.sent} disabled={g.invite === 'none'} onChange={(e) => set(g.id, { sent: e.target.checked })} />
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select className="mini-sel" value={g.attend ?? ''} onChange={(e) => set(g.id, { attend: e.target.value || null })}>
                          <option value="">모름</option>
                          {(Object.keys(ATTEND_KO) as Attend[]).map((k) => (
                            <option key={k} value={k}>
                              {ATTEND_KO[k]}
                            </option>
                          ))}
                        </select>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="r num">{g.gift ? won(g.gift) : ''}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={!!g.thanked} onChange={(e) => set(g.id, { thanked: e.target.checked })} />
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <Empty art={new URL('../assets/empty-guests.png', import.meta.url).href} title="하객 명단을 같이 만들어요" text="신랑측·신부측을 나눠 적으면 청첩장을 어떻게 줄지 계획하고, 참석 예상을 보증 인원과 비교할 수 있어요. 식이 끝나면 축의금과 답례도 여기에 적어요.">
            <button className="btn primary" onClick={() => setBulk(true)}>
              여러 명 한꺼번에 넣기
            </button>
          </Empty>
        </div>
      )}
      {edit && <GuestModal g={edit} onClose={() => setEdit(null)} />}
      {bulk && <BulkAdd onClose={() => setBulk(false)} defaultSide={side === 'all' ? 'groom' : side} />}
    </div>
  )
}

/** 엑셀 메뉴: 무엇을 하는지 한 줄씩 */
function ExcelMenu({ guests, onClose }: { guests: (Guest & { id: string })[]; onClose: () => void }): JSX.Element {
  const exportX = async (): Promise<void> => {
    onClose()
    const f = await window.api.xlsxExport('웨딩캘린더 하객 명단.xlsx', [
      {
        name: '하객',
        rows: [['측', '이름', '관계', '모임', '인원', '청첩장', '전달함', '참석', '축의금', '답례', '메모'], ...guests.map((g) => [g.side === 'groom' ? '신랑측' : '신부측', g.name ?? '', g.relation ?? '', g.group ?? '', g.count ?? 1, g.invite ? PLAN_KO[g.invite] : '', g.sent ? 'O' : '', g.attend ? ATTEND_KO[g.attend] : '', g.gift ?? '', g.thanked ? 'O' : '', g.memo ?? ''])],
        widths: [8, 12, 12, 16, 6, 8, 7, 12, 12, 6, 30],
        money: [8]
      }
    ])
    if (f) toast('명단을 엑셀로 저장했어요')
  }
  const importX = async (): Promise<void> => {
    onClose()
    const sheets = await window.api.xlsxImport()
    if (!sheets?.length) return
    const rows = sheets[0].rows
    const head = (rows[0] ?? []).map((h) => String(h ?? '').replace(/\s/g, ''))
    const col = (...n: string[]): number => head.findIndex((h) => n.some((x) => h.includes(x)))
    const cName = col('이름', '성함'),
      cSide = col('측', '구분'),
      cRel = col('관계'),
      cGroup = col('모임', '그룹'),
      cGift = col('축의', '금액')
    if (cName < 0) return toast('첫 줄에 「이름」 칸이 있는 엑셀이어야 해요')
    const have = new Set(db.rows<Guest>('guests').map((g) => `${g.side}|${g.name}`))
    const ch = rows
      .slice(1)
      .filter((r) => String(r[cName] ?? '').trim())
      .map((r) => ({
        col: 'guests' as const,
        id: newId(),
        patch: {
          name: String(r[cName]).trim().slice(0, 30),
          side: /신부/.test(String(r[cSide] ?? '')) ? 'bride' : 'groom',
          relation: cRel >= 0 ? String(r[cRel] ?? '').slice(0, 30) : '',
          group: cGroup >= 0 ? String(r[cGroup] ?? '').slice(0, 30) : '',
          gift: cGift >= 0 ? (typeof r[cGift] === 'number' ? (r[cGift] as number) : parseWon(String(r[cGift] ?? ''))) : null
        } as Record<string, Json>
      }))
      .filter((c) => !have.has(`${c.patch.side}|${c.patch.name}`))
    await db.setMany(ch)
    toast(ch.length ? `${ch.length}명을 불러왔어요 (이미 있는 이름은 건너뜀)` : '새로 더할 사람이 없어요')
  }
  return (
    <div className="pop-menu excel-menu" onMouseLeave={onClose}>
      <button onClick={() => void importX()}>
        <b>엑셀에서 명단 불러오기</b>
        <span>엑셀 파일의 이름·측·관계·모임·축의금 칸을 읽어 명단에 더해요</span>
      </button>
      <button onClick={() => void exportX()}>
        <b>명단을 엑셀로 저장</b>
        <span>지금 보이는 명단을 엑셀 파일로 저장해요 (양가에 보내거나 인쇄할 때)</span>
      </button>
      <button
        onClick={() => {
          onClose()
          go('tools/guestbook')
        }}
      >
        <b>축의대 양식 받기</b>
        <span>식 당일 쓰는 빈 축의금 장부·식권·주차권 양식</span>
      </button>
    </div>
  )
}

/** 청첩장 계획: 모임별로 어떻게 줄지 · 청모 약속은 달력에 */
function InvitePlan({ guests, p }: { guests: (Guest & { id: string })[]; p: Profile }): JSX.Element {
  const meets = useRows<Meet>('events').filter((e) => e.meet)
  const today = todayYmd()
  const [mk, setMk] = useState<{ group: string; ids: string[]; id?: string } | null>(null)
  const people = (g: Guest): number => g.count ?? 1
  const by = (pl: Plan | null): (Guest & { id: string })[] => guests.filter((g) => (g.invite ?? null) === pl)
  const groups = useMemo(() => {
    const m = new Map<string, (Guest & { id: string })[]>()
    for (const g of guests) {
      const k = `${g.side ?? 'groom'}|${(g.group || '').trim() || '모임 없음'}`
      m.set(k, [...(m.get(k) ?? []), g])
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [guests])
  const setGroupPlan = (ids: string[], plan: Plan | ''): void => void db.setMany(ids.map((id) => ({ col: 'guests' as const, id, patch: { invite: plan || null } })))
  const paper = by('paper')
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="bud-top four">
        <div className="card pad stat">
          <span className="sub small">종이 청첩장</span>
          <b className="num">{paper.length ? `${paper.length + Math.ceil(paper.length * 0.1)}장` : '-'}</b>
          <span className="muted small">{paper.length ? `${paper.length}명 + 여분 10%` : '종이로 줄 사람을 정하면 수량이 나와요'}</span>
        </div>
        <div className="card pad stat">
          <span className="sub small">모바일 청첩장</span>
          <b className="num">{by('mobile').length}명</b>
          <span className="muted small">보냄 {by('mobile').filter((g) => g.sent).length}</span>
        </div>
        <div className="card pad stat">
          <span className="sub small">청모(청첩장 모임)</span>
          <b className="num">{meets.length}번</b>
          <span className="muted small">{by('meet').reduce((s, g) => s + people(g), 0)}명 만나요</span>
        </div>
        <div className="card pad stat">
          <span className="sub small">아직 안 정함</span>
          <b className="num">{by(null).length}명</b>
          <span className="muted small">
            전달 끝 {guests.filter((g) => g.sent).length}/{guests.filter((g) => g.invite && g.invite !== 'none').length}
          </span>
        </div>
      </div>

      <div className="card">
        <div className="card-h" style={{ padding: '14px 16px 0', flexWrap: 'wrap' }}>
          <h3>모임별 계획</h3>
          <span className="muted small">모임 칸이 같은 사람끼리 묶었어요. 한 번에 정하거나 청모를 잡아 보세요.</span>
        </div>
        {groups.length ? (
          <table className="table" style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th className="wrap">모임</th>
                <th>측</th>
                <th>인원</th>
                <th>어떻게 줄까</th>
                <th>청모</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([k, list]) => {
                const [sd, name] = k.split('|')
                const ids = list.map((g) => g.id)
                const plans = new Set(list.map((g) => g.invite ?? ''))
                const one = plans.size === 1 ? [...plans][0] : 'mixed'
                const meet = meets.find((m) => m.group === k) ?? meets.find((m) => (m.guests ?? []).some((id) => ids.includes(id)))
                return (
                  <tr key={k}>
                    <td className="wrap">
                      <b style={{ fontWeight: 600 }}>{name}</b>
                      <div className="muted small ellipsis" style={{ maxWidth: 260 }}>
                        {list.map((g) => g.name).join(', ')}
                      </div>
                    </td>
                    <td className="sub">{sd === 'groom' ? '신랑측' : '신부측'}</td>
                    <td className="num">{list.reduce((s, g) => s + people(g), 0)}</td>
                    <td>
                      <select className="mini-sel" value={one} onChange={(e) => e.target.value !== 'mixed' && setGroupPlan(ids, e.target.value as Plan | '')}>
                        {one === 'mixed' && <option value="mixed">섞여 있음</option>}
                        <option value="">정하지 않음</option>
                        {(Object.keys(PLAN_KO) as Plan[]).map((pk) => (
                          <option key={pk} value={pk}>
                            {PLAN_KO[pk]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {meet && isYmd(meet.date) ? (
                        <button className="tag blue click" style={{ border: 0 }} onClick={() => setMk({ group: k, ids, id: meet.id })}>
                          {fmtShort(meet.date)} {meet.time ?? ''}
                        </button>
                      ) : (
                        <button className="btn small" onClick={() => setMk({ group: k, ids })}>
                          청모 잡기
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="sub" style={{ padding: 16 }}>
            명단을 넣으면 모임별로 묶어 보여 드려요.
          </p>
        )}
      </div>

      <div className="card pad">
        <div className="card-h">
          <h3>다가오는 청모</h3>
          <button className="btn ghost small more" onClick={() => go('calendar')}>
            달력에서 보기
          </button>
        </div>
        {meets.filter((m) => isYmd(m.date) && m.date! >= today).length ? (
          <div className="list">
            {meets
              .filter((m) => isYmd(m.date) && m.date! >= today)
              .sort((a, b) => (a.date! < b.date! ? -1 : 1))
              .map((m) => (
                <div key={m.id} className="li click" onClick={() => setMk({ group: m.group ?? '', ids: m.guests ?? [], id: m.id })}>
                  <span className="num" style={{ width: 130 }}>
                    {fmtShort(m.date!)} {m.time ?? ''}
                  </span>
                  <span className="grow">{m.title}</span>
                  <span className={`tag ${m.who === 'both' ? 'sage' : m.who === me(p)?.role ? 'accent' : 'blue'}`}>{m.who === 'both' ? '둘이 같이' : ownerLabel(m.who ?? 'both', p)}</span>
                  <span className="muted small">{(m.guests ?? []).length}명</span>
                </div>
              ))}
          </div>
        ) : (
          <p className="sub small">잡힌 청모가 없어요. 위에서 모임마다 「청모 잡기」를 눌러 보세요. 둘이 같이 가기로 하면 두 사람 달력에 함께 들어가요.</p>
        )}
      </div>
      {mk && <MeetModal group={mk.group} ids={mk.ids} id={mk.id} p={p} onClose={() => setMk(null)} />}
    </div>
  )
}

function MeetModal({ group, ids, id, p, onClose }: { group: string; ids: string[]; id?: string; p: Profile; onClose: () => void }): JSX.Element {
  const ex = id ? db.row<Meet>('events', id) : null
  const name = group.split('|')[1] ?? ''
  const [v, setV] = useState<Meet>(ex ?? { title: `${name && name !== '모임 없음' ? name + ' ' : ''}청모`, date: '', time: '19:00', who: 'both', memo: '' })
  const mine = me(p)?.role ?? 'bride'
  const other = mine === 'bride' ? 'groom' : 'bride'
  const save = (): void => {
    if (!v.title?.trim() || !isYmd(v.date)) return
    const eid = id ?? newId()
    void db.setMany([
      { col: 'events', id: eid, patch: { title: v.title.trim().slice(0, 80), date: v.date!, time: v.time?.trim() || null, who: v.who ?? 'both', memo: v.memo?.trim() || null, meet: true, group, guests: ids } },
      ...ids.map((gid) => ({ col: 'guests' as const, id: gid, patch: { invite: 'meet' } as Record<string, Json> }))
    ])
    toast(`${fmtLong(v.date!)} 청모를 달력에 넣었어요${v.who === 'both' ? '. 둘의 일정으로 같이 보여요' : ''}`)
    onClose()
  }
  return (
    <Modal
      title={id ? '청모 고치기' : '청모 잡기'}
      onClose={onClose}
      foot={
        <>
          {id && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                void db.remove('events', id)
                onClose()
              }}
            >
              약속 지우기
            </button>
          )}
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!v.title?.trim() || !isYmd(v.date)} onClick={save}>
            달력에 넣기
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <label>모임 이름</label>
          <input className="input" autoFocus value={v.title ?? ''} onChange={(e) => setV({ ...v, title: e.target.value })} onKeyDown={(e) => isEnter(e) && save()} />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field">
            <label>날짜</label>
            <input className="input" type="date" value={v.date ?? ''} onChange={(e) => setV({ ...v, date: e.target.value })} />
          </div>
          <div className="field">
            <label>시간</label>
            <input className="input" style={{ width: 110 }} value={v.time ?? ''} onChange={(e) => setV({ ...v, time: e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label>누가 가요</label>
          <Seg<'both' | 'groom' | 'bride'>
            value={v.who ?? 'both'}
            onChange={(w) => setV({ ...v, who: w })}
            options={[
              ['both', '둘이 같이'],
              [mine, '나만'],
              [other, `${ownerLabel(other, p)}만`]
            ]}
          />
        </div>
        <div className="field">
          <label>장소·메모</label>
          <input className="input" value={v.memo ?? ''} placeholder="예: 강남역 ○○ 식당 · 6명 예약" onChange={(e) => setV({ ...v, memo: e.target.value })} />
        </div>
        <span className="hint">이 모임 {ids.length}명은 청첩장을 「청모」로 주는 것으로 바뀌어요. 전날 저녁·당일 아침에 PC 알림을 드려요.</span>
      </div>
    </Modal>
  )
}

function GuestModal({ g, onClose }: { g: Guest & { id: string }; onClose: () => void }): JSX.Element {
  const p = useProfile()
  const [v, setV] = useState({ ...g, giftText: g.gift ? commas(g.gift) : '' })
  const exists = !!db.row('guests', g.id)
  const save = (): void => {
    if (!v.name?.trim()) return
    void db.set('guests', g.id, { name: v.name.trim().slice(0, 30), side: v.side ?? 'groom', relation: v.relation?.trim() ?? '', group: v.group?.trim() ?? '', count: Math.max(1, v.count ?? 1), gift: parseWon(v.giftText), memo: v.memo?.trim() ?? '', invite: v.invite ?? null })
    onClose()
  }
  const groups = [...new Set(db.rows<Guest>('guests').map((x) => x.group).filter(Boolean))] as string[]
  return (
    <Modal
      title={exists ? '하객 고치기' : '하객 넣기'}
      onClose={onClose}
      foot={
        <>
          {exists && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                void db.remove('guests', g.id)
                onClose()
              }}
            >
              지우기
            </button>
          )}
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!v.name?.trim()} onClick={save}>
            저장
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="row" style={{ gap: 12 }}>
          <div className="field grow">
            <label>이름</label>
            <input className="input" autoFocus value={v.name ?? ''} onChange={(e) => setV({ ...v, name: e.target.value })} onKeyDown={(e) => isEnter(e) && save()} />
          </div>
          <div className="field">
            <label>측</label>
            <Seg<Side>
              value={v.side ?? 'groom'}
              onChange={(s) => setV({ ...v, side: s })}
              options={[
                ['groom', '신랑측'],
                ['bride', '신부측']
              ]}
            />
          </div>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field grow">
            <label>관계</label>
            <input className="input" value={v.relation ?? ''} placeholder="예: 친구, 직장, 친척" onChange={(e) => setV({ ...v, relation: e.target.value })} />
          </div>
          <div className="field grow">
            <label>모임</label>
            <input className="input" list="guest-groups" value={v.group ?? ''} placeholder="예: 대학 동기" onChange={(e) => setV({ ...v, group: e.target.value })} />
            <datalist id="guest-groups">
              {groups.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label>인원</label>
            <input className="input num" style={{ width: 70 }} value={v.count ?? 1} onChange={(e) => setV({ ...v, count: parseInt(e.target.value.replace(/\D/g, ''), 10) || 1 })} />
          </div>
        </div>
        <div className="field">
          <label>청첩장</label>
          <Seg<Plan | ''> value={(v.invite ?? '') as Plan | ''} onChange={(x) => setV({ ...v, invite: (x || null) as Plan | null })} options={[['', '정하지 않음'], ...(Object.keys(PLAN_KO) as Plan[]).map((k) => [k, PLAN_KO[k]] as [Plan, string])]} />
        </div>
        <div className="field">
          <label>축의금(식 뒤)</label>
          <input className="input num" style={{ width: 180 }} value={v.giftText} placeholder="원" onChange={(e) => setV({ ...v, giftText: e.target.value })} />
        </div>
        <div className="field">
          <label>메모</label>
          <input className="input" value={v.memo ?? ''} onChange={(e) => setV({ ...v, memo: e.target.value })} />
        </div>
      </div>
    </Modal>
  )
}

/** 한 줄에 한 명: 「이름, 관계, 모임」 */
function BulkAdd({ onClose, defaultSide }: { onClose: () => void; defaultSide: Side }): JSX.Element {
  const p = useProfile()
  const [side, setSide] = useState<Side>(defaultSide)
  const [text, setText] = useState('')
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const add = async (): Promise<void> => {
    await db.setMany(
      lines.map((l) => {
        const [name, relation, group] = l.split(/[,\t]/).map((x) => x.trim())
        return { col: 'guests' as const, id: newId(), patch: { name: name.slice(0, 30), side, relation: relation ?? '', group: group ?? '', count: 1 } }
      })
    )
    toast(`${lines.length}명을 넣었어요`)
    onClose()
  }
  return (
    <Modal
      title="여러 명 한꺼번에 넣기"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!lines.length} onClick={() => void add()}>
            {lines.length}명 넣기
          </button>
        </>
      }
    >
      <div className="stack">
        <Seg<Side>
          value={side}
          onChange={setSide}
          options={[
            ['groom', '신랑측'],
            ['bride', '신부측']
          ]}
        />
        <textarea className="textarea" style={{ minHeight: 200 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={'한 줄에 한 명씩 적어요. 쉼표로 관계·모임을 붙일 수 있어요.\n김민수, 친구, 대학 동기\n이서연, 직장'} />
        <span className="hint">쓰던 엑셀 명단이 있으면 「엑셀 → 엑셀에서 명단 불러오기」로 한 번에 넣을 수 있어요.</span>
      </div>
    </Modal>
  )
}
