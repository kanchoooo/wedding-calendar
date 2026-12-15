/** 앱 밖으로 나가는 주소 (CLAUDE.md 3절) */
export const SITE = 'https://wedding-expo.kr'
export const MORE_APPS_URL = 'https://easyticket.co.kr/apps'
export const INSTAGRAM_URL = 'https://www.instagram.com/easyticket.co.kr/'
export const PRIVACY_URL = SITE + '/app/privacy'

/** 앱 → 사이트 링크에는 모두 utm 을 붙인다 (기획서 4절) */
export type UtmPlace = 'home' | 'calendar' | 'checklist' | 'album' | 'date_tool' | 'faq' | 'fair_list' | 'map' | 'tools' | 'menu' | 'settings'

export function siteUrl(path: string, place: UtmPlace): string {
  const url = new URL(path.startsWith('http') ? path : SITE + (path.startsWith('/') ? path : '/' + path))
  if (url.hostname.endsWith('wedding-expo.kr')) {
    url.searchParams.set('utm_source', 'wedding_calendar')
    url.searchParams.set('utm_medium', 'app')
    url.searchParams.set('utm_campaign', place)
  }
  return url.toString()
}
