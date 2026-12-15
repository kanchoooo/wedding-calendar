import { useEffect, useState, type JSX } from 'react'
import { addMonths, diffDays, fmtLong, fmtShort, isYmd, type Ymd } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, todayYmd, useRow, useRows } from '@/store/db'
import { hasDate, me, partner, setProfile, useProfile } from '@/store/profile'
import { useFaq } from '@/data/feeds'
import { FaqList } from '@/common/FaqView'
import { Icon } from '@/common/icons'
import { Modal, TextField, toast } from '@/common/ui'
import { commas, man, parseWon, won } from '@/common/format'
import { go } from '@/app/router'
import { PhotoStrip } from './Album'

/**
 * 확정 기록 (records 모음 · 기획서 3-8)
 * 계약금·잔금을 적으면 가계부(expenses: rec:<id>:deposit / :balance)와 달력에 저절로 들어간다.
 */
type FieldType = 'text' | 'money' | 'date' | 'time' | 'number' | 'long'
interface FieldDef {
  k: string
  label: string
  type: FieldType
  hint?: string
}
interface KindDef {
  key: string
  name: string
  cat: string
  item: string
  fields: FieldDef[]
}

const COMMON_TOP: FieldDef[] = [
  { k: 'name', label: '업체·곳 이름', type: 'text' },
  { k: 'contact', label: '담당자·연락처', type: 'text' }
]
const MONEY: FieldDef[] = [
  { k: 'total', label: '총액', type: 'money' },
  { k: 'deposit', label: '계약금', type: 'money' },
  { k: 'depositDate', label: '계약금 낸 날', type: 'date' },
  { k: 'balance', label: '잔금', type: 'money' },
  { k: 'balanceDate', label: '잔금일', type: 'date' }
]
const COMMON_END: FieldDef[] = [
  { k: 'includes', label: '포함 내역', type: 'long', hint: '기본으로 들어간 것, 서비스로 받은 것' },
  { k: 'extras', label: '추가금 항목', type: 'long', hint: '원본·헬퍼·얼리스타트·피팅비처럼 따로 내는 것' },
  { k: 'penalty', label: '위약금·해지 조건', type: 'long', hint: '계약서에 적힌 그대로' },
  { k: 'memo', label: '메모', type: 'long' }
]

export const KINDS: KindDef[] = [
  {
    key: 'venue',
    name: '웨딩홀',
    cat: 'cat.venue',
    item: 'venue.contract',
    fields: [
      { k: 'date', label: '예식 날짜', type: 'date' },
      { k: 'time', label: '예식 시간', type: 'time' },
      { k: 'hall', label: '홀 이름', type: 'text' },
      { k: 'meal', label: '식대(1인)', type: 'money' },
      { k: 'minGuests', label: '보증 인원', type: 'number' },
      { k: 'rental', label: '대관료', type: 'money' }
    ]
  },
  { key: 'sdm', name: '스드메 패키지', cat: 'cat.sdm', item: 'sdm.contract', fields: [] },
  { key: 'studio', name: '스튜디오', cat: 'cat.sdm.studio', item: 'sdm.studio', fields: [{ k: 'date', label: '촬영 날짜', type: 'date' }] },
  { key: 'dress', name: '드레스', cat: 'cat.sdm.dress', item: 'sdm.dress', fields: [{ k: 'date', label: '가봉 날짜', type: 'date' }] },
  { key: 'makeup', name: '메이크업', cat: 'cat.sdm.makeup', item: 'sdm.makeup', fields: [] },
  { key: 'snap', name: '본식 스냅·영상', cat: 'cat.snap', item: 'sdm.snap', fields: [] },
  {
    key: 'honeymoon',
    name: '신혼여행',
    cat: 'cat.honeymoon',
    item: 'honeymoon.book',
    fields: [
      { k: 'dest', label: '여행지', type: 'text' },
      { k: 'date', label: '출발', type: 'date' },
      { k: 'back', label: '돌아오는 날', type: 'date' },
      { k: 'passportMe', label: '내 여권 만료일', type: 'date' },
      { k: 'passportPartner', label: '상대 여권 만료일', type: 'date' }
    ]
  },
  { key: 'yemul', name: '예물', cat: 'cat.yemul', item: 'gifts.yemul', fields: [] },
  { key: 'yedan', name: '예단', cat: 'cat.yedan', item: 'gifts.yedan', fields: [] },
  { key: 'hanbok', name: '한복', cat: 'cat.attire', item: 'attire.hanbok', fields: [{ k: 'date', label: '맞춤·대여 날짜', type: 'date' }] },
  { key: 'suit', name: '예복', cat: 'cat.attire', item: 'attire.suit', fields: [{ k: 'date', label: '찾는 날', type: 'date' }] },
  { key: 'invitation', name: '청첩장', cat: 'cat.invitation', item: 'invitation.make', fields: [{ k: 'count', label: '수량', type: 'number' }] },
  { key: 'house', name: '신혼집', cat: 'cat.house', item: 'home.house', fields: [{ k: 'address', label: '주소', type: 'text' }, { k: 'date', label: '입주일', type: 'date' }] },
  { key: 'appliance', name: '혼수 가전', cat: 'cat.appliance', item: 'home.appliance', fields: [{ k: 'date', label: '배송일', type: 'date' }] },
  { key: 'etc', name: '기타', cat: 'cat.etc', item: '', fields: [{ k: 'date', label: '날짜', type: 'date' }] }
]

