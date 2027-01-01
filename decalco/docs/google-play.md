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
저장소 폴더(`minigames`)에서 최신 내용을 받고, 게임 폴더(`decalco`)로 들어가서:

```
git pull origin main
cd decalco
npm install
npm run sync
npm run open
```

- `npm run sync`: 웹 파일(`index.html`, `src/`)을 `www/`로 복사하고 안드로이드 프로젝트에 넣는다.
  **게임 코드를 고칠 때마다 다시 실행**한다.
- `npm run open`: Android Studio로 `android/` 프로젝트를 연다.

## 2. 폰이나 에뮬레이터에서 먼저 해 보기
Android Studio 위쪽의 ▶(Run) 버튼을 누른다.
- 실제 폰: 폰에서 개발자 옵션 → USB 디버깅을 켜고 USB로 연결한다.
- 에뮬레이터: Device Manager에서 가상 기기를 하나 만든다.

확인할 것: 소리, 진동, 뒤로가기 버튼(게임 → 타이틀 → 앱 종료), 앱을 껐다 켜도 진행 상황이 남는지.

## 3. 출시용 파일(AAB) 만들기
### 방법 A (기본): GitHub Actions — PC 필요 없음
- 저장소 **Settings → Secrets and variables → Actions** 에 업로드 키 두 개가 들어 있다.
  - `UPLOAD_KEYSTORE_B64`: 업로드 키(.jks)를 base64로 바꾼 글자
  - `UPLOAD_KEYSTORE_PASSWORD`: 키 비밀번호 (별칭은 `upload`, 키 비밀번호와 저장소 비밀번호가 같다)
- **출시 빌드** (둘 중 하나) → 검사 → 업로드 키로 서명한 AAB가 **비공개 초안 릴리스 `decalco-vX.Y.Z`** 에 올라간다(저장소 주인만 보임).
  - **버튼 (폰에서도 됨)**: GitHub 저장소 **Actions** 탭 → 왼쪽 "데칼코: 검사 + 테스트 APK + 플레이 AAB" → **Run workflow** → 브랜치 `main`, **출시 버전**에 `1.0.1` → **Run workflow**. 태그 `decalco-v1.0.1`은 워크플로가 만든다.
  - **태그 푸시 (PC)**: `git tag decalco-v1.0.1 && git push origin decalco-v1.0.1`
  - 이미 있는 버전 번호로 돌리면 멈춘다.
  - 버전 이름 = 태그 숫자(`1.0.1`), versionCode = 주×10000 + 부×100 + 수(`10001`). 버전을 올리면 번호도 늘 커진다.
  - 같은 버전을 다시 올릴 수는 없다(플레이가 거부). 고쳐서 다시 낼 땐 다음 번호(`1.0.2`) 태그를 붙인다.
  - 릴리스 설명에 이 AAB가 **테스트 광고인지 실제 광고인지** 적힌다. 올리기 전에 확인한다.
  - 2026-12-21 이전엔 main 푸시마다 AAB를 만들었다(versionCode 27~32 사용, 초안 `play-aab`). 지금은 태그로만 만든다.
- main 푸시는 테스트 APK(늘 테스트 광고)만 만든다. 워크플로 파일 이름은 바꾸지 않는다(실행 번호가 처음부터 다시 센다).
- 업로드 키(.jks)와 비밀번호는 저장소 밖 안전한 곳에 백업한다. 잃어버리면 Play Console에서 업로드 키 재설정을 신청한다(플레이 앱 서명 사용 시).
- 2026-12-14 만든 업로드 키 SHA-256: `8E:3B:20:36:71:47:A2:27:A7:26:7F:DD:A9:36:98:FE:9A:11:44:F5:C3:49:0E:9B:F1:03:82:53:4F:C8:25:29`

### 방법 B: PC의 Android Studio
1. Android Studio 메뉴 **Build → Generate Signed App Bundle or APK** → **Android App Bundle**
2. **Create new...** 로 업로드 키(keystore)를 만든다.
   - 파일은 **저장소 폴더 밖**에 저장한다. (`.jks` 파일은 git에 올라가지 않게 막아 두긴 했다.)
   - 비밀번호와 파일을 안전한 곳에 백업한다. 앞으로 업데이트할 때마다 같은 키로 서명한다.
3. **release** 를 골라 만든다. 결과물: `android/app/release/app-release.aab`

## 4. 개인정보처리방침 주소
구글 플레이는 개인정보처리방침을 웹 주소로 요구한다. 개발자 홈페이지 저장소(`dhsayhoho.github.io`)에 올려 두었다.
- 개인정보처리방침: `https://dhsayhoho.github.io/decalco/privacy.html`
- 웹사이트(스토어 등록정보의 "웹사이트" 칸): `https://dhsayhoho.github.io`
- 내용을 고칠 때는 `dhsayhoho.github.io` 저장소의 `decalco/privacy.html`을 고친다. minigames 저장소에는 복사본을 두지 않는다.

