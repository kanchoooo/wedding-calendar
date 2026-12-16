import { uptime as osUptime } from 'os'
import { app, BrowserWindow, clipboard, ipcMain, Menu, Notification, powerMonitor, shell, Tray } from 'electron'
import { copyFileSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { Col, Json, Op } from '@shared/db'
import { isCol, newId } from '@shared/db'
import type { LocalSettings } from '@shared/api'
import { INSTAGRAM_URL, MORE_APPS_URL, siteUrl } from '@shared/links'
import { env, isHeadless, loadRenderer, preloadPath } from './env'
import { trayIcon } from './icons'
import { DbStore } from './store'
import { Backups } from './backup'
import { installUpdate, setupUpdater, updateReady } from './updater'
import { Feeds } from './feeds'
import { Media, registerMediaScheme, serveMedia } from './media'
import { Pairing } from './pairing'
import { Alerts } from './alerts'
import { Uploads } from './uploads'
import { linkPreview } from './linkpreview'
import { MiniWindows } from './mini'
import { openDialog, registerTestDialogs, saveDialog } from './dialogs'
import { Pets } from './pets'
import { exportXlsx, importXlsx, type Sheet } from './xlsx'

// ───────── 시험용 별도 프로필 ─────────
const profile = env.WC_PROFILE ?? null
if (env.WC_USERDATA) app.setPath('userData', env.WC_USERDATA)
else if (profile) app.setPath('userData', join(app.getPath('appData'), `wedding-calendar-dev-${profile}`))
if (process.platform === 'win32') app.setAppUserModelId('com.weddingcalendar.app')
const headless = isHeadless()
if (!profile && !headless && !env.WC_USERDATA && !app.requestSingleInstanceLock()) app.quit()
registerMediaScheme()

// ───────── 짝 링크 (weddingcalendar://pair#코드) ─────────
const PROTOCOL = 'weddingcalendar'
let pendingLink: string | null = null
const findLink = (argv: string[]): string | null => argv.find((a) => a.startsWith(PROTOCOL + '://')) ?? null
pendingLink = findLink(process.argv)
app.on('open-url', (e, url) => {
  e.preventDefault()
  handleLink(url)
})
function handleLink(url: string): void {
  pendingLink = String(url).slice(0, 400)
  if (mainWin && !mainWin.isDestroyed() && !mainWin.webContents.isLoading()) {
    showMain()
    mainWin.webContents.send('app:navigate', 'settings/pair')
  }
}

let mainWin: BrowserWindow | null = null
let syncWin: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let store: DbStore
let backups: Backups
let feeds: Feeds
let media: Media
let pairing: Pairing
let alerts: Alerts
let uploads: Uploads
let mini: MiniWindows
let pets: Pets
/** 화면 코드를 띄운 우리 창 (본 창·동기화 창 말고 작은 창들) */
const ourWins = new Set<BrowserWindow>()
let unread = 0
let syncStatus: import('@shared/api').SyncStatus = { state: 'off', lastSync: null, pendingFiles: 0 }
/**
 * 컴퓨터를 켜며 자동으로 시작됐으면 창 없이 트레이에만 (윈도우: --hidden 인자)
 * 맥 13 이상은 wasOpenedAtLogin 이 늘 false 라, 자동 시작을 켜 두었고 켜진 지 3분 안이면 로그인 때 시작된 것으로 본다
 */
const startHidden =
  process.argv.includes('--hidden') ||
  (process.platform === 'darwin' && app.isPackaged && (app.getLoginItemSettings().wasOpenedAtLogin || (app.getLoginItemSettings().openAtLogin && osUptime() < 180)))
const live = new Set<Notification>()

function showMain(route?: string): void {
  if (!mainWin || mainWin.isDestroyed()) createMainWindow()
  if (!mainWin) return
  if (mainWin.isMinimized()) mainWin.restore()
  mainWin.show()
  mainWin.focus()
  if (route) mainWin.webContents.send('app:navigate', route)
}

function createMainWindow(): void {
  const isMac = process.platform === 'darwin'
  const [w, h] = (env.WC_SIZE ?? '1280x820').split('x').map(Number)
  const pos = env.WC_WINPOS?.split(',').map(Number)
  const win = new BrowserWindow({
    width: w,
    height: h,
    ...(pos && pos.length === 2 ? { x: pos[0], y: pos[1] } : {}),
    minWidth: Math.min(1040, w),
    minHeight: Math.min(680, h),
    show: false,
    title: '웨딩캘린더',
    backgroundColor: '#FBF8F4',
    autoHideMenuBar: true,
    ...(isMac ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 18 } } : {}),
    webPreferences: {
      preload: preloadPath(),
      sandbox: true,
      contextIsolation: true,
      spellcheck: false,
      offscreen: headless
    }
  })
  win.once('ready-to-show', () => {
    if (!headless && !(startHidden && !mainWin)) win.show()
  })
  win.on('close', (e) => {
    if (quitting || !store.local.closeToTray) return
    // 닫아도 트레이에 남아 있어야 상대와 맞출 수 있다
    e.preventDefault()
    win.hide()
    if (process.platform === 'darwin') app.dock?.hide()
  })
  win.on('show', () => {
    if (process.platform === 'darwin') void app.dock?.show()
  })
  guardNavigation(win)
  win.webContents.on('console-message', (e) => {
    if (env.WC_LOG === '1') console.log(`[renderer:${e.level}] ${e.message}`)
  })
  const hash = env.WC_ROUTE ?? undefined
  loadRenderer(win, env.WC_PAGE === 'upload-ref' && !app.isPackaged ? 'upload-ref' : 'index', hash)
  mainWin = win
}

