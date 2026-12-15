import { useEffect, useMemo, useState, type JSX } from 'react'
import type { SyncStatus, UploadStatus } from '@shared/api'
import { addDays, dday, fmtLong, fmtShort, isYmd, type Ymd } from '@shared/date'
import { newId } from '@shared/db'
import QRCode from 'qrcode'
import { db, setLocal, todayYmd, useLocal, useRows } from '@/store/db'
import { checkItems, hasDate, me, nowTodo, partnerName, progress, refDate, useProfile } from '@/store/profile'
import { STAGES } from '@/data/checklist'
import { ensureCats } from '@/data/budget'
import { pickFairs, useFairs, weekendOf } from '@/data/feeds'
import { FairLines } from '@/common/FairBox'
import { Icon } from '@/common/icons'
import APP_ICON from '@/assets/app-icon.png'
import { Seg, ToastHost, toast, isEnter } from '@/common/ui'
import { man, parseWon, stampKo } from '@/common/format'
import { ChatRoom, Avatar, type Msg } from '@/chat/ChatRoom'
import { StatusDot } from '@/pages/Checklist'
import { stageKinds } from '@/pages/Home'
import { go } from '@/app/router'
import { sameUrl } from '@/pages/Pick'

/** 큰 창 없이 쓰는 작은 창: #mini/chat (대화 창) · #mini/panel/<탭> (트레이 빠른 패널) */
export function Mini({ rest }: { rest: string[] }): JSX.Element {
  const local = useLocal()
  useEffect(() => {
    document.body.classList.add('mini-body')
    if (rest[0] === 'chat' && local.chatOnTop) void window.api.chatOnTop(true)
  }, [])
  if (!local.onboarded)
    return (
      <div className="mini-wait">
        <b>웨딩캘린더를 먼저 시작해 주세요</b>
        <span className="sub">처음 설정을 마치면 여기서 바로 쓸 수 있어요.</span>
        <button className="btn primary" onClick={() => void window.api.showMain()}>
          웨딩캘린더 열기
        </button>
      </div>
    )
  return (
    <>
      {rest[0] === 'widget' ? (
        <Widget />
      ) : rest[0] === 'chat' ? (
        <div className="mini-chat">
          <div className="mini-drag" />
          <ChatRoom compact />
        </div>
      ) : (
        <Panel tab={rest[1] ?? 'today'} sub={rest[2]} />
      )}
      <ToastHost />
    </>
  )
}

/**
 * 바탕화면 D-day 위젯 (기획서 3-17): D-day · 오늘 할 일 하나 · 다음 결제일 · 상대 새 소식 점
 * 끌어서 옮기고, 누르면 그 화면을 본 창으로 연다. 날짜 미정이면 「결혼 날짜 고르기」 한 줄만.
 */
function Widget(): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const over = useRows('checklist')
  const items = useMemo(() => checkItems(p, over as never), [p, over])
  const exps = useRows<{ title?: string; due?: string; amount?: number; paid?: boolean }>('expenses')
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    document.body.classList.add('widget-body')
    void window.api.chatUnread().then(setUnread)
    return window.api.onChatUnread(setUnread)
  }, [])
  const dated = hasDate(p)
  const todo = dated ? nowTodo(items, today, 1, true)[0] : undefined
  const pay = exps.filter((x) => isYmd(x.due) && !x.paid && x.due! >= today).sort((a, b) => (a.due! < b.due! ? -1 : 1))[0]
  const open = (route: string): void => void window.api.showMain(route)
  return (
    <div className="widget">
      <div className="widget-top">
        <button className="widget-dday" onClick={() => open('home')}>
          {dated ? dday(refDate(p, today), today) : '날짜 미정'}
        </button>
        <span className="grow" />
        {unread > 0 && (
          <button className="widget-new" title="상대가 보낸 새 메시지" onClick={() => void window.api.openChatWindow()}>
            새 소식 {unread}
          </button>
        )}
        <button className="widget-x" title="위젯 닫기 (설정·트레이에서 다시 켤 수 있어요)" onClick={() => void window.api.closeWidget()}>
          <Icon name="close" size={12} />
        </button>
      </div>
      {dated ? (
        <>
          <span className="widget-date">{fmtLong(refDate(p, today))}</span>
          {todo && (
            <button className="widget-line" onClick={() => open('checklist/' + todo.id)}>
              <span className="widget-k">할 일</span>
              <span className="ellipsis">{todo.title}</span>
            </button>
          )}
          {pay && (
            <button className="widget-line" onClick={() => open('budget')}>
              <span className="widget-k">결제</span>
              <span className="ellipsis">
                {fmtShort(pay.due!)} {pay.title} {pay.amount ? man(pay.amount) : ''}
              </span>
            </button>
          )}
        </>
      ) : (
        <button className="widget-line" onClick={() => open('wedding-date')}>
          <span className="ellipsis">결혼 날짜를 같이 골라 봐요</span>
        </button>
      )}
    </div>
  )
}

