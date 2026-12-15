import { BrowserWindow } from 'electron'
import { join } from 'path'

/**
 * 개발·시험용 환경 변수
 *  WC_PROFILE=이름       별도 userData 로 실행 (한 컴퓨터에서 두 사람 시험 · 한 번만 실행 잠금 풀림)
 *  WC_USERDATA=경로      userData 를 이 경로로
 *  WC_HEADLESS=1         창을 화면에 띄우지 않고 오프스크린 렌더링 (화면 찍기 자동화)
 *  WC_ROUTE=이름         본 창을 이 화면으로 열기 (#route)
 *  WC_SIZE=WxH           본 창 크기 · WC_WINPOS=x,y 위치
 *  WC_SHOT=경로.png       WC_SHOT_DELAY(ms, 쉼표로 여러 개) 뒤 본 창 캡처
 *  WC_EVAL=경로.js        본 창을 띄운 뒤 스크립트 실행 (화면 자동 조작)
 *  WC_TODAY=YYYY-MM-DD   「오늘」을 이 날짜로 (화면 확인용)
 *  WC_QUIT_AFTER=ms      ms 뒤 종료
 *  WC_LOG=1              렌더러 콘솔을 터미널로
 *  WC_NO_SYNC=1          숨은 동기화 창을 띄우지 않음
 *  WC_NO_PETS=1          화면 캐릭터를 띄우지 않음
 *  WC_PET_SHOT=경로.png  WC_PET_SHOT_DELAY(ms, 쉼표로 여러 개) 뒤 캐릭터 창 찍기 (-0, -1 …)
 *  WC_NO_UPDATE=1        자동 업데이트 확인 안 함
 *  WC_PLAIN_SECRET=1     짝 비밀값을 키체인 대신 평문 파일로 (시험용)
 *  WC_FEED_DIR=경로      웨딩엑스포 데이터를 인터넷 대신 이 폴더에서 읽기
 *  WC_CLIP=글         숨은 창 시험에서 클립보드 대신 이 글을 읽음
 *  WC_UPDATE_URL=주소  자동 업데이트를 깃허브 대신 이 주소(generic)에서 확인 (시험)
 *  WC_PAGE=upload-ref    본 창에 휴대폰 업로드 참고 구현 쪽을 띄움 (시험 전용 · #뒤는 WC_ROUTE)
 */
export const env = process.env

export function isHeadless(): boolean {
  return env.WC_HEADLESS === '1'
}

export function preloadPath(): string {
  return join(__dirname, '../preload/index.js')
}

export function loadRenderer(win: BrowserWindow, page: 'index' | 'sync' | 'upload-ref', hash?: string): void {
  const devUrl = env.ELECTRON_RENDERER_URL
  if (devUrl) void win.loadURL(`${devUrl}/${page}.html${hash ? '#' + hash : ''}`)
  else void win.loadFile(join(__dirname, `../renderer/${page}.html`), hash ? { hash } : undefined)
}
