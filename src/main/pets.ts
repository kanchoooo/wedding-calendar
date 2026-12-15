import { BrowserWindow, ipcMain, screen } from 'electron'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { env, isHeadless, loadRenderer, preloadPath } from './env'

/**
 * 화면 캐릭터 (사용자 요청 2026-12-15 · 마이펫처럼)
 * 주 모니터 작업 영역을 덮는 투명 창에 신랑·신부 캐릭터가 바닥(독·작업 표시줄 위)을 걸어 다닌다.
 * 마우스는 캐릭터·말풍선 위에서만 받고 나머지는 아래 창으로 통과한다(setIgnoreMouseEvents forward).
 * 캐릭터를 누르면 말풍선 입력이 열리고 대화로 보낸다 · 새 대화는 그 사람 캐릭터 위 말풍선으로 뜬다.
 */
export class Pets {
  win: BrowserWindow | null = null

  constructor(private onCreate: (w: BrowserWindow) => void) {
    ipcMain.on('pet:interactive', (_e, on: boolean) => {
      const w = this.win
      if (!w || w.isDestroyed()) return
      if (on) w.setIgnoreMouseEvents(false)
      else w.setIgnoreMouseEvents(true, { forward: true })
    })
    ipcMain.on('pet:focus', () => {
      const w = this.win
      if (!w || w.isDestroyed()) return
      w.setIgnoreMouseEvents(false)
      w.focus()
      w.webContents.focus()
    })
    screen.on('display-metrics-changed', () => this.fit())
    screen.on('display-added', () => this.fit())
    screen.on('display-removed', () => this.fit())
  }

  private fit(): void {
    const w = this.win
    if (!w || w.isDestroyed() || isHeadless()) return
    w.setBounds(screen.getPrimaryDisplay().workArea)
  }

  set(on: boolean): void {
    if (on) this.show()
    else this.hide()
  }

  show(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.fit()
      if (!isHeadless()) this.win.showInactive()
      return
    }
    const isMac = process.platform === 'darwin'
    const wa = isHeadless() ? { x: 0, y: 0, width: 1280, height: 720 } : screen.getPrimaryDisplay().workArea
    const win = new BrowserWindow({
      ...wa,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: true,
      alwaysOnTop: true,
      roundedCorners: false,
      // 맥: 앱을 앞으로 끌어오지 않고 입력을 받는 패널 창
      ...(isMac ? { type: 'panel' as const } : { type: 'toolbar' as const }),
      webPreferences: { preload: preloadPath(), sandbox: true, contextIsolation: true, backgroundThrottling: false, offscreen: isHeadless() }
    })
    win.setIgnoreMouseEvents(true, { forward: true })
    win.setAlwaysOnTop(true, 'floating')
    if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true })
    win.once('ready-to-show', () => {
      if (!isHeadless()) win.showInactive()
    })
    win.on('closed', () => (this.win = null))
    win.webContents.on('console-message', (e) => {
      if (env.WC_LOG === '1') console.log(`[pet:${e.level}] ${e.message}`)
      const m = /^\[shot:(.+\.png)\]$/.exec(e.message)
      if (m && env.WC_SHOT_DIR) void win.webContents.capturePage().then((img) => writeFileSync(join(env.WC_SHOT_DIR!, m[1].replace(/[^\w.-]/g, '_')), img.toPNG()))
    })
    // 다른 창으로 옮겨 가면 입력을 닫는다
    win.on('blur', () => win.webContents.send('pet:blur'))
    // 시험: WC_PET_SHOT=경로.png · WC_PET_SHOT_DELAY=ms,ms … 뒤 캐릭터 창 찍기
    if (env.WC_PET_SHOT) {
      win.webContents.once('did-finish-load', () => {
        ;(env.WC_PET_SHOT_DELAY ?? '3000').split(',').forEach((ms, i) =>
          setTimeout(() => void win.webContents.capturePage().then((img) => writeFileSync(env.WC_PET_SHOT!.replace(/\.png$/, `-${i}.png`), img.toPNG())), Number(ms))
        )
      })
    }
    loadRenderer(win, 'index', 'pet')
    this.onCreate(win)
    this.win = win
  }

  hide(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  visible(): boolean {
    return !!this.win && !this.win.isDestroyed()
  }
}