export interface Rec {
  kind?: string
  name?: string
  item?: string
  [k: string]: Json | undefined
}

export function Records({ rest }: { rest: string[] }): JSX.Element {
  const recs = useRows<Rec>('records')
  const [adding, setAdding] = useState(false)
  const id = rest[0]
  useEffect(() => {
    const m = /^new:(.+)$/.exec(id ?? '')
    if (m) {
      const k = KINDS.find((x) => x.key === m[1]) ?? KINDS[0]
      const nid = newId()
      void db.set('records', nid, { kind: k.key, name: '', item: k.item || null }).then(() => go('records/' + nid))
    }
  }, [id])
  if (id === 'summary') return <Summary />
  if (id && !id.startsWith('new:')) return <RecordView id={id} />
  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 14 }}>
        <p className="sub grow" style={{ margin: 0 }}>
          계약한 것을 종류별로 적어 두면 계약금·잔금은 가계부와 달력에 저절로 들어가요.
        </p>
        <button className="btn small" onClick={() => go('records/summary')}>
          <Icon name="print" size={15} /> 확정 요약(양가용)
        </button>
        <button className="btn primary small" onClick={() => setAdding(true)}>
          <Icon name="plus" size={15} /> 기록
        </button>
      </div>
      {recs.length ? (
        <div className="rec-grid">
          {recs
            .sort((a, b) => KINDS.findIndex((k) => k.key === a.kind) - KINDS.findIndex((k) => k.key === b.kind))
            .map((r) => {
              const k = KINDS.find((x) => x.key === r.kind) ?? KINDS[KINDS.length - 1]
              return (
                <button key={r.id} className="card pad rec-card" onClick={() => go('records/' + r.id)}>
                  <span className="tag accent">{k.name}</span>
                  <b>{r.name || '이름 없음'}</b>
                  <span className="sub small">
                    {[typeof r.date === 'string' && isYmd(r.date) ? fmtShort(r.date) : '', typeof r.total === 'number' ? man(r.total) : ''].filter(Boolean).join(' · ')}
                  </span>
                  {typeof r.balanceDate === 'string' && isYmd(r.balanceDate) && <span className="muted small">잔금일 {fmtShort(r.balanceDate)}</span>}
                </button>
              )
            })}
        </div>
      ) : (
        <div className="card">
          <div className="empty">
            <img src={new URL('../assets/empty-records.png', import.meta.url).href} alt="" />
            <b>아직 확정한 것이 없어요</b>
            <span>웨딩홀부터 계약하면 여기에 적어 주세요. 계약서 사진도 같이 넣어 둘 수 있어요.</span>
            <button className="btn primary" onClick={() => setAdding(true)}>
              기록 만들기
            </button>
          </div>
        </div>
      )}
      <PreContract />
      {adding && (
        <Modal title="무엇을 확정했나요?" onClose={() => setAdding(false)}>
          <div className="chips">
            {KINDS.map((k) => (
              <button key={k.key} className="chip" onClick={() => go('records/new:' + k.key)}>
                {k.name}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

/** 계약 전 확인 카드: FAQ 에서 위약금·철회·추가금·가격 공개 문항을 모아 보인다 (출처 표시 규칙은 FAQ 와 같음) */
function PreContract(): JSX.Element | null {
  const faq = useFaq()
  if (!faq) return null
  const re = /위약금|철회|추가금|해지|가격.*공개|계약서/
  const list = faq.items.filter((i) => (i.checklist === 'venue.contract' || i.checklist === 'sdm.contract') && re.test(i.q)).slice(0, 6)
  if (!list.length) return null
  return (
    <div className="card pad" style={{ marginTop: 18 }}>
      <div className="card-h">
        <h3>계약 전에 꼭 확인할 것</h3>
      </div>
      <FaqList items={list} />
    </div>
  )
}

function RecordView({ id }: { id: string }): JSX.Element {
  const r = useRow<Rec>('records', id)
  const p = useProfile()
  const today = todayYmd()
  if (!r) {
    return (
      <div className="page">
        <button className="btn ghost" onClick={() => go('records')}>
          <Icon name="chevronLeft" /> 확정 기록
        </button>
      </div>
    )
  }
  const k = KINDS.find((x) => x.key === r.kind) ?? KINDS[KINDS.length - 1]
  const fields = [...COMMON_TOP, ...k.fields, ...MONEY, ...COMMON_END]
  const save = (key: string, v: Json): void => {
    void db.set('records', id, { [key]: v }).then(() => syncLinked(id))
  }
  const date = typeof r.date === 'string' && isYmd(r.date) ? r.date : null
  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost small" onClick={() => go('records')}>
          <Icon name="chevronLeft" size={15} /> 확정 기록
        </button>
        <span className="tag accent">{k.name}</span>
        {typeof r.vendor === 'string' && db.row('albums', r.vendor) && (
          <button className="linkbtn small" onClick={() => go('album/' + r.vendor)}>
            후보 비교에서 보기
          </button>
        )}
        <div className="grow" />
        <button
          className="btn ghost small danger"
          onClick={() => {
            void db.remove('records', id)
            for (const s of ['deposit', 'balance']) if (db.row('expenses', `rec:${id}:${s}`)) void db.remove('expenses', `rec:${id}:${s}`)
            go('records')
          }}
        >
          <Icon name="trash" size={14} /> 지우기
        </button>
      </div>
      {k.key === 'venue' && date && (!hasDate(p) || p.weddingDate !== date) && (
        <div className="ck-tip row" style={{ marginBottom: 12 }}>
          <span className="grow">예식 날짜 {fmtLong(date)}을 결혼 날짜로 정할까요? 체크리스트와 달력이 이 날짜에 맞춰져요.</span>
          <button className="btn small" onClick={() => void setProfile({ weddingDate: date, approxMonth: null, weddingTime: typeof r.time === 'string' ? r.time : null })}>
            결혼 날짜로 정하기
          </button>
        </div>
      )}
      <div className="card pad">
        <div className="rec-form">
          {fields.map((f) => (
            <div key={f.k} className={`field${f.type === 'long' ? ' wide' : ''}`}>
              <label>
                {f.k === 'passportMe' ? `${me(p)?.name || '내'} 여권 만료일` : f.k === 'passportPartner' ? `${partner(p)?.name || '상대'} 여권 만료일` : f.label}
              </label>
              <FieldInput f={f} value={r[f.k]} onSave={(v) => save(f.k, v)} />
              {f.hint && <span className="hint">{f.hint}</span>}
              {(f.k === 'passportMe' || f.k === 'passportPartner') && typeof r[f.k] === 'string' && date && <PassportWarn exp={r[f.k] as Ymd} back={(typeof r.back === 'string' && isYmd(r.back) ? r.back : date) as Ymd} />}
            </div>
          ))}
        </div>
        {k.key === 'venue' && typeof r.meal === 'number' && (p.guests ?? (typeof r.minGuests === 'number' ? r.minGuests : 0)) > 0 && (
          <p className="sub" style={{ marginBottom: 0 }}>
            식대 예상: {commas(r.meal)}원 × {String(p.guests ?? r.minGuests ?? "")}명 = <b>{man(r.meal * ((p.guests ?? (r.minGuests as number)) as number))}</b>
            {typeof r.rental === 'number' ? ` · 대관료 더하면 ${man(r.meal * ((p.guests ?? (r.minGuests as number)) as number) + r.rental)}` : ''}
          </p>
        )}
        {typeof r.balanceDate === 'string' && isYmd(r.balanceDate) && r.balanceDate >= today && <p className="hint">잔금일은 가계부 결제 일정과 달력에 들어가 있어요. 전날 알림을 드려요.</p>}
      </div>
      <div className="card pad" style={{ marginTop: 16 }}>
        <div className="card-h">
          <h3>계약서·견적서</h3>
        </div>
        <PhotoStrip albumId={'rec-' + id} emptyText="계약서나 견적서를 사진·PDF 로 넣어 두세요" />
      </div>
    </div>
  )
}

function PassportWarn({ exp, back }: { exp: Ymd; back: Ymd }): JSX.Element | null {
  if (!isYmd(exp)) return null
  const left = diffDays(exp, back)
  if (exp >= addMonths(back, 6)) return <span className="hint">돌아오는 날 기준 6개월 넘게 남았어요</span>
  return <span className="hint late-text">돌아오는 날 기준 {left < 0 ? '이미 만료돼요' : `${left}일밖에 안 남아요`}. 새로 받아야 할 수 있어요.</span>
}

function FieldInput({ f, value, onSave }: { f: FieldDef; value: Json | undefined; onSave: (v: Json) => void }): JSX.Element {
  if (f.type === 'date') return <input className="input" type="date" value={typeof value === 'string' ? value : ''} onChange={(e) => onSave(isYmd(e.target.value) ? e.target.value : null)} />
  if (f.type === 'money')
    return (
      <div className="row">
        <TextField className="input num" value={typeof value === 'number' ? commas(value) : ''} placeholder="원" onSave={(v) => onSave(parseWon(v))} />
        {typeof value === 'number' && <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{man(value)}</span>}
      </div>
    )
  if (f.type === 'number') return <TextField className="input num" value={typeof value === 'number' ? String(value) : ''} onSave={(v) => onSave(parseInt(v.replace(/\D/g, ''), 10) || null)} />
  if (f.type === 'long') return <TextField multiline value={typeof value === 'string' ? value : ''} onSave={(v) => onSave(v.slice(0, 5000) || null)} />
  return <TextField value={typeof value === 'string' ? value : ''} placeholder={f.type === 'time' ? '예: 오후 1시' : ''} onSave={(v) => onSave(v.trim().slice(0, 200) || null)} />
}

/** 확정 기록의 계약금·잔금 → 가계부 (정해진 id 라 둘이 같이 고쳐도 하나) */
function syncLinked(id: string): void {
  const r = db.row<Rec>('records', id)
  if (!r) return
  const k = KINDS.find((x) => x.key === r.kind) ?? KINDS[KINDS.length - 1]
  const label = r.name || k.name
  const changes: { col: 'expenses'; id: string; patch: Record<string, Json> }[] = []
  for (const [s, kind, dk, word] of [
    ['deposit', 'deposit', 'depositDate', '계약금'],
    ['balance', 'balance', 'balanceDate', '잔금']
  ] as const) {
    const amt = r[s]
    const eid = `rec:${id}:${s}`
    const ex = db.row('expenses', eid)
    if (typeof amt === 'number' && amt > 0) {
      const patch: Record<string, Json> = { title: `${label} ${word}`, cat: k.cat, amount: amt, kind, due: typeof r[dk] === 'string' ? (r[dk] as string) : null, record: id, item: k.item || null }
      if (!ex) Object.assign(patch, { paid: s === 'deposit', payer: 'both', method: 'card' })
      changes.push({ col: 'expenses', id: eid, patch })
    } else if (ex) changes.push({ col: 'expenses', id: eid, patch: { _del: true } })
  }
  void db.setMany(changes)
  // 확정 기록이 생기면 체크리스트 항목도 확정으로
  if (k.item && r.name) {
    const st = db.state.cols.checklist[k.item]?.f.status
    if (st !== 'done') void db.set('checklist', k.item, { status: 'done' })
  }
}

/** 확정 요약 한 장 (양가에 보여 드리기 · PDF·인쇄) */
function Summary(): JSX.Element {
  const p = useProfile()
  const recs = useRows<Rec>('records').sort((a, b) => KINDS.findIndex((k) => k.key === a.kind) - KINDS.findIndex((k) => k.key === b.kind))
  return (
    <div className="page summary">
      <div className="row no-print" style={{ marginBottom: 12 }}>
        <button className="btn ghost small" onClick={() => go('records')}>
          <Icon name="chevronLeft" size={15} /> 확정 기록
        </button>
        <div className="grow" />
        <button className="btn primary small" onClick={() => void window.api.printToPdf('결혼 준비 확정 요약.pdf').then((f) => f && toast('PDF 로 저장했어요'))}>
          <Icon name="download" size={15} /> PDF 로 저장
        </button>
      </div>
      <div className="card pad sum-sheet">
        <h2>
          {me(p)?.name ?? ''}
          {partner(p) ? ` · ${partner(p)!.name}` : ''} 결혼 준비 확정 요약
        </h2>
        <p className="sub">{hasDate(p) ? `${fmtLong(p.weddingDate!)}${p.weddingTime ? ' ' + p.weddingTime : ''}` : '날짜 미정'}</p>
        <table className="table">
          <thead>
            <tr>
              <th>종류</th>
              <th className="wrap">곳</th>
              <th>날짜</th>
              <th className="r">총액</th>
              <th>잔금일</th>
            </tr>
          </thead>
          <tbody>
            {recs.map((r) => (
              <tr key={r.id}>
                <td>{KINDS.find((k) => k.key === r.kind)?.name}</td>
                <td className="wrap">
                  {r.name}
                  {typeof r.hall === 'string' ? ` ${r.hall}` : ''}
                </td>
                <td>{typeof r.date === 'string' && isYmd(r.date) ? fmtShort(r.date) : ''}</td>
                <td className="r num">{typeof r.total === 'number' ? won(r.total) : ''}</td>
                <td>{typeof r.balanceDate === 'string' && isYmd(r.balanceDate) ? fmtShort(r.balanceDate) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="sub" style={{ textAlign: 'right' }}>
          합계 <b>{won(recs.reduce((s, r) => s + (typeof r.total === 'number' ? r.total : 0), 0))}</b>
        </p>
      </div>
    </div>
  )
}
