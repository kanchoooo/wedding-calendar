/** 키 순서와 상관없이 비교 */
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
}
export function eq<T>(a: T, b: T, msg = ''): void {
  const sa = stable(a)
  const sb = stable(b)
  if (sa !== sb) throw new Error(`${msg}\n  기대: ${sb}\n  실제: ${sa}`)
}
export function ok(v: unknown, msg = ''): void {
  if (!v) throw new Error(`참이어야 함: ${msg}`)
}
