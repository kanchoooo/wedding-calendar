import { BrowserWindow, dialog, ipcMain } from 'electron'
import { mkdirSync } from 'fs'
import { basename, join } from 'path'
import { env, isHeadless } from './env'

/**
 * 파일 고르기·저장 창. 숨은 창 시험(WC_HEADLESS + WC_TEST_DIR)에서는 창을 띄우지 않고
 *  - 저장: WC_TEST_DIR/<기본 이름> 에 저장
 *  - 열기: 시험 스크립트가 test:setOpen 으로 정해 둔 경로를 돌려줌 (폴더 고르기는 WC_TEST_DIR)
 */
let nextOpen: string[] = []
const testDir = (): string | null => (isHeadless() && env.WC_TEST_DIR ? env.WC_TEST_DIR : null)

export function registerTestDialogs(): void {
  ipcMain.on('test:setOpen', (_e, paths: string[]) => {
    if (testDir()) nextOpen = Array.isArray(paths) ? paths.map(String) : []
  })
}

export async function saveDialog(win: BrowserWindow | null | undefined, opts: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue> {
  const t = testDir()
  if (t) {
    mkdirSync(t, { recursive: true })
    return { canceled: false, filePath: join(t, basename(opts.defaultPath ?? 'file')) }
  }
  return win ? dialog.showSaveDialog(win, opts) : dialog.showSaveDialog(opts)
}

export async function openDialog(win: BrowserWindow | null | undefined, opts: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue> {
  const t = testDir()
  if (t) {
    if (opts.properties?.includes('openDirectory')) {
      const d = nextOpen[0] ?? join(t, 'folder')
      nextOpen = []
      mkdirSync(d, { recursive: true })
      return { canceled: false, filePaths: [d] }
    }
    const p = nextOpen
    nextOpen = []
    return { canceled: !p.length, filePaths: p }
  }
  return win ? dialog.showOpenDialog(win, opts) : dialog.showOpenDialog(opts)
}
