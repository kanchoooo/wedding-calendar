/**
 * 앱에 넣은 그림 (코덱스로 만들어 scripts/art/slice.py 로 자름 · 원본·프롬프트는 art-src/)
 *  - 기본 화면 캐릭터: pets/<이름>/0..3.png = 서기 · 걷기 A · 걷기 B · 손 흔들기
 *  - 이모티콘 묶음: stickers/<묶음>/0..8.png
 */
const petFiles = import.meta.glob('../assets/pets/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const stickerFiles = import.meta.glob('../assets/stickers/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

function group(files: Record<string, string>): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [path, url] of Object.entries(files)) {
    const m = /\/([^/]+)\/(\d+)\.png$/.exec(path)
    if (!m) continue
    ;(out[m[1]] ??= [])[Number(m[2])] = url
  }
  return out
}

export const PET_FRAMES = group(petFiles)
export const DEFAULT_PETS: { id: string; name: string; role: 'bride' | 'groom' }[] = [
  { id: 'bunny', name: '토끼 신부', role: 'bride' },
  { id: 'bear', name: '곰 신랑', role: 'groom' }
]

export const STICKERS = group(stickerFiles)
export const STICKER_SETS: { key: string; name: string }[] = [
  { key: 'animal', name: '토끼·곰' },
  { key: 'baby', name: '아기' },
  { key: 'smug', name: '킹받는' }
]
export const STICKER_KO = ['사랑해', '고마워', '웃겨', '슬퍼', '화났어', '좋아', '축하해', '졸려', '깜짝']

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
    return [p[0], p[1] ?? p[0], p[2] ?? p[1] ?? p[0], p[3] ?? p[0]]
  }
  const id = spec?.kind === 'default' && spec.id && PET_FRAMES[spec.id] ? spec.id : role === 'groom' ? 'bear' : 'bunny'
  return PET_FRAMES[id]
}
