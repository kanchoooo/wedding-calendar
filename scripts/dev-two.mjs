// 한 컴퓨터에서 두 사람(다른 userData)으로 커플 연결 시험: 빌드 후 프로필 2개로 실행
// 사용법: npm run dev:two
import { spawn, execSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electron = require('electron')

execSync('npx electron-vite build', { stdio: 'inherit' })
for (const profile of ['alice', 'bob']) {
  const p = spawn(electron, ['out/main/index.js'], {
    stdio: 'inherit',
    env: { ...process.env, WC_PROFILE: profile }
  })
  p.on('exit', (code) => console.log(`[${profile}] exited`, code))
}
