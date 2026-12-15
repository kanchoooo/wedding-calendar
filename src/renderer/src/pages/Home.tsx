import { useMemo, useState, type JSX } from 'react'
import { addDays, addMonths, dday, diffDays, fmtLong, fmtShort, isYmd, monthStart, type Ymd } from '@shared/date'
import { candidates, topPicks } from '@shared/kcal'
import { newId } from '@shared/db'
import { createdBy, type Col } from '@shared/db'
import { db, setLocal, todayYmd, useDbVersion, useLocal, useRows } from '@/store/db'
import { checkItems, hasDate, me, nowTodo, partner, partnerName, progress, refDate, setProfile, useProfile, type CheckItem } from '@/store/profile'
import { useFairs, useFaq, pickFairs, weekendOf, type FaqItem } from '@/data/feeds'
import { toast } from '@/common/ui'
import type { FairKind } from '@/data/checklist'
import { FairLines } from '@/common/FairBox'
import { FaqList } from '@/common/FaqView'
import { Icon } from '@/common/icons'
import { josa, man } from "@/common/format"
import { go } from '@/app/router'
import { BragCard } from './BragCard'
import { StatusDot } from './Checklist'

export function Home(): JSX.Element {
  const p = useProfile()
  // 결혼 날짜를 아직 안 정했으면 기한·할 일 없이 부담 없는 카드만 (2026-12-15 사용자)
  if (!hasDate(p)) return <NoDateHome />
  return <DatedHome />
}

function DatedHome(): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const over = useRows<Record<string, never>>('checklist')
  const items = useMemo(() => checkItems(p, over as never), [p, over])
  const todo = nowTodo(items, today, 5)
  const prog = progress(items)
  const wd = refDate(p, today)
  const days = diffDays(wd, today)
  const [brag, setBrag] = useState(false)
  const names = me(p)?.name && partner(p)?.name ? `${me(p)!.name} & ${partner(p)!.name}` : ''

  return (
    <div className="page">
      {brag && <BragCard wd={wd} today={today} done={prog.done} total={prog.total} names={names} onClose={() => setBrag(false)} />}
      <div className="home-top">
        <div className="card pad dday-card">
          {hasDate(p) ? (
            <>
              <div className="dday">{dday(wd, today)}</div>
              <div className="sub">{fmtLong(wd)}{p.weddingTime ? ` ${p.weddingTime}` : ''}</div>
              <button className="linkbtn small brag-link" onClick={() => setBrag(true)}>
                자랑 카드 만들기
              </button>
            </>
          ) : (
            <>
              <div className="dday small-d">{p.approxMonth ? `${p.approxMonth.slice(0, 4)}년 ${Number(p.approxMonth.slice(5))}월쯤` : '날짜 미정'}</div>
              <button className="linkbtn" onClick={() => go('wedding-date')}>
                결혼 날짜 고르기
              </button>
            </>
          )}
          <div style={{ marginTop: 18 }}>
            <div className="row small">
              <span className="sub grow">준비 진행률</span>
              <b className="num">
                {prog.done} / {prog.total}
              </b>
            </div>
            <div className="progress" style={{ marginTop: 6 }}>
              <i style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} />
            </div>
          </div>
        </div>
        <div className="card pad grow">
          <div className="card-h">
            <h2>지금 할 일</h2>
            <span className="muted small">{days > 0 ? `결혼식까지 ${days}일` : ''}</span>
            <button className="btn ghost small more" onClick={() => go('checklist')}>
              전체 보기
            </button>
          </div>
          {todo.length ? (
            <div className="list">
              {todo.map((it) => (
                <TodoLine key={it.id} it={it} today={today} />
              ))}
            </div>
          ) : (
            <p className="sub">지금 시기에 할 일을 모두 끝냈어요. 다음 단계는 체크리스트에서 미리 볼 수 있어요.</p>
          )}
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <Upcoming today={today} />
        <PartnerNews />
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <WeekendFairs items={items} today={today} region={p.region ?? null} />
        <StageFaq todo={todo} />
      </div>
    </div>
  )
}

function TodoLine({ it, today }: { it: CheckItem; today: Ymd }): JSX.Element {
  const late = it.due < today
  return (
    <div className="li">
      <StatusDot it={it} />
      <button className="linkbtn grow ellipsis" style={{ color: 'var(--text)', textAlign: 'left' }} onClick={() => go('checklist/' + it.id)}>
        {it.title}
      </button>
      <span className={`tag ${late ? 'accent' : 'amber'}`} title={late ? `권하는 때는 ${fmtShort(it.due)}였어요` : undefined}>{late ? '지금 하면 좋아요' : `${fmtShort(it.due)}까지`}</span>
    </div>
  )
}

