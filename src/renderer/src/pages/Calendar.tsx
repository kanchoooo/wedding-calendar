import { useMemo, useState, type JSX } from 'react'
import { addMonths, daysInMonth, fmtLong, fmtMonth, fmtShort, isYmd, monthEnd, monthStart, parts, weekday, ymd, type Ymd } from '@shared/date'
import { holidayName, isSon } from '@shared/kcal'
import { newId } from '@shared/db'
import { db, setLocal, todayYmd, useLocal, useRows } from '@/store/db'
import { hasDate, me, ownerLabel, refDate, useProfile, type Profile } from '@/store/profile'
import { fairHref, useFairs, spanDays, type Fair } from '@/data/feeds'
import { useCheckItems } from './Checklist'
import { Icon } from '@/common/icons'
import { Modal, Seg, toast, isEnter } from '@/common/ui'
import { toIcs, veventText, type IcsEvent } from '@/common/ics'
import QRCode from 'qrcode'
import { man } from '@/common/format'
import { go } from '@/app/router'

/** 일정 (events 모음) */
export interface Ev {
  title?: string
  date?: Ymd
  time?: string
  who?: 'groom' | 'bride' | 'both'
  memo?: string
  fair?: string
}
interface Exp {
  title?: string
  due?: Ymd
  amount?: number
  paid?: boolean
}

type View = 'month' | 'list' | 'timeline'
interface DayItem {
  key: string
  kind: 'ev' | 'due' | 'pay' | 'fair' | 'wedding'
  title: string
  cls: string
  onClick: () => void
}

