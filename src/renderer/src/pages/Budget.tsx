import { useEffect, useMemo, useState, type JSX } from 'react'
import { fmtShort, isYmd } from '@shared/date'
import { newId, type Json } from '@shared/db'
import { db, todayYmd, useRows } from '@/store/db'
import { ownerLabel, useProfile, type Profile } from '@/store/profile'
import { ensureCats, KIND_KO, METHOD_KO, PAYER_KO, type Cat, type Expense, type Method, type PayKind, type Payer } from '@/data/budget'
import { Icon } from '@/common/icons'
import { Modal, Seg, toast, isEnter } from '@/common/ui'
import { commas, man, parseWon, won } from '@/common/format'
import { go } from '@/app/router'

type Tab = 'list' | 'cats' | 'schedule' | 'share'

export function payerLabel(x: Payer, p: Profile): string {
  if (x === 'groom' || x === 'bride') return ownerLabel(x, p)
  return PAYER_KO[x]
}

export function Budget({ rest }: { rest: string[] }): JSX.Element {
  useEffect(ensureCats, [])
  const p = useProfile()
  const today = todayYmd()
  const cats = useRows<Cat>('budget').sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
  const exps = useRows<Expense>('expenses')
  const [tab, setTab] = useState<Tab>('list')
  const [edit, setEdit] = useState<(Expense & { id: string }) | null>(null)
  const [catFilter, setCatFilter] = useState<string>('')

  // 체크리스트 등에서 「지출 적기」로 왔을 때
  useEffect(() => {
    const m = /^new:(.+)$/.exec(rest[0] ?? '')
    if (m) {
      setEdit({ id: newId(), item: m[1], kind: 'once', payer: 'both', method: 'card', cat: guessCat(m[1]) })
      go('budget')
    }
  }, [rest])

  const top = cats.filter((c) => !c.parent)
  const childOf = (id: string): string[] => [id, ...cats.filter((c) => c.parent === id).map((c) => c.id)]
  const net = (x: Expense): number => Math.max(0, (x.amount ?? 0) - (x.discount ?? 0))
  const total = exps.reduce((s, x) => s + net(x), 0)
  const paid = exps.filter((x) => x.paid).reduce((s, x) => s + net(x), 0)
  const budget = p.budget ?? 0
  const planSum = top.reduce((s, c) => s + (c.plan ?? 0), 0)
  const over = budget > 0 && total > budget

  const byCat = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of exps) {
      const c = cats.find((k) => k.id === x.cat)
      const key = c?.parent ?? x.cat ?? 'cat.etc'
      m.set(key, (m.get(key) ?? 0) + net(x))
    }
    return m
  }, [exps, cats])

  const list = exps
    .filter((x) => !catFilter || childOf(catFilter).includes(x.cat ?? ''))
    .sort((a, b) => ((a.due ?? '9') < (b.due ?? '9') ? -1 : (a.due ?? '9') > (b.due ?? '9') ? 1 : b._t - a._t))

  const exportX = async (): Promise<void> => {
    const catName = (id?: string): string => cats.find((c) => c.id === id)?.name ?? ''
    const f = await window.api.xlsxExport('웨딩캘린더 가계부.xlsx', [
      {
        name: '가계부',
        rows: [['분야', '항목', '구분', '금액', '할인', '결제일', '냄', '낸 사람', '결제 수단', '서비스', '메모'], ...list.map((x) => [catName(x.cat), x.title ?? '', KIND_KO[x.kind ?? 'once'], x.amount ?? 0, x.discount ?? 0, x.due ?? '', x.paid ? 'O' : '', PAYER_KO[x.payer ?? 'both'], METHOD_KO[x.method ?? 'card'], x.service ?? '', x.memo ?? ''])],
        widths: [16, 26, 8, 14, 10, 12, 5, 12, 10, 20, 30],
        money: [3, 4]
      },
      { name: '분야별', rows: [['분야', '예산', '쓴 돈(예정 포함)', '남은 예산'], ...top.map((c) => [c.name ?? '', c.plan ?? 0, byCat.get(c.id) ?? 0, (c.plan ?? 0) - (byCat.get(c.id) ?? 0)])], widths: [22, 14, 16, 14], money: [1, 2, 3] },
      { name: '분담', rows: [['낸 사람', '합계'], ...(Object.keys(PAYER_KO) as Payer[]).map((k) => [PAYER_KO[k], exps.filter((x) => (x.payer ?? 'both') === k).reduce((s, x) => s + net(x), 0)])], widths: [16, 16], money: [1] }
    ])
    if (f) toast('엑셀로 저장했어요')
  }

  const importX = async (): Promise<void> => {
    const sheets = await window.api.xlsxImport()
    if (!sheets?.length) return
    const rows = sheets[0].rows
    const head = (rows[0] ?? []).map((h) => String(h ?? '').replace(/\s/g, ''))
    const col = (...names: string[]): number => head.findIndex((h) => names.some((n) => h.includes(n)))
    const cName = col('분야', '항목분류', '카테고리'),
      cTitle = col('항목', '내용', '업체'),
      cAmt = col('금액', '비용', '가격'),
      cDue = col('결제일', '날짜', '일자'),
      cPaid = col('냄', '결제여부', '완료'),
      cPayer = col('낸사람', '부담')
    if (cAmt < 0) {
      toast('「금액」 칸이 있는 엑셀이어야 해요')
      return
    }
    const changes: { col: 'expenses' | 'budget'; id: string; patch: Record<string, Json> }[] = []
    const catByName = new Map(cats.map((c) => [c.name ?? '', c.id]))
    for (const r of rows.slice(1)) {
      const amt = typeof r[cAmt] === 'number' ? (r[cAmt] as number) : parseWon(String(r[cAmt] ?? ''))
      if (!amt) continue
      const cn = cName >= 0 ? String(r[cName] ?? '').trim() : ''
      let cat = catByName.get(cn) ?? (cn ? '' : 'cat.etc')
      if (!cat) {
        cat = 'cat.x.' + newId()
        catByName.set(cn, cat)
        changes.push({ col: 'budget', id: cat, patch: { name: cn.slice(0, 30), parent: null, order: 50 } })
      }
      const due = cDue >= 0 ? String(r[cDue] ?? '').replace(/[./]/g, '-').slice(0, 10) : ''
      const pyr = cPayer >= 0 ? String(r[cPayer] ?? '') : ''
      changes.push({
        col: 'expenses',
        id: newId(),
        patch: {
          title: String((cTitle >= 0 ? r[cTitle] : cn) ?? '').slice(0, 80) || cn || '지출',
          cat,
          amount: Math.round(amt),
          kind: 'once',
          due: isYmd(due) ? due : null,
          paid: cPaid >= 0 ? /^(o|y|예|완료|냄|true|1)$/i.test(String(r[cPaid] ?? '').trim()) : false,
          payer: /신랑측|시댁/.test(pyr) ? 'groomFamily' : /신부측|친정/.test(pyr) ? 'brideFamily' : /신랑/.test(pyr) ? 'groom' : /신부/.test(pyr) ? 'bride' : 'both',
          method: 'card'
        }
      })
    }
    await db.setMany(changes)
    toast(`${changes.filter((c) => c.col === 'expenses').length}건을 가져왔어요`)
  }

  return (
    <div className="page wide">
      <div className="bud-top">
        <Stat label="총예산" value={budget ? man(budget) : '정하지 않음'} sub={planSum ? `분야별 예산 합 ${man(planSum)}` : ''} onClick={() => go('settings')} />
        <Stat label="쓸 돈(예정 포함)" value={man(total)} sub={budget ? `예산의 ${Math.round((total / budget) * 100)}%` : ''} warn={over} />
        <Stat label="낸 돈" value={man(paid)} sub={`남은 결제 ${man(total - paid)}`} />
        <Stat label="남은 예산" value={budget ? man(budget - total) : '-'} warn={over} sub={over ? '예산을 넘었어요' : ''} />
      </div>
      {budget > 0 && (
        <div className="progress" style={{ margin: '4px 0 18px', height: 10 }}>
          <i style={{ width: `${Math.min(100, (total / budget) * 100)}%`, background: over ? 'var(--red)' : undefined }} />
        </div>
      )}
      <div className="row wrap" style={{ gap: 10, marginBottom: 14 }}>
        <Seg<Tab>
          value={tab}
          onChange={setTab}
          options={[
            ['list', '내역'],
            ['cats', '분야별'],
            ['schedule', '결제 일정'],
            ['share', '양가 분담']
          ]}
        />
        {tab === 'list' && (
          <select className="select" style={{ width: 180, height: 32 }} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="">모든 분야</option>
            {top.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <div className="grow" />
        <button className="btn small" onClick={() => void importX()}>
          <Icon name="upload" size={15} /> 엑셀 가져오기
        </button>
        <button className="btn small" onClick={() => void exportX()}>
          <Icon name="download" size={15} /> 엑셀로
        </button>
        <button className="btn primary small" onClick={() => setEdit({ id: newId(), kind: 'once', payer: 'both', method: 'card', cat: catFilter || 'cat.venue' })}>
          <Icon name="plus" size={15} /> 지출
        </button>
      </div>

      {tab === 'list' && (
        <div className="card">
          {list.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 28 }} />
                  <th className="wrap">항목</th>
                  <th>분야</th>
                  <th>구분</th>
                  <th className="r">금액</th>
                  <th>결제일</th>
                  <th>낸 사람</th>
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id} className="click" onClick={() => setEdit({ ...x })}>
                    <td>
                      <button
                        className={`sdot${x.paid ? ' done' : ''}`}
                        title={x.paid ? '냄' : '안 냄'}
                        onClick={(e) => {
                          e.stopPropagation()
                          void db.set('expenses', x.id, { paid: !x.paid })
                        }}
                      >
                        {x.paid && <Icon name="check" size={14} />}
                      </button>
                    </td>
                    <td className="wrap">
                      {x.title}
                      {x.discount ? <span className="tag sage" style={{ marginLeft: 6 }}>할인 {man(x.discount)}</span> : null}
                      {x.service ? <span className="tag blue" style={{ marginLeft: 6 }}>서비스</span> : null}
                    </td>
                    <td className="sub">{cats.find((c) => c.id === x.cat)?.name}</td>
                    <td className="sub">{KIND_KO[x.kind ?? 'once']}</td>
                    <td className="r num">{won(net(x))}</td>
                    <td className={`num${!x.paid && x.due && x.due < today ? ' late-text' : ''}`}>{x.due ? fmtShort(x.due) : ''}</td>
                    <td className="sub">{payerLabel(x.payer ?? 'both', p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">
              <b>아직 적은 지출이 없어요</b>
              <span>계약금부터 적어 보세요. 확정 기록에 넣은 계약금·잔금은 여기에 저절로 들어와요. 쓰던 엑셀 가계부가 있으면 가져올 수도 있어요.</span>
            </div>
          )}
        </div>
      )}

      {tab === 'cats' && (
        <div className="card pad">
          {top.map((c) => {
            const used = byCat.get(c.id) ?? 0
            const plan = c.plan ?? 0
            const pct = plan ? Math.min(100, (used / plan) * 100) : 0
            const ov = plan > 0 && used > plan
            return (
              <div key={c.id} className="bud-cat">
                <div className="row">
                  <b className="grow">{c.name}</b>
                  <span className={`num${ov ? ' late-text' : ''}`}>{man(used)}</span>
                  <span className="muted small num" style={{ width: 160, textAlign: 'right' }}>
                    예산{' '}
                    <PlanInput value={plan} onSave={(v) => void db.set('budget', c.id, { plan: v })} /> 만
                  </span>
                </div>
                <div className="progress" style={{ marginTop: 6 }}>
                  <i style={{ width: `${plan ? pct : used ? 100 : 0}%`, background: ov ? 'var(--red)' : plan ? undefined : 'var(--line-strong)' }} />
                </div>
                {cats.filter((k) => k.parent === c.id).length > 0 && (
                  <div className="muted small" style={{ marginTop: 4 }}>
                    {cats
                      .filter((k) => k.parent === c.id)
                      .map((k) => `${k.name} ${man(exps.filter((x) => x.cat === k.id).reduce((s, x) => s + net(x), 0))}`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            )
          })}
          <AddCat />
        </div>
      )}

      {tab === 'schedule' && (
        <div className="card pad">
          {exps.filter((x) => !x.paid && x.due).length ? (
            <div className="list">
              {exps
                .filter((x) => !x.paid && x.due)
                .sort((a, b) => (a.due! < b.due! ? -1 : 1))
                .map((x) => (
                  <div className="li click" key={x.id} onClick={() => setEdit({ ...x })}>
                    <span className={`num${x.due! < today ? ' late-text' : ''}`} style={{ width: 110 }}>
                      {fmtShort(x.due!)}
                    </span>
                    <span className="grow">{x.title}</span>
                    <span className="tag">{KIND_KO[x.kind ?? 'once']}</span>
                    <b className="num" style={{ width: 130, textAlign: 'right' }}>
                      {won(net(x))}
                    </b>
                  </div>
                ))}
            </div>
          ) : (
            <p className="sub">결제일이 정해진 남은 결제가 없어요.</p>
          )}
        </div>
      )}

      {tab === 'share' && <Share exps={exps} p={p} net={net} />}

      {edit && <ExpenseModal x={edit} cats={cats} p={p} onClose={() => setEdit(null)} />}
    </div>
  )
}

function guessCat(item: string): string {
  const s = item.split('.')[0]
  const map: Record<string, string> = { venue: 'cat.venue', sdm: 'cat.sdm', attire: 'cat.attire', gifts: 'cat.yemul', invitation: 'cat.invitation', honeymoon: 'cat.honeymoon', home: 'cat.appliance', ceremony: 'cat.ceremony', meeting: 'cat.etc' }
  if (item === 'sdm.studio') return 'cat.sdm.studio'
  if (item === 'sdm.dress') return 'cat.sdm.dress'
  if (item === 'sdm.makeup') return 'cat.sdm.makeup'
  if (item === 'home.house') return 'cat.house'
  if (item.startsWith('gifts.yedan') || item === 'gifts.ham' || item === 'gifts.pyebaek') return 'cat.yedan'
  return map[s] ?? 'cat.etc'
}

function Stat({ label, value, sub, warn, onClick }: { label: string; value: string; sub?: string; warn?: boolean; onClick?: () => void }): JSX.Element {
  return (
    <div className={`card pad stat${warn ? ' warn' : ''}${onClick ? ' click' : ''}`} onClick={onClick}>
      <span className="sub small">{label}</span>
      <b className="num">{value}</b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

function PlanInput({ value, onSave }: { value: number; onSave: (v: number | null) => void }): JSX.Element {
  const [v, setV] = useState(value ? commas(value / 10000) : '')
  return (
    <input
      className="plan-in num"
      value={v}
      placeholder="-"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const n = parseWon(v)
        onSave(n ? n * 10000 : null)
      }}
      onKeyDown={(e) => isEnter(e) && (e.target as HTMLInputElement).blur()}
    />
  )
}

function AddCat(): JSX.Element {
  const [name, setName] = useState('')
  return (
    <div className="row" style={{ marginTop: 14 }}>
      <input className="input" style={{ width: 220 }} value={name} placeholder="새 분야 이름" onChange={(e) => setName(e.target.value)} />
      <button
        className="btn small"
        disabled={!name.trim()}
        onClick={() => {
          void db.set('budget', 'cat.x.' + newId(), { name: name.trim().slice(0, 30), parent: null, order: 50 })
          setName('')
        }}
      >
        분야 더하기
      </button>
      <span className="hint">예산은 만 원 단위로 적어요</span>
    </div>
  )
}

function Share({ exps, p, net }: { exps: (Expense & { id: string })[]; p: Profile; net: (x: Expense) => number }): JSX.Element {
  const keys = Object.keys(PAYER_KO) as Payer[]
  const sum = (k: Payer): number => exps.filter((x) => (x.payer ?? 'both') === k).reduce((s, x) => s + net(x), 0)
  const total = keys.reduce((s, k) => s + sum(k), 0)
  const groomSide = sum('groom') + sum('groomFamily')
  const brideSide = sum('bride') + sum('brideFamily')
  return (
    <div className="grid2">
      <div className="card pad">
        <div className="card-h">
          <h3>누가 냈나</h3>
        </div>
        <table className="table">
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td>{payerLabel(k, p)}</td>
                <td className="r num">{won(sum(k))}</td>
                <td className="r muted small num" style={{ width: 60 }}>
                  {total ? Math.round((sum(k) / total) * 100) : 0}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card pad">
        <div className="card-h">
          <h3>양가 정산</h3>
        </div>
        <p className="sub" style={{ marginTop: 0 }}>
          둘이 같이 낸 {man(sum('both'))}을 빼고, 신랑측 {man(groomSide)} · 신부측 {man(brideSide)}을 냈어요.
        </p>
        {groomSide !== brideSide && (
          <p>
            반반으로 맞추려면 {groomSide > brideSide ? '신부측' : '신랑측'}이 <b>{man(Math.abs(groomSide - brideSide) / 2)}</b>을 더 내면 같아져요.
          </p>
        )}
        <p className="hint">분담 비율은 집안마다 달라요. 정한 방식이 있으면 메모에 남겨 두세요.</p>
      </div>
    </div>
  )
}

function ExpenseModal({ x, cats, p, onClose }: { x: Expense & { id: string }; cats: (Cat & { id: string })[]; p: Profile; onClose: () => void }): JSX.Element {
  const [v, setV] = useState({ ...x, amountText: x.amount ? commas(x.amount) : '', discountText: x.discount ? commas(x.discount) : '' })
  const exists = !!db.row('expenses', x.id)
  const amount = parseWon(v.amountText)
  const save = (): void => {
    if (!v.title?.trim() || !amount) return
    void db.set('expenses', x.id, {
      title: v.title.trim().slice(0, 80),
      cat: v.cat ?? 'cat.etc',
      amount,
      kind: v.kind ?? 'once',
      due: isYmd(v.due) ? v.due : null,
      paid: !!v.paid,
      payer: v.payer ?? 'both',
      method: v.method ?? 'card',
      discount: parseWon(v.discountText) || null,
      service: v.service?.trim() || null,
      memo: v.memo?.trim() || null,
      item: v.item ?? null
    })
    onClose()
  }
  return (
    <Modal
      title={exists ? '지출 고치기' : '지출 적기'}
      onClose={onClose}
      foot={
        <>
          {exists && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                void db.remove('expenses', x.id)
                onClose()
              }}
            >
              지우기
            </button>
          )}
          <button className="btn" onClick={onClose}>
            닫기
          </button>
          <button className="btn primary" disabled={!v.title?.trim() || !amount} onClick={save}>
            저장
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="row" style={{ gap: 12 }}>
          <div className="field grow">
            <label>항목</label>
            <input className="input" autoFocus value={v.title ?? ''} placeholder="예: 웨딩홀 계약금" onChange={(e) => setV({ ...v, title: e.target.value })} />
          </div>
          <div className="field">
            <label>분야</label>
            <select className="select" style={{ width: 170 }} value={v.cat ?? ''} onChange={(e) => setV({ ...v, cat: e.target.value })}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parent ? '  · ' : ''}
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}>
          <div className="field">
            <label>금액(원)</label>
            <input className="input num" style={{ width: 160 }} value={v.amountText} placeholder="1,000,000 또는 100만" onChange={(e) => setV({ ...v, amountText: e.target.value })} />
          </div>
          <span className="sub small" style={{ paddingBottom: 9 }}>
            {amount ? won(amount) : ''}
          </span>
          <div className="field">
            <label>할인(원)</label>
            <input className="input num" style={{ width: 120 }} value={v.discountText} onChange={(e) => setV({ ...v, discountText: e.target.value })} />
          </div>
          <div className="field">
            <label>결제일</label>
            <input className="input" type="date" value={v.due ?? ''} onChange={(e) => setV({ ...v, due: e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label>구분</label>
          <Seg<PayKind> value={v.kind ?? 'once'} onChange={(k) => setV({ ...v, kind: k })} options={(Object.keys(KIND_KO) as PayKind[]).map((k) => [k, KIND_KO[k]])} />
        </div>
        <div className="field">
          <label>낸 사람</label>
          <Seg<Payer> value={v.payer ?? 'both'} onChange={(k) => setV({ ...v, payer: k })} options={(Object.keys(PAYER_KO) as Payer[]).map((k) => [k, payerLabel(k, p)])} />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field">
            <label>결제 수단</label>
            <Seg<Method> value={v.method ?? 'card'} onChange={(k) => setV({ ...v, method: k })} options={(Object.keys(METHOD_KO) as Method[]).map((k) => [k, METHOD_KO[k]])} />
          </div>
          <label className="row" style={{ gap: 6, marginTop: 20, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!v.paid} onChange={(e) => setV({ ...v, paid: e.target.checked })} /> 이미 냈어요
          </label>
        </div>
        <div className="field">
          <label>서비스로 받은 것</label>
          <input className="input" value={v.service ?? ''} placeholder="예: 폐백실 무료, 원본 파일" onChange={(e) => setV({ ...v, service: e.target.value })} />
        </div>
        <div className="field">
          <label>메모</label>
          <textarea className="textarea" style={{ minHeight: 60 }} value={v.memo ?? ''} onChange={(e) => setV({ ...v, memo: e.target.value })} />
        </div>
      </div>
    </Modal>
  )
}