interface Ev {
  title?: string
  date?: Ymd
  time?: string
  who?: string
}
interface Exp {
  title?: string
  due?: Ymd
  amount?: number
  paid?: boolean
}

function Upcoming({ today }: { today: Ymd }): JSX.Element {
  const events = useRows<Ev>('events')
  const exps = useRows<Exp>('expenses')
  const until = addDays(today, 45)
  const list = [
    ...events.filter((e) => isYmd(e.date) && e.date >= today && e.date <= until).map((e) => ({ id: e.id, date: e.date!, title: e.title ?? '', sub: e.time ?? '', kind: 'ev' as const })),
    ...exps.filter((x) => isYmd(x.due) && !x.paid && x.due >= addDays(today, -7) && x.due <= until).map((x) => ({ id: x.id, date: x.due!, title: `${x.title ?? '결제'}`, sub: x.amount ? man(x.amount) : '', kind: 'pay' as const }))
  ]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 6)
  return (
    <div className="card pad">
      <div className="card-h">
        <h2>다가오는 결제·일정</h2>
        <button className="btn ghost small more" onClick={() => go('calendar')}>
          달력
        </button>
      </div>
      {list.length ? (
        <div className="list">
          {list.map((x) => (
            <div className="li" key={x.kind + x.id}>
              <span className={`tag ${x.kind === 'pay' ? 'accent' : 'blue'}`}>{x.kind === 'pay' ? '결제' : '일정'}</span>
              <span className="grow ellipsis">{x.title}</span>
              <span className="muted small num">{x.sub}</span>
              <span className="small num" style={{ width: 92, textAlign: 'right' }}>
                {fmtShort(x.date)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="sub">45일 안에 잡힌 일정이나 결제가 없어요. 잔금일·가봉·촬영 날짜를 확정 기록이나 달력에 넣으면 여기에 모여요.</p>
      )}
    </div>
  )
}

const COL_NEWS: Partial<Record<Col, (n: number) => string>> = {
  photos: (n) => `사진 ${n}장을 올렸어요`,
  expenses: (n) => `가계부에 ${n}건을 적었어요`,
  votes: () => '투표를 시작했어요',
  links: (n) => `링크 ${n}개를 저장했어요`,
  records: () => '확정 기록을 고쳤어요',
  events: (n) => `일정 ${n}개를 넣었어요`,
  checklist: (n) => `체크리스트 ${n}개를 고쳤어요`,
  guests: (n) => `하객 ${n}명을 적었어요`,
  albums: (n) => `업체 ${n}곳을 넣거나 고쳤어요`
}

/** 상대 소식: 상대 기기가 최근 7일 동안 만든·고친 것 */
function PartnerNews(): JSX.Element {
  useDbVersion()
  const p = useProfile()
  const name = partnerName(p)
  const since = Date.now() - 7 * 864e5
  const news: { col: Col; n: number; t: number }[] = []
  for (const col of Object.keys(COL_NEWS) as Col[]) {
    let n = 0
    let t = 0
    for (const d of Object.values(db.state.cols[col])) {
      if (d.f._del === true) continue
      const by = col === 'photos' || col === 'links' || col === 'albums' || col === 'guests' || col === 'events' ? createdBy(d) : ''
      const metas = Object.values(d.m).filter((m) => m[1] !== db.dev && m[0] > since)
      if (!metas.length) continue
      if (by && by === db.dev) continue
      n++
      t = Math.max(t, ...metas.map((m) => m[0]))
    }
    if (n) news.push({ col, n, t })
  }
  news.sort((a, b) => b.t - a.t)
  return (
    <div className="card pad">
      <div className="card-h">
        <h2>{name} 소식</h2>
        <button className="btn ghost small more" onClick={() => go('chat')}>
          대화
        </button>
      </div>
      {news.length ? (
        <div className="list">
          {news.slice(0, 5).map((x) => (
            <div className="li" key={x.col}>
              <span className="sync-dot on" />
              <span className="grow">
                {josa(name, "이", "가")} {COL_NEWS[x.col]!(x.n)}
              </span>
              <span className="muted small">{agoShort(x.t)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="sub">상대와 연결하면 상대가 올린 사진, 적은 지출, 시작한 투표가 여기에 보여요.</p>
      )}
    </div>
  )
}

function agoShort(t: number): string {
  const h = Math.round((Date.now() - t) / 36e5)
  if (h < 1) return '방금'
  if (h < 24) return `${h}시간 전`
  return `${Math.round(h / 24)}일 전`
}

/** 지금 준비 단계에 맞는 박람회 종류 (홀 계약 전 → 웨딩, 스드메 전 → 스드메 …) */
export function stageKinds(items: CheckItem[]): FairKind[] {
  const st = (id: string): string => items.find((i) => i.id === id)?.status ?? 'todo'
  const done = (id: string): boolean => st(id) === 'done' || st(id) === 'skip'
  if (!done('venue.contract')) return ['wedding']
  if (!done('sdm.contract')) return ['sdm', 'wedding']
  if (!done('honeymoon.book')) return ['honeymoon']
  return ['appliance', 'honeymoon']
}

function WeekendFairs({ items, today, region }: { items: CheckItem[]; today: Ymd; region: string | null }): JSX.Element {
  const local = useLocal()
  const all = useFairs()
  const [sat, sun] = weekendOf(today)
  const kinds = stageKinds(items)
  let fairs = pickFairs(all, { from: sat, to: sun, kinds, region, limit: 3, place: 'home' })
  if (!fairs.length) fairs = pickFairs(all, { from: today, to: addDays(today, 21), kinds, region, limit: 3, place: 'home' })
  return (
    <div className="card pad">
      <div className="card-h">
        <h2>이번 주말 박람회</h2>
        <span className="muted small">{region ? `${region} 먼저` : ''}</span>
        <button className="btn ghost small more" onClick={() => void setLocal({ homeFairsCollapsed: !local.homeFairsCollapsed })}>
          {local.homeFairsCollapsed ? '펼치기' : '접기'}
        </button>
      </div>
      {!local.homeFairsCollapsed &&
        (fairs.length ? (
          <>
            <FairLines fairs={fairs} place="home" />
            <div style={{ marginTop: 8 }}>
              <button className="linkbtn small" onClick={() => go('fairs')}>
                박람회 일정 전체
              </button>
            </div>
          </>
        ) : (
          <p className="sub">가까운 일정이 아직 없어요. 박람회 일정에서 다른 주말도 볼 수 있어요.</p>
        ))}
      {local.homeFairsCollapsed && <p className="muted small">접어 두었어요. 왼쪽 메뉴의 박람회 일정에서 언제든 볼 수 있어요.</p>}
    </div>
  )
}

function StageFaq({ todo }: { todo: CheckItem[] }): JSX.Element {
  const faq = useFaq()
  const keys = new Set(todo.map((t) => t.faq).filter(Boolean))
  let list: FaqItem[] = []
  if (faq) {
    list = faq.items.filter((i) => i.checklist && keys.has(i.checklist))
    const top = new Set(faq.top)
    list.sort((a, b) => Number(top.has(b.id)) - Number(top.has(a.id)))
    if (list.length < 3) list = [...list, ...faq.items.filter((i) => top.has(i.id) && !list.includes(i))]
  }
  return (
    <div className="card pad">
      <div className="card-h">
        <h2>지금 많이 묻는 것</h2>
        <button className="btn ghost small more" onClick={() => go('faq')}>
          <Icon name="faq" size={15} /> 궁금한 것
        </button>
      </div>
      <FaqList items={list.slice(0, 3)} />
    </div>
  )
}

// ───────── 날짜 미정 대시보드 ─────────

const TALK: { k: string; title: string; ask: string; done: (p: ReturnType<typeof useProfile>) => string | null }[] = [
  { k: 'when', title: '언제쯤이 좋을까', ask: '우리 결혼식은 언제쯤(계절·연도)이 좋을지 이야기해 볼까?', done: (p) => (p.approxMonth ? `${p.approxMonth.slice(0, 4)}년 ${Number(p.approxMonth.slice(5))}월쯤` : null) },
  { k: 'where', title: '어디서 할까', ask: '결혼식은 어느 지역에서 하면 좋을까?', done: (p) => p.region ?? null },
  { k: 'guests', title: '몇 명쯤 부를까', ask: '하객은 대략 몇 명쯤 될까? 양가 합쳐서 생각해 보자', done: (p) => (p.guests ? `${p.guests}명쯤` : null) },
  { k: 'budget', title: '대략 얼마쯤 쓸까', ask: '결혼 준비에 대략 얼마쯤 쓰면 좋을지 이야기해 볼까?', done: (p) => (p.budget ? man(p.budget) : null) },
  { k: 'style', title: '어떤 분위기가 좋을까', ask: '호텔·하우스·야외·작은 결혼식 중에 어떤 분위기가 끌려?', done: () => null }
]

function NoDateHome(): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const faq = useFaq()
  const fairs = useFairs()
  const local = useLocal()
  const [date, setDate] = useState('')
  const [entering, setEntering] = useState(false)
  // 추천 날짜: 대략 정한 달이 있으면 그 달부터, 없으면 8개월 뒤부터 반년 동안 「하객 오기 편한 날」
  const start = p.approxMonth ? `${p.approxMonth}-01` : addMonths(monthStart(today), 8)
  const picks = topPicks(candidates({ start, months: 6, sat: true, sun: true, hol: true, sonOnly: false, max: addMonths(today, 36) }), 'guest').slice(0, 3)
  const [sat, sun] = weekendOf(today)
  const fair = local.homeFairsCollapsed ? [] : pickFairs(fairs, { from: sat, to: sun, kinds: ['wedding'], region: p.region ?? null, limit: 1, place: 'home' })
  const first = faq ? ['A01', 'A02', 'A03', 'A04'].map((id) => faq.items.find((i) => i.id === id)).filter((x): x is NonNullable<typeof x> => !!x) : []
  return (
    <div className="page">
      <div className="card pad nd-hero">
        <div className="grow">
          <h2>결혼 날짜부터 천천히 정해 봐요</h2>
          <p className="sub">날짜가 정해지면 해야 할 일과 일정이 저절로 계산돼요. 아직 몰라도 괜찮아요.{p.approxMonth ? ` 지금은 ${p.approxMonth.slice(0, 4)}년 ${Number(p.approxMonth.slice(5))}월쯤으로 생각하고 있어요.` : ''}</p>
          {picks.length > 0 && (
            <div className="nd-picks">
              <span className="muted small">이런 날은 어때요</span>
              {picks.map((d) => (
                <button key={d} className="chip" onClick={() => go('wedding-date')}>
                  {fmtLong(d)}
                </button>
              ))}
            </div>
          )}
          <div className="row wrap" style={{ gap: 8, marginTop: 14 }}>
            <button className="btn primary" onClick={() => go('wedding-date')}>
              <Icon name="calendar" size={15} /> 결혼 날짜 고르기
            </button>
            {!entering ? (
              <button className="btn" onClick={() => setEntering(true)}>
                이미 정했어요
              </button>
            ) : (
              <>
                <input className="input" type="date" style={{ width: 170 }} value={date} min={today} onChange={(e) => setDate(e.target.value)} />
                <button className="btn" disabled={!isYmd(date)} onClick={() => void setProfile({ weddingDate: date, approxMonth: null })}>
                  저장
                </button>
              </>
            )}
          </div>
        </div>
        <img className="nd-art" src={new URL('../assets/empty-records.png', import.meta.url).href} alt="" />
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card pad">
          <div className="card-h">
            <h2>둘이 가볍게 이야기해 볼 것</h2>
          </div>
          <p className="sub small" style={{ margin: '-6px 0 8px' }}>
            정답도 마감도 없어요. 생각나는 것부터 나눠 보세요.
          </p>
          <div className="list">
            {TALK.map((t) => {
              const d = t.done(p)
              return (
                <div key={t.k} className="li">
                  <span className={`nd-dot${d ? ' on' : ''}`}>{d && <Icon name="check" size={13} />}</span>
                  <span className="grow">
                    {t.title}
                    {d && <span className="muted small"> · {d}</span>}
                  </span>
                  <button
                    className="btn ghost small"
                    onClick={() => {
                      void db.set('chat', newId(), { by: db.dev, kind: 'text', text: t.ask })
                      toast('대화에 꺼내 두었어요')
                    }}
                  >
                    대화에 꺼내기
                  </button>
                </div>
              )
            })}
          </div>
          <button className="linkbtn small" style={{ marginTop: 8 }} onClick={() => go('settings')}>
            정한 것은 설정에 적어 두기
          </button>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card pad">
            <div className="card-h">
              <h2>구경하듯 둘러보기</h2>
              <button className="btn ghost small more" onClick={() => void setLocal({ homeFairsCollapsed: !local.homeFairsCollapsed })}>
                {local.homeFairsCollapsed ? '펼치기' : '접기'}
              </button>
            </div>
            {!local.homeFairsCollapsed && (
              <>
                <p className="sub small" style={{ margin: '-6px 0 4px' }}>
                  웨딩박람회는 보러만 가도 돼요. 홀과 스드메 값이 어느 정도인지 감을 잡기 좋아요.
                </p>
                {fair.length > 0 && <FairLines fairs={fair} place="home" />}
                <button className="linkbtn small" onClick={() => go('fairs')}>
                  박람회 일정 보기
                </button>
              </>
            )}
          </div>
          <div className="card pad">
            <div className="card-h">
              <h2>처음이라면 많이 묻는 것</h2>
            </div>
            <FaqList items={first} />
          </div>
        </div>
      </div>
    </div>
  )
}