export function Calendar(): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const local = useLocal()
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState(monthStart(today))
  const [edit, setEdit] = useState<(Ev & { id: string }) | null>(null)
  const [fairDay, setFairDay] = useState<{ d: Ymd; fs: Fair[] } | null>(null)
  const [phone, setPhone] = useState(false)
  const events = useRows<Ev>('events')
  const exps = useRows<Exp>('expenses')
  const items = useCheckItems()
  const fairs = useFairs()
  const wd = hasDate(p) ? refDate(p) : null
  const myRole = me(p)?.role

  const byDay = useMemo(() => {
    const m = new Map<Ymd, DayItem[]>()
    const push = (d: Ymd, it: DayItem): void => {
      const l = m.get(d) ?? []
      l.push(it)
      m.set(d, l)
    }
    if (wd) push(wd, { key: 'wd', kind: 'wedding', title: '결혼식', cls: 'c-wedding', onClick: () => go('records') })
    for (const e of events) {
      if (!isYmd(e.date)) continue
      const cls = e.who === 'both' || !e.who ? 'c-both' : e.who === myRole ? 'c-me' : 'c-partner'
      push(e.date, { key: e.id, kind: 'ev', title: (e.time ? e.time + ' ' : '') + (e.title ?? ''), cls, onClick: () => setEdit({ ...e }) })
    }
    for (const x of exps) if (isYmd(x.due) && !x.paid) push(x.due, { key: x.id, kind: 'pay', title: `${x.title ?? '결제'} ${x.amount ? man(x.amount) : ''}`, cls: 'c-pay', onClick: () => go('budget') })
    for (const it of items) if (!it.hidden && (wd || it.dueSet) && (it.status === 'todo' || it.status === 'doing')) push(it.due, { key: it.id, kind: 'due', title: it.title, cls: 'c-due', onClick: () => go('checklist/' + it.id) })
    if (local.calendarFairs) {
      // 박람회는 옅게, 하루에 한 줄로 묶는다 (기획서 1절: 목록은 3곳까지)
      const taken = new Set(events.map((e) => e.fair).filter(Boolean))
      const day = new Map<Ymd, Fair[]>()
      for (const f of fairs) {
        if (!f.date_start || spanDays(f) > 4 || taken.has(f.id)) continue
        if (p.region && f.region !== p.region && f.sub_region !== p.region) continue
        day.set(f.date_start, [...(day.get(f.date_start) ?? []), f])
      }
      for (const [d, fs] of day) push(d, { key: 'f' + d, kind: 'fair', title: `박람회 ${fs.length}곳`, cls: 'c-fair', onClick: () => setFairDay({ d, fs: fs.slice(0, 3) }) })
    }
    return m
  }, [events, exps, items, fairs, local.calendarFairs, wd, myRole, p.region])

  const exportIcs = async (): Promise<void> => {
    const list = [
      ...(wd ? [{ uid: 'wedding-day', title: '결혼식', date: wd, time: p.weddingTime ?? null, minutes: 120 }] : []),
      ...events.filter((e) => isYmd(e.date)).map((e) => ({ uid: e.id, title: e.title ?? '일정', date: e.date!, time: e.time ?? null, memo: e.memo ?? null })),
      ...exps.filter((x) => isYmd(x.due) && !x.paid).map((x) => ({ uid: 'pay-' + x.id, title: `${x.title ?? '결제'} 결제일`, date: x.due!, memo: x.amount ? man(x.amount) : null }))
    ]
    const f = await window.api.saveFile('웨딩캘린더.ics', toIcs(list), [{ name: '달력 파일', extensions: ['ics'] }])
    if (f) toast(`일정 ${list.length}개를 저장했어요. 구글·애플 달력에서 가져오기로 넣어 주세요.`)
  }

  return (
    <div className="page wide cal">
      <div className="row wrap" style={{ marginBottom: 14, gap: 10 }}>
        <Seg<View>
          value={view}
          onChange={setView}
          options={[
            ['month', '월'],
            ['list', '목록'],
            ['timeline', '결혼식까지']
          ]}
        />
        {view === 'month' && (
          <div className="row">
            <button className="btn ghost icon" onClick={() => setMonth(addMonths(month, -1))} aria-label="지난달">
              <Icon name="chevronLeft" />
            </button>
            <b style={{ minWidth: 110, textAlign: 'center', fontSize: 16 }}>{fmtMonth(month)}</b>
            <button className="btn ghost icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="다음 달">
              <Icon name="chevronRight" />
            </button>
            <button className="btn small" onClick={() => setMonth(monthStart(today))}>
              오늘
            </button>
          </div>
        )}
        <div className="grow" />
        <label className="row small sub" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={local.calendarFairs} onChange={(e) => void setLocal({ calendarFairs: e.target.checked })} />
          박람회 보기
        </label>
        <button className="btn small" onClick={() => setPhone(true)}>
          <Icon name="phone" size={15} /> 휴대폰 달력으로
        </button>
        <button className="btn primary small" onClick={() => setEdit({ id: newId(), date: today, who: 'both' })}>
          <Icon name="plus" size={15} /> 일정
        </button>
      </div>
      <div className="cal-legend small">
        <span>
          <i className="c-me" /> {me(p)?.name || '나'}
        </span>
        <span>
          <i className="c-partner" /> 상대
        </span>
        <span>
          <i className="c-both" /> 같이
        </span>
        <span>
          <i className="c-due" /> 체크리스트 마감
        </span>
        <span>
          <i className="c-pay" /> 결제
        </span>
        {local.calendarFairs && (
          <span>
            <i className="c-fair" /> 박람회
          </span>
        )}
        <span className="muted">초록 점 = 손없는날</span>
      </div>
      {view === 'month' && <MonthGrid month={month} today={today} byDay={byDay} onAdd={(d) => setEdit({ id: newId(), date: d, who: 'both' })} />}
      {view === 'list' && <ListView today={today} byDay={byDay} />}
      {view === 'timeline' && <Timeline today={today} wd={wd} byDay={byDay} />}
      {edit && <EventModal ev={edit} p={p} onClose={() => setEdit(null)} />}
      {phone && <ToPhone today={today} wd={wd} weddingTime={p.weddingTime ?? null} events={events} exps={exps} onFile={() => void exportIcs()} onClose={() => setPhone(false)} />}
      {fairDay && (
        <Modal title={`${fmtLong(fairDay.d)} 박람회`} onClose={() => setFairDay(null)}>
          {fairDay.fs.map((f) => (
            <div key={f.id} className="fair-line">
              <div className="grow">
                <b className="ellipsis" style={{ display: 'block' }}>
                  {f.title}
                </b>
                <div className="meta">
                  {f.place} · 입장 {f.admission || '확인 필요'}
                </div>
              </div>
              <button className="linkbtn" onClick={() => void window.api.openExternal(fairHref(f, 'calendar'))}>
                자세히
              </button>
              <button
                className="btn small"
                onClick={() => {
                  void db.set('events', newId(), { title: f.title, date: f.date_start, who: 'both', fair: f.id, memo: `${f.place} ${f.address}`.trim() })
                  setFairDay(null)
                  toast('둘의 일정에 넣었어요. 전날 알림을 드릴게요.')
                }}
              >
                둘이 같이 가기
              </button>
            </div>
          ))}
          <p className="hint">{p.region ? `${p.region} 지역 일정이에요. ` : ''}박람회 보기는 달력 위 칸에서 끌 수 있어요.</p>
        </Modal>
      )}
    </div>
  )
}

