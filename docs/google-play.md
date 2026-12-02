# 구글 플레이 출시 안내

이 저장소는 웹 게임을 Capacitor로 감싸 안드로이드 앱으로 만든다.
코드 설정, 아이콘, 시작 화면, 스크린샷, 개인정보처리방침은 이미 준비되어 있다.
아래는 **PC에서 직접 해야 하는 일**이다.

## 0. 한 번만 준비
1. **Node.js 22 이상** 설치: https://nodejs.org (LTS 버전)
2. **Android Studio** 설치: https://developer.android.com/studio
   처음 실행하면 안내에 따라 Android SDK를 설치한다. Java도 같이 들어 있다.
3. **구글 플레이 개발자 계정** 등록: https://play.google.com/console
   등록비 $25(한 번만). 신분증 등으로 본인 확인을 한다. 며칠 걸릴 수 있다.

## 1. PC에서 프로젝트 받기
저장소 폴더에서:

```
git pull origin main
npm install
npm run sync
npm run open
```

- `npm run sync`: 웹 파일(`index.html`, `src/`, `privacy.html`)을 `www/`로 복사하고 안드로이드 프로젝트에 넣는다.
  **게임 코드를 고칠 때마다 다시 실행**한다.
- `npm run open`: Android Studio로 `android/` 프로젝트를 연다.

## 2. 폰이나 에뮬레이터에서 먼저 해 보기
Android Studio 위쪽의 ▶(Run) 버튼을 누른다.
- 실제 폰: 폰에서 개발자 옵션 → USB 디버깅을 켜고 USB로 연결한다.
- 에뮬레이터: Device Manager에서 가상 기기를 하나 만든다.

확인할 것: 소리, 진동, 뒤로가기 버튼(게임 → 타이틀 → 앱 종료), 앱을 껐다 켜도 진행 상황이 남는지.

## 3. 출시용 파일(AAB) 만들기
1. Android Studio 메뉴 **Build → Generate Signed App Bundle or APK** → **Android App Bundle**
2. **Create new...** 로 업로드 키(keystore)를 만든다.
   - 파일은 **저장소 폴더 밖**에 저장한다. (`.jks` 파일은 git에 올라가지 않게 막아 두긴 했다.)
   - 비밀번호와 파일을 안전한 곳에 백업한다. 앞으로 업데이트할 때마다 같은 키로 서명한다.
3. **release** 를 골라 만든다. 결과물: `android/app/release/app-release.aab`

## 4. 개인정보처리방침 주소 만들기 (GitHub Pages)
구글 플레이는 데이터를 수집하지 않는 앱도 개인정보처리방침 주소를 요구한다.
1. GitHub 저장소 → **Settings → Pages**
2. Source: **Deploy from a branch**, Branch: **main**, 폴더: **/(root)** → Save
3. 몇 분 뒤 아래 주소가 열린다.
   - 개인정보처리방침: `https://dhsayhoho.github.io/minigames/privacy.html`
   - 웹에서 게임 해 보기: `https://dhsayhoho.github.io/minigames/`

## 5. Play Console에서 앱 만들기
**앱 만들기**: 앱 이름 `미러 퍼즐`, 기본 언어 한국어, 앱/게임은 **게임**, 무료/유료는 **무료**.

### 앱 콘텐츠 (대시보드의 "앱 설정" 항목)
| 항목 | 답 |
|---|---|
| 개인정보처리방침 | 4번의 privacy.html 주소 |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 광고 | 광고 없음 |
| 콘텐츠 등급 | 설문 작성(카테고리: 게임). 폭력·선정성·도박·사용자 간 소통·구매 모두 "아니요" → 전체이용가 수준 |
| 타겟층 | 앱을 쓰는 주 연령층을 고른다. 13세 미만을 포함하면 가족 정책 심사가 추가된다 |
| 데이터 보안 | **데이터를 수집하거나 공유하지 않음**. (진행 상황은 기기 안에만 저장) |
| 정부·금융·건강 앱 | 해당 없음 |

### 스토어 등록정보
- 앱 이름, 짧은 설명, 자세한 설명: [store-listing.md](store-listing.md)
- 앱 아이콘(512×512): `assets/play-icon-512.png`
- 그래픽 이미지(1024×500): `assets/play-feature-1024x500.png`
- 휴대전화 스크린샷(1080×1920, 2~8장): `assets/store/` 폴더
- 카테고리: 게임 → **퍼즐**

## 6. 테스트 후 출시
- **새로 만든 개인 개발자 계정**은 바로 정식 출시할 수 없다.
  **비공개 테스트에 테스터 12명 이상이 14일 동안 계속 참여**해야 프로덕션(정식 출시) 신청이 열린다.
  (구글이 기준을 바꾸기도 하니 Play Console 대시보드의 안내를 따른다.)
- 순서: **테스트 → 비공개 테스트**에 트랙을 만들고 AAB를 올린다 → 테스터 이메일 목록(구글 그룹이나 이메일)을 넣는다 → 테스터에게 참여 링크를 보낸다 → 14일 뒤 **프로덕션 액세스 신청**.
- 심사는 보통 며칠 걸린다.

## 7. 업데이트할 때
1. 게임 코드를 고친다.
2. `android/app/build.gradle`의 `versionCode`를 1 올리고(`1` → `2`), `versionName`도 바꾼다(`1.0.0` → `1.0.1`).
3. `npm run sync` → Android Studio에서 같은 업로드 키로 AAB를 다시 만든다 → Play Console에 새 버전으로 올린다.

## 참고: 설정해 둔 것
- 앱 ID: `com.dhsayhoho.mirrorpuzzle` (**처음 올린 뒤에는 바꿀 수 없다.** 바꾸려면 첫 업로드 전에 `capacitor.config.json`과 `android/app/build.gradle`을 고친다.)
- Capacitor 8.3.7, targetSdk 36, minSdk 24 (안드로이드 7.0 이상)
- 화면 세로 고정, 진동 권한, 뒤로가기 버튼 처리, 앱을 내렸다 돌아오면 제한 시간이 줄지 않게 보정
- 아이콘과 시작 화면 원본은 `assets/`. 바꾸면 `npm run icons`로 다시 만든다.
