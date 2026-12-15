import { useState, type JSX } from 'react'
import { isEnter } from '@/common/ui'
import { newId } from '@shared/db'
import { db, useRows } from '@/store/db'
import { partnerName, useProfile, me } from '@/store/profile'
import { stampKo } from './format'

/** 항목·사진 댓글 (comments 모음 · 쌓기만 · 대화 화면에도 모여 보임) */
export interface CommentRow {
  target: string
  text: string
  by: string
  label?: string
}

export function Comments({ target, label }: { target: string; label: string }): JSX.Element {
  const all = useRows<CommentRow>('comments')
  const p = useProfile()
  const list = all.filter((c) => c.target === target).sort((a, b) => a._t - b._t)
  const [text, setText] = useState('')
  const send = (): void => {
    const t = text.trim()
    if (!t) return
    void db.set('comments', newId(), { target, text: t.slice(0, 2000), by: db.dev, label: label.slice(0, 80) })
    setText('')
  }
  return (
    <div className="comments">
      {list.map((c) => (
        <div key={c.id} className={`cmt${c.by === db.dev ? ' mine' : ''}`}>
          <b>{c.by === db.dev ? me(p)?.name || '나' : partnerName(p)}</b>
          <span className="muted small">{stampKo(c._t)}</span>
          <div>{c.text}</div>
        </div>
      ))}
      <div className="row">
        <input
          className="input grow"
          value={text}
          placeholder="댓글 남기기"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (isEnter(e) && !e.nativeEvent.isComposing) send()
          }}
        />
        <button className="btn" onClick={send} disabled={!text.trim()}>
          남기기
        </button>
      </div>
    </div>
  )
}
