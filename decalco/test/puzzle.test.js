// 퍼즐 규칙 검사 (npm test). 화면 없이 src/puzzle.js 만 검사한다. 추가 설치 없음 (node:test).
// 기본은 1~200단계. 전체(1~620)는 npm run test:full
// 규칙이 바뀌면 이 테스트와 docs/decisions.md 를 같이 고친다.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const SRC = path.join(__dirname, '..', 'src', 'puzzle.js');
const fresh = () => { delete require.cache[require.resolve(SRC)]; return require(SRC); };
const P = fresh();
// npm run test:full 이면 1~620 (Windows에서도 되도록 환경변수 대신 npm 스크립트 이름으로 구분)
const MAX = process.env.FULL || process.env.npm_lifecycle_event === 'test:full' ? 620 : 200;
const modeOf = (cfg) => (cfg.flip ? 'flip' : cfg.rotate ? 'rotate' : 'none');
// 챕터마다 1~6단계 2개, 7~13단계 3개, 14~20단계 4개. 보스(20단계)는 4개. 무한 모드는 묶음마다 1~5단계 3개, 나머지 4개
const expectedPieces = (level) => { const step = (level - 1) % 20;
  if (step === 19) return 4; if (level > 100) return step < 5 ? 3 : 4; return step < 6 ? 2 : step < 13 ? 3 : 4; };

// 1~MAX 단계를 한 번씩 만들어 둔다 (테스트끼리 같이 씀)
const levels = [];
for (let lv = 1; lv <= MAX; lv++) levels.push({ lv, ...P.puzzleFor(lv, 0) });

test('모든 단계가 만들어지고, 정답 두 조각으로 대칭을 만들 수 있다', () => {
  for (const { lv, puzzle } of levels) {
    const ans = puzzle.pieces.filter((p) => p.answer);
    assert.equal(ans.length, 2, `${lv}단계 정답 조각 수`);
    assert.ok(P.canFormSymmetric(ans[0].cells, ans[1].cells, modeOf(puzzle.cfg)), `${lv}단계를 풀 수 없음`);
  }
});

test('정답 조합은 하나뿐이다 (가짜 조각이 들어간 조합으로는 대칭이 안 된다)', () => {
  for (const { lv, puzzle } of levels) {
    const ps = puzzle.pieces, mode = modeOf(puzzle.cfg);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      if (ps[i].answer && ps[j].answer) continue;
      assert.ok(!P.canFormSymmetric(ps[i].cells, ps[j].cells, mode), `${lv}단계: 조각 ${i}+${j}로도 풀림`);
    }
  }
});

test('조각 수: 챕터마다 2개 → 3개 → 4개 (보스·무한은 4개)', () => {
  for (const { lv, puzzle } of levels) {
    assert.equal(puzzle.pieces.length, expectedPieces(lv), `${lv}단계 조각 수`);
  }
});

test('같은 챕터(무한 모드는 20단계 묶음) 안에서 완성 모양이 겹치지 않는다', () => {
  const seen = new Map();
  for (const { lv, puzzle } of levels) {
    const block = P.blockStart(lv), key = P.shapeKey(puzzle.full);
    if (!seen.has(block)) seen.set(block, new Map());
    const prev = seen.get(block).get(key);
    assert.equal(prev, undefined, `${lv}단계 모양이 ${prev}단계와 같음`);
    seen.get(block).set(key, lv);
  }
});

test('다른 챕터끼리도 완성 모양이 겹치지 않는다 (SEED_SHIFT 표)', () => {
  const seen = new Map();
  for (const { lv, puzzle } of levels) {
    const key = P.shapeKey(puzzle.full), prev = seen.get(key);
    assert.equal(prev, undefined, `${lv}단계 모양이 ${prev}단계와 같음 (scripts/dedup-levels.js 참고)`);
    seen.set(key, lv);
  }
});

// 문제 지문: 1~MAX단계 문제 전체(모양·축·자른 조각·놓인 방향·가짜·섞인 순서)를 한 줄로 줄인 값.
// 이게 바뀌면 모든 사람이 풀던 문제가 바뀐다는 뜻. 일부러 바꾼 거면 사용자에게 알리고, 새 값을 넣고, decisions.md 에 적는다.
// 100 = 본편(1~100단계)만, 200·620 = 무한 모드 일부까지
const FINGERPRINT = { 100: 'f1cd3142ef3c5bcd', 200: '23828fccca93f8d9', 620: 'f2a4557699efc628' };
test('문제 지문이 그대로다 (출시된 문제가 몰래 바뀌지 않게)', () => {
  const hash = (n) => { const h = require('crypto').createHash('sha256');
    for (const { puzzle } of levels.slice(0, n)) h.update(JSON.stringify(puzzle) + '\n'); return h.digest('hex').slice(0, 16); };
  assert.equal(hash(100), FINGERPRINT[100], '본편 1~100단계 문제가 바뀌었습니다');
  assert.equal(hash(MAX), FINGERPRINT[MAX], `1~${MAX}단계 문제가 바뀌었습니다`);
});

test('같은 단계는 언제 열어도 같은 문제 (캐시·저장소 없이 다시 만들어도 같다)', () => {
  const P2 = fresh();
  for (const lv of [1, 7, 20, 21, 45, 99, 100, 101, 133].filter((x) => x <= MAX)) {
    assert.deepEqual(P2.puzzleFor(lv, 0).puzzle, levels[lv - 1].puzzle, `${lv}단계가 달라짐`);
  }
});

