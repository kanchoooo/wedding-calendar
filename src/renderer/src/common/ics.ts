import { addDays, type Ymd } from '@shared/date'

/** 구글·애플 달력용 .ics (RFC 5545) · 날짜만 있으면 하루 종일, 시간이 있으면 그 시각(서울) */
export interface IcsEvent {
  uid: string
  title: string
  date: Ymd
  time?: string | null
  minutes?: number
  memo?: string | null
}

const esc = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const d8 = (s: Ymd): string => s.replace(/-/g, '')

/** 「11:00」「오후 1시」「13:30」 → [시, 분] */
export function parseTime(t: string | null | undefined): [number, number] | null {
  if (!t) return null
  const m = /(오전|오후)?\s*(\d{1,2})(?:[:시]\s*(\d{1,2})?)?/.exec(t)
  if (!m) return null
  let h = Number(m[2])
  const min = Number(m[3] ?? 0)
  if (m[1] === '오후' && h < 12) h += 12
  if (m[1] === '오전' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return [h, min]
}

/** 75 바이트마다 줄 접기 */
function fold(line: string): string {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length
    if (bytes + b > 73) {
      out.push(cur)
      cur = ' '
      bytes = 1
    }
    cur += ch
    bytes += b
  }
  out.push(cur)
  return out.join('\r\n')
}

export function toIcs(events: IcsEvent[], calName = '웨딩캘린더'): string {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//wedding-calendar//KO', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calName)}`, 'X-WR-TIMEZONE:Asia/Seoul']
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@wedding-calendar`, `DTSTAMP:${now}`)
    const tm = parseTime(e.time)
    if (tm) {
      const [h, m] = tm
      const start = `${d8(e.date)}T${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`
      const endMin = h * 60 + m + (e.minutes ?? 60)
      const endDay = endMin >= 1440 ? addDays(e.date, 1) : e.date
      const em = endMin % 1440
      lines.push(`DTSTART;TZID=Asia/Seoul:${start}`, `DTEND;TZID=Asia/Seoul:${d8(endDay)}T${String(Math.floor(em / 60)).padStart(2, '0')}${String(em % 60).padStart(2, '0')}00`)
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(e.date, 1))}`)
    }
    lines.push(fold(`SUMMARY:${esc(e.title)}`))
    if (e.memo) lines.push(fold(`DESCRIPTION:${esc(e.memo)}`))
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

/** 휴대폰 카메라로 찍으면 「캘린더에 추가」가 뜨는 QR 글 (VEVENT 하나) */
export function veventText(e: IcsEvent): string {
  const lines = ['BEGIN:VEVENT', `SUMMARY:${esc(e.title).slice(0, 120)}`]
  const tm = parseTime(e.time)
  if (tm) {
    const [h, m] = tm
    const start = `${d8(e.date)}T${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`
    const endMin = h * 60 + m + (e.minutes ?? 60)
    const endDay = endMin >= 1440 ? addDays(e.date, 1) : e.date
    const em = endMin % 1440
    lines.push(`DTSTART:${start}`, `DTEND:${d8(endDay)}T${String(Math.floor(em / 60)).padStart(2, '0')}${String(em % 60).padStart(2, '0')}00`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(e.date, 1))}`)
  }
  if (e.memo) lines.push(`LOCATION:${esc(e.memo).slice(0, 120)}`)
  lines.push('END:VEVENT')
  return lines.join('\n')
}