function Panel({ tab, sub }: { tab: string; sub?: string }): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [unread, setUnread] = useState(0)
  const [pinned, setPinned] = useState(false)
  useEffect(() => {
    void window.api.syncStatus().then(setSync)
    void window.api.chatUnread().then(setUnread)
    const a = window.api.onSyncStatus(setSync)
    const b = window.api.onChatUnread(setUnread)
    return () => {
      a()
      b()
    }
  }, [])
  const setTab = (t: string): void => go('mini/panel/' + t)
  const pin = (on: boolean): void => {
    setPinned(on)
    void window.api.pinPanel(on)
  }
  const wd = refDate(p, today)
  return (
    <div className="panel">
      <div className="panel-head">
        <img className="brand-mark img" src={APP_ICON} alt="" style={{ width: 28, height: 28, borderRadius: 8 }} />
        <div className="grow">
          <b>{hasDate(p) ? dday(wd, today) : '웨딩캘린더'}</b>
          <span className="small muted" style={{ marginLeft: 8 }}>
            <span className={`sync-dot ${sync?.state === 'connected' ? 'on' : sync?.state === 'searching' ? 'wait' : ''}`} style={{ display: 'inline-block', marginRight: 5 }} />
            {sync?.state === 'connected' ? `${partnerName(p)} 연결됨` : sync?.state === 'searching' ? '상대 기다리는 중' : '연결 전'}
          </span>
        </div>
        <button className={`btn ghost icon${pinned ? ' on-pin' : ''}`} title={pinned ? '고정 풀기' : '다른 곳을 눌러도 열어 두기'} onClick={() => pin(!pinned)}>
          <Icon name="pin" size={16} />
        </button>
        <PetToggle />
        <button className="btn ghost icon" title="웨딩캘린더 열기" onClick={() => void window.api.showMain()}>
          <Icon name="external" size={16} />
        </button>
      </div>
      <div className="panel-tabs">
        {(
          [
            ['today', '오늘'],
            ['chat', '대화'],
            ['add', '빠른 기록']
          ] as const
        ).map(([k, n]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {n}
            {k === 'chat' && unread > 0 && <span className="badge-dot">{unread}</span>}
          </button>
        ))}
      </div>
      <div className="panel-body">
        {tab === 'today' && <Today today={today} />}
        {tab === 'chat' && <MiniChatPreview />}
        {tab === 'add' && <QuickAdd sub={sub ?? 'event'} onPin={pin} />}
      </div>
    </div>
  )
}

