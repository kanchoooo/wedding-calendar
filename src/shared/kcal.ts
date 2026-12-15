/**
 * 한국 음력·공휴일·손없는날 · 결혼 날짜 고르기 계산
 *
 * 웨딩엑스포 사이트에서 복사해 옮긴 것 (사이트 폴더는 읽기만, 2026-12-15 기준):
 *  - 음력: wedding-automation/automation/data/lunar_kr.json (korean-lunar-calendar 0.4.0, MIT, 한국천문연구원 기준) → ./data/lunar_kr.json
 *  - 공휴일 규칙: automation/_kr_calendar.py holidays()
 *  - 시기·손없는날·명절·연휴·추천 렌즈·홀투어 개월·준비 단계: automation/_tool_pages.py DATE_JS
 * test/kcal.test.ts 가 사이트 코드와 같은 날짜에 같은 결과가 나오는지 대조한다.
 * 사이트 쪽이 바뀌면(공휴일 추가 등) 관제 관리자가 알려 주고 이 파일과 lunar_kr.json 을 다시 맞춘다.
 */
import LUNAR from './data/lunar_kr.json'
import { addDays, addMonths, diffDays, monthEnd, parts, weekday, ymd, type Ymd } from './date'

// ───────── 음력 ─────────
type Seg = [Ymd, number, number, number, number] // 시작 양력, 음력 연, 월, 윤달(1), 시작 음력 일
const SEGS = LUNAR.segments as Seg[]

export interface Lunar {
  y: number
  m: number
  d: number
  leap: boolean
}

/** 양력 → 음력. 표 밖(2026-01-01 전, 2035-12-29 뒤)이면 null */
export function lunarOf(s: Ymd): Lunar | null {
  let k = -1
  for (let i = 0; i < SEGS.length; i++) {
    if (SEGS[i][0] <= s) k = i
    else break
  }
  if (k < 0 || k === SEGS.length - 1) return null
  const [a, y, m, lp, d0] = SEGS[k]
  return { y, m, d: d0 + diffDays(s, a), leap: !!lp }
}

/** 음력(평달) → 양력 */
export function solarOf(y: number, m: number, d: number): Ymd | null {
  for (const [a, sy, sm, lp, d0] of SEGS) if (sy === y && sm === m && !lp) return addDays(a, d - d0)
  return null
}

/** 손없는날: 음력 날짜 끝자리가 9·0 */
export function isSon(s: Ymd): boolean {
  const l = lunarOf(s)
  return !!l && (l.d % 10 === 9 || l.d % 10 === 0)
}

export function lunarRange(): [number, number] {
  return [parts(SEGS[0][0])[0], parts(SEGS[SEGS.length - 1][0])[0] - 1]
}

// ───────── 공휴일 (_kr_calendar.holidays 옮김) ─────────
const ELECTIONS: Record<Ymd, string> = { '2026-06-03': '지방선거일', '2028-04-12': '국회의원 선거일', '2030-06-05': '지방선거일' }
const SUB_OK = new Set(['삼일절', '어린이날', '광복절', '개천절', '한글날', '성탄절', '부처님오신날', '노동절', '제헌절'])
const holCache = new Map<number, Map<Ymd, string>>()

