// 화면 검사 (npm run test:e2e). 진짜 브라우저(Playwright Chromium)로 게임을 조작해 본다.
//   node test/e2e/run.js            전부
//   node test/e2e/run.js 광고 키보드  이름에 그 글자가 들어간 시나리오만
// 처음 한 번 준비: npx playwright@1.63.0 install chromium  (클라우드 세션에는 이미 있음)
// 게임 상태는 주소에 ?e2e 를 붙이면 열리는 window.__decalco 로 읽는다 (src/game.js 맨 끝).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let chromium, devices;
try { ({ chromium, devices } = require('playwright')); } catch (e) {
  console.error('playwright 가 없습니다. 한 번만: npm i --no-save playwright@1.63.0 && npx playwright@1.63.0 install chromium');
  process.exit(2);
}

const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PHONE = devices['Pixel 7'];
const PC = { viewport: { width: 1280, height: 800 } };

// ---------- 정적 서버 (/<mount>/ 아래에 폴더를 붙인다) ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function serve(mounts) {
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    for (const [prefix, dir] of Object.entries(mounts)) {
      if (!url.startsWith(prefix)) continue;
      let f = path.join(dir, url.slice(prefix.length));
      if (!f.startsWith(dir)) break;
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) break;
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      return fs.createReadStream(f).pipe(res);
    }
    res.writeHead(404); res.end('not found');
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

// ---------- 게임 조작 도우미 ----------
const G = (page) => ({
  st: () => page.evaluate(() => { const s = window.__decalco.st(); return s && { level: s.level, practice: s.practice, done: s.done, selected: s.selected && s.pieces.indexOf(s.selected),
    cfg: s.cfg, pieces: s.pieces.map((p) => ({ cells: p.cells, answer: p.answer, loc: p.loc, x: p.x, y: p.y, gone: p.gone, vis: p.vis })) }; }),
  L: () => page.evaluate(() => { const L = window.__decalco.L(); const r = document.getElementById('stage').getBoundingClientRect(); return { S: L.S, board: L.board, ox: r.left, oy: r.top }; }),
});

async function closeCards(page) {
  for (let i = 0; i < 3; i++) {
    if (await page.evaluate(() => document.getElementById('intro').classList.contains('show'))) { await page.click('#btn-intro-ok'); await sleep(150); }
  }
}

async function start(page, base, level, extra = {}) {
  await page.goto(base + '?e2e');
  await page.evaluate(([lv, extra]) => {
    localStorage.clear();
    localStorage.setItem('mirror.tutorial', 'true');
    localStorage.setItem('mirror.intros', '[2,3,4,5,6]');
    localStorage.setItem('mirror.level', String(lv));
    for (const [k, v] of Object.entries(extra)) localStorage.setItem('mirror.' + k, v);
  }, [level, extra]);
  await page.reload();
  await page.click('#btn-start');
  await sleep(300);
  await closeCards(page);
}

async function pointOf(page, i, cell) {
  const s = await G(page).st(), L = await G(page).L(), v = s.pieces[i].vis;
  return { x: L.ox + v.tx + (cell[0] + 0.5) * v.sc, y: L.oy + v.ty + (cell[1] + 0.5) * v.sc };
}
async function drag(page, i, cell, gx, gy) {
  const L = await G(page).L(), a = await pointOf(page, i, cell);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y - 10, { steps: 2 });
  await page.mouse.move(L.ox + L.board.x + (gx + cell[0] + 0.5) * L.S, L.oy + L.board.y + (gy + cell[1] + 0.5) * L.S, { steps: 5 });
  await page.mouse.up(); await sleep(320);
}

// 지금 화면의 문제를 마우스로 푼다. 반환: 결과 카드 제목 (못 풀면 토스트 문구)
async function solve(page) {
  let s = await G(page).st();
  const ai = s.pieces.findIndex((p) => p.answer && !p.gone), bi = s.pieces.findIndex((p, i) => p.answer && !p.gone && i !== ai);
  const sol = await page.evaluate(([a, b, cfg]) => { const P = window.Puzzle;
    for (let f = 0; f < (cfg.flip ? 2 : 1); f++) for (let r = 0; r < (cfg.rotate ? 4 : 1); r++) {
      let c = b; if (f) c = P.flip(c); for (let k = 0; k < r; k++) c = P.rotate(c);
      const sa = P.size(a), sb = P.size(c);
      for (let dy = -sb.h; dy <= sa.h; dy++) for (let dx = -sb.w; dx <= sa.w; dx++) {
        const x = P.combine(a, c, dx, dy); if (!x.overlap && x.touching && P.symmetryAxes(x.cells).length) return { f, r, dx, dy, c, sa, sb }; } } },
  [s.pieces[ai].cells, s.pieces[bi].cells, s.cfg]);
  if (!sol) return 'no solution';
  // b 를 골라 뒤집기/돌리기 (아래 칸에 있을 때)
  if (sol.f || sol.r) {
    if ((await G(page).st()).selected !== bi) { const p = await pointOf(page, bi, s.pieces[bi].cells[0]); await page.mouse.click(p.x, p.y); await sleep(120); }
    for (let k = 0; k < sol.f; k++) { await page.click('#btn-flip'); await sleep(220); }
    for (let k = 0; k < sol.r; k++) { await page.click('#btn-rotate'); await sleep(220); }
  }
  // a 를 판 가운데쯤, b 를 정답 자리에
  const L = await G(page).L(), cols = L.board.w / L.S, rows = L.board.h / L.S;
  const minX = Math.min(0, sol.dx), maxX = Math.max(sol.sa.w, sol.dx + sol.sb.w), minY = Math.min(0, sol.dy), maxY = Math.max(sol.sa.h, sol.dy + sol.sb.h);
  await drag(page, ai, s.pieces[ai].cells[0], Math.round((cols - (maxX - minX)) / 2 - minX), Math.round((rows - (maxY - minY)) / 2 - minY));
  s = await G(page).st();
  await drag(page, bi, sol.c[0], s.pieces[ai].x + sol.dx, s.pieces[ai].y + sol.dy);
  await page.click('#btn-check');
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    const r = await page.evaluate(() => ({ shown: document.getElementById('overlay').classList.contains('show'), title: document.getElementById('result-title').textContent,
      toast: document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent : '' }));
    if (r.shown) return r.title;
    if (r.toast && !r.toast.startsWith('보스 문제') && !r.toast.startsWith('무한 ') && i > 4) return 'toast: ' + r.toast;
  }
  return 'no result';
}
const sig = (page) => page.evaluate(() => JSON.stringify(window.__decalco.st().pieces.map((p) => p.cells)));

