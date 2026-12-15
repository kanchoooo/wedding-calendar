import type { JSX } from 'react'
import { PAGE_TITLE } from './menu'
import { Onboarding } from '@/pages/Onboarding'
import { Home } from '@/pages/Home'
import { Checklist } from '@/pages/Checklist'
import { Calendar } from '@/pages/Calendar'
import { WeddingDate } from '@/pages/WeddingDate'
import { Budget } from '@/pages/Budget'
import { Records } from '@/pages/Records'
import { Guests } from '@/pages/Guests'
import { Chat } from '@/pages/Chat'
import { Fairs } from '@/pages/Fairs'
import { Tools } from '@/pages/Tools'
import { Faq } from '@/pages/Faq'
import { Settings } from '@/pages/Settings'
import { Search } from '@/pages/Search'
import { Pick, catForItem } from '@/pages/Pick'
import { normCat } from '@/data/pick'
import { db } from '@/store/db'
import { go } from './router'
import { useEffect } from 'react'

/** 화면 고르기 */
export function Pages({ page, rest }: { page: string; rest: string[] }): JSX.Element {
  switch (page) {
    case 'onboarding':
      return <Onboarding />
    case 'home':
      return <Home />
    case 'checklist':
      return <Checklist rest={rest} />
    case 'calendar':
      return <Calendar />
    case 'wedding-date':
      return <WeddingDate />
    case 'budget':
      return <Budget rest={rest} />
    case 'records':
      return <Records rest={rest} />
    case 'pick':
      return <Pick rest={rest} />
    case 'album':
    case 'compare':
    case 'links':
      return <Redirect page={page} rest={rest} />
    case 'guests':
      return <Guests />
    case 'chat':
      return <Chat />
    case 'fairs':
      return <Fairs />
    case 'tools':
      return <Tools rest={rest} />
    case 'faq':
      return <Faq />
    case 'settings':
      return <Settings rest={rest} />
    case 'search':
      return <Search q={rest.join('/')} />
    default:
      return (
        <div className="page">
          <div className="card pad">
            <div className="empty">
              <b>{PAGE_TITLE[page] ?? page}</b>
              <span>이 화면은 곧 채워져요.</span>
            </div>
          </div>
        </div>
      )
  }
}

/** 예전 앨범·비교·링크 주소 → 정하기 */
function Redirect({ page, rest }: { page: string; rest: string[] }): JSX.Element {
  useEffect(() => {
    const r = rest[0] ?? ''
    const m = /^new:(.+)$/.exec(r)
    if (m) return go('pick/' + (catForItem(m[1]) ?? ''))
    if (page === 'album' && r) {
      const a = db.row<{ type?: string }>('albums', r)
      return go(a ? `pick/${normCat(a.type)}/${r}` : 'pick')
    }
    go('pick')
  }, [page, rest.join('/')])
  return <div className="page" />
}