/** 그 해 공휴일 {날짜: 이름} (토·일에 걸린 공휴일도 이름은 남김 · 대체공휴일 포함) */
export function holidays(year: number): Map<Ymd, string> {
  const hit = holCache.get(year)
  if (hit) return hit
  const names = new Map<Ymd, string[]>()
  const add = (d: Ymd, n: string): void => {
    const l = names.get(d) ?? []
    l.push(n)
    names.set(d, l)
  }
  const fixed: [number, number, string][] = [
    [1, 1, '신정'],
    [3, 1, '삼일절'],
    [5, 5, '어린이날'],
    [6, 6, '현충일'],
    [8, 15, '광복절'],
    [10, 3, '개천절'],
    [10, 9, '한글날'],
    [12, 25, '성탄절']
  ]
  if (year >= 2026) fixed.push([5, 1, '노동절'], [7, 17, '제헌절'])
  // 파이썬 dict 순서와 같게(같은 날 이름 잇는 순서): 신정·삼일절·어린이날·현충일·광복절·개천절·한글날·성탄절·노동절·제헌절
  for (const [m, d, n] of fixed) add(ymd(year, m, d), n)
  for (const [d, n] of Object.entries(ELECTIONS)) if (parts(d)[0] === year) add(d, n)
  const b = solarOf(year, 4, 8)
  if (b) add(b, '부처님오신날')
  const blocks: [Ymd[], string][] = []
  for (const [base, name] of [
    [solarOf(year, 1, 1), '설날'],
    [solarOf(year, 8, 15), '추석']
  ] as [Ymd | null, string][]) {
    if (!base) continue
    const blk = [addDays(base, -1), base, addDays(base, 1)]
    for (const d of blk) add(d, d === base ? name : `${name} 연휴`)
    blocks.push([blk, name])
  }
  const occupied = new Set(names.keys())
  const isWeekend = (d: Ymd): boolean => {
    const w = weekday(d)
    return w === 0 || w === 6
  }
  const nextFree = (d: Ymd): Ymd => {
    let x = addDays(d, 1)
    while (isWeekend(x) || occupied.has(x)) x = addDays(x, 1)
    return x
  }
  const subs: [Ymd, string][] = []
  const inBlock = new Set<Ymd>()
  for (const [blk, name] of blocks) {
    for (const d of blk) inBlock.add(d)
    const n = blk.filter((d) => weekday(d) === 0 || names.get(d)!.length > 1).length
    let last = blk[blk.length - 1]
    for (let i = 0; i < n; i++) {
      const x = nextFree(last)
      subs.push([x, `대체공휴일(${name})`])
      occupied.add(x)
      last = x
    }
  }
  for (const d of [...names.keys()].sort()) {
    if (inBlock.has(d)) continue
    const ok = names.get(d)!.filter((n) => SUB_OK.has(n))
    if (!ok.length) continue
    if (isWeekend(d) || names.get(d)!.length > 1) {
      const x = nextFree(d)
      subs.push([x, `대체공휴일(${ok[0]})`])
      occupied.add(x)
    }
  }
  const out = new Map<Ymd, string>()
  for (const [d, ns] of names) out.set(d, ns.join('·'))
  for (const [d, n] of subs) out.set(d, n)
  holCache.set(year, out)
  return out
}

export function holidayName(s: Ymd): string {
  return holidays(parts(s)[0]).get(s) ?? ''
}

// ───────── 날짜 도구 규칙 (DATE_JS 옮김) ─────────
export type Season = 'peak' | 'shoulder' | 'off'
const PEAK = [4, 5, 9, 10, 11]
const SH = [3, 6]
export const SEASON_KO: Record<Season, string> = { peak: '성수기', shoulder: '준성수기', off: '비수기' }

export function seasonOfMonth(m: number): Season {
  return PEAK.includes(m) ? 'peak' : SH.includes(m) ? 'shoulder' : 'off'
}
export function season(s: Ymd): Season {
  return seasonOfMonth(parts(s)[1])
}

/** 명절(설·추석) 연휴와 그 앞뒤 하루: 하객 이동이 어려운 날 */
export function isMyeong(s: Ymd): boolean {
  for (let i = -1; i <= 1; i++) {
    const n = holidayName(addDays(s, -i))
    if (/설날|추석/.test(n)) return true
  }
  return false
}

/** 연휴 주말: 금·월이 공휴일인 토·일 */
export function longWeekend(s: Ymd): boolean {
  const w = weekday(s)
  if (w === 6) return !!holidayName(addDays(s, -1)) || !!holidayName(addDays(s, 2))
  if (w === 0) return !!holidayName(addDays(s, 1)) || !!holidayName(addDays(s, -2))
  return false
}

const md2 = (s: Ymd): number => parts(s)[1] * 100 + parts(s)[2]
/** 여름 휴가철(7/20~8/20) */
export const isVacation = (s: Ymd): boolean => md2(s) >= 720 && md2(s) <= 820
/** 한겨울(12/20~2/10) */
export const isCold = (s: Ymd): boolean => md2(s) >= 1220 || md2(s) <= 210

/** 그 날짜 예식이면 늦어도 몇 개월 전에 웨딩홀 투어를 시작할지 */
export function hallMonths(s: Ymd): number {
  const se = season(s)
  const w = weekday(s)
  const h = !!holidayName(s) && w > 0 && w < 6
  if (se === 'peak' && (w === 6 || h)) return 12
  if (se === 'peak' || (se === 'shoulder' && w === 6)) return 10
  return 8
}

