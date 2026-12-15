# 웨딩캘린더 PC

둘이 함께 쓰는 결혼 준비 PC 프로그램(맥·윈도우). 웨딩엑스포(wedding-expo.kr) 유입용.
다운로드: https://wedding-expo.kr/app

| 파일 | 내용 |
|---|---|
| `기획서.md` | 확정판 기획 |
| `CLAUDE.md` | 개발 지침(기술 스택·폴더 구조·빌드·서명·배포·P2P 설계·규칙) |
| `웨딩엑스포_연동.md` | 사이트 쪽 작업과 데이터 약속 |
| `견본/` | 관제 관리자가 준 웨딩엑스포 데이터 견본(앱 처음 판은 `src/main/seed/` 사본) |
| `조사자료/` · `이전판/` | 근거 자료 · 지난 초안 |

## 개발

```bash
npm install
npx install-electron      # 새 npm 은 electron 실행 파일을 저절로 받지 않는다(설치 스크립트 허용 목록은 package.json allowScripts)
npm run dev               # 개발 실행
npm run dev:two           # 두 사람(다른 userData)으로 동시에 실행
npm test                  # 단위 시험(날짜 계산 · 병합 · 검색)
npm run e2e               # 두 인스턴스 짝짓기·동기화 시험
npm run typecheck
```

시험용 환경 변수는 `src/main/env.ts` 맨 위에 있다(WC_PROFILE · WC_HEADLESS · WC_SHOT · WC_EVAL · WC_TODAY …).

## 배포 (첫눈 모니터와 같음 · 사용자가 말할 때만)

`npm run release` → 태그 push → 깃허브 액션이 윈도우 설치 파일 → 맥 유니버설 빌드·서명·공증 → 둘 다 올라오면 릴리스 공개.
