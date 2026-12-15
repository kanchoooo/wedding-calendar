import { joinRoom, selfId } from 'trystero'
import type { JsonValue, MessageAction, RequestAction, Room } from 'trystero'

/**
 * 방 들어가기 · 짝 확인 · 메시지 서명 (커플 동기화 방과 휴대폰 업로드 방이 같이 쓴다)
 *
 * 방 규칙 (휴대폰 업로드 쪽 /app/upload 도 똑같이 따른다 · docs/P2P_약속.md):
 *  appId   = 'wedding-calendar.v1.k7q2' · 릴레이 = RELAYS (직접 지정, Trystero 기본 목록이 바뀌어도 같은 곳에서 만나게)
 *  방 이름 = hex(SHA-256(비밀값 ‖ "wc/room"))의 앞 40자
 *  password = hex(HMAC-SHA256(비밀값, "wc/password")) (시그널링 SDP 를 암호화)
 *  짝 확인 = 연결 직후 서로 무작위 16바이트를 보내고 HMAC(비밀값, "wc/auth" ‖ 상대 무작위 ‖ 내 selfId) 를 돌려받아 확인. 틀리면 끊는다
 *  메시지 = { d: 내용, t: 보낸 시각(ms), m: hex(HMAC(서명 키, t ‖ "." ‖ JSON(d))) } · 서명 키 = SHA-256(비밀값 ‖ "wc/mac")
 */
export const APP_ID = 'wedding-calendar.v1.k7q2'
export const RELAYS = [
  'wss://nos.lol',
  'wss://relay.nostr.dev.br',
  'wss://nostr.robosats.org',
  'wss://relay.layer.systems',
  'wss://relay.piazza.today',
  'wss://nostr.rblb.it',
  'wss://relay.degmods.com'
]

export { selfId }

const enc = new TextEncoder()
const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const unhex = (h: string): Uint8Array => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)))
const cat = (...parts: (Uint8Array | string)[]): Uint8Array => {
  const bs = parts.map((p) => (typeof p === 'string' ? enc.encode(p) : p))
  const out = new Uint8Array(bs.reduce((s, b) => s + b.length, 0))
  let o = 0
  for (const b of bs) {
    out.set(b, o)
    o += b.length
  }
  return out
}
const sha256 = async (d: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', d as BufferSource))
const hmacKey = (raw: Uint8Array): Promise<CryptoKey> => crypto.subtle.importKey('raw', raw as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
const hmac = async (key: CryptoKey, d: Uint8Array | string): Promise<string> => hex(await crypto.subtle.sign('HMAC', key, (typeof d === 'string' ? enc.encode(d) : d) as BufferSource))

export interface Keys {
  roomId: string
  password: string
  auth: CryptoKey
  mac: CryptoKey
}

export async function deriveKeys(secretHex: string): Promise<Keys> {
  const s = unhex(secretHex)
  const auth = await hmacKey(s)
  return {
    roomId: hex(await sha256(cat(s, 'wc/room'))).slice(0, 40),
    password: await hmac(auth, 'wc/password'),
    auth,
    mac: await hmacKey(await sha256(cat(s, 'wc/mac')))
  }
}

export type Signed = { d: JsonValue; t: number; m: string } & { [k: string]: JsonValue }

export async function sign(k: Keys, d: JsonValue): Promise<Signed> {
  const t = Date.now()
  return { d, t, m: await hmac(k.mac, `${t}.${JSON.stringify(d)}`) }
}

export async function verify(k: Keys, raw: unknown): Promise<JsonValue | undefined> {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Partial<Signed>
  if (typeof r.t !== 'number' || typeof r.m !== 'string' || !('d' in r)) return undefined
  const want = await hmac(k.mac, `${r.t}.${JSON.stringify(r.d)}`)
  return want === r.m ? (r.d as JsonValue) : undefined
}

export async function macOf(k: Keys, s: string): Promise<string> {
  return hmac(k.mac, s)
}

export interface Joined {
  room: Room
  keys: Keys
  /** 짝 확인을 통과한 상대 */
  verified: Set<string>
  action: <T extends JsonValue>(name: string) => MessageAction<T>
  request: (name: string) => RequestAction<JsonValue, JsonValue | ArrayBuffer>
}

/** 방에 들어가 연결 직후 짝 확인(HMAC 주고받기)을 한다. 확인 못 한 상대와는 아무것도 주고받지 않는다 */
export async function join(secretHex: string, opts: { maxReceiveBytes: number; onError: (msg: string) => void; onVerified: (peerId: string) => void }): Promise<Joined> {
  const keys = await deriveKeys(secretHex)
  const verified = new Set<string>()
  const room = joinRoom(
    {
      appId: APP_ID,
      password: keys.password,
      maxReceiveBytes: opts.maxReceiveBytes,
      relayConfig: { urls: RELAYS, warnOnRelayFailure: false },
      rtcConfig: {
        iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }]
      }
    },
    keys.roomId,
    {
      onJoinError: (d) => opts.onError(d.error),
      handshakeTimeoutMs: 15000,
      onPeerHandshake: async (peerId, send, receive) => {
        const mine = crypto.getRandomValues(new Uint8Array(16))
        await send({ n: hex(mine) })
        const a = (await receive()).data as { n?: string }
        if (typeof a?.n !== 'string' || a.n.length !== 32) throw new Error('bad handshake')
        await send({ p: await hmac(keys.auth, `wc/auth${a.n}${selfId}`) })
        const b = (await receive()).data as { p?: string }
        if (b?.p !== (await hmac(keys.auth, `wc/auth${hex(mine)}${peerId}`))) throw new Error('auth failed')
        verified.add(peerId)
        opts.onVerified(peerId)
      }
    }
  )
  const action = <T extends JsonValue>(name: string): MessageAction<T> => room.makeAction<T>(name) as MessageAction<T>
  const request = (name: string): RequestAction<JsonValue, JsonValue | ArrayBuffer> => room.makeAction<JsonValue, JsonValue | ArrayBuffer>(name, { kind: 'request' }) as unknown as RequestAction<JsonValue, JsonValue | ArrayBuffer>
  room.onPeerLeave = (peerId) => verified.delete(peerId)
  return { room, keys, verified, action, request }
}
