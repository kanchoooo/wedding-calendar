import type { Col, Conflict, DbState, Json, Op } from './db'

/** 이 PC 에만 두는 설정 (상대와 맞추지 않음) */
export interface LocalSettings {
  /** 컴퓨터를 켜면 자동 시작 (트레이로) */
  openAtLogin: boolean
  /** 창을 닫아도 트레이에 남기 */
  closeToTray: boolean
  /** 홈의 박람회 칸 접기 */
  homeFairsCollapsed: boolean
  /** 달력에 박람회 옅게 깔기 */
  calendarFairs: boolean
  /** 일정 알림 (전날·당일 아침) */
  eventAlerts: boolean
  /** 새 메시지 알림 */
  chatAlerts: boolean
  /** 자동 백업 */
  autoBackup: boolean
  /** 처음 설정을 마쳤나 */
  onboarded: boolean
  /** 왼쪽 메뉴 마지막 화면 */
  lastRoute: string
  /** 대화방 배경: 색 이름 또는 사진 id */
  chatBg: string
  /** 대화 창 항상 위 */
  chatOnTop: boolean
  /** 최근 쓴 이모티콘 */
  recentEmoji: string
  /** 화면 캐릭터 띄우기 */
  petsOn: boolean
  /** 아직 사람이 캐릭터를 켜고 끈 적이 없음 → 상대와 처음 연결되면 저절로 켬 */
  petsAuto: boolean
  /** 캐릭터 키(px) */
  petSize: number
  /** 정하기 화면에서 복사해 둔 링크를 저장할지 묻기 */
  clipLinks: boolean
  /** 바탕화면 D-day 위젯 */
  widgetOn: boolean
  widgetOnTop: boolean
  /** 위젯 자리 「x,y」 */
  widgetPos: string
}

export const DEFAULT_LOCAL: LocalSettings = {
  openAtLogin: true,
  closeToTray: true,
  homeFairsCollapsed: false,
  calendarFairs: true,
  eventAlerts: true,
  chatAlerts: true,
  autoBackup: true,
  onboarded: false,
  lastRoute: 'home',
  chatBg: 'plain',
  chatOnTop: false,
  recentEmoji: '',
  petsOn: false,
  petsAuto: true,
  petSize: 120,
  clipLinks: true,
  widgetOn: false,
  widgetOnTop: false,
  widgetPos: ''
}

export interface AppInfo {
  version: string
  platform: string
  dev: string
  userData: string
  /** 시험용 프로필 이름 (WC_PROFILE) */
  profile: string | null
  /** 시험용 「오늘」 (WC_TODAY) */
  today: string | null
  /** 숨은 창 시험 중 (WC_HEADLESS) */
  test: boolean
}

export interface BackupInfo {
  name: string
  at: number
  size: number
}

/** 짝 상태 (비밀값 자체는 화면에 넘기지 않는다) */
export interface PairInfo {
  paired: boolean
  /** 두 화면에 같은 숫자가 보이는지 확인용 6자리 */
  confirm: string | null
  partnerDev: string | null
  pairedAt: number | null
}

export interface SyncStatus {
  state: 'off' | 'searching' | 'connected' | 'error'
  /** 마지막으로 상대와 다 맞춘 시각 */
  lastSync: number | null
  /** 보낼 사진 수·받을 사진 수 */
  pendingFiles: number
  /** 상대가 받은 내 변경의 마지막 시각 (대화 「전달 대기」 표시) */
  deliveredUpTo?: number
  message?: string
}

export type XlsxCell = string | number | boolean | null
export interface XlsxSheet {
  name: string
  rows: XlsxCell[][]
  widths?: number[]
  money?: number[]
}

export interface UploadStatus {
  phones: number
  received: number
  message?: string
}

/** 화면 캐릭터 상태 (P2P 로 주고받음 · 위치는 화면 너비 대비 0~1) */
export interface PetWire {
  x?: number
  dir?: 1 | -1
  mode?: string
  /** 한 번 일어나는 일: heart(하트 보내기) */
  ev?: 'heart' | null
  t?: number
}

export type FeedName = 'fairs' | 'faq' | 'tools'

export interface DbSnapshot {
  state: DbState
}

export interface DbChange {
  ops: Op[]
  conflicts: Conflict[]
}