/** 렌더러가 다른 주소로 바뀌거나 새 창을 열지 못하게 (링크는 기본 브라우저로) */
function guardNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    const dev = env.ELECTRON_RENDERER_URL
    if (dev && url.startsWith(dev)) return
    if (url.startsWith('file:')) return
    e.preventDefault()
    if (/^https?:/.test(url)) void shell.openExternal(url)
  })
}

/** 숨은 동기화 창: 본 창을 닫아도 P2P 를 유지한다 */
function createSyncWindow(): void {
  if (env.WC_NO_SYNC === '1') return
  const win = new BrowserWindow({
    show: false,
    width: 400,
    height: 300,
    webPreferences: { preload: preloadPath(), sandbox: true, contextIsolation: true, backgroundThrottling: false, offscreen: true }
  })
  guardNavigation(win)
  win.webContents.on('console-message', (e) => {
    if (env.WC_LOG === '1' || e.level === 'error') console.log(`[sync:${e.level}] ${e.message}`)
  })
  win.webContents.on('render-process-gone', () => {
    // 죽으면 잠시 뒤 다시
    syncWin = null
    if (!quitting) setTimeout(createSyncWindow, 3000)
  })
  loadRenderer(win, 'sync')
  syncWin = win
}

function notify(title: string, body: string, route?: string): void {
  if (!Notification.isSupported() || headless) return
  const n = new Notification({ title, body, silent: false })
  live.add(n)
  n.on('click', () => {
    if (route === 'chat') mini.openChat()
    else showMain(route)
    live.delete(n)
  })
  n.on('close', () => live.delete(n))
  n.show()
  setTimeout(() => live.delete(n), 120_000)
}

function syncLine(): string {
  if (!pairing.info().paired) return '상대와 아직 연결하지 않았어요'
  if (syncStatus.state === 'connected') return '상대와 연결됨'
  if (syncStatus.lastSync) return `마지막으로 맞춤: ${ago(syncStatus.lastSync)}`
  return '상대를 기다리는 중'
}