// ---------- 시나리오 ----------
const scenarios = [];
const it = (name, fn) => scenarios.push({ name, fn });

it('단계 풀기 (챕터 1~5, 마우스·터치)', async ({ phone, base }) => {
  const p = await phone();
  for (const lv of [1, 2, 20, 21, 22, 41, 45, 61, 81]) {
    await start(p, base, lv);
    const title = await solve(p);
    if (title !== '대칭 완성') throw new Error(`${lv}단계: ${title}`);
    const saved = await p.evaluate(() => localStorage.getItem('mirror.level'));
    if (+saved !== lv + 1) throw new Error(`${lv}단계 뒤 진행 저장이 ${saved}`);
    if (lv === 1) { // 첫 시도·빠름·힌트 없음 = 별 3개 → 1챕터부터 힌트 +1 (처음 2개 → 3개)
      const h = await p.evaluate(() => localStorage.getItem('mirror.hints'));
      if (h !== '3') throw new Error('1단계 별 3개 뒤 힌트가 ' + h);
    }
  }
});

it('같은 단계는 다시 열어도 같은 문제', async ({ phone, base }) => {
  const p = await phone();
  await start(p, base, 33);
  const a = await sig(p);
  await p.click('#btn-home'); await p.click('#btn-start'); await sleep(300);
  if (a !== await sig(p)) throw new Error('처음으로 → 이어서 하기 후 문제가 바뀜');
  await p.reload(); await p.click('#btn-start'); await sleep(300);
  if (a !== await sig(p)) throw new Error('새로고침 후 문제가 바뀜');
});

it('챕터 안 조각 수(2→3→4)와 힌트 버튼', async ({ phone, base }) => {
  const p = await phone();
  for (const [lv, n, hintOff] of [[3, 2, false], [10, 3, false], [18, 4, false], [23, 2, false], [30, 3, false], [40, 4, true], [95, 4, false]]) { // 힌트는 보스(40)에서만 꺼짐
    await start(p, base, lv);
    const s = await G(p).st();
    if (s.pieces.length !== n) throw new Error(`${lv}단계 조각 ${s.pieces.length}개 (기대 ${n})`);
    const off = await p.evaluate(() => document.getElementById('btn-hint').disabled);
    if (off !== hintOff) throw new Error(`${lv}단계 힌트 버튼 꺼짐=${off}`);
  }
});

it('단계형 힌트: 가짜 치우기(1, 가짜마다) → 대칭축(1) → 방향(2) → 자리(3), 힌트대로 놓으면 풀림', async ({ phone, base }) => {
  const p = await phone();
  // 30단계: 2챕터(회전), 조각 3개(가짜 1). 방향 단계가 나오도록 짝 조각이 돌아가 있는 문제를 고른다
  let lv = 30, needOrient = false;
  for (lv = 28; lv <= 33; lv++) {
    await start(p, base, lv, { hints: '9' });
    needOrient = await p.evaluate(() => { const st = window.__decalco.st(), P = window.Puzzle; const [a, b] = st.pieces.filter((x) => x.answer);
      return !P.canFormSymmetric(a.cells, b.cells, 'none'); });
    if (needOrient) break;
  }
  if (!needOrient) throw new Error('돌려야 풀리는 3조각 문제를 못 찾음');
  const hintsNow = () => p.evaluate(() => +localStorage.getItem('mirror.hints'));
  const press = async () => { await p.click('#btn-hint'); await sleep(450); return p.textContent('#toast'); };
  let t = await press();
  if (!/가짜/.test(t) || await hintsNow() !== 8 || (await G(p).st()).pieces.filter((x) => x.gone).length !== 1) throw new Error('1단계(가짜 치우기): ' + t + ' / ' + await hintsNow());
  t = await press();
  if (!/접히는 선/.test(t) || await hintsNow() !== 7 || !(await p.evaluate(() => document.querySelectorAll('#stage .hint-axis').length))) throw new Error('2단계(대칭축): ' + t);
  if (!(await G(p).st()).pieces.some((x) => x.answer && x.loc === 'board')) throw new Error('대칭축 힌트 때 기준 조각이 판에 안 올라감');
  t = await press();
  if (!/방향/.test(t) || await hintsNow() !== 5) throw new Error('3단계(방향): ' + t + ' / ' + await hintsNow());
  const oriented = await p.evaluate(() => { const st = window.__decalco.st(), P = window.Puzzle; const [a, b] = st.pieces.filter((x) => x.answer); return P.canFormSymmetric(a.cells, b.cells, 'none'); });
  if (!oriented) throw new Error('방향 힌트 뒤에도 짝 방향이 안 맞음');
  t = await press();
  const ghosts = await p.evaluate(() => document.querySelectorAll('#stage .hint-ghost').length);
  if (!/점선 자리/.test(t) || await hintsNow() !== 2 || !ghosts) throw new Error('4단계(자리): ' + t + ' / ' + await hintsNow() + ' / 점선 ' + ghosts);
  t = await press();
  if (!/더 줄 힌트가 없어요/.test(t) || await hintsNow() !== 2) throw new Error('힌트를 다 쓴 뒤: ' + t);
  // 점선 자리에 짝을 놓으면 풀림
  const g = await p.evaluate(() => { const r = [...document.querySelectorAll('#stage .hint-ghost')].map((e) => ({ x: +e.getAttribute('x'), y: +e.getAttribute('y') })); return r; });
  const s = await G(p).st(), L = await G(p).L();
  const bi = s.pieces.findIndex((x) => x.answer && x.loc !== 'board') >= 0 ? s.pieces.findIndex((x) => x.answer && x.loc !== 'board') : s.pieces.findIndex((x, i) => x.answer && i !== s.pieces.findIndex((y) => y.answer && y.loc === 'board'));
  const minX = Math.min(...g.map((c) => c.x)), minY = Math.min(...g.map((c) => c.y));
  const gx = (minX - 2 - L.board.x) / L.S, gy = (minY - 2 - L.board.y) / L.S;
  const cells = s.pieces[bi].cells, mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
  await drag(p, bi, cells[0], gx - mx, gy - my); // 조각의 왼쪽 위를 점선의 왼쪽 위에
  await p.click('#btn-check'); await sleep(1500);
  if (await p.textContent('#result-title') !== '대칭 완성') throw new Error('점선 자리에 놓았는데 정답이 아님: ' + await p.textContent('#toast'));
  // 가짜가 2개인 단계(4조각): 가짜 치우기 두 번 → 그다음 대칭축
  await start(p, base, 18, { hints: '9' });
  t = await press(); const t2 = await press();
  const gone2 = (await G(p).st()).pieces.filter((x) => x.gone).length;
  if (!/가짜/.test(t) || !/가짜/.test(t2) || gone2 !== 2 || await hintsNow() !== 7) throw new Error('가짜 2개 치우기: ' + [t, t2, gone2, await hintsNow()].join(' / '));
  t = await press();
  if (!/접히는 선/.test(t) || await hintsNow() !== 6) throw new Error('가짜를 다 치운 뒤 대칭축: ' + t);
  // 힌트가 모자라면 웹은 대기 안내
  await start(p, base, lv, { hints: '2' });
  await press(); await press();             // 가짜(1) + 대칭축(1) → 0개
  t = await press();
  if (!/방향 힌트는 2개 필요해요/.test(t)) throw new Error('모자랄 때 안내: ' + t);
  // 3챕터(50단계): 대칭축 힌트는 이 챕터에서 배운 세로·가로 축으로 (대각선은 4챕터부터)
  for (const lv of [50, 52, 57]) {
    await start(p, base, lv, { hints: '9' });
    for (let k = 0; k < 4 && !(await p.evaluate(() => document.querySelector('#stage .hint-axis'))); k++) { await p.click('#btn-hint'); await sleep(400); }
    const ln = await p.evaluate(() => { const l = document.querySelector('#stage .hint-axis'); return ['x1', 'y1', 'x2', 'y2'].map((k) => +l.getAttribute(k)); });
    if (Math.abs(ln[0] - ln[2]) > 1 && Math.abs(ln[1] - ln[3]) > 1) throw new Error(lv + '단계 힌트 축이 대각선');
  }
});

