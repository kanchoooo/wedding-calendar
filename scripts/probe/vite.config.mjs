// 연결 시험 쪽만 따로 묶기 (깃허브 Pages 에 잠깐 올렸다가 지움): node scripts/probe/build.mjs
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  root: resolve('src/renderer'),
  base: './',
  resolve: { alias: { '@': resolve('src/renderer/src'), '@shared': resolve('src/shared') } },
  build: { outDir: resolve('test-output/probe-dist'), emptyOutDir: true, rollupOptions: { input: { probe: resolve('src/renderer/probe.html') } } }
})
