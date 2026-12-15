import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from 'fs'
import { dirname } from 'path'

/** 임시 파일에 쓰고 fsync 한 뒤 이름 바꾸기 (쓰는 도중 꺼져도 예전 파일이 남는다) */
export function writeAtomic(file: string, data: string | Uint8Array): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  const fd = openSync(tmp, 'w', 0o600)
  try {
    const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data
    let off = 0
    while (off < buf.length) off += writeSync(fd, buf, off, buf.length - off)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(tmp, file)
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    if (!existsSync(file)) return fallback
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch (err) {
    console.warn('[files] 읽기 실패', file, err)
    return fallback
  }
}

export function removeQuiet(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true })
  } catch {
    /* 무시 */
  }
}
