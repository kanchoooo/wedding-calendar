/** 한글 검색: 초성 · 띄어쓰기 무시 · 비슷한 말 · FAQ 견본에서 실제로 찾기 */
import { readFileSync } from 'node:fs'
import { choseong, score, search } from '@/common/hangul'
import { eq, ok } from './assert'

interface Item {
  id: string
  q: string
  a: string
  keywords: string[]
}

export default function (): string {
  eq(choseong('청첩장'), 'ㅊㅊㅈ', '초성')
  ok(score('ㅊㅊㅈ', { title: '청첩장은 언제 돌리나요?' }) > 0, '초성 검색')
  eq(score('ㅊㅊㅈ', { title: '지출 최종 정산' }), 0, '초성은 낱말 첫머리부터')
  ok(score('ㅁㅂㅇ', { title: '모바일 청첩장 만들기' }) > 0, '초성 첫 낱말')
  ok(score('보증 인원', { title: '보증인원을 줄일 수 있나요?' }) > 0, '띄어쓰기 무시')
  ok(score('스드메', { title: '드레스 투어는 몇 곳?' }) > 0, '비슷한 말: 스드메 → 드레스')
  ok(score('예식장', { title: '웨딩홀 투어 순서' }) > 0, '비슷한 말: 예식장 → 웨딩홀')
  eq(score('신혼집 대출', { title: '청첩장 문구' }), 0, '안 맞으면 0')
  const faq = JSON.parse(readFileSync('src/main/seed/faq.json', 'utf8')) as { items: Item[] }
  const hay = (x: Item): { title: string; body: string; keys: string[] } => ({ title: x.q, body: x.a, keys: x.keywords })
  const cases: [string, RegExp][] = [
    ['ㅊㅊㅈ', /청첩장/],
    ['보증인원', /보증\s?인원/],
    ['혼인 신고', /혼인신고/],
    ['축의금 얼마', /축의금/],
    ['위약금', /위약금|해지|환불|취소/]
  ]
  for (const [q, re] of cases) {
    const r = search(q, faq.items, hay, 5)
    ok(r.length > 0, `「${q}」 결과 있음`)
    ok(re.test(r[0].q + r[0].keywords.join(' ') + r[0].a), `「${q}」 첫 결과 = ${r[0].q}`)
  }
  return `FAQ ${faq.items.length}문항에서 ${cases.length}개 검색어`
}