## 5. Play Console에서 앱 만들기
**앱 만들기**: 앱 이름 `데칼코 - 두뇌 미러 퍼즐`, 기본 언어 한국어, 앱/게임은 **게임**, 무료/유료는 **무료**.

### 앱 콘텐츠 (대시보드의 "앱 설정" 항목)
| 항목 | 답 |
|---|---|
| 개인정보처리방침 | `https://dhsayhoho.github.io/decalco/privacy.html` |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 광고 | **예, 광고가 있음** (보상형 광고) |
| 콘텐츠 등급 | 설문 작성(카테고리: 게임). 폭력·선정성·도박·사용자 간 소통·구매 모두 "아니요" → 전체이용가 수준 |
| 타겟층 | **13세 이상**만 고른다. 13세 미만을 넣으면 광고 규정(가족 정책)이 훨씬 까다로워진다 |
| 광고 ID | **예, 사용함** → 용도: 광고 또는 마케팅 |
| 데이터 보안 | 아래 "데이터 보안 답변" 참고 |
| 정부·금융·건강 앱 | 해당 없음 |

### 데이터 보안 답변 (AdMob, Firebase 애널리틱스 때문에 필요)
AdMob(광고)과 Firebase 애널리틱스(플레이 통계: 단계 시작·클리어·별·시간 초과·중간에 나감·따라하기 진행·힌트·광고 제안/거절/보상)가 수집하는 것은 앱이 수집하는 것으로 신고해야 한다.
Firebase 기준: https://firebase.google.com/docs/android/play-data-disclosure
일반적으로 아래처럼 답한다. 정확한 기준은 구글의 안내 https://developers.google.com/admob/android/privacy/play-data-disclosure 를 보고 확인한다.

- 사용자 데이터를 수집하거나 공유하나요? → **예**
- 전송 중 데이터가 암호화되나요? → **예**
- 사용자가 데이터 삭제를 요청할 수 있나요? → 개발자가 저장하는 데이터가 없으므로 안내 문구를 보고 고른다
- 수집하는 데이터 유형 (AdMob 몫은 "공유함", 용도: 광고 또는 마케팅, 분석, 사기 예방·보안. Firebase 애널리틱스 몫은 "수집함", 용도: **분석**)
  - **위치** → 대략적인 위치
  - **앱 활동** → 앱 상호작용 (AdMob + 플레이 통계)
  - **앱 정보 및 성능** → 비정상 종료 로그, 진단
  - **기기 또는 기타 ID** → 기기 또는 기타 ID (광고 ID + Firebase 앱 인스턴스 ID)

### 스토어 등록정보
- 앱 이름, 짧은 설명, 자세한 설명: [store-listing.md](store-listing.md)
- 앱 아이콘(512×512): `assets/play-icon-512.png`
- 그래픽 이미지(1024×500): `assets/play-feature-1024x500.png`
- 휴대전화 스크린샷(1080×1920, 2~8장): `assets/store/` 폴더 (화면이 바뀌면 `node scripts/store-shots.js`로 다시 찍는다)
- 카테고리: 게임 → **퍼즐**
- 스토어 연락처 이메일(공개): `funny.minigames.app@gmail.com` (게임 문의 전용. 개발자 계정 인증 정보와는 별개라 바꿔도 재인증 없음)
- 웹사이트: `https://dhsayhoho.github.io/`

## 6. 테스트 후 출시
- **새로 만든 개인 개발자 계정**은 바로 정식 출시할 수 없다.
  **비공개 테스트에 테스터 12명 이상이 14일 동안 계속 참여**해야 프로덕션(정식 출시) 신청이 열린다.
  (구글이 기준을 바꾸기도 하니 Play Console 대시보드의 안내를 따른다.)
- 순서: **테스트 → 비공개 테스트**에 트랙을 만들고 AAB를 올린다 → 테스터 이메일 목록(구글 그룹이나 이메일)을 넣는다 → 테스터에게 참여 링크를 보낸다 → 14일 뒤 **프로덕션 액세스 신청**.
- 심사는 보통 며칠 걸린다.

## 7. 광고 (AdMob) 켜기
**언제:** 비공개 테스트 동안은 테스트 광고 그대로. **프로덕션 신청 직전**에 실제 ID로 바꾼 AAB를 올린다.

**2026-12-31: 1~3번 완료(실제 ID를 코드에 넣음).** 이 뒤에 만든 플레이용 AAB부터 실제 광고가 나온다. 테스트 APK와 이미 올린 v32는 구글 테스트 광고라 마음껏 눌러 봐도 된다.
**실제 광고 ID를 넣은 뒤에는 내 광고를 절대 직접 누르지 않는다.** (계정이 정지될 수 있다)