function MonthGrid({ month, today, byDay, onAdd }: { month: Ymd; today: Ymd; byDay: Map<Ymd, DayItem[]>; onAdd: (d: Ymd) => void }): JSX.Element {
  const [y, m] = parts(month)
  const first = weekday(month)
  const n = daysInMonth(y, m)
  const cells: (Ymd | null)[] = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => ymd(y, m, i + 1))]
  while (cells.length % 7) cells.push(null)
  return (
    <div className="mgrid card">
      {'일월화수목금토'.split('').map((w, i) => (
        <div key={w} className={`mh${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}`}>
          {w}
        </div>
      ))}
      {cells.map((d, i) => {
        if (!d) return <div key={'x' + i} className="mc empty-cell" />
        const hol = holidayName(d)
        const w = weekday(d)
        const list = byDay.get(d) ?? []
        const show = list.slice(0, 4)
        return (
          <div key={d} className={`mc${d === today ? ' today' : ''}`} onDoubleClick={() => onAdd(d)}>
            <div className="mc-h">
              <span className={`dn${hol || w === 0 ? ' red' : w === 6 ? ' blue' : ''}`}>{parts(d)[2]}</span>
              {isSon(d) && <i className="sondot" title="손없는날" />}
              {hol && <span className="mc-hol ellipsis">{hol}</span>}
              <button className="mc-add" onClick={() => onAdd(d)} aria-label="일정 넣기">
                <Icon name="plus" size={13} />
              </button>
            </div>
            {show.map((it) => (
              <button key={it.key} className={`chipev ${it.cls}`} onClick={it.onClick} title={it.title}>
                {it.title}
              </button>
            ))}
            {list.length > 4 && <span className="muted small">외 {list.length - 4}개</span>}
          </div>
        )
      })}
    </div>
  )
}

