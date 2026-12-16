import { Fragment, useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react'
import type { PairInfo, SyncStatus } from '@shared/api'
import { fmtLong, today as ymdToday } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, setLocal, useLocal, useRows } from '@/store/db'
import { me, partnerName, setProfile, useProfile, type Profile } from '@/store/profile'
import { Icon } from '@/common/icons'
import { Modal, toast, isEnter } from '@/common/ui'
import { josa, stampKo } from '@/common/format'
import { go } from '@/app/router'
import type { CommentRow } from '@/common/Comments'
import { useCheckItems } from '@/pages/Checklist'
import { sameUrl } from '@/pages/Pick'
import { EMOJI_TABS, isBigEmoji, REACTIONS } from './emoji'
import { STICKER_SETS, STICKERS, stickerUrl } from '@/common/art'

/**
 * 대화방 (chat 모음 · 쌓기만) · 기획서 3-12 + 사용자 요청(2026-12-15): 채팅방처럼
 * 프로필 사진·배경 · 이모티콘 · 공감 · 답장 · 링크 미리보기(누르면 바로 열림) · 사진 여러 장·붙여넣기·끌어다 놓기 ·
 * 입력 중 · 날짜 구분선 · 안 읽은 곳 · 검색 · 사진 모아보기 · 공지 고정 · 복사·지우기 · 안 읽음 숫자
 * 큰 창의 「대화」와 따로 뜨는 대화 창(compact)이 같은 부품을 쓴다.
 */
export interface Msg {
  text?: string
  by?: string
  kind?: 'text' | 'photo' | 'item' | 'link' | 'sticker'
  ref?: string | null
  refs?: string[]
  label?: string | null
  reply?: string | null
  lp?: { url: string; title: string; image: string | null; site: string } | null
  deleted?: boolean
  [k: `react.${string}`]: string | null | undefined
}
interface Vote {
  q?: string
  options?: { id: string; label: string }[]
  by?: string
  closed?: boolean
  [k: `v.${string}`]: string | null | undefined
}
type Item = { key: string; t: number; by: string; kind: 'msg' | 'vote' | 'cmt'; m?: Msg & { id: string; _t: number }; v?: Vote & { id: string }; c?: CommentRow & { id: string } }

const URL_RE = /https?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]]/g
const BG: Record<string, string> = { plain: 'var(--bg)', rose: '#f7e9ea', sage: '#e8efe7', sky: '#e7eef6', cream: '#f8f1e3', night: '#2f2a33' }
const BG_KO: Record<string, string> = { plain: '기본', rose: '장미', sage: '세이지', sky: '하늘', cream: '크림', night: '밤' }