1. https://admob.google.com 에서 계정을 만들고 **앱 추가** → 안드로이드 → (스토어에 올린 뒤라면) 앱 검색, 아직이면 "아니요"로 추가.
2. 앱 ID(`ca-app-pub-숫자~숫자`)를 `android/app/build.gradle` 맨 위 `ADMOB_APP_ID_REAL`에 넣는다.
3. **광고 단위 → 보상형** 을 하나 만들고, 광고 단위 ID(`ca-app-pub-숫자/숫자`)를 `src/ads.js` 맨 위 `REAL_REWARDED_AD_ID`에 넣는다.
   - 둘은 같이 넣어야 한다(하나만 넣으면 `npm test`가 실패한다).
   - 넣어도 **테스트 APK(main 푸시)는 늘 테스트 광고**다. 실제 광고는 출시 태그로 만든 플레이용 AAB에서만 나온다(`Capacitor.DEBUG`로 구분, `test/release.test.js`가 검사).
4. **app-ads.txt**: AdMob이 알려 주는 한 줄을 개발자 웹사이트 **최상위 주소**에 올려야 수익이 제대로 들어온다.
   - **완료**: `dhsayhoho.github.io` 저장소에 올려 두었다 → `https://dhsayhoho.github.io/app-ads.txt`
   - 개발자 계정 하나에 파일 하나라서 앞으로 낼 다른 게임도 같이 쓴다.
   - Play Console 스토어 등록정보의 **웹사이트**에 `https://dhsayhoho.github.io` 를 적는다.
5. AdMob에서 **개인정보 및 메시지 → 유럽 규정(GDPR) 메시지**를 만들어 앱에 연결하고 **게시**한다.
   - 앱은 켤 때마다 동의 상태를 확인하고, 필요한 지역(유럽 등)에서는 이 메시지를 팝업으로 띄운다. 한국 사용자에게는 뜨지 않는다.
   - 동의를 바꿀 수 있는 **"개인정보 옵션 (광고)"** 버튼이 필요한 지역에서만 타이틀 화면에 나타난다.
   - 한국에서 팝업을 시험해 보려면 `src/ads.js`의 `DEBUG_CONSENT_AS_EEA`를 `true`로 하고 `TEST_DEVICE_IDS`에 내 폰 ID를 넣는다(방법은 파일 주석). **출시 전엔 다시 `false`.**
6. 지급 정보(주소, 세금 정보)를 입력한다. 수익이 일정 금액을 넘으면 지급된다.

광고가 나오는 곳: **보상형 광고 하나뿐**이다. 힌트가 0개일 때 힌트 버튼 → "광고 보고 힌트 받기" → 끝까지 보면 힌트 1개를 받아 바로 쓴다. 억지로 뜨는 광고(전면·배너)는 없다.

앱에 넣어 둔 광고 설정 (13세 이상 대상): 아동 대상 표시 끔, 유럽 미성년자 표시 끔, 광고 내용 등급 상한 **PG(보호자 지도)**.

## 8. 업데이트할 때
1. 게임을 고치고 `npm run check` 통과 → main에 푸시 (테스트 APK로 폰에서 확인).
2. 출시할 때 Actions → Run workflow → 출시 버전 `1.0.2` (또는 태그 `decalco-v1.0.2` 푸시)
3. 초안 릴리스 `decalco-v1.0.2`의 AAB를 Play Console에 새 버전으로 올린다. 프로덕션은 **단계적 출시**(예: 20% → 이상 없으면 100%)로 낸다. 플레이에는 되돌리기가 없어서, 문제가 생기면 출시를 멈추고 다음 번호로 고친 버전을 낸다.
4. 웹 버전은 `npm run release:web` → 홈페이지 저장소 푸시 (게임을 바꿀 때마다).

## 참고: 설정해 둔 것
- 앱 ID: `com.dhsayhoho.decalco` (**처음 올린 뒤에는 바꿀 수 없다.** 바꾸려면 첫 업로드 전에 `capacitor.config.json`과 `android/app/build.gradle`을 고친다.)
- Capacitor 8.6.3, targetSdk 36, minSdk 24 (안드로이드 7.0 이상)
- 화면 세로 고정, 진동 권한, 뒤로가기 버튼 처리, 앱을 내렸다 돌아오면 제한 시간이 줄지 않게 보정
- AdMob 플러그인 `@capacitor-community/admob` 8.5.1 (보상형 광고만 사용)
- 아이콘과 시작 화면 원본은 `assets/`. 바꾸면 `npm run icons`로 다시 만든다.
