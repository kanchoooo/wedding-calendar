import { BrowserWindow, screen, type Rectangle, type Tray } from 'electron'
import { env, isHeadless, loadRenderer, preloadPath } from './env'

/**
 * 큰 창을 열지 않고 쓰는 작은 창들 (사용자 요청 2026-12-15)
 *  - 빠른 패널: 트레이 아이콘을 누르면 아이콘 옆에 뜨는 작은 창 (오늘 · 대화 · 빠른 기록) · 다른 곳을 누르면 숨음
 *  - 대화 창: 대화만 따로 띄우는 창 (항상 위 고정 선택)
 *  - D-day 위젯: 바탕화면 작은 창 (D-day · 오늘 할 일 하나 · 다음 결제일 · 상대 새 소식 점 · 기획서 3-17)
 * 둘 다 같은 화면 코드(index.html)를 #mini/… 로 연다.
 */
export class MiniWindows {
  panel: BrowserWindow | null = null
  chat: BrowserWindow | null = null
  widget: BrowserWindow | null = null
  private panelPinned = false
  private lastHide = 0

  constructor(
    private guard: (w: BrowserWindow) => void,
    private onCreate: (w: BrowserWindow) => void
  ) {}

  private make(opts: Electron.BrowserWindowConstructorOptions, hash: string): BrowserWindow {
    const win = new BrowserWindow({
      show: false,
      backgroundColor: '#FBF8F4',
      autoHideMenuBar: true,
      ...opts,
      webPreferences: { preload: preloadPath(), sandbox: true, contextIsolation: true, spellcheck: false, offscreen: isHeadless() }
    })
    this.guard(win)
    win.webContents.on('console-message', (e) => {
      if (env.WC_LOG === '1') console.log(`[mini:${e.level}] ${e.message}`)
    })
    loadRenderer(win, 'index', hash)
    this.onCreate(win)
    return win
  }

  // ───── 빠른 패널 ─────
  togglePanel(tray: Tray | null, tab?: string): void {
    const p = this.panel
    if (p && !p.isDestroyed() && p.isVisible() && !tab) {
      p.hide()
      return
    }
    // 패널 바깥(트레이 아이콘)을 눌러 방금 숨었으면 다시 열지 않는다 (같은 클릭)
    if (!tab && Date.now() - this.lastHide < 250) return
    this.showPanel(tray, tab)
  }

  showPanel(tray: Tray | null, tab?: string): void {
    if (!this.panel || this.panel.isDestroyed()) {
      this.panel = this.make(
        {
          width: 380,
          height: 600,
          frame: false,
          resizable: false,
          movable: false,
          minimizable: false,
          maximizable: false,
          fullscreenable: false,
          skipTaskbar: true,
          alwaysOnTop: true,
          ...(process.platform === 'darwin' ? { vibrancy: 'popover' as const, visualEffectState: 'active' as const, roundedCorners: true } : {})
        },
        'mini/panel/' + (tab ?? 'today')
      )
      this.panel.on('blur', () => {
        if (this.panelPinned || !this.panel || this.panel.webContents.isDevToolsOpened()) return
        this.lastHide = Date.now()
        this.panel.hide()
      })
      this.panel.once('ready-to-show', () => this.place(tray))
    } else {
      if (tab) this.panel.webContents.send('app:navigate', 'mini/panel/' + tab)
      this.place(tray)
    }
  }

  /** 트레이 아이콘 옆 (맥: 아이콘 아래 · 윈도우: 작업 표시줄 위 오른쪽) */
  private place(tray: Tray | null): void {
    const p = this.panel
    if (!p || p.isDestroyed()) return
    const [w, h] = p.getSize()
    const tb: Rectangle | null = tray && !tray.isDestroyed() ? tray.getBounds() : null
    const anchor = tb && tb.width ? { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 } : screen.getCursorScreenPoint()
    const wa = screen.getDisplayNearestPoint(anchor).workArea
    let x = Math.round(anchor.x - w / 2)
    let y: number
    if (process.platform === 'darwin') y = tb ? tb.y + tb.height + 4 : wa.y + 4
    else y = tb && tb.y > wa.y + wa.height / 2 ? Math.round(tb.y - h - 6) : wa.y + wa.height - h - 8
    x = Math.max(wa.x + 6, Math.min(x, wa.x + wa.width - w - 6))
    y = Math.max(wa.y + 4, Math.min(y, wa.y + wa.height - h - 4))
    p.setPosition(x, y)
    if (!isHeadless()) {
      p.show()
      p.focus()
    }
  }

  setPanelPinned(on: boolean): void {
    this.panelPinned = on
  }

  hidePanel(): void {
    if (this.panel && !this.panel.isDestroyed()) this.panel.hide()
  }

  // ───── 대화 창 ─────
  openChat(): BrowserWindow {
    if (this.chat && !this.chat.isDestroyed()) {
      if (this.chat.isMinimized()) this.chat.restore()
      if (!isHeadless()) this.chat.show()
      this.chat.focus()
      return this.chat
    }
    const wa = screen.getPrimaryDisplay().workArea
    const win = this.make(
      {
        width: 440,
        height: 700,
        minWidth: 360,
        minHeight: 480,
        x: wa.x + wa.width - 460,
        y: wa.y + Math.max(20, wa.height - 760),
        title: '웨딩캘린더 대화',
        ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 16 } } : {})
      },
      'mini/chat'
    )
    win.once('ready-to-show', () => {
      if (!isHeadless()) win.show()
    })
    this.chat = win
    this.hidePanel()
    return win
  }

  setChatOnTop(on: boolean): void {
    if (this.chat && !this.chat.isDestroyed()) this.chat.setAlwaysOnTop(on, 'floating')
  }

  chatFocused(): boolean {
    return !!this.chat && !this.chat.isDestroyed() && this.chat.isVisible() && this.chat.isFocused()
  }

  // ───── D-day 위젯 ─────
  setWidget(on: boolean, onTop: boolean, pos: string, onMove: (pos: string) => void): void {
    if (!on) {
      if (this.widget && !this.widget.isDestroyed()) this.widget.close()
      this.widget = null
      return
    }
    if (this.widget && !this.widget.isDestroyed()) {
      this.widget.setAlwaysOnTop(onTop, 'floating')
      return
    }
    const W = 250
    const H = 168
    const wa = screen.getPrimaryDisplay().workArea
    const [px, py] = pos.split(',').map(Number)
    const inside = Number.isFinite(px) && Number.isFinite(py) && screen.getAllDisplays().some((d) => px >= d.workArea.x && py >= d.workArea.y && px < d.workArea.x + d.workArea.width - 40 && py < d.workArea.y + d.workArea.height - 40)
    const win = this.make(
      {
        width: W,
        height: H,
        x: inside ? px : wa.x + wa.width - W - 24,
        y: inside ? py : wa.y + 24,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: onTop,
        title: '웨딩캘린더 D-day'
      },
      'mini/widget'
    )
    win.once('ready-to-show', () => {
      if (!isHeadless()) win.showInactive()
    })
    let t: NodeJS.Timeout | null = null
    win.on('moved', () => {
      if (t) clearTimeout(t)
      t = setTimeout(() => {
        if (win.isDestroyed()) return
        const [x, y] = win.getPosition()
        onMove(`${x},${y}`)
      }, 300)
    })
    win.on('closed', () => {
      if (this.widget === win) this.widget = null
    })
    this.widget = win
  }
}
