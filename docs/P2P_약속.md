# 웨딩캘린더 P2P 약속 (커플 동기화 · 휴대폰 업로드) · 2026-12-15

앱 코드: `src/renderer/src/sync/net.ts`(방·확인·서명) · `sync/main.ts`(커플 방) · `sync/upload.ts`(휴대폰 업로드 방).
휴대폰 업로드 쪽(웨딩엑스포 `/app/upload`, 관제 관리자 담당)은 아래를 **그대로** 따른다. 바꿀 때는 양쪽을 같이 바꾼다.

## 1. 공통

| 항목 | 값 |
|---|---|
| 라이브러리 | **Trystero 0.26.x** (`trystero` 패키지, 기본 = Nostr) · 브라우저용 묶음 JS 를 쪽에 넣는다 |
| appId | `wedding-calendar.v1.k7q2` |
| 릴레이 | `relayConfig: { urls: RELAYS }` 로 **직접 지정**(아래 7곳). Trystero 기본 목록에 맡기지 않는다(판이 바뀌면 만나는 곳이 달라짐) |
| STUN | `stun:stun.l.google.com:19302` · `stun:stun1.l.google.com:19302` · `stun:stun.cloudflare.com:3478` |
| 방 이름 | `hex(SHA-256(비밀값 32바이트 ‖ "wc/room"))` 의 앞 40자 |
| password | `hex(HMAC-SHA256(키=비밀값, "wc/password"))` (Trystero 가 시그널링을 이 값으로 암호화) |
| 서명 키 | `SHA-256(비밀값 ‖ "wc/mac")` 32바이트를 HMAC-SHA256 키로 |

```
RELAYS = [
  'wss://nos.lol', 'wss://relay.nostr.dev.br', 'wss://nostr.robosats.org', 'wss://relay.layer.systems',
  'wss://relay.piazza.today', 'wss://nostr.rblb.it', 'wss://relay.degmods.com'
]
```

- `‖` 는 바이트 이어 붙이기(문자열은 UTF-8). `hex` 는 소문자 16진수.
- **짝 확인(연결 직후)**: `joinRoom(config, 방 이름, { onPeerHandshake, handshakeTimeoutMs: 15000 })`
  1. 각자 무작위 16바이트 `n` 을 만들어 `send({ n: hex(n) })`
  2. 상대의 `n'` 을 받으면 `send({ p: hex(HMAC(비밀값, "wc/auth" ‖ n' ‖ 내 selfId)) })`
  3. 상대가 보낸 `p` 가 `hex(HMAC(비밀값, "wc/auth" ‖ hex(n) ‖ 상대 peerId))` 와 같지 않으면 `throw` (연결 거절)
  - 여기서 `n'`·`hex(n)` 은 16진수 **문자열 그대로** 이어 붙인다. `selfId` 는 `import { selfId } from 'trystero'`.
- **JSON 메시지 서명**: 모든 JSON 메시지는 `{ d: 내용, t: 보낸 시각(ms), m: hex(HMAC(서명 키, t + "." + JSON.stringify(d))) }`. 받는 쪽은 `m` 이 맞지 않으면 버린다.

## 2. 커플 동기화 방 (PC ↔ PC)

- 비밀값 = **짝 비밀값** 32바이트. 연결 코드 `WC1-` + base64url(43자) 로 한 번만 주고받는다(메신저·`weddingcalendar://pair#코드`).
- 두 화면의 확인 숫자 = `HMAC-SHA256(비밀값, "wedding-calendar/confirm")` 앞 4바이트(빅엔디언) % 1,000,000 · 6자리.
- 메시지: `hello {dev, vec, p:1}` · `ops {ops, more}`(300개씩) · `ack {vec}` · 요청 `chunk {sha, off}` → 64KB 바이트(없으면 빈 것).
- 병합: 칸 단위 「나중에 고친 쪽」(같은 시각이면 기기 id 큰 쪽) · 서로 못 본 채 같은 칸을 다르게 고치면 양쪽에 충돌 표시(`src/shared/db.ts`).

## 3. 휴대폰 업로드 방 (휴대폰 → PC 한 대) · `/app/upload`

- 비밀값 = **PC 마다 따로 만든 업로드 비밀값**(짝 비밀값과 다름 · 혼자 쓰는 사람도 씀 · 상대 PC 로 사진이 두 번 가지 않게).
- QR 주소: `https://wedding-expo.kr/app/upload#WCU1-<base64url 43자>`
  - 비밀값은 **`#` 뒤에만** 있다(서버 로그에 안 남음). 쪽은 `location.hash` 에서 읽고, 읽은 뒤 `history.replaceState` 로 주소창에서 지워도 된다.
  - base64url = `A–Z a–z 0–9 - _`, 덧붙임(=) 없음, 32바이트.
- PC 는 「휴대폰에서 바로 올리기」 창이 열려 있을 때만 이 방에 있다. 쪽은 「PC 의 웨딩캘린더에서 QR 창을 열어 둔 채로 해 주세요」 안내.
- 메시지 (action 이름 · 방향 · 내용):

| action | 방향 | 내용 |
|---|---|---|
| `hi` | 휴대폰 → PC | 서명 JSON `{}` · 앨범 목록 달라는 뜻 · **목록을 받을 때까지 2초마다** 보낸다(짝 확인 직후 보낸 메시지는 상대가 아직 확인 중이면 버려질 수 있음) |
| `albums` | PC → 휴대폰 | 서명 JSON `{ albums: [{ id, name, type }] }` · `hi` 를 받을 때 · 짝 확인 직후 · 앨범이 바뀔 때 |
| `album` | 휴대폰 → PC | 서명 JSON `{ name, type }` 새 앨범 만들기(type = hall·dress·studio·makeup·etc) → PC 가 `albums` 를 다시 보냄 |
| `photo` | 휴대폰 → PC | **바이너리**(사진 한 장 ArrayBuffer) + `metadata { album, name, size, m }` · `m = hex(HMAC(서명 키, album + "|" + name + "|" + size))` · 한 장 40MB 까지 · 한 장씩 차례로(이전 `got` 을 받고 다음) |
| `got` | PC → 휴대폰 | 서명 JSON `{ name, ok }` |

- `album` 칸에 앨범 id 대신 `"inbox"` 를 보내면 PC 의 「아직 앨범을 고르지 않은 사진」으로 들어간다(앨범 고르기 생략용).
- 파일 이름 확장자: jpg·jpeg·png·webp·heic·heif·gif. 아이폰 사파리는 `<input type="file" accept="image/*" multiple>` 로 고르면 HEIC 를 JPEG 로 바꿔 준다(쪽에서 따로 변환하지 않음).
- 보내는 중 진행률은 `send(data, { metadata, onProgress })` 의 `onProgress` 로.
- 쪽에는 애드센스·분석 스크립트를 넣지 않는다(비밀값이 든 주소를 읽을 수 있는 스크립트 금지) · `noindex`.

## 4. 시험

- 앱: `npm run e2e` (두 인스턴스 짝짓기·실시간·사진 조각·오프라인 병합·충돌) · 2026-12-15 통과 24초.
- 휴대폰 쪽: 앱을 `npm run dev` 로 띄우고 앨범 → 「휴대폰에서 올리기」 QR 의 주소를 쪽에 열어 사진 1장·여러 장·새 앨범을 보내 본다.
