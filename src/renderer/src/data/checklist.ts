/**
 * 기본 체크리스트 (기획서 3-5 · 80항목 · 13단계)
 * - 항목 id 는 바뀌지 않는다(상대와 맞출 때 열쇠). 사용자가 고친 칸만 기록(checklist 모음)에 남는다.
 * - faq: 웨딩엑스포 faq.json 의 checklist 키 (관제 관리자 견본 README 목록과 같음) → 항목에 FAQ 가 붙는다.
 * - from/to: 결혼식 며칠 전부터 며칠 전까지 (음수 = 결혼식 뒤)
 * - fair: 이 항목을 열면 보여 줄 박람회 종류 (기획서 1절 4번)
 */
export type Owner = 'both' | 'groom' | 'bride' | 'parents'
export type Status = 'todo' | 'doing' | 'done' | 'skip'
export type FairKind = 'wedding' | 'sdm' | 'honeymoon' | 'appliance'

export interface Stage {
  key: string
  name: string
}

export const STAGES: Stage[] = [
  { key: 'budget', name: '예산·일정' },
  { key: 'meeting', name: '상견례' },
  { key: 'venue', name: '웨딩홀' },
  { key: 'sdm', name: '스드메' },
  { key: 'attire', name: '예복·한복' },
  { key: 'gifts', name: '예물·예단·함·폐백' },
  { key: 'invitation', name: '청첩장' },
  { key: 'honeymoon', name: '신혼여행' },
  { key: 'home', name: '신혼집·혼수' },
  { key: 'ceremony', name: '본식 준비' },
  { key: 'day', name: '식 당일' },
  { key: 'after', name: '식 후' },
  { key: 'legal', name: '혼인신고·행정' }
]

export interface BaseItem {
  id: string
  stage: string
  title: string
  from: number
  to: number
  owner: Owner
  faq?: string
  fair?: FairKind
  /** 짧은 도움말 (해요체) */
  tip?: string
}

const I = (id: string, title: string, from: number, to: number, owner: Owner, faq?: string, fair?: FairKind, tip?: string): BaseItem => ({
  id,
  stage: id.split('.')[0],
  title,
  from,
  to,
  owner,
  faq,
  fair,
  tip
})

