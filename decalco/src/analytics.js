// 플레이 통계 (앱만). Firebase 애널리틱스로 단계 결과를 보내 개발자가 난이도를 본다.
// 웹은 아무것도 보내지 않는다. 이름·연락처는 없고, Firebase가 만드는 익명 앱 인스턴스 ID만 쓰인다.
// 사용: Analytics.log('level_clear', { level: 7, stars: 3 })
(function (root) {
  'use strict';
  const cap = root.Capacitor;
  const FA = cap && cap.Plugins && cap.Plugins.FirebaseAnalytics;
  const isNative = !!(FA && cap.isNativePlatform && cap.isNativePlatform());

  function log(name, params) {
    if (!isNative) return;
    try { Promise.resolve(FA.logEvent({ name, params: params || {} })).catch(() => {}); } catch (e) { /* 통계 실패는 게임에 영향 없음 */ }
  }

  root.Analytics = { log, enabled: isNative };
})(typeof window !== 'undefined' ? window : globalThis);
