import { useState, type JSX } from 'react'
import { siteUrl } from '@shared/links'
import { addDays } from '@shared/date'
import { pickFairs, useFairs, type FaqItem } from '@/data/feeds'
import { todayYmd } from '@/store/db'
import { useProfile } from '@/store/profile'
import { FairLine } from './FairBox'
import { Icon } from './icons'

/**
 * FAQ 하나. 표시 규칙(2026-12-15 사용자 · 관제 관리자 견본 README):
 * 답 아래 날짜·근거 등급은 보이지 않는다. 공공기관 출처가 있는 문항만 「출처 ○○」.
 */
export function FaqAnswer({ item }: { item: FaqItem }): JSX.Element {
  // 관련 있을 때만 답 끝에 박람회 한 줄 (기획서 1절 7번)
  const fairs = useFairs()
  const p = useProfile()
  const today = todayYmd()
  const fair = item.fair_kind ? pickFairs(fairs, { from: today, to: addDays(today, 21), kinds: [item.fair_kind], region: p.region ?? null, limit: 1, long: true, place: 'faq' })[0] : undefined
  return (
    <div className="faq-a">
      {item.a.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {fair && (
        <div className="faq-fair">
          <span className="muted small">가까운 일정</span>
          <FairLine f={fair} place="faq" />
        </div>
      )}
      <div className="faq-foot">
        {item.sources.length > 0 && (
          <span className="muted small">
            출처{' '}
            {item.sources.map((s, i) => (
              <span key={i}>
                {i > 0 && ', '}
                <button className="linkbtn" onClick={() => void window.api.openExternal(s.url)}>
                  {s.title}
                </button>
              </span>
            ))}
          </span>
        )}
        {item.more && (
          <button className="linkbtn small" onClick={() => void window.api.openExternal(siteUrl(item.more, 'faq'))}>
            웨딩엑스포에서 자세히
          </button>
        )}
      </div>
    </div>
  )
}

export function FaqList({ items, openFirst }: { items: FaqItem[]; openFirst?: boolean }): JSX.Element {
  const [open, setOpen] = useState<string | null>(openFirst && items[0] ? items[0].id : null)
  return (
    <div className="faq-list">
      {items.map((it) => (
        <div key={it.id} className={`faq-item${open === it.id ? ' open' : ''}`}>
          <button className="faq-q" onClick={() => setOpen(open === it.id ? null : it.id)}>
            <span className="grow">{it.q}</span>
            <Icon name="chevronDown" size={16} />
          </button>
          {open === it.id && <FaqAnswer item={it} />}
        </div>
      ))}
    </div>
  )
}