function ListView({ today, byDay }: { today: Ymd; byDay: Map<Ymd, DayItem[]> }): JSX.Element {
  const days = [...byDay.keys()].filter((d) => d >= today).sort().slice(0, 60)
  return (
    <div className="card pad">
      {days.length === 0 && <p className="sub">앞으로 잡힌 일정이 없어요.</p>}
      {days.map((d) => (
        <div key={d} className="lv-day">
          <div className="lv-date">
            <b>{fmtShort(d)}</b>
            {holidayName(d) && <span className="tag red">{holidayName(d)}</span>}
          </div>
          <div className="grow">
            {byDay.get(d)!.map((it) => (
              <button key={it.key} className={`lv-item ${it.cls}`} onClick={it.onClick}>
                <i />
                {it.title}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Timeline({ today, wd, byDay }: { today: Ymd; wd: Ymd | null; byDay: Map<Ymd, DayItem[]> }): JSX.Element {
  if (!wd) return <div className="card pad sub">결혼 날짜를 정하면 결혼식까지 달마다 할 일을 줄 세워 보여 드려요.</div>
  const months: Ymd[] = []
  for (let mo = monthStart(today); mo <= monthStart(wd); mo = addMonths(mo, 1)) months.push(mo)
  return (
    <div className="tl">
      {months.map((mo) => {
        const end = monthEnd(mo)
        const list: [Ymd, DayItem][] = []
        for (const [d, its] of byDay) if (d >= mo && d <= end && d >= today) for (const it of its) if (it.kind !== 'fair') list.push([d, it])
        list.sort((a, b) => (a[0] < b[0] ? -1 : 1))
        return (
          <div key={mo} className="tl-m">
            <div className="tl-h">
              <b>{fmtMonth(mo)}</b>
              <span className="muted small">{monthLeft(mo, wd)}</span>
            </div>
            <div className="tl-body card">
              {list.length ? (
                list.map(([d, it]) => (
                  <button key={it.key + d} className={`lv-item ${it.cls}`} onClick={it.onClick}>
                    <i />
                    <span className="num muted" style={{ width: 86, display: 'inline-block' }}>
                      {fmtShort(d)}
                    </span>
                    {it.title}
                  </button>
                ))
              ) : (
                <span className="muted small">이 달은 비어 있어요</span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** 휴대폰 달력으로: 하나씩 QR(카메라로 찍으면 캘린더에 추가) · 한꺼번에 .ics 파일 */
function ToPhone({ today, wd, weddingTime, events, exps, onFile, onClose }: { today: Ymd; wd: Ymd | null; weddingTime: string | null; events: (Ev & { id: string })[]; exps: (Exp & { id: string })[]; onFile: () => void; onClose: () => void }): JSX.Element {
  const list: IcsEvent[] = [
    ...(wd && wd >= today ? [{ uid: 'wedding-day', title: '결혼식', date: wd, time: weddingTime, minutes: 120 }] : []),
    ...events.filter((e) => isYmd(e.date) && e.date! >= today).map((e) => ({ uid: e.id, title: e.title ?? '일정', date: e.date!, time: e.time ?? null, memo: e.memo ?? null })),
    ...exps.filter((x) => isYmd(x.due) && !x.paid && x.due! >= today).map((x) => ({ uid: 'pay-' + x.id, title: `${x.title ?? '결제'} 결제일`, date: x.due!, memo: x.amount ? man(x.amount) : null }))
  ].sort((a, b) => (a.date < b.date ? -1 : 1))
  const [qr, setQr] = useState<{ e: IcsEvent; url: string } | null>(null)
  const show = async (e: IcsEvent): Promise<void> => setQr({ e, url: await QRCode.toDataURL(veventText(e), { margin: 1, width: 260, errorCorrectionLevel: 'M' }) })
  return (
    <Modal wide title="휴대폰 달력으로 보내기" onClose={onClose}>
      <div className="phone-cal">
        <div className="stack" style={{ gap: 10 }}>
          <b>하나씩 QR 로</b>
          <span className="hint">일정을 누르고 휴대폰 카메라로 QR 을 찍으면 「캘린더에 추가」가 떠요. 아이폰 카메라 · 갤럭시 카메라·구글 렌즈에서 돼요.</span>
          <div className="list phone-list">
            {list.length === 0 && <span className="sub small">앞으로 잡힌 일정이 없어요.</span>}
            {list.slice(0, 60).map((e) => (
              <button key={e.uid} className={`li rel${qr?.e.uid === e.uid ? ' on' : ''}`} onClick={() => void show(e)}>
                <span className="num" style={{ width: 96 }}>
                  {fmtShort(e.date)}
                </span>
                <span className="grow ellipsis">
                  {e.time ? e.time + ' ' : ''}
                  {e.title}
                </span>
                <Icon name="chevronRight" size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="phone-qr">
          {qr ? (
            <>
              <img src={qr.url} alt="휴대폰으로 찍는 QR" />
              <b className="small">{qr.e.title}</b>
              <span className="muted small">{fmtLong(qr.e.date)}</span>
            </>
          ) : (
            <span className="muted small">왼쪽에서 일정을 고르면 QR 이 나와요</span>
          )}
        </div>
      </div>
      <div className="phone-file">
        <div className="grow">
          <b>한꺼번에 파일로</b>
          <p className="hint" style={{ margin: '4px 0 0' }}>
            달력 파일(.ics)을 저장한 뒤 카카오톡 「나와의 채팅」이나 메일로 휴대폰에 보내 열면 모든 일정이 한 번에 들어가요. 구글 캘린더는 웹에서 「설정 → 가져오기」로도 넣을 수 있어요.
          </p>
        </div>
        <button className="btn primary" onClick={onFile}>
          <Icon name="download" size={15} /> 달력 파일 저장
        </button>
      </div>
    </Modal>
  )
}

function monthLeft(mo: Ymd, wd: Ymd): string {
  const [y1, m1] = parts(mo)
  const [y2, m2] = parts(wd)
  const n = (y2 - y1) * 12 + (m2 - m1)
  return n === 0 ? '결혼식 달' : `결혼식 ${n}개월 전`
}

function EventModal({ ev, p, onClose }: { ev: Ev & { id: string }; p: Profile; onClose: () => void }): JSX.Element {
  const [v, setV] = useState(ev)
  const exists = !!db.row('events', ev.id)
  const save = (): void => {
    if (!v.title?.trim() || !isYmd(v.date)) return
    void db.set('events', ev.id, { title: v.title.trim().slice(0, 80), date: v.date, time: v.time?.trim() || null, who: v.who ?? 'both', memo: v.memo?.trim() || null })
    onClose()
  }
  return (
    <Modal
      title={exists ? '일정 고치기' : '일정 넣기'}
      onClose={onClose}
      foot={
        <>
          {exists && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                void db.remove('events', ev.id)
                onClose()
              }}
            >
              지우기
            </button>
          )}
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" onClick={save} disabled={!v.title?.trim() || !isYmd(v.date)}>
            저장
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <label>무엇</label>
          <input className="input" autoFocus value={v.title ?? ''} placeholder="예: 드레스 가봉" onChange={(e) => setV({ ...v, title: e.target.value })} onKeyDown={(e) => isEnter(e) && save()} />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field">
            <label>날짜</label>
            <input className="input" type="date" value={v.date ?? ''} onChange={(e) => setV({ ...v, date: e.target.value })} />
          </div>
          <div className="field">
            <label>시간(선택)</label>
            <input className="input" style={{ width: 120 }} value={v.time ?? ''} placeholder="14:00" onChange={(e) => setV({ ...v, time: e.target.value })} />
          </div>
          <div className="field">
            <label>누구 일정</label>
            <Seg<'groom' | 'bride' | 'both'> value={v.who ?? 'both'} onChange={(w) => setV({ ...v, who: w })} options={[['both', '같이'], ['bride', ownerLabel('bride', p)], ['groom', ownerLabel('groom', p)]]} />
          </div>
        </div>
        <div className="field">
          <label>메모</label>
          <textarea className="textarea" value={v.memo ?? ''} onChange={(e) => setV({ ...v, memo: e.target.value })} />
        </div>
        {isYmd(v.date) && <span className="hint">{fmtLong(v.date)} · 전날 저녁과 당일 아침에 PC 알림을 드려요</span>}
      </div>
    </Modal>
  )
}