export function ChatRoom({ compact = false }: { compact?: boolean }): JSX.Element {
  const p = useProfile()
  const local = useLocal()
  const msgs = useRows<Msg>('chat')
  const votes = useRows<Vote>('votes')
  const comments = useRows<CommentRow>('comments')
  const [pair, setPair] = useState<PairInfo | null>(null)
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [typingAt, setTypingAt] = useState(0)
  const [replyTo, setReplyTo] = useState<(Msg & { id: string }) | null>(null)
  const [q, setQ] = useState<string | null>(null)
  const [viewer, setViewer] = useState<{ ids: string[]; i: number } | null>(null)
  const [panel, setPanel] = useState<'gallery' | 'settings' | 'vote' | 'item' | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const myDev = db.dev
  const partnerDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${myDev}`)?.slice(4) ?? null
  const myReadAt = (p as unknown as Record<string, number>)[`readAt.${myDev}`] ?? 0
  const partnerReadAt = partnerDev ? ((p as unknown as Record<string, number>)[`readAt.${partnerDev}`] ?? 0) : 0
  const [unreadFrom] = useState(myReadAt)
  const [, tick] = useState(0)

  useEffect(() => {
    void window.api.pairInfo().then(setPair)
    void window.api.syncStatus().then(setSync)
    const a = window.api.onPairChange(setPair)
    const b = window.api.onSyncStatus(setSync)
    const c = window.api.onPartnerTyping((at) => setTypingAt(at))
    const d = window.api.onMediaReady(() => tick((n) => n + 1))
    return () => {
      a()
      b()
      c()
      d()
    }
  }, [])
  useEffect(() => {
    if (!typingAt) return
    const t = setTimeout(() => setTypingAt(0), 4500)
    return () => clearTimeout(t)
  }, [typingAt])

  const items: Item[] = useMemo(() => {
    const out: Item[] = [
      ...msgs.map((m) => ({ key: 'm' + m.id, t: created(m), by: m.by ?? '', kind: 'msg' as const, m })),
      ...votes.map((v) => ({ key: 'v' + v.id, t: created(v), by: v.by ?? '', kind: 'vote' as const, v })),
      ...comments.map((c) => ({ key: 'c' + c.id, t: created(c), by: c.by, kind: 'cmt' as const, c }))
    ]
    return out.sort((a, b) => a.t - b.t)
  }, [msgs, votes, comments])

  const shown = q?.trim() ? items.filter((x) => (x.m?.text ?? x.v?.q ?? x.c?.text ?? '').toLowerCase().includes(q.trim().toLowerCase())) : items
  const lastT = items.length ? items[items.length - 1].t : 0

  // 맨 아래면 따라 내려가고, 보고 있으면 읽음 표시
  useEffect(() => {
    const el = listRef.current
    if (el && atBottom.current && !q) el.scrollTop = el.scrollHeight
  }, [shown.length, typingAt, q])
  useEffect(() => {
    const mark = (): void => {
      if (document.hasFocus() && lastT > myReadAt && !q) void setProfile({ [`readAt.${myDev}`]: lastT })
    }
    mark()
    window.addEventListener('focus', mark)
    return () => window.removeEventListener('focus', mark)
  }, [lastT, myReadAt, q, myDev])

  const send = async (text: string, extra: Record<string, Json> = {}): Promise<void> => {
    const id = newId()
    const urls = text.match(URL_RE) ?? []
    await db.set('chat', id, { text: text.slice(0, 4000), by: myDev, kind: 'text', reply: replyTo?.id ?? null, ...extra })
    setReplyTo(null)
    atBottom.current = true
    if (urls[0]) {
      const lp = await window.api.linkPreview(urls[0])
      if (lp) await db.set('chat', id, { lp: { url: urls[0], title: lp.title, image: lp.image, site: lp.site } })
    }
  }
  const sendPhotos = async (ids: string[]): Promise<void> => {
    if (!ids.length) return
    await db.set('chat', newId(), { by: myDev, kind: 'photo', refs: ids.slice(0, 30), text: '', reply: replyTo?.id ?? null })
    setReplyTo(null)
    atBottom.current = true
  }
  const pickPhotos = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (paths.length) await sendPhotos(await window.api.mediaAdd('chat', paths))
  }
  const addFiles = async (files: File[]): Promise<void> => {
    const imgs = files.filter((f) => /^image\//.test(f.type) || /\.(heic|heif|pdf)$/i.test(f.name))
    const ids: string[] = []
    for (const f of imgs.slice(0, 30)) ids.push(await window.api.mediaAddData('chat', f.name || `붙여넣기-${Date.now()}.png`, new Uint8Array(await f.arrayBuffer())))
    await sendPhotos(ids)
  }

  const pinned = typeof (p as unknown as Record<string, unknown>).chatPin === 'string' ? msgs.find((m) => m.id === (p as unknown as Record<string, string>).chatPin) : undefined
  const bg = local.chatBg?.startsWith('photo:') ? { backgroundImage: `url(${window.api.mediaUrl(local.chatBg.slice(6))})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: BG[local.chatBg] ?? BG.plain }
  const dark = local.chatBg === 'night'
  const connected = sync?.state === 'connected'
  const partnerTyping = typingAt && Date.now() - typingAt < 4500

  return (
    <div className={`room${compact ? ' compact' : ''}${dark ? ' dark' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), void addFiles([...e.dataTransfer.files]))}>
      <div className="room-head">
        <Avatar dev={partnerDev} p={p} size={34} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="ellipsis" style={{ display: 'block' }}>
            {partnerName(p)}
          </b>
          <span className="small muted">{partnerTyping ? '입력 중' : !pair?.paired ? '아직 연결하지 않았어요' : connected ? '연결됨' : sync?.lastSync ? '상대 PC 가 꺼져 있어요. 다음에 켜질 때 전달돼요' : '상대를 기다리는 중'}</span>
        </div>
        {q === null ? (
          <button className="btn ghost icon" title="대화 찾기" onClick={() => setQ('')}>
            <Icon name="search" />
          </button>
        ) : (
          <div className="row" style={{ gap: 4 }}>
            <input className="input" style={{ width: compact ? 140 : 200, height: 30 }} autoFocus value={q} placeholder="대화 찾기" onChange={(e) => setQ(e.target.value)} />
            <button className="btn ghost icon" onClick={() => setQ(null)} aria-label="찾기 닫기">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        <button className="btn ghost icon" title="사진 모아보기" onClick={() => setPanel('gallery')}>
          <Icon name="album" />
        </button>
        <button className="btn ghost icon" title="대화방 꾸미기" onClick={() => setPanel('settings')}>
          <Icon name="settings" />
        </button>
        {compact ? (
          <>
            <button
              className={`btn ghost icon${local.chatOnTop ? ' on-pin' : ''}`}
              title={local.chatOnTop ? '항상 위 끄기' : '항상 위에 두기'}
              onClick={() => {
                void setLocal({ chatOnTop: !local.chatOnTop })
                void window.api.chatOnTop(!local.chatOnTop)
              }}
            >
              <Icon name="pin" />
            </button>
            <button className="btn ghost icon" title="큰 창 열기" onClick={() => void window.api.showMain('chat')}>
              <Icon name="external" />
            </button>
          </>
        ) : (
          <button className="btn ghost small" onClick={() => void window.api.openChatWindow()}>
            <Icon name="external" size={15} /> 따로 띄우기
          </button>
        )}
      </div>
      {pinned && !pinned.deleted && (
        <button className="room-pin" onClick={() => document.getElementById('msg-' + pinned.id)?.scrollIntoView({ block: 'center' })}>
          <Icon name="pin" size={14} />
          <span className="grow ellipsis">{pinned.text || '사진'}</span>
          <span
            className="muted small"
            onClick={(e) => {
              e.stopPropagation()
              void setProfile({ chatPin: null })
            }}
          >
            내리기
          </span>
        </button>
      )}
      <div
        className="room-list"
        style={bg}
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
        }}
      >
        {shown.length === 0 && (
          <div className="room-empty">
            {q ? (
              <span>찾는 대화가 없어요</span>
            ) : (
              <>
                <img src={new URL('../assets/empty-chat.png', import.meta.url).href} alt="" style={{ width: 150, height: 150, borderRadius: 20 }} />
                <b>{josa(partnerName(p), '과', '와')} 결혼 준비 이야기를 나눠요</b>
                <span>글·사진·링크·이모티콘을 보내고, 체크리스트 항목을 카드로 보내거나 투표를 할 수 있어요. 사진은 붙여 넣거나 끌어다 놓아도 돼요.</span>
              </>
            )}
          </div>
        )}
        {shown.map((x, i) => {
          const prev = shown[i - 1]
          const day = ymdOf(x.t)
          const newDay = !prev || ymdOf(prev.t) !== day
          const showUnread = !q && unreadFrom > 0 && x.by !== myDev && x.t > unreadFrom && (!prev || prev.t <= unreadFrom)
          const mine = x.by === myDev
          const grouped = !newDay && prev && prev.by === x.by && x.t - prev.t < 5 * 60000 && prev.kind === 'msg'
          return (
            <Fragment key={x.key}>
              {newDay && <div className="room-day">{fmtLong(day)}</div>}
              {showUnread && <div className="room-unread">여기부터 안 읽었어요</div>}
              <div className={`mrow${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}`} id={x.m ? 'msg-' + x.m.id : undefined}>
                {!mine && <div className="mav">{!grouped && <Avatar dev={x.by} p={p} size={32} />}</div>}
                <div className="mcol">
                  {!mine && !grouped && <span className="mname">{nameOf(x.by, p)}</span>}
                  <div className="mline">
                    {x.kind === 'msg' && x.m && <MsgBubble m={x.m} mine={mine} msgs={msgs} p={p} q={q} onReply={() => setReplyTo(x.m!)} onOpen={(ids, i) => setViewer({ ids, i })} />}
                    {x.kind === 'vote' && x.v && <VoteBubble v={x.v} p={p} />}
                    {x.kind === 'cmt' && x.c && (
                      <button className="bub cmt-bub" onClick={() => openTarget(x.c!.target)}>
                        <span className="muted small">{x.c.label ? `「${x.c.label}」에 댓글` : '댓글'}</span>
                        <div>{x.c.text}</div>
                      </button>
                    )}
                    <span className="mmeta">
                      {mine && partnerDev && pair?.paired && (x.t > (sync?.deliveredUpTo ?? 0) ? <em className="pend">전달 대기</em> : x.t > partnerReadAt ? <em className="one">1</em> : null)}
                      <span>{stampKo(x.t).replace(/^\d+월 \d+일 /, '')}</span>
                    </span>
                  </div>
                </div>
              </div>
            </Fragment>
          )
        })}
        {partnerTyping ? (
          <div className="mrow">
            <div className="mav">
              <Avatar dev={partnerDev} p={p} size={32} />
            </div>
            <div className="bub typing">
              <i />
              <i />
              <i />
            </div>
          </div>
        ) : null}
      </div>
      <Composer
        compact={compact}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSend={send}
        onSticker={(ref) => void db.set('chat', newId(), { by: myDev, kind: 'sticker', ref, text: '', reply: replyTo?.id ?? null }).then(() => (setReplyTo(null), (atBottom.current = true)))}
        onPickPhotos={() => void pickPhotos()}
        onFiles={(f) => void addFiles(f)}
        onVote={() => setPanel('vote')}
        onItem={() => setPanel('item')}
        p={p}
      />
      {viewer && <Viewer ids={viewer.ids} start={viewer.i} onClose={() => setViewer(null)} />}
      {panel === 'gallery' && <Gallery msgs={msgs} onClose={() => setPanel(null)} onOpen={(ids, i) => setViewer({ ids, i })} />}
      {panel === 'settings' && <RoomSettings p={p} onClose={() => setPanel(null)} />}
      {panel === 'vote' && <NewVote onClose={() => setPanel(null)} />}
      {panel === 'item' && <ShareItem onClose={() => setPanel(null)} />}
    </div>
  )
}

function created(r: { id: string; _t?: number }): number {
  // 줄 순서는 처음 만든 시각으로 (공감·지우기로 _t 가 바뀌어도 자리가 안 바뀌게)
  const d = db.state.cols.chat[r.id] ?? db.state.cols.votes[r.id] ?? db.state.cols.comments[r.id]
  if (!d) return r._t ?? 0
  let t = Infinity
  for (const m of Object.values(d.m)) t = Math.min(t, m[0])
  return t === Infinity ? (r._t ?? 0) : t
}

function ymdOf(t: number): string {
  return ymdToday(new Date(t))
}

function nameOf(dev: string, p: Profile): string {
  if (dev === db.dev) return me(p)?.name || '나'
  return ((p as unknown as Record<string, { name?: string }>)[`who.${dev}`]?.name ?? partnerName(p)) || '상대'
}

export function Avatar({ dev, p, size = 32 }: { dev: string | null; p: Profile; size?: number }): JSX.Element {
  const photo = dev ? (p as unknown as Record<string, string | undefined>)[`avatar.${dev}`] : undefined
  const name = dev ? nameOf(dev, p) : '상대'
  const mine = dev === db.dev
  return photo ? (
    <img className="avatar" src={window.api.mediaUrl(photo, true)} alt="" style={{ width: size, height: size }} />
  ) : (
    <span className={`avatar avatar-ph${mine ? ' me' : ''}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {name.slice(0, 1)}
    </span>
  )
}

