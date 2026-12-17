// 퍼즐 로직: 도형(칸 집합) 변환, 대칭 판정, 문제 생성.
// 도형은 [[x, y], ...] 정수 칸 목록. 화면에는 격자를 보여주지 않지만 판정은 칸 단위로 정확하게 한다.
(function (root) {
  'use strict';

  const key = (x, y) => x + ',' + y;

  function normalize(cells) {
    let mx = Infinity, my = Infinity;
    for (const [x, y] of cells) { if (x < mx) mx = x; if (y < my) my = y; }
    return cells.map(([x, y]) => [x - mx, y - my])
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }

  function size(cells) {
    let w = 0, h = 0;
    for (const [x, y] of cells) { if (x + 1 > w) w = x + 1; if (y + 1 > h) h = y + 1; }
    return { w, h };
  }

  // 화면 좌표(y 아래쪽) 기준 시계방향 90도
  const rotate = (cells) => normalize(cells.map(([x, y]) => [-y, x]));
  const flip = (cells) => normalize(cells.map(([x, y]) => [-x, y]));
  const canon = (cells) => normalize(cells).map((c) => c.join(',')).join(';');

  function orientations(cells) {
    const out = [], seen = new Set();
    let c = normalize(cells);
    for (let f = 0; f < 2; f++) {
      for (let r = 0; r < 4; r++) {
        const k = canon(c);
        if (!seen.has(k)) { seen.add(k); out.push(c); }
        c = rotate(c);
      }
      c = flip(c);
    }
    return out;
  }

  const congruent = (a, b) => {
    if (a.length !== b.length) return false;
    const kb = canon(b);
    return orientations(a).some((o) => canon(o) === kb);
  };

  function isConnected(cells) {
    if (!cells.length) return false;
    const set = new Set(cells.map(([x, y]) => key(x, y)));
    const seen = new Set([key(...cells[0])]);
    const stack = [cells[0]];
    while (stack.length) {
      const [x, y] = stack.pop();
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = key(nx, ny);
        if (set.has(k) && !seen.has(k)) { seen.add(k); stack.push([nx, ny]); }
      }
    }
    return seen.size === cells.length;
  }

  // 대칭축 목록: v 세로, h 가로, d 대각선(↘), a 반대 대각선(↙)
  function symmetryAxes(cells) {
    const n = normalize(cells);
    const set = new Set(n.map(([x, y]) => key(x, y)));
    const { w, h } = size(n);
    const test = (f) => n.every(([x, y]) => set.has(key(...f(x, y))));
    const axes = [];
    if (test((x, y) => [w - 1 - x, y])) axes.push('v');
    if (test((x, y) => [x, h - 1 - y])) axes.push('h');
    if (w === h) {
      if (test((x, y) => [y, x])) axes.push('d');
      if (test((x, y) => [w - 1 - y, w - 1 - x])) axes.push('a');
    }
    return axes;
  }

  // b를 a 기준 (dx, dy)만큼 옮겨 붙였을 때
  function combine(a, b, dx, dy) {
    const set = new Set(a.map(([x, y]) => key(x, y)));
    const cells = a.slice();
    let overlap = false, touching = false;
    for (const [x, y] of b) {
      const px = x + dx, py = y + dy;
      if (set.has(key(px, py))) overlap = true;
      cells.push([px, py]);
    }
    if (!overlap) {
      for (const [x, y] of b) {
        const px = x + dx, py = y + dy;
        if (set.has(key(px + 1, py)) || set.has(key(px - 1, py)) ||
            set.has(key(px, py + 1)) || set.has(key(px, py - 1))) { touching = true; break; }
      }
    }
    return { cells, overlap, touching };
  }

  // mode: 'none' 지금 방향 그대로, 'rotate' 회전만, 'flip' 회전+뒤집기
  function canFormSymmetric(a, b, mode) {
    const sa = size(a);
    let opts;
    if (mode === 'none') opts = [normalize(b)];
    else if (mode === 'rotate') { opts = []; let c = normalize(b); for (let r = 0; r < 4; r++) { opts.push(c); c = rotate(c); } }
    else opts = orientations(b);
    for (const o of opts) {
      const sb = size(o);
      for (let dy = -sb.h; dy <= sa.h; dy++) {
        for (let dx = -sb.w; dx <= sa.w; dx++) {
          const r = combine(a, o, dx, dy);
          if (!r.overlap && r.touching && symmetryAxes(r.cells).length) return true;
        }
      }
    }
    return false;
  }

  // 시드가 있는 난수
  function rng(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

  function neighbors(cells, filter) {
    const set = new Set(cells.map(([x, y]) => key(x, y)));
    const out = new Map();
    for (const [x, y] of cells) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = key(nx, ny);
        if (!set.has(k) && !out.has(k) && (!filter || filter(nx, ny))) out.set(k, [nx, ny]);
      }
    }
    return [...out.values()];
  }

  function mirrorFn(axis, n) {
    return {
      v: (x, y) => [n - 1 - x, y],
      h: (x, y) => [x, n - 1 - y],
      d: (x, y) => [y, x],
      a: (x, y) => [n - 1 - y, n - 1 - x],
    }[axis];
  }

  function makeSymmetric(rand, n, axis, minSize, maxSize) {
    const mirror = mirrorFn(axis, n);
    const inside = (x, y) => x >= 0 && y >= 0 && x < n && y < n;
    for (let t = 0; t < 400; t++) {
      const half = Math.ceil((minSize + Math.floor(rand() * (maxSize - minSize + 1))) / 2);
      let cells = [[Math.floor(rand() * n), Math.floor(rand() * n)]];
      while (cells.length < half) {
        const nb = neighbors(cells, inside);
        if (!nb.length) break;
        cells.push(pick(rand, nb));
      }
      const set = new Map();
      for (const [x, y] of cells) {
        set.set(key(x, y), [x, y]);
        const [mx, my] = mirror(x, y);
        set.set(key(mx, my), [mx, my]);
      }
      const full = normalize([...set.values()]);
      const { w, h } = size(full);
      if (full.length < minSize || full.length > maxSize) continue;
      if (full.length === w * h) continue; // 그냥 직사각형은 재미없음
      if (!isConnected(full)) continue;
      if (!symmetryAxes(full).includes(axis)) continue;
      return full;
    }
    return null;
  }

  function cutInTwo(rand, full, allowCongruent) {
    const fullSet = new Set(full.map(([x, y]) => key(x, y)));
    const inFull = (x, y) => fullSet.has(key(x, y));
    for (let t = 0; t < 200; t++) {
      const target = Math.round(full.length * (0.35 + rand() * 0.3));
      let a = [pick(rand, full)];
      while (a.length < target) {
        const nb = neighbors(a, inFull);
        if (!nb.length) break;
        a.push(pick(rand, nb));
      }
      const aSet = new Set(a.map(([x, y]) => key(x, y)));
      const b = full.filter(([x, y]) => !aSet.has(key(x, y)));
      if (a.length < 3 || b.length < 3) continue;
      if (!isConnected(a) || !isConnected(b)) continue;
      if (!allowCongruent && congruent(a, b)) continue;
      return [normalize(a), normalize(b)];
    }
    return null;
  }

  // 정답 조각을 조금 바꾼 오답 조각
  function mutate(rand, piece, steps) {
    let cells = normalize(piece);
    for (let t = 0; t < 100; t++) {
      let c = cells.slice();
      for (let s = 0; s < steps; s++) {
        const removable = c.filter((cell) => isConnected(c.filter((o) => o !== cell)));
        const rm = pick(rand, removable);
        const rest = c.filter((o) => o !== rm);
        const add = pick(rand, neighbors(rest).filter(([x, y]) => !(x === rm[0] && y === rm[1])));
        if (!add) break;
        c = normalize(rest.concat([add]));
      }
      if (isConnected(c) && !congruent(c, piece)) return c;
    }
    return null;
  }

  function randomPiece(rand, n, count) {
    let cells = [[0, 0]];
    while (cells.length < count) {
      cells.push(pick(rand, neighbors(cells, (x, y) => Math.abs(x) < n && Math.abs(y) < n)));
    }
    return normalize(cells);
  }

  // 무한 모드(101단계~): 20단계 묶음마다 테마가 차례로 돈다. 한 바퀴(6묶음 = 120단계)마다 모양이 조금 커지고(최대 22~26칸), 그 뒤로는 테마만 돈다.
  // 크기를 무작정 키우면 폰에서 보기·끌기만 힘들어지므로, 난이도는 테마(규칙·시간·같은 색)와 묶음 안 흐름(3조각 → 4조각 → 보스)으로 준다.
  const ALL_AXES = ['v', 'h', 'd', 'a'];
  const THEMES = [
    { id: 'rotate', name: '회전', axes: ['v', 'h'], rotate: true, flip: false, sameColor: false, time: 0, size: 0 },
    { id: 'flip', name: '뒤집기', axes: ['v', 'h'], rotate: true, flip: true, sameColor: false, time: 0, size: 0 },
    { id: 'diag', name: '대각선', axes: ['d', 'a', 'd', 'a', 'v', 'h'], rotate: true, flip: true, sameColor: true, time: 0, size: 0 },
    { id: 'speed', name: '스피드', axes: ALL_AXES, rotate: true, flip: true, sameColor: false, time: 45, size: -2 },
    { id: 'rest', name: '휴식', axes: ALL_AXES, rotate: true, flip: true, sameColor: false, time: 0, size: -2 },
    { id: 'master', name: '마스터', axes: ALL_AXES, rotate: true, flip: true, sameColor: true, time: 60, size: 0 },
  ];
  const themeOf = (level) => (level > 100 ? THEMES[Math.floor((level - 101) / 20) % THEMES.length] : null);

  function infiniteConfig(level) {
    const step = (level - 1) % 20;
    const block = Math.floor((level - 101) / 20); // 0부터
    const theme = THEMES[block % THEMES.length];
    const grow = Math.min(4, Math.floor(block / THEMES.length)); // 한 바퀴마다 +1, 최대 4
    const boss = step === 19;
    const cfg = {
      level, chapter: 6, step, boss, theme: theme.id, themeName: theme.name,
      n: grow === 0 ? 6 : grow <= 2 ? 7 : 8,
      min: 14 + grow * 2 + theme.size, max: 18 + grow * 2 + theme.size,
      axes: theme.axes, rotate: theme.rotate, flip: theme.flip, sameColor: theme.sameColor,
      wrong: theme.id === 'rest' || step < 5 ? 'mid' : 'near',
      time: theme.time,
      pieces: step < 5 && !boss ? 3 : 4,
      allowCongruent: false,
    };
    if (boss) { cfg.min += 2; cfg.max += 2; cfg.wrong = 'near'; if (cfg.time) cfg.time -= 5; }
    return cfg;
  }

  function levelConfig(level) {
    if (level > 100) return infiniteConfig(level);
    const chapter = Math.ceil(level / 20);
    const step = (level - 1) % 20; // 챕터 안 위치 0~19
    const boss = step === 19;
    const base = {
      1: { n: 5, min: 7, max: 10, axes: ['v'], rotate: false, flip: false, wrong: 'far', sameColor: false, time: 0 },
      2: { n: 5, min: 9, max: 12, axes: ['v', 'h'], rotate: true, flip: false, wrong: step < 10 ? 'far' : 'mid', sameColor: false, time: 0 },
      3: { n: 5, min: 10, max: 13, axes: ['v', 'h'], rotate: true, flip: true, wrong: 'mid', sameColor: false, time: 0 },
      4: { n: 6, min: 12, max: 16, axes: ['d', 'a', 'd', 'a', 'v', 'h'], rotate: true, flip: true, wrong: step < 5 ? 'mid' : 'near', sameColor: true, time: 0 },
      5: { n: 6, min: 14, max: 18, axes: ['v', 'h', 'd', 'a'], rotate: true, flip: true, wrong: 'near', sameColor: true, time: 60 },
    }[chapter];
    const cfg = Object.assign({ level, chapter, step, boss }, base);
    // 조각 수: 챕터마다 2개(정답만) → 3개(가짜 1) → 4개(가짜 2)로 늘어난다. 보스는 4개
    cfg.pieces = boss ? 4 : step < 6 ? 2 : step < 13 ? 3 : 4;
    if (chapter === 1 && step < 5) cfg.min = 6, cfg.max = 9;
    if (boss) { cfg.min += 2; cfg.max += 2; cfg.wrong = 'near'; if (cfg.time) cfg.time = 45; }
    cfg.allowCongruent = chapter === 1 && step < 5;
    return cfg;
  }

  // 돌리거나 뒤집어도 같은 모양이면 같은 값 (모양 겹침 확인용)
  const shapeKey = (cells) => orientations(cells).map(canon).sort()[0];

  // avoid: 이 모양들(shapeKey)과 같은 완성 모양은 만들지 않는다
  function generate(level, seed, avoid) {
    const cfg = levelConfig(level);
    const rand = rng(seed);
    for (let t = 0; t < 300; t++) {
      const axis = pick(rand, cfg.axes);
      const full = makeSymmetric(rand, cfg.n, axis, cfg.min, cfg.max);
      if (!full) continue;
      if (avoid && avoid.has(shapeKey(full))) continue;
      const parts = cutInTwo(rand, full, cfg.allowCongruent);
      if (!parts) continue;
      const [a, b] = parts;
      const wrongs = [], need = cfg.pieces - 2;
      for (let k = 0; k < need; k++) {
        const src = (k === 0) === (rand() < 0.5) ? a : b; // 가짜를 어느 정답 조각을 닮게 만들지
        const d = cfg.wrong === 'far'
          ? randomPiece(rand, cfg.n, src.length + (rand() < 0.5 ? 0 : 1))
          : mutate(rand, src, cfg.wrong === 'near' ? 1 : 2);
        if (d) wrongs.push(d);
      }
      if (wrongs.length < need) continue;
      const shuffleOrient = (cells) => {
        let c = cells;
        if (cfg.flip && rand() < 0.5) c = flip(c);
        if (cfg.rotate) { const r = Math.floor(rand() * 4); for (let i = 0; i < r; i++) c = rotate(c); }
        return c;
      };
      const all = [a, b, ...wrongs].map(shuffleOrient);
      const mode = cfg.flip ? 'flip' : cfg.rotate ? 'rotate' : 'none';
      let ok = true;
      for (let i = 0; i < all.length && ok; i++) {
        for (let j = i + 1; j < all.length && ok; j++) {
          if (i === 0 && j === 1) continue;
          if (congruent(all[i], all[j]) || canFormSymmetric(all[i], all[j], mode)) ok = false;
        }
      }
      if (!ok) continue;
      const pieces = all.map((cells, i) => ({ id: i, cells, answer: i < 2 }));
      for (let i = pieces.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
      }
      return { cfg, axis, full, pieces };
    }
    throw new Error('puzzle generation failed for level ' + level);
  }

  // ---------- 단계별 문제 (같은 단계는 늘 같은 문제, 같은 챕터 안에서는 완성 모양이 겹치지 않게) ----------
  const seedFor = (level, attempt) => level * 7919 + attempt * 104729 + 17;
  // 다른 챕터의 단계와 완성 모양이 겹치던 단계는 씨앗 번호를 이만큼 밀어 다른 문제로 바꾼다 (1~1000단계 기준).
  // scripts/dedup-levels.js 가 만든 표. 손으로 고치지 않는다. 바꾸면 모든 사람의 문제가 바뀐다 (test 의 지문 검사가 막음).
  const SEED_SHIFT = {"22":1,"23":1,"27":1,"28":2,"32":1,"33":2,"36":1,"39":1,"41":1,"43":2,"44":1,"45":1,"46":1,"56":1,"59":1,"98":1,"118":1,"127":1,"128":1,"131":1,"134":3,"136":1,"142":1,"155":1,"191":1,"194":1,"202":1,"203":1,"211":1,"212":2,"217":1,"263":1,"281":2,"306":1,"322":1,"329":1,"335":1,"350":1,"362":1,"381":1,"412":1,"421":1,"427":1,"433":1,"443":1,"561":1,"609":1,"733":1,"805":1,"876":1,"881":1,"893":1,"895":1,"902":1,"913":1,"944":1,"953":1,"957":1,"978":1};
  const blockStart = (level) => level - ((level - 1) % 20); // 챕터(무한 모드는 20단계 묶음) 첫 단계
  const cache = new Map();
  // 단계별 완성 모양 값(shapeKey)을 기기에 저장해 두는 곳 (게임이 setKeyStore 로 넣어 준다).
  // 값은 계산하면 늘 같으므로 저장은 속도만 빠르게 할 뿐 문제 내용은 바꾸지 않는다.
  let keyStore = null;
  function levelKey(lv) {
    const saved = keyStore && keyStore.get(lv);
    if (saved) return saved;
    return shapeKey(puzzleFor(lv, 0).puzzle.full); // puzzleFor 가 저장까지 한다
  }

  // attempt 번째 문제를 만든다. 같은 묶음의 앞 단계들(각각 0번째 문제)과 이 단계의 앞선 시도들과는 완성 모양이 다르다.
  // 만들기에 실패하면 다음 시도 번호로 넘어가며, 실제로 쓴 번호를 attempt 로 돌려준다.
  function puzzleFor(level, attempt) {
    attempt = attempt || 0;
    const key = level + ':' + attempt;
    if (cache.has(key)) return cache.get(key);
    const own = new Set();   // 이 단계의 앞선 시도들
    for (let a = 0; a < attempt; a++) own.add(shapeKey(puzzleFor(level, a).puzzle.full));
    const all = new Set(own); // + 같은 묶음의 앞 단계들
    for (let lv = blockStart(level); lv < level; lv++) all.add(levelKey(lv));
    const near = new Set(own); // + 바로 앞 단계만
    if (level > blockStart(level)) near.add(levelKey(level - 1));
    // 겹치지 않는 모양이 바닥나면 조건을 차례로 푼다 (게임은 지금 attempt 0만 쓰고, 생성 실패 때만 다음 번호로 넘어간다)
    let res = null;
    for (const avoid of [all, near, null]) {
      for (let a = attempt; a < attempt + 6 && !res; a++) {
        try { res = { puzzle: generate(level, seedFor(level, a + (SEED_SHIFT[level] || 0)), avoid), attempt: a }; } catch (e) { /* 다음 번호로 */ }
      }
      if (res) break;
    }
    if (!res) throw new Error('puzzle generation failed for level ' + level);
    cache.set(key, res);
    if (attempt === 0 && keyStore) keyStore.set(level, shapeKey(res.puzzle.full));
    return res;
  }
  const setKeyStore = (s) => { keyStore = s; };
  const forget = (level) => { for (const k of [...cache.keys()]) if (k.startsWith(level + ':')) cache.delete(k); }; // dedup-levels.js 전용

  // ---------- 게임 방법 연습 문제 (챕터마다 가장 쉬운 예시 하나, 고정) ----------
  // 생성기로 수천 개를 만들어 조건(회전: 돌려야 풀림, 뒤집기: 뒤집어야 풀림, 대각선: 대각선 대칭으로만 풀림)에
  // 맞는 것 중 조각이 가장 작은 문제를 골라 박아 두었다. [조각 칸 목록, 정답이면 1]
  const PRACTICE = {"1":{"axis":"v","pieces":[[[[0,0],[0,1],[0,2]],1],[[[0,0],[1,0],[2,0]],1]]},"2":{"axis":"h","pieces":[[[[0,0],[0,1],[0,2],[1,2],[1,3],[1,4]],1],[[[0,0],[1,0],[2,0]],1],[[[0,0],[1,0],[0,1],[1,1]],0]]},"3":{"axis":"v","pieces":[[[[2,0],[2,1],[0,2],[1,2],[2,2],[0,3]],1],[[[0,0],[1,0],[2,0],[0,1],[2,1],[0,2]],0],[[[1,0],[0,1],[1,1],[0,2]],1],[[[0,0],[1,0],[0,1],[1,1]],0]]},"4":{"axis":"d","pieces":[[[[2,0],[2,1],[0,2],[1,2],[2,2]],1],[[[0,0],[0,1],[1,1],[2,1],[1,2]],0],[[[2,0],[3,0],[1,1],[2,1],[0,2],[1,2],[0,3]],1],[[[0,0],[0,1],[0,2],[0,3],[0,4]],0]]},"5":{"axis":"h","pieces":[[[[2,0],[2,1],[3,1],[0,2],[1,2],[2,2]],1],[[[0,0],[1,0],[2,0],[3,0]],0],[[[1,0],[2,0],[0,1],[1,1]],1],[[[0,0],[1,0],[1,1],[1,2],[1,3],[2,3]],0]]}};
  const PRACTICE_LEVEL = { 1: 1, 2: 21, 3: 41, 4: 61, 5: 81 }; // 규칙(회전·뒤집기·색·시간)은 그 챕터 첫 단계와 같게
  function practicePuzzle(ch) {
    const d = PRACTICE[ch];
    const cfg = Object.assign(levelConfig(PRACTICE_LEVEL[ch]), { practice: ch, boss: false, pieces: d.pieces.length });
    if (cfg.time) cfg.time = 60;
    const pieces = d.pieces.map(([cells, ans], i) => ({ id: i, cells: normalize(cells), answer: !!ans }));
    return { cfg, axis: d.axis, full: null, pieces };
  }

  const api = { normalize, size, rotate, flip, canon, orientations, congruent, isConnected,
    symmetryAxes, combine, canFormSymmetric, levelConfig, generate, shapeKey, seedFor, puzzleFor, setKeyStore, SEED_SHIFT, forget, THEMES, themeOf, blockStart, practicePuzzle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puzzle = api;
})(this);
