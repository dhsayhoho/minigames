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
  // ============================

  const cap = root.Capacitor;
  const AdMob = cap && cap.Plugins && cap.Plugins.AdMob;
  const isNative = !!(AdMob && cap.isNativePlatform && cap.isNativePlatform());

  let ready = null;      // 초기화 (동의 확인 포함) 약속
  let loaded = false;    // 광고 하나가 미리 받아져 있는지
  let loading = null;
  let showing = false;

  const remove = (h) => Promise.resolve(h).then((x) => x && x.remove && x.remove()).catch(() => {});

  function init() {
    if (ready) return ready;
    ready = (async () => {
      await AdMob.initialize({ initializeForTesting: TESTING });
      // 유럽 등 동의가 필요한 지역이면 구글 동의 창을 띄운다 (필요 없으면 아무 일도 없음)
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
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
      if (!isNative) return await showFake();
      if (!loaded) await preload();
      if (!loaded) return null; // 광고를 못 받음 (오프라인 등)
      return await showNative();
    } finally {
      showing = false;
    }
  }

  if (isNative) setTimeout(preload, 1500);

  root.Ads = { showRewarded, preload, isNative: () => isNative };
})(window);
