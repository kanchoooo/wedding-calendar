// 단위 시험: test/*.test.ts 를 esbuild 로 하나씩 묶어 node 로 돌린다
// 사용법: npm test            (전부)
//         npm test -- kcal    (이름에 kcal 이 들어간 것만)
import { build } from 'esbuild'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const only = process.argv[2] ?? ''
const dir = resolve('node_modules/.cache/wc-test')
mkdirSync(dir, { recursive: true })
const files = readdirSync('test').filter((f) => f.endsWith('.test.ts') && f.includes(only)).sort()
let failed = 0
for (const f of files) {
  const out = join(dir, f.replace(/\.ts$/, '.mjs'))
  try {
    await build({
      entryPoints: [join('test', f)],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: out,
      alias: { '@shared': resolve('src/shared'), '@': resolve('src/renderer/src') },
      external: ['electron'],
      logLevel: 'error'
    })
    const mod = await import(pathToFileURL(out).href)
    const r = await mod.default()
    console.log(`✓ ${f}${r ? ` · ${r}` : ''}`)
  } catch (e) {
    failed++
    console.error(`✗ ${f}\n  ${e?.stack ?? e}`)
  } finally {
    rmSync(out, { force: true })
  }
}
if (failed) {
  console.error(`\n${failed}개 실패`)
  process.exit(1)
}
console.log(`\n${files.length}개 모두 통과`)
