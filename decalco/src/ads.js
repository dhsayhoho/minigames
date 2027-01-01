// 보상형 광고. 앱(안드로이드)에서는 AdMob, 웹에서는 시험용 가짜 광고 화면.
// 사용: Ads.showRewarded().then((earned) => { if (earned) 보상 주기 })
(function (root) {
  'use strict';

  // ===== 출시 전에 바꿀 곳 =====
  // REAL_REWARDED_AD_ID: AdMob에서 만든 내 보상형 광고 단위 ID(ca-app-pub-.../...). 비어 있으면 늘 테스트 광고.
  // 앱 ID는 android/app/build.gradle 의 ADMOB_APP_ID_REAL 에 따로 넣는다.
  // 테스트 빌드(debug APK, 폰 설치용)는 실제 ID를 넣어도 늘 테스트 광고가 나온다 → 내 광고를 눌러 계정이 정지될 일이 없다.
  // 실제 광고는 플레이용(release) 빌드에서만 나온다. 구분은 Capacitor 가 알려 주는 Capacitor.DEBUG(디버그 빌드면 true)로 한다.
  const TEST_REWARDED_AD_ID = 'ca-app-pub-3940256099942544/5224354917'; // 구글 공식 테스트 ID
  const REAL_REWARDED_AD_ID = 'ca-app-pub-8994981421049988/3307182279';
  // 동의 팝업을 한국에서 시험해 보려면: true 로 바꾸고 TEST_DEVICE_IDS 에 내 폰의 테스트 기기 ID를 넣는다.
  // (ID는 앱을 처음 실행하면 Android Studio Logcat에 "Use new ConsentDebugSettings.Builder().addTestDeviceHashedId(...)" 로 나온다)
  // 그러면 유럽 사용자인 것처럼 동의 팝업이 뜬다. 출시 전에는 반드시 false.
  const DEBUG_CONSENT_AS_EEA = false;
  const TEST_DEVICE_IDS = [];
  // ============================

  const cap = root.Capacitor;
  const AdMob = cap && cap.Plugins && cap.Plugins.AdMob;
  const TESTING = !REAL_REWARDED_AD_ID || !cap || cap.DEBUG !== false;
  const REWARDED_AD_ID = TESTING ? TEST_REWARDED_AD_ID : REAL_REWARDED_AD_ID;
  const isNative = !!(AdMob && cap.isNativePlatform && cap.isNativePlatform());
  // 웹은 광고 없음. 주소 끝에 ?testads 를 붙이면 시험용 가짜 광고로 흐름만 확인할 수 있다
  const fakeAds = !isNative && /[?&]testads\b/.test(root.location ? root.location.search : '');

  let ready = null;      // 초기화 (동의 확인 포함) 약속
  let loaded = false;    // 광고 하나가 미리 받아져 있는지
  let loading = null;
  let showing = false;
  let privacyRequired = false; // 사용자가 동의를 바꿀 수 있는 '개인정보 옵션' 버튼이 필요한지

  const remove = (h) => Promise.resolve(h).then((x) => x && x.remove && x.remove()).catch(() => {});

  function init() {
    if (ready) return ready;
    ready = (async () => {
      // 13세 이상 대상 앱: 아동 대상 표시는 끄고, 광고 내용 등급은 '보호자 지도(PG)'까지만
      await AdMob.initialize({
        initializeForTesting: TESTING || TEST_DEVICE_IDS.length > 0,
        testingDevices: TEST_DEVICE_IDS,
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
        maxAdContentRating: 'ParentalGuidance',
      });
      // 앱을 켤 때마다 동의 상태를 확인하고, 유럽 등 동의가 필요한 지역이면 구글 동의 팝업을 띄운다
      try {
        const opts = DEBUG_CONSENT_AS_EEA ? { debugGeography: 1, testDeviceIdentifiers: TEST_DEVICE_IDS } : {};
        let info = await AdMob.requestConsentInfo(opts);
        if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
        privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
        document.dispatchEvent(new Event('ads-privacy'));
        return info.canRequestAds !== false;
      } catch (e) {
        return true;
      }
    })().catch(() => false);
    return ready;
  }

  function preload() {
    if (!isNative || loaded) return Promise.resolve(loaded);
    if (loading) return loading;
    loading = init()
      .then((ok) => ok && AdMob.prepareRewardVideoAd({ adId: REWARDED_AD_ID, isTesting: TESTING }))
      .then((r) => { loaded = !!r; return loaded; })
      .catch(() => { loaded = false; return false; })
      .finally(() => { loading = null; });
    return loading;
  }

  function showNative() {
    return new Promise((resolve) => {
      let earned = false, finished = false;
      const handles = [];
      const done = () => {
        if (finished) return;
        finished = true;
        handles.forEach(remove);
        loaded = false;
        setTimeout(preload, 1000); // 다음 광고를 미리 받아 둔다
        resolve(earned);
      };
      handles.push(AdMob.addListener('onRewardedVideoAdReward', () => { earned = true; }));
      handles.push(AdMob.addListener('onRewardedVideoAdDismissed', done));
      handles.push(AdMob.addListener('onRewardedVideoAdFailedToShow', done));
      AdMob.showRewardVideoAd()
        .then(() => { earned = true; })
        .catch(done);
    });
  }

  // 웹: 진짜 광고 대신 몇 초짜리 시험 화면
  function showFake() {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.className = 'fake-ad';
      box.innerHTML = '<div class="fake-ad-card"><p class="fake-ad-tag">테스트 광고 (웹 미리보기)</p>' +
        '<p class="fake-ad-body">앱에서는 이 자리에 실제 광고가 나와요</p>' +
        '<p class="fake-ad-count"></p><button class="primary">보상 받기</button>' +
        '<button class="ghost">닫기 (보상 없음)</button></div>';
      document.body.appendChild(box);
      const [ok, close] = box.querySelectorAll('button');
      const count = box.querySelector('.fake-ad-count');
      let left = 3;
      ok.disabled = true;
      const tick = () => {
        if (left > 0) { count.textContent = left + '초'; left--; setTimeout(tick, 1000); }
        else { count.textContent = ''; ok.disabled = false; }
      };
      tick();
      const end = (v) => { box.remove(); resolve(v); };
      ok.onclick = () => end(true);
      close.onclick = () => end(false);
    });
  }

  // still(): 아직 광고를 보여 줘도 되는지. 광고를 받는 동안 사용자가 떠났으면 띄우지 않고 undefined
  async function showRewarded(still) {
    if (showing) return false;
    showing = true;
    try {
      if (!isNative) return fakeAds ? await showFake() : null;
      if (!loaded) await preload();
      if (still && !still()) return undefined;
      if (!loaded) return null; // 광고를 못 받음 (오프라인 등)
      return await showNative();
    } finally {
      showing = false;
    }
  }

  // 동의를 다시 고를 수 있는 구글 '개인정보 옵션' 창 (타이틀 화면 버튼에서 연다)
  async function showPrivacyOptions() {
    if (!isNative) return;
    try {
      await AdMob.showPrivacyOptionsForm();
      const info = await AdMob.requestConsentInfo();
      privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
      document.dispatchEvent(new Event('ads-privacy'));
    } catch (e) { /* 무시 */ }
  }

  // 앱을 켜자마자 동의 확인(필요하면 팝업) → 광고 하나 미리 받아 두기
  if (isNative) setTimeout(preload, 800);

  root.Ads = {
    showRewarded, preload, showPrivacyOptions,
    isNative: () => isNative,
    available: () => isNative || fakeAds,
    privacyOptionsRequired: () => privacyRequired,
    testing: () => TESTING, // 검사용: 지금 테스트 광고인지
  };
})(window);