it('힌트 점선·대칭축은 늘 판 안에 (2-1, 3-12, 조각을 구석에 둔 때도), 거기 놓으면 풀림', async ({ phone, base }) => {
  const p = await phone();
  // 점선이 모두 판 안에 있는지 보고, 점선 왼쪽 위의 판 좌표를 돌려준다
  const ghostAt = async (what) => {
    const g = await p.evaluate(() => { const L = window.__decalco.L(), B = L.board; return [...document.querySelectorAll('#stage .hint-ghost')].map((e) => {
      const x = +e.getAttribute('x') - 2, y = +e.getAttribute('y') - 2; return { x: (x - B.x) / L.S, y: (y - B.y) / L.S, w: B.w / L.S, h: B.h / L.S }; }); });
    if (!g.length) throw new Error(what + ': 점선이 없음');
    const bad = g.find((c) => c.x < -0.01 || c.y < -0.01 || c.x + 1 > c.w + 0.01 || c.y + 1 > c.h + 0.01);
    if (bad) throw new Error(what + ': 점선이 판 밖 ' + JSON.stringify(bad));
    return { x: Math.min(...g.map((c) => c.x)), y: Math.min(...g.map((c) => c.y)) };
  };
  const spot = async () => { for (let i = 0; i < 9; i++) { await p.click('#btn-hint'); await sleep(200); if (await p.evaluate(() => document.querySelectorAll('#stage .hint-ghost').length)) return sleep(250); } };
  const finish = async (what) => {
    const at = await ghostAt(what), s = await G(p).st();
    const ai = s.pieces.findIndex((x) => x.answer && x.loc === 'board'), bi = s.pieces.findIndex((x, i) => x.answer && i !== ai);
    await drag(p, bi, s.pieces[bi].cells[0], at.x, at.y);
    await p.click('#btn-check'); await sleep(1400);
    if (await p.textContent('#result-title') !== '대칭 완성' || !(await p.evaluate(() => document.getElementById('overlay').classList.contains('show')))) throw new Error(what + ': 점선에 놓았는데 정답이 아님: ' + await p.textContent('#toast'));
  };
  for (const lv of [21, 52]) { await start(p, base, lv, { hints: '9' }); await spot(); await finish(lv + '단계'); }

  // 기준 조각을 네 구석에 두고 힌트 → 점선이 판 안. 힌트 뒤에 구석으로 옮겨도 마찬가지
  const answerDrag = async (i, gx, gy) => { const s = await G(p).st(); await drag(p, i, s.pieces[i].cells[0], gx, gy); };
  for (const [gx, gy] of [[0, 0], [20, 0], [0, 20], [20, 20]]) {
    await start(p, base, 52, { hints: '9' });
    const L = await G(p).L(), cx = Math.min(gx, L.board.w / L.S - 1), cy = Math.min(gy, L.board.h / L.S - 1);
    const ai = (await G(p).st()).pieces.findIndex((x) => x.answer);
    await answerDrag(ai, cx, cy); await spot(); await ghostAt(`구석 ${gx},${gy} 에서 힌트`);
    await answerDrag(ai, cx, cy); await sleep(150); await ghostAt(`힌트 뒤 구석 ${gx},${gy}`);
  }
  await finish('구석');

  // 두 조각을 다른 데 붙여 둔 채로 힌트를 눌러도 판 안에 보이고 풀린다
  await start(p, base, 52, { hints: '9' });
  const s = await G(p).st(), L = await G(p).L(), ids = s.pieces.map((x, i) => (x.answer ? i : -1)).filter((i) => i >= 0);
  await answerDrag(ids[0], 0, 3); await answerDrag(ids[1], 4, L.board.h / L.S - 3);
  await spot(); await ghostAt('두 조각이 판에 있을 때');
  await finish('두 조각이 판에 있을 때');
});

it('힌트 뒤 짝을 돌려 버려도: 힌트를 누르면 공짜로 점선 방향, 처음대로 해도 방향 유지 (3-13)', async ({ phone, base }) => {
  const p = await phone();
  await start(p, base, 53, { hints: '9' });
  for (let i = 0; i < 4; i++) { await p.click('#btn-hint'); await sleep(250); }
  // 점선 모양과 짝 조각 모양(방향 포함)이 같은가. 사라진 조각은 가짜뿐인가
  const look = () => p.evaluate(() => { const s = window.__decalco.st(), L = window.__decalco.L(), P = window.Puzzle;
    const g = [...document.querySelectorAll('#stage .hint-ghost')].map((e) => [Math.round(e.getAttribute('x') / L.S), Math.round(e.getAttribute('y') / L.S)]);
    const ans = s.pieces.filter((x) => x.answer), b = ans.find((x) => x !== ans.find((y) => y.loc === 'board'));
    return { ghosts: g.length, same: g.length > 0 && P.canon(g) === P.canon(b.cells), goneAnswer: ans.some((x) => x.gone), ok: P.canFormSymmetric(ans[0].cells, ans[1].cells, 'none'), hints: localStorage.getItem('mirror.hints'), i: s.pieces.indexOf(b) }; });
  let v = await look();
  if (!v.ghosts || !v.same || v.goneAnswer) throw new Error('힌트 직후: ' + JSON.stringify(v));
  const left = v.hints, s = await G(p).st(), at = await pointOf(p, v.i, s.pieces[v.i].cells[0]);
  await p.mouse.click(at.x, at.y); await sleep(350); await p.click('#btn-rotate'); await sleep(300);
  v = await look();
  if (v.same) throw new Error('돌렸는데 그대로임');
  await p.click('#btn-hint'); await sleep(300); v = await look();
  if (!v.same || v.hints !== left) throw new Error('힌트를 다시 눌러도 방향이 안 맞거나 힌트가 줄어듦: ' + JSON.stringify(v));
  await p.click('#btn-rotate'); await sleep(250); await p.click('#btn-reset'); await sleep(350); v = await look();
  if (!v.ok) throw new Error('처음대로 뒤 방향이 안 맞음');
  if ((await solve(p)) !== '대칭 완성') throw new Error('3-13 못 풂');
});