export interface PickOptions {
  start: Ymd
  months: number
  sat: boolean
  sun: boolean
  hol: boolean
  sonOnly: boolean
  /** 고를 수 있는 마지막 날 */
  max: Ymd
}

export function candidates(o: PickOptions): Ymd[] {
  const out: Ymd[] = []
  const end = addMonths(o.start, o.months)
  for (let t = o.start; t < end && t <= o.max; t = addDays(t, 1)) {
    const w = weekday(t)
    const h = holidayName(t)
    const ok = (w === 6 && o.sat) || (w === 0 && o.sun) || (w > 0 && w < 6 && !!h && o.hol)
    if (!ok) continue
    if (o.sonOnly && !isSon(t)) continue
    out.push(t)
  }
  return out
}

export type LensKey = 'guest' | 'weather' | 'cost'

export interface Lens {
  name: string
  note: string
  score: (t: Ymd) => number
  why: (t: Ymd) => string
}

const MONTH_WHY: Record<number, string> = { 5: '5월은 맑고 선선한 날이 많은 달', 10: '10월은 맑고 선선한 날이 많은 달', 4: '4월은 봄꽃 시즌', 9: '9월은 가을 시작', 11: '11월은 늦가을', 6: '6월은 장마 전 초여름', 3: '3월은 봄 초입' }

export const LENSES: Record<LensKey, Lens> = {
  cost: {
    name: '비용 아끼는 날',
    note: '비수기·준성수기와 일요일은 대관료·식대 할인 조건을 내거는 곳이 많아 비교해 볼 만해요.',
    score: (t) => {
      const s = season(t)
      return (s === 'off' ? 3 : s === 'shoulder' ? 1.6 : 0) + (weekday(t) === 0 ? 1 : 0) - (isMyeong(t) ? 4 : 0)
    },
    why: (t) => {
      const r = [SEASON_KO[season(t)]]
      if (weekday(t) === 0) r.push('일요일')
      return r.join(' · ') + '라 할인 조건 비교에 유리'
    }
  },
  weather: {
    name: '날씨 좋은 날',
    note: '봄(4·5월)과 가을(9·10월)은 야외 촬영과 하객 이동이 편해 가장 인기 있어요. 대신 빨리 마감돼요.',
    score: (t) => {
      const m = parts(t)[1]
      const W: Record<number, number> = { 5: 3, 10: 3, 4: 2.6, 9: 2.4, 11: 1.6, 6: 1.5, 3: 1.1 }
      return (W[m] ?? 0) + (weekday(t) === 6 ? 0.5 : 0) - (isMyeong(t) ? 4 : 0) - (m === 6 && parts(t)[2] > 20 ? 0.6 : 0)
    },
    why: (t) => MONTH_WHY[parts(t)[1]] ?? SEASON_KO[season(t)]
  },
  guest: {
    name: '하객 오기 편한 날',
    note: '토요일이 가장 많이 고르는 요일이에요. 명절 연휴, 사흘 연휴 주말, 여름 휴가철, 한겨울은 귀성·여행·날씨로 하객이 줄 수 있어 낮췄어요.',
    score: (t) => {
      const w = weekday(t)
      return (w === 6 ? 2 : w === 0 ? 1 : 0.5) - (isMyeong(t) ? 5 : 0) - (longWeekend(t) ? 1 : 0) - (isVacation(t) ? 1.2 : 0) - (isCold(t) ? 0.6 : 0)
    },
    why: (t) => {
      const w = weekday(t)
      const r = [w === 6 ? '토요일' : w === 0 ? '일요일' : '공휴일']
      r.push(longWeekend(t) ? '연휴 주말이라 일정 확인 필요' : '연휴와 겹치지 않음')
      if (isVacation(t)) r.push('여름 휴가철')
      return r.join(' · ')
    }
  }
}

export const LENS_ORDER: LensKey[] = ['guest', 'weather', 'cost']

