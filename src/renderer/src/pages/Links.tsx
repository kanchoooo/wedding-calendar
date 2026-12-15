import { useEffect, useMemo, useState, type JSX } from 'react'
import { newId } from '@shared/db'
import { db, useRows } from '@/store/db'
import { me, partnerName, useProfile } from '@/store/profile'
import { STAGES } from '@/data/checklist'
import { Icon } from '@/common/icons'
import { Empty, Stars, TextField, toast } from '@/common/ui'
import { search } from '@/common/hangul'
import { go } from '@/app/router'
import { useCheckItems } from './Checklist'

/** 링크 보관함 (links 모음 · 기획서 3-11) */
interface LinkRow {
  url?: string
  title?: string
  image?: string | null
  desc?: string
  site?: string
  item?: string | null
  tags?: string
  memo?: string
  by?: string
  [k: `stars.${string}`]: number | undefined
}

export function Links({ rest }: { rest: string[] }): JSX.Element {
  const p = useProfile()
  const links = useRows<LinkRow>('links')
  const items = useCheckItems()
  const [url, setUrl] = useState('')
  const [item, setItem] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'mine' | 'partner'>('all')

  useEffect(() => {
    const m = /^new:(.+)$/.exec(rest[0] ?? '')
    if (m) {
      setItem(m[1])
      go('links')
    }
  }, [rest])

  const save = async (raw: string): Promise<void> => {
    const u = raw.trim().match(/https?:\/\/\S+/)?.[0]
    if (!u) return toast('http 로 시작하는 주소를 붙여 넣어 주세요')
    if (links.some((l) => l.url === u)) return toast('이미 저장한 링크예요')
    setBusy(true)
    const id = newId()
    await db.set('links', id, { url: u.slice(0, 2000), title: u, item: item || null, by: db.dev })
    setUrl('')
    const pv = await window.api.linkPreview(u)
    setBusy(false)
    if (pv) await db.set('links', id, { title: pv.title, image: pv.image, desc: pv.desc, site: pv.site })
  }

  const shown = useMemo(() => {
    let l = links.filter((x) => filter === 'all' || (filter === 'mine' ? x.by === db.dev : x.by !== db.dev))
    if (q.trim()) l = search(q, l, (x) => ({ title: x.title ?? '', body: `${x.desc ?? ''} ${x.memo ?? ''} ${x.site ?? ''}`, keys: (x.tags ?? '').split(/[,\s#]+/) }))
    else l = [...l].sort((a, b) => b._t - a._t)
    return l
  }, [links, q, filter])

  return (
    <div
      className="page wide"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
        if (t) void save(t)
      }}
    >
      <div className="card pad link-add">
        <div className="row" style={{ gap: 8 }}>
          <Icon name="link" />
          <input
            className="input grow"
            value={url}
            placeholder="링크를 붙여 넣거나 브라우저에서 끌어다 놓으세요"
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void save(url)}
            onPaste={(e) => {
              const t = e.clipboardData.getData('text')
              if (/^https?:\/\//.test(t.trim())) {
                e.preventDefault()
                void save(t)
              }
            }}
          />
          <select className="select" style={{ width: 220 }} value={item} onChange={(e) => setItem(e.target.value)}>
            <option value="">항목 고르기(선택)</option>
            {STAGES.map((s) => (
              <optgroup key={s.key} label={s.name}>
                {items
                  .filter((i) => i.stage === s.key && !i.hidden)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <button className="btn primary" disabled={busy || !url.trim()} onClick={() => void save(url)}>
            {busy ? '읽는 중' : '저장'}
          </button>
        </div>
      </div>
      <div className="row" style={{ gap: 10, margin: '14px 0' }}>
        <div className="seg">
          {(
            [
              ['all', '전체'],
              ['mine', `${me(p)?.name || '나'}`],
              ['partner', partnerName(p)]
            ] as const
          ).map(([k, n]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
              {n}
            </button>
          ))}
        </div>
        <input className="input" style={{ width: 220, height: 32 }} placeholder="제목·메모·태그 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length ? (
        <div className="link-grid">
          {shown.map((l) => (
            <LinkCard key={l.id} l={l} items={items} />
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty art={new URL('../assets/empty-links.png', import.meta.url).href} title="마음에 든 업체·후기 링크를 모아요" text="인스타·블로그·업체 홈페이지 주소를 붙여 넣으면 제목과 대표 그림이 카드로 저장돼요. 항목을 고르면 그 체크리스트 항목에도 붙어요." />
        </div>
      )}
    </div>
  )
}

function LinkCard({ l, items }: { l: LinkRow & { id: string }; items: ReturnType<typeof useCheckItems> }): JSX.Element {
  const p = useProfile()
  const it = items.find((i) => i.id === l.item)
  const partnerDev = Object.keys(p).find((k) => k.startsWith('who.') && k !== `who.${db.dev}`)?.slice(4)
  return (
    <div className="card link-card">
      <button className="link-img" onClick={() => l.url && void window.api.openExternal(l.url)}>
        {l.image ? <img src={l.image} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /> : <Icon name="external" size={24} />}
      </button>
      <div className="link-body">
        <span className="muted small ellipsis">{l.site}</span>
        <b className="link-title" onClick={() => l.url && void window.api.openExternal(l.url)}>
          {l.title}
        </b>
        {it && (
          <button className="tag accent click" style={{ border: 0 }} onClick={() => go('checklist/' + it.id)}>
            {it.title}
          </button>
        )}
        <div className="row" style={{ gap: 6 }}>
          <Stars value={(l[`stars.${db.dev}`] as number) ?? 0} onChange={(v) => void db.set('links', l.id, { [`stars.${db.dev}`]: v })} size={14} />
          {partnerDev && (l[`stars.${partnerDev}`] as number) > 0 && <span className="muted small">{partnerName(p)} {l[`stars.${partnerDev}`]}점</span>}
          {l.by && l.by !== db.dev && <span className="tag blue">{partnerName(p)}</span>}
        </div>
        <TextField className="input link-memo" value={l.memo ?? ''} placeholder="메모 · #태그" onSave={(v) => void db.set('links', l.id, { memo: v.slice(0, 500), tags: (v.match(/#\S+/g) ?? []).join(' ') })} />
        <button className="btn ghost small danger" style={{ alignSelf: 'flex-end' }} onClick={() => void db.remove('links', l.id)}>
          <Icon name="trash" size={13} />
        </button>
      </div>
    </div>
  )
}
