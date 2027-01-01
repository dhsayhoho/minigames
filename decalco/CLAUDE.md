# 데칼코 - 두뇌 미러 퍼즐 — 에이전트 지침

조각 2~4개 중 2개를 맞붙여 선대칭 모양을 만드는 퍼즐. 영어 Decalco, 앱 ID `com.dhsayhoho.decalco`.
상위 지침(작업 순서, 절대 규칙)은 [../CLAUDE.md](../CLAUDE.md). 정한 것과 이유는 [docs/decisions.md](docs/decisions.md).

## 코드 지도
| 파일 | 내용 |
|---|---|
| `src/puzzle.js` | 퍼즐 생성·판정. 화면과 무관, node에서 바로 require. `puzzleFor(level)`, `practicePuzzle(ch)`, `levelConfig(level)` |
| `src/game.js` | 화면·조작(터치/마우스/키보드)·판정·별·힌트·타이머·튜토리얼·연습·뒤로가기 |
| `src/ads.js` | 보상형 광고 (앱: AdMob, 웹: 없음, `?testads`: 가짜). 테스트 빌드(debug)는 늘 테스트 광고, 실제 광고는 `REAL_REWARDED_AD_ID`가 있을 때 release 빌드에서만 |
| `src/analytics.js` | 플레이 통계 (앱만, Firebase 애널리틱스: level_start/level_clear/level_timeup/level_leave/tutorial_step/hint_use/ad_offer/ad_decline/ad_reward). 웹은 안 보냄. 연습은 안 보냄 |
| `src/sound.js` | 효과음 (Web Audio 합성, 파일 없음) |
| `web/` | 웹 전용: manifest, 서비스 워커(`sw.js`), 설치 버튼(`pwa.js`), 아이콘 |
| `scripts/build-web.js` | 앱용 `www/` / 웹용 `dist-web/` 빌드 |
| `scripts/store-shots.js` | 스토어 스크린샷 7장(1080×1920)을 `assets/store/`에 다시 찍는다 (e2e 도우미를 빌려 씀) |
| `scripts/dedup-levels.js` | 다른 챕터와 완성 모양이 겹치는 단계를 찾아 `SEED_SHIFT` 표를 만든다 (출시 뒤엔 안 돌림) |
| `test/puzzle.test.js` | 퍼즐 규칙 검사 (`npm test`) |
| `test/release.test.js` | 출시 설정 검사: 빌드 종류별 광고 ID, 실제 ID는 앱 ID와 광고 단위 ID를 같이, 버전은 태그에서 |
| `test/e2e/run.js` | 화면 검사 (`npm run test:e2e`). 게임 상태는 `?e2e`로 여는 `window.__decalco`로 읽는다 |

## 지켜야 할 게임 규칙 (테스트가 검사함 — 바꾸면 테스트와 decisions.md도 같이)
- 한 단계 = 한 문제. 같은 단계는 언제 열어도 같은 문제. "새 문제" 버튼 없음.
- 같은 챕터(무한은 20단계 묶음) 안에서 완성 모양(회전·뒤집기 포함)이 겹치지 않는다. 다른 챕터끼리도 1~1000단계는 겹치지 않는다(`SEED_SHIFT` 표, `scripts/dedup-levels.js`로 만듦).
- **문제 지문**(`FINGERPRINT` in test): 1~200/1~620단계 문제 전체의 지문. 문제가 하나라도 바뀌면 검사가 실패한다. 출시 뒤엔 일부러 바꾸지 않는다.
- 조각 수: 챕터마다 1~6단계 2개(정답만) → 7~13단계 3개 → 14~20단계 4개. 보스는 4개. 정답 조합은 하나뿐.
- 챕터 기술: 1 그대로 붙이기, 2 +회전, 3 +뒤집기, 4 +대각선, 5 전부+제한 시간.
- 무한 모드(101~): 20단계 묶음마다 테마가 돈다(`THEMES`: 회전 → 뒤집기 → 대각선 → 스피드 45초 → 휴식 → 마스터 60초). 묶음 안은 1~5단계 3조각, 나머지 4조각, 20번째는 보스(힌트 불가). 모양은 한 바퀴(120단계)마다 +2칸, 581단계부터 22~26칸으로 고정. 묶음 첫 단계에서 테마를 토스트로 알려 준다.
- 진행은 "이어서 하기"로만. 이전 단계 선택 불가(`?unlock`은 시험용).
- "게임 방법 보기" = 5개 챕터 고정 연습 문제(진행과 상관없이 모두, 안 간 챕터는 "미리 보기"). 진행·별·힌트에 영향 없음.
- 힌트는 단계형(`HINT_COST`): 같은 문제에서 누를 때마다 가짜 치우기(1, 가짜가 남아 있는 동안 하나씩) → 대칭축(1) → 방향(2, 이미 맞으면 건너뜀) → 자리(3). 축·자리는 그 챕터에서 배운 축(`cfg.axes`)으로 먼저 보여 준다. 처음 2개, 별 3개면 +1(최대 9). 모자라면 앱은 그 힌트 개수만큼 광고를 보여 주고(가진 힌트와 상관없이 2개짜리면 2편, 1편당 +1, 다음 편은 "다음 광고 보기"를 눌러야 시작, 다 보면 바로 적용), 웹은 3개 미만일 때 10분마다 +1(`FREE_HINT_MIN`). 보스·연습에선 못 씀. 방향 힌트를 쓴 뒤 짝을 돌려 버리면 힌트 버튼이 공짜로 다시 맞춰 주고, '처음대로'도 그 방향을 유지한다.

## 조심할 점
- 저장 키는 `mirror.*` (옛 이름 그대로). **이름을 바꾸면 사용자 진행이 사라진다.**
- 퍼즐 생성 방식이나 `SEED_SHIFT`를 바꾸면 문제가 바뀐다(지문 검사가 실패함). 그럴 땐 `game.js`의 저장 키 `shapes.vN` 숫자를 올리고(지금 v5), 사용자에게 "이미 깬 단계도 문제가 바뀐다"고 알린다.
- 연습 문제(`PRACTICE` in puzzle.js)는 생성기로 고른 고정 데이터. 생성기를 바꿔도 그대로 둔다.
- 웹 빌드의 캐시 이름은 `decalco-`로 시작. `/mirror-puzzle/`(옛 주소)는 홈페이지 저장소에서 새 주소로 보내는 용도로만 남아 있다.
- `android/app/google-services.json`은 Firebase 연결 파일(프로젝트 `minigames`). 비밀 키가 아니라 저장소에 둔다. 통계에 보내는 항목을 바꾸면 개인정보처리방침과 `docs/google-play.md` 데이터 보안 답변도 고친다.
- 버전은 `build.gradle`에 적지 않는다. 출시는 태그 `decalco-vX.Y.Z` → AAB(versionCode X*10000+Y*100+Z). 자세한 건 `docs/google-play.md` 3·8절.
- 화면을 바꿀 때 e2e가 쓰는 id(`btn-start`, `btn-check`, `btn-hint`, `btn-next`, `btn-howto`, `howto-list`, `intro`, `overlay`, `adoffer` 등)를 지우거나 바꾸면 `test/e2e/run.js`도 고친다.
