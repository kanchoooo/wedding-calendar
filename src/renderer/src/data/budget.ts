import type { Ymd } from '@shared/date'
import { db } from '@/store/db'

/** 가계부 분야 (budget 모음). 기본 분야는 정해진 id 라 둘이 따로 만들어도 하나로 합쳐진다 */
export interface Cat {
  name?: string
  parent?: string | null
  plan?: number | null
  order?: number
}

export const DEFAULT_CATS: { id: string; name: string; parent?: string; order: number }[] = [
  { id: 'cat.venue', name: '웨딩홀', order: 1 },
  { id: 'cat.sdm', name: '스드메', order: 2 },
  { id: 'cat.sdm.studio', name: '스튜디오', parent: 'cat.sdm', order: 3 },
  { id: 'cat.sdm.dress', name: '드레스', parent: 'cat.sdm', order: 4 },
  { id: 'cat.sdm.makeup', name: '메이크업', parent: 'cat.sdm', order: 5 },
  { id: 'cat.snap', name: '본식 스냅·영상', order: 6 },
  { id: 'cat.attire', name: '예복·한복', order: 7 },
  { id: 'cat.yemul', name: '예물', order: 8 },
  { id: 'cat.yedan', name: '예단·이바지·함', order: 9 },
  { id: 'cat.invitation', name: '청첩장', order: 10 },
  { id: 'cat.ceremony', name: '본식(사회·축가·답례품)', order: 11 },
  { id: 'cat.honeymoon', name: '신혼여행', order: 12 },
  { id: 'cat.appliance', name: '혼수·가전·가구', order: 13 },
  { id: 'cat.house', name: '신혼집', order: 14 },
  { id: 'cat.etc', name: '기타', order: 15 }
]

export function ensureCats(): void {
  const st = db.state.cols.budget
  const missing = DEFAULT_CATS.filter((c) => !st[c.id])
  if (!missing.length) return
  void db.setMany(missing.map((c) => ({ col: 'budget' as const, id: c.id, patch: { name: c.name, parent: c.parent ?? null, order: c.order } })))
}

/** 지출·결제 한 건 (expenses 모음) */
export type PayKind = 'once' | 'deposit' | 'middle' | 'balance'
export type Payer = 'both' | 'groom' | 'bride' | 'groomFamily' | 'brideFamily'
export type Method = 'card' | 'cash' | 'transfer'

export interface Expense {
  title?: string
  cat?: string
  amount?: number
  kind?: PayKind
  due?: Ymd | null
  paid?: boolean
  payer?: Payer
  method?: Method
  discount?: number | null
  service?: string | null
  memo?: string | null
  item?: string | null
  record?: string | null
}

export const KIND_KO: Record<PayKind, string> = { once: '한 번에', deposit: '계약금', middle: '중도금', balance: '잔금' }
export const PAYER_KO: Record<Payer, string> = { both: '둘이', groom: '신랑', bride: '신부', groomFamily: '신랑측 집안', brideFamily: '신부측 집안' }
export const METHOD_KO: Record<Method, string> = { card: '카드', cash: '현금', transfer: '계좌이체' }
