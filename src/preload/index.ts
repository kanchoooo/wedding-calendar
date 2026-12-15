import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type { MainApi, SyncApi } from '@shared/api'

function on<T>(channel: string, cb: (v: T) => void): () => void {
  const h = (_e: IpcRendererEvent, v: T): void => cb(v)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}
const call = (ch: string) => (...a: unknown[]) => ipcRenderer.invoke(ch, ...a)

const api: MainApi = {
  info: call('app:info') as MainApi['info'],
  dbSnapshot: call('db:snapshot') as MainApi['dbSnapshot'],
  dbSet: call('db:set') as MainApi['dbSet'],
  dbSetMany: call('db:setMany') as MainApi['dbSetMany'],
  onDbChange: (cb) => on('db:change', cb),
  privateGet: call('private:get') as MainApi['privateGet'],
  privateSet: call('private:set') as MainApi['privateSet'],
  localGet: call('local:get') as MainApi['localGet'],
  localSet: call('local:set') as MainApi['localSet'],
  onLocalChange: (cb) => on('local:change', cb),
  backupList: call('backup:list') as MainApi['backupList'],
  backupNow: call('backup:now') as MainApi['backupNow'],
  backupRestore: call('backup:restore') as MainApi['backupRestore'],
  backupOpenFolder: call('backup:openFolder') as MainApi['backupOpenFolder'],
  backupExport: call('backup:export') as MainApi['backupExport'],
  backupImport: call('backup:import') as MainApi['backupImport'],
  feed: call('feed:get') as MainApi['feed'],
  openExternal: call('app:openExternal') as MainApi['openExternal'],
  openInApp: call('app:openInApp') as MainApi['openInApp'],
  saveFile: call('app:saveFile') as MainApi['saveFile'],
  printToPdf: call('app:printToPdf') as MainApi['printToPdf'],
  copyText: call('app:copy') as MainApi['copyText'],
  formSave: call('forms:save') as MainApi['formSave'],
  formOpen: call('forms:open') as MainApi['formOpen'],
  linkPreview: call('link:preview') as MainApi['linkPreview'],
  xlsxExport: call('xlsx:export') as MainApi['xlsxExport'],
  xlsxImport: call('xlsx:import') as MainApi['xlsxImport'],
  notify: call('app:notify') as MainApi['notify'],
  onNavigate: (cb) => on('app:navigate', cb),
  mediaPick: call('media:pick') as MainApi['mediaPick'],
  mediaOpen: call('media:open') as MainApi['mediaOpen'],
  mediaAdd: call('media:add') as MainApi['mediaAdd'],
  mediaAddData: call('media:addData') as MainApi['mediaAddData'],
  mediaUrl: (id, thumb) => `wcmedia://${thumb ? 'thumb' : 'photo'}/${encodeURIComponent(id)}`,
  onMediaReady: (cb) => on('media:ready', cb),
  pairInfo: call('pair:info') as MainApi['pairInfo'],
  pairCreate: call('pair:create') as MainApi['pairCreate'],
  pairCode: call('pair:code') as MainApi['pairCode'],
  pairTakeLink: call('pair:takeLink') as MainApi['pairTakeLink'],
  pairJoin: call('pair:join') as MainApi['pairJoin'],
  pairUnlink: call('pair:unlink') as MainApi['pairUnlink'],
  onPairChange: (cb) => on('pair:change', cb),
  syncStatus: call('sync:status') as MainApi['syncStatus'],
  onSyncStatus: (cb) => on('sync:status', cb),
  syncNow: call('sync:now') as MainApi['syncNow'],
  openChatWindow: call('mini:openChat') as MainApi['openChatWindow'],
  openPanel: call('mini:panel') as MainApi['openPanel'],
  hidePanel: call('mini:hidePanel') as MainApi['hidePanel'],
  pinPanel: call('mini:pinPanel') as MainApi['pinPanel'],
  chatOnTop: call('mini:chatOnTop') as MainApi['chatOnTop'],
  showMain: call('app:showMain') as MainApi['showMain'],
  clipboardText: call('app:clipboardText') as MainApi['clipboardText'],
  chatUnread: call('chat:unread') as MainApi['chatUnread'],
  onChatUnread: (cb) => on('chat:unread', cb),
  typing: call('chat:typing') as MainApi['typing'],
  onPartnerTyping: (cb) => on('chat:typing', cb),
  mediaSaveAs: call('media:saveAs') as MainApi['mediaSaveAs'],
  petInteractive: (on) => ipcRenderer.send('pet:interactive', !!on),
  petFocus: () => ipcRenderer.send('pet:focus'),
  onPetBlur: (cb) => on('pet:blur', cb),
  uploadOpen: call('upload:open') as MainApi['uploadOpen'],
  uploadClose: call('upload:close') as MainApi['uploadClose'],
  onUploadStatus: (cb) => on('upload:status', cb)
}

const sync: SyncApi = {
  dev: async () => (await ipcRenderer.invoke('app:info')).dev,
  secret: call('sync:secret') as SyncApi['secret'],
  vec: call('sync:vec') as SyncApi['vec'],
  opsSince: call('sync:opsSince') as SyncApi['opsSince'],
  ingest: call('sync:ingest') as SyncApi['ingest'],
  status: call('sync:setStatus') as SyncApi['status'],
  partnerSeen: call('sync:partnerSeen') as SyncApi['partnerSeen'],
  onPairChange: (cb) => on('pair:change', cb),
  onLocalOps: (cb) => on<{ ops: import('@shared/db').Op[] }>('db:change', (c) => cb(c.ops)),
  onSyncNow: (cb) => on('sync:now', cb),
  fileList: call('sync:fileList') as SyncApi['fileList'],
  fileHas: call('sync:fileHas') as SyncApi['fileHas'],
  fileRead: call('sync:fileRead') as SyncApi['fileRead'],
  fileWrite: call('sync:fileWrite') as SyncApi['fileWrite'],
  notify: call('app:notify') as SyncApi['notify'],
  log: call('sync:log') as SyncApi['log'],
  onTypingOut: (cb) => on('sync:typing', cb),
  partnerTyping: call('sync:partnerTyping') as SyncApi['partnerTyping'],
  onUploadActive: (cb) => on('upload:active', cb),
  uploadAlbums: call('upload:albums') as SyncApi['uploadAlbums'],
  uploadAddAlbum: call('upload:addAlbum') as SyncApi['uploadAddAlbum'],
  uploadPhoto: call('upload:photo') as SyncApi['uploadPhoto'],
  uploadStatus: call('upload:setStatus') as SyncApi['uploadStatus']
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('syncApi', sync)
