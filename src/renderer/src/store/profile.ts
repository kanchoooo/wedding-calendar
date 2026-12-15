import type { Json } from '@shared/db'
import { addDays, isYmd, today as realToday, type Ymd } from '@shared/date'
import { db, todayYmd, useRow } from './db'
import { BASE_ITEMS, type BaseItem, type FairKind, type Owner, type Status } from '@/data/checklist'

/** 결혼 정보 (profile 모음의 'main' 하나 · 둘이 같이 고침) */
export interface Profile {
  weddingDate?: Ymd | null
  /** 날짜가 미정이면 대략 「2027-05」 */
  approxMonth?: string | null
  weddingTime?: string | null
  region?: string | null
  /** 동네(서울 구 · 경기 시) · 박람회를 가까운 순으로 보여 줄 때 씀 */
  area?: string | null
  guests?: number | null
  budget?: number | null
  /** 기기마다 사람: who.<기기 id> = { name, role } */
  [k: `who.${string}`]: Person | undefined
}

export interface Person {
  name: string
  role: 'groom' | 'bride'
}

export function useProfile(): Profile {
  return (useRow<Profile>('profile', 'main') ?? {}) as Profile
}

export function getProfile(): Profile {
  return (db.row<Profile>('profile', 'main') ?? {}) as Profile
}

export function setProfile(patch: Partial<Record<string, Json>>): Promise<void> {
  return db.set('profile', 'main', patch as Record<string, Json>)
}

export function people(p: Profile): { dev: string; person: Person }[] {
  return Object.entries(p)
    .filter(([k, v]) => k.startsWith('who.') && v && typeof v === 'object')
    .map(([k, v]) => ({ dev: k.slice(4), person: v as Person }))
}

export function me(p: Profile): Person | null {
  return (p[`who.${db.dev}`] as Person | undefined) ?? null
}

/** 상대 (다른 기기에서 정한 사람 중 역할이 나와 다른 사람, 없으면 첫 사람) */
export function partner(p: Profile): Person | null {
  const others = people(p).filter((x) => x.dev !== db.dev)
  const mine = me(p)
  return (others.find((x) => x.person.role !== mine?.role) ?? others[0])?.person ?? null
}

export function partnerName(p: Profile): string {
  return partner(p)?.name || '상대'
}

/** 담당 글자: 내 역할이면 「나」, 상대 역할이면 상대 이름 */
export function ownerLabel(o: Owner, p: Profile): string {
  if (o === 'both') return '둘이'
  if (o === 'parents') return '양가'
  const mine = me(p)
  if (mine?.role === o) return '나'
  const pt = partner(p)
  if (pt?.role === o) return pt.name || '상대'
  return o === 'groom' ? '신랑' : '신부'
}

/** 계산에 쓰는 결혼일: 정한 날 → 대략 달의 15일 → 1년 뒤 */
export function refDate(p: Profile, today: Ymd = todayYmd()): Ymd {
  if (isYmd(p.weddingDate)) return p.weddingDate
  if (typeof p.approxMonth === 'string' && /^\d{4}-\d{2}$/.test(p.approxMonth)) return `${p.approxMonth}-15`
  return addDays(today, 365)
}

export function hasDate(p: Profile): boolean {
  return isYmd(p.weddingDate)
}

// ───── 체크리스트 (기본 항목 + 고친 칸 + 직접 만든 항목) ─────

export interface CheckItem {
  id: string
  stage: string
  title: string
  owner: Owner
  status: Status
  start: Ymd
  due: Ymd
  /** 사용자가 마감일을 직접 정했나 */
  dueSet: boolean
  memo: string
  hidden: boolean
  order: number
  faq?: string
  fair?: FairKind
  tip?: string
  custom: boolean
  updatedAt: number
}

interface Over {
  status?: Status
  owner?: Owner
  due?: Ymd | null
  memo?: string
  hidden?: boolean
  order?: number
  title?: string
  stage?: string
  custom?: boolean
  from?: number
  to?: number
}

export function checkItems(p: Profile, overrides: (Over & { id: string; _t: number })[]): CheckItem[] {
  const wd = refDate(p)
  const byId = new Map(overrides.map((o) => [o.id, o]))
  const out: CheckItem[] = []
  const make = (b: BaseItem | null, o: (Over & { id: string; _t: number }) | undefined, idx: number): CheckItem => {
    const from = o?.from ?? b?.from ?? 60
    const to = o?.to ?? b?.to ?? 30
    return {
      id: b?.id ?? o!.id,
      stage: o?.stage ?? b?.stage ?? 'budget',
      title: o?.title || b?.title || '',
      owner: o?.owner ?? b?.owner ?? 'both',
      status: o?.status ?? 'todo',
      start: addDays(wd, -from),
      due: isYmd(o?.due) ? o!.due! : addDays(wd, -to),
      dueSet: isYmd(o?.due),
      memo: o?.memo ?? '',
      hidden: o?.hidden === true,
      order: typeof o?.order === 'number' ? o.order : idx,
      faq: b?.faq,
      fair: b?.fair,
      tip: b?.tip,
      custom: !b,
      updatedAt: o?._t ?? 0
    }
  }
  BASE_ITEMS.forEach((b, i) => out.push(make(b, byId.get(b.id), i)))
  overrides
    .filter((o) => o.custom === true && o.title)
    .forEach((o, i) => out.push(make(null, o, 1000 + i)))
  return out.sort((a, b) => a.order - b.order)
}

/** 지금 할 일: 권장 시작이 지났고 아직 안 끝난 것, 마감 가까운 순 */
export function nowTodo(items: CheckItem[], today: Ymd, n = 5, dated = true): CheckItem[] {
  // 결혼 날짜를 아직 안 정했으면 기한을 매기지 않는다 (2026-12-15 사용자)
  if (!dated) return []
  return items
    .filter((i) => !i.hidden && (i.status === 'todo' || i.status === 'doing') && i.start <= today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.order - b.order))
    .slice(0, n)
}

export function progress(items: CheckItem[]): { done: number; total: number } {
  const live = items.filter((i) => !i.hidden && i.status !== 'skip')
  return { done: live.filter((i) => i.status === 'done').length, total: live.length }
}

export { realToday }