function openTarget(target: string): void {
  const [k, id] = target.split(':')
  const route = k === 'checklist' ? 'checklist/' + id : k === 'photo' ? 'album/' + (db.row<{ album?: string }>('photos', id)?.album ?? '') : null
  if (!route) return
  if (location.hash.startsWith('#mini')) void window.api.showMain(route)
  else go(route)
}

/** 글 안의 링크를 누르면 바로 열리게, 찾는 말은 표시 */
function Linkified({ text, q }: { text: string; q: string | null }): JSX.Element {
  const parts: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    if (m.index! > last) parts.push(<Mark key={last} s={text.slice(last, m.index)} q={q} />)
    const u = m[0]
    parts.push(
      <a key={'u' + m.index} href={u} className="mlink" onClick={(e) => (e.preventDefault(), void window.api.openExternal(u))}>
        {u}
      </a>
    )
    last = m.index! + u.length
  }
  if (last < text.length) parts.push(<Mark key={last} s={text.slice(last)} q={q} />)
  return <>{parts}</>
}

function Mark({ s, q }: { s: string; q: string | null }): JSX.Element {
  const k = q?.trim()
  if (!k) return <>{s}</>
  const i = s.toLowerCase().indexOf(k.toLowerCase())
  if (i < 0) return <>{s}</>
  return (
    <>
      {s.slice(0, i)}
      <mark>{s.slice(i, i + k.length)}</mark>
      {s.slice(i + k.length)}
    </>
  )
}

