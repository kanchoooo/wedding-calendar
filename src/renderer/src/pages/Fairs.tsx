import { useState, type JSX } from 'react'
import { addDays, monthEnd, type Ymd } from '@shared/date'
import { newId } from '@shared/db'
import { db, todayYmd, useRows } from '@/store/db'
import { useProfile } from '@/store/profile'
import { SIDO } from '@/data/regions'
import { fairHref, fairImage, inRegion, KIND_KO, spanDays, useFairs, weekendOf, type Fair } from '@/data/feeds'
import type { FairKind } from '@/data/checklist'
import { fairWhen } from '@/common/FairBox'
import { Seg, toast } from '@/common/ui'
import { Icon } from '@/common/icons'
import { siteUrl } from '@shared/links'

/** 박람회 일정 (기획서 3-14): 이번 주말 · 내 지역 · 종류 · 날짜. 자세히 = 웨딩엑스포 상세 쪽(utm) */
type When = 'weekend' | 'month' | 'all'

export function Fairs(): JSX.Element {
  const p = useProfile()
  const today = todayYmd()
  const all = useFairs()
  const events = useRows<{ fair?: string }>('events')
  const going = new Set(events.map((e) => e.fair).filter(Boolean))
  const [when, setWhen] = useState<When>('weekend')
  const [region, setRegion] = useState<string>(p.region ?? '')
  const [kind, setKind] = useState<FairKind | ''>('')
  const [from, to]: [Ymd, Ymd] = when === 'weekend' ? weekendOf(today) : when === 'month' ? [today, monthEnd(today)] : [today, addDays(today, 120)]
  // 내 동네(서울 구 · 경기 시) 박람회를 먼저
  const near = (f: Fair): number => (region && region === p.region && p.area && f.sub_region === p.area ? 0 : 1)
  const list = all
    .filter((f) => f.date_start && (f.date_end ?? f.date_start) >= from && f.date_start <= to)
    .filter((f) => !region || inRegion(f, region))
    .filter((f) => !kind || f.kind === kind)
    .sort((a, b) => near(a) - near(b) || spanDays(a) - spanDays(b) || (a.date_start! < b.date_start! ? -1 : 1))
  const short = list.filter((f) => spanDays(f) <= 14)
  const long = list.filter((f) => spanDays(f) > 14)
  return (
    <div className="page">
      <div className="row wrap" style={{ gap: 10, marginBottom: 14 }}>
        <Seg<When>
          value={when}
          onChange={setWhen}
          options={[
            ['weekend', '이번 주말'],
            ['month', '이번 달'],
            ['all', '앞으로']
          ]}
        />
        <select className="select" style={{ width: 130, height: 32 }} value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">전국</option>
          {SIDO.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select className="select" style={{ width: 130, height: 32 }} value={kind} onChange={(e) => setKind(e.target.value as FairKind | '')}>
          <option value="">모든 종류</option>
          {(Object.keys(KIND_KO) as FairKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_KO[k]}
            </option>
          ))}
        </select>
        <div className="grow" />
        <button className="linkbtn small" onClick={() => void window.api.openInApp(siteUrl('/map', 'map'), '웨딩박람회 지도')}>
          지도로 보기
        </button>
      </div>
      <p className="sub small" style={{ margin: '0 0 12px' }}>
        웨딩박람회에서는 여러 업체의 견적과 계약 조건을 한자리에서 비교할 수 있어요. 입장은 대부분 무료예요.
      </p>
      {short.length ? (
        <div className="fcard-grid">
          {short.map((f) => (
            <FairCard key={f.id} f={f} going={going.has(f.id)} />
          ))}
        </div>
      ) : (
        <div className="card pad sub">이 조건에 맞는 일정이 없어요. 지역이나 기간을 넓혀 보세요.</div>
      )}
      {long.length > 0 && (
        <>
          <h3 style={{ margin: '26px 0 12px', fontSize: 15 }}>한 달 내내 여는 상설 상담</h3>
          <div className="fcard-grid">
            {long.slice(0, 12).map((f) => (
              <FairCard key={f.id} f={f} going={going.has(f.id)} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** 웨딩엑스포 홈과 같은 카드: 정사각형 그림 · 모집중 배지와 날짜 · 이름 · 장소 · 버튼 */
function FairCard({ f, going }: { f: Fair; going: boolean }): JSX.Element {
  const img = fairImage(f)
  const open = (): void => void window.api.openExternal(fairHref(f, 'fair_list'))
  return (
    <article className="fcard">
      <button className="fcard-thumb" onClick={open} aria-label={f.title}>
        {img ? <img src={img} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} /> : null}
        <span className="fcard-kind">{KIND_KO[f.kind]}</span>
      </button>
      <div className="fcard-body">
        <div className="fcard-meta">
          <span className="fbadge">{f.status || '모집중'}</span>
          <span className="small sub">{fairWhen(f)}</span>
        </div>
        <h3 className="fcard-title" onClick={open}>
          {f.title}
        </h3>
        <div className="fcard-info">
          <Icon name="fair" size={14} />
          <span className="ellipsis">{[f.place, f.sub_region || f.region].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="fcard-info">
          <Icon name="check" size={14} />
          <span>입장 {f.admission || '확인 필요'}</span>
        </div>
        <div className="fcard-foot">
          <button className="btn small primary grow" onClick={open}>
            자세히 보기
          </button>
          {going ? (
            <span className="tag sage">같이 가요</span>
          ) : (
            f.date_start &&
            spanDays(f) <= 14 && (
              <button
                className="btn small"
                onClick={() => {
                  void db.set('events', newId(), { title: f.title, date: f.date_start, who: 'both', fair: f.id, memo: `${f.place} ${f.address}`.trim() })
                  toast('둘의 달력에 넣었어요. 전날 알림을 드릴게요.')
                }}
              >
                둘이 같이 가기
              </button>
            )
          )}
        </div>
      </div>
    </article>
  )
}

export function Row({ f, going }: { f: Fair; going: boolean }): JSX.Element {
  const img = fairImage(f)
  return (
    <div className="fair-line">
      {img ? <img src={img} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} /> : <div className="ph" />}
      <div className="grow">
        <b className="ellipsis" style={{ display: 'block' }}>
          {f.title}
        </b>
        <div className="meta ellipsis">
          {fairWhen(f)} · {f.place || f.sub_region || f.region} · {KIND_KO[f.kind]} · 입장 {f.admission || '확인'}
        </div>
      </div>
      {going ? (
        <span className="tag sage">같이 가요</span>
      ) : (
        f.date_start &&
        spanDays(f) <= 14 && (
          <button
            className="btn ghost small"
            onClick={() => {
              void db.set('events', newId(), { title: f.title, date: f.date_start, who: 'both', fair: f.id, memo: `${f.place} ${f.address}`.trim() })
              toast('둘의 달력에 넣었어요. 전날 알림을 드릴게요.')
            }}
          >
            둘이 같이 가기
          </button>
        )
      )}
      <button className="linkbtn" onClick={() => void window.api.openExternal(fairHref(f, 'fair_list'))}>
        자세히
      </button>
    </div>
  )
}