it('시간 초과 → 다시 도전은 같은 문제', async ({ phone, base }) => {
  const p = await phone();
  await start(p, base, 81);
  const a = await sig(p);
  await p.evaluate(() => { const real = Date.now, t0 = real(); Date.now = () => t0 + (real() - t0) * 60; });
  await sleep(1800);
  const card = await p.evaluate(() => ({ t: document.getElementById('result-title').textContent, b: [...document.querySelectorAll('#overlay button')].map((x) => x.textContent) }));
  if (card.t !== '시간 초과' || card.b.join() !== '다시 도전') throw new Error(JSON.stringify(card));
  await p.click('#btn-next'); await sleep(300);
  if (a !== await sig(p)) throw new Error('다시 도전 후 문제가 바뀜');
});

it('무한 모드: 묶음마다 테마 안내·규칙(회전/스피드/휴식), 보스, 풀 수 있음', async ({ phone, base }) => {
  const p = await phone();
  const look = () => p.evaluate(() => ({ label: document.getElementById('level-label').textContent, toast: document.getElementById('toast').textContent,
    flip: !document.getElementById('btn-flip').disabled, timer: document.querySelector('.timebar').classList.contains('on') }));
  const want = [[101, '무한 1 · 회전', '회전 묶음', false, false], [161, '무한 61 · 스피드', '스피드 묶음', true, true], [181, '무한 81 · 휴식', '휴식 묶음', true, false]];
  for (const [lv, label, toast, flip, timer] of want) {
    await start(p, base, lv); await sleep(500);
    const s = await look();
    if (s.label !== label || !s.toast.includes(toast) || s.flip !== flip || s.timer !== timer) throw new Error(lv + '단계: ' + JSON.stringify(s));
    const title = await solve(p);
    if (title !== '대칭 완성') throw new Error(lv + '단계를 못 풂: ' + title);
  }
  await start(p, base, 140); await sleep(300);
  const b = await look();
  if (b.label !== '무한 40 보스') throw new Error('보스 표시: ' + b.label);
});

it('웹 힌트: 광고 없음, 기다리면 무료 힌트, ?testads 일 때만 가짜 광고', async ({ phone, base }) => {
  const p = await phone();
  await start(p, base, 30, { hints: '0' });
  await p.click('#btn-hint'); await sleep(200);
  if (await p.evaluate(() => document.getElementById('adoffer').classList.contains('show'))) throw new Error('웹에서 광고 제안이 뜸');
  if (await p.evaluate(() => window.Analytics.enabled)) throw new Error('웹에서 통계가 켜짐');
  const wait = await p.textContent('#toast');
  if (!/무료 힌트까지 \d+분/.test(wait)) throw new Error('무료 힌트 대기 안내 없음: ' + wait);
  // 기다린 시간이 지났다고 치고 다시 누르면 무료 힌트로 가짜 조각이 치워진다
  await p.evaluate(() => localStorage.setItem('mirror.freeHintAt', String(Date.now() - 1000)));
  await sleep(1700);
  await p.click('#btn-hint'); await sleep(300);
  if ((await G(p).st()).pieces.filter((x) => x.gone).length !== 1) throw new Error('무료 힌트가 안 쓰임');
  const after = await p.evaluate(() => [localStorage.getItem('mirror.hints'), +localStorage.getItem('mirror.freeHintAt') > Date.now()]);
  if (after[0] !== '0' || !after[1]) throw new Error('무료 힌트 뒤 상태: ' + after);
  await p.goto(base + '?e2e&testads'); await p.click('#btn-start'); await sleep(300); await closeCards(p);
  await p.click('#btn-hint'); await sleep(200);
  await p.click('#btn-ad-hint'); await sleep(3300);
  await p.click('.fake-ad .primary'); await sleep(300);
  const gone = (await G(p).st()).pieces.filter((x) => x.gone).length;
  if (gone !== 1) throw new Error('광고 보고 힌트를 받았는데 치워진 조각 ' + gone);
});

