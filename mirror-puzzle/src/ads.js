// 보상형 광고. 앱(안드로이드)에서는 AdMob, 웹에서는 시험용 가짜 광고 화면.
// 사용: Ads.showRewarded().then((earned) => { if (earned) 보상 주기 })
(function (root) {
  'use strict';

  // ===== 출시 전에 바꿀 곳 =====
  // 지금 값은 구글이 공개한 "테스트용" 보상형 광고 단위 ID다. 실제 수익이 나지 않고 계정 정지 위험도 없다.
  // AdMob에서 보상형 광고 단위를 만든 뒤 그 ID(ca-app-pub-.../...)로 바꾸고 TESTING 을 false 로 바꾼다.
  // 앱 ID는 android/app/src/main/res/values/strings.xml 의 admob_app_id 에서 따로 바꾼다.
  const REWARDED_AD_ID = 'ca-app-pub-3940256099942544/5224354917';
  const TESTING = true;
  // 동의 팝업을 한국에서 시험해 보려면: true 로 바꾸고 TEST_DEVICE_IDS 에 내 폰의 테스트 기기 ID를 넣는다.
  // (ID는 앱을 처음 실행하면 Android Studio Logcat에 "Use new ConsentDebugSettings.Builder().addTestDeviceHashedId(...)" 로 나온다)
  // 그러면 유럽 사용자인 것처럼 동의 팝업이 뜬다. 출시 전에는 반드시 false.
  const DEBUG_CONSENT_AS_EEA = false;
  const TEST_DEVICE_IDS = [];
  // ============================

  const cap = root.Capacitor;
  const AdMob = cap && cap.Plugins && cap.Plugins.AdMob;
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

  async function showRewarded() {
    if (showing) return false;
    showing = true;
    try {
      if (!isNative) return fakeAds ? await showFake() : null;
      if (!loaded) await preload();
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
  };
})(window);