test('저장된 모양 값(setKeyStore)이 있어도 문제는 같다', () => {
  const mem = {};
  const A = fresh(); A.setKeyStore({ get: (l) => mem[l], set: (l, k) => { mem[l] = k; } });
  for (let lv = 41; lv <= 60 && lv <= MAX; lv++) A.puzzleFor(lv, 0);
  const B = fresh(); B.setKeyStore({ get: (l) => mem[l], set: () => {} });
  const lv = Math.min(60, MAX);
  assert.deepEqual(B.puzzleFor(lv, 0).puzzle, levels[lv - 1].puzzle);
});

test('보스(각 챕터 20단계)와 제한 시간 설정', () => {
  for (const ch of [1, 2, 3, 4, 5]) {
    const boss = P.levelConfig(ch * 20), first = P.levelConfig(ch * 20 - 19);
    assert.equal(boss.boss, true, `${ch}챕터 보스`);
    assert.equal(first.boss, false);
  }
  assert.equal(P.levelConfig(81).time, 60);
  assert.equal(P.levelConfig(100).time, 45);
  assert.equal(P.levelConfig(101).boss, false);
});

test('무한 모드: 20단계 묶음마다 테마가 차례로 돌고, 묶음 끝은 보스', () => {
  const order = P.THEMES.map((t) => t.id);
  assert.deepEqual(order, ['rotate', 'flip', 'diag', 'speed', 'rest', 'master']);
  for (let b = 0; b < 12; b++) {
    const first = P.levelConfig(101 + b * 20), last = P.levelConfig(120 + b * 20);
    assert.equal(first.theme, order[b % 6], `${101 + b * 20}단계 테마`);
    assert.equal(last.theme, first.theme, '묶음 안에서 테마가 같다');
    assert.equal(first.boss, false); assert.equal(last.boss, true, `${120 + b * 20}단계 보스`);
  }
  assert.equal(P.levelConfig(101).flip, false, '회전 묶음은 뒤집기 없음');
  assert.equal(P.levelConfig(161).time, 45, '스피드 묶음 45초');
  assert.equal(P.levelConfig(181).time, 0, '휴식 묶음은 시간 없음');
  assert.equal(P.levelConfig(201).time, 60, '마스터 묶음 60초');
  // 모양은 한 바퀴(120단계)마다 조금 커지다가 멈춘다 (폰에서 보기 좋게 최대 26칸, 보스 28칸)
  for (const lv of [101, 221, 581, 2000, 9999]) assert.ok(P.levelConfig(lv).max <= 28, `${lv}단계 모양 크기`);
  assert.equal(P.levelConfig(581).max, P.levelConfig(9941).max, '581단계부터는 크기 고정');
});

test('높은 단계도 빨리 만들어진다', () => {
  for (const lv of [380, 600, 1000, 5000]) {
    const cfg = P.levelConfig(lv);
    const t = Date.now();
    fresh().puzzleFor(lv, 0);
    assert.ok(Date.now() - t < 5000, `${lv}단계 생성이 너무 느림`);
  }
});

test('게임 방법 연습 문제: 풀 수 있고, 그 챕터의 기술이 꼭 필요하다', () => {
  const solveAxes = (a, b, mode) => {
    const opts = mode === 'flip' ? P.orientations(b) : mode === 'rotate' ? [0, 1, 2, 3].map((r) => { let c = b; for (let i = 0; i < r; i++) c = P.rotate(c); return c; }) : [b];
    const axes = [];
    for (const o of opts) { const sa = P.size(a), sb = P.size(o);
      for (let dy = -sb.h; dy <= sa.h; dy++) for (let dx = -sb.w; dx <= sa.w; dx++) {
        const r = P.combine(a, o, dx, dy); if (!r.overlap && r.touching) { const ax = P.symmetryAxes(r.cells); if (ax.length) axes.push(ax); } } }
    return axes;
  };
  for (const ch of [1, 2, 3, 4, 5]) {
    const g = P.practicePuzzle(ch), mode = modeOf(g.cfg), ps = g.pieces, ans = ps.filter((p) => p.answer);
    assert.equal(ps.length, [0, 2, 3, 4, 4, 4][ch], `연습 ${ch} 조각 수`);
    assert.ok(P.canFormSymmetric(ans[0].cells, ans[1].cells, mode), `연습 ${ch} 풀 수 없음`);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++)
      if (!(ps[i].answer && ps[j].answer)) assert.ok(!P.canFormSymmetric(ps[i].cells, ps[j].cells, mode), `연습 ${ch} 정답 외 조합`);
    const [a, b] = ans.map((p) => p.cells);
    if (ch === 2) assert.ok(!P.canFormSymmetric(a, b, 'none'), '회전 연습은 돌려야 풀려야 함');
    if (ch === 3) assert.ok(!P.canFormSymmetric(a, b, 'rotate'), '뒤집기 연습은 뒤집어야 풀려야 함');
    if (ch === 4) assert.ok(solveAxes(a, b, 'flip').every((ax) => ax.every((x) => x === 'd' || x === 'a')), '대각선 연습은 대각선으로만 풀려야 함');
    if (ch === 5) assert.equal(g.cfg.time, 60);
  }
});

test('테스트용 APK 서명은 저장소의 고정 키를 쓴다 (폰 업데이트 설치가 되도록)', () => {
  const gradle = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /storeFile file\('test-debug\.keystore'\)/);
  assert.match(gradle, /debug\s*{\s*signingConfig signingConfigs\.debug/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'android', 'app', 'test-debug.keystore')));
});

test('앱 ID와 이름', () => {
  const cap = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'capacitor.config.json'), 'utf8'));
  assert.equal(cap.appId, 'com.dhsayhoho.decalco');
  assert.equal(cap.appName, '데칼코');
  const gradle = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /applicationId "com\.dhsayhoho\.decalco"/);
});