export const BASE_ITEMS: BaseItem[] = [
  // 예산·일정
  I('budget.plan', '결혼 시기와 예산 범위 정하기', 420, 330, 'both', 'budget.plan', undefined, '총액 상한부터 정하고 큰 항목(집·홀) 먼저 나눠 보세요.'),
  I('budget.date', '결혼 날짜 후보 고르기', 420, 330, 'both', 'budget.plan', undefined, '웨딩 도구의 결혼 날짜 고르기에서 후보를 찜하고 둘이 투표해 보세요.'),
  I('budget.share', '양가 분담 방식 이야기하기', 400, 320, 'both', 'budget.share'),
  I('budget.book', '결혼 준비 통장·가계부 만들기', 380, 320, 'both', 'budget.share'),
  I('budget.guests', '예상 하객 수 세기', 380, 320, 'both', 'ceremony.guests', undefined, '하객 수가 홀 크기와 식대 총액을 정해요.'),
  I('budget.planner', '플래너를 쓸지 직접 할지 정하기', 360, 300, 'both', 'sdm.contract'),
  I('budget.card', '결혼 준비용 카드·할인 혜택 알아보기', 360, 290, 'both', 'budget.share'),
  // 상견례
  I('meeting.greet', '양가 부모님께 인사드리기', 450, 360, 'both', 'meeting.sanggyeonrye'),
  I('meeting.place', '상견례 장소 예약', 400, 340, 'both', 'meeting.sanggyeonrye'),
  I('meeting.gift', '상견례 선물 준비', 380, 330, 'both', 'meeting.sanggyeonrye'),
  I('meeting.day', '상견례 하기', 370, 320, 'both', 'meeting.sanggyeonrye'),
  // 웨딩홀
  I('venue.list', '웨딩홀 후보 찾기', 400, 330, 'both', 'venue.tour', 'wedding'),
  I('venue.fair', '웨딩박람회에서 홀 견적 비교', 400, 300, 'both', 'venue.tour', 'wedding', '여러 홀 조건을 한자리에서 들어 보면 값의 기준이 빨리 잡혀요.'),
  I('venue.tour', '웨딩홀 투어', 365, 300, 'both', 'venue.tour', 'wedding', '앨범에서 홀마다 사진과 현장 질문 답을 같이 남겨 두세요.'),
  I('venue.compare', '홀 견적 비교·정리', 330, 290, 'both', 'venue.contract', undefined, '비교 보드에 2~4곳을 나란히 놓고 총액을 비교해 보세요.'),
  I('venue.contract', '웨딩홀 계약', 320, 280, 'both', 'venue.contract', undefined, '계약 전 확인 카드(위약금·추가금·철회)를 꼭 읽어 보세요.'),
  I('venue.decor', '꽃장식·연출 옵션 정하기', 120, 45, 'both', 'venue.contract'),
  I('venue.menu', '시식하고 메뉴 정하기', 90, 60, 'both', 'ceremony.meal'),
  I('venue.count', '보증 인원 확정', 30, 20, 'both', 'venue.contract'),
  I('venue.final', '웨딩홀 잔금·최종 확인', 14, 3, 'both', 'venue.day'),
  // 스드메
  I('sdm.studio', '스튜디오 고르기', 300, 240, 'both', 'sdm.studio', 'sdm'),
  I('sdm.dress', '드레스숍 고르기', 300, 240, 'both', 'sdm.dress', 'sdm'),
  I('sdm.makeup', '메이크업숍 고르기', 300, 240, 'both', 'sdm.makeup', 'sdm'),
  I('sdm.contract', '스드메 계약', 270, 210, 'both', 'sdm.contract', 'sdm', '추가금 목록(원본·헬퍼·얼리스타트·피팅비)을 계약서에 적어 두세요.'),
  I('sdm.snap', '본식 스냅·영상 예약', 240, 150, 'both', 'sdm.studio'),
  I('sdm.dresstour', '촬영 드레스 투어', 200, 150, 'both', 'sdm.dress', undefined, '촬영이 안 되는 숍이 많아요. 앨범의 드레스 도안 틀에 그려 두세요.'),
  I('sdm.shoot', '웨딩 촬영', 180, 100, 'both', 'sdm.studio'),
  I('sdm.skin', '피부·몸 관리 시작', 150, 30, 'both', 'sdm.makeup'),
  I('sdm.select', '촬영 사진 고르기', 120, 70, 'both', 'sdm.studio'),
  I('sdm.maindress', '본식 드레스 고르기·가봉', 60, 20, 'bride', 'sdm.dress'),
  // 예복·한복
  I('attire.suit', '신랑 예복 맞추기', 120, 60, 'groom', 'attire.suit'),
  I('attire.hanbok', '한복 대여·맞춤', 120, 45, 'both', 'attire.hanbok'),
  I('attire.parents', '혼주 한복·옷 정하기', 90, 40, 'parents', 'attire.hanbok'),
  I('attire.shoes', '구두·소품 준비', 60, 20, 'both', 'attire.suit'),
  // 예물·예단·함·폐백
  I('gifts.yemul', '예물 고르기', 150, 90, 'both', 'gifts.yemul'),
  I('gifts.yedan', '예단을 할지 정하기', 150, 90, 'both', 'gifts.yedan'),
  I('gifts.yedansend', '예단 보내기', 90, 45, 'parents', 'gifts.yedan'),
  I('gifts.pyebaek', '폐백·이바지 정하기', 90, 30, 'parents', 'gifts.pyebaek'),
  I('gifts.ham', '함 들이기 정하기', 60, 20, 'parents', 'gifts.ham'),
  // 청첩장
  I('invitation.list', '청첩장 받을 사람 명단', 120, 80, 'both', 'invitation.send', undefined, '하객·축의금 화면에 신랑측·신부측 명단을 같이 적어 보세요.'),
  I('invitation.make', '종이 청첩장 주문', 100, 60, 'both', 'invitation.make'),
  I('invitation.mobile', '모바일 청첩장 만들기', 70, 40, 'both', 'invitation.mobile'),
  I('invitation.meet', '청첩장 모임', 50, 14, 'both', 'invitation.send'),
  I('invitation.send', '청첩장 돌리기', 45, 21, 'both', 'invitation.send', undefined, '종이 청첩장은 4~6주 전, 모바일 청첩장은 3~4주 전이 흔해요.'),
  // 신혼여행
  I('honeymoon.plan', '신혼여행지 정하기', 240, 150, 'both', 'honeymoon.plan', 'honeymoon'),
  I('honeymoon.book', '항공·숙소 예약', 200, 120, 'both', 'honeymoon.book', 'honeymoon'),
  I('honeymoon.passport', '여권 만료일 확인', 200, 120, 'both', 'honeymoon.book', undefined, '나라마다 남은 기간이 6개월 넘게 필요한 곳이 많아요.'),
  I('honeymoon.leave', '결혼·신혼여행 휴가 신청', 90, 30, 'both', 'honeymoon.plan'),
  I('honeymoon.pack', '짐·환전·여행자 보험', 14, 3, 'both', 'honeymoon.book'),
  // 신혼집·혼수
  I('home.loan', '신혼부부 대출·청약 알아보기', 330, 150, 'both', 'home.loan'),
  I('home.house', '신혼집 정하기', 300, 120, 'both', 'home.house'),
  I('home.appliance', '혼수 가전 고르기', 150, 60, 'both', 'home.appliance', 'appliance'),
  I('home.furniture', '가구·생활용품', 120, 40, 'both', 'home.appliance'),
  I('home.move', '이사·입주', 60, 7, 'both', 'home.house'),
  // 본식 준비
  I('ceremony.host', '사회자 부탁', 90, 60, 'both', 'ceremony.host'),
  I('ceremony.song', '축가 부탁', 90, 60, 'both', 'ceremony.song'),
  I('ceremony.order', '식순·주례·성혼선언문 정하기', 60, 21, 'both', 'ceremony.day'),
  I('ceremony.bouquet', '부케 정하기', 60, 21, 'bride', 'ceremony.bouquet'),
  I('ceremony.gift', '답례품 정하기', 60, 21, 'both', 'ceremony.guests'),
  I('ceremony.helpers', '축의대·가방 도와줄 사람 부탁', 45, 14, 'both', 'ceremony.guests'),
  I('ceremony.parents', '양가 부모님 역할 정하기(화촉·인사)', 45, 14, 'both', 'ceremony.day'),
  I('ceremony.seat', '하객 참석 예상 정리', 30, 10, 'both', 'ceremony.guests'),
  I('ceremony.tickets', '식권·주차권 준비', 30, 7, 'both', 'ceremony.meal', undefined, '웨딩 도구의 축의대 양식에서 식권·주차권을 바로 출력할 수 있어요.'),
  I('ceremony.rehearsal', '본식 리허설·동선 확인', 14, 3, 'both', 'ceremony.day'),
  I('ceremony.pay', '업체 잔금·사례비 봉투 준비', 10, 2, 'both', 'money.cost'),
  // 식 당일
  I('day.bring', '당일 준비물 챙기기', 3, 1, 'both', 'ceremony.day'),
  I('day.makeup', '메이크업 받기', 0, 0, 'both', 'ceremony.day'),
  I('day.guestbook', '축의대 장부·축의금 받기', 0, 0, 'parents', 'money.gift'),
  I('day.photo', '원판 사진·폐백', 0, 0, 'both', 'ceremony.day'),
  I('day.settle', '당일 정산', 0, 0, 'parents', 'after.settle'),
  // 식 후
  I('after.return', '대여 물품 반납', -1, -7, 'both', 'after.settle'),
  I('after.gift', '축의금 정리', -1, -14, 'both', 'money.gift'),
  I('after.thanks', '감사 인사·연락', -3, -30, 'both', 'after.thanks'),
  I('after.settle', '지출 최종 정산', -7, -30, 'both', 'after.settle'),
  I('after.album', '앨범·영상 받기', -30, -120, 'both', 'after.settle'),
  // 혼인신고·행정
  I('legal.support', '신혼부부 지원 제도 알아보기', 300, -90, 'both', 'legal.support'),
  I('legal.tax', '결혼 자금 증여·세금 혜택 확인', 120, -90, 'both', 'legal.tax'),
  I('legal.address', '전입신고·주소 옮기기', 7, -14, 'both', 'legal.report'),
  I('legal.report', '혼인신고', -1, -60, 'both', 'legal.report'),
  I('legal.insurance', '건강보험·회사 가족 등록', -7, -60, 'both', 'legal.report')
]

export const STATUS_KO: Record<Status, string> = { todo: '할 일', doing: '알아보는 중', done: '확정', skip: '안 함' }
export const OWNER_KO: Record<Owner, string> = { both: '둘이', groom: '신랑', bride: '신부', parents: '양가' }
