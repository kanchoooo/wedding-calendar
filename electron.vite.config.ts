import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = { '@shared': resolve('src/shared') }

export default defineConfig({
  main: {
    resolve: { alias: shared }
  },
  preload: {
    resolve: { alias: shared },
    build: {
      rollupOptions: {
        input: { index: resolve('src/preload/index.ts') }
      }
    }
  },
  renderer: {
    resolve: { alias: { ...shared, '@': resolve('src/renderer/src') } },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          // 숨은 동기화 창: 본 창을 닫아도 P2P 를 유지한다(WebRTC 는 렌더러에만 있다)
          sync: resolve('src/renderer/sync.html'),
          // 휴대폰 업로드 쪽 참고 구현 (시험·관제 관리자 본 · 패키지에는 안 넣음)
          'upload-ref': resolve('src/renderer/upload-ref.html')
        }
      }
    }
  }
})
