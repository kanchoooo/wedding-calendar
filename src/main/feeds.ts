import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { net } from 'electron'
import { readJson, writeAtomic } from './files'
import { env } from './env'
import seedFairs from './seed/app_fairs.json'
import seedFaq from './seed/faq.json'
import seedTools from './seed/app_tools.json'

/**
 * 웨딩엑스포 데이터 (CLAUDE.md 7절)
 * 하루 한 번, 바뀌었을 때만(ETag·Last-Modified) 받아 userData/cache/ 에 둔다.
 * 실패하면 마지막 받은 것, 그것도 없으면 앱 안에 넣어 둔 처음 판(src/main/seed, 관제 관리자 견본 2026-12-15).
 */
const FILES = { fairs: 'app_fairs.json', faq: 'faq.json', tools: 'app_tools.json' } as const
type Name = keyof typeof FILES
const SEED: Record<Name, unknown> = { fairs: seedFairs, faq: seedFaq, tools: seedTools }
const BASE = 'https://wedding-expo.kr/data/'
const DAY = 24 * 60 * 60 * 1000

interface Meta {
  etag?: string
  lastModified?: string
  checkedAt?: number
}

export class Feeds {
  private dir: string
  private mem = new Map<Name, unknown>()

  constructor(userData: string) {
    this.dir = join(userData, 'cache')
    mkdirSync(this.dir, { recursive: true })
  }

  get(name: string): unknown {
    if (!(name in FILES)) return null
    const n = name as Name
    if (this.mem.has(n)) return this.mem.get(n)
    let data: unknown = null
    if (env.WC_FEED_DIR && existsSync(join(env.WC_FEED_DIR, FILES[n]))) data = readJson(join(env.WC_FEED_DIR, FILES[n]), null)
    if (!data) data = readJson(join(this.dir, FILES[n]), null)
    if (!valid(n, data)) data = SEED[n]
    this.mem.set(n, data)
    return data
  }

  refreshAll(): void {
    if (env.WC_FEED_DIR) return
    for (const n of Object.keys(FILES) as Name[]) void this.refresh(n)
    setTimeout(() => this.refreshAll(), 6 * 60 * 60 * 1000)
  }

  private async refresh(n: Name): Promise<void> {
    const metaFile = join(this.dir, FILES[n] + '.meta')
    const meta = readJson<Meta>(metaFile, {})
    if (meta.checkedAt && Date.now() - meta.checkedAt < DAY) return
    try {
      const headers: Record<string, string> = {}
      if (meta.etag) headers['If-None-Match'] = meta.etag
      if (meta.lastModified) headers['If-Modified-Since'] = meta.lastModified
      const res = await net.fetch(BASE + FILES[n], { headers, cache: 'no-store' })
      if (res.status === 304) {
        writeAtomic(metaFile, JSON.stringify({ ...meta, checkedAt: Date.now() }))
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const text = await res.text()
      const data = JSON.parse(text)
      if (!valid(n, data)) throw new Error('모양이 달라요')
      writeAtomic(join(this.dir, FILES[n]), text)
      writeAtomic(metaFile, JSON.stringify({ etag: res.headers.get('etag') ?? undefined, lastModified: res.headers.get('last-modified') ?? undefined, checkedAt: Date.now() }))
      this.mem.set(n, data)
    } catch (err) {
      // 아직 사이트에 없거나 인터넷이 없으면 마지막 것 · 처음 판을 그대로 쓴다 (한 시간 뒤 다시)
      writeAtomic(metaFile, JSON.stringify({ ...meta, checkedAt: Date.now() - DAY + 60 * 60 * 1000 }))
      console.warn(`[feeds] ${FILES[n]} 받기 실패: ${(err as Error).message}`)
    }
  }
}

function valid(n: Name, d: unknown): boolean {
  if (!d || typeof d !== 'object') return false
  const o = d as Record<string, unknown>
  if (n === 'fairs') return Array.isArray(o.fairs)
  if (n === 'faq') return Array.isArray(o.items) && Array.isArray(o.cats)
  return Array.isArray(o.tools)
}