function Today({ today }: { today: Ymd }): JSX.Element {
  const p = useProfile()
  const local = useLocal()
  const over = useRows('checklist')
  const items = useMemo(() => checkItems(p, over as never), [p, over])
  const dated = hasDate(p)
  const todo = nowTodo(items, today, 5, dated)
  const prog = progress(items)
  const events = useRows<{ title?: string; date?: string; time?: string }>('events')
  const exps = useRows<{ title?: string; due?: string; amount?: number; paid?: boolean }>('expenses')
  const fairs = useFairs()
  const until = addDays(today, 7)
  const soon = [
    ...events.filter((e) => isYmd(e.date) && e.date >= today && e.date <= until).map((e) => ({ id: e.id, d: e.date!, t: `${e.time ? e.time + ' ' : ''}${e.title}`, pay: false })),
    ...exps.filter((x) => isYmd(x.due) && !x.paid && x.due! <= until && x.due! >= addDays(today, -3)).map((x) => ({ id: x.id, d: x.due!, t: `${x.title} ${x.amount ? man(x.amount) : ''}`, pay: true }))
  ].sort((a, b) => (a.d < b.d ? -1 : 1))
  const [sat, sun] = weekendOf(today)
  const fair = local.homeFairsCollapsed ? [] : pickFairs(fairs, { from: sat, to: sun, kinds: stageKinds(items), region: p.region ?? null, limit: 1, place: 'home' })
  const dayName = (d: string): string => (d === today ? '오늘' : d === addDays(today, 1) ? '내일' : fmtShort(d))
  return (
    <div className="stack" style={{ gap: 14 }}>
      {dated && <div>
        <div className="row small">
          <span className="sub grow">준비 진행률</span>
          <b className="num">
            {prog.done}/{prog.total}
          </b>
        </div>
        <div className="progress" style={{ marginTop: 5 }}>
          <i style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} />
        </div>
      </div>}
      {!dated && (
        <section className="ck-tip" style={{ margin: 0 }}>
          결혼 날짜를 아직 안 정했어요. 날짜가 정해지면 할 일이 저절로 나와요.
          <button className="linkbtn small" style={{ display: 'block', marginTop: 4 }} onClick={() => void window.api.showMain('wedding-date')}>
            결혼 날짜 고르기
          </button>
        </section>
      )}
      {dated && <section>
        <h4 className="panel-h">지금 할 일</h4>
        {todo.length ? (
          <div className="list">
            {todo.map((it) => (
              <div key={it.id} className="li" style={{ padding: '7px 0' }}>
                <StatusDot it={it} />
                <button className="linkbtn grow ellipsis" style={{ color: 'var(--text)', textAlign: 'left' }} onClick={() => void window.api.showMain('checklist/' + it.id)}>
                  {it.title}
                </button>
                <span className={`small num ${it.due < today ? 'late-text' : 'muted'}`}>{fmtShort(it.due)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="sub small">지금 시기에 할 일을 다 끝냈어요.</p>
        )}
      </section>}
      <section>
        <h4 className="panel-h">이번 주 일정·결제</h4>
        {soon.length ? (
          <div className="list">
            {soon.slice(0, 6).map((x) => (
              <div key={x.id} className="li" style={{ padding: '6px 0' }}>
                <span className={`tag ${x.pay ? 'accent' : 'blue'}`}>{dayName(x.d)}</span>
                <span className="grow ellipsis small">{x.t}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="sub small">일주일 안에 잡힌 일정이 없어요.</p>
        )}
      </section>
      {fair.length > 0 && (
        <section>
          <h4 className="panel-h">이번 주말 박람회</h4>
          <FairLines fairs={fair} place="home" />
          <button className="linkbtn small" onClick={() => void setLocal({ homeFairsCollapsed: true })}>
            이 칸 접기
          </button>
        </section>
      )}
    </div>
  )
}

function MiniChatPreview(): JSX.Element {
  const p = useProfile()
  const msgs = useRows<Msg>('chat')
  const [text, setText] = useState('')
  const last = [...msgs]
    .filter((m) => !m.deleted)
    .sort((a, b) => a._t - b._t)
    .slice(-6)
  const send = (): void => {
    const t = text.trim()
    if (!t) return
    void db.set('chat', newId(), { text: t.slice(0, 4000), by: db.dev, kind: 'text' })
    setText('')
  }
  useEffect(() => {
    const lastT = last.length ? last[last.length - 1]._t : 0
    const mine = (p as unknown as Record<string, number>)[`readAt.${db.dev}`] ?? 0
    if (lastT > mine) void db.set('profile', 'main', { [`readAt.${db.dev}`]: lastT })
  }, [last.length])
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="mini-msgs">
        {last.length === 0 && <p className="sub small">아직 나눈 대화가 없어요.</p>}
        {last.map((m) => (
          <div key={m.id} className={`mini-msg${m.by === db.dev ? ' mine' : ''}`}>
            {m.by !== db.dev && <Avatar dev={m.by ?? null} p={p} size={22} />}
            <span className="mini-bub">{m.kind === 'sticker' ? '이모티콘' : m.kind === 'photo' || m.refs?.length ? '사진' : m.kind === 'item' ? `항목 카드: ${m.label}` : m.text}</span>
            <span className="muted" style={{ fontSize: 10.5 }}>
              {stampKo(m._t).replace(/^\d+월 \d+일 /, '')}
            </span>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <input
          className="input grow"
          value={text}
          placeholder={`${partnerName(p)}에게 보내기`}
          onChange={(e) => {
            setText(e.target.value)
            void window.api.typing()
          }}
          onKeyDown={(e) => {
            if (isEnter(e) && !e.nativeEvent.isComposing) send()
          }}
        />
        <button className="btn primary" disabled={!text.trim()} onClick={send}>
          보내기
        </button>
      </div>
      <button className="btn" onClick={() => void window.api.openChatWindow()}>
        <Icon name="chat" size={15} /> 대화 창 열기 (사진·이모티콘·투표)
      </button>
      <span className="hint">대화 창은 큰 창 없이 따로 떠요. 항상 위에 둘 수도 있어요.</span>
    </div>
  )
}

type AddKind = 'event' | 'expense' | 'todo' | 'link' | 'phone'

function QuickAdd({ sub, onPin }: { sub: string; onPin: (on: boolean) => void }): JSX.Element {
  const kind = (['event', 'expense', 'todo', 'link', 'phone'].includes(sub) ? sub : 'event') as AddKind
  const setKind = (k: AddKind): void => go('mini/panel/add/' + k)
  return (
    <div className="stack" style={{ gap: 12 }}>
      <Seg<AddKind>
        value={kind}
        onChange={setKind}
        options={[
          ['event', '일정'],
          ['expense', '지출'],
          ['todo', '할 일'],
          ['link', '링크'],
          ['phone', '휴대폰 사진']
        ]}
      />
      {kind === 'event' && <AddEvent />}
      {kind === 'expense' && <AddExpense />}
      {kind === 'todo' && <AddTodo />}
      {kind === 'link' && <AddLink />}
      {kind === 'phone' && <PhoneQr onPin={onPin} />}
    </div>
  )
}

function AddEvent(): JSX.Element {
  const p = useProfile()
  const [v, setV] = useState({ title: '', date: todayYmd(), time: '', who: 'both' as 'both' | 'groom' | 'bride' })
  const save = (): void => {
    if (!v.title.trim() || !isYmd(v.date)) return
    void db.set('events', newId(), { title: v.title.trim().slice(0, 80), date: v.date, time: v.time.trim() || null, who: v.who })
    toast(`${fmtShort(v.date)} 일정에 넣었어요`)
    setV({ ...v, title: '', time: '' })
  }
  const myRole = me(p)?.role ?? 'bride'
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input" autoFocus value={v.title} placeholder="무엇 (예: 드레스 가봉)" onChange={(e) => setV({ ...v, title: e.target.value })} onKeyDown={(e) => isEnter(e) && save()} />
      <div className="row" style={{ gap: 6 }}>
        <input className="input" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        <input className="input" style={{ width: 90 }} value={v.time} placeholder="14:00" onChange={(e) => setV({ ...v, time: e.target.value })} />
      </div>
      <Seg<'both' | 'groom' | 'bride'>
        value={v.who}
        onChange={(w) => setV({ ...v, who: w })}
        options={[
          ['both', '같이'],
          [myRole, '나'],
          [myRole === 'bride' ? 'groom' : 'bride', partnerName(p)]
        ]}
      />
      <button className="btn primary" disabled={!v.title.trim()} onClick={save}>
        일정 넣기
      </button>
    </div>
  )
}

function AddExpense(): JSX.Element {
  useEffect(ensureCats, [])
  const cats = useRows<{ name?: string; parent?: string | null; order?: number }>('budget').sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
  const [v, setV] = useState({ title: '', amount: '', cat: 'cat.venue', due: todayYmd(), paid: true })
  const amt = parseWon(v.amount)
  const save = (): void => {
    if (!v.title.trim() || !amt) return
    void db.set('expenses', newId(), { title: v.title.trim().slice(0, 80), amount: amt, cat: v.cat, due: isYmd(v.due) ? v.due : null, paid: v.paid, kind: 'once', payer: 'both', method: 'card' })
    toast(`${man(amt)}을 가계부에 적었어요`)
    setV({ ...v, title: '', amount: '' })
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input" autoFocus value={v.title} placeholder="항목 (예: 드레스 계약금)" onChange={(e) => setV({ ...v, title: e.target.value })} />
      <div className="row" style={{ gap: 6 }}>
        <input className="input num" value={v.amount} placeholder="금액 (100만 또는 1,000,000)" onChange={(e) => setV({ ...v, amount: e.target.value })} onKeyDown={(e) => isEnter(e) && save()} />
        <span className="small muted" style={{ whiteSpace: 'nowrap' }}>
          {amt ? man(amt) : ''}
        </span>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <select className="select" value={v.cat} onChange={(e) => setV({ ...v, cat: e.target.value })}>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.parent ? '· ' : ''}
              {c.name}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={v.due} onChange={(e) => setV({ ...v, due: e.target.value })} />
      </div>
      <label className="row small" style={{ gap: 6 }}>
        <input type="checkbox" checked={v.paid} onChange={(e) => setV({ ...v, paid: e.target.checked })} /> 이미 냈어요 (끄면 결제 일정에 들어가요)
      </label>
      <button className="btn primary" disabled={!v.title.trim() || !amt} onClick={save}>
        가계부에 적기
      </button>
    </div>
  )
}

function AddTodo(): JSX.Element {
  const [title, setTitle] = useState('')
  const [stage, setStage] = useState('budget')
  const [due, setDue] = useState(addDays(todayYmd(), 7))
  const save = (): void => {
    if (!title.trim()) return
    void db.set('checklist', 'c.' + newId(), { custom: true, stage, title: title.trim().slice(0, 80), due: isYmd(due) ? due : null, from: 60, to: 30, order: 900 + Date.now() / 1e10 })
    toast('체크리스트에 더했어요')
    setTitle('')
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input" autoFocus value={title} placeholder="할 일 (예: 청첩장 샘플 받기)" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => isEnter(e) && save()} />
      <div className="row" style={{ gap: 6 }}>
        <select className="select" value={stage} onChange={(e) => setStage(e.target.value)}>
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      <button className="btn primary" disabled={!title.trim()} onClick={save}>
        체크리스트에 더하기
      </button>
    </div>
  )
}

function AddLink(): JSX.Element {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    // 복사해 둔 링크가 있으면 바로 채운다
    void window.api.clipboardText().then((t) => {
      const u = t.trim().match(/https?:\/\/\S+/)?.[0]
      if (u) setUrl(u)
    })
  }, [])
  const save = async (): Promise<void> => {
    const u = url.trim().match(/https?:\/\/\S+/)?.[0]
    if (!u) return toast('http 로 시작하는 주소를 넣어 주세요')
    if (db.rows<{ url?: string }>('links').some((l) => l.url && sameUrl(l.url, u))) return toast('이미 저장한 링크예요')
    setBusy(true)
    const id = newId()
    await db.set('links', id, { url: u.slice(0, 2000), title: u, by: db.dev })
    const pv = await window.api.linkPreview(u)
    if (pv) await db.set('links', id, { title: pv.title, image: pv.image, desc: pv.desc, site: pv.site })
    setBusy(false)
    setUrl('')
    toast(`링크 보관함에 저장했어요${pv?.title ? `: ${pv.title.slice(0, 30)}` : ''}`)
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input" value={url} placeholder="링크 붙여 넣기" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => isEnter(e) && void save()} />
      <span className="hint">브라우저에서 주소를 복사해 두고 이 칸을 열면 저절로 채워져요.</span>
      <button className="btn primary" disabled={busy || !url.trim()} onClick={() => void save()}>
        {busy ? '읽는 중' : '링크 보관함에 저장'}
      </button>
    </div>
  )
}

function PhoneQr({ onPin }: { onPin: (on: boolean) => void }): JSX.Element {
  const [qr, setQr] = useState<string | null>(null)
  const [st, setSt] = useState<UploadStatus>({ phones: 0, received: 0 })
  useEffect(() => {
    onPin(true) // 휴대폰을 만지는 동안 패널이 닫히지 않게
    void window.api.uploadOpen().then(async (u) => setQr(await QRCode.toDataURL(u, { margin: 1, width: 240, color: { dark: '#2a2420', light: '#ffffff' } })))
    const off = window.api.onUploadStatus(setSt)
    return () => {
      off()
      onPin(false)
      void window.api.uploadClose()
    }
  }, [])
  return (
    <div className="stack" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
      <div className="qr-box" style={{ width: 200, height: 200 }}>
        {qr ? <img src={qr} alt="휴대폰으로 찍는 QR" style={{ width: 184, height: 184 }} /> : <span className="muted">만드는 중</span>}
      </div>
      <span className="small">휴대폰 카메라로 찍으면 사진을 이 PC 로 바로 보낼 수 있어요</span>
      <b className="small">{st.phones ? `휴대폰 연결됨 · 받은 사진 ${st.received}장` : '휴대폰을 기다리는 중이에요'}</b>
      {st.received > 0 && (
        <button className="btn small" onClick={() => void window.api.showMain('album')}>
          앨범에서 보기
        </button>
      )}
    </div>
  )
}

function PetToggle(): JSX.Element {
  const local = useLocal()
  return (
    <button className={`btn ghost icon${local.petsOn ? ' on-pin' : ''}`} title={local.petsOn ? '화면 캐릭터 숨기기' : '화면 캐릭터 띄우기'} onClick={() => void setLocal({ petsOn: !local.petsOn, petsAuto: false })}>
      <Icon name="paw" size={16} />
    </button>
  )
}