function MsgBubble({ m, mine, msgs, p, q, onReply, onOpen }: { m: Msg & { id: string }; mine: boolean; msgs: (Msg & { id: string })[]; p: Profile; q: string | null; onReply: () => void; onOpen: (ids: string[], i: number) => void }): JSX.Element {
  const [react, setReact] = useState(false)
  const refs = m.refs ?? (m.ref && m.kind === 'photo' ? [m.ref] : [])
  const reply = m.reply ? msgs.find((x) => x.id === m.reply) : null
  const reactions = Object.entries(m).filter(([k, v]) => k.startsWith('react.') && typeof v === 'string' && v) as [string, string][]
  const big = m.kind === 'text' && isBigEmoji(m.text) && !reply
  const urls = m.text?.match(URL_RE) ?? []
  const toggle = (e: string): void => {
    void db.set('chat', m.id, { [`react.${db.dev}`]: m[`react.${db.dev}`] === e ? null : e })
    setReact(false)
  }
  if (m.deleted) return <div className="bub deleted">지운 메시지예요</div>
  let body: ReactNode
  if (refs.length) {
    body = (
      <div className={`bub photos n${Math.min(refs.length, 4)}`}>
        {refs.slice(0, 4).map((id, i) => (
          <button key={id} className="ph-cell" onClick={() => onOpen(refs, i)}>
            <img src={window.api.mediaUrl(id, true)} alt="" loading="lazy" />
            {i === 3 && refs.length > 4 && <span className="more">+{refs.length - 4}</span>}
          </button>
        ))}
      </div>
    )
  } else if (m.kind === 'sticker' && stickerUrl(m.ref)) {
    body = (
      <div className="bub sticker">
        <img src={stickerUrl(m.ref)!} alt="이모티콘" />
      </div>
    )
  } else if (m.kind === 'item' && m.ref) {
    body = (
      <button className="bub item-card" onClick={() => openTarget(m.ref!)}>
        <span className="muted small">항목 카드</span>
        <b>{m.label}</b>
        {m.text && <span>{m.text}</span>}
      </button>
    )
  } else if (big) {
    body = <div className="bub big">{m.text}</div>
  } else {
    body = (
      <div className="bub">
        {reply && (
          <button className="quote" onClick={() => document.getElementById('msg-' + reply.id)?.scrollIntoView({ block: 'center' })}>
            <b>{nameOf(reply.by ?? '', p)}에게 답장</b>
            <span className="ellipsis">{reply.deleted ? '지운 메시지' : reply.text || '사진'}</span>
          </button>
        )}
        <Linkified text={m.text ?? ''} q={q} />
        {m.lp && (
          <button className="lp" onClick={() => void window.api.openExternal(m.lp!.url)}>
            {m.lp.image && <img src={m.lp.image} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
            <span className="lp-t">{m.lp.title}</span>
            <span className="lp-s">{m.lp.site}</span>
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="mwrap">
      {body}
      {reactions.length > 0 && (
        <div className="reacts">
          {[...new Set(reactions.map(([, v]) => v))].map((e) => (
            <button key={e} className={`react${m[`react.${db.dev}`] === e ? ' on' : ''}`} onClick={() => toggle(e)}>
              {e}
              {reactions.filter(([, v]) => v === e).length > 1 ? ' 2' : ''}
            </button>
          ))}
        </div>
      )}
      <div className={`mtools${mine ? ' left' : ''}`}>
        <button title="공감" onClick={() => setReact(!react)}>
          <Icon name="heart" size={14} />
        </button>
        <button title="답장" onClick={onReply}>
          <Icon name="reply" size={14} />
        </button>
        {m.text && (
          <button title="복사" onClick={() => void window.api.copyText(m.text!).then(() => toast('복사했어요'))}>
            <Icon name="copy" size={14} />
          </button>
        )}
        {urls[0] && (
          <button
            title="링크 보관함에 저장"
            onClick={() => {
              if (db.rows<{ url?: string }>('links').some((l) => l.url && sameUrl(l.url, urls[0]!))) return toast('이미 저장한 링크예요')
              void db.set('links', newId(), { url: urls[0]!, title: m.lp?.title ?? urls[0]!, image: m.lp?.image ?? null, site: m.lp?.site ?? '', by: db.dev })
              toast('링크 보관함에 저장했어요')
            }}
          >
            <Icon name="link" size={14} />
          </button>
        )}
        <button title="공지로 올리기" onClick={() => void setProfile({ chatPin: m.id })}>
          <Icon name="pin" size={14} />
        </button>
        {mine && (
          <button title="지우기" onClick={() => void db.set('chat', m.id, { deleted: true, text: '', refs: [], lp: null })}>
            <Icon name="trash" size={14} />
          </button>
        )}
      </div>
      {react && (
        <div className={`react-pick${mine ? ' left' : ''}`}>
          {REACTIONS.map((e) => (
            <button key={e} onClick={() => toggle(e)}>
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function VoteBubble({ v, p }: { v: Vote & { id: string }; p: Profile }): JSX.Element {
  const devs = Object.keys(p)
    .filter((k) => k.startsWith('who.'))
    .map((k) => k.slice(4))
  const mine = v[`v.${db.dev}`]
  return (
    <div className="bub vote">
      <span className="muted small">투표{v.closed ? ' · 끝남' : ''}</span>
      <b>{v.q}</b>
      <div className="vote-opts">
        {(v.options ?? []).map((o) => (
          <button key={o.id} className={`vote-opt${mine === o.id ? ' on' : ''}`} disabled={v.closed} onClick={() => void db.set('votes', v.id, { [`v.${db.dev}`]: mine === o.id ? null : o.id })}>
            <span className="grow">{o.label}</span>
            <span className="small muted">
              {devs
                .filter((d) => v[`v.${d}`] === o.id)
                .map((d) => nameOf(d, p))
                .join(', ')}
            </span>
          </button>
        ))}
      </div>
      {!v.closed && v.by === db.dev && (
        <button className="linkbtn small" onClick={() => void db.set('votes', v.id, { closed: true })}>
          투표 끝내기
        </button>
      )}
    </div>
  )
}

function Composer({
  compact,
  replyTo,
  onCancelReply,
  onSend,
  onSticker,
  onPickPhotos,
  onFiles,
  onVote,
  onItem,
  p
}: {
  compact: boolean
  replyTo: (Msg & { id: string }) | null
  onCancelReply: () => void
  onSend: (t: string) => Promise<void>
  onSticker: (ref: string) => void
  onPickPhotos: () => void
  onFiles: (f: File[]) => void
  onVote: () => void
  onItem: () => void
  p: Profile
}): JSX.Element {
  const local = useLocal()
  const [text, setText] = useState('')
  const [emoji, setEmoji] = useState(false)
  const [tab, setTab] = useState('stk:couple')
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (replyTo) ta.current?.focus()
  }, [replyTo])
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(140, el.scrollHeight) + 'px'
  }, [text])
  const recent = [...(local.recentEmoji || '')].length ? Array.from(new Intl.Segmenter().segment(local.recentEmoji)).map((s) => s.segment) : []
  const insert = (e: string): void => {
    const el = ta.current
    const s = el?.selectionStart ?? text.length
    const next = text.slice(0, s) + e + text.slice(el?.selectionEnd ?? s)
    setText(next)
    const rec = [e, ...recent.filter((x) => x !== e)].slice(0, 24).join('')
    void setLocal({ recentEmoji: rec })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(s + e.length, s + e.length)
    })
  }
  const submit = (): void => {
    const t = text.trim()
    if (!t) return
    void onSend(t)
    setText('')
    setEmoji(false)
  }
  const tabs = [...(recent.length ? [{ key: 'recent', name: '최근', list: recent }] : []), ...EMOJI_TABS]
  return (
    <div className="composer">
      {replyTo && (
        <div className="reply-bar">
          <Icon name="reply" size={14} />
          <span className="grow ellipsis">
            {nameOf(replyTo.by ?? '', p)}에게 답장: {replyTo.text || '사진'}
          </span>
          <button className="btn ghost icon" onClick={onCancelReply} aria-label="답장 그만두기">
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      {emoji && (
        <div className="emoji-pop">
          <div className="stk-tabs">
            {STICKER_SETS.map((t) => (
              <button key={t.key} className={`stk-tab${tab === 'stk:' + t.key ? ' on' : ''}`} title={t.name} onClick={() => setTab('stk:' + t.key)}>
                <img src={STICKERS[t.key]?.[0]} alt={t.name} />
              </button>
            ))}
          </div>
          <div className="emoji-tabs">
            {tab.startsWith('stk:') && <span className="stk-name">{STICKER_SETS.find((x) => x.key === tab.slice(4))?.name}</span>}
            {tabs.map((t) => (
              <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
                {t.name}
              </button>
            ))}
          </div>
          {tab.startsWith('stk:') ? (
            <div className="sticker-grid">
              {(STICKERS[tab.slice(4)] ?? []).map((url, i) => (
                <button
                  key={i}
                  title={STICKER_SETS.find((x) => x.key === tab.slice(4))?.labels[i]}
                  onClick={() => {
                    onSticker(`${tab.slice(4)}/${i}`)
                    setEmoji(false)
                  }}
                >
                  <img src={url} alt={STICKER_SETS.find((x) => x.key === tab.slice(4))?.labels[i] ?? ''} />
                </button>
              ))}
            </div>
          ) : (
            <div className="emoji-grid">
              {(tabs.find((t) => t.key === tab) ?? tabs[0]).list.map((e) => (
                <button key={e} onClick={() => insert(e)}>
                  {e}
                </button>
              ))}
            </div>
          )}
          <span className="hint">{tab.startsWith('stk:') ? '누르면 바로 보내요' : '이모티콘만 보내면 크게 보여요'}</span>
        </div>
      )}
      <div className="comp-row">
        <button className="btn ghost icon" title="사진 보내기" onClick={onPickPhotos}>
          <Icon name="album" />
        </button>
        <button className={`btn ghost icon${emoji ? ' on-pin' : ''}`} title="이모티콘" onClick={() => setEmoji(!emoji)}>
          <Icon name="smile" />
        </button>
        {!compact && (
          <>
            <button className="btn ghost icon" title="항목 카드 보내기" onClick={onItem}>
              <Icon name="check" />
            </button>
            <button className="btn ghost icon" title="투표 만들기" onClick={onVote}>
              <Icon name="vote" />
            </button>
          </>
        )}
        {compact && (
          <MoreMenu
            items={[
              ['항목 카드 보내기', onItem],
              ['투표 만들기', onVote]
            ]}
          />
        )}
        <textarea
          ref={ta}
          className="textarea grow"
          rows={1}
          value={text}
          placeholder="메시지 보내기"
          onChange={(e) => {
            setText(e.target.value)
            void window.api.typing()
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files]
            if (files.length) {
              e.preventDefault()
              onFiles(files)
            }
          }}
          onKeyDown={(e) => {
            if (isEnter(e) && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <button className="btn primary" onClick={submit} disabled={!text.trim()}>
          보내기
        </button>
      </div>
    </div>
  )
}

function MoreMenu({ items }: { items: [string, () => void][] }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn ghost icon" title="더 보기" onClick={() => setOpen(!open)}>
        <Icon name="plus" />
      </button>
      {open && (
        <div className="pop-menu" onMouseLeave={() => setOpen(false)}>
          {items.map(([label, fn]) => (
            <button
              key={label}
              onClick={() => {
                setOpen(false)
                fn()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** 크게 보기 · 넘겨 보기 · 저장 */
function Viewer({ ids, start, onClose }: { ids: string[]; start: number; onClose: () => void }): JSX.Element {
  const [i, setI] = useState(start)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(ids.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [ids.length, onClose])
  const id = ids[i]
  return (
    <div className="lightbox" onClick={onClose}>
      <img src={window.api.mediaUrl(id)} alt="" onClick={(e) => e.stopPropagation()} />
      <div className="lb-bar" onClick={(e) => e.stopPropagation()}>
        <span className="num">
          {i + 1} / {ids.length}
        </span>
        <button className="btn small" onClick={() => void window.api.mediaSaveAs(id).then((f) => f && toast('저장했어요'))}>
          <Icon name="download" size={14} /> 저장
        </button>
        <button className="btn small" onClick={() => void window.api.mediaOpen(id)}>
          원본 열기
        </button>
        <button className="btn small" onClick={onClose}>
          닫기
        </button>
      </div>
      {i > 0 && (
        <button className="vnav l" onClick={(e) => (e.stopPropagation(), setI(i - 1))} aria-label="이전">
          <Icon name="chevronLeft" size={26} />
        </button>
      )}
      {i < ids.length - 1 && (
        <button className="vnav r" onClick={(e) => (e.stopPropagation(), setI(i + 1))} aria-label="다음">
          <Icon name="chevronRight" size={26} />
        </button>
      )}
    </div>
  )
}

function Gallery({ msgs, onClose, onOpen }: { msgs: (Msg & { id: string })[]; onClose: () => void; onOpen: (ids: string[], i: number) => void }): JSX.Element {
  const ids = msgs
    .filter((m) => !m.deleted)
    .sort((a, b) => created(a) - created(b))
    .flatMap((m) => m.refs ?? (m.kind === 'photo' && m.ref ? [m.ref] : []))
  return (
    <Modal wide title={`대화에서 주고받은 사진 ${ids.length}장`} onClose={onClose}>
      {ids.length ? (
        <div className="gal-grid">
          {ids.map((id, i) => (
            <button key={id + i} className="ph" onClick={() => onOpen(ids, i)}>
              <img src={window.api.mediaUrl(id, true)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : (
        <p className="sub">아직 주고받은 사진이 없어요.</p>
      )}
    </Modal>
  )
}

function RoomSettings({ p, onClose }: { p: Profile; onClose: () => void }): JSX.Element {
  const local = useLocal()
  const setAvatar = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (!paths.length) return
    const [id] = await window.api.mediaAdd('profile', paths.slice(0, 1))
    if (id) await setProfile({ [`avatar.${db.dev}`]: id })
  }
  const setBgPhoto = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (!paths.length) return
    const [id] = await window.api.mediaAdd('profile', paths.slice(0, 1))
    if (id) await setLocal({ chatBg: 'photo:' + id })
  }
  return (
    <Modal title="대화방 꾸미기" onClose={onClose}>
      <div className="stack">
        <div className="row" style={{ gap: 14 }}>
          <Avatar dev={db.dev} p={p} size={56} />
          <div className="stack" style={{ gap: 6 }}>
            <b>내 프로필 사진</b>
            <span className="hint">상대 화면에도 이 사진이 보여요</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn small" onClick={() => void setAvatar()}>
                사진 고르기
              </button>
              {(p as unknown as Record<string, unknown>)[`avatar.${db.dev}`] ? (
                <button className="btn ghost small" onClick={() => void setProfile({ [`avatar.${db.dev}`]: null })}>
                  사진 빼기
                </button>
              ) : null}
            </div>
          </div>
        </div>
        <div>
          <b>대화방 배경 (이 PC 에서만)</b>
          <div className="bg-pick">
            {Object.keys(BG).map((k) => (
              <button key={k} className={`bg-sw${local.chatBg === k ? ' on' : ''}`} style={{ background: BG[k] }} onClick={() => void setLocal({ chatBg: k })}>
                <span>{BG_KO[k]}</span>
              </button>
            ))}
            <button className={`bg-sw photo${local.chatBg.startsWith('photo:') ? ' on' : ''}`} onClick={() => void setBgPhoto()}>
              <span>사진으로</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function NewVote({ onClose }: { onClose: () => void }): JSX.Element {
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState(['', ''])
  const ok = q.trim() && opts.filter((o) => o.trim()).length >= 2
  return (
    <Modal
      title="투표 만들기"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button
            className="btn primary"
            disabled={!ok}
            onClick={() => {
              void db.set('votes', newId(), {
                q: q.trim().slice(0, 100),
                by: db.dev,
                options: opts
                  .filter((o) => o.trim())
                  .slice(0, 6)
                  .map((o, i) => ({ id: 'o' + i, label: o.trim().slice(0, 60) }))
              })
              onClose()
            }}
          >
            투표 시작
          </button>
        </>
      }
    >
      <div className="stack">
        <input className="input" autoFocus value={q} placeholder="예: 본식 드레스 어느 쪽?" onChange={(e) => setQ(e.target.value)} />
        {opts.map((o, i) => (
          <input key={i} className="input" value={o} placeholder={`보기 ${i + 1}`} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
        {opts.length < 6 && (
          <button className="linkbtn small" style={{ alignSelf: 'flex-start' }} onClick={() => setOpts([...opts, ''])}>
            보기 더하기
          </button>
        )}
      </div>
    </Modal>
  )
}

function ShareItem({ onClose }: { onClose: () => void }): JSX.Element {
  const items = useCheckItems().filter((i) => !i.hidden && i.status !== 'done' && i.status !== 'skip')
  const [note, setNote] = useState('')
  return (
    <Modal title="항목 카드 보내기" onClose={onClose}>
      <input className="input" value={note} placeholder="같이 보낼 말 (예: 홀 B 어때?)" onChange={(e) => setNote(e.target.value)} />
      <div className="list" style={{ maxHeight: 340, overflowY: 'auto', marginTop: 10 }}>
        {items.slice(0, 40).map((it) => (
          <button
            key={it.id}
            className="li rel"
            onClick={() => {
              void db.set('chat', newId(), { by: db.dev, kind: 'item', ref: 'checklist:' + it.id, label: it.title, text: note.trim().slice(0, 500) })
              onClose()
            }}
          >
            <span className="grow">{it.title}</span>
            <Icon name="chevronRight" size={14} />
          </button>
        ))}
      </div>
    </Modal>
  )
}