it('앱 광고 흐름 (가짜 AdMob): 동의 → 미리 받기 → 보상, 힌트 개수만큼 광고(편마다 직접 누름)', async ({ browser, base }) => {
  const ctx = await browser.newContext({ ...PHONE });
  await ctx.addInitScript(() => {
    const calls = (window.__calls = []); const L = {};
    const AdMob = {
      initialize: async (o) => { calls.push(['initialize', o]); },
      requestConsentInfo: async () => { calls.push(['requestConsentInfo']); return { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' }; },
      showConsentForm: async () => { calls.push(['showConsentForm']); return { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }; },
      showPrivacyOptionsForm: async () => { calls.push(['showPrivacyOptionsForm']); },
      prepareRewardVideoAd: async (o) => { calls.push(['prepareRewardVideoAd', o]); return { adUnitId: o.adId }; },
      showRewardVideoAd: async () => { calls.push(['showRewardVideoAd']); setTimeout(() => { (L.onRewardedVideoAdReward || []).forEach((f) => f({})); (L.onRewardedVideoAdDismissed || []).forEach((f) => f()); }, 200); return {}; },
      addListener: (ev, fn) => { (L[ev] = L[ev] || []).push(fn); return { remove: async () => {} }; },
    };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob, FirebaseAnalytics: { logEvent: async (o) => { window.__events.push(o); } }, App: { addListener: () => {}, exitApp: () => {} } } };
    window.__events = [];
  });
  const p = await ctx.newPage();
  await start(p, base, 30, { hints: '0' });
  await sleep(800);
  const names = await p.evaluate(() => window.__calls.map((c) => c[0]));
  for (const n of ['initialize', 'requestConsentInfo', 'showConsentForm', 'prepareRewardVideoAd']) if (!names.includes(n)) throw new Error('호출 안 됨: ' + n);
  const init = await p.evaluate(() => window.__calls[0][1]);
  if (init.tagForChildDirectedTreatment !== false || init.maxAdContentRating !== 'ParentalGuidance') throw new Error('13세 이상 광고 설정이 다름');
  await p.click('#btn-hint'); await sleep(150); await p.click('#btn-ad-hint'); await sleep(800);
  if ((await G(p).st()).pieces.filter((x) => x.gone).length !== 1) throw new Error('보상 후 조각이 안 치워짐');
  // 통계(Firebase): 단계 시작·광고 보상·힌트 사용이 기록된다
  const ev = await p.evaluate(() => window.__events.map((e) => e.name + ':' + (e.params.step || e.params.level)));
  for (const want of ['level_start:30', 'ad_reward:decoy', 'hint_use:decoy']) if (!ev.includes(want)) throw new Error('통계 안 보냄: ' + want + ' / ' + ev);
  if ((await solve(p)) !== '대칭 완성') throw new Error('30단계 못 풂');
  const clear = await p.evaluate(() => window.__events.find((e) => e.name === 'level_clear'));
  if (!clear || clear.params.level !== 30 || clear.params.stars !== 2 || clear.params.hints_spent !== 1 || clear.params.chapter !== 2) throw new Error('level_clear 기록: ' + JSON.stringify(clear));
  // 3개짜리(자리) 힌트가 모자라면 1개가 있어도: 버튼에 '광고 3번', 한 번 누르면 광고 3편(+3)을 이어서 보고 바로 자리 힌트
  await start(p, base, 3, { hints: '2' });                  // 조각 2개, 1챕터(방향 단계 없음)
  await p.click('#btn-hint'); await sleep(300);            // 대칭축(1) → 1개
  await p.click('#btn-hint'); await sleep(300);            // 자리(3) 필요
  const label = await p.textContent('#btn-ad-hint');
  if (!/광고 3번/.test(label)) throw new Error('광고 횟수 표시: ' + label);
  const ads = () => p.evaluate(() => window.__calls.filter((c) => c[0] === 'showRewardVideoAd').length);
  const before = await ads();
  await p.click('#btn-ad-hint');
  // 한 편 끝나면 저절로 다음 광고가 나오지 않고, '다음 광고 보기'를 눌러야 한다
  for (let k = 1; k <= 2; k++) {
    await sleep(1200);
    if ((await ads()) - before !== k) throw new Error(`${k}편 뒤 광고가 저절로 이어짐/안 나옴: ` + ((await ads()) - before));
    const t = await p.textContent('#btn-ad-hint');
    if (!(await p.isVisible('#adoffer')) || !t.includes(`다음 광고 보기 (${k + 1}/3)`)) throw new Error('다음 광고 카드: ' + t);
    await p.click('#btn-ad-hint');
  }
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.querySelectorAll('#stage .hint-ghost').length)); i++) await sleep(250);
  const shown = (await ads()) - before;
  if (shown !== 3) throw new Error('본 광고 수 ' + shown);
  if (!(await p.evaluate(() => document.querySelectorAll('#stage .hint-ghost').length))) throw new Error('광고 3편 뒤 자리 힌트가 안 나옴');
  if (await p.evaluate(() => localStorage.getItem('mirror.hints')) !== '1') throw new Error('광고 3편 뒤 남은 힌트가 1이 아님 (1 + 3 - 3)');
  // 1편 보고 '그만 보기': 받은 1개는 남고 힌트는 안 쓴다
  await start(p, base, 3, { hints: '1' });
  await p.click('#btn-hint'); await sleep(300);            // 대칭축 → 0개
  await p.click('#btn-hint'); await sleep(300);
  await p.click('#btn-ad-hint'); await sleep(1200);
  await p.click('#btn-ad-cancel'); await sleep(300);
  if (await p.isVisible('#adoffer')) throw new Error('그만 보기 뒤 카드가 남음');
  if (await p.evaluate(() => localStorage.getItem('mirror.hints')) !== '1') throw new Error('그만 보기 뒤 받은 힌트가 1이 아님');
  if (await p.evaluate(() => document.querySelectorAll('#stage .hint-ghost').length)) throw new Error('그만 봤는데 자리 힌트가 나옴');
  await ctx.close();
});

