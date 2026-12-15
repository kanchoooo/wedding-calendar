/**
 * 휴대폰 업로드 방 (기획서 3-6 · 업로드 창이 열려 있는 동안만)
 * 휴대폰 쪽(웨딩엑스포 /app/upload)과 주고받는 것 (docs/P2P_약속.md):
 *  휴대폰 → PC  hi     {}                             (서명) 앨범 목록 달라 (목록을 받을 때까지 2초마다)
 *  PC → 휴대폰  albums {albums:[{id,name,type}]}    (서명)
 *  휴대폰 → PC  album  {name, type}                  (서명) 새 앨범 만들기 → albums 다시
 *  휴대폰 → PC  photo  바이너리(사진 한 장) + metadata {album, name, size, m}
 *               m = hex(HMAC(서명 키, album ‖ "|" ‖ name ‖ "|" ‖ size))
 *  PC → 휴대폰  got    {name, ok}                     (서명)
 */
import type { JsonValue } from 'trystero'
import { join, macOf, sign, verify, type Joined } from './net'

const api = window.syncApi
const MAX = 40 * 1024 * 1024
let cur: { secret: string; j: Joined } | null = null
let received = 0

export async function startUpload(secret: string): Promise<void> {
  if (cur?.secret === secret) return
  await stopUpload()
  received = 0
  const j = await join(secret, {
    maxReceiveBytes: MAX,
    onError: (msg) => void api.uploadStatus({ phones: 0, received, message: msg }),
    onVerified: (peerId) => {
      void sendAlbums(peerId)
      void api.uploadStatus({ phones: j.verified.size, received })
    }
  })
  cur = { secret, j }
  const albums = j.action<JsonValue>('albums')
  const album = j.action<JsonValue>('album')
  const photo = j.room.makeAction<ArrayBuffer>('photo')
  const got = j.action<JsonValue>('got')
  const hi = j.action<JsonValue>('hi')
  hi.onReceive = (c) => c.byteLength < 4096
  // 휴대폰이 「hi」를 보내면 앨범 목록으로 답한다 (짝 확인 직후 보낸 목록이 버려질 수 있어서)
  hi.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId) || (await verify(j.keys, raw)) === undefined) return
    await sendAlbums(peerId)
  }
  album.onReceive = (c) => c.byteLength < 4096
  photo.onReceive = (c) => j.verified.has(c.peerId) && c.byteLength <= MAX
  j.room.onPeerLeave = (peerId) => {
    j.verified.delete(peerId)
    void api.uploadStatus({ phones: j.verified.size, received })
  }

  async function sendAlbums(peerId?: string): Promise<void> {
    const list = await api.uploadAlbums()
    await albums.send(await sign(j.keys, { albums: list } as unknown as JsonValue), peerId ? { target: peerId } : undefined)
  }

  album.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return
    const d = (await verify(j.keys, raw)) as { name?: string; type?: string } | undefined
    if (!d || typeof d.name !== 'string' || !d.name.trim()) return
    await api.uploadAddAlbum(d.name.trim().slice(0, 40), ['hall', 'dress', 'studio', 'makeup', 'etc'].includes(String(d.type)) ? String(d.type) : 'etc')
    await sendAlbums()
  }

  photo.onMessage = async (data, { peerId, metadata }) => {
    if (!j.verified.has(peerId)) return
    const m = (metadata ?? {}) as { album?: string; name?: string; size?: number; m?: string }
    const ok = typeof m.album === 'string' && typeof m.name === 'string' && m.size === data.byteLength && m.m === (await macOf(j.keys, `${m.album}|${m.name}|${m.size}`))
    let saved = false
    if (ok) {
      try {
        await api.uploadPhoto(m.album!, m.name!.slice(0, 120), new Uint8Array(data))
        saved = true
        received++
      } catch (err) {
        void api.log('upload save failed', String(err))
      }
    }
    void api.uploadStatus({ phones: j.verified.size, received })
    await got.send(await sign(j.keys, { name: String(m.name ?? ''), ok: saved } as JsonValue), { target: peerId })
  }
}

export async function stopUpload(): Promise<void> {
  if (!cur) return
  try {
    await cur.j.room.leave()
  } catch {
    /* 무시 */
  }
  cur = null
  void api.uploadStatus({ phones: 0, received })
}
