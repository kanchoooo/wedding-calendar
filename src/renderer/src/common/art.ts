/**
 * 앱에 넣은 그림 (코덱스로 만들어 scripts/art/slice.py 로 자름 · 원본·프롬프트는 art-src/)
 *  - 기본 화면 캐릭터: pets/<이름>/0..8.png = 서기 · 걷기 A · 걷기 B · 손 흔들기 · 잠자기 · 하트 · 앉기 · 점프 · 시무룩 (F)
 *  - 이모티콘 묶음(카카오톡처럼 27개): stickers/<묶음>/0..26.webp · 문구는 scripts/art/caption.py 가 폰트(주아·개구, OFL)로 얹음
 */
const petFiles = import.meta.glob('../assets/pets/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const stickerFiles = import.meta.glob('../assets/stickers/*/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

function group(files: Record<string, string>): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [path, url] of Object.entries(files)) {
    const m = /\/([^/]+)\/(\d+)\.(png|webp)$/.exec(path)
    if (!m) continue
    ;(out[m[1]] ??= [])[Number(m[2])] = url
  }
  return out
}

export const PET_FRAMES = group(petFiles)
export const DEFAULT_PETS: { id: string; name: string; role: 'bride' | 'groom' }[] = [
  { id: 'puppy', name: '강아지 신부', role: 'bride' },
  { id: 'tanuki', name: '너구리 신랑', role: 'groom' }
]

/** 자세 번호 */
export const F = { idle: 0, walkA: 1, walkB: 2, wave: 3, sleep: 4, heart: 5, sit: 6, jump: 7, sad: 8 } as const

export const STICKERS = group(stickerFiles)
export const STICKER_SETS: { key: string; name: string }[] = [
  { key: 'couple', name: '말랑 커플' },
  { key: 'baby', name: '아기 부부' },
  { key: 'smug', name: '킹받는 커플' }
]
export const STICKER_KO = ['안녕', '고마워', '미안해', '사랑해', 'ㅇㅋ', '좋아', 'ㅋㅋㅋ', '엉엉', '흥', '잘 자', '굿모닝', '보고 싶어', '뭐 해', '화이팅', '축하해', '헐', '배고파', '수고했어', '이거 어때', '계약 완료', '예산 초과', '같이 가자', '고민 중', '결혼하자', '최고야', '부끄', '기다릴게']

export function stickerUrl(ref: string | null | undefined): string | null {
  const m = /^([a-z]+)\/(\d+)$/.exec(ref ?? '')
  return m ? (STICKERS[m[1]]?.[Number(m[2])] ?? null) : null
}

/** 사람의 캐릭터 그림 4장 (사용자가 올린 그림이 있으면 그것) */
export interface PetSpec {
  kind: 'default' | 'custom'
  id?: string
  photos?: string[]
}

export function petFrames(spec: PetSpec | undefined, role: 'bride' | 'groom' | undefined, mediaUrl: (id: string) => string): string[] {
  if (spec?.kind === 'custom' && spec.photos?.length) {
    const p = spec.photos.map(mediaUrl)
    if (p.length >= 9) return p.slice(0, 9)
    // 한 장 또는 네 장(서기·걷기·걷기·손 흔들기)이면 나머지 자세는 비슷한 것으로
    const idle = p[0]
    const wave = p[3] ?? idle
    return [idle, p[1] ?? idle, p[2] ?? p[1] ?? idle, wave, idle, wave, idle, wave, idle]
  }
  const id = spec?.kind === 'default' && spec.id && PET_FRAMES[spec.id] ? spec.id : role === 'groom' ? 'tanuki' : 'puppy'
  return PET_FRAMES[id]
}
