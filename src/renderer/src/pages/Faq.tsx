import { useMemo, useState, type JSX } from 'react'
import { siteUrl } from '@shared/links'
import { useFaq } from '@/data/feeds'
import { FaqList } from '@/common/FaqView'
import { search } from '@/common/hangul'

/** 궁금한 것 (기획서 3-16 · 표시 규칙은 견본 README 12-15 판) */
export function Faq(): JSX.Element {
  const faq = useFaq()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('top')
  const results = useMemo(() => (faq && q.trim() ? search(q, faq.items, (i) => ({ title: i.q, body: i.a, keys: i.keywords }), 40) : []), [faq, q])
  if (!faq) return <div className="page" />
  const list = q.trim() ? results : cat === 'top' ? faq.top.map((id) => faq.items.find((i) => i.id === id)!).filter(Boolean) : faq.items.filter((i) => i.cat === cat)
  return (
    <div className="page">
      <div className="faq-search">
        <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="무엇이 궁금하세요? 예: 보증인원, ㅊㅊㅈ, 혼인신고 서류" />
      </div>
      {!q.trim() && (
        <div className="chips" style={{ margin: '14px 0' }}>
          <button className={`chip${cat === 'top' ? ' on' : ''}`} onClick={() => setCat('top')}>
            많이 찾는 질문
          </button>
          {faq.cats
            .sort((a, b) => a.order - b.order)
            .map((c) => (
              <button key={c.key} className={`chip${cat === c.key ? ' on' : ''}`} onClick={() => setCat(c.key)}>
                {c.name} {c.count}
              </button>
            ))}
        </div>
      )}
      {q.trim() && <p className="sub small" style={{ margin: '12px 0' }}>{results.length ? `${results.length}개를 찾았어요` : '찾는 질문이 없어요. 다른 말로 찾아보세요.'}</p>}
      <div className="card pad">
        <FaqList items={list} openFirst={!!q.trim()} />
      </div>
      <p className="hint" style={{ marginTop: 14 }}>
        {faq.items.length}문항 · 웨딩엑스포{' '}
        <button className="linkbtn" onClick={() => void window.api.openExternal(siteUrl('/faq', 'faq'))}>
          결혼 준비 Q&A
        </button>
        와 같은 내용이에요. 세금·지원금처럼 해마다 바뀌는 내용은 기관에 한 번 더 확인해 주세요.
      </p>
    </div>
  )
}
