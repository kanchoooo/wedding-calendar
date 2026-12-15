import { useMemo, useState, type JSX } from 'react'
import { addDays, fmtShort, isYmd, type Ymd } from '@shared/date'
import { newId } from '@shared/db'
import { db, privateNote, setPrivateNote, todayYmd, useRows } from '@/store/db'
import { checkItems, hasDate, ownerLabel, progress, useProfile, type CheckItem } from '@/store/profile'
import { STAGES, STATUS_KO, type Owner, type Status } from '@/data/checklist'
import { pickFairs, useFairs, useFaq } from '@/data/feeds'
import { FairLines } from '@/common/FairBox'
import { FaqList } from '@/common/FaqView'
import { Comments } from '@/common/Comments'
import { Icon } from '@/common/icons'
import { Seg, TextField, toast } from '@/common/ui'
import { man } from '@/common/format'
import { go } from '@/app/router'
import { catForItem } from './Pick'

const NEXT: Record<Status, Status> = { todo: 'doing', doing: 'done', done: 'todo', skip: 'todo' }

export function useCheckItems(): CheckItem[] {
  const p = useProfile()
  const over = useRows('checklist')
  return useMemo(() => checkItems(p, over as never), [p, over])
}

export function StatusDot({ it }: { it: CheckItem }): JSX.Element {
  return (
    <button
      className={`sdot ${it.status}`}
      title={`${STATUS_KO[it.status]} (누르면 바뀜)`}
      onClick={(e) => {
        e.stopPropagation()
        void db.set('checklist', it.id, { status: NEXT[it.status] })
      }}
    >
      {it.status === 'done' && <Icon name="check" size={14} />}
    </button>
  )
}

type Filter = 'all' | 'open' | 'mine' | 'late'

