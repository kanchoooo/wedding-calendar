/**
 * 기록 모델과 병합 (main 과 renderer 가 같이 쓴다).
 *
 * - 기록(Doc)은 칸(field)마다 값과 [고친 시각, 고친 기기, 고칠 때 보던 시각] 을 가진다.
 * - 모든 변경은 칸 하나짜리 Op 로 남긴다. Op 는 기기마다 1 부터 늘어나는 seq 를 가진다.
 *   → 상대에게는 「기기별로 마지막으로 받은 seq」(vec) 이후의 Op 만 보내면 된다.
 * - 병합: 칸 단위 「나중에 고친 쪽」(같은 시각이면 기기 id 큰 쪽).
 *   두 기기가 서로의 변경을 못 본 채 같은 칸을 다르게 고쳤으면 진 쪽 값을 「충돌」로 남겨 사용자가 고르게 한다.
 * - 지우기도 칸 하나(`_del`)라 되살리기·병합이 같은 규칙을 따른다.
 */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

export const COLLECTIONS = [
  'profile', // 결혼 정보·사람(한 개: id 'main')
  'checklist', // 체크리스트 항목(기본 항목은 고친 칸만 기록)
  'events', // 달력 일정
  'dates', // 결혼 날짜 후보·투표
  'albums', // 앨범(홀·드레스숍·스튜디오·메이크업)
  'photos', // 사진·도안
  'boards', // 비교 보드
  'records', // 확정 기록(계약)
  'budget', // 가계부 분야
  'expenses', // 지출·결제
  'guests', // 하객
  'links', // 링크 보관함
  'chat', // 대화
  'votes', // 투표
  'comments' // 항목·사진 댓글
] as const
export type Col = (typeof COLLECTIONS)[number]

/** 쌓기만 하는(충돌을 따지지 않는) 모음 */
export const APPEND_ONLY: ReadonlySet<Col> = new Set<Col>(['chat', 'comments'])

/** [고친 시각(ms), 고친 기기, 고칠 때 보던 시각(처음이면 0)] */
export type Meta = [number, string, number]

export interface Doc {
  id: string
  f: Record<string, Json>
  m: Record<string, Meta>
}

export interface Op {
  dev: string
  seq: number
  col: Col
  id: string
  k: string
  v: Json
  t: number
  /** 고칠 때 보던 그 칸의 시각 (없었으면 0) */
  p: number
}

export interface Conflict {
  /** `${col}/${id}/${k}` */
  key: string
  col: Col
  id: string
  k: string
  /** 진 쪽 값(지금 화면에 안 보이는 값) */
  other: Json
  otherBy: string
  t: number
}

export const SCHEMA = 1

export interface DbState {
  schema: number
  /** 이 PC 의 기기 id */
  dev: string
  /** 기기별 마지막으로 반영한 seq */
  vec: Record<string, number>
  /** 내가 만든 마지막 시각 (시계가 뒤로 가도 늘어나게) */
  clock: number
  cols: Record<Col, Record<string, Doc>>
  conflicts: Conflict[]
}

export function emptyCols(): Record<Col, Record<string, Doc>> {
  return Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as Record<Col, Record<string, Doc>>
}

export function emptyState(dev: string): DbState {
  return { schema: SCHEMA, dev, vec: {}, clock: 0, cols: emptyCols(), conflicts: [] }
}

export function isCol(c: unknown): c is Col {
  return typeof c === 'string' && (COLLECTIONS as readonly string[]).includes(c)
}

