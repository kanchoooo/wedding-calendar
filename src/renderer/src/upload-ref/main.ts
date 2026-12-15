/**
 * 휴대폰 업로드 쪽 참고 구현 (웨딩엑스포 /app/upload 를 만들 때 본으로 · docs/P2P_약속.md 3절)
 * 앱 패키지에는 넣지 않는다. e2e 시험이 이 쪽을 「휴대폰」으로 띄워 PC 로 사진을 보낸다.
 */
import type { JsonValue } from 'trystero'
import { uploadCodeToSecret } from '@shared/pair'
import { join, macOf, sign, verify } from '../sync/net'

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T
const say = (t: string): void => void ($('state').textContent = t)
const line = (t: string): void => {
  const li = document.createElement('li')
  li.textContent = t
  $('log').appendChild(li)
  console.log('[phone] ' + t)
}

async function main(): Promise<void> {
  const secret = uploadCodeToSecret(decodeURIComponent(location.hash.slice(1)))
  history.replaceState(null, '', location.pathname) // 비밀값을 주소창에서 지운다
  if (!secret) return say('QR 주소가 맞지 않아요. PC 화면의 QR 을 다시 찍어 주세요.')
  let pc: string | null = null
  const j = await join(secret, {
    maxReceiveBytes: 256 * 1024,
    onError: (m) => say('연결하지 못했어요: ' + m),
    onVerified: (peerId) => {
      pc = peerId
      say('PC 와 연결됐어요. 앨범을 고르고 사진을 골라 주세요.')
      $<HTMLInputElement>('files').disabled = false
      line('connected')
    }
  })
  const albums = j.action<JsonValue>('albums')
  const album = j.action<JsonValue>('album')
  const photo = j.room.makeAction<ArrayBuffer>('photo')
  const got = j.action<JsonValue>('got')
  const hi = j.action<JsonValue>('hi')
  let haveAlbums = false
  // 앨범 목록을 받을 때까지 2초마다 달라고 한다
  const ask = setInterval(async () => {
    if (haveAlbums) return clearInterval(ask)
    if (pc) await hi.send(await sign(j.keys, {}), { target: pc })
  }, 2000)
  const waiting = new Map<string, (ok: boolean) => void>()
  albums.onMessage = async (raw) => {
    const d = (await verify(j.keys, raw)) as { albums?: { id: string; name: string; type: string }[] } | undefined
    if (!d?.albums) return
    haveAlbums = true
    const sel = $<HTMLSelectElement>('album')
    sel.innerHTML = '<option value="inbox">나중에 고를게요</option>' + d.albums.map((a) => `<option value="${a.id}">${a.name.replace(/[<&]/g, '')}</option>`).join('')
    line('albums ' + d.albums.length)
  }
  got.onMessage = async (raw) => {
    const d = (await verify(j.keys, raw)) as { name?: string; ok?: boolean } | undefined
    if (d?.name !== undefined) waiting.get(d.name)?.(!!d.ok)
  }
  j.room.onPeerLeave = (id) => {
    if (id === pc) say('PC 와 연결이 끊겼어요. PC 의 QR 창이 열려 있는지 확인해 주세요.')
  }

  async function sendOne(albumId: string, name: string, data: ArrayBuffer): Promise<boolean> {
    if (!pc) return false
    const m = await macOf(j.keys, `${albumId}|${name}|${data.byteLength}`)
    const done = new Promise<boolean>((res) => {
      waiting.set(name, res)
      setTimeout(() => res(false), 120000)
    })
    await photo.send(data, { target: pc, metadata: { album: albumId, name, size: data.byteLength, m }, onProgress: (p) => say(`${name} 보내는 중 ${Math.round(p * 100)}%`) })
    const ok = await done
    waiting.delete(name)
    line(`${name} ${ok ? '보냄' : '실패'}`)
    return ok
  }

  $<HTMLInputElement>('files').addEventListener('change', async (e) => {
    const files = [...((e.target as HTMLInputElement).files ?? [])]
    let n = 0
    for (const f of files) if (await sendOne($<HTMLSelectElement>('album').value, f.name, await f.arrayBuffer())) n++
    say(`${n}장을 PC 로 보냈어요.`)
  })

  // 시험용: e2e 가 부른다
  ;(window as unknown as Record<string, unknown>).__phone = {
    ready: () => !!pc,
    newAlbum: async (name: string) => album.send(await sign(j.keys, { name, type: 'hall' }), { target: pc! }),
    albums: () => [...$<HTMLSelectElement>('album').options].map((o) => [o.value, o.textContent]),
    send: sendOne
  }
}

void main()
