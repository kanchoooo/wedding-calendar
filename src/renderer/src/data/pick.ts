/**
 * 「정하기」 항목 (사용자 요청 2026-12-15: 앨범·링크·비교를 하나로)
 * 항목마다 업체(후보)를 여러 개 넣고, 사진·링크·정보를 모아 비교한 뒤 「이걸로 결정」 → 확정 기록.
 * 업체 = albums 모음의 기록(type = 항목 key) · 사진 = photos(album = 업체 id) · 링크 = links(vendor = 업체 id)
 */
export type FieldKind = 'money' | 'number' | 'text'

export interface PickField {
  k: string
  label: string
  kind: FieldKind
  hint?: string
}

export interface PickCat {
  key: string
  name: string
  group: string
  /** 이 항목만의 칸 (견적 금액·연락처·주소·방문일은 모든 항목에 있음) */
  fields: PickField[]
  /** 결정하면 만들 확정 기록 종류 (Records KINDS) */
  rec: string
  /** 체크리스트 항목 */
  item: string
  /** 사진 칸 */
  slots?: [string, string][]
  /** 비교할 때 총액 계산 */
  total?: 'hall' | 'price'
  /** 박람회 종류 (빈 화면에 한 줄) */
  fair?: 'wedding' | 'sdm' | 'honeymoon' | 'appliance'
}

const M = (k: string, label: string, hint?: string): PickField => ({ k, label, kind: 'money', hint })
const N = (k: string, label: string, hint?: string): PickField => ({ k, label, kind: 'number', hint })
const T = (k: string, label: string, hint?: string): PickField => ({ k, label, kind: 'text', hint })

export const HALL_SLOTS: [string, string][] = [
  ['lobby', '로비'],
  ['ceremony', '예식홀'],
  ['bride', '신부대기실'],
  ['banquet', '연회장(식사)'],
  ['outside', '주차·외관'],
  ['quote', '견적서'],
  ['etc', '기타']
]

