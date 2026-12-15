import type { IconName } from '@/common/icons'

export interface MenuItem {
  key: string
  name: string
  icon: IconName
}

/** 기획서 2절 왼쪽 메뉴 */
export const MENU_TOP: MenuItem[] = [
  { key: 'home', name: '대시보드', icon: 'home' },
  { key: 'calendar', name: '달력', icon: 'calendar' },
  { key: 'checklist', name: '체크리스트', icon: 'check' },
  { key: 'pick', name: '정하기', icon: 'compare' },
  { key: 'records', name: '확정 기록', icon: 'record' },
  { key: 'budget', name: '가계부', icon: 'budget' },
  { key: 'guests', name: '하객·축의금', icon: 'guests' },
  { key: 'chat', name: '대화', icon: 'chat' }
]

export const MENU_BOTTOM: MenuItem[] = [
  { key: 'fairs', name: '박람회 일정', icon: 'fair' },
  { key: 'tools', name: '웨딩 도구', icon: 'tools' },
  { key: 'faq', name: '궁금한 것', icon: 'faq' },
  { key: 'settings', name: '설정', icon: 'settings' }
]

export const PAGE_TITLE: Record<string, string> = {
  ...Object.fromEntries([...MENU_TOP, ...MENU_BOTTOM].map((m) => [m.key, m.name])),
  'wedding-date': '결혼 날짜 고르기',
  album: '정하기',
  compare: '정하기',
  links: '정하기',
  pick: '정하기 (업체 비교)',
  search: '검색'
}
