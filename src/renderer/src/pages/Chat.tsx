import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import type { SyncStatus } from '@shared/api'
import { newId, type Json } from '@shared/db'
import { db, useRows } from '@/store/db'
import { me, partnerName, setProfile, useProfile } from '@/store/profile'
import { Icon } from '@/common/icons'
import { Empty, Modal, toast } from '@/common/ui'
import { josa, stampKo } from '@/common/format'
import { go } from '@/app/router'
import { useCheckItems } from './Checklist'
import type { CommentRow } from '@/common/Comments'

/**
 * 대화 (chat 모음 · 쌓기만) · 투표 (votes 모음) · 항목·사진 댓글도 여기 모여 보인다 (기획서 3-12)
 * 둘이 동시에 켜져 있으면 바로, 아니면 다음에 둘이 켜질 때 전달된다(보낸 쪽에 「전달 대기」).
 */
interface Msg {
  text?: string
  by?: string
  kind?: 'text' | 'photo' | 'item' | 'vote' | 'link'
  ref?: string | null
  label?: string | null
}
interface Vote {
  q?: string
  options?: { id: string; label: string; photo?: string | null }[]
  by?: string
  closed?: boolean
  [k: `v.${string}`]: string | null | undefined
}

export function Chat(): JSX.Element {
  const p = useProfile()
  const msgs = useRows<Msg>('chat')
  const votes = useRows<Vote>('votes')
  const comments = useRows<CommentRow>('comments')
  const [text, setText] = useState('')
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [voting, setVoting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void window.api.syncStatus().then(setSync)
    return window.api.onSyncStatus(setSync)
  }, [])

  const timeline = useMemo(() => {
    const t = [
      ...msgs.map((m) => ({ key: 'm' + m.id, t: m._t, by: m.by ?? '', node: <Bubble m={m} /> })),
      ...votes.map((v) => ({ key: 'v' + v.id, t: v._t, by: v.by ?? '', node: <VoteCard v={v} /> })),
      ...comments.map((c) => ({
        key: 'c' + c.id,
        t: c._t,
        by: c.by,
        node: (
          <div className="bub cmt-bub" onClick={() => openTarget(c.target)}>
            <span className="muted small">{c.label ? `「${c.label}」에 댓글` : '댓글'}</span>
            <div>{c.text}</div>
          </div>
        )
      }))
    ]
    return t.sort((a, b) => a.t - b.t)
  }, [msgs, votes, comments])

  // 마지막으로 읽은 시각을 남긴다 (상대 화면의 「읽음」)
  const lastT = timeline.length ? timeline[timeline.length - 1].t : 0
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
    const mine = (p[`readAt.${db.dev}` as `who.${string}`] as unknown as number) ?? 0
    if (lastT > mine && document.hasFocus()) void setProfile({ [`readAt.${db.dev}`]: lastT })
  }, [lastT])

  const partnerDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  const partnerRead = partnerDev ? ((p as unknown as Record<string, number>)[`readAt.${partnerDev}`] ?? 0) : 0
  const delivered = sync?.deliveredUpTo ?? 0

  const send = (): void => {
    const s = text.trim()
    if (!s) return
    void db.set('chat', newId(), { text: s.slice(0, 4000), by: db.dev, kind: /^https?:\/\/\S+$/.test(s) ? 'link' : 'text' })
    setText('')
  }
  const sendPhotos = async (): Promise<void> => {
    const paths = await window.api.mediaPick()
    if (!paths.length) return
    const ids = await window.api.mediaAdd('chat', paths)
    await db.setMany(ids.map((pid) => ({ col: 'chat' as const, id: newId(), patch: { by: db.dev, kind: 'photo', ref: pid, text: '' } as Record<string, Json> })))
  }

  return (
    <div className="chat">
      <div className="chat-list">
        {timeline.length === 0 && (
          <Empty art={new URL('../assets/empty-chat.png', import.meta.url).href} title={`${josa(partnerName(p), '과', '와')} 결혼 준비 이야기를 나눠요`} text="글·사진·링크를 보내고, 체크리스트 항목을 카드로 보내거나 드레스·날짜 투표를 할 수 있어요. 둘이 동시에 켜져 있지 않으면 다음에 켜질 때 전달돼요." />
        )}
        {timeline.map((x, i) => {
          const mine = x.by === db.dev
          const showName = i === 0 || timeline[i - 1].by !== x.by || x.t - timeline[i - 1].t > 10 * 60000
          return (
            <div key={x.key} className={`chat-row${mine ? ' mine' : ''}`}>
              {showName && <span className="chat-name">{mine ? me(p)?.name || '나' : partnerName(p)}</span>}
              <div className="chat-line">
                {x.node}
                <span className="chat-meta">
                  {mine && partnerDev && (x.t <= partnerRead ? '읽음' : x.t > delivered ? '전달 대기' : '')}
                  <br />
                  {stampKo(x.t).replace(/^\d+월 \d+일 /, '')}
                </span>
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      <div className="chat-input">
        <button className="btn ghost icon" title="사진 보내기" onClick={() => void sendPhotos()}>
          <Icon name="album" />
        </button>
        <button className="btn ghost icon" title="항목 카드 보내기" onClick={() => setSharing(true)}>
          <Icon name="check" />
        </button>
        <button className="btn ghost icon" title="투표 만들기" onClick={() => setVoting(true)}>
          <Icon name="vote" />
        </button>
        <textarea
          className="textarea grow"
          rows={1}
          value={text}
          placeholder="메시지 (Enter 보내기 · Shift+Enter 줄바꿈)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button className="btn primary" onClick={send} disabled={!text.trim()}>
          보내기
        </button>
      </div>
      {voting && <NewVote onClose={() => setVoting(false)} />}
      {sharing && <ShareItem onClose={() => setSharing(false)} />}
    </div>
  )
}

function openTarget(target: string): void {
  const [k, id] = target.split(':')
  if (k === 'checklist') go('checklist/' + id)
  else if (k === 'photo') {
    const ph = db.row<{ album?: string }>('photos', id)
    if (ph?.album) go('album/' + ph.album)
  }
}

function Bubble({ m }: { m: Msg & { id: string } }): JSX.Element {
  if (m.kind === 'photo' && m.ref)
    return (
      <div className="bub photo">
        <img src={window.api.mediaUrl(m.ref, true)} alt="" onClick={() => void window.api.mediaOpen(m.ref!)} />
      </div>
    )
  if (m.kind === 'item' && m.ref)
    return (
      <button className="bub item-card" onClick={() => openTarget(m.ref!)}>
        <span className="muted small">항목 카드</span>
        <b>{m.label}</b>
        {m.text && <span>{m.text}</span>}
      </button>
    )
  if (m.kind === 'link')
    return (
      <div className="bub">
        <button className="linkbtn" style={{ wordBreak: 'break-all', textAlign: 'left' }} onClick={() => void window.api.openExternal(m.text!)}>
          {m.text}
        </button>
      </div>
    )
  return <div className="bub">{m.text}</div>
}

function VoteCard({ v }: { v: Vote & { id: string } }): JSX.Element {
  const p = useProfile()
  const devs = Object.keys(p)
    .filter((k) => k.startsWith('who.'))
    .map((k) => k.slice(4))
  const mine = v[`v.${db.dev}`]
  return (
    <div className="bub vote">
      <span className="muted small">투표{v.closed ? ' · 끝남' : ''}</span>
      <b>{v.q}</b>
      <div className="vote-opts">
        {(v.options ?? []).map((o) => {
          const who = devs.filter((d) => v[`v.${d}`] === o.id)
          return (
            <button key={o.id} className={`vote-opt${mine === o.id ? ' on' : ''}`} disabled={v.closed} onClick={() => void db.set('votes', v.id, { [`v.${db.dev}`]: mine === o.id ? null : o.id })}>
              {o.photo && <img src={window.api.mediaUrl(o.photo, true)} alt="" />}
              <span className="grow">{o.label}</span>
              <span className="small muted">{who.map((d) => (d === db.dev ? me(p)?.name || '나' : partnerName(p))).join(', ')}</span>
            </button>
          )
        })}
      </div>
      {!v.closed && v.by === db.dev && (
        <button className="linkbtn small" onClick={() => void db.set('votes', v.id, { closed: true })}>
          투표 끝내기
        </button>
      )}
    </div>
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
        <span className="hint">날짜 후보는 결혼 날짜 고르기 화면에서 둘이 따로 투표할 수 있어요.</span>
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
              toast('보냈어요')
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
