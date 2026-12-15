import { fmtLong, isYmd } from '@shared/date'
import type { JSX } from 'react'
import { useFaq } from '@/data/feeds'
import { privateNote, useRows } from '@/store/db'
import { search } from '@/common/hangul'
import { FaqList } from '@/common/FaqView'
import { Icon } from '@/common/icons'
import { go } from '@/app/router'
import { useCheckItems } from './Checklist'

/** 전체 검색 (기획서 2절 오른쪽 위): 항목·FAQ·링크·메모·기록·앨범·하객 */
export function Search({ q: raw }: { q: string }): JSX.Element {
  const q = decodeURIComponent(raw ?? '')
  const items = useCheckItems()
  const faq = useFaq()
  const links = useRows<{ title?: string; url?: string; memo?: string; desc?: string }>('links')
  const recs = useRows<{ name?: string; memo?: string; kind?: string }>('records')
  const albums = useRows<{ name?: string; memo?: string }>('albums')
  const guests = useRows<{ name?: string; relation?: string; group?: string }>('guests')
  const events = useRows<{ title?: string; date?: string }>('events')
  const it = search(q, items, (i) => ({ title: i.title, body: `${i.memo} ${privateNote('checklist:' + i.id)}` }), 12)
  const fq = faq ? search(q, faq.items, (i) => ({ title: i.q, body: i.a, keys: i.keywords }), 8) : []
  const ln = search(q, links, (l) => ({ title: l.title ?? '', body: `${l.memo ?? ''} ${l.desc ?? ''} ${l.url ?? ''}` }), 8)
  const rc = search(q, recs, (r) => ({ title: r.name ?? '', body: r.memo ?? '' }), 8)
  const al = search(q, albums, (a) => ({ title: a.name ?? '', body: a.memo ?? '' }), 8)
  const gs = search(q, guests, (g) => ({ title: g.name ?? '', body: `${g.relation ?? ''} ${g.group ?? ''}` }), 8)
  const ev = search(q, events, (e) => ({ title: e.title ?? '' }), 8)
  const none = !it.length && !fq.length && !ln.length && !rc.length && !al.length && !gs.length && !ev.length
  return (
    <div className="page">
      <p className="sub" style={{ marginTop: 0 }}>
        「{q}」 찾은 것
      </p>
      {none && <div className="card pad sub">찾는 것이 없어요. 초성(ㅊㅊㅈ)이나 다른 말로 찾아보세요.</div>}
      {it.length > 0 && (
        <Group title="체크리스트">
          {it.map((i) => (
            <Hit key={i.id} icon="check" text={i.title} sub={i.memo} onClick={() => go('checklist/' + i.id)} />
          ))}
        </Group>
      )}
      {(rc.length > 0 || al.length > 0 || ev.length > 0) && (
        <Group title="기록·앨범·일정">
          {rc.map((r) => (
            <Hit key={r.id} icon="record" text={r.name ?? ''} onClick={() => go('records/' + r.id)} />
          ))}
          {al.map((a) => (
            <Hit key={a.id} icon="album" text={a.name ?? ''} onClick={() => go('album/' + a.id)} />
          ))}
          {ev.map((e) => (
            <Hit key={e.id} icon="calendar" text={e.title ?? ''} sub={isYmd(e.date) ? fmtLong(e.date) : ''} onClick={() => go('calendar')} />
          ))}
        </Group>
      )}
      {ln.length > 0 && (
        <Group title="링크">
          {ln.map((l) => (
            <Hit key={l.id} icon="link" text={l.title ?? l.url ?? ''} onClick={() => l.url && void window.api.openExternal(l.url)} />
          ))}
        </Group>
      )}
      {gs.length > 0 && (
        <Group title="하객">
          {gs.map((g) => (
            <Hit key={g.id} icon="guests" text={g.name ?? ''} sub={[g.relation, g.group].filter(Boolean).join(' · ')} onClick={() => go('guests')} />
          ))}
        </Group>
      )}
      {fq.length > 0 && (
        <Group title="궁금한 것">
          <FaqList items={fq} />
        </Group>
      )}
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="card pad" style={{ marginBottom: 14 }}>
      <h4 className="ck-h" style={{ marginTop: 0 }}>
        {title}
      </h4>
      <div className="list">{children}</div>
    </div>
  )
}

function Hit({ icon, text, sub, onClick }: { icon: string; text: string; sub?: string; onClick: () => void }): JSX.Element {
  return (
    <button className="li rel" onClick={onClick}>
      <Icon name={icon} size={15} />
      <span className="grow ellipsis">{text}</span>
      {sub && <span className="muted small ellipsis" style={{ maxWidth: 280 }}>{sub}</span>}
    </button>
  )
}
