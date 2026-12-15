# 웨딩캘린더 PC

둘이 함께 쓰는 결혼 준비 PC 프로그램(맥·윈도우). 체크리스트 · 달력 · 결혼 날짜 고르기 · 업체 비교(정하기) · 확정 기록 · 가계부 · 하객·축의금 · 대화 · 화면 캐릭터.
두 PC 는 서버 없이 직접(P2P) 연결되고, 모든 자료는 각자의 PC 에 저장됩니다.

- 다운로드: https://wedding-expo.kr/app (준비 중)
- 박람회 일정·결혼 준비 Q&A: [웨딩엑스포](https://wedding-expo.kr)

## 개발

```bash
npm install
npx install-electron      # 새 npm 은 electron 실행 파일을 저절로 받지 않는다 (설치 스크립트 허용 목록은 package.json allowScripts)
npm run dev               # 개발 실행
npm run dev:two           # 두 사람(다른 userData)으로 동시에 실행
npm test                  # 단위 시험: 날짜 계산(웨딩엑스포 날짜 도구와 대조) · 병합 · 검색
npm run e2e               # 두 인스턴스: 짝짓기 · 동기화 · 사진 전송 · 오프라인 병합 · 휴대폰 업로드 · 캐릭터 동기화
node scripts/audit/run.mjs  # 레이아웃 전수 검사 (모든 화면 × 창 크기)
npm run typecheck
```

시험용 환경 변수는 `src/main/env.ts` 맨 위에 있습니다. P2P 약속(커플 방 · 휴대폰 업로드 방)은 `docs/P2P_약속.md`.

## 배포

`npm run release` → 태그 push → 깃허브 액션이 윈도우 설치 파일 → 맥 유니버설 빌드·서명·공증 → 둘 다 올라오면 릴리스 공개 → 설치된 앱 자동 업데이트.
윈도우 설치 파일은 코드 서명을 하지 않아 처음 실행 때 「Windows의 PC 보호」 → 「추가 정보」 → 「실행」을 눌러야 합니다.

## 그림·글꼴

앱 아이콘·빈 화면 그림·캐릭터·이모티콘은 원본과 프롬프트를 `art-src/` 에 둡니다(`art-src/make-*.sh`, 자르기 `scripts/art/`).
이모티콘 문구 글꼴: 주아(Jua)·개구(Gaegu), SIL Open Font License 1.1 (`art-src/fonts/`).
