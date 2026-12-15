/**
 * 숨은 동기화 창 (CLAUDE.md 6절 · 본 창을 닫아도 P2P 유지)
 *
 * 커플 방 메시지 (모두 서명 · net.ts):
 *  hello {dev, vec, p}     연결되면 서로 보냄 → 받은 쪽은 상대 vec 이후의 변경을 보낸다
 *  ops   {ops, more}       변경 묶음 (300개씩) · 받으면 ack
 *  ack   {vec}             받고 난 뒤 내 vec (보낸 쪽 「전달 대기」 지우기)
 *  chunk (요청)  {sha, off} → 64KB 바이트 (없으면 빈 것) · sha256 은 받는 쪽이 끝에서 확인
 * 휴대폰 업로드 방 (업로드 창이 열려 있을 때만): albums · album · photo(바이너리) · got
 */
import type { JsonValue } from 'trystero'
import type { Op } from '@shared/db'
import type { PairInfo, SyncStatus } from '@shared/api'
import { join, sign, verify, type Joined } from './net'

const api = window.syncApi
const PROTO = 1
const CHUNK = 64 * 1024
const BATCH = 300

let myDev = ''
let cur: { secret: string; j: Joined } | null = null
let status: SyncStatus = { state: 'off', lastSync: null, pendingFiles: 0 }
let partner: { peerId: string; dev: string; vec: Record<string, number> } | null = null
let fileBusy = false
let restartTimer: ReturnType<typeof setTimeout> | null = null

const log = (...a: unknown[]): void => void api.log(...a)

function setStatus(p: Partial<SyncStatus>): void {
  status = { ...status, ...p }
  void api.status(status)
}

async function start(): Promise<void> {
  myDev = await api.dev()
  const secret = await api.secret()
  if (cur && cur.secret === secret) return
  await stop()
  if (!secret) {
    setStatus({ state: 'off', pendingFiles: 0 })
    return
  }
  setStatus({ state: 'searching', message: undefined })
  const j = await join(secret, {
    maxReceiveBytes: 4 * 1024 * 1024,
    onError: (msg) => {
      log('join error', msg)
      setStatus({ state: 'error', message: '연결 정보가 맞지 않아요. 연결 코드를 다시 확인해 주세요.' })
    },
    onVerified: (peerId) => {
      void sayHello(peerId)
      // 짝 확인 직후 보낸 hello 가 버려질 수 있어 답이 올 때까지 3초마다 다시
      const iv = setInterval(() => {
        if (!cur || cur.j !== j || !j.verified.has(peerId) || partner?.peerId === peerId) return clearInterval(iv)
        void sayHello(peerId)
      }, 3000)
    }
  })
  cur = { secret, j }
  const hello = j.action<JsonValue>('hello')
  const ops = j.action<JsonValue>('ops')
  const ack = j.action<JsonValue>('ack')
  const chunk = j.request('chunk')
  const typing = j.action<JsonValue>('typing')
  typing.onReceive = (c) => c.byteLength < 1024
  typing.onMessage = async (raw, { peerId }) => {
    if (j.verified.has(peerId) && (await verify(j.keys, raw)) !== undefined) void api.partnerTyping()
  }
  // 화면 캐릭터 상태 (위치·행동) · 서명은 같고 자주 오므로 크기만 작게 제한
  const pet = j.action<JsonValue>('pet')
  pet.onReceive = (c) => c.byteLength < 2048
  pet.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return
    const d = (await verify(j.keys, raw)) as Record<string, unknown> | undefined
    if (!d) return
    const x = typeof d.x === 'number' ? Math.max(0, Math.min(1, d.x)) : undefined
    const mode = typeof d.mode === 'string' ? d.mode.slice(0, 12) : undefined
    void api.partnerPet({ x, dir: d.dir === -1 ? -1 : 1, mode, ev: d.ev === 'heart' ? 'heart' : null, t: Date.now() })
  }
  offPet?.()
  offPet = api.onPetOut(async (st) => {
    if (!partner) return
    await pet.send(await sign(j.keys, st as unknown as JsonValue), { target: partner.peerId })
  })
  offTyping?.()
  let lastTyping = 0
  offTyping = api.onTypingOut(async () => {
    if (!partner || Date.now() - lastTyping < 2500) return
    lastTyping = Date.now()
    await typing.send(await sign(j.keys, { at: lastTyping }), { target: partner.peerId })
  })
  hello.onReceive = (c) => c.byteLength < 64 * 1024
  ack.onReceive = (c) => c.byteLength < 64 * 1024
  ops.onReceive = (c) => j.verified.has(c.peerId)
  // 요청은 작게, 응답(조각)은 64KB 까지
  chunk.onReceive = (c) => j.verified.has(c.peerId) && (c.kind === 'response' ? c.byteLength <= CHUNK + 4096 : c.byteLength < 4096)

  hello.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return
    const d = (await verify(j.keys, raw)) as { dev?: string; vec?: Record<string, number>; p?: number } | undefined
    if (!d || typeof d.dev !== 'string' || d.dev === myDev || !d.vec) return
    const isNew = partner?.peerId !== peerId
    partner = { peerId, dev: d.dev, vec: d.vec }
    void api.partnerSeen(d.dev)
    setStatus({ state: 'connected', message: undefined })
    if (isNew) void sayHello(peerId)
    await sendMissing(peerId, d.vec)
    void syncFiles()
  }
  ops.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return
    const d = (await verify(j.keys, raw)) as { ops?: unknown[]; more?: boolean } | undefined
    if (!d || !Array.isArray(d.ops)) return
    const r = await api.ingest(d.ops)
    const vec = await api.vec()
    void ack.send(await sign(j.keys, { vec } as JsonValue), { target: peerId })
    if (r.gap) void sayHello(peerId) // 빠진 것이 있으면 내 vec 을 다시 알려 처음부터 받는다
    if (!d.more) setStatus({ lastSync: Date.now() })
    if (r.applied) void syncFiles()
  }
  ack.onMessage = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return
    const d = (await verify(j.keys, raw)) as { vec?: Record<string, number> } | undefined
    if (!d?.vec || !partner) return
    partner.vec = d.vec
    await updateDelivered()
  }
  chunk.onRequest = async (raw, { peerId }) => {
    if (!j.verified.has(peerId)) return new ArrayBuffer(0)
    const d = (await verify(j.keys, raw)) as { sha?: string; off?: number } | undefined
    if (!d || typeof d.sha !== 'string' || typeof d.off !== 'number') return new ArrayBuffer(0)
    const b = await api.fileRead(d.sha, d.off, CHUNK)
    return b ? (b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer) : new ArrayBuffer(0)
  }
  j.room.onPeerLeave = (peerId) => {
    j.verified.delete(peerId)
    if (partner?.peerId === peerId) {
      partner = null
      setStatus({ state: 'searching' })
    }
  }

  async function sayHello(peerId: string): Promise<void> {
    const vec = await api.vec()
    await hello.send(await sign(j.keys, { dev: myDev, vec, p: PROTO } as JsonValue), { target: peerId })
  }

  async function sendMissing(peerId: string, vec: Record<string, number>): Promise<void> {
    const v = { ...vec }
    for (;;) {
      const list = await api.opsSince(v, BATCH)
      if (!list.length) break
      for (const op of list) v[op.dev] = Math.max(v[op.dev] ?? 0, op.seq)
      const more = list.length === BATCH
      await ops.send(await sign(j.keys, { ops: list as unknown as JsonValue, more } as JsonValue), { target: peerId })
      if (!more) break
    }
    setStatus({ lastSync: Date.now() })
  }

  // 화면에서 고친 것은 연결돼 있으면 바로 보낸다
  offLocal?.()
  offLocal = api.onLocalOps(async (list: Op[]) => {
    if (!partner || !cur) return
    const mine = list.filter((o) => o.dev === myDev)
    if (!mine.length) return
    await ops.send(await sign(j.keys, { ops: mine as unknown as JsonValue, more: false } as JsonValue), { target: partner.peerId })
  })

  // 파일: 기록에는 있는데 나한테 없는 사진을 상대에게서 64KB 씩 받는다
  async function syncFilesInner(): Promise<void> {
    const list = await api.fileList()
    const missing = list.filter((f) => f.have < f.size)
    setStatus({ pendingFiles: missing.length })
    for (const f of missing) {
      if (!partner) break
      let off = f.have
      let fails = 0
      while (off < f.size && partner) {
        let buf: ArrayBuffer | JsonValue
        try {
          buf = await chunk.request(await sign(j.keys, { sha: f.sha, off } as JsonValue), { target: partner.peerId, timeoutMs: 20000 })
        } catch (err) {
          log('chunk request failed', f.sha.slice(0, 8), off, String(err))
          if (++fails > 3) break
          continue
        }
        // 응답은 ArrayBuffer 또는 Uint8Array 로 온다
        const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : ArrayBuffer.isView(buf) ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) : null
        if (!bytes || bytes.byteLength === 0) break // 상대에게도 아직 없음
        const r = await api.fileWrite(f.sha, off, bytes, f.size)
        if (r === 'bad') break
        if (r === 'done') break
        off = await api.fileHas(f.sha)
      }
    }
    const after = (await api.fileList()).filter((f) => f.have < f.size).length
    setStatus({ pendingFiles: after })
  }
  syncFiles = async () => {
    if (fileBusy) return
    fileBusy = true
    try {
      await syncFilesInner()
    } catch (err) {
      log('file sync error', String(err))
    } finally {
      fileBusy = false
    }
  }
}

