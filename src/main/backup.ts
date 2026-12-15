import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import type { BackupInfo } from '@shared/api'
import { removeQuiet } from './files'
import type { DbStore } from './store'

/**
 * 자동 백업 (하루 한 번, 최근 30개): userData/backups/<YYYY-MM-DD_HHmmss>/
 * 기록·변경 기록·나만 보는 메모만 넣는다(사진은 media/ 에 그대로 있고 크기가 커서 빼고, 내보내기에만 넣는다).
 */
const FILES = ['state.json', 'ops.jsonl', 'private.json']
const KEEP = 30

function stamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export class Backups {
  readonly dir: string

  constructor(
    private store: DbStore,
    private userData: string
  ) {
    this.dir = join(userData, 'backups')
  }

  list(): BackupInfo[] {
    if (!existsSync(this.dir)) return []
    return readdirSync(this.dir)
      .filter((n) => /^\d{4}-\d{2}-\d{2}_\d{6}$/.test(n))
      .map((name) => {
        const d = join(this.dir, name)
        let size = 0
        for (const f of FILES) {
          try {
            size += statSync(join(d, f)).size
          } catch {
            /* 없음 */
          }
        }
        return { name, at: statSync(d).mtimeMs, size }
      })
      .sort((a, b) => (a.name < b.name ? 1 : -1))
  }

  now(): BackupInfo {
    this.store.saveNow()
    const name = stamp()
    const d = join(this.dir, name)
    mkdirSync(d, { recursive: true })
    let size = 0
    for (const f of FILES) {
      const src = this.store.file(f)
      if (!existsSync(src)) continue
      copyFileSync(src, join(d, f))
      size += statSync(src).size
    }
    for (const old of this.list().slice(KEEP)) removeQuiet(join(this.dir, old.name))
    return { name, at: Date.now(), size }
  }

  /** 오늘 백업이 없으면 만든다 */
  daily(): void {
    if (!this.store.local.autoBackup) return
    const today = stamp().slice(0, 10)
    if (this.list().some((b) => b.name.startsWith(today))) return
    try {
      this.now()
    } catch (err) {
      console.warn('[backup] 실패', err)
    }
  }

  /** 백업 폴더의 파일을 data/ 로 되돌린다 (되돌리기 직전 상태도 백업해 둠). 앱을 다시 켜야 반영된다 */
  restoreFiles(name: string): void {
    if (!/^\d{4}-\d{2}-\d{2}_\d{6}$/.test(name)) throw new Error('bad backup name')
    const d = join(this.dir, name)
    if (!existsSync(join(d, 'state.json'))) throw new Error('백업에 state.json 이 없어요')
    this.now()
    for (const f of FILES) {
      const src = join(d, f)
      if (existsSync(src)) copyFileSync(src, this.store.file(f))
      else removeQuiet(this.store.file(f))
    }
  }

  /** 다른 PC 로 옮기기: 고른 폴더 안에 「웨딩캘린더 백업 날짜」 폴더(기록 + 사진) */
  exportTo(parent: string): string {
    this.store.saveNow()
    const out = join(parent, `웨딩캘린더 백업 ${stamp().slice(0, 10)}`)
    mkdirSync(out, { recursive: true })
    for (const f of FILES) {
      const src = this.store.file(f)
      if (existsSync(src)) copyFileSync(src, join(out, f))
    }
    const media = join(this.userData, 'media')
    if (existsSync(media)) cpSync(media, join(out, 'media'), { recursive: true })
    return out
  }

  /** 내보낸 폴더에서 가져오기 (지금 것은 백업해 둠). 앱을 다시 켜야 반영된다 */
  importFrom(folder: string): void {
    if (!existsSync(join(folder, 'state.json'))) throw new Error('웨딩캘린더 백업 폴더가 아니에요')
    this.now()
    for (const f of FILES) {
      const src = join(folder, f)
      if (existsSync(src)) copyFileSync(src, this.store.file(f))
    }
    const media = join(folder, 'media')
    if (existsSync(media)) cpSync(media, join(this.userData, 'media'), { recursive: true })
  }
}
