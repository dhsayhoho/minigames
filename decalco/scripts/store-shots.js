// 구글 플레이 스크린샷(1080×1920)을 assets/store/ 에 다시 만든다.
//   node scripts/store-shots.js
// 화면을 바꾼 뒤 스토어 스크린샷이 옛 모습이면 이걸 돌린다. (Playwright 필요: test:e2e 와 같음)
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { serve, G, start, solve, drag, closeCards, sleep, ROOT } = require('../test/e2e/run.js');

const OUT = path.join(ROOT, 'assets', 'store');
const PHONE = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

(async () => {
  const srv = await serve({ '/game/': ROOT });
  const base = 'http://127.0.0.1:' + srv.address().port + '/game/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext(PHONE);
  const p = await ctx.newPage();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name) => { await sleep(500); await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };
  // 첫 조각을 판 가운데에 놓는다
  const placeFirst = async () => {
    const s = await G(p).st(), L = await G(p).L(), i = s.pieces.findIndex((x) => x.answer);
    await drag(p, i, s.pieces[i].cells[0], Math.floor(L.board.w / L.S / 2) - 2, Math.floor(L.board.h / L.S / 2) - 1);
  };

  // 1. 타이틀
  await p.goto(base + '?e2e');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('mirror.tutorial', 'true'); localStorage.setItem('mirror.level', '23'); });
  await p.reload(); await sleep(400);
  await shot('1-title');

  // 2. 입문: 두 조각
  await start(p, base, 4, { hints: '2' });
  await shot('2-puzzle');

  // 3. 회전: 조각 3개, 하나는 판 위
  await start(p, base, 30, { hints: '3' });
  await placeFirst();
  await shot('3-rotate');

  // 4. 단계형 힌트: 대칭축 + 짝 조각 자리 점선
  await start(p, base, 50, { hints: '9' });
  for (let k = 0; k < 6; k++) {
    await p.click('#btn-hint'); await sleep(700);
    if (await p.evaluate(() => document.querySelector('#stage .hint-ghost'))) break;
  }
  await p.evaluate(() => document.getElementById('toast').classList.remove('show'));
  await shot('4-hint');

  // 5. 완성 + 별 3개
  await start(p, base, 44, { hints: '3' });
  await solve(p); await sleep(900);
  await shot('5-result');

  // 6. 대각선 챕터 안내
  await p.goto(base + '?e2e');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('mirror.tutorial', 'true'); localStorage.setItem('mirror.intros', '[2,3,5,6]'); localStorage.setItem('mirror.level', '61'); });
  await p.reload(); await p.click('#btn-start'); await sleep(600);
  await shot('6-diagonal-intro');

  // 7. 제한 시간 챕터
  await start(p, base, 88, { hints: '3' });
  await placeFirst(); await sleep(2500);
  await shot('7-timed');

  await browser.close(); srv.close();
  console.log('→ ' + path.relative(process.cwd(), OUT));
})();
