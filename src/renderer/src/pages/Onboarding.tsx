import { useState, type JSX } from 'react'
import { addMonths, fmtLong, fmtMonth, isYmd, monthStart } from '@shared/date'
import type { Json } from '@shared/db'
import { db, setLocal, todayYmd } from '@/store/db'
import { getProfile, me, type Person } from '@/store/profile'
import { AREAS, areaLabel, SIDO } from '@/data/regions'
import { parseWon, commas } from '@/common/format'
import { Icon } from '@/common/icons'
import APP_ICON from '@/assets/app-icon.png'
import { go } from '@/app/router'
import { toast } from '@/common/ui'

/** 처음 설정 (기획서 3-1 · 1분) */
export function Onboarding(): JSX.Element {
  const p0 = getProfile()
  const today = todayYmd()
  const [name, setName] = useState(me(p0)?.name ?? '')
  const [role, setRole] = useState<Person['role'] | ''>(me(p0)?.role ?? '')
  const [mode, setMode] = useState<'date' | 'month' | 'none'>(isYmd(p0.weddingDate) ? 'date' : p0.approxMonth ? 'month' : 'date')
  const [date, setDate] = useState(isYmd(p0.weddingDate) ? p0.weddingDate : '')
  const [month, setMonth] = useState(p0.approxMonth ?? addMonths(monthStart(today), 10).slice(0, 7))
  const [region, setRegion] = useState(p0.region ?? '')
  const [area, setArea] = useState(p0.area ?? '')
  const [guests, setGuests] = useState(p0.guests ? String(p0.guests) : '')
  const [budget, setBudget] = useState(p0.budget ? commas(p0.budget / 10000) : '')
  const [done, setDone] = useState<Record<string, boolean>>({})
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const months = Array.from({ length: 30 }, (_, i) => addMonths(monthStart(today), i + 1).slice(0, 7))

  const ready = name.trim() && role && (mode !== 'date' || isYmd(date))

  async function finish(next: 'home' | 'pair' | 'wedding-date'): Promise<void> {
    const patch: Record<string, Json> = {
      [`who.${db.dev}`]: { name: name.trim().slice(0, 20), role: role as string }
    }
    if (mode === 'date' && isYmd(date)) {
      patch.weddingDate = date
      patch.approxMonth = null
    } else if (mode === 'month') {
      patch.weddingDate = null
      patch.approxMonth = month
    }
    if (region) patch.region = region
    if (region && area) patch.area = area
    const g = parseInt(guests.replace(/\D/g, ''), 10)
    if (g > 0) patch.guests = g
    const b = parseWon(budget)
    if (b && b > 0) patch.budget = b * 10000
    const changes: { col: 'profile' | 'checklist'; id: string; patch: Record<string, Json> }[] = [{ col: 'profile', id: 'main', patch }]
    const doneIds: Record<string, string[]> = {
      venue: ['venue.list', 'venue.fair', 'venue.tour', 'venue.compare', 'venue.contract'],
      sdm: ['sdm.studio', 'sdm.dress', 'sdm.makeup', 'sdm.contract'],
      honeymoon: ['honeymoon.plan', 'honeymoon.book'],
      meeting: ['meeting.greet', 'meeting.place', 'meeting.gift', 'meeting.day']
    }
    for (const [k, on] of Object.entries(done)) if (on) for (const id of doneIds[k]) changes.push({ col: 'checklist', id, patch: { status: 'done' } })
    await db.setMany(changes)
    await setLocal({ onboarded: true })
    go(next === 'pair' ? 'settings/pair' : next)
  }

  async function join(): Promise<void> {
    try {
      await window.api.pairJoin(code)
      toast('연결 코드를 넣었어요. 상대 PC 가 켜져 있으면 곧 자료가 들어와요.')
      setJoining(false)
    } catch {
      toast('연결 코드가 맞지 않아요. 상대 화면의 코드를 그대로 붙여 넣어 주세요.')
    }
  }

  return (
    <div className="onb">
      <div className="onb-drag" />
      <div className="onb-card card">
        <div className="onb-head">
          <img className="brand-mark img" src={APP_ICON} alt="" style={{ width: 40, height: 40, borderRadius: 12 }} />
          <div>
            <h1>웨딩캘린더를 시작해요</h1>
            <p className="sub">몇 가지만 정하면 남은 기간에 맞춰 할 일과 일정을 만들어 드려요. 나중에 언제든 바꿀 수 있어요.</p>
          </div>
        </div>

        <section className="onb-sec">
          <h3>나</h3>
          <div className="row" style={{ gap: 12 }}>
            <div className="field grow">
              <label>이름(상대에게 보이는 이름)</label>
              <input className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="예: 지민" autoFocus />
            </div>
            <div className="field">
              <label>나는</label>
              <div className="seg">
                <button className={role === 'groom' ? 'on' : ''} onClick={() => setRole('groom')}>
                  신랑
                </button>
                <button className={role === 'bride' ? 'on' : ''} onClick={() => setRole('bride')}>
                  신부
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="onb-sec">
          <h3>결혼 예정일</h3>
          <div className="chips" style={{ marginBottom: 10 }}>
            <button className={`chip${mode === 'date' ? ' on' : ''}`} onClick={() => setMode('date')}>
              날짜를 정했어요
            </button>
            <button className={`chip${mode === 'month' ? ' on' : ''}`} onClick={() => setMode('month')}>
              대략 이맘때
            </button>
            <button className={`chip${mode === 'none' ? ' on' : ''}`} onClick={() => setMode('none')}>
              아직 몰라요
            </button>
          </div>
          {mode === 'date' && (
            <div className="row">
              <input className="input" style={{ width: 200 }} type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} />
              {isYmd(date) && <span className="sub">{fmtLong(date)}</span>}
            </div>
          )}
          {mode === 'month' && (
            <select className="select" style={{ width: 200 }} value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {fmtMonth(m + '-01')}쯤
                </option>
              ))}
            </select>
          )}
          {mode === 'none' && <p className="hint">처음 설정을 마치면 결혼 날짜 고르기 화면으로 갈게요. 성수기·손없는날·연휴를 보고 후보를 찜할 수 있어요.</p>}
        </section>

        <section className="onb-sec">
          <h3>조금 더 (선택)</h3>
          <div className="grid3">
            <div className="field">
              <label>지역</label>
              <div className="row" style={{ gap: 6 }}>
                <select className="select grow" value={region} onChange={(e) => (setRegion(e.target.value), setArea(''))}>
                  <option value="">고르기</option>
                  {SIDO.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                {AREAS[region as keyof typeof AREAS] && (
                  <select className="select grow" value={area} onChange={(e) => setArea(e.target.value)}>
                    <option value="">{region === '서울' ? '구' : '시·군'}</option>
                    {AREAS[region as keyof typeof AREAS]!.map((a) => (
                      <option key={a} value={a}>
                        {areaLabel(region, a)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="field">
              <label>예상 하객 수</label>
              <input className="input" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="예: 250" />
            </div>
            <div className="field">
              <label>총예산(만 원)</label>
              <input className="input" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="예: 3,000" />
            </div>
          </div>
        </section>

        <section className="onb-sec">
          <h3>이미 한 것</h3>
          <div className="chips">
            {[
              ['meeting', '상견례'],
              ['venue', '웨딩홀 계약'],
              ['sdm', '스드메 계약'],
              ['honeymoon', '신혼여행 예약']
            ].map(([k, label]) => (
              <button key={k} className={`chip${done[k] ? ' on' : ''}`} onClick={() => setDone({ ...done, [k]: !done[k] })}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <div className="onb-foot">
          <button className="linkbtn small" onClick={() => setJoining(!joining)}>
            상대가 먼저 시작했나요? 연결 코드 넣기
          </button>
          <div className="grow" />
          <button className="btn" disabled={!ready} onClick={() => void finish(mode === 'none' ? 'wedding-date' : 'home')}>
            나중에 연결할게요
          </button>
          <button className="btn primary" disabled={!ready} onClick={() => void finish('pair')}>
            상대와 연결하기
          </button>
        </div>
        {joining && (
          <div className="row" style={{ marginTop: 12 }}>
            <input className="input grow" value={code} onChange={(e) => setCode(e.target.value)} placeholder="상대 화면의 연결 코드(WC1-로 시작)를 붙여 넣기" />
            <button className="btn" disabled={!code.trim()} onClick={() => void join()}>
              넣기
            </button>
          </div>
        )}
        {!ready && <p className="hint" style={{ textAlign: 'right', marginTop: 8 }}>이름, 신랑·신부, 결혼 예정일을 정하면 시작할 수 있어요.</p>}
      </div>
    </div>
  )
}