it('통계: 단계 중간에 나감, 따라하기 진행, 광고 제안·거절', async ({ browser, base }) => {
  const ctx = await browser.newContext({ ...PHONE });
  await ctx.addInitScript(() => {
    const L = {}; window.__events = [];
    const AdMob = {
      initialize: async () => {}, requestConsentInfo: async () => ({ status: 'NOT_REQUIRED', canRequestAds: true }),
      prepareRewardVideoAd: async (o) => ({ adUnitId: o.adId }),
      // 진짜 광고처럼 화면을 덮는 동안 앱이 내려간 것으로 보인다
      showRewardVideoAd: async () => { window.__hide(true); setTimeout(() => { window.__hide(false); (L.onRewardedVideoAdReward || []).forEach((f) => f({})); (L.onRewardedVideoAdDismissed || []).forEach((f) => f()); }, 200); return {}; },
      addListener: (ev, fn) => { (L[ev] = L[ev] || []).push(fn); return { remove: async () => {} }; },
    };
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.__hide = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob, FirebaseAnalytics: { logEvent: async (o) => { window.__events.push(JSON.parse(JSON.stringify(o))); } }, App: { addListener: (ev, fn) => { window.__back = fn; }, exitApp: () => {} } } };
  });
  const p = await ctx.newPage();
  const ev = (name) => p.evaluate((n) => window.__events.filter((e) => e.name === n).map((e) => e.params), name);
  const hide = () => p.evaluate(() => { window.__hide(true); window.__hide(false); });
  const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`); };

  // 앱을 내림: 오답·힌트가 그대로면 한 번만, 달라지면 다시
  await start(p, base, 30, { hints: '1' });
  await sleep(1200);
  await hide(); await hide();
  let lv = await ev('level_leave');
  same('내림 1번', lv.map((e) => [e.level, e.chapter, e.why, e.wrong, e.hints_spent]), [[30, 2, 'background', 0, 0]]);
  if (!(lv[0].seconds >= 1 && lv[0].seconds <= 20)) throw new Error('나갈 때까지 걸린 시간: ' + lv[0].seconds);
  await p.click('#btn-hint'); await sleep(200);
  await hide();
  same('힌트 쓰고 내림', (await ev('level_leave')).map((e) => e.hints_spent), [0, 1]);

  // 광고 제안 → 거절 → 다시 제안 → 봄. 광고가 덮는 동안은 '나감'이 아니다
  await p.click('#btn-hint'); await sleep(150); await p.evaluate(() => window.__back()); await sleep(150);
  same('제안', (await ev('ad_offer')).map((e) => [e.nth, e.of]), [[1, 1]]);
  same('거절', (await ev('ad_decline')).map((e) => [e.level, e.nth, e.of]), [[30, 1, 1]]);
  await p.click('#btn-hint'); await sleep(150); await p.click('#btn-ad-hint'); await sleep(900);
  same('본 것은 거절 아님', [(await ev('ad_offer')).length, (await ev('ad_decline')).length, (await ev('ad_reward')).length], [2, 1, 1]);

  // 나가기 버튼. 타이틀에서 앱을 내리는 것은 단계 이탈이 아니다
  await p.click('#btn-home'); await sleep(150); await hide();
  same('나가기', (await ev('level_leave')).map((e) => e.why), ['background', 'background', 'home']);

  // 깬 뒤에는 나가도 이탈이 아니다
  await start(p, base, 2);
  if ((await solve(p)) !== '대칭 완성') throw new Error('2단계 못 풂');
  await hide();
  same('깬 뒤', await ev('level_leave'), []);

  // 여러 편짜리를 중간에 그만 보기: 2/3 에서 거절
  await start(p, base, 3, { hints: '1' });
  await p.click('#btn-hint'); await sleep(300); await p.click('#btn-hint'); await sleep(300);
  await p.click('#btn-ad-hint'); await sleep(1200); await p.click('#btn-ad-cancel'); await sleep(200);
  same('중간 거절', [(await ev('ad_offer')).map((e) => e.nth), (await ev('ad_decline')).map((e) => [e.nth, e.of])], [[1, 2], [[2, 3]]]);
  same('광고가 덮는 동안은 나감 아님', await ev('level_leave'), []); // 이 판은 아직 나간 기록이 없어 걸러지지 않는다

  // 처음 따라하기: 1 → 2 → 3 을 한 번씩. 연습 문제는 아무것도 안 보낸다
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('#btn-start'); await sleep(300); await closeCards(p); await sleep(200);
  same('따라하기 시작', (await ev('tutorial_step')).map((e) => e.stage), [1]);
  if ((await solve(p)) !== '대칭 완성') throw new Error('따라하기 못 풂');
  same('따라하기 끝', (await ev('tutorial_step')).map((e) => e.stage), [1, 2, 3]);
  await p.reload(); await p.click('#btn-howto'); await sleep(200);
  await p.evaluate(() => document.querySelector('#howto-list button').click()); await sleep(250); await closeCards(p);
  await hide(); await p.click('#btn-home'); await sleep(150);
  same('연습은 안 보냄', await p.evaluate(() => window.__events.length), 0);
  await ctx.close();
});

it('중간에 나가거나 앱을 내려도: 시간이 안 줄고, 결과 카드·광고가 엉뚱한 데 뜨지 않고, 두 손가락도 안전', async ({ browser, base }) => {
  const ctx = await browser.newContext({ ...PHONE });
  await ctx.addInitScript(() => {
    let hidden = false; const L = {}; window.__shown = 0;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.__hide = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); };
    const fire = (ev) => (L[ev] || []).forEach((f) => f({}));
    const AdMob = {
      initialize: async () => {}, requestConsentInfo: async () => ({ canRequestAds: true }),
      prepareRewardVideoAd: () => new Promise((r) => setTimeout(() => r({}), window.__slow || 0)),
      // 광고가 닫혔다는 신호가 앱 화면이 돌아오기 전에 오는 순서
      showRewardVideoAd: async () => { window.__shown++; window.__hide(true); setTimeout(() => { fire('onRewardedVideoAdReward'); fire('onRewardedVideoAdDismissed'); setTimeout(() => window.__hide(false), 300); }, 1500); return {}; },
      addListener: (ev, fn) => { (L[ev] = L[ev] || []).push(fn); return { remove: async () => { L[ev] = L[ev].filter((f) => f !== fn); } }; },
    };
    window.__slow = +localStorage.getItem('__slow') || 0;
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob, App: { addListener: () => {}, exitApp: () => {} } } };
  });
  const p = await ctx.newPage();
  const card = () => p.evaluate(() => document.getElementById('overlay').classList.contains('show'));
  const left = (v) => p.evaluate((v) => { const s = window.__decalco.st(); if (v) s.startedAt = Date.now() - (s.cfg.time - v) * 1000; return s.cfg.time - (Date.now() - s.startedAt) / 1000; }, v);

  // 제한 시간: 2초 남기고 앱을 3.5초 내려도 시간 초과가 아니다
  await start(p, base, 85, { hints: '0' });
  await left(2); await p.evaluate(() => window.__hide(true)); await sleep(3500); await p.evaluate(() => window.__hide(false)); await sleep(200);
  if (await card()) throw new Error('앱을 내린 동안 시간 초과가 됨');
  // 광고를 보는 동안도 그대로 (더 늘지도 않는다)
  await left(20); await p.click('#btn-hint'); await p.click('#btn-ad-hint'); await sleep(2400);
  const t = await left();
  if (t < 18 || t > 20.1) throw new Error('광고 뒤 남은 시간 (20초에서): ' + t.toFixed(1));

  // 광고를 받는 동안 나가면 광고도 시간 초과도 뜨지 않는다
  await p.evaluate(() => localStorage.setItem('__slow', '1500'));
  await p.goto(base + '?e2e'); await p.evaluate(() => { localStorage.setItem('mirror.hints', '0'); }); await p.reload();
  await p.click('#btn-start'); await sleep(150);
  await p.click('#btn-hint'); await p.click('#btn-ad-hint'); await p.click('#btn-hint'); await sleep(50);
  if (!/불러오는 중/.test(await p.textContent('#toast'))) throw new Error('광고 받는 중 안내가 없음');
  await left(2); await p.click('#btn-home'); await sleep(3500);
  if (await p.evaluate(() => window.__shown)) throw new Error('나간 뒤에 광고가 뜸');
  if (await card()) throw new Error('나간 뒤에 시간 초과 카드가 뜸');

  // 정답 직후 나가서 바로 이어서 하기: 지난 결과 카드가 새 판에 뜨지 않는다
  await p.evaluate(() => localStorage.removeItem('__slow'));
  await start(p, base, 1);
  const s = await G(p).st(), L = await G(p).L(), P = require('../../src/puzzle.js');
  const ids = s.pieces.map((x, i) => (x.answer ? i : -1)).filter((i) => i >= 0), [a, b] = ids.map((i) => s.pieces[i].cells);
  let at = null;
  for (let dy = -9; dy <= 9 && !at; dy++) for (let dx = -9; dx <= 9 && !at; dx++) { const r = P.combine(a, b, dx, dy); if (!r.overlap && r.touching && P.symmetryAxes(r.cells).length) at = { dx, dy }; }
  const gx = Math.round(L.board.w / L.S / 2) - 1, gy = Math.round(L.board.h / L.S / 2) - 1;
  await drag(p, ids[0], a[0], gx, gy); await drag(p, ids[1], b[0], gx + at.dx, gy + at.dy);
  await p.click('#btn-check'); await p.click('#btn-home'); await p.click('#btn-start'); await sleep(1500);
  if ((await G(p).st()).level !== 2) throw new Error('이어서 하기가 2단계가 아님');
  if (await card()) throw new Error('지난 판의 결과 카드가 새 판에 뜸');

  // 조각을 끄는 동안 다른 손가락이 닿아도 먼저 끌던 조각이 공중에 남지 않는다
  await start(p, base, 10);
  const two = await p.evaluate(async () => {
    const st = document.getElementById('stage'), R = st.getBoundingClientRect(), [q, o] = window.__decalco.st().pieces;
    st.setPointerCapture = () => {};
    const ev = (t, el, id, x, y) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, isPrimary: id === 1, clientX: R.left + x, clientY: R.top + y }));
    const x = q.vis.tx + 5, y = q.vis.ty + 5;
    ev('pointerdown', q.path, 1, x, y); ev('pointermove', st, 1, x, y - 100); ev('pointermove', st, 1, x, y - 220);
    ev('pointerdown', o.path, 2, o.vis.tx + 5, o.vis.ty + 5); ev('pointerup', st, 2, o.vis.tx + 5, o.vis.ty + 5); ev('pointerup', st, 1, x, y - 220);
    return q.loc + (q.g.classList.contains('dragging') ? ' 끌리는 중' : '');
  });
  if (two !== 'board') throw new Error('두 손가락: ' + two);

  // 조각이 아래 칸으로 돌아가는 중에 돌려도 칸 가운데에 그려진다
  await start(p, base, 52);
  await p.evaluate(() => { const s = window.__decalco.st(); s.pieces.forEach((q, i) => { if (i < 2) { q.loc = 'board'; q.x = 1 + i * 5; q.y = 3; } }); document.getElementById('btn-reset').click(); });
  await sleep(40);
  const off = await p.evaluate(async () => {
    const s = window.__decalco.st(), L = window.__decalco.L(), P = window.Puzzle, long = (q) => { const z = P.size(q.cells); return Math.abs(z.w - z.h); };
    const q = s.selected = s.pieces.reduce((m, x) => (long(x) > long(m) ? x : m));
    document.getElementById('btn-rotate').click(); await new Promise((r) => setTimeout(r, 500));
    const k = L.slots[q.slot], z = P.size(q.cells);
    return Math.hypot(q.vis.tx + z.w * q.vis.sc / 2 - k.x - k.w / 2, q.vis.ty + z.h * q.vis.sc / 2 - k.y - k.h / 2);
  });
  if (off > 1) throw new Error('돌린 조각이 칸에서 어긋남: ' + off.toFixed(0) + 'px');
  await ctx.close();
});

it('키보드 조작 (PC)', async ({ browser, base }) => {
  const ctx = await browser.newContext(PC); const p = await ctx.newPage();
  await start(p, base, 45);
  if (!(await p.isVisible('.kbd-help'))) throw new Error('PC인데 키보드 안내가 안 보임');
  const s = await G(p).st();
  const ai = s.pieces.findIndex((x) => x.answer), bi = s.pieces.findIndex((x, i) => x.answer && i !== ai);
  const sol = await p.evaluate(([a, b]) => { const P = window.Puzzle;
    for (let f = 0; f < 2; f++) for (let r = 0; r < 4; r++) { let c = b; if (f) c = P.flip(c); for (let k = 0; k < r; k++) c = P.rotate(c);
      const sa = P.size(a), sb = P.size(c);
      for (let dy = -sb.h; dy <= sa.h; dy++) for (let dx = -sb.w; dx <= sa.w; dx++) { const x = P.combine(a, c, dx, dy); if (!x.overlap && x.touching && P.symmetryAxes(x.cells).length) return { f, r, dx, dy }; } } },
  [s.pieces[ai].cells, s.pieces[bi].cells]);
  await p.keyboard.press(String(ai + 1)); await sleep(250); // 숫자 키 = 아래 칸 번호 (조각 순서와 같음)
  await p.keyboard.press(String(bi + 1)); await sleep(250);
  for (let k = 0; k < sol.f; k++) { await p.keyboard.press('f'); await sleep(250); }
  for (let k = 0; k < sol.r; k++) { await p.keyboard.press('r'); await sleep(250); }
  await sleep(250);
  const now = await G(p).st();
  const mx = Math.round(now.pieces[ai].x + sol.dx - now.pieces[bi].x), my = Math.round(now.pieces[ai].y + sol.dy - now.pieces[bi].y);
  for (let k = 0; k < Math.abs(mx); k++) { await p.keyboard.press(mx > 0 ? 'ArrowRight' : 'ArrowLeft'); await sleep(50); }
  for (let k = 0; k < Math.abs(my); k++) { await p.keyboard.press(my > 0 ? 'ArrowDown' : 'ArrowUp'); await sleep(50); }
  await sleep(200); await p.keyboard.press('Enter'); await sleep(1500);
  if (await p.textContent('#result-title') !== '대칭 완성') throw new Error('키보드로 못 풂: ' + await p.textContent('#toast'));
  await ctx.close();
  // 폰에서는 안내가 숨겨짐
  const m = await browser.newContext(PHONE); const mp = await m.newPage();
  await start(mp, base, 22);
  if (await mp.isVisible('.kbd-help')) throw new Error('폰에서 키보드 안내가 보임');
  await m.close();
});

it('안드로이드 뒤로가기 (가짜 Capacitor)', async ({ browser, base }) => {
  const ctx = await browser.newContext(PHONE);
  await ctx.addInitScript(() => { window.__exit = 0; window.Capacitor = { Plugins: { App: { addListener: (ev, fn) => { window.__back = fn; }, exitApp: () => { window.__exit++; } } } }; });
  const p = await ctx.newPage();
  await start(p, base, 5);
  const screen = () => p.evaluate(() => document.querySelector('.screen.active').id + (window.__exit ? '+exit' : ''));
  await p.evaluate(() => window.__back()); await sleep(150);
  if (await screen() !== 'title') throw new Error('게임에서 뒤로 → ' + await screen());
  await p.evaluate(() => window.__back()); await sleep(150);
  if (await screen() !== 'title+exit') throw new Error('타이틀에서 뒤로 → ' + await screen());
  await ctx.close();
});

it('타이틀: 이어서 하기만, 게임 방법 예시 5개(미리 보기 포함)는 진행에 영향 없음', async ({ phone, base }) => {
  const p = await phone();
  await p.goto(base + '?e2e');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('mirror.level', '85'); localStorage.setItem('mirror.tutorial', 'true'); localStorage.setItem('mirror.hints', '4'); localStorage.setItem('mirror.stars', '{"3":2}'); });
  await p.reload();
  if (await p.evaluate(() => document.querySelectorAll('#chapters button').length)) throw new Error('챕터 버튼이 보임');
  for (const ch of [2, 3]) {
    await p.click('#btn-howto'); await sleep(200);
    const n = await p.evaluate(() => document.querySelectorAll('#howto-list button').length);
    if (n !== 5) throw new Error('연습 목록 ' + n + '개');
    await p.evaluate((i) => document.querySelectorAll('#howto-list button')[i].click(), ch - 1); await sleep(250);
    await closeCards(p);
    const t = await solve(p);
    if (t !== '연습 완료!') throw new Error(`연습 ${ch}: ${t}`);
    await p.click('#btn-next'); await sleep(250);
  }
  const after = await p.evaluate(() => [localStorage.getItem('mirror.level'), localStorage.getItem('mirror.hints'), localStorage.getItem('mirror.stars')].join('|'));
  if (after !== '85|4|{"3":2}') throw new Error('연습 후 저장값이 바뀜: ' + after);
  // 1챕터만 진행 중이어도 5개 챕터 예시가 모두 보이고, 안 간 챕터는 '미리 보기'
  await p.evaluate(() => localStorage.setItem('mirror.level', '5')); await p.reload();
  await p.click('#btn-howto'); await sleep(200);
  const labels = await p.evaluate(() => [...document.querySelectorAll('#howto-list button')].map((x) => x.textContent));
  if (labels.length !== 5 || !labels[4].includes('미리 보기') || labels[0].includes('미리 보기')) throw new Error('예시 목록: ' + labels.join(' / '));
  await p.evaluate(() => document.querySelectorAll('#howto-list button')[3].click()); await sleep(250); // 아직 안 간 4챕터(대각선)
  await closeCards(p);
  if ((await solve(p)) !== '연습 완료!') throw new Error('미리 보기 연습(대각선)을 못 풂');
  await p.click('#btn-next'); await sleep(200);
  if (await p.evaluate(() => localStorage.getItem('mirror.level')) !== '5') throw new Error('미리 보기 연습 후 진행이 바뀜');
});

it('효과음이 상황마다 난다', async ({ phone, base }) => {
  const p = await phone();
  await start(p, base, 2);
  await p.evaluate(() => { window.__snd = []; const o = window.Sound.play; window.Sound.play = (n, a, d) => { window.__snd.push(n); return o(n, a, d); }; });
  await solve(p);
  const log = await p.evaluate(() => window.__snd);
  for (const n of ['pick', 'snap', 'win']) if (!log.includes(n)) throw new Error('소리 없음: ' + n + ' / ' + log.join(','));
});

it('웹 빌드(PWA): 설치 정보, 오프라인, 다른 페이지는 가로채지 않음', async ({ browser, webBase }) => {
  const ctx = await browser.newContext(PHONE); const p = await ctx.newPage();
  await p.goto(webBase);
  const m = await p.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const j = await (await fetch(l.href)).json();
    const st = await Promise.all(j.icons.map(async (i) => (await fetch(new URL(i.src, l.href))).status)); return { name: j.name, short: j.short_name, icons: st }; });
  if (m.short !== '데칼코' || m.icons.some((s) => s !== 200)) throw new Error('manifest: ' + JSON.stringify(m));
  await p.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 15000 });
  await sleep(1200); await p.reload(); await sleep(500);
  if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) throw new Error('서비스 워커가 페이지를 안 맡음');
  await ctx.setOffline(true);
  await p.reload(); await sleep(500);
  if (await p.textContent('#title h1') !== '데칼코') throw new Error('오프라인에서 안 열림');
  await p.click('#btn-start'); await sleep(400);
  if (!(await p.evaluate(() => document.querySelectorAll('#stage .piece').length))) throw new Error('오프라인에서 플레이 안 됨');
  await ctx.setOffline(false);
  await p.goto(webBase + 'privacy.html'); await sleep(300);
  if (!/개인정보처리방침/.test(await p.textContent('h1'))) throw new Error('개인정보처리방침 대신 다른 화면');
  await ctx.close();
});

// ---------- 실행 ----------
// 다른 스크립트(scripts/store-shots.js)가 도우미만 빌려 쓸 수 있게
module.exports = { serve, G, start, solve, drag, pointOf, closeCards, sleep, ROOT };
if (require.main === module) (async () => {
  const filter = process.argv.slice(2);
  const list = scenarios.filter((s) => !filter.length || filter.some((f) => s.name.includes(f)));
  // 웹 빌드를 만들어 /decalco/ 에 붙인다 (개인정보처리방침은 홈페이지 저장소에 있으니 시험용 한 장을 넣는다)
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-web.js'), 'web'], { stdio: 'ignore' });
  const dist = path.join(ROOT, 'dist-web');
  fs.writeFileSync(path.join(dist, 'privacy.html'), '<!doctype html><meta charset="utf-8"><h1>데칼코 개인정보처리방침 (시험용)</h1>');
  const srv = await serve({ '/game/': ROOT, '/decalco/': dist });
  const origin = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  let failed = 0;
  for (const s of list) {
    const ctxs = [];
    const phone = async () => { const c = await browser.newContext(PHONE); ctxs.push(c); const pg = await c.newPage(); pg.on('pageerror', (e) => pageErrors.push(e.message)); return pg; };
    const pageErrors = [];
    const t0 = Date.now();
    try {
      await s.fn({ browser, phone, base: origin + '/game/', webBase: origin + '/decalco/' });
      if (pageErrors.length) throw new Error('페이지 오류: ' + pageErrors.join(' / '));
      console.log(`✓ ${s.name} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    } catch (e) {
      failed++;
      console.log(`✗ ${s.name}\n    ${e.message}`);
    }
    for (const c of ctxs) await c.close().catch(() => {});
  }
  await browser.close(); srv.close();
  console.log(failed ? `\n실패 ${failed} / ${list.length}` : `\n모두 통과 (${list.length}개)`);
  process.exit(failed ? 1 : 0);
})();