let offLocal: (() => void) | null = null
let offTyping: (() => void) | null = null
let offPet: (() => void) | null = null
let syncFiles: () => Promise<void> = async () => {}

/** 상대가 받은 내 변경의 마지막 시각 (대화 「전달 대기」) */
async function updateDelivered(): Promise<void> {
  if (!partner) return
  const pending = (await api.opsSince(partner.vec, 2000)).filter((o) => o.dev === myDev)
  setStatus({ deliveredUpTo: pending.length ? pending[0].t - 1 : Date.now() })
}

async function stop(): Promise<void> {
  offLocal?.()
  offLocal = null
  partner = null
  if (cur) {
    try {
      await cur.j.room.leave()
    } catch {
      /* 무시 */
    }
  }
  cur = null
}

function scheduleRestart(): void {
  if (restartTimer) clearTimeout(restartTimer)
  restartTimer = setTimeout(() => void start(), 500)
}

api.onPairChange((p: PairInfo) => {
  if (!p.paired) {
    void stop().then(() => setStatus({ state: 'off', pendingFiles: 0, lastSync: null }))
  } else scheduleRestart()
})
// 「지금 맞추기」: 방을 다시 열어 서로 hello 부터
api.onSyncNow(() => void stop().then(start))
// 파일 받기를 가끔 다시 시도 (상대가 나중에 받은 사진)
setInterval(() => void syncFiles(), 90_000)
// 네트워크가 다시 붙으면 다시 연결
window.addEventListener('online', () => void stop().then(start))

void start()

// ───────── 휴대폰 업로드 방 ─────────
import { startUpload, stopUpload } from './upload'
api.onUploadActive((secret) => {
  if (secret) void startUpload(secret)
  else void stopUpload()
})

