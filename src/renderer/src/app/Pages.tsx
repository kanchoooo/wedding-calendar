import type { JSX } from 'react'
import { PAGE_TITLE } from './menu'
import { Onboarding } from '@/pages/Onboarding'
import { Home } from '@/pages/Home'
import { Checklist } from '@/pages/Checklist'
import { Calendar } from '@/pages/Calendar'
import { WeddingDate } from '@/pages/WeddingDate'
import { Budget } from '@/pages/Budget'
import { Records } from '@/pages/Records'
import { Album } from '@/pages/Album'
import { Compare } from '@/pages/Compare'
import { Guests } from '@/pages/Guests'
import { Links } from '@/pages/Links'
import { Chat } from '@/pages/Chat'
import { Fairs } from '@/pages/Fairs'
import { Tools } from '@/pages/Tools'
import { Faq } from '@/pages/Faq'
import { Settings } from '@/pages/Settings'
import { Search } from '@/pages/Search'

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
    case 'album':
      return <Album rest={rest} />
    case 'compare':
      return <Compare rest={rest} />
    case 'guests':
      return <Guests />
    case 'links':
      return <Links rest={rest} />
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
