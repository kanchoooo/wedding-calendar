import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { randomBytes } from 'crypto'
import { applyOp, emptyCols, emptyState, makeOps, sanitizeOp, SCHEMA, type Col, type Conflict, type DbState, type Json, type Op } from '@shared/db'
import { DEFAULT_LOCAL, type LocalSettings } from '@shared/api'
import { readJson, writeAtomic } from './files'

/**
 * 내 PC 가 원본인 저장소 (CLAUDE.md 5절).
 *  data/state.json   지금 상태(칸마다 값·시각) · 원자적 쓰기 · 잠깐 모아서 씀
 *  data/ops.jsonl    모든 변경(내 것·받은 것) 한 줄씩 · 상대에게 빠진 변경을 보낼 때와 꺼진 뒤 되살릴 때 씀
 *  data/private.json 나만 보는 메모 (변경 기록에 아예 안 넣음)
 *  data/local.json   이 PC 설정
 */
export class DbStore {
  readonly dir: string
  st: DbState
  private log = new Map<string, Op[]>()
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  private listeners = new Set<(ops: Op[], conflicts: Conflict[]) => void>()
  private priv: Record<string, string>
  local: LocalSettings

  constructor(userData: string) {
    this.dir = join(userData, 'data')
    mkdirSync(this.dir, { recursive: true })
    this.st = this.loadState()
    this.replayLog()
    this.priv = readJson<Record<string, string>>(this.file('private.json'), {})
    const raw = readJson<Partial<LocalSettings>>(this.file('local.json'), {})
    // 0.1.0 시험판은 캐릭터가 기본으로 켜져 있었다 → 사람이 직접 켜고 끈 적이 없으면 끄고, 상대와 연결될 때 켠다
    if (raw.petsAuto === undefined) raw.petsOn = false
    this.local = { ...DEFAULT_LOCAL, ...raw }
  }

  file(name: string): string {
    return join(this.dir, name)
  }

  private loadState(): DbState {
    const raw = readJson<Partial<DbState> | null>(this.file('state.json'), null)
    if (!raw || typeof raw.dev !== 'string') {
      const st = emptyState(randomBytes(9).toString('base64url'))
      writeAtomic(this.file('state.json'), JSON.stringify(st))
      return st
    }
    return migrate(raw)
  }

  /** ops.jsonl 를 읽어 메모리 색인을 만들고, state.json 에 아직 안 들어간 변경을 다시 반영한다 */
  private replayLog(): void {
    const f = this.file('ops.jsonl')
    if (!existsSync(f)) return
    let replayed = 0
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line) continue
      let op: Op | null = null
      try {
        op = sanitizeOp(JSON.parse(line))
      } catch {
        continue // 꺼지면서 반쯤 쓴 줄
      }
      if (!op) continue
      const list = this.log.get(op.dev) ?? []
      if (op.seq !== list.length + 1) continue // 순서가 어긋난 줄은 버림
      list.push(op)
      this.log.set(op.dev, list)
      if (applyOp(this.st, op).applied) replayed++
    }
    if (replayed) {
      console.log(`[store] 저장 전에 꺼진 변경 ${replayed}개를 되살렸어요`)
      this.saveNow()
    }
  }

  onChange(fn: (ops: Op[], conflicts: Conflict[]) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private commit(ops: Op[]): void {
    if (!ops.length) return
    appendFileSync(this.file('ops.jsonl'), ops.map((o) => JSON.stringify(o)).join('\n') + '\n')
    for (const op of ops) {
      const list = this.log.get(op.dev) ?? []
      list.push(op)
      this.log.set(op.dev, list)
    }
    this.scheduleSave()
    for (const fn of this.listeners) fn(ops, this.st.conflicts)
  }

  /** 화면에서 고친 것 */
  set(col: Col, id: string, patch: Record<string, Json>): Op[] {
    const ops = makeOps(this.st, col, id, patch)
    const done: Op[] = []
    for (const op of ops) if (applyOp(this.st, op).applied) done.push(op)
    this.commit(done)
    return done
  }

  setMany(changes: { col: Col; id: string; patch: Record<string, Json> }[]): Op[] {
    const done: Op[] = []
    for (const c of changes) {
      const ops = makeOps(this.st, c.col, c.id, c.patch)
      for (const op of ops) if (applyOp(this.st, op).applied) done.push(op)
    }
    this.commit(done)
    return done
  }

  /** 상대에게서 받은 것 (검사하고 기기·순서대로) */
  ingest(raw: unknown[]): { applied: Op[]; gap: boolean } {
    const ops = raw.map(sanitizeOp).filter((o): o is Op => !!o && o.dev !== this.st.dev)
    ops.sort((a, b) => (a.dev < b.dev ? -1 : a.dev > b.dev ? 1 : a.seq - b.seq))
    const applied: Op[] = []
    let gap = false
    for (const op of ops) {
      const r = applyOp(this.st, op)
      if (r.applied) applied.push(op)
      if (r.gap) gap = true
    }
    this.commit(applied)
    return { applied, gap }
  }

  /** 상대가 가진 vec 이후의 변경 (기기·순서대로, 최대 limit 개) */
  opsSince(vec: Record<string, number>, limit: number): Op[] {
    const out: Op[] = []
    for (const [dev, list] of this.log) {
      const from = Math.max(0, Number(vec[dev]) || 0)
      for (let i = from; i < list.length && out.length < limit; i++) out.push(list[i])
      if (out.length >= limit) break
    }
    return out
  }

  private scheduleSave(): void {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => this.saveNow(), 400)
  }

  saveNow(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = null
    writeAtomic(this.file('state.json'), JSON.stringify(this.st))
  }

  // ───── 나만 보는 메모 ─────
  privateAll(): Record<string, string> {
    return { ...this.priv }
  }

  privateSet(key: string, text: string): void {
    if (typeof key !== 'string' || key.length > 120) return
    if (text) this.priv[key] = String(text).slice(0, 20_000)
    else delete this.priv[key]
    writeAtomic(this.file('private.json'), JSON.stringify(this.priv))
  }

  // ───── 이 PC 설정 ─────
  localSet(patch: Partial<LocalSettings>): LocalSettings {
    const next = { ...this.local }
    for (const [k, v] of Object.entries(patch)) {
      if (k in DEFAULT_LOCAL && typeof v === typeof (DEFAULT_LOCAL as unknown as Record<string, unknown>)[k]) {
        ;(next as unknown as Record<string, unknown>)[k] = v
      }
    }
    this.local = next
    writeAtomic(this.file('local.json'), JSON.stringify(next))
    return next
  }

  /** 백업용: 지금 파일들 크기 */
  sizeOf(name: string): number {
    try {
      return statSync(this.file(name)).size
    } catch {
      return 0
    }
  }
}

/** 저장 판 번호에 따라 옮기기 (지금은 1 판뿐) */
function migrate(raw: Partial<DbState>): DbState {
  const st: DbState = {
    schema: raw.schema ?? 1,
    dev: raw.dev!,
    vec: raw.vec ?? {},
    clock: raw.clock ?? 0,
    cols: { ...emptyCols(), ...(raw.cols ?? {}) },
    conflicts: raw.conflicts ?? []
  }
  if (st.schema > SCHEMA) console.warn(`[store] 더 새 판(${st.schema})의 자료예요. 앱을 업데이트해 주세요.`)
  st.schema = Math.max(st.schema, SCHEMA)
  return st
}