export function Checklist({ rest }: { rest: string[] }): JSX.Element {
  const items = useCheckItems()
  const p = useProfile()
  const today = todayYmd()
  const [filter, setFilter] = useState<Filter>('open')
  const [showHidden, setShowHidden] = useState(false)
  const sel = rest[0] ? items.find((i) => i.id === rest[0]) ?? null : null
  const prog = progress(items)
  const myRole = (p[`who.${db.dev}`] as { role?: Owner } | undefined)?.role

  const visible = items.filter((i) => {
    if (i.hidden && !showHidden) return false
    if (filter === 'open') return i.status === 'todo' || i.status === 'doing'
    if (filter === 'mine') return i.owner === myRole || i.owner === 'both'
    if (filter === 'late') return (i.status === 'todo' || i.status === 'doing') && i.due < today
    return true
  })
  const hiddenCount = items.filter((i) => i.hidden).length
  const dated = hasDate(p)

  return (
    <div className={`page wide ck${sel ? ' has-sel' : ''}`}>
      <div className="ck-list">
        <div className="row wrap" style={{ marginBottom: 14, gap: 12 }}>
          <Seg<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              ['open', '남은 것'],
              ['mine', '내 담당'],
              ...(dated ? ([['late', '지난 것']] as [Filter, string][]) : []),
              ['all', '전체']
            ]}
          />
          <div className="grow" />
          <span className="sub small num">
            {prog.done}/{prog.total} 확정
          </span>
          <div className="progress" style={{ width: 120 }}>
            <i style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} />
          </div>
          <button className="btn small" onClick={() => void window.api.printToPdf('웨딩캘린더 체크리스트.pdf').then((f) => f && toast('PDF 로 저장했어요'))}>
            <Icon name="print" size={15} /> PDF
          </button>
        </div>
        {!dated && (
          <div className="ck-tip row" style={{ marginBottom: 14 }}>
            <span className="grow">결혼 날짜를 정하면 항목마다 권장 시기와 마감일이 저절로 계산돼요. 지금은 순서만 참고해 주세요.</span>
            <button className="btn small" onClick={() => go('wedding-date')}>
              결혼 날짜 고르기
            </button>
          </div>
        )}
        {STAGES.map((s) => {
          const list = visible.filter((i) => i.stage === s.key)
          const all = items.filter((i) => i.stage === s.key && !i.hidden)
          if (!list.length && filter !== 'all') return null
          const done = all.filter((i) => i.status === 'done' || i.status === 'skip').length
          return (
            <section key={s.key} className="ck-stage">
              <div className="ck-stage-h">
                <h3>{s.name}</h3>
                <span className="muted small num">
                  {done}/{all.length}
                </span>
                <div className="grow" />
                <button className="btn ghost small no-print" onClick={() => addItem(s.key)}>
                  <Icon name="plus" size={14} /> 항목
                </button>
              </div>
              <div className="ck-rows">
                {list.map((it) => (
                  <div key={it.id} className={`ck-row${sel?.id === it.id ? ' on' : ''}${it.hidden ? ' hid' : ''} st-${it.status}`} onClick={() => go('checklist/' + it.id)}>
                    <StatusDot it={it} />
                    <span className="grow ellipsis ck-title">{it.title}</span>
                    {it.status === 'doing' && <span className="tag amber">알아보는 중</span>}
                    {it.status === 'skip' && <span className="tag">안 함</span>}
                    <span className="tag owner">{ownerLabel(it.owner, p)}</span>
                    <span className={`small num ck-due${dated && it.due < today && (it.status === 'todo' || it.status === 'doing') ? ' late' : ''}`}>{dated || it.dueSet ? fmtShort(it.due) : ''}</span>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
        {hiddenCount > 0 && (
          <button className="linkbtn small no-print" onClick={() => setShowHidden(!showHidden)}>
            {showHidden ? '숨긴 항목 가리기' : `숨긴 항목 ${hiddenCount}개 보기`}
          </button>
        )}
      </div>
      {sel && <ItemPanel it={sel} today={today} />}
    </div>
  )
}

function addItem(stage: string): void {
  const id = 'c.' + newId()
  void db.set('checklist', id, { custom: true, stage, title: '새 항목', from: 60, to: 30, order: 900 + Date.now() / 1e10 }).then(() => go('checklist/' + id))
}

interface Linked {
  id: string
  item?: string
  name?: string
  title?: string
  amount?: number
  kind?: string
  url?: string
}

function ItemPanel({ it, today }: { it: CheckItem; today: Ymd }): JSX.Element {
  const p = useProfile()
  const faq = useFaq()
  const fairs = useFairs()
  const albums = useRows<Linked>('albums').filter((a) => a.item === it.id)
  const boards = useRows<Linked>('boards').filter((a) => a.item === it.id)
  const records = useRows<Linked>('records').filter((a) => a.item === it.id)
  const exps = useRows<Linked>('expenses').filter((a) => a.item === it.id)
  const links = useRows<Linked>('links').filter((a) => a.item === it.id)
  const relFaq = faq && it.faq ? faq.items.filter((f) => f.checklist === it.faq) : []
  const set = (patch: Record<string, string | number | boolean | null>): void => void db.set('checklist', it.id, patch)
  const showFairs = it.fair && (it.status === 'todo' || it.status === 'doing')
  const fairList = showFairs ? pickFairs(fairs, { from: today, to: addDays(today, 16), kinds: [it.fair!], region: p.region ?? null, limit: 2, place: 'checklist' }) : []
  const [privText] = useState(() => privateNote('checklist:' + it.id))

  return (
    <aside className="ck-panel card" key={it.id}>
      <div className="row">
        <span className="muted small grow">{STAGES.find((s) => s.key === it.stage)?.name}</span>
        <button className="btn ghost icon" onClick={() => go('checklist')} aria-label="닫기">
          <Icon name="close" />
        </button>
      </div>
      <TextField className="input ck-title-input" value={it.title} onSave={(v) => v.trim() && set({ title: v.trim().slice(0, 80) })} />
      <div className="ck-fields">
        <label className="label">상태</label>
        <Seg<Status> value={it.status} onChange={(v) => set({ status: v })} options={(['todo', 'doing', 'done', 'skip'] as Status[]).map((s) => [s, STATUS_KO[s]])} />
        <label className="label">담당</label>
        <Seg<Owner> value={it.owner} onChange={(v) => set({ owner: v })} options={(['both', 'groom', 'bride', 'parents'] as Owner[]).map((o) => [o, ownerLabel(o, p)])} />
        <label className="label">마감일</label>
        <div className="row">
          <input className="input" style={{ width: 170 }} type="date" value={hasDate(p) || it.dueSet ? it.due : ''} onChange={(e) => isYmd(e.target.value) && set({ due: e.target.value })} />
          {it.dueSet && (
            <button className="linkbtn small" onClick={() => set({ due: null })}>
              권장일로
            </button>
          )}
          <span className="muted small" style={{ whiteSpace: "nowrap" }}>{hasDate(p) ? `${fmtShort(it.start)}부터 권장` : '결혼 날짜를 정하면 권장일이 나와요'}</span>
        </div>
      </div>
      {it.tip && <p className="ck-tip">{it.tip}</p>}

      <h4 className="ck-h">메모 (둘이 같이 봐요)</h4>
      <TextField multiline value={it.memo} placeholder="견적, 연락처, 정한 것" onSave={(v) => set({ memo: v.slice(0, 5000) })} />
      <h4 className="ck-h">
        <Icon name="lock" size={14} /> 나만 보는 메모
      </h4>
      <TextField multiline value={privText} placeholder="상대에게 보내지 않아요" onSave={(v) => void setPrivateNote('checklist:' + it.id, v)} />

      {(albums.length > 0 || boards.length > 0 || records.length > 0 || exps.length > 0 || links.length > 0) && (
        <>
          <h4 className="ck-h">이 항목에 모인 것</h4>
          <div className="list">
            {albums.map((a) => (
              <Rel key={a.id} icon="compare" text={a.name ?? '업체'} onClick={() => go('album/' + a.id)} />
            ))}
            {boards.map((a) => (
              <Rel key={a.id} icon="compare" text={a.name ?? '비교 보드'} onClick={() => go('compare/' + a.id)} />
            ))}
            {records.map((a) => (
              <Rel key={a.id} icon="record" text={a.name ?? '확정 기록'} onClick={() => go('records/' + a.id)} />
            ))}
            {exps.map((a) => (
              <Rel key={a.id} icon="budget" text={`${a.title ?? '지출'} ${a.amount ? man(a.amount) : ''}`} onClick={() => go('budget')} />
            ))}
            {links.map((a) => (
              <Rel key={a.id} icon="link" text={a.title ?? a.url ?? '링크'} onClick={() => a.url && void window.api.openExternal(a.url)} />
            ))}
          </div>
        </>
      )}
      <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
        {catForItem(it.id) && (
          <button className="btn small" onClick={() => go(`pick/${catForItem(it.id)}`)}>
            <Icon name="compare" size={14} /> 후보 비교하기
          </button>
        )}
        <button className="btn small" onClick={() => go(`budget/new:${it.id}`)}>
          <Icon name="budget" size={14} /> 지출 적기
        </button>
      </div>

      {relFaq.length > 0 && (
        <>
          <h4 className="ck-h">관련 질문</h4>
          <FaqList items={relFaq.slice(0, 5)} />
        </>
      )}

      {fairList.length > 0 && (
        <>
          <h4 className="ck-h">{it.fair === 'wedding' ? '여러 홀을 한 번에 비교하는 방법' : '가까운 일정'}</h4>
          {it.fair === 'wedding' && <p className="sub small" style={{ margin: '0 0 4px' }}>웨딩박람회에서는 여러 홀의 견적과 계약 조건을 한자리에서 들어 볼 수 있어요.</p>}
          <FairLines fairs={fairList} place="checklist" />
        </>
      )}

      <h4 className="ck-h">댓글</h4>
      <Comments target={'checklist:' + it.id} label={it.title} />

      <div className="row" style={{ marginTop: 16, gap: 6 }}>
        <button className="btn ghost small" onClick={() => set({ order: it.order - 1.5 })}>
          위로
        </button>
        <button className="btn ghost small" onClick={() => set({ order: it.order + 1.5 })}>
          아래로
        </button>
        <div className="grow" />
        {it.custom ? (
          <button
            className="btn ghost small danger"
            onClick={() => {
              void db.remove('checklist', it.id)
              go('checklist')
            }}
          >
            <Icon name="trash" size={14} /> 지우기
          </button>
        ) : (
          <button className="btn ghost small" onClick={() => set({ hidden: !it.hidden })}>
            {it.hidden ? '다시 보이기' : '숨기기'}
          </button>
        )}
      </div>
    </aside>
  )
}

function Rel({ icon, text, onClick }: { icon: string; text: string; onClick: () => void }): JSX.Element {
  return (
    <button className="li rel" onClick={onClick}>
      <Icon name={icon} size={15} />
      <span className="grow ellipsis">{text}</span>
      <Icon name="chevronRight" size={14} />
    </button>
  )
}