export const PICK_CATS: PickCat[] = [
  // 예식
  { key: 'hall', name: '웨딩홀', group: '예식', rec: 'venue', item: 'venue.contract', slots: HALL_SLOTS, total: 'hall', fair: 'wedding', fields: [M('meal', '식대(1인)'), N('minGuests', '보증 인원'), M('rental', '대관료'), T('times', '가능한 날짜·시간'), T('interval', '예식 간격', '앞뒤 예식과 몇 분'), T('mood', '분위기'), T('parking', '교통·주차')] },
  { key: 'planner', name: '웨딩플래너', group: '예식', rec: 'etc', item: 'budget.planner', fields: [M('fee', '수수료·동행비'), N('visits', '동행 횟수'), T('partners', '제휴 업체')] },
  { key: 'meeting', name: '상견례 식당', group: '예식', rec: 'etc', item: 'meeting.place', fields: [M('perPerson', '1인 가격'), T('room', '룸·좌석'), T('menu', '메뉴'), T('parking', '주차')] },
  { key: 'flower', name: '부케·꽃장식', group: '예식', rec: 'etc', item: 'ceremony.bouquet', fields: [T('style', '꽃 종류·느낌')] },
  { key: 'host', name: '사회자·축가', group: '예식', rec: 'etc', item: 'ceremony.host', fields: [M('fee', '사례비'), T('who', '누구(지인·전문)')] },
  { key: 'gift', name: '답례품', group: '예식', rec: 'etc', item: 'ceremony.gift', total: 'price', fields: [M('unit', '개당 가격'), N('qty', '수량')] },
  { key: 'invitation', name: '청첩장', group: '예식', rec: 'invitation', item: 'invitation.make', total: 'price', fields: [M('unit', '장당 가격'), N('qty', '수량'), T('sample', '샘플 신청')] },
  // 스드메
  { key: 'sdm', name: '스드메 패키지', group: '스드메', rec: 'sdm', item: 'sdm.contract', fair: 'sdm', fields: [T('includes', '포함 업체'), T('extras', '추가금 항목', '원본·헬퍼·얼리스타트·피팅비')] },
  { key: 'studio', name: '스튜디오', group: '스드메', rec: 'studio', item: 'sdm.studio', fair: 'sdm', fields: [T('pack', '촬영 구성', '컷 수·의상 벌수'), M('original', '원본 비용'), T('album', '앨범·액자')] },
  { key: 'dress', name: '드레스', group: '스드메', rec: 'dress', item: 'sdm.dress', fair: 'sdm', slots: [['sketch', '도안'], ['photo', '사진'], ['shop', '숍에서 준 사진']], fields: [M('fitting', '피팅비'), T('count', '촬영·본식 벌수'), T('style', '좋아한 라인')] },
  { key: 'makeup', name: '메이크업', group: '스드메', rec: 'makeup', item: 'sdm.makeup', fair: 'sdm', fields: [T('artist', '원장·실장'), M('early', '얼리스타트비'), T('parents', '혼주 메이크업')] },
  { key: 'snap', name: '본식 스냅·영상', group: '스드메', rec: 'snap', item: 'sdm.snap', fields: [T('cuts', '원본 컷 수'), T('video', '영상 포함'), T('delivery', '받는 때')] },
  // 예복·예물
  { key: 'suit', name: '신랑 예복', group: '예복·예물', rec: 'suit', item: 'attire.suit', fields: [T('type', '맞춤·대여'), T('includes', '셔츠·구두 포함')] },
  { key: 'hanbok', name: '한복', group: '예복·예물', rec: 'hanbok', item: 'attire.hanbok', fields: [T('type', '맞춤·대여'), T('parents', '혼주 한복 포함')] },
  { key: 'yemul', name: '예물(반지·시계)', group: '예복·예물', rec: 'yemul', item: 'gifts.yemul', fields: [T('items', '품목'), T('material', '소재·사이즈')] },
  { key: 'yedan', name: '예단·이바지·함', group: '예복·예물', rec: 'yedan', item: 'gifts.yedan', fields: [T('items', '품목')] },
  // 신혼
  { key: 'honeymoon', name: '신혼여행지', group: '신혼', rec: 'honeymoon', item: 'honeymoon.plan', fair: 'honeymoon', fields: [T('when', '기간'), T('flight', '항공 포함'), T('hotel', '숙소'), T('agency', '여행사')] },
  { key: 'house', name: '신혼집', group: '신혼', rec: 'house', item: 'home.house', fields: [M('deposit', '보증금·매매가'), M('monthly', '월세·관리비'), T('area', '면적·방'), T('commute', '출퇴근')] },
  { key: 'appliance', name: '혼수 가전', group: '신혼', rec: 'appliance', item: 'home.appliance', fair: 'appliance', fields: [T('items', '품목·모델'), T('delivery', '배송일')] },
  { key: 'furniture', name: '가구·침구', group: '신혼', rec: 'etc', item: 'home.furniture', fields: [T('items', '품목')] },
  { key: 'etc', name: '기타', group: '그 밖에', rec: 'etc', item: '', fields: [] }
]

export const COMMON_FIELDS: PickField[] = [M('price', '견적 금액', '총액 또는 대표 가격'), T('contact', '연락처·담당자'), T('address', '주소'), T('visit', '방문·상담일')]

export type VendorStatus = 'idea' | 'contact' | 'visited' | 'decided' | 'dropped'
export const STATUS_KO: Record<VendorStatus, string> = { idea: '후보', contact: '상담함', visited: '다녀옴', decided: '결정', dropped: '탈락' }

export function catOf(key: string | undefined | null): PickCat {
  return PICK_CATS.find((c) => c.key === key) ?? PICK_CATS[PICK_CATS.length - 1]
}

/** 예전 앨범 종류 → 항목 */
export function normCat(type: string | undefined | null): string {
  return PICK_CATS.some((c) => c.key === type) ? (type as string) : 'etc'
}
