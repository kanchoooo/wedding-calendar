import { useEffect, useState, type JSX } from 'react'
import QRCode from 'qrcode'
import type { UploadStatus } from '@shared/api'
import { Modal } from '@/common/ui'

/**
 * 휴대폰에서 바로 올리기 (기획서 3-6)
 * PC 화면의 QR 을 휴대폰으로 찍으면 웨딩엑스포 업로드 쪽(/app/upload)이 열려 이 PC 로 사진을 직접 보낸다.
 * 업로드 비밀값은 QR 주소의 # 뒤에만 담겨 서버 로그에 남지 않는다. PC 가 켜져 있을 때만 된다.
 */
export function PhoneUpload({ onClose }: { onClose: () => void }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [st, setSt] = useState<UploadStatus>({ phones: 0, received: 0 })
  useEffect(() => {
    let live = true
    void window.api.uploadOpen().then(async (u) => {
      if (!live) return
      setUrl(u)
      setQr(await QRCode.toDataURL(u, { margin: 1, width: 280, color: { dark: '#2a2420', light: '#ffffff' } }))
    })
    const off = window.api.onUploadStatus(setSt)
    return () => {
      live = false
      off()
      void window.api.uploadClose()
    }
  }, [])
  return (
    <Modal title="휴대폰에서 바로 올리기" onClose={onClose}>
      <div className="row" style={{ gap: 20, alignItems: 'flex-start' }}>
        <div className="qr-box">{qr ? <img src={qr} alt="휴대폰으로 찍는 QR" /> : <span className="muted">만드는 중</span>}</div>
        <div className="stack grow">
          <ol className="steps-ol">
            <li>휴대폰 카메라로 QR 을 찍어요</li>
            <li>열린 쪽에서 앨범을 고르고 사진을 골라요</li>
            <li>이 PC 로 바로 들어와요(앱 설치 필요 없음)</li>
          </ol>
          <p className="hint">사진은 웨딩엑스포 서버를 거치지 않고 휴대폰에서 이 PC 로 직접 가요. 이 창을 닫으면 연결도 닫혀요. 아이폰 사진(HEIC)은 사파리가 JPEG 로 바꿔 보내요.</p>
          <div className="card pad" style={{ padding: '10px 14px' }}>
            {st.phones ? (
              <b>휴대폰 {st.phones}대 연결됨 · 받은 사진 {st.received}장</b>
            ) : (
              <span className="sub">휴대폰을 기다리는 중이에요</span>
            )}
            {st.message && <div className="hint">{st.message}</div>}
          </div>
          {url && (
            <button className="linkbtn small" style={{ alignSelf: 'flex-start' }} onClick={() => void window.api.copyText(url)}>
              주소 복사(휴대폰으로 보내기)
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
