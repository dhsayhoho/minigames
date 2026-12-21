// 출시 설정 검사 (npm test): 광고 ID가 빌드 종류별로 맞게 나뉘는지, 버전이 태그에서 오는지.
// 테스트 APK(debug)는 실제 AdMob ID를 넣어도 늘 테스트 광고여야 한다 (내 광고를 눌러 계정이 정지되지 않게).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const TEST_UNIT = 'ca-app-pub-3940256099942544/5224354917';
const TEST_APP = 'ca-app-pub-3940256099942544~3347511713';

// ads.js 를 가짜 Capacitor 위에서 돌려, 실제 광고 단위 ID를 넣었다고 치고 어떤 ID로 광고를 받는지 본다
function adsWith({ debug, realId }) {
  let src = read('src/ads.js');
  src = src.replace(/const REAL_REWARDED_AD_ID = '[^']*';/, `const REAL_REWARDED_AD_ID = '${realId}';`);
  const calls = [];
  const AdMob = new Proxy({}, { get: (_, name) => (arg) => { calls.push([name, arg]); return Promise.resolve({ status: 'OBTAINED', canRequestAds: true }); } });
  const root = { Capacitor: { DEBUG: debug, isNativePlatform: () => true, Plugins: { AdMob } }, location: { search: '' }, setTimeout: () => {} };
  vm.runInNewContext(src, { window: root, document: { dispatchEvent() {} }, Event: function () {}, Promise, setTimeout: () => {}, console });
  return { Ads: root.Ads, calls };
}

test('광고: 테스트 빌드(debug)는 실제 ID가 있어도 늘 테스트 광고', async () => {
  const { Ads, calls } = adsWith({ debug: true, realId: 'ca-app-pub-1111111111111111/2222222222' });
  assert.equal(Ads.testing(), true);
  await Ads.preload();
  const prep = calls.find(([n]) => n === 'prepareRewardVideoAd');
  assert.equal(prep[1].adId, TEST_UNIT);
});

test('광고: 플레이용(release)은 실제 ID가 있을 때만 실제 광고, 없으면 테스트 광고', async () => {
  const real = adsWith({ debug: false, realId: 'ca-app-pub-1111111111111111/2222222222' });
  assert.equal(real.Ads.testing(), false);
  await real.Ads.preload();
  assert.equal(real.calls.find(([n]) => n === 'prepareRewardVideoAd')[1].adId, 'ca-app-pub-1111111111111111/2222222222');
  const none = adsWith({ debug: false, realId: '' });
  assert.equal(none.Ads.testing(), true);
});

test('광고: 실제 앱 ID(build.gradle)와 실제 광고 단위 ID(ads.js)는 같이 넣거나 같이 비운다', () => {
  const gradle = read('android/app/build.gradle'), ads = read('src/ads.js');
  const appId = gradle.match(/def ADMOB_APP_ID_REAL = '([^']*)'/)[1];
  const unitId = ads.match(/const REAL_REWARDED_AD_ID = '([^']*)';/)[1];
  assert.equal(!!appId, !!unitId, '하나만 들어 있음: 앱 ID와 광고 단위 ID를 둘 다 넣어야 한다');
  if (appId) {
    assert.match(appId, /^ca-app-pub-\d{16}~\d{10}$/, '앱 ID 형식 (~ 가 들어감)');
    assert.match(unitId, /^ca-app-pub-\d{16}\/\d{10}$/, '광고 단위 ID 형식 (/ 가 들어감)');
    assert.equal(appId.split('~')[0], unitId.split('/')[0], '같은 AdMob 계정의 ID여야 한다');
  }
  assert.match(gradle, new RegExp(`def ADMOB_APP_ID_TEST = '${TEST_APP}'`));
  assert.match(gradle, /debug \{[^}]*resValue 'string', 'admob_app_id', ADMOB_APP_ID_TEST/, '테스트 빌드는 테스트 앱 ID');
  assert.doesNotMatch(read('android/app/src/main/res/values/strings.xml'), /name="admob_app_id"/, 'strings.xml 에 앱 ID를 두면 빌드 종류별 값과 겹친다');
  assert.doesNotMatch(ads, /DEBUG_CONSENT_AS_EEA = true/, '유럽 동의 시험 설정은 꺼 둔다');
});

test('버전: build.gradle 은 버전을 직접 적지 않고 Actions(태그)에서 받는다', () => {
  const gradle = read('android/app/build.gradle');
  assert.match(gradle, /versionCode\(\(System\.getenv\('VERSION_CODE'\)/);
  assert.match(gradle, /versionName\(System\.getenv\('VERSION_NAME'\)/);
  const wf = fs.readFileSync(path.join(ROOT, '..', '.github', 'workflows', 'android-apk.yml'), 'utf8');
  assert.match(wf, /tags: \["decalco-v\*"\]/, '출시 태그로 AAB를 만든다');
  assert.match(wf, /release_version:/, 'Run workflow 버튼에 출시 버전을 넣어 AAB를 만든다');
  assert.match(wf, /MA \* 10000 \+ MI \* 100 \+ PA/, 'versionCode = 주×10000 + 부×100 + 수');
});