/** preload 가 window.api 로 내보내는 것 */
export interface MainApi {
  info: () => Promise<AppInfo>
  // 기록
  dbSnapshot: () => Promise<DbState>
  dbSet: (col: Col, id: string, patch: Record<string, Json>) => Promise<void>
  dbSetMany: (changes: { col: Col; id: string; patch: Record<string, Json> }[]) => Promise<void>
  onDbChange: (cb: (c: DbChange) => void) => () => void
  // 나만 보는 메모 (상대에게 안 보냄)
  privateGet: () => Promise<Record<string, string>>
  privateSet: (key: string, text: string) => Promise<void>
  // 이 PC 설정
  localGet: () => Promise<LocalSettings>
  localSet: (patch: Partial<LocalSettings>) => Promise<LocalSettings>
  onLocalChange: (cb: (s: LocalSettings) => void) => () => void
  // 백업
  backupList: () => Promise<BackupInfo[]>
  backupNow: () => Promise<BackupInfo>
  backupRestore: (name: string) => Promise<void>
  backupOpenFolder: () => Promise<void>
  backupExport: () => Promise<string | null>
  backupImport: () => Promise<boolean>
  // 웨딩엑스포 데이터
  feed: (name: FeedName) => Promise<Json | null>
  // 밖으로
  openExternal: (url: string) => Promise<void>
  openInApp: (url: string, title: string) => Promise<void>
  saveFile: (defaultName: string, data: string | Uint8Array, filters?: { name: string; extensions: string[] }[]) => Promise<string | null>
  printToPdf: (defaultName: string) => Promise<string | null>
  copyText: (text: string) => Promise<void>
  formSave: (name: 'wedding-guestbook.xlsx' | 'wedding-tickets.pdf') => Promise<string | null>
  formOpen: (name: 'wedding-guestbook.xlsx' | 'wedding-tickets.pdf') => Promise<void>
  linkPreview: (url: string) => Promise<{ title: string; image: string | null; desc: string; site: string } | null>
  xlsxExport: (defaultName: string, sheets: XlsxSheet[]) => Promise<string | null>
  xlsxImport: () => Promise<{ name: string; rows: XlsxCell[][] }[] | null>
  notify: (title: string, body: string, route?: string) => Promise<void>
  onNavigate: (cb: (route: string) => void) => () => void
  // 사진
  mediaPick: () => Promise<string[]>
  mediaOpen: (photoId: string) => Promise<void>
  mediaAdd: (albumId: string, paths: string[], slot?: string) => Promise<string[]>
  mediaAddData: (albumId: string, name: string, data: Uint8Array, slot?: string) => Promise<string>
  mediaUrl: (photoId: string, thumb?: boolean) => string
  onMediaReady: (cb: (photoIds: string[]) => void) => () => void
  // 짝·동기화
  pairInfo: () => Promise<PairInfo>
  pairCreate: () => Promise<string>
  pairCode: () => Promise<string | null>
  pairTakeLink: () => Promise<string | null>
  pairJoin: (code: string) => Promise<PairInfo>
  pairUnlink: () => Promise<void>
  onPairChange: (cb: (p: PairInfo) => void) => () => void
  syncStatus: () => Promise<SyncStatus>
  onSyncStatus: (cb: (s: SyncStatus) => void) => () => void
  syncNow: () => Promise<void>
  // 작은 창 (큰 창 없이)
  openChatWindow: () => Promise<void>
  openPanel: (tab?: string) => Promise<void>
  hidePanel: () => Promise<void>
  pinPanel: (on: boolean) => Promise<void>
  chatOnTop: (on: boolean) => Promise<void>
  showMain: (route?: string) => Promise<void>
  clipboardText: () => Promise<string>
  /** 받아 둔 새 버전 (없으면 null) */
  updateStatus: () => Promise<string | null>
  closeWidget: () => Promise<void>
  /** 다시 시작하며 새 버전 설치 */
  updateInstall: () => Promise<void>
  onUpdateReady: (cb: (version: string) => void) => () => void
  // 대화
  chatUnread: () => Promise<number>
  onChatUnread: (cb: (n: number) => void) => () => void
  typing: () => Promise<void>
  onPartnerTyping: (cb: (at: number) => void) => () => void
  mediaSaveAs: (photoId: string) => Promise<string | null>
  // 화면 캐릭터
  petSend: (state: PetWire) => void
  /** 시험 전용: 내 캐릭터에게 행동 시키기 (WC_HEADLESS 일 때만 동작) */
  testPet: (action: string) => void
  /** 시험 전용: 다음 「파일 고르기」에 돌려줄 경로 */
  testSetOpen: (paths: string[]) => void
  onTestPet: (cb: (action: string) => void) => () => void
  onPartnerPet: (cb: (state: PetWire) => void) => () => void
  onAway: (cb: (away: boolean) => void) => () => void
  petInteractive: (on: boolean) => void
  petFocus: () => void
  onPetBlur: (cb: () => void) => () => void
  // 휴대폰 업로드
  uploadOpen: () => Promise<string>
  uploadClose: () => Promise<void>
  onUploadStatus: (cb: (s: UploadStatus) => void) => () => void
}

/** 숨은 동기화 창이 쓰는 것 */
export interface SyncApi {
  dev: () => Promise<string>
  secret: () => Promise<string | null>
  vec: () => Promise<Record<string, number>>
  opsSince: (vec: Record<string, number>, limit: number) => Promise<Op[]>
  ingest: (ops: unknown[]) => Promise<{ applied: number; gap: boolean }>
  status: (s: SyncStatus) => Promise<void>
  partnerSeen: (dev: string) => Promise<void>
  onPairChange: (cb: (p: PairInfo) => void) => () => void
  onLocalOps: (cb: (ops: Op[]) => void) => () => void
  onSyncNow: (cb: () => void) => () => void
  // 파일
  fileList: () => Promise<{ id: string; sha: string; size: number; have: number }[]>
  fileHas: (sha: string) => Promise<number>
  fileRead: (sha: string, offset: number, length: number) => Promise<Uint8Array | null>
  fileWrite: (sha: string, offset: number, data: Uint8Array, total: number) => Promise<'partial' | 'done' | 'bad'>
  notify: (title: string, body: string, route?: string) => Promise<void>
  log: (...a: unknown[]) => Promise<void>
  // 화면 캐릭터 상태
  onPetOut: (cb: (s: PetWire) => void) => () => void
  partnerPet: (s: PetWire) => Promise<void>
  // 상대 입력 중
  onTypingOut: (cb: () => void) => () => void
  partnerTyping: () => Promise<void>
  // 휴대폰 업로드 방
  onUploadActive: (cb: (secretHex: string | null) => void) => () => void
  uploadAlbums: () => Promise<{ id: string; name: string; type: string }[]>
  uploadAddAlbum: (name: string, type: string) => Promise<void>
  uploadPhoto: (album: string, name: string, data: Uint8Array) => Promise<string>
  uploadStatus: (s: UploadStatus) => Promise<void>
}
