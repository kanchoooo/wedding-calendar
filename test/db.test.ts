/** 기록 병합: 칸 단위 「나중에 고친 쪽」 · 충돌 · 멱등 · 순서 */
import { applyOp, emptyState, makeOps, rows, sanitizeOp, type DbState, type Op } from '@shared/db'
import { eq, ok } from './assert'

function sync(from: DbState, to: DbState, log: Op[]): void {
  for (const op of log.filter((o) => o.seq > (to.vec[o.dev] ?? 0)).sort((a, b) => a.seq - b.seq)) applyOp(to, op)
}
function edit(st: DbState, log: Op[], col: 'checklist' | 'chat', id: string, patch: Record<string, string | number | boolean | null>, now: number): void {
  for (const op of makeOps(st, col, id, patch, now)) {
    applyOp(st, op)
    log.push(op)
  }
}

export default function (): string {
  // 1) 다른 칸을 고치면 둘 다 남는다
  const A = emptyState('devA'),
    B = emptyState('devB')
  const la: Op[] = [],
    lb: Op[] = []
  edit(A, la, 'checklist', 'venue.tour', { status: 'doing' }, 1000)
  sync(A, B, la)
  edit(A, la, 'checklist', 'venue.tour', { memo: 'A 메모' }, 2000)
  edit(B, lb, 'checklist', 'venue.tour', { owner: 'bride' }, 2100)
  sync(A, B, la)
  sync(B, A, lb)
  eq(rows(A, 'checklist'), rows(B, 'checklist'), '양쪽 같음')
  eq(A.cols.checklist['venue.tour'].f, { status: 'doing', memo: 'A 메모', owner: 'bride' }, '다른 칸 합치기')
  eq(A.conflicts.length + B.conflicts.length, 0, '충돌 없음')

  // 2) 같은 칸을 서로 모른 채 고치면 나중 것이 이기고 충돌이 남는다
  edit(A, la, 'checklist', 'venue.tour', { due: '2027-01-10' }, 3000)
  edit(B, lb, 'checklist', 'venue.tour', { due: '2027-01-20' }, 3500)
  sync(A, B, la)
  sync(B, A, lb)
  eq(A.cols.checklist['venue.tour'].f.due, '2027-01-20', 'A 쪽 값 = 나중 것')
  eq(B.cols.checklist['venue.tour'].f.due, '2027-01-20', 'B 쪽 값 = 나중 것')
  eq(A.conflicts.map((c) => c.other), ['2027-01-10'], 'A 에 충돌')
  eq(B.conflicts.map((c) => c.other), ['2027-01-10'], 'B 에 충돌')
  // 사용자가 A 값으로 고르면 양쪽 충돌이 풀린다
  edit(A, la, 'checklist', 'venue.tour', { due: '2027-01-10' }, 4000)
  sync(A, B, la)
  eq(A.conflicts.length, 0, 'A 충돌 풀림')
  eq(B.conflicts.length, 0, 'B 충돌 풀림')
  eq(B.cols.checklist['venue.tour'].f.due, '2027-01-10', '고른 값')

  // 3) 상대 값을 보고 고친 것은 충돌이 아니다
  edit(B, lb, 'checklist', 'venue.tour', { due: '2027-02-01' }, 5000)
  sync(B, A, lb)
  eq(A.conflicts.length, 0, '본 뒤 고침 = 충돌 아님')

  // 4) 멱등·순서: 같은 Op 를 두 번 / 건너뛴 seq 는 반영 안 함
  const before = JSON.stringify(A.cols)
  for (const op of lb) applyOp(A, op)
  eq(JSON.stringify(A.cols), before, '두 번 받아도 같음')
  const C = emptyState('devC')
  const r = applyOp(C, lb[lb.length - 1])
  ok(r.gap && !r.applied, '건너뛴 seq 는 gap')

  // 5) 대화는 쌓기만: 충돌을 만들지 않는다
  edit(A, la, 'chat', 'm1', { text: '안녕' }, 6000)
  edit(B, lb, 'chat', 'm2', { text: '반가워' }, 6000)
  sync(A, B, la)
  sync(B, A, lb)
  eq(rows(A, 'chat').length, 2, '대화 2개')

  // 6) 같은 시각이면 기기 id 큰 쪽
  const X = emptyState('devX'),
    Y = emptyState('devY')
  const lx: Op[] = [],
    ly: Op[] = []
  edit(X, lx, 'checklist', 'k', { v: 'x' }, 7000)
  edit(Y, ly, 'checklist', 'k', { v: 'y' }, 7000)
  sync(X, Y, lx)
  sync(Y, X, ly)
  eq([X.cols.checklist.k.f.v, Y.cols.checklist.k.f.v], ['y', 'y'], '같은 시각 = 기기 id 순')

  // 7) 지우기·되살리기
  edit(A, la, 'checklist', 'del', { title: 't' }, 8000)
  edit(A, la, 'checklist', 'del', { _del: true }, 8100)
  eq(rows(A, 'checklist').some((r) => r.id === 'del'), false, '지운 건 안 보임')

  // 8) 받은 Op 검사
  eq(sanitizeOp({ dev: 'devA', seq: 1, col: 'nope', id: 'x', k: 'a', v: 1, t: 1, p: 0 }), null, '없는 모음 거절')
  eq(sanitizeOp({ dev: 'devA', seq: 1, col: 'chat', id: 'x', k: '__proto__', v: 1, t: 1, p: 0 }), null, '__proto__ 거절')
  eq(sanitizeOp({ dev: 'devA', seq: 1, col: 'chat', id: 'x', k: 'text', v: 'x'.repeat(300_000), t: 1, p: 0 }), null, '너무 큰 값 거절')
  return '8가지 병합 규칙'
}