function ago(t: number): string {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}시간 전`
  return `${Math.round(h / 24)}일 전`
}

/** 바탕화면 D-day 위젯 (설정·트레이에서 켜고 끔 · 옮긴 자리는 기억) */
function applyWidget(): void {
  const l = store.local
  if (headless && env.WC_WIDGET !== '1') return
  mini.setWidget(l.widgetOn && l.onboarded, l.widgetOnTop, l.widgetPos, (pos) => store.localSet({ widgetPos: pos }))
}

function trayMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: '빠른 패널', click: () => mini.showPanel(tray, 'today') },
    { label: unread ? `대화 (안 읽음 ${unread})` : '대화 창 열기', click: () => mini.openChat() },
    { type: 'separator' },
    { label: '일정 넣기', click: () => mini.showPanel(tray, 'add/event') },
    { label: '지출 적기', click: () => mini.showPanel(tray, 'add/expense') },
    { label: '할 일 더하기', click: () => mini.showPanel(tray, 'add/todo') },
    { label: '복사한 링크 저장', click: () => mini.showPanel(tray, 'add/link') },
    { label: '휴대폰 사진 받기', click: () => mini.showPanel(tray, 'add/phone') },
    { type: 'separator' },
    {
      label: '화면 캐릭터',
      type: 'checkbox',
      checked: store.local.petsOn,
      click: (item) => {
        const s = store.localSet({ petsOn: item.checked, petsAuto: false })
        pets.set(s.petsOn && s.onboarded)
        toAll('local:change', s)
      }
    },
    {
      label: 'D-day 위젯',
      type: 'checkbox',
      checked: store.local.widgetOn,
      click: (item) => {
        const s = store.localSet({ widgetOn: item.checked })
        applyWidget()
        toAll('local:change', s)
      }
    },
    { type: 'separator' },
    { label: '웨딩캘린더 열기', click: () => showMain() },
    { label: syncLine(), enabled: false },
    { label: '지금 맞추기', enabled: pairing.info().paired, click: () => syncWin?.webContents.send('sync:now') },
    { type: 'separator' },
    { label: '박람회 일정', click: () => showMain('fairs') },
    { label: '웨딩엑스포', click: () => void shell.openExternal(siteUrl('/', 'menu')) },
    { label: '개발자의 다른 앱', click: () => void shell.openExternal(MORE_APPS_URL) },
    { label: '인스타그램', click: () => void shell.openExternal(INSTAGRAM_URL) },
    { type: 'separator' },
    {
      label: '종료',
      click: () => {
        quitting = true
        app.quit()
      }
    }
  ])
}

function buildTrayMenu(): void {
  if (!tray) return
  // 윈도우는 오른쪽 클릭에 메뉴가 저절로 뜬다 · 맥은 왼쪽 클릭을 빠른 패널로 쓰려고 직접 띄운다
  if (process.platform !== 'darwin') tray.setContextMenu(trayMenu())
  tray.setToolTip(`웨딩캘린더 · ${syncLine()}${unread ? ` · 안 읽은 대화 ${unread}` : ''}`)
  if (process.platform === 'darwin') tray.setTitle(unread ? ` ${unread}` : '', { fontType: 'monospacedDigit' })
}

function createTray(): void {
  if (headless) return
  tray = new Tray(trayIcon())
  // 아이콘 클릭 = 빠른 패널 (큰 창을 열지 않고 바로 씀) · 오른쪽 클릭 = 메뉴
  tray.on('click', () => mini.togglePanel(tray))
  tray.on('right-click', () => {
    if (process.platform === 'darwin') tray?.popUpContextMenu(trayMenu())
  })
  tray.on('double-click', () => showMain())
  buildTrayMenu()
}

/** 안 읽은 대화 수 (상대가 보낸 대화·투표 중 내가 마지막으로 읽은 뒤의 것) → 트레이·독·화면 */
function updateUnread(): void {
  const me = store.st.dev
  const readAt = Number(store.st.cols.profile.main?.f[`readAt.${me}`] ?? 0)
  let n = 0
  for (const col of ['chat', 'votes'] as const) {
    for (const d of Object.values(store.st.cols[col])) {
      if (d.f._del === true || d.f.by === me) continue
      let t = 0
      for (const m of Object.values(d.m)) if (m[1] !== me) t = Math.max(t, m[0])
      const created = Math.min(...Object.values(d.m).map((m) => m[0]))
      if (created > readAt && t > readAt) n++
    }
  }
  if (n === unread) return
  unread = n
  if (process.platform === 'darwin') app.setBadgeCount(n)
  buildTrayMenu()
  toAll('chat:unread', n)
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin'
  const help: Electron.MenuItemConstructorOptions = {
    label: '도움',
    submenu: [
      { label: '웨딩캘린더 PC 안내', click: () => void shell.openExternal(siteUrl('/app', 'menu')) },
      { label: '결혼 준비 Q&A (웨딩엑스포)', click: () => void shell.openExternal(siteUrl('/faq', 'menu')) },
      { label: '웨딩박람회 지도', click: () => void shell.openExternal(siteUrl('/map', 'menu')) },
      { type: 'separator' },
      { label: '개발자의 다른 앱', click: () => void shell.openExternal(MORE_APPS_URL) },
      { label: '인스타그램 @easyticket.co.kr', click: () => void shell.openExternal(INSTAGRAM_URL) }
    ]
  }
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ label: '웨딩캘린더', submenu: [{ role: 'about' as const, label: '웨딩캘린더 정보' }, { type: 'separator' as const }, { role: 'hide' as const, label: '가리기' }, { role: 'hideOthers' as const, label: '기타 가리기' }, { type: 'separator' as const }, { label: '종료', accelerator: 'Cmd+Q', click: () => { quitting = true; app.quit() } }] }] : []),
    { label: '편집', submenu: [{ role: 'undo', label: '실행 취소' }, { role: 'redo', label: '다시 실행' }, { type: 'separator' }, { role: 'cut', label: '오려두기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' }] },
    { label: '보기', submenu: [{ role: 'reload', label: '새로 고침' }, { role: 'toggleDevTools', label: '개발자 도구' }, { type: 'separator' }, { role: 'resetZoom', label: '실제 크기' }, { role: 'zoomIn', label: '확대' }, { role: 'zoomOut', label: '축소' }] },
    { label: '창', submenu: [{ role: 'minimize', label: '최소화' }, { role: 'close', label: '닫기' }] },
    help
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function applyLoginItem(s: LocalSettings): void {
  if (!app.isPackaged || profile) return
  app.setLoginItemSettings({ openAtLogin: s.openAtLogin, args: ['--hidden'] })
}

const toAll = (channel: string, ...args: unknown[]): void => {
  for (const w of [mainWin, syncWin, ...ourWins]) if (w && !w.isDestroyed()) w.webContents.send(channel, ...args)
}
/** 화면 창들에만 (동기화 창 빼고) */
const toScreens = (channel: string, ...args: unknown[]): void => {
  for (const w of [mainWin, ...ourWins]) if (w && !w.isDestroyed()) w.webContents.send(channel, ...args)
}

function registerIpc(): void {
  const handle = (ch: string, fn: (...a: any[]) => unknown): void => {
    ipcMain.handle(ch, (_e, ...args) => fn(...args))
  }
  handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, dev: store.st.dev, userData: app.getPath('userData'), profile, today: env.WC_TODAY || null, test: headless }))
  // 기록
  handle('db:snapshot', () => store.st)
  handle('db:set', (col: Col, id: string, patch: Record<string, Json>) => {
    if (!isCol(col) || typeof id !== 'string' || !patch || typeof patch !== 'object') return
    store.set(col, id, patch)
  })
  handle('db:setMany', (changes: { col: Col; id: string; patch: Record<string, Json> }[]) => {
    if (!Array.isArray(changes)) return
    store.setMany(changes.filter((c) => isCol(c?.col) && typeof c.id === 'string' && c.patch && typeof c.patch === 'object'))
  })
  handle('private:get', () => store.privateAll())
  handle('private:set', (k: string, v: string) => store.privateSet(k, v))
  handle('local:get', () => store.local)
  handle('local:set', (patch: Partial<LocalSettings>) => {
    const s = store.localSet(patch)
    if ('openAtLogin' in patch) applyLoginItem(s)
    if ('petsOn' in patch || 'onboarded' in patch) {
      pets.set(s.petsOn && s.onboarded)
      buildTrayMenu()
    }
    if ('widgetOn' in patch || 'widgetOnTop' in patch || 'onboarded' in patch) {
      applyWidget()
      buildTrayMenu()
    }
    toAll('local:change', s)
    return s
  })
  // 백업
  handle('backup:list', () => backups.list())
  handle('backup:now', () => backups.now())
  handle('backup:restore', (name: string) => {
    backups.restoreFiles(name)
    relaunch()
  })
  handle('backup:openFolder', () => shell.openPath(backups.dir))
  handle('backup:export', async () => {
    const r = await openDialog(mainWin!, { title: '백업을 넣을 폴더 고르기', properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    return backups.exportTo(r.filePaths[0])
  })
  handle('backup:import', async () => {
    const r = await openDialog(mainWin!, { title: '웨딩캘린더 백업 폴더 고르기', properties: ['openDirectory'] })
    if (r.canceled || !r.filePaths[0]) return false
    backups.importFrom(r.filePaths[0])
    relaunch()
    return true
  })
  // 웨딩엑스포 데이터
  handle('feed:get', (name: string) => feeds.get(name))
  // 밖으로
  handle('app:openExternal', (url: string) => {
    if (typeof url === 'string' && /^https?:\/\//.test(url)) return shell.openExternal(url)
  })
  handle('app:openInApp', (url: string, title: string) => openInApp(url, title))
  handle('app:saveFile', async (name: string, data: string | Uint8Array, filters?: { name: string; extensions: string[] }[]) => {
    const r = await saveDialog(mainWin!, { defaultPath: join(app.getPath('downloads'), name), filters })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, typeof data === 'string' ? data : Buffer.from(data))
    return r.filePath
  })
  handle('app:printToPdf', async (name: string) => {
    if (!mainWin) return null
    const r = await saveDialog(mainWin, { defaultPath: join(app.getPath('downloads'), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    if (r.canceled || !r.filePath) return null
    const pdf = await mainWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
    writeFileSync(r.filePath, pdf)
    return r.filePath
  })
  handle('xlsx:export', (name: string, sheets: Sheet[]) => exportXlsx(mainWin, String(name), Array.isArray(sheets) ? sheets : []))
  handle('xlsx:import', () => importXlsx(mainWin))
  // 축의대 양식 (웨딩엑스포 사본 · resources/forms)
  const formPath = (name: string): string | null => {
    if (!['wedding-guestbook.xlsx', 'wedding-tickets.pdf'].includes(name)) return null
    return app.isPackaged ? join(process.resourcesPath, 'forms', name) : join(app.getAppPath(), 'resources', 'forms', name)
  }
  handle('forms:save', async (name: string) => {
    const src = formPath(String(name))
    if (!src) return null
    const r = await saveDialog(mainWin!, { defaultPath: join(app.getPath('downloads'), name === 'wedding-tickets.pdf' ? '식권·주차권 인쇄 양식.pdf' : '축의금 장부.xlsx') })
    if (r.canceled || !r.filePath) return null
    copyFileSync(src, r.filePath)
    return r.filePath
  })
  handle('forms:open', (name: string) => {
    const src = formPath(String(name))
    if (src) return shell.openPath(src)
  })
  handle('link:preview', (url: string) => linkPreview(url))
  // 작은 창들
  handle('mini:openChat', () => void mini.openChat())
  handle('mini:panel', (tab?: string) => mini.showPanel(tray, typeof tab === 'string' ? tab : undefined))
  handle('mini:hidePanel', () => mini.hidePanel())
  handle('mini:pinPanel', (on: boolean) => mini.setPanelPinned(!!on))
  handle('mini:closeWidget', () => {
    const s = store.localSet({ widgetOn: false })
    applyWidget()
    buildTrayMenu()
    toAll('local:change', s)
  })
  handle('mini:chatOnTop', (on: boolean) => mini.setChatOnTop(!!on))
  handle('app:showMain', (route?: string) => {
    mini.hidePanel()
    showMain(typeof route === 'string' ? route : undefined)
  })
  handle('update:status', () => updateReady())
  handle('update:install', () => installUpdate())
  // 시험(숨은 창)에서는 실제 클립보드 대신 WC_CLIP 을 돌려준다 (사용자 클립보드를 건드리지 않게)
  handle('app:clipboardText', async () => (headless ? (env.WC_CLIP ?? '') : String(await clipboard.readText()).slice(0, 4000)))
  handle('chat:unread', () => unread)
  handle('chat:typing', () => syncWin?.webContents.send('sync:typing'))
  handle('sync:partnerTyping', () => toScreens('chat:typing', Date.now()))
  // 화면 캐릭터 상태: 캐릭터 창 → 동기화 창 → 상대 / 상대 → 캐릭터 창
  ipcMain.on('pet:send', (_e, st: unknown) => syncWin?.webContents.send('sync:pet', st))
  ipcMain.on('test:pet', (_e, a: string) => {
    if (headless && pets.win && !pets.win.isDestroyed()) pets.win.webContents.send('pet:test', a)
  })
  handle('sync:partnerPet', (st: unknown) => {
    if (pets.win && !pets.win.isDestroyed()) pets.win.webContents.send('pet:partner', st)
  })
  handle('media:saveAs', async (photoId: string) => {
    const ph = media.photo(String(photoId))
    if (!ph?.sha) return null
    const win = BrowserWindow.getFocusedWindow() ?? mainWin
    const r = await saveDialog(win!, { defaultPath: join(app.getPath('downloads'), String((ph as { name?: string }).name ?? `${ph.sha.slice(0, 8)}.${ph.ext}`)) })
    if (r.canceled || !r.filePath) return null
    copyFileSync(media.pathOf(ph), r.filePath)
    return r.filePath
  })
  handle('app:copy', (text: string) => clipboard.writeText(String(text)))
  handle('app:notify', (title: string, body: string, route?: string) => notify(String(title), String(body), route))
  // 사진
  handle('media:pick', async () => {
    const r = await openDialog((BrowserWindow.getFocusedWindow() ?? mainWin)!, { title: '사진 고르기', properties: ['openFile', 'multiSelections'], filters: [{ name: '사진·PDF', extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'gif', 'pdf'] }] })
    return r.canceled ? [] : r.filePaths
  })
  handle('media:open', (photoId: string) => {
    const ph = media.photo(String(photoId))
    if (ph?.sha) return shell.openPath(media.pathOf(ph))
  })
  handle('media:add', (albumId: string, paths: string[], slot?: string) => media.addFiles(albumId, paths, slot))
  handle('media:addData', (albumId: string, name: string, data: Uint8Array, slot?: string) => media.addData(albumId, name, data, slot))
  // 짝·동기화
  handle('pair:info', () => pairing.info())
  handle('pair:create', () => pairing.create())
  handle('pair:code', () => pairing.code())
  handle('pair:join', (code: string) => pairing.join(code))
  handle('pair:unlink', () => pairing.unlink())
  handle('pair:takeLink', () => {
    const l = pendingLink
    pendingLink = null
    return l
  })
  handle('upload:open', () => uploads.open())
  handle('upload:close', () => uploads.close())
  handle('upload:albums', () =>
    Object.values(store.st.cols.albums)
      .filter((d) => d.f._del !== true && !d.id.startsWith('rec-'))
      .map((d) => ({ id: d.id, name: String(d.f.name ?? ''), type: String(d.f.type ?? 'etc') }))
  )
  handle('upload:addAlbum', (name: string, type: string) => {
    store.set('albums', newId(), { name: String(name).slice(0, 40), type: String(type), visit: null })
  })
  handle('upload:photo', (album: string, name: string, data: Uint8Array) => {
    const a = store.st.cols.albums[String(album)]
    return media.addData(a && a.f._del !== true ? String(album) : 'inbox', String(name), data)
  })
  handle('upload:setStatus', (s: import('@shared/api').UploadStatus) => {
    toScreens('upload:status', { phones: Number(s.phones) || 0, received: Number(s.received) || 0, message: s.message })
  })
  handle('sync:status', () => syncStatus)
  handle('sync:now', () => syncWin?.webContents.send('sync:now'))
  // 동기화 창 전용
  handle('sync:secret', () => pairing.secretHex())
  handle('sync:vec', () => store.st.vec)
  handle('sync:opsSince', (vec: Record<string, number>, limit: number) => store.opsSince(vec ?? {}, Math.min(2000, Math.max(1, Number(limit) || 500))))
  handle('sync:ingest', (ops: unknown[]) => {
    if (!Array.isArray(ops)) return { applied: 0, gap: false }
    const r = store.ingest(ops.slice(0, 5000))
    if (r.applied.length) {
      media.onRemoteOps(r.applied)
      chatAlert(r.applied)
    }
    return { applied: r.applied.length, gap: r.gap }
  })
  handle('sync:setStatus', (s: import('@shared/api').SyncStatus) => {
    syncStatus = { state: s.state, lastSync: s.lastSync ?? null, pendingFiles: Number(s.pendingFiles) || 0, deliveredUpTo: Number(s.deliveredUpTo) || 0, message: s.message }
    toScreens('sync:status', syncStatus)
    buildTrayMenu()
  })
  handle('sync:partnerSeen', (dev: string) => pairing.partnerSeen(dev))
  handle('sync:fileList', () => media.fileList())
  handle('sync:fileHas', (sha: string) => media.has(sha))
  handle('sync:fileRead', (sha: string, off: number, len: number) => media.readChunk(sha, off, len))
  handle('sync:fileWrite', (sha: string, off: number, data: Uint8Array, total: number) => media.writeChunk(sha, off, data, total))
  handle('sync:log', (...a: unknown[]) => console.log('[sync]', ...a))
}

/** 상대에게서 새 메시지가 오면 PC 알림 (본 창을 보고 있지 않을 때) */
function chatAlert(ops: Op[]): void {
  if (!store.local.chatAlerts) return
  if (mini.chatFocused()) return
  // 화면 캐릭터가 떠 있으면 말풍선으로 보이므로 알림은 생략
  if (pets.visible()) return
  if (mainWin && mainWin.isVisible() && mainWin.isFocused()) return
  const msgs = ops.filter((o) => o.col === 'chat' && o.k === 'text' && typeof o.v === 'string')
  const photos = ops.filter((o) => o.col === 'chat' && o.k === 'kind' && o.v === 'photo').length
  const stickers = ops.filter((o) => o.col === 'chat' && o.k === 'kind' && o.v === 'sticker').length
  const votes = ops.filter((o) => o.col === 'votes' && o.k === 'q').length
  if (!msgs.length && !photos && !votes && !stickers) return
  const who = Object.entries(store.st.cols.profile.main?.f ?? {}).find(([k]) => k.startsWith('who.') && k !== `who.${store.st.dev}`)?.[1] as { name?: string } | undefined
  const name = who?.name || '상대'
  const last = msgs.filter((o) => (o.v as string).trim()).pop()
  notify(name, last ? String(last.v).slice(0, 80) : photos ? `사진 ${photos}장을 보냈어요` : stickers ? '이모티콘을 보냈어요' : '투표를 시작했어요', 'chat')
}

function relaunch(): void {
  quitting = true
  store.saveNow()
  app.relaunch()
  app.exit(0)
}

/** 웨딩엑스포 박람회 지도 같은 쪽을 앱 안 창으로 (그 안의 다른 링크는 기본 브라우저로) */
function openInApp(url: string, title: string): void {
  if (typeof url !== 'string' || !/^https:\/\/([a-z0-9-]+\.)*wedding-expo\.kr\//.test(url)) return
  const win = new BrowserWindow({ width: 1180, height: 820, title: String(title || '웨딩엑스포'), autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true } })
  win.webContents.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:/.test(u)) void shell.openExternal(u)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, u) => {
    if (new URL(u).pathname === new URL(url).pathname) return
    e.preventDefault()
    void shell.openExternal(u)
  })
  void win.loadURL(url)
}

// ───────── 시험 자동화 (환경 변수로만) ─────────
function runAutomation(): void {
  const win = mainWin
  if (!win) return
  win.webContents.once('did-finish-load', () => {
    if (env.WC_EVAL) {
      const code = readFileSync(env.WC_EVAL, 'utf8')
      setTimeout(() => win.webContents.executeJavaScript(code).catch((err) => console.error('[eval]', err)), Number(env.WC_EVAL_DELAY ?? 800))
    }
    if (env.WC_SHOT) {
      const delays = (env.WC_SHOT_DELAY ?? '2500').split(',').map(Number)
      delays.forEach((ms, i) => {
        setTimeout(async () => {
          const file = delays.length > 1 ? env.WC_SHOT!.replace(/\.png$/, `-${i}.png`) : env.WC_SHOT!
          const img = await win.webContents.capturePage()
          writeFileSync(file, img.toPNG())
          console.log('[shot] saved', file)
        }, ms)
      })
    }
  })
  // 화면 스크립트가 요청하면 그때그때 찍기: window.api 가 아니라 콘솔 표식으로 (시험 전용)
  win.webContents.on('console-message', (e) => {
    const m = /^\[shot:(.+\.png)\]$/.exec(e.message)
    if (!m || !env.WC_SHOT_DIR) return
    void win.webContents.capturePage().then((img) => {
      writeFileSync(join(env.WC_SHOT_DIR!, m[1].replace(/[^\w.-]/g, '_')), img.toPNG())
      console.log('[shot] saved', m[1])
    })
  })
  if (env.WC_QUIT_AFTER) {
    setTimeout(() => {
      quitting = true
      app.quit()
    }, Number(env.WC_QUIT_AFTER))
  }
}

app.on('second-instance', (_e, argv) => {
  showMain()
  const link = findLink(argv)
  if (link) handleLink(link)
})

app.whenReady().then(() => {
  if (!profile && !env.WC_USERDATA) {
    if (process.defaultApp) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [join(process.argv[1] ?? '.')])
    else app.setAsDefaultProtocolClient(PROTOCOL)
  }
  const userData = app.getPath('userData')
  store = new DbStore(userData)
  backups = new Backups(store, userData)
  feeds = new Feeds(userData)
  media = new Media(store, userData)
  pairing = new Pairing(store)
  alerts = new Alerts(store, notify)
  uploads = new Uploads(store, (ch, ...a) => toAll(ch, ...a))
  serveMedia(media)
  const track = (w: BrowserWindow): void => {
    ourWins.add(w)
    w.on('closed', () => ourWins.delete(w))
  }
  mini = new MiniWindows(guardNavigation, track)
  pets = new Pets(track)
  media.ready((ids) => toAll('media:ready', ids))
  store.onChange((ops: Op[], conflicts) => {
    toAll('db:change', { ops, conflicts })
    if (ops.some((o) => o.col === 'chat' || o.col === 'votes' || (o.col === 'profile' && o.k.startsWith('readAt.')))) updateUnread()
    media.onOps(ops)
  })
  pairing.onChange((p) => {
    toAll('pair:change', p)
    // 상대와 처음 연결되면 캐릭터를 저절로 켠다 (사람이 직접 끈 적이 없을 때만)
    if (p.partnerDev && store.local.petsAuto && !store.local.petsOn) {
      const s = store.localSet({ petsOn: true, petsAuto: false })
      pets.set(s.petsOn && s.onboarded)
      toAll('local:change', s)
    }
    buildTrayMenu()
  })
  registerIpc()
  registerTestDialogs()
  buildAppMenu()
  createMainWindow()
  createSyncWindow()
  createTray()
  updateUnread()
  if (store.local.petsOn && store.local.onboarded && env.WC_NO_PETS !== '1') pets.show()
  applyWidget()
  applyLoginItem(store.local)
  runAutomation()
  setupUpdater(
    (v) => {
      toAll('update:ready', v)
      notify('웨딩캘린더', `새 버전 ${v}을 받았어요. 다시 시작하면 바뀌어요.`, 'settings')
    },
    () => {
      quitting = true
      store.saveNow()
    }
  )
  backups.daily()
  setInterval(() => backups.daily(), 3 * 60 * 60 * 1000)
  alerts.start()
  // 자리를 비우면(10분 동안 입력 없음) 내 캐릭터가 잔다 → 상대 화면에도 자는 모습
  let away = false
  setInterval(() => {
    const now = powerMonitor.getSystemIdleTime() > 600
    if (now !== away) {
      away = now
      toScreens('pet:away', away)
    }
  }, 20_000)
  // 잠자기에서 깨거나 화면 잠금을 풀면 상대와 다시 연결 (릴레이·WebRTC 연결이 잠든 사이 끊겨 있을 수 있음)
  const reconnect = (): void => {
    setTimeout(() => syncWin?.webContents.send('sync:now'), 5000)
  }
  powerMonitor.on('resume', reconnect)
  powerMonitor.on('unlock-screen', reconnect)
  feeds.refreshAll()
})

app.on('activate', () => showMain())
app.on('before-quit', () => {
  quitting = true
  store?.saveNow()
})
app.on('window-all-closed', () => {
  if (headless || profile || !store?.local.closeToTray) app.quit()
})
