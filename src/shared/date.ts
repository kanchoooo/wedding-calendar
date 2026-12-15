/**
 * 날짜는 문자열 `YYYY-MM-DD` 로만 저장·계산한다 (CLAUDE.md 5절).
 * 계산이 필요하면 「1970-01-01 부터 며칠째」 정수(day number)로 바꿔서 한다.
 * Date 객체는 「오늘이 며칠인가」를 읽을 때 한 번만 쓰고 시간대 영향이 없는 UTC 계산만 한다.
 */

export type Ymd = string

const WD = '일월화수목금토'

export function isYmd(s: unknown): s is Ymd {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = parts(s)
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

export function parts(s: Ymd): [number, number, number] {
  return [Number(s.slice(0, 4)), Number(s.slice(5, 7)), Number(s.slice(8, 10))]
}

export function ymd(y: number, m: number, d: number): Ymd {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
}

/** 1970-01-01 = 0 (Howard Hinnant 의 days_from_civil) */
export function toDayNum(s: Ymd): number {
  let [y, m, d] = parts(s)
  y -= m <= 2 ? 1 : 0
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

export function fromDayNum(n: number): Ymd {
  const z = n + 719468
  const era = Math.floor(z / 146097)
  const doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const m = mp + (mp < 10 ? 3 : -9)
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0)
  return ymd(y, m, d)
}

export function addDays(s: Ymd, n: number): Ymd {
  return fromDayNum(toDayNum(s) + n)
}

/** 달 더하기: 그 달에 없는 날이면 말일로 (사이트 날짜 도구 addM 과 같음) */
export function addMonths(s: Ymd, n: number): Ymd {
  const [y, m, d] = parts(s)
  const idx = y * 12 + (m - 1) + n
  const ny = Math.floor(idx / 12)
  const nm = (idx % 12) + 1
  return ymd(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}

export function diffDays(a: Ymd, b: Ymd): number {
  return toDayNum(a) - toDayNum(b)
}

/** 0 = 일요일 … 6 = 토요일 (1970-01-01 은 목요일) */
export function weekday(s: Ymd): number {
  return (((toDayNum(s) + 4) % 7) + 7) % 7
}

export function weekdayKo(s: Ymd): string {
  return WD[weekday(s)]
}

export function monthStart(s: Ymd): Ymd {
  const [y, m] = parts(s)
  return ymd(y, m, 1)
}

export function monthEnd(s: Ymd): Ymd {
  const [y, m] = parts(s)
  return ymd(y, m, daysInMonth(y, m))
}

/** 오늘 (이 PC 의 현지 날짜) */
export function today(now: Date = new Date()): Ymd {
  return ymd(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** 「2027년 5월 15일(토)」 */
export function fmtLong(s: Ymd): string {
  const [y, m, d] = parts(s)
  return `${y}년 ${m}월 ${d}일(${weekdayKo(s)})`
}

/** 「5월 15일(토)」 */
export function fmtShort(s: Ymd): string {
  const [, m, d] = parts(s)
  return `${m}월 ${d}일(${weekdayKo(s)})`
}

/** 「2027년 5월」 */
export function fmtMonth(s: Ymd): string {
  const [y, m] = parts(s)
  return `${y}년 ${m}월`
}

/** D-day 글자: 「D-120」 「D-day」 「D+3」 */
export function dday(target: Ymd, from: Ymd): string {
  const n = diffDays(target, from)
  return n > 0 ? `D-${n}` : n === 0 ? 'D-day' : `D+${-n}`
}
