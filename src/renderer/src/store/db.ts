import { useMemo, useSyncExternalStore } from 'react'
import { applyOp, row, rows, type Col, type DbState, type Json, type Row } from '@shared/db'
import type { AppInfo, LocalSettings } from '@shared/api'
import { today as realToday } from '@shared/date'

/**
 * 화면 쪽 기록 사본. 원본은 main(내 PC 파일)이고, 바뀐 것은 Op 로 받아 같은 규칙으로 반영한다.
 * 고칠 때는 db.set → main 이 Op 를 만들어 저장하고 모든 창에 돌려준다.
 */
let st: DbState
let version = 0
let info: AppInfo
let local: LocalSettings
let priv: Record<string, string> = {}
const subs = new Set<() => void>()

function emit(): void {
  version++
  for (const fn of subs) fn()
}

export async function initDb(): Promise<void> {
  ;[st, info, local, priv] = await Promise.all([window.api.dbSnapshot(), window.api.info(), window.api.localGet(), window.api.privateGet()])
  window.api.onLocalChange((s) => {
    local = s
    localVer++
    for (const fn of localSubs) fn()
  })
  window.api.onDbChange(({ ops, conflicts }) => {
    for (const op of ops) applyOp(st, op)
    st.conflicts = conflicts
    emit()
  })
}

const subscribe = (fn: () => void): (() => void) => {
  subs.add(fn)
  return () => subs.delete(fn)
}

/** 기록이 바뀔 때마다 다시 그린다 */
export function useDbVersion(): number {
  return useSyncExternalStore(subscribe, () => version)
}

export function useRows<T = Record<string, Json>>(col: Col): Row<T>[] {
  const v = useDbVersion()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => rows<T>(st, col), [v, col])
}

export function useRow<T = Record<string, Json>>(col: Col, id: string | null | undefined): Row<T> | null {
  const v = useDbVersion()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (id ? row<T>(st, col, id) : null), [v, col, id])
}

export const db = {
  get state(): DbState {
    return st
  },
  get dev(): string {
    return st.dev
  },
  rows<T = Record<string, Json>>(col: Col): Row<T>[] {
    return rows<T>(st, col)
  },
  row<T = Record<string, Json>>(col: Col, id: string): Row<T> | null {
    return row<T>(st, col, id)
  },
  set(col: Col, id: string, patch: Record<string, Json>): Promise<void> {
    return window.api.dbSet(col, id, patch)
  },
  setMany(changes: { col: Col; id: string; patch: Record<string, Json> }[]): Promise<void> {
    return changes.length ? window.api.dbSetMany(changes) : Promise.resolve()
  },
  remove(col: Col, id: string): Promise<void> {
    return window.api.dbSet(col, id, { _del: true })
  },
  restore(col: Col, id: string): Promise<void> {
    return window.api.dbSet(col, id, { _del: false })
  }
}

export function appInfo(): AppInfo {
  return info
}

/** 오늘 (시험 때는 WC_TODAY) */
export function todayYmd(): string {
  return info?.today ?? realToday()
}

// ───── 이 PC 설정 ─────
const localSubs = new Set<() => void>()
let localVer = 0
export function useLocal(): LocalSettings {
  useSyncExternalStore(
    (fn) => {
      localSubs.add(fn)
      return () => localSubs.delete(fn)
    },
    () => localVer
  )
  return local
}
export async function setLocal(patch: Partial<LocalSettings>): Promise<void> {
  local = await window.api.localSet(patch)
  localVer++
  for (const fn of localSubs) fn()
}
export function getLocal(): LocalSettings {
  return local
}

// ───── 나만 보는 메모 ─────
export function privateNote(key: string): string {
  return priv[key] ?? ''
}
export async function setPrivateNote(key: string, text: string): Promise<void> {
  priv = { ...priv, [key]: text }
  await window.api.privateSet(key, text)
  emit()
}
