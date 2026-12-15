import { existsSync, readFileSync } from 'fs'
import { createHmac, randomBytes } from 'crypto'
import { safeStorage } from 'electron'
import type { PairInfo } from '@shared/api'
import { pairCodeToSecret, secretToPairCode } from '@shared/pair'
import { readJson, removeQuiet, writeAtomic } from './files'
import { env } from './env'
import type { DbStore } from './store'

/**
 * 짝 비밀값 (CLAUDE.md 6절)
 * 32바이트 무작위 · 처음 한 번 연결 코드(또는 weddingcalendar://pair#코드)로만 주고받는다.
 * 이 PC 에는 키체인(safeStorage)으로 암호화해 data/pair.bin 에 둔다. 화면에는 비밀값을 넘기지 않는다.
 */
interface PairMeta {
  pairedAt: number
  partnerDev: string | null
}

export class Pairing {
  private secret: Buffer | null = null
  private meta: PairMeta | null
  private listeners = new Set<(p: PairInfo) => void>()

  constructor(private store: DbStore) {
    this.meta = readJson<PairMeta | null>(store.file('pair.json'), null)
    this.secret = this.load()
    if (!this.secret) this.meta = null
  }

  private plain(): boolean {
    return env.WC_PLAIN_SECRET === '1' || !safeStorage.isEncryptionAvailable()
  }

  private load(): Buffer | null {
    try {
      const bin = this.store.file('pair.bin')
      const key = this.store.file('pair.key')
      if (existsSync(bin)) return Buffer.from(safeStorage.decryptString(readFileSync(bin)), 'hex')
      if (existsSync(key)) return Buffer.from(readFileSync(key, 'utf8').trim(), 'hex')
    } catch (err) {
      console.warn('[pair] 비밀값을 못 읽었어요', err)
    }
    return null
  }

  private save(secret: Buffer): void {
    const hex = secret.toString('hex')
    if (this.plain()) writeAtomic(this.store.file('pair.key'), hex)
    else writeAtomic(this.store.file('pair.bin'), safeStorage.encryptString(hex))
    this.secret = secret
    this.meta = { pairedAt: Date.now(), partnerDev: null }
    writeAtomic(this.store.file('pair.json'), JSON.stringify(this.meta))
    this.emit()
  }

  onChange(fn: (p: PairInfo) => void): void {
    this.listeners.add(fn)
  }

  private emit(): void {
    const info = this.info()
    for (const fn of this.listeners) fn(info)
  }

  info(): PairInfo {
    if (!this.secret || !this.meta) return { paired: false, confirm: null, partnerDev: null, pairedAt: null }
    const n = createHmac('sha256', this.secret).update('wedding-calendar/confirm').digest().readUInt32BE(0) % 1_000_000
    return { paired: true, confirm: String(n).padStart(6, '0'), partnerDev: this.meta.partnerDev, pairedAt: this.meta.pairedAt }
  }

  secretHex(): string | null {
    return this.secret?.toString('hex') ?? null
  }

  /** 새 짝 비밀값 → 상대에게 보낼 연결 코드 */
  create(): string {
    const s = randomBytes(32)
    this.save(s)
    return secretToPairCode(s.toString('hex'))
  }

  /** 지금 짝의 연결 코드를 다시 보여 주기 */
  code(): string | null {
    return this.secret ? secretToPairCode(this.secret.toString('hex')) : null
  }

  join(code: string): PairInfo {
    const hex = pairCodeToSecret(String(code))
    if (!hex) throw new Error('연결 코드가 맞지 않아요')
    this.save(Buffer.from(hex, 'hex'))
    return this.info()
  }

  unlink(): void {
    this.secret = null
    this.meta = null
    for (const f of ['pair.bin', 'pair.key', 'pair.json']) removeQuiet(this.store.file(f))
    this.emit()
  }

  partnerSeen(dev: string): void {
    if (!this.meta || typeof dev !== 'string' || dev === this.store.st.dev || this.meta.partnerDev === dev) return
    this.meta = { ...this.meta, partnerDev: dev.slice(0, 40) }
    writeAtomic(this.store.file('pair.json'), JSON.stringify(this.meta))
    this.emit()
  }
}
