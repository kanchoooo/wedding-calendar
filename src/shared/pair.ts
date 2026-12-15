/**
 * 연결 코드: 「WC1-」 + 짝 비밀값(32바이트)의 base64url 43자 = 47자
 * 링크로 보낼 때는 weddingcalendar://pair#<코드> (주소의 # 조각에만 담아 서버 로그에 안 남게)
 * 붙여넣은 메시지·링크 안에서도 찾아낸다.
 */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function hexToBytes(hex: string): number[] {
  const out: number[] = []
  for (let i = 0; i < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16))
  return out
}

function b64url(bytes: number[]): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    const chars = i + 1 >= bytes.length ? 2 : i + 2 >= bytes.length ? 3 : 4
    for (let k = 0; k < chars; k++) s += B64[(n >> (18 - 6 * k)) & 63]
  }
  return s
}

function unb64url(s: string): number[] | null {
  const out: number[] = []
  let buf = 0
  let bits = 0
  for (const c of s) {
    const v = B64.indexOf(c)
    if (v < 0) return null
    buf = (buf << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.push((buf >> bits) & 255)
    }
  }
  return out
}

export function secretToPairCode(hex: string): string {
  return 'WC1-' + b64url(hexToBytes(hex))
}

export function pairCodeToSecret(input: string): string | null {
  const m = /WC1-([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(String(input).trim().slice(0, 2000))
  if (!m) return null
  const bytes = unb64url(m[1])
  if (!bytes || bytes.length !== 32) return null
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function pairLink(code: string): string {
  return `weddingcalendar://pair#${code}`
}

/** 휴대폰 업로드 코드: 「WCU1-」 + 업로드 비밀값 base64url 43자 (QR 주소의 # 뒤) */
export function secretToUploadCode(hex: string): string {
  return 'WCU1-' + b64url(hexToBytes(hex))
}

export function uploadCodeToSecret(input: string): string | null {
  const m = /WCU1-([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(String(input).trim().slice(0, 2000))
  if (!m) return null
  const bytes = unb64url(m[1])
  if (!bytes || bytes.length !== 32) return null
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}
