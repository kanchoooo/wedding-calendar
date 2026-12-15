/** 금액은 원 단위 정수. 「1,234,000원」 · 큰 금액은 「1,234만 원」 · 「1억 2,340만 원」 */
export function won(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  return `${Math.round(n).toLocaleString('ko-KR')}원`
}

export function man(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  const v = Math.round(n)
  const neg = v < 0 ? '-' : ''
  const a = Math.abs(v)
  if (a < 10000) return `${neg}${a.toLocaleString('ko-KR')}원`
  const eok = Math.floor(a / 1e8)
  const m = Math.round((a % 1e8) / 1e4)
  if (eok && m) return `${neg}${eok}억 ${m.toLocaleString('ko-KR')}만 원`
  if (eok) return `${neg}${eok}억 원`
  return `${neg}${m.toLocaleString('ko-KR')}만 원`
}

/** 입력칸의 「1,234,000」 「123만」 「1.5억」 → 정수 (못 읽으면 null) */
export function parseWon(s: string): number | null {
  const t = String(s).replace(/[\s,원]/g, '')
  if (!t) return null
  const m = /^(-?\d+(?:\.\d+)?)(억|만|천)?$/.exec(t)
  if (!m) return null
  const mul = m[2] === '억' ? 1e8 : m[2] === '만' ? 1e4 : m[2] === '천' ? 1e3 : 1
  return Math.round(Number(m[1]) * mul)
}

export function commas(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? '' : Math.round(n).toLocaleString('ko-KR')
}

/** 받침에 맞는 조사: josa('지민', '이', '가') → '지민이' */
export function josa(word: string, withBatchim: string, without: string): string {
  const last = word.charCodeAt(word.length - 1)
  if (last < 0xac00 || last > 0xd7a3) return word + without
  return word + ((last - 0xac00) % 28 ? withBatchim : without)
}

/** 「12월 15일 오후 3:20」 */
export function stampKo(t: number): string {
  const d = new Date(t)
  const h = d.getHours()
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 「으로/로」: 받침이 없거나 ㄹ 받침이면 「로」 */
export function euro(word: string): string {
  const last = word.charCodeAt(word.length - 1)
  if (last < 0xac00 || last > 0xd7a3) return word + '로'
  const b = (last - 0xac00) % 28
  return word + (b === 0 || b === 8 ? '로' : '으로')
}
