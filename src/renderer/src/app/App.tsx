import { useEffect, useState, type JSX } from 'react'
import type { PairInfo, SyncStatus } from '@shared/api'
import { Icon } from '@/common/icons'
import APP_ICON from '@/assets/app-icon.png'
import { getLocal, setLocal, useLocal } from '@/store/db'
import { go, useRoute } from './router'
import { MENU_BOTTOM, MENU_TOP, PAGE_TITLE } from './menu'
import { Pages } from './Pages'
import { ToastHost, isEnter } from '@/common/ui'
import { Mini } from '@/mini/Mini'
import { PetOverlay } from '@/pet/PetOverlay'

export function App(): JSX.Element {
  const [page, rest] = useRoute()
  const [pair, setPair] = useState<PairInfo | null>(null)
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [q, setQ] = useState('')
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    void window.api.pairInfo().then(setPair)
    void window.api.syncStatus().then(setSync)
    const a = window.api.onPairChange(setPair)
    const b = window.api.onSyncStatus(setSync)
    const c = window.api.onNavigate((r) => go(r))
    void window.api.chatUnread().then(setUnread)
    const d = window.api.onChatUnread(setUnread)
    if (!location.hash && getLocal().lastRoute && getLocal().lastRoute !== 'mini') go(getLocal().lastRoute)
    return () => {
      a()
      b()
      c()
      d()
    }
  }, [])
  useEffect(() => {
    if (page && page !== getLocal().lastRoute && page !== 'onboarding' && page !== 'mini' && page !== 'pet') void setLocal({ lastRoute: page })
  }, [page])

  const local = useLocal()
  if (page === 'mini') return <Mini rest={rest} />
  if (page === 'pet') {
    document.body.classList.add('pet-body')
    return <PetOverlay />
  }
  const onboarding = !local.onboarded
  if (onboarding || page === 'onboarding')
    return (
      <>
        <Pages page="onboarding" rest={[]} />
        <ToastHost />
      </>
    )

  return (
    <div className="shell">
      <aside className="side">
        <div className="side-top" />
        <div className="brand">
          <img className="brand-mark img" src={APP_ICON} alt="" />
          <div>
            <b>웨딩캘린더</b>
            <small>둘이 함께 쓰는 결혼 준비</small>
          </div>
        </div>
        <nav className="nav">
          {MENU_TOP.map((m) => (
            <button key={m.key} className={page === m.key ? 'on' : ''} onClick={() => go(m.key)}>
              <Icon name={m.icon} />
              {m.name}
              {m.key === 'chat' && unread > 0 && <span className="badge">{unread}</span>}
            </button>
          ))}
          <div className="nav-sep" />
          {MENU_BOTTOM.map((m) => (
            <button key={m.key} className={page === m.key || (m.key === 'tools' && page === 'wedding-date') ? 'on' : ''} onClick={() => go(m.key)}>
              <Icon name={m.icon} />
              {m.name}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main">
        <header className="topbar">
          <h1>{PAGE_TITLE[page] ?? ''}</h1>
          <div className="spacer" />
          <UpdatePill />
          <button className={`btn ghost small pet-toggle${local.petsOn ? ' on-pin' : ''}`} title={local.petsOn ? '바탕화면 캐릭터 숨기기' : '바탕화면 캐릭터 띄우기'} onClick={() => void setLocal({ petsOn: !local.petsOn, petsAuto: false })}>
            <Icon name="paw" size={15} /> {local.petsOn ? '캐릭터 켬' : '캐릭터 끔'}
          </button>
          <SyncPill pair={pair} sync={sync} />
          <div className="search-box">
            <Icon name="search" size={15} />
            <input
              placeholder="항목·FAQ·링크·메모 검색"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (isEnter(e) && q.trim()) go('search/' + encodeURIComponent(q.trim()))
              }}
            />
          </div>
        </header>
        <div className="main-scroll">
          <Pages page={page} rest={rest} />
        </div>
      </main>
      <ToastHost />
    </div>
  )
}

function SyncPill({ pair, sync }: { pair: PairInfo | null; sync: SyncStatus | null }): JSX.Element {
  let dot = ''
  let text = '상대와 연결하기'
  if (pair?.paired) {
    if (sync?.state === 'connected') {
      dot = 'on'
      text = '상대와 연결됨'
    } else {
      dot = 'wait'
      text = sync?.lastSync ? `${ago(sync.lastSync)} 맞춤` : '상대를 기다리는 중'
    }
  }
  return (
    <button className="sync-pill" onClick={() => go('settings/pair')} title="커플 연결">
      <span className={`sync-dot ${dot}`} />
      {text}
    </button>
  )
}

export function ago(t: number): string {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}시간 전`
  return `${Math.round(h / 24)}일 전`
}

/** 새 버전을 받아 두었으면 위쪽에 작게: 누르면 다시 시작하며 설치 (트레이 상주 앱이라 꺼질 일이 드묾) */
function UpdatePill(): JSX.Element | null {
  const [v, setV] = useState<string | null>(null)
  useEffect(() => {
    void window.api.updateStatus().then(setV)
    return window.api.onUpdateReady(setV)
  }, [])
  if (!v) return null
  return (
    <button className="btn small update-pill" title="저장한 것은 그대로 있어요" onClick={() => void window.api.updateInstall()}>
      새 버전 {v} · 다시 시작
    </button>
  )
}
