import { useEffect, useState } from 'react'
import type { FeedName } from '@shared/api'
import { addDays, weekday, type Ymd } from '@shared/date'
import { siteUrl, type UtmPlace } from '@shared/links'
import type { FairKind } from './checklist'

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
export const useTools = (): Tool[] => useFeed<{ tools: Tool[] }>('tools')?.tools ?? []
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
  limit?: number
  /** 한 달짜리 상시 박람회도 넣을까 (기본: 2주 넘는 것은 뒤로) */
  long?: boolean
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
  const list = [...mine.sort(by), ...rest.sort(by)]
  return list.slice(0, q.limit ?? 3)
}

export function fairHref(f: Fair, place: UtmPlace): string {
  return siteUrl(f.page || '/weekend', place)
}

export function fairImage(f: Fair): string | null {
  if (!f.image) return null
  return f.image.startsWith('http') ? f.image : 'https://wedding-expo.kr' + f.image
}
