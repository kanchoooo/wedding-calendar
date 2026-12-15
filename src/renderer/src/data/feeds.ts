import { useEffect, useState } from 'react'
import type { FeedName } from '@shared/api'
import { addDays, weekday, type Ymd } from '@shared/date'
import { siteUrl, type UtmPlace } from '@shared/links'
import type { FairKind } from './checklist'
import { db } from '@/store/db'

// ───── 웨딩엑스포 데이터 (main 이 받아 둔 것 · 처음 판은 견본) ─────
export interface Fair {
  id: string
  title: string
  kind: FairKind
  date_start: Ymd | null
  date_end: Ymd | null
  date_text: string
  region: string
  sub_region: string | null
  place: string
  address: string
  venue_page: string
  image: string
  page: string
  admission: string
  status: string
}

export interface FaqItem {
  id: string
  cat: string
  q: string
  a: string
  grade: 'official' | 'practice'
  as_of: string
  sources: { title: string; url: string; date?: string }[]
  keywords: string[]
  checklist: string | null
  fair_kind: FairKind | null
  more: string
  posts?: string[]
}

export interface FaqData {
  v: number
  updated: string
  cats: { key: string; name: string; order: number; count: number }[]
  top: string[]
  items: FaqItem[]
}

export interface Tool {
  key: string
  name: string
  desc: string
  url: string
  open: 'inapp' | 'native' | 'browser'
}

const cache = new Map<FeedName, unknown>()
const pending = new Map<FeedName, Promise<unknown>>()

function load<T>(name: FeedName): Promise<T> {
  if (cache.has(name)) return Promise.resolve(cache.get(name) as T)
  if (!pending.has(name))
    pending.set(
      name,
      window.api.feed(name).then((d) => {
        cache.set(name, d)
        return d
      })
    )
  return pending.get(name) as Promise<T>
}

function useFeed<T>(name: FeedName): T | null {
  const [v, setV] = useState<T | null>((cache.get(name) as T) ?? null)
  useEffect(() => {
    let live = true
    void load<T>(name).then((d) => live && setV(d))
    return () => {
      live = false
    }
  }, [name])
  return v
}

export const useFairs = (): Fair[] => useFeed<{ fairs: Fair[] }>('fairs')?.fairs ?? []
export const useFaq = (): FaqData | null => useFeed<FaqData>('faq')
/** 앱 「웨딩 도구」에서 뺀 것 (2026-12-15 사용자: 결혼 준비 가이드·장소별 보기·이번 주말 박람회) */
const HIDE_TOOLS = new Set(['guide', 'venue', 'weekend'])
export const useTools = (): Tool[] => (useFeed<{ tools: Tool[] }>('tools')?.tools ?? []).filter((t) => !HIDE_TOOLS.has(t.key))
export const loadFaq = (): Promise<FaqData> => load<FaqData>('faq')

// ───── 박람회 고르기 ─────
export const KIND_KO: Record<FairKind, string> = { wedding: '웨딩', sdm: '스드메', honeymoon: '허니문', appliance: '혼수 가전' }

export function inRegion(f: Fair, region: string | null | undefined): boolean {
  if (!region) return true
  return f.region === region || f.sub_region === region
}

/** 행사 기간(일). 날짜가 없으면 큰 값 */
export function spanDays(f: Fair): number {
  if (!f.date_start) return 999
  const e = f.date_end ?? f.date_start
  return Math.round((Date.parse(e) - Date.parse(f.date_start)) / 864e5) + 1
}

/** 이번 주말(토·일). 오늘이 일요일이면 오늘까지 */
export function weekendOf(today: Ymd): [Ymd, Ymd] {
  const w = weekday(today)
  if (w === 0) return [addDays(today, -1), today]
  const sat = addDays(today, 6 - w)
  return [sat, addDays(sat, 1)]
}

export interface FairQuery {
  from: Ymd
  to: Ymd
  kinds?: FairKind[]
  region?: string | null
  /** 동네: 내 지역 안에서 먼저 */
  area?: string | null
  limit?: number
  /** 한 달짜리 상시 박람회도 넣을까 (기본: 2주 넘는 것은 뒤로) */
  long?: boolean
  /** 보이는 자리: 오늘 다른 자리에서 이미 보인 박람회는 대안이 있으면 뒤로 (기획서 1절) */
  place?: UtmPlace
}

// 오늘 어느 박람회를 어느 자리에서 보였나 (이 PC 에만 · 날마다 새로)
function shownToday(): Record<string, string> {
  try {
    const k = 'wc.fairsShown.' + new Date().toISOString().slice(0, 10)
    return JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}
function markShown(ids: string[], place: string): void {
  try {
    const day = new Date().toISOString().slice(0, 10)
    const k = 'wc.fairsShown.' + day
    const m = shownToday()
    let changed = false
    for (const id of ids) if (!m[id]) (m[id] = place), (changed = true)
    if (!changed) return
    for (const key of Object.keys(localStorage)) if (key.startsWith('wc.fairsShown.') && key !== k) localStorage.removeItem(key)
    localStorage.setItem(k, JSON.stringify(m))
  } catch {
    /* 저장 못 해도 보이는 데는 문제없음 */
  }
}

/** 기간에 열리는 박람회: 내 지역 먼저, 짧은 행사 먼저, 시작일 순 */
export function pickFairs(all: Fair[], q: FairQuery): Fair[] {
  const hit = all.filter((f) => {
    if (!f.date_start) return false
    const e = f.date_end ?? f.date_start
    if (e < q.from || f.date_start > q.to) return false
    if (q.kinds && !q.kinds.includes(f.kind)) return false
    if (!q.long && spanDays(f) > 14) return false
    return true
  })
  const mine = q.region ? hit.filter((f) => inRegion(f, q.region)) : []
  const rest = hit.filter((f) => !mine.includes(f))
  const by = (a: Fair, b: Fair): number => (a.date_start! < b.date_start! ? -1 : a.date_start! > b.date_start! ? 1 : spanDays(a) - spanDays(b))
  // 같은 동네(서울 구 · 경기 시)를 내 지역 안에서 먼저
  const area = q.area !== undefined ? q.area : (db.row<{ area?: string | null }>('profile', 'main')?.area ?? null)
  const near = (f: Fair): number => (area && f.sub_region === area ? 0 : 1)
  let list = [...mine.sort((a, b) => near(a) - near(b) || by(a, b)), ...rest.sort(by)]
  const n = q.limit ?? 3
  if (q.place) {
    const seen = shownToday()
    const fresh = list.filter((f) => !seen[f.id] || seen[f.id] === q.place)
    if (fresh.length >= n) list = [...fresh, ...list.filter((f) => !fresh.includes(f))]
    markShown(list.slice(0, n).map((f) => f.id), q.place)
  }
  return list.slice(0, n)
}

export function fairHref(f: Fair, place: UtmPlace): string {
  return siteUrl(f.page || '/weekend', place)
}

export function fairImage(f: Fair): string | null {
  if (!f.image) return null
  return f.image.startsWith('http') ? f.image : 'https://wedding-expo.kr' + f.image
}
