/**
 * 결혼 날짜 계산을 웨딩엑스포 사이트 코드와 대조한다 (사이트 폴더는 읽기만).
 *  - 공휴일·음력·손없는날: 사이트 _kr_calendar.py 를 파이썬으로 직접 돌린 결과와 날짜마다 비교
 *  - 시기·명절·연휴 주말·홀투어 개월·추천 렌즈: 사이트 _tool_pages.py 안 DATE_JS 의 함수들을 그대로 떼어 와 돌린 결과와 비교
 * 사이트 저장소가 없는 PC 에서는 건너뛴다.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { addDays, type Ymd } from '@shared/date'
import { candidates, hallMonths, holidays, isMyeong, isSon, longWeekend, lunarOf, season, topPicks, LENS_ORDER, type PickOptions } from '@shared/kcal'
import { eq } from './assert'

const SITE = process.env.WX_SITE ?? join(homedir(), 'easyticket/wedding-automation/automation')

export default function (): string {
  if (!existsSync(join(SITE, '_kr_calendar.py'))) return '사이트 저장소가 없어 건너뜀'

  // ── 1) 파이썬 원본과 대조 ──
  const py = `
import sys, json
from datetime import date, timedelta
sys.path.insert(0, ${JSON.stringify(SITE)})
import _kr_calendar as K
y0, y1 = K.range_years()
hol = {}
for y in range(y0, y1 + 1):
    for d, n in K.holidays(y).items():
        hol[d.isoformat()] = n
days = {}
d = date(y0, 1, 1)
while d <= date(y1, 12, 31):
    l = K.lunar_of(d)
    days[d.isoformat()] = [l[0], l[1], l[2], bool(l[3]), K.son_eomneun(d)] if l else None
    d += timedelta(days=1)
segs = [[a.isoformat(), y, m, int(lp), d0] for a, y, m, lp, d0 in K._segs()]
print(json.dumps({"y0": y0, "y1": y1, "hol": hol, "days": days, "segs": segs}, ensure_ascii=False))
`
  // -I: 환경 변수·사용자 경로 무시 · -B: 사이트 폴더에 __pycache__ 를 만들지 않음
  const ref = JSON.parse(execFileSync('python3', ['-I', '-B', '-c', py], { encoding: 'utf8', maxBuffer: 64 << 20 }))
  let nHol = 0
  for (let y = ref.y0; y <= ref.y1; y++) {
    const mine = Object.fromEntries([...holidays(y)].sort())
    const theirs = Object.fromEntries(Object.entries(ref.hol as Record<string, string>).filter(([d]) => d.startsWith(String(y))).sort())
    eq(mine, theirs, `${y}년 공휴일`)
    nHol += Object.keys(mine).length
  }
  let nDays = 0
  for (const [d, v] of Object.entries(ref.days as Record<string, [number, number, number, boolean, boolean] | null>)) {
    const l = lunarOf(d)
    eq(l ? [l.y, l.m, l.d, l.leap, isSon(d)] : null, v, `${d} 음력·손없는날`)
    nDays++
  }

  // ── 2) 사이트 DATE_JS 와 대조 ──
  const src = readFileSync(join(SITE, '_tool_pages.py'), 'utf8')
  const js = src.slice(src.indexOf('DATE_JS = r"""<script>'), src.indexOf('</script>"""', src.indexOf('DATE_JS = r"""<script>')))
  const part1 = js.slice(js.indexOf("var WD='일월화수목금토'"), js.indexOf('// ── 입력'))
  const part2 = js.slice(js.indexOf('// ── 후보와 점수'), js.indexOf('function tags('))
  if (!part1 || !part2) throw new Error('사이트 DATE_JS 에서 함수를 못 찾았어요 (사이트 코드가 바뀜)')
  const D = { hol: ref.hol, lunar: ref.segs, max: `${ref.y1}-12-31`, fairs: [], months: [] }
  const ctx = vm.createContext({ D, document: { querySelector: () => null }, Date, Math, JSON, Object })
  vm.runInContext(part1 + '\n' + part2 + '\nthis.__f={season,son,hol,isMyeong,longWk,hallM,cands,top,P,iso,LENS};', ctx)
  const S = (ctx as unknown as { __f: Record<string, (...a: unknown[]) => unknown> }).__f
  const P = (s: Ymd): unknown => S.P(s)
  let nCmp = 0
  for (let d: Ymd = `${ref.y0}-01-02`; d <= `${ref.y1}-12-28`; d = addDays(d, 1)) {
    const t = P(d)
    eq(season(d), S.season(Number(d.slice(5, 7))), `${d} 시기`)
    eq(isMyeong(d), S.isMyeong(t), `${d} 명절`)
    eq(longWeekend(d), S.longWk(t), `${d} 연휴 주말`)
    eq(hallMonths(d), S.hallM(t), `${d} 홀투어 개월`)
    nCmp++
  }
  // 추천: 여러 시작 달·기간·요일 조합
  let nPick = 0
  for (const start of ['2027-01-01', '2027-04-01', '2027-09-01', '2028-02-01', '2029-06-01']) {
    for (const months of [3, 6, 12]) {
      for (const [sat, sun, hol, sonOnly] of [
        [true, false, false, false],
        [true, true, true, false],
        [false, true, false, false],
        [true, true, false, true]
      ] as const) {
        const o: PickOptions = { start, months, sat, sun, hol, sonOnly, max: D.max }
        const mine = candidates(o)
        const theirs = (S.cands({ start: P(start), len: months, days: { sat, sun, hol }, son: sonOnly }) as unknown[]).map((t) => S.iso(t))
        eq(mine, theirs, `후보 ${start} ${months}개월`)
        for (const lens of LENS_ORDER) {
          eq(topPicks(mine, lens), (S.top(theirs.map((x) => P(x as string)), lens) as unknown[]).map((t) => S.iso(t)), `추천 ${lens} ${start}`)
          nPick++
        }
      }
    }
  }
  return `공휴일 ${nHol}일 · 음력 ${nDays}일 · 날짜 규칙 ${nCmp}일 · 추천 ${nPick}조합 모두 사이트와 같음`
}
