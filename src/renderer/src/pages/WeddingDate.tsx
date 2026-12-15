import { useMemo, useState, type JSX } from 'react'
import { addDays, addMonths, daysInMonth, diffDays, fmtLong, fmtMonth, monthStart, parts, weekday, weekdayKo, ymd, type Ymd } from '@shared/date'
import { candidates, dayTags, hallMonths, holidayName, isSon, LENS_ORDER, LENSES, lunarOf, lunarRange, prepSteps, season, SEASON_KO, topPicks, type LensKey } from '@shared/kcal'
import { db, todayYmd, useRows } from '@/store/db'
import { me, partner, partnerName, setProfile, useProfile } from '@/store/profile'
import { pickFairs, useFairs } from '@/data/feeds'
import { FairLines } from '@/common/FairBox'
import { Icon } from '@/common/icons'
import { toast } from '@/common/ui'
import { siteUrl } from '@shared/links'

/** 날짜 후보 (dates 모음 · id = 날짜) · vote.<기기> = 'up' | 'down' */
interface Cand {
  date?: Ymd
  [k: `vote.${string}`]: 'up' | 'down' | null | undefined
}

export function WeddingDate(): JSX.Element {
  const today = todayYmd()
  const p = useProfile()
  const fairs = useFairs()
  const cands = useRows<Cand>('dates').filter((c) => c.date)
  const maxY = Math.min(lunarRange()[1], parts(today)[0] + 2)
  const max = ymd(maxY, 12, 31)
  const starts = Array.from({ length: 30 }, (_, i) => addMonths(monthStart(today), i + 1)).filter((m) => m <= max)
  const [start, setStart] = useState(starts[5] ?? starts[0])
  const [len, setLen] = useState(6)
  const [days, setDays] = useState({ sat: true, sun: true, hol: true })
  const [sonOnly, setSonOnly] = useState(false)
  const [lens, setLens] = useState<LensKey>('guest')
  const [sel, setSel] = useState<Ymd | null>(null)

  const list = useMemo(() => candidates({ start, months: len, ...days, sonOnly, max }), [start, len, days, sonOnly, max])
  const picks = useMemo(() => topPicks(list, lens), [list, lens])
  const allPicks = useMemo(() => new Set(LENS_ORDER.flatMap((l) => topPicks(list, l))), [list])
  const set = new Set(list)
  const months: Ymd[] = []
  for (let m = start; m < addMonths(start, len) && m <= max; m = addMonths(m, 1)) months.push(m)
  const candSet = new Set(cands.map((c) => c.date))

  const toggleDay = (k: 'sat' | 'sun' | 'hol'): void => {
    const next = { ...days, [k]: !days[k] }
    if (next.sat || next.sun || next.hol) setDays(next)
  }

  return (
    <div className="page wide wdt">
      <div className="card pad">
        <div className="wdt-form">
          <div className="field">
            <label>언제부터</label>
            <select className="select" value={start} onChange={(e) => setStart(e.target.value)}>
              {starts.map((m) => (
                <option key={m} value={m}>
                  {fmtMonth(m)}부터
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>얼마 동안</label>
            <select className="select" value={len} onChange={(e) => setLen(Number(e.target.value))}>
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  {n}개월
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>요일</label>
            <div className="chips">
              {(
                [
                  ['sat', '토요일'],
                  ['sun', '일요일'],
                  ['hol', '평일 공휴일']
                ] as const
              ).map(([k, n]) => (
                <button key={k} className={`chip${days[k] ? ' on' : ''}`} onClick={() => toggleDay(k)}>
                  {n}
                </button>
              ))}
              <button className={`chip${sonOnly ? ' on' : ''}`} onClick={() => setSonOnly(!sonOnly)}>
                손없는날만
              </button>
            </div>
          </div>
        </div>
        <div className="wdt-legend small">
          <span>
            <i className="s-peak" />
            성수기
          </span>
          <span>
            <i className="s-shoulder" />
            준성수기
          </span>
          <span>
            <i className="s-off" />
            비수기
          </span>
          <span>
            <i className="s-son" />
            손없는날
          </span>
          <span>
            <i className="s-pick" />
            추천 날짜
          </span>
          <span className="muted">
            고를 수 있는 날 <b className="num">{list.length}</b>일
          </span>
        </div>
      </div>

      <section className="wdt-sec">
        <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
          {LENS_ORDER.map((l) => (
            <button key={l} className={`chip${lens === l ? ' on' : ''}`} onClick={() => setLens(l)}>
              {LENSES[l].name}
            </button>
          ))}
        </div>
        <p className="sub small" style={{ margin: '0 0 10px' }}>
          {LENSES[lens].note}
        </p>
        {picks.length ? (
          <div className="wdt-picks">
            {picks.map((t) => (
              <button key={t} className={`wdt-pick card${sel === t ? ' on' : ''}`} onClick={() => setSel(t)}>
                <b>
                  {fmtLong(t)}
                  {candSet.has(t) && <Icon name="heart" size={14} className="heart-on" />}
                </b>
                <Tags t={t} />
                <span className="sub small">{LENSES[lens].why(t)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="card pad sub">조건에 맞는 날짜가 없어요. 요일을 더 고르거나 손없는날만 보기를 꺼 보세요.</div>
        )}
      </section>

      {sel && <Detail t={sel} today={today} inCand={candSet.has(sel)} region={p.region ?? null} fairs={fairs} />}

      <Candidates cands={cands} today={today} onPick={setSel} />

      <section className="wdt-sec">
        <h3 style={{ marginBottom: 6 }}>달력에서 고르기</h3>
        <p className="sub small" style={{ margin: '0 0 10px' }}>
          색이 칠해진 날을 누르면 그 날짜의 준비 일정이 나와요. 빨간 글자는 일요일·공휴일, 초록 점은 손없는날이에요.
        </p>
        <div className="wdt-cals">
          {months.map((m) => (
            <MiniMonth key={m} m={m} set={set} picks={allPicks} sel={sel} cand={candSet} onPick={setSel} />
          ))}
        </div>
      </section>
      <p className="hint">
        손없는날과 설·추석·부처님오신날은 한국천문연구원 음력 자료를 담은 공개 라이브러리(korean-lunar-calendar, MIT)로 계산했어요. 공휴일은 관공서 공휴일 규정(대체공휴일 포함)과 정해진 선거일 기준이고 앞으로 지정될 임시공휴일은 들어 있지 않아요.
        성수기 구분과 준비 시기는 업계에서 흔히 쓰는 관행이며 결과는 참고용이에요. 웨딩엑스포{' '}
        <button className="linkbtn" onClick={() => void window.api.openExternal(siteUrl('/tools/wedding-date', 'date_tool'))}>
          결혼 날짜 고르기
        </button>
        와 같은 계산이에요.
      </p>
    </div>
  )
}

function Tags({ t }: { t: Ymd }): JSX.Element {
  return (
    <span className="wdt-tags">
      {dayTags(t).map((g) => (
        <span key={g.label} className={`wtag ${g.kind}`}>
          {g.label}
        </span>
      ))}
    </span>
  )
}

function MiniMonth({ m, set, picks, sel, cand, onPick }: { m: Ymd; set: Set<Ymd>; picks: Set<Ymd>; sel: Ymd | null; cand: Set<Ymd | undefined>; onPick: (d: Ymd) => void }): JSX.Element {
  const [y, mo] = parts(m)
  const s = season(m)
  const cells: (Ymd | null)[] = [...Array(weekday(m)).fill(null), ...Array.from({ length: daysInMonth(y, mo) }, (_, i) => ymd(y, mo, i + 1))]
  return (
    <div className="wdt-cal card">
      <h4>
        {y}년 {mo}월 <span className={`wtag ${s}`}>{SEASON_KO[s]}</span>
      </h4>
      <div className="wdt-grid">
        {'일월화수목금토'.split('').map((w) => (
          <div key={w} className="h">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={'e' + i} />
          const c = set.has(d)
          const red = holidayName(d) || weekday(d) === 0
          const cls = `wd${c ? ' c ' + s : ''}${red ? ' red' : ''}${picks.has(d) ? ' pick' : ''}${sel === d ? ' sel' : ''}${cand.has(d) ? ' cand' : ''}`
          return c ? (
            <button key={d} className={cls} onClick={() => onPick(d)} title={`${parts(d)[1]}월 ${parts(d)[2]}일 ${weekdayKo(d)} ${holidayName(d)}${isSon(d) ? ' 손없는날' : ''}`}>
              {parts(d)[2]}
              {isSon(d) && <i className="s" />}
            </button>
          ) : (
            <div key={d} className={cls}>
              {parts(d)[2]}
              {isSon(d) && (weekday(d) === 0 || weekday(d) === 6) && <i className="s" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Detail({ t, today, inCand, region, fairs }: { t: Ymd; today: Ymd; inCand: boolean; region: string | null; fairs: ReturnType<typeof useFairs> }): JSX.Element {
  const l = lunarOf(t)
  const { steps, hallStart, fairFrom, late } = prepSteps(t, today)
  let nowDone = false
  const left = diffDays(t, today)
  // 단계별 박람회 (사이트 날짜 도구와 같은 자리)
  const near = pickFairs(fairs, { from: today, to: addDays(today, 16), kinds: ['wedding'], region, limit: 3, place: 'date_tool' })
  const hallFairs = late || today >= fairFrom ? pickFairs(fairs, { from: today > fairFrom ? today : fairFrom, to: hallStart < today ? addDays(today, 60) : hallStart, kinds: ['wedding'], region, limit: 3, place: 'date_tool' }) : []
  const sdm = today >= addMonths(t, -10) && today < t ? pickFairs(fairs, { from: today, to: addDays(today, 45), kinds: ['sdm'], region, limit: 3, long: true, place: 'date_tool' }) : []
  const honey = today >= addMonths(t, -7) && today < t ? pickFairs(fairs, { from: today, to: addDays(today, 45), kinds: ['honeymoon'], region, limit: 3, long: true, place: 'date_tool' }) : []
  return (
    <section className="wdt-detail card pad">
      <div className="row wrap">
        <div className="grow">
          <h3 style={{ fontSize: 20 }}>{fmtLong(t)}</h3>
          <p className="sub" style={{ margin: '4px 0 8px' }}>
            {[SEASON_KO[season(t)], l ? `음력 ${l.leap ? '윤' : ''}${l.m}월 ${l.d}일` : '', isSon(t) ? '손없는날' : '', holidayName(t), `예식까지 ${left}일`, `홀투어 ${hallMonths(t)}개월 전`].filter(Boolean).join(' · ')}
          </p>
          <Tags t={t} />
        </div>
        <button className={`btn${inCand ? '' : ' primary'}`} onClick={() => void (inCand ? db.remove('dates', t) : db.set('dates', t, { date: t, _del: false }))}>
          <Icon name="heart" size={15} /> {inCand ? '후보에서 빼기' : '후보에 넣기'}
        </button>
      </div>
      <ul className="wdt-steps">
        {steps.map((s) => {
          let cls = s.key ? 'key' : ''
          if (s.late) cls += ' late'
          let st = ''
          if (s.end < today) {
            cls += ' past'
            st = '지났어요'
          } else if (!nowDone) {
            nowDone = true
            cls += ' now'
            st = '지금 할 일'
          }
          return (
            <li key={s.title} className={cls}>
              <div className="when num">
                {s.when}
                {st && <em className={`st${cls.includes('now') ? ' now' : ''}`}>{st}</em>}
              </div>
              <div>
                {s.title}
                {s.sub && <small>{s.sub}</small>}
              </div>
            </li>
          )
        })}
      </ul>
      {late && <p className="ck-tip" style={{ background: 'var(--red-soft)', color: '#9b2f1f' }}>권장 시기보다 늦었어요. 남은 날짜 위주로 빠르게 비교해야 해요. 가까운 박람회에서 여러 홀 조건을 한 번에 들어 보세요.</p>}
      {today < fairFrom && near.length > 0 && (
        <>
          <h4 className="ck-h">미리 둘러볼 수 있는 가까운 웨딩박람회</h4>
          <p className="sub small" style={{ margin: '0 0 4px' }}>홀 투어 전에 한 번 다녀오면 홀·스드메 값의 기준이 빨리 잡혀요. 계약은 권장 시기에 해도 늦지 않아요.</p>
          <FairLines fairs={near} place="date_tool" />
        </>
      )}
      {hallFairs.length > 0 && (
        <>
          <h4 className="ck-h">홀 상담을 받아 볼 수 있는 웨딩박람회</h4>
          <FairLines fairs={hallFairs} place="date_tool" />
        </>
      )}
      {sdm.length > 0 && (
        <>
          <h4 className="ck-h">스드메 상담을 받아 볼 수 있는 곳</h4>
          <FairLines fairs={sdm} place="date_tool" />
        </>
      )}
      {honey.length > 0 && (
        <>
          <h4 className="ck-h">신혼여행 박람회</h4>
          <FairLines fairs={honey} place="date_tool" />
        </>
      )}
      {today < fairFrom && <p className="hint">박람회 가기 좋은 때는 {fmtMonth(fairFrom)}부터예요. 그때 열리는 일정은 박람회 일정 화면에서 볼 수 있어요.</p>}
      <p className="hint">준비 시기는 일반적인 준비 관행 기준이에요. 지역·웨딩홀마다 다르니 상담 때 꼭 확인하세요.</p>
    </section>
  )
}

function Candidates({ cands, today, onPick }: { cands: (Cand & { id: string })[]; today: Ymd; onPick: (d: Ymd) => void }): JSX.Element | null {
  const p = useProfile()
  if (!cands.length) return null
  const myName = me(p)?.name || '나'
  const pt = partner(p)
  const ptDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  const sorted = [...cands].sort((a, b) => (a.date! < b.date! ? -1 : 1))
  const vote = (c: Cand & { id: string }, v: 'up' | 'down'): void => void db.set('dates', c.id, { [`vote.${db.dev}`]: c[`vote.${db.dev}`] === v ? null : v })
  const mark = (v: string | null | undefined): string => (v === 'up' ? '좋아요' : v === 'down' ? '글쎄요' : '아직')
  return (
    <section className="wdt-sec">
      <h3 style={{ marginBottom: 10 }}>찜한 후보 {cands.length}개</h3>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>날짜</th>
              <th>시기</th>
              <th>홀투어 시작</th>
              <th>{myName}</th>
              <th>{pt?.name || partnerName(p)}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const t = c.date!
              const { hallStart } = prepSteps(t, today)
              return (
                <tr key={c.id}>
                  <td>
                    <button className="linkbtn" onClick={() => onPick(t)}>
                      {fmtLong(t)}
                    </button>
                    <div>
                      <Tags t={t} />
                    </div>
                  </td>
                  <td>{SEASON_KO[season(t)]}</td>
                  <td className="num">{fmtMonth(hallStart)}까지</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className={`chip${c[`vote.${db.dev}`] === 'up' ? ' on' : ''}`} onClick={() => vote(c, 'up')}>
                        좋아요
                      </button>
                      <button className={`chip${c[`vote.${db.dev}`] === 'down' ? ' on' : ''}`} onClick={() => vote(c, 'down')}>
                        글쎄요
                      </button>
                    </div>
                  </td>
                  <td className="sub">{ptDev ? mark(c[`vote.${ptDev}`]) : '연결 전'}</td>
                  <td className="r">
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      <button
                        className="btn small primary"
                        onClick={() => {
                          void setProfile({ weddingDate: t, approxMonth: null })
                          toast(`${fmtLong(t)}로 정했어요. 체크리스트와 달력을 이 날짜에 맞춰 다시 계산했어요.`)
                        }}
                      >
                        이 날로 정하기
                      </button>
                      <button className="btn small ghost icon" onClick={() => void db.remove('dates', c.id)} aria-label="빼기">
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
