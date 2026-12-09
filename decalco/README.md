# 데칼코 - 두뇌 미러 퍼즐

영어 이름 Decalco. 앱 ID `com.dhsayhoho.decalco`. (예전 이름: 미러 퍼즐)

[← 게임 목록](../README.md)

후보 도형 4개 중 2개를 골라 맞닿게 붙여 대칭 모양을 만드는 모바일 두뇌 퍼즐.
기획은 [docs/concept.md](docs/concept.md)에 있다.

## 웹 버전 (광고 없음, 홈 화면 설치 가능)
- 주소: https://dhsayhoho.github.io/decalco/
- 폰 브라우저에서 열고 타이틀의 **📲 홈 화면에 추가**(아이폰은 Safari 공유 → 홈 화면에 추가)를 누르면 앱처럼 설치된다. 한 번 열면 인터넷 없이도 된다.
- 배포: 이 폴더에서 `npm run release:web`(검사 후 빌드·복사) → 옆에 받아 둔 `dhsayhoho.github.io` 저장소의 `decalco/`에 복사된다 → 그 저장소를 커밋·푸시하면 몇 분 뒤 반영.
- 웹 전용 파일은 `web/`(PWA 설정, 서비스 워커, 아이콘). 게임 코드(`index.html`, `src/`)는 앱과 같이 쓴다.
- PC(마우스가 주 입력인 기기)에서는 키보드로도 할 수 있다: 숫자 키 조각 올리기, 화살표 이동, Tab 조각 바꾸기, R 회전, F 뒤집기, Backspace 내리기, Enter 정답, H 힌트, Esc 처음으로. 터치 기기에서는 안내가 숨겨지고, 키를 누르면 그때 켜진다.
- 웹에서는 광고가 없다. 주소 끝에 `?testads`를 붙이면 시험용 가짜 광고로 광고 흐름만 볼 수 있다.

## 웹에서 실행 (개발용)
이 폴더(`decalco`)에서:

```
python -m http.server 5180
```

브라우저에서 http://127.0.0.1:5180 을 연다. 챕터를 골라 시험하려면 http://127.0.0.1:5180/?unlock 으로 연다(타이틀에 시험용 챕터 버튼이 나온다. 일반 사용자는 이어서 하기만 된다). 휴대폰과 PC가 같은 와이파이라면 `--bind 0.0.0.0`으로 띄우고 PC의 IP 주소로 접속해 폰에서도 해볼 수 있다.

## 폰에 테스트 설치 (PC 없이)
`decalco/`이 바뀐 채로 `main`에 푸시되면 GitHub Actions가 테스트용 APK를 만들어 [Releases의 test-build](https://github.com/dhsayhoho/minigames/releases/tag/test-build)에 올린다(5~10분). 폰에서 이 페이지를 열어 APK를 받아 설치한다. 처음 한 번은 '출처를 알 수 없는 앱 설치'를 허용해야 한다. 저장소에 넣어 둔 테스트 전용 키(`android/app/test-debug.keystore`)로 서명해서 매번 같은 키라 업데이트 설치가 된다. 구글 플레이 업로드용은 아니다.

## 안드로이드 앱 (구글 플레이)
Capacitor로 감싼 안드로이드 프로젝트가 `android/`에 있다. 빌드와 출시 방법은 [docs/google-play.md](docs/google-play.md), 스토어 설명문은 [docs/store-listing.md](docs/store-listing.md).

```
cd decalco
npm install
npm run sync   # 웹 파일을 www/로 복사하고 android/에 반영 (코드 고칠 때마다)
npm run open   # Android Studio로 열기
```

## 검사 (하네스)
- `npm test` 퍼즐 규칙 1~200단계 (약 10초) · `npm run test:full` 1~620단계
- `npm run test:e2e` 진짜 브라우저로 화면 검사 (약 1분, 처음 한 번 `npm i --no-save playwright@1.63.0 && npx playwright@1.63.0 install chromium`)
- `npm run check` 둘 다. main에 푸시하면 CI가 같은 검사를 돌리고, 통과해야 테스트 APK가 나온다.
- 에이전트 지침은 [CLAUDE.md](CLAUDE.md), 결정 기록은 [docs/decisions.md](docs/decisions.md)

## 파일
- `index.html` 화면 뼈대
- `src/puzzle.js` 도형 변환, 대칭 판정, 문제 자동 생성 (화면과 무관, node에서도 실행 가능)
- `src/game.js` 화면, 드래그·자석 붙이기, 판정, 별점, 힌트, 타이머, 뒤로가기
- `src/sound.js` 효과음 (Web Audio로 합성, 소리 파일 없음)
- `src/ads.js` 보상형 광고 (앱: AdMob, 웹: 시험용 가짜 광고). 광고 ID는 이 파일 맨 위
- `src/style.css` 스타일과 모션
- 개인정보처리방침은 개발자 홈페이지 저장소에 있다: https://dhsayhoho.github.io/decalco/privacy.html
- `android/` 안드로이드 앱 프로젝트 (Capacitor)
- `assets/` 아이콘·시작 화면 원본, 스토어용 이미지와 스크린샷
- `scripts/build-web.js` 앱용(`www/`)·웹용(`dist-web/`) 빌드, 웹 배포
- `web/` 웹 전용 파일 (PWA manifest, 서비스 워커, 설치 버튼, 아이콘)
