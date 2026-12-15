import type { JSX } from 'react'
import { siteUrl } from '@shared/links'
import { useTools, type Tool } from '@/data/feeds'
import { Icon } from '@/common/icons'
import { toast } from '@/common/ui'
import { go } from '@/app/router'

/** 웨딩 도구 (기획서 3-15): app_tools.json 한 줄 = 메뉴 하나. inapp = 앱 안 창 · native = 앱에 옮긴 기능 · browser = 브라우저 */
const NATIVE: Record<string, () => void> = {
  'wedding-date': () => go('wedding-date'),
  'wedding-guestbook': () => go('tools/guestbook')
}

export function Tools({ rest }: { rest: string[] }): JSX.Element {
  const tools = useTools()
  if (rest[0] === 'guestbook') return <Guestbook />
  const open = (t: Tool): void => {
    if (t.open === 'native' && NATIVE[t.key]) return NATIVE[t.key]()
    const u = siteUrl(t.url, t.key === 'map' ? 'map' : 'tools')
    if (t.open === 'inapp') void window.api.openInApp(u, t.name)
    else void window.api.openExternal(u)
  }
  return (
    <div className="page">
      <div className="tool-grid">
        {tools.map((t) => (
          <button key={t.key} className="card pad tool-card" onClick={() => open(t)}>
            <div className="row">
              <b className="grow">{t.name}</b>
              {t.open === 'browser' && <Icon name="external" size={15} className="muted" />}
            </div>
            <span className="sub small">{t.desc}</span>
          </button>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 16 }}>
        웨딩엑스포(wedding-expo.kr)의 도구예요. 바깥 화살표가 있는 것은 브라우저로 열려요.
      </p>
    </div>
  )
}

function Guestbook(): JSX.Element {
  return (
    <div className="page">
      <button className="btn ghost small" style={{ marginBottom: 12 }} onClick={() => go('tools')}>
        <Icon name="chevronLeft" size={15} /> 웨딩 도구
      </button>
      <div className="grid2">
        <div className="card pad">
          <h3 style={{ marginBottom: 6 }}>축의금 장부·정산 요약 엑셀</h3>
          <p className="sub small">축의대에서 받은 축의금을 적고 식이 끝난 뒤 정산하는 엑셀 양식이에요. 앱의 하객·축의금 화면에 적은 것은 「엑셀로」 단추로 따로 받을 수 있어요.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary small" onClick={() => void window.api.formSave('wedding-guestbook.xlsx').then((f) => f && toast('저장했어요'))}>
              <Icon name="download" size={15} /> 저장
            </button>
            <button className="btn small" onClick={() => void window.api.formOpen('wedding-guestbook.xlsx')}>
              바로 열기
            </button>
          </div>
        </div>
        <div className="card pad">
          <h3 style={{ marginBottom: 6 }}>식권·주차권 인쇄 양식</h3>
          <p className="sub small">웨딩홀에서 식권·주차권을 주지 않을 때 직접 인쇄해서 쓰는 양식이에요. 열어서 바로 인쇄할 수 있어요.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary small" onClick={() => void window.api.formOpen('wedding-tickets.pdf')}>
              <Icon name="print" size={15} /> 열어서 인쇄
            </button>
            <button className="btn small" onClick={() => void window.api.formSave('wedding-tickets.pdf').then((f) => f && toast('저장했어요'))}>
              저장
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