export function jsonEq(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

/** 이긴 쪽: 시각이 큰 쪽, 같으면 기기 id 가 큰 쪽 */
function wins(t: number, dev: string, cur: Meta): boolean {
  return t > cur[0] || (t === cur[0] && dev > cur[1])
}

export interface ApplyResult {
  applied: boolean
  /** seq 가 건너뛰어져 반영하지 못함 (빠진 것부터 다시 받아야 함) */
  gap?: boolean
  conflict?: Conflict
}

/**
 * Op 하나를 반영한다(멱등: 같은 Op 를 두 번 받아도 결과가 같다).
 * 기기마다 seq 순서대로만 반영한다. 충돌은 서로 다른 기기 사이에서만 만든다.
 */
export function applyOp(st: DbState, op: Op): ApplyResult {
  const seen = st.vec[op.dev] ?? 0
  if (op.seq <= seen) return { applied: false }
  if (op.seq > seen + 1) return { applied: false, gap: true }
  st.vec[op.dev] = op.seq
  if (op.dev !== st.dev) st.clock = Math.max(st.clock, op.t)
  const col = st.cols[op.col]
  if (!col) return { applied: false }
  const doc = (col[op.id] ??= { id: op.id, f: {}, m: {} })
  const cur = doc.m[op.k]
  let conflict: Conflict | undefined
  const concurrent = !!cur && cur[1] !== op.dev && op.p !== cur[0] && cur[2] !== op.t && !APPEND_ONLY.has(op.col) && op.k !== '_del'
  if (!cur || wins(op.t, op.dev, cur)) {
    if (concurrent && cur && !jsonEq(doc.f[op.k], op.v)) {
      conflict = { key: `${op.col}/${op.id}/${op.k}`, col: op.col, id: op.id, k: op.k, other: doc.f[op.k] ?? null, otherBy: cur[1], t: op.t }
    }
    doc.f[op.k] = op.v
    doc.m[op.k] = [op.t, op.dev, op.p]
  } else if (concurrent && !jsonEq(doc.f[op.k], op.v)) {
    conflict = { key: `${op.col}/${op.id}/${op.k}`, col: op.col, id: op.id, k: op.k, other: op.v, otherBy: op.dev, t: cur[0] }
  }
  const key = `${op.col}/${op.id}/${op.k}`
  if (conflict) {
    st.conflicts = st.conflicts.filter((c) => c.key !== key)
    st.conflicts.push(conflict)
  } else if (!concurrent && st.conflicts.length && doc.m[op.k][0] === op.t) {
    // 지금 값을 보고 새로 고쳤으면(고르기 포함) 그 칸의 충돌은 풀린 것
    st.conflicts = st.conflicts.filter((c) => c.key !== key)
  }
  return { applied: true, conflict }
}

/** 화면에서 고친 내용 → 이 PC 의 Op 들 (아직 반영 전) */
export function makeOps(st: DbState, col: Col, id: string, patch: Record<string, Json>, now = Date.now()): Op[] {
  const doc = st.cols[col][id]
  const ops: Op[] = []
  let seq = st.vec[st.dev] ?? 0
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    if (doc && k in doc.f && jsonEq(doc.f[k], v)) continue
    const t = Math.max(now, st.clock + 1)
    st.clock = t
    ops.push({ dev: st.dev, seq: ++seq, col, id, k, v, t, p: doc?.m[k]?.[0] ?? 0 })
  }
  return ops
}

/** 화면용: 기록을 평평한 객체로 (지운 것은 빼고) */
export type Row<T = Record<string, Json>> = T & { id: string; _t: number }

export function rows<T = Record<string, Json>>(st: Pick<DbState, 'cols'>, col: Col): Row<T>[] {
  const out: Row<T>[] = []
  for (const d of Object.values(st.cols[col])) {
    if (d.f._del === true) continue
    let t = 0
    for (const m of Object.values(d.m)) t = Math.max(t, m[0])
    out.push({ ...(d.f as T), id: d.id, _t: t })
  }
  return out
}

export function row<T = Record<string, Json>>(st: Pick<DbState, 'cols'>, col: Col, id: string): Row<T> | null {
  const d = st.cols[col][id]
  if (!d || d.f._del === true) return null
  let t = 0
  for (const m of Object.values(d.m)) t = Math.max(t, m[0])
  return { ...(d.f as T), id: d.id, _t: t }
}

/** 기록마다 처음 만든 사람 (가장 이른 칸의 기기) */
export function createdBy(d: Doc): string {
  let best: Meta | null = null
  for (const m of Object.values(d.m)) if (!best || m[0] < best[0]) best = m
  return best?.[1] ?? ''
}

// ───────── id (ULID 모양: 시각 10자 + 무작위 16자) ─────────

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function newId(now = Date.now()): string {
  let t = now
  let time = ''
  for (let i = 0; i < 10; i++) {
    time = B32[t % 32] + time
    t = Math.floor(t / 32)
  }
  const rnd = new Uint8Array(16)
  globalThis.crypto.getRandomValues(rnd)
  let r = ''
  for (const b of rnd) r += B32[b % 32]
  return time + r
}

// ───────── 받은 Op 검사 (상대가 보낸 것은 그대로 믿지 않는다) ─────────

const MAX_VALUE_CHARS = 200_000

export function sanitizeOp(raw: unknown): Op | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.dev !== 'string' || !/^[0-9A-Za-z_-]{4,40}$/.test(r.dev)) return null
  if (typeof r.seq !== 'number' || !Number.isInteger(r.seq) || r.seq < 1) return null
  if (!isCol(r.col)) return null
  if (typeof r.id !== 'string' || r.id.length < 1 || r.id.length > 80) return null
  if (typeof r.k !== 'string' || r.k.length < 1 || r.k.length > 60 || r.k === '__proto__' || r.k === 'constructor' || r.k === 'prototype') return null
  if (r.id === '__proto__' || r.id === 'constructor' || r.id === 'prototype') return null
  if (typeof r.t !== 'number' || !Number.isFinite(r.t) || r.t < 0) return null
  if (typeof r.p !== 'number' || !Number.isFinite(r.p) || r.p < 0) return null
  const v = r.v === undefined ? null : r.v
  let s: string
  try {
    s = JSON.stringify(v)
  } catch {
    return null
  }
  if (s.length > MAX_VALUE_CHARS) return null
  return { dev: r.dev, seq: r.seq, col: r.col, id: r.id, k: r.k, v: JSON.parse(s) as Json, t: r.t, p: r.p }
}
