// 「휴대폰」 대신 웹 쪽을 여는 작은 Electron (시험 전용): PHONE_URL 을 열고 PHONE_JS 를 실행, [phone] 로그를 터미널로
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 420, height: 860, show: false, webPreferences: { offscreen: true, contextIsolation: true, sandbox: true } })
  win.webContents.on('console-message', (e) => console.log('[page] ' + e.message))
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => win.webContents.executeJavaScript(fs.readFileSync(process.env.PHONE_JS, 'utf8')).catch((e) => console.log('[phone] eval error ' + e)), 1000)
  })
  win.webContents.on('console-message', async (e) => {
    const m = /^\[shot:(.+\.png)\]$/.exec(e.message)
    if (m) fs.writeFileSync(process.env.PHONE_SHOT_DIR + '/' + m[1], (await win.webContents.capturePage()).toPNG())
  })
  win.loadURL(process.env.PHONE_URL)
})
