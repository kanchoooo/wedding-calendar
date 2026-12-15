import type { JSX } from 'react'
import { fmtShort } from '@shared/date'
import type { UtmPlace } from '@shared/links'
import { fairHref, fairImage, KIND_KO, type Fair } from '@/data/feeds'

/**
 * 박람회 한 줄 틀 (기획서 1절): 작은 썸네일 + 이름 + 날짜·장소 + 「자세히」
 * 「자세히」는 웨딩엑스포 상세 쪽을 브라우저로 연다(utm). 신청 링크를 앱이 직접 열지 않는다.
 */
export function FairLines({ fairs, place }: { fairs: Fair[]; place: UtmPlace }): JSX.Element {
  return (
    <div className="fair-lines">
      {fairs.map((f) => (
        <FairLine key={f.id} f={f} place={place} />
      ))}
    </div>
  )
}

export function FairLine({ f, place }: { f: Fair; place: UtmPlace }): JSX.Element {
  const img = fairImage(f)
  return (
    <div className="fair-line">
      {img ? <img src={img} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} /> : <div className="ph" />}
      <div className="grow">
        <b className="ellipsis" style={{ display: 'block' }}>
          {f.title}
        </b>
        <div className="meta ellipsis">{fairWhen(f)} · {f.place || f.sub_region || f.region}</div>
      </div>
      <button className="linkbtn" onClick={() => void window.api.openExternal(fairHref(f, place))}>
        자세히
      </button>
    </div>
  )
}

export function fairWhen(f: Fair): string {
  if (!f.date_start) return '일정 확인'
  if (!f.date_end || f.date_end === f.date_start) return fmtShort(f.date_start)
  return `${fmtShort(f.date_start)} ~ ${fmtShort(f.date_end)}`
}

export { KIND_KO }
