import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync, writeSync } from 'fs'
import { createHash } from 'crypto'
import { basename, extname, join } from 'path'
import { nativeImage, net, protocol } from 'electron'
import { pathToFileURL } from 'url'
import { newId, rows, type Op } from '@shared/db'
import type { DbStore } from './store'
import { removeQuiet } from './files'

/**
 * 사진·도안·계약서 파일 (CLAUDE.md 5절)
 *  media/<앨범 id>/<sha256>.<확장자>  원본 그대로
 *  thumbs/<sha256>.jpg              미리보기(긴 변 640)
 *  media/.partial/<sha256>.part     상대에게서 받는 중인 조각
 * 화면은 wcmedia://photo/<사진 id> · wcmedia://thumb/<사진 id> 로 본다.
 */
export const OK_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'pdf'])
const MAX_FILE = 80 * 1024 * 1024

interface PhotoRow {
  id: string
  album?: string
  sha?: string
  ext?: string
  size?: number
}

export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: 'wcmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
}

export function serveMedia(media: Media): void {
  protocol.handle('wcmedia', async (req) => {
    const u = new URL(req.url)
    const id = u.pathname.replace(/^\//, '')
    const p = media.photo(id)
    if (!p?.sha) return new Response('없음', { status: 404 })
    let file = u.hostname === 'thumb' ? media.thumbPath(p.sha) : media.pathOf(p)
    if (u.hostname === 'thumb' && !existsSync(file)) {
      media.makeThumb(p)
      if (!existsSync(file)) file = media.pathOf(p)
    }
    if (!existsSync(file)) return new Response('아직 받는 중', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
}

export class Media {
  readonly root: string
  readonly thumbs: string
  private partial: string
  private onReady = new Set<(ids: string[]) => void>()

  constructor(
    private store: DbStore,
    userData: string
  ) {
    this.root = join(userData, 'media')
    this.thumbs = join(userData, 'thumbs')
    this.partial = join(this.root, '.partial')
    for (const d of [this.root, this.thumbs, this.partial]) mkdirSync(d, { recursive: true })
  }

  ready(fn: (ids: string[]) => void): void {
    this.onReady.add(fn)
  }

  photo(id: string): PhotoRow | null {
    const d = this.store.st.cols.photos[id]
    if (!d) return null
    return { id, ...(d.f as Omit<PhotoRow, 'id'>) }
  }

  pathOf(p: PhotoRow): string {
    return join(this.root, safe(p.album ?? 'etc'), `${p.sha}.${safe(p.ext ?? 'jpg')}`)
  }

  thumbPath(sha: string): string {
    return join(this.thumbs, `${sha}.jpg`)
  }

  makeThumb(p: PhotoRow): void {
    if (!p.sha || p.ext === 'pdf') return
    const src = this.pathOf(p)
    if (!existsSync(src)) return
    try {
      let img = nativeImage.createFromPath(src)
      if (img.isEmpty()) return
      const { width, height } = img.getSize()
      const s = Math.min(1, 640 / Math.max(width, height))
      if (s < 1) img = img.resize({ width: Math.round(width * s), height: Math.round(height * s), quality: 'good' })
      writeFileSync(this.thumbPath(p.sha), img.toJPEG(82))
    } catch (err) {
      console.warn('[media] 미리보기 실패', err)
    }
  }

  /** 파일을 앨범에 넣고 사진 기록을 만든다. 돌려주는 값 = 새 사진 id */
  async addFiles(albumId: string, paths: string[], slot?: string): Promise<string[]> {
    const ids: string[] = []
    for (const p of Array.isArray(paths) ? paths.slice(0, 500) : []) {
      try {
        const st = statSync(p)
        const ext = extname(p).slice(1).toLowerCase()
        if (!st.isFile() || st.size > MAX_FILE || !OK_EXT.has(ext)) continue
        const buf = readFileSync(p)
        ids.push(this.put(albumId, basename(p), buf, slot, st.mtimeMs))
      } catch (err) {
        console.warn('[media] 넣기 실패', p, err)
      }
    }
    return ids
  }

  async addData(albumId: string, name: string, data: Uint8Array, slot?: string): Promise<string> {
    const ext = extname(String(name)).slice(1).toLowerCase() || 'png'
    if (!OK_EXT.has(ext) || data.byteLength > MAX_FILE) throw new Error('넣을 수 없는 파일이에요')
    return this.put(albumId, String(name).slice(0, 120), Buffer.from(data), slot, Date.now())
  }

  private put(albumId: string, name: string, buf: Buffer, slot: string | undefined, mtime: number): string {
    const ext = extname(name).slice(1).toLowerCase() === 'jpeg' ? 'jpg' : extname(name).slice(1).toLowerCase()
    const sha = createHash('sha256').update(buf).digest('hex')
    const p = { album: albumId, sha, ext }
    const file = this.pathOf(p as PhotoRow)
    mkdirSync(join(this.root, safe(albumId)), { recursive: true })
    if (!existsSync(file)) writeFileSync(file, buf)
    const img = ext === 'pdf' ? null : nativeImage.createFromBuffer(buf)
    const size = img && !img.isEmpty() ? img.getSize() : null
    const taken = exifTime(buf) ?? localStamp(mtime)
    const id = newId()
    this.store.set('photos', id, {
      album: albumId,
      slot: slot ?? null,
      sha,
      ext,
      size: buf.length,
      name: name.slice(0, 120),
      takenAt: taken,
      w: size?.width ?? null,
      h: size?.height ?? null,
      kind: ext === 'pdf' ? 'pdf' : 'photo'
    })
    this.makeThumb({ id, ...p })
    return id
  }

  // ───── 상대와 주고받기 (64KB 조각 · sha256 확인 · 끊기면 이어서) ─────

  /** 내 기록에 있는 파일 목록과 내가 가진 크기 */
  fileList(): { id: string; sha: string; size: number; have: number }[] {
    const seen = new Set<string>()
    const out: { id: string; sha: string; size: number; have: number }[] = []
    for (const r of rows<PhotoRow>(this.store.st, 'photos')) {
      if (!r.sha || !r.size || seen.has(r.sha)) continue
      seen.add(r.sha)
      out.push({ id: r.id, sha: r.sha, size: r.size, have: this.has(r.sha) })
    }
    return out
  }

  private bySha(sha: string): PhotoRow | null {
    if (!/^[0-9a-f]{64}$/.test(sha)) return null
    for (const r of rows<PhotoRow>(this.store.st, 'photos')) if (r.sha === sha) return r
    return null
  }

  /** 가진 바이트 수 (다 있으면 전체 크기, 받는 중이면 조각 크기) */
  has(sha: string): number {
    const p = this.bySha(sha)
    if (!p) return 0
    const f = this.pathOf(p)
    if (existsSync(f)) return statSync(f).size
    const part = join(this.partial, `${sha}.part`)
    return existsSync(part) ? statSync(part).size : 0
  }

  readChunk(sha: string, offset: number, length: number): Uint8Array | null {
    const p = this.bySha(sha)
    if (!p) return null
    const f = this.pathOf(p)
    if (!existsSync(f)) return null
    const len = Math.min(Math.max(0, length | 0), 256 * 1024)
    const buf = Buffer.alloc(len)
    const fd = openSync(f, 'r')
    try {
      const n = readSync(fd, buf, 0, len, Math.max(0, offset | 0))
      return new Uint8Array(buf.subarray(0, n))
    } finally {
      closeSync(fd)
    }
  }

  writeChunk(sha: string, offset: number, data: Uint8Array, total: number): 'partial' | 'done' | 'bad' {
    const p = this.bySha(sha)
    if (!p || p.size !== total || total > MAX_FILE) return 'bad'
    const final = this.pathOf(p)
    if (existsSync(final)) return 'done'
    const part = join(this.partial, `${sha}.part`)
    const cur = existsSync(part) ? statSync(part).size : 0
    if (offset !== cur) return 'partial' // 순서가 어긋난 조각은 버림 (보내는 쪽이 has() 로 다시 맞춤)
    const fd = openSync(part, 'a')
    try {
      writeSync(fd, Buffer.from(data))
    } finally {
      closeSync(fd)
    }
    const now = cur + data.byteLength
    if (now < total) return 'partial'
    const hash = createHash('sha256').update(readFileSync(part)).digest('hex')
    if (hash !== sha) {
      removeQuiet(part)
      return 'bad'
    }
    mkdirSync(join(this.root, safe(p.album ?? 'etc')), { recursive: true })
    renameSync(part, final)
    this.makeThumb(p)
    const ids = rows<PhotoRow>(this.store.st, 'photos').filter((r) => r.sha === sha).map((r) => r.id)
    for (const fn of this.onReady) fn(ids)
    return 'done'
  }

  /** 받은 사진 기록이 다른 앨범으로 옮겨졌으면 파일도 따라 옮긴다 */
  onRemoteOps(ops: Op[]): void {
    this.onOps(ops)
  }

  onOps(ops: Op[]): void {
    for (const op of ops) {
      if (op.col !== 'photos' || op.k !== 'album') continue
      const p = this.photo(op.id)
      if (!p?.sha) continue
      const want = this.pathOf(p)
      if (existsSync(want)) continue
      for (const d of [...new Set(rows<PhotoRow>(this.store.st, 'photos').map((r) => r.album ?? 'etc'))]) {
        const f = join(this.root, safe(d), `${p.sha}.${safe(p.ext ?? 'jpg')}`)
        if (existsSync(f)) {
          mkdirSync(join(this.root, safe(p.album ?? 'etc')), { recursive: true })
          copyFileSync(f, want)
          break
        }
      }
    }
  }
}

function safe(s: string): string {
  return String(s).replace(/[^0-9A-Za-z_-]/g, '_').slice(0, 64) || '_'
}

function localStamp(ms: number): string {
  const d = new Date(ms)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/**
 * JPEG EXIF 의 찍은 시각(DateTimeOriginal, 없으면 DateTime) → 「YYYY-MM-DD HH:mm」
 * 홀투어 사진을 찍은 시각으로 홀별로 묶을 때 쓴다. 다른 형식이거나 없으면 null.
 */
export function exifTime(buf: Buffer): string | null {
  if (buf.length < 12 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let i = 2
  while (i + 4 < buf.length && i < 256 * 1024) {
    if (buf[i] !== 0xff) return null
    const marker = buf[i + 1]
    const len = buf.readUInt16BE(i + 2)
    if (marker === 0xe1 && buf.toString('latin1', i + 4, i + 10) === 'Exif\0\0') return readTiff(buf.subarray(i + 10, i + 2 + len))
    if (marker === 0xda) return null
    i += 2 + len
  }
  return null
}

function readTiff(t: Buffer): string | null {
  if (t.length < 8) return null
  const le = t.toString('latin1', 0, 2) === 'II'
  const u16 = (o: number): number => (le ? t.readUInt16LE(o) : t.readUInt16BE(o))
  const u32 = (o: number): number => (le ? t.readUInt32LE(o) : t.readUInt32BE(o))
  const ifd = (off: number): Map<number, number> => {
    const m = new Map<number, number>()
    if (off + 2 > t.length) return m
    const n = u16(off)
    for (let k = 0; k < n; k++) {
      const e = off + 2 + k * 12
      if (e + 12 > t.length) break
      m.set(u16(e), u32(e + 8))
    }
    return m
  }
  const str = (off: number): string | null => (off + 19 <= t.length ? t.toString('latin1', off, off + 19) : null)
  const ifd0 = ifd(u32(4))
  const exifOff = ifd0.get(0x8769)
  let s: string | null = null
  if (exifOff) {
    const ex = ifd(exifOff)
    const o = ex.get(0x9003) ?? ex.get(0x9004)
    if (o) s = str(o)
  }
  if (!s && ifd0.get(0x0132)) s = str(ifd0.get(0x0132)!)
  const m = s && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(s)
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : null
}
