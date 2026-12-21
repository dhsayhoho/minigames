# minigames — 에이전트 지침

모바일 미니 게임 모음. 게임 하나 = 폴더 하나 = 독립된 앱(웹 + 안드로이드). 지금은 `decalco/`(데칼코 - 두뇌 미러 퍼즐) 하나.
사용자와는 한국어로, 쉬운 말로 소통한다. 게임별 규칙은 그 폴더의 `CLAUDE.md`를 먼저 읽는다.

## 저장소 지도
- `decalco/` 게임 (코드 `src/`, 웹 전용 `web/`, 안드로이드 `android/`, 검사 `test/`, 문서 `docs/`)
- `.github/workflows/android-apk.yml` main 푸시 → 검사 → 통과하면 테스트 APK(늘 테스트 광고)를 Releases `test-build`에 올림. 출시는 Actions의 Run workflow에 "출시 버전" X.Y.Z 입력(태그는 워크플로가 만듦) 또는 태그 `decalco-vX.Y.Z` 푸시 → 검사 → 업로드 키로 서명한 플레이용 AAB를 비공개 초안 릴리스 `decalco-vX.Y.Z`에 올림. 클라우드 세션은 태그를 푸시할 수 없어 Run workflow를 쓴다. 파일 이름은 바꾸지 않는다
- `app-ads.txt` AdMob 인증 원본 (실제로 쓰이는 곳은 홈페이지 저장소)
- 옆 저장소 **`dhsayhoho.github.io`**: 웹 버전(`/decalco/`), 개인정보처리방침(`/decalco/privacy.html`), `app-ads.txt`, 홈페이지. 게임 웹 파일은 거기서 직접 고치지 않고 `npm run release:web`으로 만든다.

## 작업 순서 (두 곳에서 작업한다: 사용자의 PC와 모바일 앱 세션)
1. 시작 전과 푸시 전에 `git fetch origin main`으로 다른 곳에서 올린 커밋이 있는지 본다. 있으면 그 위에 얹는다.
2. **강제 푸시 금지.** 같은 부분을 양쪽에서 고쳐 충돌하면 임의로 고르지 말고 사용자에게 묻는다.
3. 게임 폴더에서 `npm run check` (= `npm test` + `npm run test:e2e`)가 통과해야 완료다.
4. 게임을 바꿨으면: main에 푸시(APK 자동) → `npm run release:web` → 홈페이지 저장소 커밋·푸시. 플레이에 낼 때만 출시 빌드를 돌린다(사용자가 원할 때).
5. 커밋 메시지는 영어, 무엇을 왜 바꿨는지. 사용자에게 보고는 한국어로.

## 명령어 (게임 폴더 `decalco/`에서)
| 명령 | 하는 일 |
|---|---|
| `npm test` | 퍼즐 규칙 검사 1~200단계 (약 10초, 추가 설치 없음) |
| `npm run test:full` | 같은 검사 1~620단계 |
| `npm run test:e2e` | 진짜 브라우저로 화면 검사 (약 1분). 처음 한 번: `npm i --no-save playwright@1.63.0 && npx playwright@1.63.0 install chromium` (클라우드 세션엔 이미 있음) |
| `npm run check` | 둘 다 |
| `npm run release:web` | 검사 → 웹 빌드 → 홈페이지 저장소 `decalco/`에 복사 |
| `npm run sync` / `npm run open` | 안드로이드 프로젝트에 반영 / Android Studio 열기 |

웹 배포는 `release:web` 하나뿐이다 (검사 없는 배포 명령은 없앴다).

## 자동으로 막는 장치
- **Claude Stop 훅** (`.claude/settings.json` → `.claude/hooks/stop-check.js`): 게임 폴더가 바뀐 채로 작업을 끝내려 하면 `npm test`. 실패하면 끝내지 못한다. 규칙을 일부러 바꾼 거면 테스트와 decisions.md를 같이 고친다.
- **푸시 전 검사** (`.githooks/pre-push`): 게임 폴더에서 `npm install` 하면 `core.hooksPath`가 자동으로 잡힌다. 실패하면 푸시가 멈춘다. `--no-verify`는 사용자가 원할 때만.
- **CI**: 검사를 통과해야 테스트 APK가 나온다.

## 절대 규칙
- **웹 버전에는 광고가 없다.** 광고는 앱(AdMob 보상형, 힌트 받기)에만.
- 스토어·화면 문구에 **"IQ가 오른다" 같은 효능 주장 금지** (근거 없음, 정책·표시광고법 위반 소지).
- **업로드 키(.jks)·비밀번호·토큰은 절대 커밋하지 않는다.** `decalco/android/app/test-debug.keystore`만 예외(테스트 전용, 지우면 폰 업데이트 설치가 깨진다).
- 광고·권한·수집 데이터가 바뀌면 개인정보처리방침(홈페이지 저장소)과 `decalco/docs/google-play.md`의 데이터 보안 답변도 고친다.
- 실제 AdMob ID는 `android/app/build.gradle`의 `ADMOB_APP_ID_REAL`과 `src/ads.js`의 `REAL_REWARDED_AD_ID`에 같이 넣는다. 테스트 APK는 그래도 늘 테스트 광고(`test/release.test.js`가 검사). `DEBUG_CONSENT_AS_EEA`는 false.
- 앱 ID `com.dhsayhoho.decalco`는 구글 플레이에 처음 올린 뒤에는 바꿀 수 없다.

## 문서
- 결정과 이유: `decalco/docs/decisions.md` (새로 정한 것은 여기 한 줄 추가)
- 기획: `decalco/docs/concept.md` · 출시 절차: `decalco/docs/google-play.md` · 스토어 문구: `decalco/docs/store-listing.md`
- 저작권: `LICENSE` (All rights reserved)
