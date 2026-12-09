# minigames

모바일 미니 게임 모음. 게임 하나가 폴더 하나이고, 각 폴더가 독립된 앱(코드, 안드로이드 프로젝트, 스토어 자료)이다.

AI 에이전트(Claude Code 등)로 작업할 때의 지침은 [CLAUDE.md](CLAUDE.md)에 있다.

## 게임

| 게임 | 소개 | 상태 |
|---|---|---|
| [데칼코 - 두뇌 미러 퍼즐](decalco/) | 두 조각을 맞붙여 대칭 모양을 만드는 두뇌 퍼즐 | [웹 공개](https://dhsayhoho.github.io/decalco/) · 구글 플레이 출시 준비 중 |

## 새 게임을 추가할 때
- 최상위에 게임 폴더를 하나 만든다 (예: `color-sort/`). 영어 소문자와 하이픈으로.
- 앱으로 낼 게임이면 그 폴더 안에 `package.json`, `capacitor.config.json`, `android/`를 따로 둔다.
- 게임 폴더마다 `CLAUDE.md`(게임 규칙), `docs/decisions.md`, `npm test`를 둔다. 앱 ID는 게임마다 다르게 (예: `com.dhsayhoho.colorsort`).
- 이 표에 한 줄 추가한다.

## 최상위 파일
- `app-ads.txt` AdMob 인증 파일 원본. 개발자 계정 하나에 하나라서 모든 게임이 같이 쓴다. 실제로 AdMob이 읽는 곳은 `https://dhsayhoho.github.io/app-ads.txt` (별도 저장소 `dhsayhoho.github.io`)다.

## 자동 빌드
- `.github/workflows/android-apk.yml` 데칼코 검사(`npm test`, `test:e2e`) → 통과하면 테스트 APK (Releases의 `test-build`). 게임이 늘면 게임마다 이런 파일을 하나씩 둔다.

## 웹에 공개되는 것
게임 코드 저장소(이 저장소)는 웹 페이지로 공개하지 않는다. 스토어에 필요한 웹 주소는 모두 개발자 홈페이지 저장소 `dhsayhoho.github.io`에 둔다.
- 홈페이지: https://dhsayhoho.github.io
- 게임별 개인정보처리방침: `https://dhsayhoho.github.io/<게임>/privacy.html`
- 게임별 웹 버전: `https://dhsayhoho.github.io/<게임>/` (게임 폴더에서 `npm run release:web`으로 검사 후 복사)

## 저작권
© 2026 dhsayhoho. All rights reserved. 저장소가 공개되어 있어도 이용 허락은 아니다. 자세한 내용은 [LICENSE](LICENSE).
