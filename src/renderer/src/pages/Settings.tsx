import { useEffect, useState, type JSX } from 'react'
import type { BackupInfo, PairInfo, SyncStatus } from '@shared/api'
import { fmtLong, isYmd } from '@shared/date'
import type { Conflict, Json } from '@shared/db'
import { INSTAGRAM_URL, MORE_APPS_URL, PRIVACY_URL, siteUrl } from '@shared/links'
import { pairLink } from '@shared/pair'
import { appInfo, db, setLocal, useDbVersion, useLocal } from '@/store/db'
import { me, partnerName, setProfile, useProfile } from '@/store/profile'
import { AREAS, areaLabel, SIDO } from '@/data/regions'
import { BASE_ITEMS } from '@/data/checklist'
import { Icon } from '@/common/icons'
import { Seg, TextField, toast } from '@/common/ui'
import { commas, josa, parseWon, stampKo } from '@/common/format'
import { ago } from '@/app/App'
import { PetSettings } from './PetSettings'

export function Settings({ rest }: { rest: string[] }): JSX.Element {
  useEffect(() => {
    if (rest[0] === 'pair') document.getElementById('pair')?.scrollIntoView({ block: 'start' })
  }, [rest])
  return (
    <div className="page set">
      <Conflicts />
      <Wedding />
      <Pair />
      <PetSettings />
      <ThisPc />
      <Backup />
      <About />
    </div>
  )
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section id={id} className="card pad set-sec">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function Wedding(): JSX.Element {
  const p = useProfile()
  const mine = me(p)
  return (
    <Section title="결혼 정보 (둘이 같이 봐요)">
      <div className="set-grid">
        <label>내 이름</label>
        <div className="row">
          <TextField value={mine?.name ?? ''} onSave={(v) => v.trim() && void setProfile({ [`who.${db.dev}`]: { name: v.trim().slice(0, 20), role: mine?.role ?? 'bride' } })} />
          <Seg<'groom' | 'bride'> value={mine?.role ?? 'bride'} onChange={(r) => void setProfile({ [`who.${db.dev}`]: { name: mine?.name ?? '', role: r } })} options={[['groom', '신랑'], ['bride', '신부']]} />
        </div>
        <label>결혼 날짜</label>
        <div className="row">
          <input className="input" style={{ width: 180 }} type="date" value={p.weddingDate ?? ''} onChange={(e) => void setProfile({ weddingDate: isYmd(e.target.value) ? e.target.value : null })} />
          <TextField className="input" value={p.weddingTime ?? ''} placeholder="시간 (예: 오후 1시)" onSave={(v) => void setProfile({ weddingTime: v.trim() || null })} />
          {isYmd(p.weddingDate) && <span className="sub small">{fmtLong(p.weddingDate)}</span>}
        </div>
        {!isYmd(p.weddingDate) && (
          <>
            <label>대략</label>
            <input className="input" style={{ width: 180 }} type="month" value={p.approxMonth ?? ''} onChange={(e) => void setProfile({ approxMonth: e.target.value || null })} />
          </>
        )}
        <label>지역</label>
        <div className="row">
          <select className="select" style={{ width: 180 }} value={p.region ?? ''} onChange={(e) => void setProfile({ region: e.target.value || null, area: null })}>
            <option value="">고르기</option>
            {SIDO.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {AREAS[p.region as keyof typeof AREAS] && (
            <select className="select" style={{ width: 150 }} value={p.area ?? ''} onChange={(e) => void setProfile({ area: e.target.value || null })}>
              <option value="">{p.region === '서울' ? '구 (선택)' : '시·군 (선택)'}</option>
              {AREAS[p.region as keyof typeof AREAS]!.map((a) => (
                <option key={a} value={a}>
                  {areaLabel(p.region, a)}
                </option>
              ))}
            </select>
          )}
        </div>
        <label>예상 하객 수</label>
        <TextField className="input num" value={p.guests ? String(p.guests) : ''} onSave={(v) => void setProfile({ guests: parseInt(v.replace(/\D/g, ''), 10) || null })} />
        <label>총예산</label>
        <div className="row">
          <TextField className="input num" value={p.budget ? commas(p.budget / 10000) : ''} placeholder="만 원" onSave={(v) => void setProfile({ budget: (parseWon(v) ?? 0) * 10000 || null })} />
          <span className="sub small">만 원</span>
        </div>
      </div>
    </Section>
  )
}

function Pair(): JSX.Element {
  const [info, setInfo] = useState<PairInfo | null>(null)
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [unlinking, setUnlinking] = useState(false)
  const p = useProfile()
  useEffect(() => {
    void window.api.pairInfo().then(setInfo)
    void window.api.syncStatus().then(setSync)
    void window.api.pairTakeLink().then((l) => l && setInput(l))
    const a = window.api.onPairChange(setInfo)
    const b = window.api.onSyncStatus(setSync)
    return () => {
      a()
      b()
    }
  }, [])
  const create = async (): Promise<void> => setCode(await window.api.pairCreate())
  const join = async (): Promise<void> => {
    try {
      setInfo(await window.api.pairJoin(input))
      setInput('')
      toast('연결 코드를 넣었어요. 상대 PC 가 켜져 있으면 곧 연결돼요.')
    } catch {
      toast('연결 코드가 맞지 않아요. 상대가 보낸 코드를 그대로 붙여 넣어 주세요.')
    }
  }
  if (!info) return <Section id="pair" title="커플 연결">{null}</Section>
  if (!info.paired)
    return (
      <Section id="pair" title="커플 연결">
        <p className="sub" style={{ marginTop: 0 }}>
          두 PC 가 서버 없이 직접 연결돼요. 체크리스트·일정·가계부·사진·대화가 둘 다 켜져 있을 때 맞춰지고, 한쪽만 켜져 있으면 모아 두었다가 다음에 맞춰요.
        </p>
        <div className="grid2">
          <div className="pair-box">
            <b>내가 먼저 만들기</b>
            <p className="sub small">연결 코드를 만들어 카카오톡 같은 메신저로 상대에게 보내요.</p>
            <button className="btn primary" onClick={() => void create()}>
              연결 코드 만들기
            </button>
          </div>
          <div className="pair-box">
            <b>상대에게 받은 코드 넣기</b>
            <p className="sub small">WC1- 로 시작하는 코드나 링크를 통째로 붙여 넣어도 돼요.</p>
            <div className="row">
              <input className="input grow" value={input} placeholder="WC1-…" onChange={(e) => setInput(e.target.value)} />
              <button className="btn" disabled={!input.trim()} onClick={() => void join()}>
                연결
              </button>
            </div>
          </div>
        </div>
      </Section>
    )
  const connected = sync?.state === 'connected'
  return (
    <Section id="pair" title="커플 연결">
      <div className="pair-status">
        <span className={`sync-dot ${connected ? 'on' : 'wait'}`} />
        <b>{connected ? `${josa(partnerName(p), '과', '와')} 연결됨` : info.partnerDev ? `${josa(partnerName(p), '을', '를')} 기다리는 중` : '상대가 코드를 넣기를 기다리는 중'}</b>
        <span className="sub small">{sync?.lastSync ? `마지막으로 맞춤 ${ago(sync.lastSync)}` : ''}</span>
        {(sync?.pendingFiles ?? 0) > 0 && <span className="tag amber">사진 {sync!.pendingFiles}장 주고받는 중</span>}
        <div className="grow" />
        <button className="btn small" onClick={() => void window.api.syncNow()}>
          <Icon name="refresh" size={14} /> 지금 맞추기
        </button>
      </div>
      <div className="confirm-box">
        <span className="sub small">확인 숫자</span>
        <b className="num">{info.confirm?.replace(/(\d{3})(\d{3})/, '$1 $2')}</b>
        <span className="sub small">두 PC 의 설정 화면에서 이 숫자가 같으면 제대로 짝지어진 거예요.</span>
      </div>
      {(code || !info.partnerDev) && <CodeBox code={code} />}
      {sync?.state === 'error' && <p className="hint late-text">{sync.message}</p>}
      <p className="hint">
        회사·학교 네트워크에서는 연결이 막힐 수 있어요. 그럴 땐 집 와이파이나 휴대폰 핫스팟에서 한 번 맞춰 주세요. 연결할 때 두 PC 의 인터넷 주소(IP)가 서로에게 보이고, 공개 릴레이는 서로를 찾아 주는 데만 쓰여요.
      </p>
      <div className="row" style={{ gap: 8 }}>
        {!unlinking ? (
          <button className="btn ghost small danger" onClick={() => setUnlinking(true)}>
            연결 끊기
          </button>
        ) : (
          <>
            <span className="sub small">연결을 끊어도 이 PC 의 자료는 그대로 남아요.</span>
            <button className="btn small danger" onClick={() => void window.api.pairUnlink().then(() => setUnlinking(false))}>
              끊기
            </button>
            <button className="btn small" onClick={() => setUnlinking(false)}>
              그만두기
            </button>
          </>
        )}
      </div>
    </Section>
  )
}

function CodeBox({ code: c0 }: { code: string | null }): JSX.Element {
  const [code, setCode] = useState(c0)
  useEffect(() => {
    if (!c0) void window.api.pairCode().then(setCode)
    else setCode(c0)
  }, [c0])
  if (!code) return <></>
  const msg = `웨딩캘린더에서 같이 준비해요. 앱의 설정 → 커플 연결에 이 코드를 붙여 넣어 주세요.\n${code}\n\n앱 받기: ${siteUrl('/app', 'settings')}`
  return (
    <div className="code-box">
      <span className="sub small">상대에게 보낼 연결 코드 (다른 사람에게는 보내지 마세요)</span>
      <code className="num">{code}</code>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn small primary" onClick={() => void window.api.copyText(msg).then(() => toast('보낼 글을 복사했어요. 메신저에 붙여 넣어 주세요.'))}>
          보낼 글 복사
        </button>
        <button className="btn small" onClick={() => void window.api.copyText(code).then(() => toast('코드를 복사했어요'))}>
          코드만 복사
        </button>
        <button className="btn small ghost" onClick={() => void window.api.copyText(pairLink(code)).then(() => toast('링크를 복사했어요'))}>
          링크로 복사
        </button>
      </div>
    </div>
  )
}

function ThisPc(): JSX.Element {
  const l = useLocal()
  const row = (k: 'openAtLogin' | 'closeToTray' | 'eventAlerts' | 'chatAlerts' | 'calendarFairs' | 'homeFairsCollapsed' | 'clipLinks' | 'widgetOn' | 'widgetOnTop', label: string, hint?: string): JSX.Element => (
    <label className="toggle-row">
      <input type="checkbox" checked={l[k]} onChange={(e) => void setLocal({ [k]: e.target.checked })} />
      <span className="grow">
        {label}
        {hint && <span className="hint" style={{ display: 'block' }}>{hint}</span>}
      </span>
    </label>
  )
  return (
    <Section title="이 PC">
      {row('openAtLogin', '컴퓨터를 켜면 자동으로 시작', '트레이에 조용히 켜져 있어야 상대와 바로 맞출 수 있어요')}
      {row('closeToTray', '창을 닫아도 트레이에 남기')}
      {row('widgetOn', '바탕화면에 D-day 위젯 두기', 'D-day · 오늘 할 일 · 다음 결제일을 작은 창으로 보여 줘요. 끌어서 옮길 수 있어요')}
      {l.widgetOn && row('widgetOnTop', 'D-day 위젯을 다른 창보다 위에')}
      {row('eventAlerts', '일정·결제일 알림 (전날 저녁·당일 아침)')}
      {row('chatAlerts', '새 메시지 알림')}
      {row('calendarFairs', '달력에 박람회 옅게 보기')}
      {row('homeFairsCollapsed', '홈의 박람회 칸 접기')}
      {row('clipLinks', '복사해 둔 링크를 정하기에 저장할지 묻기', '정하기 화면으로 돌아왔을 때 아직 저장 안 한 링크가 복사돼 있으면 한 줄로 물어요')}
    </Section>
  )
}

function Backup(): JSX.Element {
  const [list, setList] = useState<BackupInfo[]>([])
  const [confirm, setConfirm] = useState<string | null>(null)
  const l = useLocal()
  const load = (): void => void window.api.backupList().then(setList)
  useEffect(load, [])
  return (
    <Section title="백업">
      <label className="toggle-row">
        <input type="checkbox" checked={l.autoBackup} onChange={(e) => void setLocal({ autoBackup: e.target.checked })} />
        <span className="grow">하루 한 번 자동 백업 (최근 30개)</span>
      </label>
      <div className="row wrap" style={{ gap: 8, margin: '10px 0' }}>
        <button className="btn small" onClick={() => void window.api.backupNow().then(() => (load(), toast('백업했어요')))}>
          지금 백업
        </button>
        <button className="btn small" onClick={() => void window.api.backupExport().then((f) => f && toast('사진까지 넣어 저장했어요'))}>
          다른 PC 로 옮기기(내보내기)
        </button>
        <button className="btn small" onClick={() => void window.api.backupImport()}>
          백업 폴더에서 가져오기
        </button>
        <button className="btn small ghost" onClick={() => void window.api.backupOpenFolder()}>
          백업 폴더 열기
        </button>
      </div>
      <div className="list">
        {list.slice(0, 6).map((b) => (
          <div key={b.name} className="li">
            <span className="grow num">{stampKo(b.at)}</span>
            <span className="muted small num">{Math.max(1, Math.round(b.size / 1024))}KB</span>
            {confirm === b.name ? (
              <>
                <span className="small late-text">지금 자료가 이 때로 돌아가요</span>
                <button className="btn small danger" onClick={() => void window.api.backupRestore(b.name)}>
                  되돌리기
                </button>
                <button className="btn small" onClick={() => setConfirm(null)}>
                  그만두기
                </button>
              </>
            ) : (
              <button className="btn ghost small" onClick={() => setConfirm(b.name)}>
                이 때로 되돌리기
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="hint">사진은 자동 백업에 넣지 않고 원래 자리에 그대로 있어요. 내보내기에는 사진까지 들어가요.</p>
    </Section>
  )
}

/** 같은 칸을 둘이 따로 고친 것: 둘 다 보여 주고 고르게 */
function Conflicts(): JSX.Element | null {
  useDbVersion()
  const p = useProfile()
  const list: Conflict[] = db.state.conflicts
  if (!list.length) return null
  const pick = (c: Conflict, v: Json): void => void db.set(c.col, c.id, { [c.k]: v })
  return (
    <Section title={`둘이 같은 곳을 다르게 고쳤어요 (${list.length})`}>
      {list.map((c) => {
        const cur = db.state.cols[c.col][c.id]?.f[c.k] ?? null
        const label = describe(c)
        const who = c.otherBy === db.dev ? me(p)?.name || '나' : partnerName(p)
        return (
          <div key={c.key} className="conf">
            <span className="sub small">{label}</span>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn small" onClick={() => pick(c, cur)}>
                지금 값: {show(cur)}
              </button>
              <button className="btn small" onClick={() => pick(c, c.other)}>
                {who}의 값: {show(c.other)}
              </button>
            </div>
          </div>
        )
      })}
    </Section>
  )
}

const FIELD_KO: Record<string, string> = { due: '마감일', status: '상태', memo: '메모', owner: '담당', title: '이름', name: '이름', date: '날짜', time: '시간', amount: '금액', paid: '냄', payer: '낸 사람', weddingDate: '결혼 날짜', weddingTime: '예식 시간', region: '지역', guests: '하객 수', budget: '총예산', meal: '식대', minGuests: '보증 인원', rental: '대관료', total: '총액', deposit: '계약금', balance: '잔금', balanceDate: '잔금일', attend: '참석', gift: '축의금', plan: '예산' }

function describe(c: Conflict): string {
  const d = db.state.cols[c.col][c.id]?.f
  const name = ((d?.title ?? d?.name ?? (c.col === 'checklist' ? BASE_ITEMS.find((b) => b.id === c.id)?.title : '')) ?? '') as string
  const col: Record<string, string> = { checklist: '체크리스트', events: '일정', expenses: '가계부', records: '확정 기록', guests: '하객', albums: '앨범', profile: '결혼 정보', boards: '비교', links: '링크', budget: '가계부 분야', photos: '사진', dates: '날짜 후보', votes: '투표' }
  return `${col[c.col] ?? c.col}${name ? ` · ${name}` : ''} · ${FIELD_KO[c.k] ?? c.k}`
}

function show(v: Json): string {
  if (v === null || v === undefined || v === '') return '(비어 있음)'
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 40)
  return String(v).slice(0, 40)
}

function About(): JSX.Element {
  const info = appInfo()
  return (
    <Section title="정보">
      <p className="sub" style={{ marginTop: 0 }}>
        웨딩캘린더 PC {info.version} · 모든 자료는 이 PC 에 저장되고, 상대 PC 와는 직접 주고받아요. 익명 통계도 보내지 않아요.
      </p>
      <div className="row wrap" style={{ gap: 14 }}>
        <button className="linkbtn" onClick={() => void window.api.openExternal(siteUrl(PRIVACY_URL, 'settings'))}>
          개인정보 처리방침
        </button>
        <button className="linkbtn" onClick={() => void window.api.openExternal(siteUrl('/app', 'settings'))}>
          웨딩캘린더 PC 안내
        </button>
        <button className="linkbtn" onClick={() => void window.api.openExternal(MORE_APPS_URL)}>
          개발자의 다른 앱
        </button>
        <button className="linkbtn" onClick={() => void window.api.openExternal(INSTAGRAM_URL)}>
          인스타그램
        </button>
      </div>
    </Section>
  )
}
