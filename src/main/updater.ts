import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

/**
 * 패키징된 앱에서만 자동 업데이트를 확인한다 (electron-builder publish 설정 = 깃허브 릴리스)
 * 트레이에 늘 켜져 있는 앱이라 「끌 때 설치」만으로는 오래 안 깔릴 수 있다 → 받아지면 화면에 알리고 「다시 시작」으로 바로 설치
 * 시험: WC_UPDATE_URL=http://… 이면 깃허브 대신 그 주소(generic)에서 받는다 (scripts/e2e/update.mjs)
 */
let ready: string | null = null

export function updateReady(): string | null {
  return ready
}

export function setupUpdater(onReady: (version: string) => void, beforeInstall: () => void): void {
  const testUrl = process.env.WC_UPDATE_URL
  if ((!app.isPackaged && !testUrl) || process.env.WC_NO_UPDATE === '1') return
  if (testUrl) {
    autoUpdater.setFeedURL({ provider: 'generic', url: testUrl })
    autoUpdater.forceDevUpdateConfig = !app.isPackaged
  }
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('error', (err) => console.warn('[updater]', err?.message ?? err))
  autoUpdater.on('update-downloaded', (info) => {
    ready = info.version
    console.log('[updater] ready', info.version)
    onReady(info.version)
  })
  const check = (): void => {
    autoUpdater.checkForUpdates().catch((err) => console.warn('[updater] check failed', err?.message ?? err))
  }
  setTimeout(check, Number(process.env.WC_UPDATE_DELAY ?? 10_000))
  setInterval(check, 6 * 60 * 60 * 1000)
  installNow = () => {
    beforeInstall()
    autoUpdater.quitAndInstall(true, true)
  }
}

let installNow: () => void = () => undefined
export function installUpdate(): void {
  if (ready) installNow()
}
