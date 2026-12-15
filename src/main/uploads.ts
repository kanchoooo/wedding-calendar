import { existsSync, readFileSync } from 'fs'
import { randomBytes } from 'crypto'
import { safeStorage } from 'electron'
import { SITE } from '@shared/links'
import { secretToUploadCode } from '@shared/pair'
import { env } from './env'
import { writeAtomic } from './files'
import type { DbStore } from './store'

/**
 * 휴대폰 업로드 비밀값 (이 PC 하나에만 · 짝 비밀값과 따로)
 * 혼자 쓰는 사람도 쓸 수 있고, 휴대폰 사진이 상대 PC 로 두 번 가지 않게 이 PC 의 방을 따로 연다.
 * 업로드 창이 열려 있는 동안만 숨은 동기화 창이 이 방에 들어간다.
 */
export class Uploads {
  private secret: Buffer | null = null
  active = false

  constructor(
    private store: DbStore,
    private broadcast: (channel: string, ...args: unknown[]) => void
  ) {}

  private load(): Buffer {
    if (this.secret) return this.secret
    const bin = this.store.file('upload.bin')
    const key = this.store.file('upload.key')
    try {
      if (existsSync(bin)) this.secret = Buffer.from(safeStorage.decryptString(readFileSync(bin)), 'hex')
      else if (existsSync(key)) this.secret = Buffer.from(readFileSync(key, 'utf8').trim(), 'hex')
    } catch {
      this.secret = null
    }
    if (!this.secret) {
      this.secret = randomBytes(32)
      const hex = this.secret.toString('hex')
      if (env.WC_PLAIN_SECRET === '1' || !safeStorage.isEncryptionAvailable()) writeAtomic(key, hex)
      else writeAtomic(bin, safeStorage.encryptString(hex))
    }
    return this.secret
  }

  /** 업로드 창을 열면: QR 주소를 돌려주고 동기화 창에 방에 들어가라고 알린다 */
  open(): string {
    const s = this.load()
    this.active = true
    this.broadcast('upload:active', s.toString('hex'))
    return `${SITE}/app/upload#${secretToUploadCode(s.toString('hex'))}`
  }

  close(): void {
    this.active = false
    this.broadcast('upload:active', null)
  }

  secretHex(): string | null {
    return this.active ? this.load().toString('hex') : null
  }
}