/** 렌즈별 추천 5개 (한 달에 2개까지) */
export function topPicks(list: Ymd[], lens: LensKey): Ymd[] {
  const L = LENSES[lens]
  const arr = list.map((t) => ({ t, s: L.score(t) + (isSon(t) ? 0.15 : 0) })).filter((x) => x.s > -1)
  arr.sort((a, b) => b.s - a.s || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0))
  const per = new Map<string, number>()
  const out: Ymd[] = []
  for (const x of arr) {
    if (out.length >= 5) break
    const k = x.t.slice(0, 7)
    if ((per.get(k) ?? 0) >= 2) continue
    per.set(k, (per.get(k) ?? 0) + 1)
    out.push(x.t)
  }
  return out
}

export interface DayTag {
  label: string
  kind: 'peak' | 'shoulder' | 'off' | 'son' | 'hol' | 'warn'
}

export function dayTags(t: Ymd): DayTag[] {
  const s = season(t)
  const r: DayTag[] = [{ label: SEASON_KO[s], kind: s }]
  if (isSon(t)) r.push({ label: '손없는날', kind: 'son' })
  const h = holidayName(t)
  if (h) r.push({ label: h, kind: 'hol' })
  if (isMyeong(t)) r.push({ label: '명절 연휴', kind: 'warn' })
  else if (longWeekend(t)) r.push({ label: '연휴 주말', kind: 'warn' })
  return r
}

export interface PrepStep {
  /** 「2026년 3월 ~ 2026년 5월」 같은 글 */
  when: string
  title: string
  sub: string
  /** 이 단계가 끝나는 날 (지났는지 판단) */
  end: Ymd
  key: boolean
  late: boolean
}

const ym = (s: Ymd): string => `${parts(s)[0]}년 ${parts(s)[1]}월`
const md = (s: Ymd): string => `${parts(s)[1]}월 ${parts(s)[2]}일`

/** 날짜를 고르면 보이는 준비 일정 (DATE_JS detail 옮김) */
export function prepSteps(t: Ymd, today: Ymd): { steps: PrepStep[]; hallStart: Ymd; fairFrom: Ymd; late: boolean } {
  const H = hallMonths(t)
  const hall = addMonths(t, -H)
  const fairA = addMonths(t, -(H + 2))
  const contract = addMonths(t, -(H - 1))
  const late = today > hall
  const steps: PrepStep[] = [
    { when: `${ym(fairA)} ~ ${ym(hall)}`, title: '웨딩박람회 다녀오기', sub: '홀 상담과 계약 혜택을 한 번에 비교하는 시기예요', end: monthEnd(hall), key: true, late: false },
    {
      when: `늦어도 ${ym(hall)}`,
      title: '웨딩홀 투어 시작',
      sub: H === 12 ? '성수기 토요일·공휴일은 1년 전쯤 인기 시간대가 차기 시작해요' : H === 10 ? '성수기 일요일·준성수기 토요일은 10개월 전쯤이 무난해요' : '비수기는 8개월 전쯤 시작해도 고를 곳이 남아 있는 편이에요',
      end: monthEnd(hall),
      key: true,
      late
    },
    { when: `${ym(contract)}까지`, title: '웨딩홀 계약', sub: '투어 뒤 한 달 안에 정하면 원하는 시간대를 잡기 쉬워요', end: monthEnd(contract), key: false, late: false },
    { when: `${ym(addMonths(t, -9))} ~ ${ym(addMonths(t, -7))}`, title: '스드메(스튜디오·드레스·메이크업) 계약', sub: '', end: monthEnd(addMonths(t, -7)), key: false, late: false },
    { when: `${ym(addMonths(t, -6))} ~ ${ym(addMonths(t, -4))}`, title: '촬영·드레스 고르기·신혼여행 예약', sub: '', end: monthEnd(addMonths(t, -4)), key: false, late: false },
    { when: `${ym(addMonths(t, -3))} ~ ${ym(addMonths(t, -2))}`, title: '청첩장 주문, 예복·한복 맞춤', sub: '', end: monthEnd(addMonths(t, -2)), key: false, late: false },
    { when: `${md(addDays(t, -42))} ~ ${md(addDays(t, -21))}`, title: '청첩장 돌리기', sub: '종이 청첩장은 4~6주 전, 모바일 청첩장은 3~4주 전이 흔해요', end: addDays(t, -21), key: false, late: false }
  ]
  return { steps, hallStart: hall, fairFrom: fairA, late }
}
