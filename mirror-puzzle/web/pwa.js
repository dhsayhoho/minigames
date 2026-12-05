// 웹 전용: 오프라인 캐시 등록 + "홈 화면에 추가" 버튼. 앱(Capacitor) 빌드에는 들어가지 않는다.
(function () {
  'use strict';
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  const btn = document.getElementById('btn-install');
  if (!btn) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return; // 이미 홈 화면에서 실행 중

  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;

  // 안드로이드 크롬 등: 브라우저가 설치 가능하다고 알려 주면 버튼을 보인다
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; deferred = null; });

  // 아이폰/아이패드: 설치 창이 없으니 방법을 안내한다
  if (isIOS) btn.hidden = false;

  function help(text) {
    const box = document.createElement('div');
    box.className = 'install-help';
    box.innerHTML = '<div class="install-help-card"><p class="install-help-title">홈 화면에 추가</p><p class="install-help-text"></p><button class="primary">알겠어요</button></div>';
    box.querySelector('.install-help-text').textContent = text;
    box.querySelector('button').onclick = () => box.remove();
    box.onclick = (e) => { if (e.target === box) box.remove(); };
    document.body.appendChild(box);
  }

  btn.onclick = async () => {
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null;
      if (choice && choice.outcome === 'accepted') btn.hidden = true;
      return;
    }
    if (isIOS) return help('Safari 아래쪽의 공유 버튼(네모에 위쪽 화살표)을 누르고 "홈 화면에 추가"를 고르세요.');
    help('브라우저 메뉴(⋮)에서 "홈 화면에 추가" 또는 "앱 설치"를 고르세요.');
  };
})();
