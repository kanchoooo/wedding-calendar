import { useMemo, useState, type JSX } from 'react'
import { newId, type Json } from '@shared/db'
import { db, useRows } from '@/store/db'
import { ownerLabel, useProfile } from '@/store/profile'
import { Icon } from '@/common/icons'
import { Empty, Modal, Seg, toast } from '@/common/ui'
import { commas, man, parseWon, won } from '@/common/format'
import { search } from '@/common/hangul'
import { go } from '@/app/router'
import type { Rec } from './Records'

/** 하객 (guests 모음 · 기획서 3-10) */
type Side = 'groom' | 'bride'
type Attend = 'yes' | 'maybe' | 'no'
interface Guest {
  name?: string
  side?: Side
  relation?: string
  group?: string
  invite?: 'paper' | 'mobile' | null
  attend?: Attend | null
  count?: number
  gift?: number | null
  thanked?: boolean
  memo?: string
}
const ATTEND_KO: Record<Attend, string> = { yes: '올 것 같아요', maybe: '모르겠어요', no: '못 와요' }

export function Guests(): JSX.Element {
  const p = useProfile()
  const guests = useRows<Guest>('guests')
  const venue = useRows<Rec>('records').find((r) => r.kind === 'venue')
  const [side, setSide] = useState<Side | 'all'>('all')
  const [tab, setTab] = useState<'list' | 'gift'>('list')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<(Guest & { id: string }) | null>(null)
  const [bulk, setBulk] = useState(false)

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

  const exportX = async (): Promise<void> => {
    const f = await window.api.xlsxExport('웨딩캘린더 하객 명단.xlsx', [
      {
        name: '하객',
        rows: [['측', '이름', '관계', '모임', '인원', '청첩장', '참석', '축의금', '답례', '메모'], ...list.map((g) => [g.side === 'groom' ? '신랑측' : '신부측', g.name ?? '', g.relation ?? '', g.group ?? '', people(g), g.invite === 'paper' ? '종이' : g.invite === 'mobile' ? '모바일' : '', g.attend ? ATTEND_KO[g.attend] : '', g.gift ?? '', g.thanked ? 'O' : '', g.memo ?? ''])],
        widths: [8, 12, 12, 14, 6, 8, 12, 12, 6, 30],
        money: [7]
      }
    ])
    if (f) toast('엑셀로 저장했어요')
  }
  const importX = async (): Promise<void> => {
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
    if (cName < 0) return toast('「이름」 칸이 있는 엑셀이어야 해요')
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
    await db.setMany(ch)
    toast(`${ch.length}명을 가져왔어요`)
  }

  return (
    <div className="page wide">
      <div className="bud-top">
        <div className="card pad stat">
          <span className="sub small">명단</span>
          <b className="num">{sum(() => true)}명</b>
          <span className="muted small">
            {ownerLabel('groom', p)}측 {sum((g) => g.side === 'groom')} · {ownerLabel('bride', p)}측 {sum((g) => g.side === 'bride')}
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
          <span className="muted small">{minGuests ? (expected < minGuests ? `${minGuests - expected}명 모자라요` : `${expected - minGuests}명 여유`) : '확정 기록의 웨딩홀에서 정해요'}</span>
        </div>
        <div className="card pad stat">
          <span className="sub small">받은 축의금</span>
          <b className="num">{man(giftSum)}</b>
          <span className="muted small">답례 {guests.filter((g) => g.thanked).length}/{guests.filter((g) => g.gift).length}</span>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 10, margin: '6px 0 14px' }}>
        <Seg<Side | 'all'>
          value={side}
          onChange={setSide}
          options={[
            ['all', '전체'],
            ['groom', `${ownerLabel('groom', p)}측`],
            ['bride', `${ownerLabel('bride', p)}측`]
          ]}
        />
        <Seg<'list' | 'gift'>
          value={tab}
          onChange={setTab}
          options={[
            ['list', '청첩장·참석'],
            ['gift', '축의금·답례']
          ]}
        />
        <input className="input" style={{ width: 180, height: 32 }} placeholder="이름·모임 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grow" />
        <button className="btn small" onClick={() => go('tools/guestbook')}>
          <Icon name="print" size={15} /> 축의대 양식
        </button>
        <button className="btn small" onClick={() => void importX()} title="엑셀 가져오기">
          <Icon name="upload" size={15} /> 가져오기
        </button>
        <button className="btn small" onClick={() => void exportX()}>
          <Icon name="download" size={15} /> 엑셀로
        </button>
        <button className="btn small" onClick={() => setBulk(true)}>
          여러 명 넣기
        </button>
        <button className="btn primary small" onClick={() => setEdit({ id: newId(), side: side === 'all' ? 'groom' : side, count: 1 })}>
          <Icon name="plus" size={15} /> 하객
        </button>
      </div>
      {list.length ? (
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
                          <option value="">안 보냄</option>
                          <option value="paper">종이</option>
                          <option value="mobile">모바일</option>
                        </select>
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
          <Empty art={new URL('../assets/empty-guests.png', import.meta.url).href} title="하객 명단을 같이 만들어요" text="신랑측·신부측을 나눠 적으면 청첩장 보낸 것과 참석 예상이 보증 인원과 비교돼요. 식이 끝나면 축의금과 답례도 여기에 적어요.">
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

function GuestModal({ g, onClose }: { g: Guest & { id: string }; onClose: () => void }): JSX.Element {
  const p = useProfile()
  const [v, setV] = useState({ ...g, giftText: g.gift ? commas(g.gift) : '' })
  const exists = !!db.row('guests', g.id)
  const save = (): void => {
    if (!v.name?.trim()) return
    void db.set('guests', g.id, { name: v.name.trim().slice(0, 30), side: v.side ?? 'groom', relation: v.relation?.trim() ?? '', group: v.group?.trim() ?? '', count: Math.max(1, v.count ?? 1), gift: parseWon(v.giftText), memo: v.memo?.trim() ?? '' })
    onClose()
  }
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
            <input className="input" autoFocus value={v.name ?? ''} onChange={(e) => setV({ ...v, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
          </div>
          <div className="field">
            <label>측</label>
            <Seg<Side> value={v.side ?? 'groom'} onChange={(s) => setV({ ...v, side: s })} options={[['groom', `${ownerLabel('groom', p)}측`], ['bride', `${ownerLabel('bride', p)}측`]]} />
          </div>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field grow">
            <label>관계</label>
            <input className="input" value={v.relation ?? ''} placeholder="예: 친구, 직장, 친척" onChange={(e) => setV({ ...v, relation: e.target.value })} />
          </div>
          <div className="field grow">
            <label>모임</label>
            <input className="input" value={v.group ?? ''} placeholder="예: 대학 동기" onChange={(e) => setV({ ...v, group: e.target.value })} />
          </div>
          <div className="field">
            <label>인원</label>
            <input className="input num" style={{ width: 70 }} value={v.count ?? 1} onChange={(e) => setV({ ...v, count: parseInt(e.target.value.replace(/\D/g, ''), 10) || 1 })} />
          </div>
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
        <Seg<Side> value={side} onChange={setSide} options={[['groom', `${ownerLabel('groom', p)}측`], ['bride', `${ownerLabel('bride', p)}측`]]} />
        <textarea className="textarea" style={{ minHeight: 200 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={'한 줄에 한 명씩 적어요. 쉼표로 관계·모임을 붙일 수 있어요.\n김민수, 친구, 대학 동기\n이서연, 직장'} />
        <span className="hint">쓰던 엑셀이 있으면 위의 가져오기 단추로 넣을 수 있어요.</span>
      </div>
    </Modal>
  )
}
