/**
 * 한글 검색: 띄어쓰기 무시 · 초성(ㅊㅊㅈ → 청첩장) · 비슷한 말(스드메 = 스튜디오 드레스 메이크업, 홀 = 예식장)
 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const IS_CHO = /^[ㄱ-ㅎ]+$/

export function norm(s: string): string {
  return s.toLowerCase().replace(/[\s·.,?!()「」『』"'~\-_/]+/g, '')
}

export function choseong(s: string): string {
  let out = ''
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00
    if (c >= 0 && c < 11172) out += CHO[Math.floor(c / 588)]
    else if (/[ㄱ-ㅎ]/.test(ch)) out += ch
  }
  return out
}

/** 초성 검색어가 어느 낱말의 첫머리부터 맞나 (「ㅊㅊㅈ」 → 「청첩장 돌리기」 o, 「지출 최종 정산」 x) */
export function choStart(text: string, q: string): boolean {
  const words = text.split(/[\s·,()]+/).filter(Boolean)
  const all = words.map(choseong)
  for (let i = 0; i < all.length; i++) if (all.slice(i).join('').startsWith(q)) return true
  return false
}

/** 서로 바꿔 찾는 말 (한 줄 = 한 묶음) */
const SYN: string[][] = [
  ['스드메', '스튜디오', '드레스', '메이크업'],
  ['웨딩홀', '예식장', '홀', '식장'],
  ['혼수', '가전', '가구'],
  ['축의금', '축하금', '부조', '축의'],
  ['상견례', '양가인사'],
  ['신혼여행', '허니문'],
  ['청첩장', '모바일청첩장', '청첩'],
  ['예단', '예물', '함', '폐백', '이바지'],
  ['혼인신고', '혼인'],
  ['보증인원', '최소인원', '보증'],
  ['위약금', '환불', '해지', '취소'],
  ['식대', '밥값', '뷔페', '식사'],
  ['대관료', '대관'],
  ['박람회', '웨딩페어', '페어'],
  ['한복', '혼주한복'],
  ['예복', '정장', '턱시도'],
  ['신혼집', '전세', '집'],
  ['답례품', '답례']
]
const SYN_MAP = new Map<string, string[]>()
for (const g of SYN) for (const w of g) SYN_MAP.set(w, g)

/** 검색어를 비슷한 말까지 넓힌 목록 (첫 번째 = 원래 말) */
export function expand(q: string): string[] {
  const n = norm(q)
  const out = [n]
  for (const [w, g] of SYN_MAP) if (n === w || (n.length >= 2 && w === n)) for (const x of g) if (!out.includes(x)) out.push(x)
  return out
}

export interface Hay {
  /** 가장 중요한 글 (제목·질문) */
  title: string
  /** 덜 중요한 글 (열쇠말·답·메모) */
  body?: string
  keys?: string[]
}

/** 점수: 0 이면 안 맞음. 제목 > 열쇠말 > 본문, 원래 말 > 비슷한 말 */
export function score(query: string, h: Hay): number {
  const q = query.trim()
  if (!q) return 0
  const words = q.split(/\s+/).filter(Boolean)
  let total = 0
  const T = norm(h.title)
  const K = norm((h.keys ?? []).join(' '))
  const B = norm(h.body ?? '')
  // 띄어쓴 말은 모두 맞아야 한다 (각 말은 비슷한 말 중 하나만 맞으면 됨)
  for (const w of words) {
    if (IS_CHO.test(w)) {
      if (choStart(h.title, w)) total += 8
      else if ((h.keys ?? []).some((k) => choStart(k, w))) total += 4
      else return 0
      continue
    }
    let best = 0
    expand(w).forEach((x, i) => {
      const f = i === 0 ? 1 : 0.6
      if (T.includes(x)) best = Math.max(best, 10 * f + (T.startsWith(x) ? 2 : 0))
      else if (K.includes(x)) best = Math.max(best, 6 * f)
      else if (B.includes(x)) best = Math.max(best, 2 * f)
    })
    if (!best) return 0
    total += best
  }
  // 붙여 쓴 전체 검색어가 제목에 그대로 있으면 더
  if (words.length > 1 && T.includes(norm(q))) total += 6
  return total
}

export function search<T>(query: string, items: T[], hay: (t: T) => Hay, limit = 50): T[] {
  if (!query.trim()) return []
  return items
    .map((t) => ({ t, s: score(query, hay(t)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.t)
}
