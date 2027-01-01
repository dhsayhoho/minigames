// 화면, 조작, 진행. 퍼즐 판정은 puzzle.js(window.Puzzle)가 한다.
(function () {
  'use strict';
  const P = window.Puzzle;
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = ['#7F77DD', '#5DCAA5', '#F0997B', '#E7A93B'];
  const SAME_COLOR = '#7F77DD';
  const SNAP_DIST = 1.6;   // 칸 단위. 이 거리 안이면 자석처럼 붙는다
  const MAX_HINTS = 9;

  const $ = (id) => document.getElementById(id);
  const PRACTICE_NAMES = { 1: '입문', 2: '회전', 3: '뒤집기', 4: '대각선', 5: '제한 시간' };
  const sfx = (name, arg, delay) => { if (window.Sound) window.Sound.play(name, arg, delay); };
  const stage = $('stage');

  const store = {
    get(k, d) { try { const v = localStorage.getItem('mirror.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mirror.' + k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
  };

  // 플레이한 단계의 완성 모양 값을 기억해 두면, 앱을 다시 켰을 때 앞 단계들을 다시 계산하지 않아 바로 열린다.
  // 문제 만드는 방식(또는 SEED_SHIFT)을 바꾸면 이름(shapes.vN)의 숫자를 올린다. 지금 묶음(20단계)과 바로 앞 묶음만 남긴다.
  const SHAPES = 'shapes.v5';
  P.setKeyStore({
    get: (lv) => store.get(SHAPES, {})[lv],
    set: (lv, k) => {
      const m = store.get(SHAPES, {}), keep = P.blockStart(lv) - 20;
      m[lv] = k;
      for (const x in m) if (+x < keep) delete m[x];
      store.set(SHAPES, m);
    },
  });

  let st = null;   // 현재 단계 상태
  let L = null;    // 화면 배치

  // ---------- 도형 그리기 ----------
  function outlinePath(cells) {
    const edges = new Map();
    const add = (x1, y1, x2, y2) => {
      const rev = x2 + ',' + y2 + '>' + x1 + ',' + y1;
      if (edges.has(rev)) edges.delete(rev);
      else edges.set(x1 + ',' + y1 + '>' + x2 + ',' + y2, [x1, y1, x2, y2]);
    };
    for (const [x, y] of cells) {
      add(x, y, x + 1, y); add(x + 1, y, x + 1, y + 1);
      add(x + 1, y + 1, x, y + 1); add(x, y + 1, x, y);
    }
    const from = new Map();
    for (const e of edges.values()) {
      const k = e[0] + ',' + e[1];
      if (!from.has(k)) from.set(k, []);
      from.get(k).push(e);
    }
    let d = '';
    const used = new Set();
    for (const start of edges.values()) {
      if (used.has(start)) continue;
      const pts = [];
      let e = start;
      while (e && !used.has(e)) {
        used.add(e);
        pts.push([e[0], e[1]]);
        e = (from.get(e[2] + ',' + e[3]) || []).find((n) => !used.has(n));
      }
      // 같은 방향으로 이어지는 점은 빼서 모서리를 깔끔하게
      const simple = pts.filter((p, i) => {
        const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
        return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
      });
      d += 'M' + simple.map((p) => p.join(' ')).join('L') + 'Z';
    }
    return d;
  }

  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  // ---------- 화면 전환 ----------
  const inGame = () => $('game').classList.contains('active');
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  }

  function levelName(level) {
    if (level > 100) return '무한 ' + (level - 100);
    return Math.ceil(level / 20) + '-' + (((level - 1) % 20) + 1);
  }

  function renderTitle() {
    const lv = store.get('level', 1);
    $('btn-start').textContent = lv > 1 ? '이어서 하기' : '시작하기';
    $('continue-label').textContent = lv > 1 ? levelName(lv) + ' 단계부터' : '';
    // 진행은 '이어서 하기'로만 한다 (이전 단계는 다시 못 푼다).
    // 주소 끝에 ?unlock 을 붙일 때만 시험용으로 챕터 버튼이 나온다
    const box = $('chapters');
    box.innerHTML = '';
    if (/[?&]unlock\b/.test(location.search)) {
      ['1 입문', '2 회전', '3 뒤집기', '4 대각선', '5 마스터', '무한'].forEach((name, i) => {
        const b = document.createElement('button');
        b.textContent = '(시험) ' + name;
        b.onclick = () => startLevel(i * 20 + 1);
        box.appendChild(b);
      });
    }
    show('title');
  }

  // ---------- 단계 시작 ----------
  function startLevel(level, attempt, opts) {
    attempt = attempt || 0;
    opts = opts || {};
    // 같은 단계는 늘 같은 문제, 같은 챕터 안에서는 완성 모양이 겹치지 않는다 (puzzle.js)
    // opts.practice: 게임 방법 연습 문제 (진행·별·힌트에 영향 없음)
    let res = null;
    try { res = opts.practice ? { puzzle: P.practicePuzzle(opts.practice), attempt: 0 } : P.puzzleFor(level, attempt); } catch (e) { res = null; }
    if (!res) { toast('문제를 만들지 못했어요. 다시 시도해 주세요'); return; }
    const puzzle = res.puzzle;
    attempt = res.attempt;
    const cfg = puzzle.cfg;
    stopTimer();
    st = {
      level, attempt, cfg, puzzle,
      pieces: puzzle.pieces.map((p, i) => ({
        id: p.id, answer: p.answer, cells: p.cells, start: p.cells, slot: i,
        color: cfg.sameColor ? SAME_COLOR : COLORS[i], loc: 'tray', x: 0, y: 0, gone: false,
      })),
      selected: null, wrong: 0, hintUsed: false, done: false,
      hint: { decoy: false, axis: false, orient: false, spot: false }, // 이 문제에서 쓴 힌트 단계
      startedAt: Date.now(), timeLeft: cfg.time, paused: false,
      tutorial: !!opts.practice || (level === 1 && (opts.tutorial || !store.get('tutorial', false))),
      practice: opts.practice || 0,
    };
    track('level_start');
    $('level-label').textContent = st.practice ? '연습 · ' + PRACTICE_NAMES[st.practice] : levelName(level) + (cfg.boss ? ' 보스' : cfg.themeName ? ' · ' + cfg.themeName : '');
    $('btn-rotate').disabled = !cfg.rotate;
    $('btn-flip').disabled = !cfg.flip;
    if (!maybeGrantFreeHint()) updateHint();
    $('overlay').classList.remove('show');
    show('game');
    layout();
    buildStage();
    const begin = () => {
      st.paused = false;
      st.startedAt = Date.now();
      startTimer();
      coachUpdate();
      const me = st;
      if (cfg.boss) setTimeout(() => { if (st === me) toast('보스 문제! 힌트를 쓸 수 없어요', 2200); }, 300);
      // 무한 모드: 20단계 묶음이 시작될 때 이번 테마를 알려 준다
      else if (cfg.theme && cfg.step === 0) setTimeout(() => { if (st === me) toast(themeIntro(cfg), 3000); }, 300);
      // 1챕터에서 조각이 처음 늘어날 때 한 번 알려 준다
      else if (cfg.chapter === 1 && (cfg.step === 6 || cfg.step === 13)) setTimeout(() => { if (st === me) toast(cfg.step === 6 ? '이제 가짜 조각이 하나 섞여요. 짝을 골라 붙여요' : '가짜 조각이 둘로 늘었어요', 2600); }, 300);
    };
    const intro = st.practice ? (st.practice === 1 ? 'basics' : st.practice) : introFor(level, st.tutorial);
    if (intro) {
      st.paused = true;
      stopTimer();
      $('timer').textContent = '';
      showIntro(intro, begin);
    } else {
      begin();
    }
  }

  // 무한 모드 테마 안내 문구
  const THEME_TEXT = {
    rotate: '회전만 써요 (뒤집기 없음)', flip: '회전과 뒤집기를 써요', diag: '대각선 대칭이 많아요 · 같은 색',
    speed: '제한 시간이 짧아요 · 조각은 조금 작아요', rest: '시간 제한 없이 편하게', master: '모든 규칙 · 같은 색 · 제한 시간',
  };
  function themeIntro(cfg) {
    const from = cfg.level - 100, to = from + 19;
    return `무한 ${from}~${to} · ${cfg.themeName} 묶음\n${THEME_TEXT[cfg.theme]}`;
  }

  // 챕터 첫 단계에서 한 번만 보여 주는 새 기술 안내
  function introFor(level, tutorial) {
    if (tutorial) return 'basics';
    if (level === 1 || (level - 1) % 20 !== 0 || level > 101) return null;
    const key = level > 100 ? 6 : Math.ceil(level / 20);
    return store.get('intros', []).includes(key) ? null : key;
  }

  // ---------- 배치 ----------
  function layout() {
    const r = stage.getBoundingClientRect();
    const W = r.width, H = r.height;
    const trayH = Math.round(Math.min(150, Math.max(104, H * 0.26)));
    const board = { x: 10, y: 4, w: W - 20, h: H - trayH - 14 };
    const n = st.cfg.n;
    const S = Math.floor(Math.min(board.w / (n * 2 + 1.5), board.h / (n * 2 + 0.5), 42));
    // 아래 칸: 조각 수만큼만, 4칸일 때와 같은 크기로 가운데 정렬
    const gap = 6, slotW = (W - 20 - gap * 3) / 4, slotH = trayH - 12;
    const count = st.pieces.length, left = (W - (count * slotW + (count - 1) * gap)) / 2;
    const slots = st.pieces.map((_, i) => ({ x: left + i * (slotW + gap), y: H - trayH + 2, w: slotW, h: slotH }));
    L = { W, H, board, S, slots, trayTop: H - trayH - 4 };
    stage.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  function buildStage() {
    stage.innerHTML = '';
    const { board, slots } = L;
    const bg = el('g', {}, stage);
    el('rect', { class: 'board-bg', x: board.x, y: board.y, width: board.w, height: board.h, rx: 16 }, bg);
    L.label = el('text', { class: 'board-label', x: board.x + board.w / 2, y: board.y + board.h / 2 }, bg);
    L.label.textContent = document.body.classList.contains('kbd') ? '숫자 키(1~' + st.pieces.length + ')로 조각을 올리세요' : '여기로 두 조각을 끌어와 붙이세요';
    slots.forEach((s, i) => {
      el('rect', { class: 'slot', x: s.x, y: s.y, width: s.w, height: s.h, rx: 12 }, bg);
      el('text', { class: 'slot-num', x: s.x + 9, y: s.y + 17 }, bg).textContent = i + 1; // 키보드 모드에서만 보임
    });
    L.hintUnder = el('g', {}, stage); // 자리 점선 (조각 아래)
    L.axisLayer = el('g', {}, stage);
    L.pieceLayer = el('g', {}, stage);
    L.hintOver = el('g', {}, stage);  // 대칭축 (조각 위)
    for (const p of st.pieces) {
      p.wrap = el('g', { class: 'piece-wrap' }, L.pieceLayer); // 흔들기 모션용 (픽셀 단위)
      p.g = el('g', { class: 'piece' }, p.wrap);
      p.inner = el('g', { class: 'piece-inner' }, p.g);
      p.path = el('path', { fill: p.color }, p.inner);
      p.g._piece = p;
      drawPiece(p);
      placeNow(p);
    }
    updateLabel();
  }

  function drawPiece(p) { p.path.setAttribute('d', outlinePath(p.cells)); }

  function targetFor(p) {
    const { board, S, slots } = L;
    if (p.loc === 'board') return { tx: board.x + p.x * S, ty: board.y + p.y * S, sc: S };
    const s = slots[p.slot], sz = P.size(p.cells);
    const sc = Math.min(S * 0.75, (s.w - 16) / sz.w, (s.h - 16) / sz.h);
    return { tx: s.x + (s.w - sz.w * sc) / 2, ty: s.y + (s.h - sz.h * sc) / 2, sc };
  }

  function setVis(p, v) {
    p.vis = v;
    p.g.setAttribute('transform', `translate(${v.tx} ${v.ty}) scale(${v.sc})`);
  }

  // 움직이던 것을 멈추고 바로 제자리에 (안 멈추면 예전 움직임이 새 위치를 덮어써 어긋난 채 남는다)
  function placeNow(p) { cancelAnimationFrame(p.anim); setVis(p, targetFor(p)); }

  function animateTo(p, target, dur) {
    dur = dur || 180;
    const from = Object.assign({}, p.vis), t0 = performance.now();
    cancelAnimationFrame(p.anim);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      setVis(p, { tx: from.tx + (target.tx - from.tx) * e, ty: from.ty + (target.ty - from.ty) * e, sc: from.sc + (target.sc - from.sc) * e });
      if (k < 1) p.anim = requestAnimationFrame(step);
    };
    p.anim = requestAnimationFrame(step);
  }

  const boardPieces = (except) => st.pieces.filter((p) => p.loc === 'board' && !p.gone && p !== except);

  function updateLabel() {
    L.label.style.display = boardPieces().length ? 'none' : '';
  }

  // ---------- 자석처럼 붙이기 ----------
  function snap(p, maxDist) {
    const other = boardPieces(p)[0];
    if (!other) return false;
    const ox = p.x - other.x, oy = p.y - other.y;
    let best = null;
    for (let iy = Math.floor(oy) - 3; iy <= Math.ceil(oy) + 3; iy++) {
      for (let ix = Math.floor(ox) - 3; ix <= Math.ceil(ox) + 3; ix++) {
        const r = P.combine(other.cells, p.cells, ix, iy);
        if (r.overlap || !r.touching) continue;
        const d = Math.hypot(ix - ox, iy - oy);
        if (!best || d < best.d) best = { ix, iy, d };
      }
    }
    if (!best || best.d > maxDist) return false;
    p.x = other.x + best.ix;
    p.y = other.y + best.iy;
    return true;
  }

  // 판 밖으로 나간 조각을 안으로 (붙은 조각은 같이 옮겨서 맞닿은 상태 유지)
  function keepInside(p, attached) {
    const group = attached ? boardPieces() : [p];
    const cols = L.board.w / L.S, rows = L.board.h / L.S;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of group) {
      const sz = P.size(q.cells);
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
      x1 = Math.max(x1, q.x + sz.w); y1 = Math.max(y1, q.y + sz.h);
    }
    let dx = 0, dy = 0;
    if (x0 < 0) dx = -x0; else if (x1 > cols) dx = cols - x1;
    if (y0 < 0) dy = -y0; else if (y1 > rows) dy = rows - y1;
    if (!dx && !dy) return;
    for (const q of group) { q.x += dx; q.y += dy; if (q !== p) animateTo(q, targetFor(q)); }
  }

  function placeOnBoard(p, settleDist, quiet) {
    keepInside(p, false);
    const snapped = snap(p, settleDist);
    if (snapped) sfx('snap'); else if (!quiet) sfx('drop');
    if (snapped) keepInside(p, true);
    animateTo(p, targetFor(p), snapped ? 140 : 120);
    if (snapped) {
      setTimeout(() => {
        p.path.classList.remove('snap-pop'); void p.path.getBBox(); p.path.classList.add('snap-pop');
      }, 130);
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* 무시 */ } }
    }
  }

  function toTray(p) {
    p.loc = 'tray';
    sfx('drop');
    animateTo(p, targetFor(p), 220);
  }

  // ---------- 선택, 회전, 뒤집기 ----------
  function select(p) {
    st.selected = p;
    for (const q of st.pieces) q.g.classList.toggle('selected', q === p);
  }

  function transformPiece(p, kind) {
    if (!p || st.done || p.gone) return;
    if (kind === 'rotate' && !st.cfg.rotate) return toast('회전은 챕터 2부터 쓸 수 있어요');
    if (kind === 'flip' && !st.cfg.flip) return toast('뒤집기는 챕터 3부터 쓸 수 있어요');
    const before = P.size(p.cells);
    p.cells = kind === 'rotate' ? P.rotate(p.cells) : P.flip(p.cells);
    const after = P.size(p.cells);
    if (p.loc === 'board') {
      p.x += (before.w - after.w) / 2;
      p.y += (before.h - after.h) / 2;
    }
    drawPiece(p);
    placeNow(p);
    sfx(kind);
    // 바뀐 모양에서 시작해 원래 자세로 돌아오는 짧은 모션
    p.inner.style.transition = 'none';
    p.inner.style.transform = kind === 'rotate' ? 'rotate(-90deg)' : 'scaleX(-1)';
    void p.inner.getBoundingClientRect();
    p.inner.style.transition = '';
    p.inner.style.transform = '';
    if (p.loc === 'board') {
      const me = st;
      setTimeout(() => {
        // 그 사이 끌고 있거나, 판에서 내려갔거나, 단계가 바뀌었으면 건드리지 않는다
        if (st !== me || st.done || p.gone || p.loc !== 'board' || (drag && drag.p === p)) return;
        placeOnBoard(p, 2.5, true);
        coachUpdate();
      }, 160);
    }
  }

  // ---------- 터치 / 마우스 ----------
  let drag = null, lastTap = { p: null, t: 0 };

  function svgPoint(e) {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (!st || st.done) return;
    if (drag) {
      if (!e.isPrimary) return; // 끄는 동안 다른 손가락이 닿은 것은 무시한다 (먼저 끌던 조각이 공중에 남지 않게)
      const q = drag.p; // 손을 뗀 신호를 놓친 경우: 끌던 조각을 제자리로
      drag = null;
      q.g.classList.remove('dragging');
      animateTo(q, targetFor(q));
    }
    const g = e.target.closest('.piece');
    if (!g) { select(null); return; }
    const p = g._piece;
    const pt = svgPoint(e);
    stage.setPointerCapture(e.pointerId);
    drag = {
      p, id: e.pointerId, sx: pt.x, sy: pt.y, moved: false, t: Date.now(),
      lx: (pt.x - p.vis.tx) / p.vis.sc, ly: (pt.y - p.vis.ty) / p.vis.sc,
    };
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const pt = svgPoint(e);
    if (!drag.moved && Math.hypot(pt.x - drag.sx, pt.y - drag.sy) < 6) return;
    const p = drag.p;
    if (!drag.moved) {
      drag.moved = true;
      lastTap = { p: null, t: 0 };
      cancelAnimationFrame(p.anim);
      L.pieceLayer.appendChild(p.wrap);
      p.g.classList.add('dragging');
      select(p);
      sfx('pick');
      fitHint(false, p); // 짝을 판에서 들어 올리면 점선 자리가 다시 판 안에 보이게
      drawHints();
    }
    const sc = L.S;
    setVis(p, { tx: pt.x - drag.lx * sc, ty: pt.y - drag.ly * sc, sc });
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    const p = d.p;
    p.g.classList.remove('dragging');
    if (d.moved) {
      const pt = svgPoint(e);
      if (pt.y < L.trayTop) {
        if (p.loc !== 'board' && boardPieces(p).length >= 2) {
          toast('조립판에는 두 조각만 올릴 수 있어요');
          toTray(p);
        } else {
          p.loc = 'board';
          p.x = (p.vis.tx - L.board.x) / L.S;
          p.y = (p.vis.ty - L.board.y) / L.S;
          placeOnBoard(p, SNAP_DIST);
        }
      } else {
        toTray(p);
      }
      updateLabel();
      coachUpdate();
      return;
    }
    // 짧게 톡 누른 것만 탭으로 친다. 누르고 있다가 뗀 건 아무 일도 안 일어남
    const now = Date.now();
    if (now - d.t > 250) { lastTap = { p: null, t: 0 }; return; }
    if (lastTap.p === p && now - lastTap.t < 300) {
      lastTap = { p: null, t: 0 };
      transformPiece(p, 'rotate');
    } else {
      lastTap = { p, t: now };
      select(st.selected === p ? null : p);
      if (st.selected) sfx('select');
    }
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // ---------- 판정 ----------
  function check() {
    if (!st || st.done) return;
    const on = boardPieces();
    if (on.length < 2) return toast('조각 두 개를 조립판에 올려 주세요');
    const [a, b] = on;
    const ix = b.x - a.x, iy = b.y - a.y;
    if (Math.abs(ix - Math.round(ix)) > 0.01 || Math.abs(iy - Math.round(iy)) > 0.01) {
      return toast('두 조각을 맞닿게 붙여 주세요');
    }
    const r = P.combine(a.cells, b.cells, Math.round(ix), Math.round(iy));
    if (r.overlap) return toast('조각이 겹쳐 있어요');
    if (!r.touching) return toast('두 조각을 맞닿게 붙여 주세요');
    const axes = P.symmetryAxes(r.cells);
    if (!axes.length) {
      st.wrong++;
      for (const p of on) {
        p.wrap.classList.remove('shake'); void p.wrap.getBoundingClientRect(); p.wrap.classList.add('shake');
      }
      if (navigator.vibrate) { try { navigator.vibrate([20, 40, 20]); } catch (e) { /* 무시 */ } }
      sfx('wrong');
      return toast('대칭이 아니에요');
    }
    win(a, b, r.cells, axes[0]);
  }

  function axisEnds(cells, axis) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of cells) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    const m = 0.7, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return {
      v: [cx, y0 - m, cx, y1 + m],
      h: [x0 - m, cy, x1 + m, cy],
      d: [x0 - m, y0 - m, x1 + m, y1 + m],
      a: [x1 + m, y0 - m, x0 - m, y1 + m],
    }[axis];
  }

  // 플레이 통계 (앱만, src/analytics.js). 연습 문제는 보내지 않는다
  function track(name, extra) {
    if (!window.Analytics || !st || st.practice) return;
    const ch = Math.ceil(st.level / 20);
    window.Analytics.log(name, Object.assign({ level: st.level, chapter: ch > 5 ? 6 : ch, pieces: st.pieces.length }, extra || {}));
  }

  // 단계를 못 깬 채 나감 (이탈 신호). why: home = 나가기 버튼·뒤로가기, background = 앱을 내림.
  // 앱을 끄면 알려 주는 신호가 따로 없어서 내릴 때 보낸다. 잠깐 내렸다 돌아온 것도 섞이므로,
  // 볼 때는 '나간 뒤 같은 단계를 안 깬 사람'으로 센다. 내렸다 켰다 해도 오답·힌트가 그대로면 한 번만 보낸다
  function trackLeave(why) {
    if (!st || st.done || adPlaying || !$('game').classList.contains('active')) return;
    const spent = st.hintSpent || 0, key = why + '/' + st.wrong + '/' + spent;
    if (st.leaveKey === key) return;
    st.leaveKey = key;
    const seconds = st.paused ? 0 : Math.round(((st.clockPausedAt || Date.now()) - st.startedAt) / 1000);
    track('level_leave', { why, seconds, wrong: st.wrong, hints_spent: spent });
  }

  // 따라하기(1-1)가 어디까지 갔는지: 1 첫 조각 올리기, 2 짝 붙이기, 3 정답 누르기. 단계마다 한 번만
  function trackCoach(n) {
    if (st.coachMax >= n) return;
    st.coachMax = n;
    track('tutorial_step', { stage: n });
  }

  function win(a, b, cells, axis) {
    st.done = true;
    stopTimer();
    select(null);
    if (st.tutorial) store.set('tutorial', true);
    coachUpdate();
    const elapsed = (Date.now() - st.startedAt) / 1000;
    st.win = { a, b, cells, axis };
    applyWin(true);
    sfx('win');
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* 무시 */ } }

    // 결과 카드가 뜨기 전에 나가거나 다음 판을 시작했으면 띄우지 않는다 (새 판 위에 뜨면 '다음 단계'가 한 단계를 건너뛴다)
    const me = st;
    const later = (o) => setTimeout(() => { if (st === me && inGame()) showResult(o); }, 1100);
    // 연습 문제는 진행·별·힌트를 건드리지 않는다
    if (st.practice) {
      later({ cells, axis, color: a.color, title: '연습 완료!', detail: '이제 실제 단계에서 해 봐요', home: true });
      return;
    }

    // 제한 시간이 있으면 시간 안에 깨는 건 기본이라, 절반 안에 깨야 시간 별을 준다
    const target = st.cfg.time ? st.cfg.time / 2 : 60;
    const stars = [st.wrong === 0, elapsed <= target, !st.hintUsed];
    const count = stars.filter(Boolean).length;
    const best = store.get('stars', {});
    best[st.level] = Math.max(best[st.level] || 0, count);
    store.set('stars', best);
    store.set('level', Math.max(store.get('level', 1), st.level + 1));
    // 별 3개면 힌트 +1 (1챕터부터)
    if (count === 3) store.set('hints', Math.min(MAX_HINTS, hints() + 1));
    track('level_clear', { stars: count, seconds: Math.round(elapsed), wrong: st.wrong, hints_spent: st.hintSpent || 0 });

    const notes = [st.wrong === 0 ? '첫 시도' : '오답 ' + st.wrong + '번',
      Math.round(elapsed) + '초', st.hintUsed ? '힌트 사용' : '힌트 없음'];
    later({ cells, axis, color: a.color, title: '대칭 완성', stars, detail: notes.join(' · '), next: true });
  }

  // 완성 모습(두 조각 같은 색, 나머지 숨김, 대칭축)을 그린다. 화면 크기가 바뀌어 다시 그릴 때도 쓴다
  function applyWin(animate) {
    const { a, b, cells, axis } = st.win;
    for (const p of [a, b]) p.path.setAttribute('fill', a.color);
    for (const p of st.pieces) if (p !== a && p !== b) p.g.classList.add('gone');
    const [x1, y1, x2, y2] = axisEnds(cells, axis);
    const S = L.S, ox = L.board.x + a.x * S, oy = L.board.y + a.y * S;
    const line = el('line', { class: 'axis-line', x1: ox + x1 * S, y1: oy + y1 * S, x2: ox + x2 * S, y2: oy + y2 * S }, L.axisLayer);
    L.pieceLayer.parentNode.appendChild(L.axisLayer);
    if (!animate) return;
    line.setAttribute('x2', ox + x1 * S);
    line.setAttribute('y2', oy + y1 * S);
    const t0 = performance.now();
    const grow = (now) => {
      const k = Math.min(1, (now - t0) / 500);
      line.setAttribute('x2', ox + (x1 + (x2 - x1) * k) * S);
      line.setAttribute('y2', oy + (y1 + (y2 - y1) * k) * S);
      if (k < 1 && line.isConnected) requestAnimationFrame(grow);
    };
    requestAnimationFrame(grow);
  }

  function showResult(o) {
    const svg = $('result-shape');
    svg.innerHTML = '';
    if (o.cells) {
      const sz = P.size(P.normalize(o.cells));
      const n = P.normalize(o.cells);
      const pad = 0.9, side = Math.max(sz.w, sz.h) + pad * 2;
      svg.setAttribute('viewBox', `${(sz.w - side) / 2} ${(sz.h - side) / 2} ${side} ${side}`);
      el('path', { d: outlinePath(n), fill: o.color }, svg);
      const [x1, y1, x2, y2] = axisEnds(n, o.axis);
      el('line', { x1, y1, x2, y2, stroke: '#EF9F27', 'stroke-width': side / 50, 'stroke-dasharray': `${side / 25} ${side / 35}`, 'stroke-linecap': 'round' }, svg);
    }
    $('result-title').textContent = o.title;
    const starBox = $('stars');
    starBox.innerHTML = '';
    (o.stars || []).forEach((on, i) => {
      const s = document.createElement('span');
      s.textContent = '★';
      if (on) { s.className = 'on'; sfx('star', i, 0.15 + i * 0.18 + 0.2); }
      s.style.animationDelay = (0.15 + i * 0.18) + 's';
      starBox.appendChild(s);
    });
    starBox.style.display = o.stars ? '' : 'none';
    $('result-detail').textContent = o.detail;
    $('btn-next').textContent = o.home ? '처음으로' : o.next ? '다음 단계' : '다시 도전';
    $('btn-next').onclick = () => {
      if (o.home) { $('overlay').classList.remove('show'); return renderTitle(); }
      if (st.practice) return startPractice(st.practice);
      return o.next ? startLevel(st.level + 1) : startLevel(st.level, st.attempt);
    };
    $('overlay').classList.add('show');
  }

  // ---------- 시간 ----------
  let timerId = null;
  function startTimer(resume) {
    const bar = document.querySelector('.timebar');
    bar.classList.toggle('on', !!st.cfg.time);
    if (!resume) {
      $('timebar-fill').style.transition = 'none';
      $('timebar-fill').style.width = '100%';
      $('timebar-fill').classList.remove('low');
      $('timer').classList.remove('low');
    }
    stopTimer();
    const tick = () => {
      const elapsed = Math.floor((Date.now() - st.startedAt) / 1000);
      if (st.cfg.time) {
        const limit = st.cfg.time;
        const left = Math.max(0, limit - elapsed);
        $('timer').textContent = '⏱ ' + fmt(left);
        $('timer').classList.toggle('low', left <= 10);
        $('timebar-fill').style.transition = '';
        $('timebar-fill').style.width = (left / limit * 100) + '%';
        $('timebar-fill').classList.toggle('low', left <= 10);
        if (left > 0 && left <= 10 && left !== tick.last) { tick.last = left; sfx('tick'); }
        if (left <= 0) timeUp();
      } else {
        $('timer').textContent = fmt(elapsed);
      }
    };
    tick();
    timerId = setInterval(tick, 1000);
  }
  function stopTimer() { clearInterval(timerId); timerId = null; }
  // 광고나 안내 카드가 떠 있는 동안 시계를 멈췄다가, 그 시간만큼 빼고 다시 간다
  function pauseClock() {
    if (!st || st.clockPausedAt) return;
    st.clockPausedAt = Date.now();
    stopTimer();
  }
  function resumeClock() {
    if (!st || !st.clockPausedAt) return;
    st.startedAt += Date.now() - st.clockPausedAt;
    st.clockPausedAt = 0;
    if (document.hidden) hiddenAt = Date.now(); // 광고가 닫히고 앱 화면이 돌아오기 직전: 나머지는 돌아올 때 뺀다
    else if (!st.done && inGame()) startTimer(true);
  }
  const fmt = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  function timeUp() {
    if (st.done) return;
    st.done = true;
    stopTimer();
    sfx('timeup');
    track('level_timeup', { wrong: st.wrong, hints_spent: st.hintSpent || 0 });
    showResult({ title: '시간 초과', detail: '같은 문제로 다시 도전해요', next: false });
  }

  // 보상형 광고를 보고, 끝까지 보면 onReward 실행. 보는 동안 시계는 멈춘다
  // 광고 n편을 본다. 한 편 볼 때마다 onEach(몇 번째). 다음 편은 사용자가 '다음 광고 보기'를 눌러야 시작한다
  // (AdMob 정책: 보상형 광고는 편마다 사용자가 직접 고른다). 다 보면 onDone. 중간에 그만두면 받은 만큼만
  function watchAds(n, step, onEach, onDone) {
    let got = 0;
    const play = () => watchAd(() => {
      got++;
      onEach(got);
      if (got < n) offerNextAd(got, n, step, play);
      else onDone();
    }, () => { if (got > 0) toast(`광고 ${got}번 보고 힌트 ${got}개를 받았어요. 힌트가 모자라면 다시 눌러 주세요`, 2800); });
    play();
  }

  let adPlaying = false; // 광고가 화면을 덮으면 앱이 내려간 것처럼 보여서, 그동안은 '나감'으로 세지 않는다
  function watchAd(onReward, onStop) {
    if (!window.Ads) return toast('광고를 쓸 수 없어요');
    const me = st;
    const wasRunning = st && !st.done;
    if (wasRunning) pauseClock();
    adPlaying = true;
    // 광고를 받는 동안 나갔거나 문제를 풀었으면 광고를 띄우지 않는다 (undefined)
    window.Ads.showRewarded(() => st === me && !st.done && inGame()).then((earned) => {
      adPlaying = false;
      if (st === me && wasRunning) resumeClock();
      if (earned === undefined) return;
      if (earned) { sfx('hint'); onReward(); return; }
      if (earned === null) toast('광고를 불러오지 못했어요. 잠시 뒤 다시 해 주세요', 2200);
      else toast('광고를 끝까지 보면 받을 수 있어요', 2000);
      if (onStop) setTimeout(onStop, 2300);
    });
  }

  // ---------- 힌트 (단계형) ----------
  // 같은 문제에서 누를 때마다 더 강한 힌트: 가짜 치우기(가짜가 남아 있는 동안 하나씩) → 대칭축 → 방향 → 자리.
  // 소모 개수는 HINT_COST. 보스와 연습에서는 못 쓴다. 한 번 보여 준 축·자리는 그 문제 동안 조각을 따라 남는다.
  const HINT_COST = { decoy: 1, axis: 1, orient: 2, spot: 3 };
  const HINT_NAME = { decoy: '가짜 치우기', axis: '대칭축', orient: '방향', spot: '자리' };
  const hints = () => store.get('hints', 2); // 처음엔 2개
  const adsAvailable = () => !!(window.Ads && window.Ads.available());
  // 웹(광고 없음): 힌트가 FREE_HINT_CAP 개보다 적으면 FREE_HINT_MIN 분마다 1개씩 찬다. 앱은 광고로 받는다
  const FREE_HINT_MIN = 10, FREE_HINT_CAP = HINT_COST.spot;
  function freeHintLeftMs() {
    let at = store.get('freeHintAt', 0);
    if (!at) { at = Date.now() + FREE_HINT_MIN * 60000; store.set('freeHintAt', at); }
    return Math.max(0, at - Date.now());
  }
  function maybeGrantFreeHint() {
    if (adsAvailable() || hints() >= FREE_HINT_CAP || freeHintLeftMs() > 0) return false;
    store.set('hints', hints() + 1);
    store.set('freeHintAt', hints() < FREE_HINT_CAP ? Date.now() + FREE_HINT_MIN * 60000 : 0);
    updateHint();
    toast('기다려 줘서 고마워요! 무료 힌트 1개가 생겼어요', 2200);
    return true;
  }
  const hintOff = () => !!(st && (st.cfg.boss || st.practice));
  function updateHint() {
    $('hint-count').textContent = hints() > 0 ? hints() : (adsAvailable() ? '+' : '0');
    $('btn-hint').disabled = hintOff();
  }

  // 정답 두 조각: 판 위에 있는 쪽을 기준(anchor), 다른 쪽을 짝(partner)으로
  function hintPair() {
    const ans = st.pieces.filter((p) => p.answer);
    const anchor = ans.find((p) => p.loc === 'board') || ans[0];
    return { anchor, partner: ans.find((p) => p !== anchor) };
  }
  // 짝을 어떤 방향으로, 기준에서 어디에 두면 대칭이 되는지. 지금 방향이 맞으면 그대로를 먼저 고른다
  function hintSolution(a, b) {
    const opts = [b.cells];
    if (st.cfg.rotate) { let c = b.cells; for (let i = 0; i < 3; i++) { c = P.rotate(c); opts.push(c); } }
    if (st.cfg.flip) { let c = P.flip(b.cells); for (let i = 0; i < 4; i++) { opts.push(c); c = P.rotate(c); } }
    // 이 챕터에서 배운 축(cfg.axes)으로 되는 자리를 먼저 보여 준다. 없을 때만 다른 축 (3챕터에 대각선이 먼저 나오지 않게)
    let other = null;
    for (const o of opts) {
      const sa = P.size(a.cells), sb = P.size(o);
      for (let dy = -sb.h; dy <= sa.h; dy++) for (let dx = -sb.w; dx <= sa.w; dx++) {
        const r = P.combine(a.cells, o, dx, dy);
        if (r.overlap || !r.touching) continue;
        const ax = P.symmetryAxes(r.cells);
        if (!ax.length) continue;
        const good = ax.find((x) => st.cfg.axes.includes(x));
        const sol = { cells: P.normalize(o), dx, dy, combined: r.cells, axis: good || ax[0], same: P.canon(o) === P.canon(b.cells) };
        if (good) return sol;
        if (!other) other = sol;
      }
    }
    return other;
  }
  function nextHintStep() {
    const h = st.hint;
    if (st.pieces.some((p) => !p.answer && !p.gone)) return 'decoy'; // 가짜가 2개면 두 번
    if (!h.axis) return 'axis';
    const { anchor, partner } = hintPair(), sol = hintSolution(anchor, partner);
    if (!h.orient && !h.spot && sol && !sol.same) return 'orient';
    if (!h.spot) return 'spot';
    return null;
  }
  function putOnBoard(p) { // 기준 조각이 판에 없으면 올려 둔다 (축·자리를 그 옆에 보여 주려고)
    if (p.loc === 'board') return;
    const spot = boardSpotFor(p);
    p.loc = 'board'; p.x = spot.x; p.y = spot.y;
    L.pieceLayer.appendChild(p.wrap);
    placeOnBoard(p, 4, true);
    updateLabel();
  }
  function orientPartner(partner, sol) {
    if (sol.same) return;
    partner.cells = sol.cells;
    drawPiece(partner);
    placeNow(partner);
    partner.g.classList.remove('hint-flash'); void partner.g.getBBox(); partner.g.classList.add('hint-flash');
    if (partner.loc === 'board') setTimeout(() => { if (st && !st.done && partner.loc === 'board') { placeOnBoard(partner, 2.5, true); coachUpdate(); } }, 160);
  }

  // 방향 힌트를 이미 썼는데 짝 방향이 달라졌으면 다시 맞춘다. 맞출 게 없으면 false
  function turnToHint() {
    if (!st.hint.orient) return false;
    const { anchor, partner } = hintPair(), sol = hintSolution(anchor, partner);
    if (!sol || sol.same) return false;
    orientPartner(partner, sol);
    return true;
  }

  function useHint() {
    if (!st || st.done) return;
    if (adPlaying) return toast('광고를 불러오는 중이에요');
    if (st.cfg.boss) return toast('보스 문제는 힌트를 쓸 수 없어요');
    if (st.practice) return toast('연습에서는 힌트를 쓸 수 없어요');
    const step = nextHintStep();
    if (!step) {
      // 힌트를 다 쓴 뒤 짝을 돌려 버렸으면, 점선과 같은 방향으로 다시 맞춰 준다 (이미 산 힌트라 공짜)
      if (turnToHint()) { sfx('hint'); coachUpdate(); return toast('짝 조각을 점선과 같은 방향으로 다시 맞췄어요 (무료)', 2400); }
      return toast('더 줄 힌트가 없어요. 점선 자리에 짝 조각을 놓아 보세요', 2400);
    }
    const cost = HINT_COST[step];
    if (hints() < cost) {
      if (adsAvailable()) return offerAdHint(step, cost);
      if (maybeGrantFreeHint() && hints() >= cost) return useHint();
      return toast(`${HINT_NAME[step]} 힌트는 ${cost}개 필요해요 (지금 ${hints()}개). 무료 힌트까지 ${Math.ceil(freeHintLeftMs() / 60000)}분`, 2800);
    }
    store.set('hints', hints() - cost);
    if (!adsAvailable() && hints() < FREE_HINT_CAP && !store.get('freeHintAt', 0)) store.set('freeHintAt', Date.now() + FREE_HINT_MIN * 60000);
    st.hintUsed = true;
    st.hint[step] = true;
    st.hintSpent = (st.hintSpent || 0) + cost;
    track('hint_use', { step, cost });
    const { anchor, partner } = hintPair();
    if (step === 'decoy') {
      const p = st.pieces.find((q) => !q.answer && !q.gone);
      p.gone = true;
      p.g.classList.add('gone');
      if (st.selected === p) select(null);
      toast('가짜 조각 하나를 치웠어요 (힌트 1개)');
    } else {
      putOnBoard(anchor);
      const sol = hintSolution(anchor, partner);
      if (step === 'orient') { orientPartner(partner, sol); toast('짝 조각 방향을 맞췄어요 (힌트 2개)'); }
      if (step === 'axis') toast('접히는 선은 여기예요 (힌트 1개)');
      if (step === 'spot') { if (sol) orientPartner(partner, sol); st.hint.orient = true; toast('점선 자리에 짝 조각을 놓아 보세요 (힌트 3개)', 2400); }
    }
    fitHint(true);
    sfx('hint');
    updateHint();
    updateLabel();
    coachUpdate();
  }

  // 힌트(축·자리)가 판 밖으로 나가지 않게: 완성 모양 전체가 판에 들어오도록 기준 조각을 옮긴다.
  // 짝이 이미 판에 있으면 사용자가 놓은 것을 건드리지 않는다.
  // move: 힌트를 막 눌렀을 때. 짝도 같이 옮기고, 그래서 판을 벗어나면 짝은 아래 칸으로 돌려보낸다
  function fitHint(move, lifted) {
    if (!st || st.done || !st.hint || !(st.hint.axis || st.hint.spot)) return;
    const { anchor, partner } = hintPair();
    if (anchor.loc !== 'board' || lifted === anchor) return;
    const placed = partner.loc === 'board' && lifted !== partner;
    if (placed && !move) return;
    const sol = hintSolution(anchor, partner);
    if (!sol) return;
    const sa = P.size(anchor.cells), sb = P.size(sol.cells);
    const x0 = anchor.x + Math.min(0, sol.dx), x1 = anchor.x + Math.max(sa.w, sol.dx + sb.w);
    const y0 = anchor.y + Math.min(0, sol.dy), y1 = anchor.y + Math.max(sa.h, sol.dy + sb.h);
    const cols = L.board.w / L.S, rows = L.board.h / L.S;
    const dx = x0 < 0 ? -x0 : Math.min(0, cols - x1), dy = y0 < 0 ? -y0 : Math.min(0, rows - y1);
    if (!dx && !dy) return;
    anchor.x += dx; anchor.y += dy;
    animateTo(anchor, targetFor(anchor));
    if (!placed) return;
    partner.x += dx; partner.y += dy;
    const sp = P.size(partner.cells), e = 0.01;
    if (partner.x < -e || partner.y < -e || partner.x + sp.w > cols + e || partner.y + sp.h > rows + e) partner.loc = 'tray';
    animateTo(partner, targetFor(partner));
  }

  // 보여 준 대칭축·자리 점선을 기준 조각 위치에 맞춰 다시 그린다 (coachUpdate 마다)
  function drawHints() {
    if (!L || !L.hintUnder) return;
    L.hintUnder.innerHTML = ''; L.hintOver.innerHTML = '';
    if (!st || st.done || !st.hint || !(st.hint.axis || st.hint.spot)) return;
    const { anchor, partner } = hintPair();
    if (anchor.loc !== 'board') return;
    const sol = hintSolution(anchor, partner);
    if (!sol) return;
    const S = L.S, ox = L.board.x + anchor.x * S, oy = L.board.y + anchor.y * S;
    if (st.hint.spot) for (const [x, y] of sol.cells) {
      el('rect', { class: 'hint-ghost', x: ox + (x + sol.dx) * S + 2, y: oy + (y + sol.dy) * S + 2, width: S - 4, height: S - 4, rx: 4 }, L.hintUnder);
    }
    if (st.hint.axis) {
      const [x1, y1, x2, y2] = axisEnds(sol.combined, sol.axis);
      el('line', { class: 'hint-axis', x1: ox + x1 * S, y1: oy + y1 * S, x2: ox + x2 * S, y2: oy + y2 * S }, L.hintOver);
    }
  }

  // 힌트가 모자랄 때: 광고 보고 힌트 받기 카드 (앱)
  function offerAdHint(step, cost) {
    pauseClock();
    $('adoffer-title').textContent = hints() > 0 ? '힌트가 모자라요' : '힌트가 없어요';
    // 광고 편수 = 그 힌트의 개수 (가진 힌트가 있어도 깎지 않는다. 1편당 +1)
    $('adoffer-text').textContent = `다음 힌트(${HINT_NAME[step]})는 ${cost}개 필요해요. 지금 ${hints()}개.` +
      (cost > 1 ? ` 광고 ${cost}편을 이어서 보면 힌트 ${cost}개를 받고 바로 써요.` : ' 짧은 광고를 끝까지 보면 힌트 1개를 받고 바로 써요.');
    $('btn-ad-hint').textContent = cost > 1 ? `▶ 광고 ${cost}번 보고 힌트 받기` : '▶ 광고 보고 힌트 받기';
    $('btn-ad-cancel').textContent = '다음에';
    adNext = null;
    adOffer = { step, nth: 1, of: cost };
    track('ad_offer', adOffer);
    $('adoffer').classList.add('show');
  }
  // 광고 한 편을 다 본 뒤: 다음 광고를 볼지 사용자가 고른다
  let adNext = null;
  let adOffer = null; // 지금 떠 있는 카드가 권하는 광고 (통계용: 몇 편 중 몇 번째)
  function offerNextAd(got, n, step, play) {
    pauseClock();
    adNext = play;
    $('adoffer-title').textContent = `광고 ${got}/${n} 완료`;
    $('adoffer-text').textContent = `힌트 ${got}개를 받았어요 (지금 ${hints()}개). ` +
      `광고 ${n - got}편을 더 보면 ${HINT_NAME[step]} 힌트를 바로 써요.`;
    $('btn-ad-hint').textContent = `▶ 다음 광고 보기 (${got + 1}/${n})`;
    $('btn-ad-cancel').textContent = '그만 보기';
    adOffer = { step, nth: got + 1, of: n };
    track('ad_offer', adOffer);
    $('adoffer').classList.add('show');
  }
  function closeAdOffer() {
    if (adOffer) track('ad_decline', adOffer);
    adOffer = null;
    $('adoffer').classList.remove('show');
    resumeClock();
    if (adNext) { adNext = null; toast(`받은 힌트는 남아 있어요 (지금 ${hints()}개)`, 2000); }
  }
  $('btn-ad-cancel').onclick = closeAdOffer;
  $('btn-ad-hint').onclick = () => {
    adOffer = null;
    $('adoffer').classList.remove('show');
    resumeClock();
    if (adNext) { const play = adNext; adNext = null; return play(); }
    // 그 힌트 개수만큼 광고를 이어서 보여 주고(1편당 +1), 다 보면 그 힌트를 바로 쓴다
    const step = nextHintStep();
    if (!step) return;
    const need = HINT_COST[step];
    watchAds(need, step, (got) => { store.set('hints', Math.min(MAX_HINTS, hints() + 1)); updateHint(); track('ad_reward', { step, nth: got, of: need }); }, () => { if (hints() >= HINT_COST[step]) useHint(); });
  };

  // ---------- 기타 ----------
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 1500);
  }

  function resetPieces() {
    if (!st || st.done) return;
    for (const p of st.pieces) {
      if (p.gone) continue;
      p.cells = p.start;
      p.loc = 'tray';
      drawPiece(p);
      animateTo(p, targetFor(p), 220);
    }
    turnToHint(); // '처음대로' 해도 방향 힌트로 맞춘 것은 잃지 않는다
    select(null);
    updateLabel();
    coachUpdate();
  }

  // ---------- 튜토리얼 (1-1 따라하기) ----------
  const coach = $('coach');
  let coachState = null, coachRaf = 0;

  const pieceCenter = (p) => {
    const sz = P.size(p.cells);
    return { x: p.vis.tx + sz.w * p.vis.sc / 2, y: p.vis.ty + sz.h * p.vis.sc / 2 };
  };
  const boardPoint = (x, y, cells) => {
    const sz = P.size(cells);
    return { x: L.board.x + (x + sz.w / 2) * L.S, y: L.board.y + (y + sz.h / 2) * L.S };
  };
  const slotCenter = (p) => { const s = L.slots[p.slot]; return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; };

  // p를 other 옆 어디에 붙이면 대칭이 되는지 (조립판 칸 좌표). 판 안쪽 자리를 고른다
  function answerSpot(p, other) {
    const sa = P.size(other.cells), sb = P.size(p.cells);
    const cols = L.board.w / L.S, rows = L.board.h / L.S;
    let best = null;
    for (let dy = -sb.h; dy <= sa.h; dy++) {
      for (let dx = -sb.w; dx <= sa.w; dx++) {
        const r = P.combine(other.cells, p.cells, dx, dy);
        if (r.overlap || !r.touching || !P.symmetryAxes(r.cells).length) continue;
        const x = other.x + dx, y = other.y + dy;
        const out = (x < 0 || y < 0 || x + sb.w > cols || y + sb.h > rows) ? 100 : 0;
        const score = out + Math.abs(dy) + Math.abs(dx) * 0.1;
        if (!best || score < best.score) best = { x, y, score };
      }
    }
    return best;
  }

  function coachUpdate() {
    fitHint();
    drawHints();
    $('btn-check').classList.remove('pulse');
    if (!st || !st.tutorial || st.done || st.paused || !$('game').classList.contains('active')) return coachSet(null);
    const on = boardPieces();
    const ans = st.pieces.filter((p) => p.answer);
    if (on.length === 0) {
      const p = ans[0];
      trackCoach(1);
      return coachSet('아래 조각 하나를 위쪽 판으로 끌어와요',
        () => pieceCenter(p), () => ({ x: L.board.x + L.board.w / 2, y: L.board.y + L.board.h * 0.4 }));
    }
    const stray = on.find((p) => !p.answer);
    if (stray) {
      return coachSet('짝이 아닌 조각이에요. 아래 칸으로 돌려보내요',
        () => pieceCenter(stray), () => slotCenter(stray));
    }
    trackCoach(2);
    if (on.length === 1) {
      const b = on[0], p = ans.find((q) => q !== b);
      const spot = answerSpot(p, b);
      if (!spot) return coachTurn(p, b);
      return coachSet('짝이 되는 조각을 옆에 붙여요. 자석처럼 붙어요',
        () => pieceCenter(p), () => (spot ? boardPoint(spot.x, spot.y, p.cells) : pieceCenter(b)));
    }
    const [a, b] = on;
    const ix = b.x - a.x, iy = b.y - a.y;
    const whole = Math.abs(ix - Math.round(ix)) < 0.01 && Math.abs(iy - Math.round(iy)) < 0.01;
    const r = whole ? P.combine(a.cells, b.cells, Math.round(ix), Math.round(iy)) : null;
    if (r && !r.overlap && r.touching && P.symmetryAxes(r.cells).length) {
      $('btn-check').classList.add('pulse');
      trackCoach(3);
      return coachSet('접으면 딱 겹치는 모양이 됐어요! 정답을 눌러요');
    }
    const spot = answerSpot(b, a);
    if (!spot) return coachTurn(b, a);
    return coachSet(r && r.touching ? '붙은 자리를 바꿔 봐요. 똑같아지는 자리가 있어요' : '두 조각을 맞닿게 붙여요',
      () => pieceCenter(b), () => (spot ? boardPoint(spot.x, spot.y, b.cells) : pieceCenter(a)));
  }

  // 지금 방향으로는 짝이 안 맞을 때: 돌리면 되는지, 뒤집어야 하는지 알려 준다
  function coachTurn(p, other) {
    const byRotate = P.canFormSymmetric(other.cells, p.cells, 'rotate');
    const text = st.selected === p
      ? (byRotate ? '회전(⟳)을 눌러 모양을 맞춰요. 두 번 톡톡 눌러도 돌아가요' : '뒤집기(⇋)를 눌러 봐요. 왼쪽과 오른쪽이 바뀌어요')
      : (byRotate ? '이 조각을 눌러 고른 뒤 돌려서 맞춰요' : '이 조각을 눌러 고른 뒤 뒤집어서 맞춰요');
    return coachSet(text, () => pieceCenter(p), () => pieceCenter(p));
  }

  function coachSet(text, from, to) {
    coach.textContent = text || '';
    coach.classList.toggle('show', !!text);
    if (text) coach.style.top = (L.trayTop - 10) + 'px';
    coachState = text && from && to ? { from, to, t0: performance.now() } : null;
    if (coachState && !coachRaf) coachRaf = requestAnimationFrame(coachFrame);
    if (!coachState && L && L.hand) L.hand.style.opacity = 0;
  }

  // 손가락이 조각에서 목적지까지 끌고 가는 시범을 되풀이
  function coachFrame(now) {
    coachRaf = 0;
    if (!coachState) return;
    if (!L.hand || !L.hand.isConnected) {
      L.hand = el('g', { class: 'coach-hand' }, stage);
      el('circle', { r: 20, class: 'ring' }, L.hand);
      el('circle', { r: 8, class: 'dot' }, L.hand);
    }
    if (stage.lastChild !== L.hand) stage.appendChild(L.hand);
    const k = ((now - coachState.t0) % 2400) / 2400;
    const a = coachState.from(), b = coachState.to();
    let t = 1, op = 0;
    if (k < 0.15) { t = 0; op = k / 0.15; }
    else if (k < 0.7) { const u = (k - 0.15) / 0.55; t = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; op = 1; }
    else if (k < 0.85) { op = 1 - (k - 0.7) / 0.15; }
    if (drag && drag.moved) op = 0;
    L.hand.setAttribute('transform', `translate(${a.x + (b.x - a.x) * t} ${a.y + (b.y - a.y) * t})`);
    L.hand.style.opacity = op;
    coachRaf = requestAnimationFrame(coachFrame);
  }

  // ---------- 새 기술 안내 카드 ----------
  const INTROS = {
    basics: { tag: '게임 방법', title: '두 조각으로 대칭 만들기', art: 'basics',
      text: '두 조각을 맞닿게 붙여요. 접었을 때 딱 겹치는 모양(대칭)이 되면 정답이에요.' },
    2: { tag: '챕터 2 · 새 기술', title: '회전', art: 'rotate',
      text: '조각을 눌러 고르고 회전 버튼을 눌러요. 두 번 톡톡 눌러도 돌아가요. 가로로 접는 대칭도 나와요. 이번 챕터도 조각 2개부터 시작해 4개까지 늘어요.' },
    3: { tag: '챕터 3 · 새 기술', title: '뒤집기', art: 'flip',
      text: '조각을 눌러 고르고 뒤집기 버튼을 누르면 왼쪽과 오른쪽이 바뀌어요. 회전과 함께 써야 풀리는 문제도 나와요.' },
    4: { tag: '챕터 4 · 새 규칙', title: '대각선 대칭', art: 'diag',
      text: '비스듬하게 접는 대칭도 정답이에요. 이제 조각 색이 모두 같아서 모양만 보고 골라야 해요.' },
    5: { tag: '챕터 5 · 새 규칙', title: '제한 시간', art: 'time',
      text: '회전·뒤집기·대각선을 모두 써요. 그리고 시간 안에 맞혀야 해요. 시간이 다 되면 같은 문제로 다시 도전해요.' },
    6: { tag: '무한 모드', title: '끝없는 도전', art: 'infinite',
      text: '20단계마다 테마가 바뀌어요: 회전 → 뒤집기 → 대각선 → 스피드 → 휴식 → 마스터. 한 바퀴 돌 때마다 모양이 조금씩 커져요.' },
  };

  function introArt(kind) {
    const svg = $('intro-art');
    svg.innerHTML = '';
    const shape = (cells, fill, cls, parent, dx, dy) => {
      const g = el('g', { class: cls || '' }, parent || svg);
      el('path', { d: outlinePath(cells.map(([x, y]) => [x + (dx || 0), y + (dy || 0)])), fill }, g);
      return g;
    };
    const axis = (x1, y1, x2, y2) => {
      const g = el('g', { class: 'ia-axis' }, svg);
      el('line', { class: 'ia-axis-line', x1, y1, x2, y2 }, g);
    };
    if (kind === 'basics') {
      shape([[1, 0], [0, 1], [1, 1], [1, 2], [0, 2]], COLORS[0]);
      shape([[2, 0], [3, 1], [2, 1], [2, 2], [3, 2]], COLORS[1], 'ia-move');
      axis(2, -0.6, 2, 3.6);
    } else if (kind === 'rotate') {
      shape([[0, 0], [0, 1], [0, 2], [1, 2]], COLORS[1], 'ia-rot', null, 1.5, 0);
    } else if (kind === 'flip') {
      shape([[0, 0], [1, 0], [0, 1], [0, 2]], COLORS[2], 'ia-flip', null, 1.5, 0);
    } else if (kind === 'diag') {
      shape([[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]], SAME_COLOR, null, null, 0.5, 0);
      axis(4, -0.5, -0.5, 4);
    } else if (kind === 'time') {
      const t = el('text', { x: 2, y: 0.9, 'font-size': 1.8 }, svg);
      t.textContent = '⏱';
      el('rect', { x: 0, y: 2.6, width: 4, height: 0.4, rx: 0.2, fill: '#EDE7DB' }, svg);
      el('rect', { x: 0, y: 2.6, width: 4, height: 0.4, rx: 0.2, fill: '#C0392B', class: 'ia-bar' }, svg);
    } else {
      const t = el('text', { x: 2, y: 1.5, 'font-size': 3, fill: COLORS[0] }, svg);
      t.textContent = '∞';
    }
  }

  function showIntro(key, onClose) {
    const info = INTROS[key];
    $('intro-tag').textContent = info.tag;
    $('intro-title').textContent = info.title;
    $('intro-text').textContent = info.text;
    introArt(info.art);
    $('btn-intro-ok').onclick = () => {
      $('intro').classList.remove('show');
      if (typeof key === 'number') {
        const seen = store.get('intros', []);
        if (!seen.includes(key)) { seen.push(key); store.set('intros', seen); }
      }
      onClose();
    };
    $('intro').classList.add('show');
  }

  function renderSound() {
    const on = !window.Sound || window.Sound.isEnabled();
    $('btn-sound').textContent = on ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
    $('btn-sound').setAttribute('aria-pressed', String(on));
  }
  $('btn-sound').onclick = () => {
    if (!window.Sound) return;
    window.Sound.setEnabled(!window.Sound.isEnabled());
    renderSound();
    sfx('select');
  };
  renderSound();

  // 유럽 등에서 광고 동의를 다시 고를 수 있는 버튼 (필요한 지역에서만 보인다)
  const renderPrivacy = () => { $('btn-privacy').hidden = !(window.Ads && window.Ads.privacyOptionsRequired()); };
  document.addEventListener('ads-privacy', renderPrivacy);
  $('btn-privacy').onclick = () => window.Ads && window.Ads.showPrivacyOptions();
  renderPrivacy();

  $('btn-start').onclick = () => startLevel(store.get('level', 1));
  $('btn-home').onclick = () => { trackLeave('home'); stopTimer(); renderTitle(); coachUpdate(); };
  // ---------- 게임 방법: 챕터마다 쉬운 연습 문제 하나 ----------
  const reachedChapter = () => Math.min(5, Math.ceil(store.get('level', 1) / 20));
  function startPractice(ch) {
    $('howto').classList.remove('show');
    $('overlay').classList.remove('show');
    startLevel(0, 0, { practice: ch });
  }
  // 5개 챕터 예시를 진행과 상관없이 항상 보여 준다. 아직 안 간 챕터는 '미리 보기'로 표시
  $('btn-howto').onclick = () => {
    const top = reachedChapter();
    const list = $('howto-list');
    list.innerHTML = '';
    for (let ch = 1; ch <= 5; ch++) {
      const b = document.createElement('button');
      b.textContent = ch + ' ' + PRACTICE_NAMES[ch] + (ch > top ? ' · 미리 보기' : '');
      b.onclick = () => startPractice(ch);
      list.appendChild(b);
    }
    $('howto').classList.add('show');
  };
  $('btn-howto-close').onclick = () => $('howto').classList.remove('show');
  $('btn-rotate').onclick = () => (st.selected ? transformPiece(st.selected, 'rotate') : toast('먼저 조각을 눌러 선택하세요'));
  $('btn-flip').onclick = () => (st.selected ? transformPiece(st.selected, 'flip') : toast('먼저 조각을 눌러 선택하세요'));
  $('btn-reset').onclick = resetPieces;
  $('btn-check').onclick = check;
  $('btn-hint').onclick = useHint;

  window.addEventListener('resize', () => {
    if (!st || !$('game').classList.contains('active')) return;
    layout();
    // 판이 작아졌으면 판 위 조각을 안쪽으로 (맞닿은 두 조각은 같이 옮기고, 그래도 넘치면 하나씩)
    const on = boardPieces();
    if (on.length) {
      keepInside(on[0], true);
      for (const q of on) keepInside(q, false);
    }
    const sel = st.selected;
    buildStage();
    if (sel) select(sel);
    for (const p of st.pieces) if (p.gone) p.g.classList.add('gone');
    if (st.win) applyWin(false);
    coachUpdate();
  });

  // 앱을 내렸다 돌아오면 그동안 흐른 시간은 빼 준다 (제한 시간이 백그라운드에서 줄지 않게)
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    const running = st && !st.done && !st.paused && !st.clockPausedAt && inGame();
    if (document.hidden) {
      trackLeave('background');
      if (running) { hiddenAt = Date.now(); stopTimer(); } // 앱은 내려가 있어도 타이머가 계속 돌아서 직접 멈춘다
      return;
    }
    if (hiddenAt && running) { st.startedAt += Date.now() - hiddenAt; startTimer(true); }
    hiddenAt = 0;
  });

  // 안드로이드 뒤로가기 버튼 (앱으로 포장했을 때만)
  const AppPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (AppPlugin) {
    AppPlugin.addListener('backButton', () => {
      if ($('intro').classList.contains('show')) return $('btn-intro-ok').click();
      if ($('adoffer').classList.contains('show')) return closeAdOffer();
      if ($('howto').classList.contains('show')) return $('howto').classList.remove('show');
      if (document.querySelector('.fake-ad')) return;
      if ($('overlay').classList.contains('show')) {
        $('overlay').classList.remove('show');
        return $('btn-home').click();
      }
      if ($('game').classList.contains('active')) return $('btn-home').click();
      AppPlugin.exitApp();
    });
  }

  // ---------- 키보드 조작 (PC, 터치 없는 기기) ----------
  // 마우스처럼 정밀한 포인터가 주 입력인 기기면 처음부터 안내를 보이고,
  // 터치 기기라도 키를 누르면(블루투스 키보드 등) 그때부터 켠다.
  const kbdOn = () => {
    if (document.body.classList.contains('kbd')) return;
    document.body.classList.add('kbd');
    window.dispatchEvent(new Event('resize')); // 안내 줄만큼 판 크기가 바뀌니 다시 배치
  };
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) kbdOn();

  function boardSpotFor(p) {
    const cols = L.board.w / L.S, rows = L.board.h / L.S, sz = P.size(p.cells);
    const other = boardPieces(p)[0];
    if (!other) return { x: Math.round(cols / 2 - sz.w), y: Math.round((rows - sz.h) / 2) };
    return { x: other.x + P.size(other.cells).w, y: other.y }; // 옆에 두면 placeOnBoard 가 닿는 자리로 붙인다
  }

  function kbdPick(n) {
    const p = st.pieces.find((q) => q.slot === n && !q.gone);
    if (!p) return;
    if (p.loc === 'board') { select(p); sfx('select'); return; }
    if (boardPieces().length >= 2) { select(p); return toast('조립판에는 두 조각만 올릴 수 있어요'); }
    const spot = boardSpotFor(p);
    p.loc = 'board';
    p.x = spot.x; p.y = spot.y;
    L.pieceLayer.appendChild(p.wrap);
    select(p);
    placeOnBoard(p, 4);
    updateLabel();
    coachUpdate();
  }

  function kbdMove(dx, dy) {
    const p = st.selected;
    if (!p || p.gone) return;
    if (p.loc !== 'board') return toast('먼저 숫자 키로 조각을 판에 올리세요');
    p.x += dx; p.y += dy;
    const other = boardPieces(p)[0];
    if (other) { p.x = other.x + Math.round(p.x - other.x); p.y = other.y + Math.round(p.y - other.y); } // 칸 단위로 맞춤
    keepInside(p, false);
    animateTo(p, targetFor(p), 90);
    coachUpdate();
  }

  function kbdCycle(back) {
    const list = st.pieces.filter((q) => !q.gone);
    if (!list.length) return;
    const i = list.indexOf(st.selected);
    select(list[(i + (back ? -1 : 1) + list.length) % list.length]);
    sfx('select');
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    kbdOn();
    const shown = (id) => $(id).classList.contains('show');
    if (document.querySelector('.fake-ad, .install-help')) return;
    if (shown('intro')) { if (k === 'Enter' || k === ' ' || k === 'Escape') { e.preventDefault(); $('btn-intro-ok').click(); } return; }
    if (shown('howto')) {
      if (/^[1-5]$/.test(k)) { e.preventDefault(); startPractice(+k); }
      if (k === 'Escape') { e.preventDefault(); $('howto').classList.remove('show'); }
      return;
    }
    if (shown('adoffer')) {
      if (k === 'Enter') { e.preventDefault(); $('btn-ad-hint').click(); }
      if (k === 'Escape') { e.preventDefault(); closeAdOffer(); }
      return;
    }
    if (shown('overlay')) {
      if (k === 'Enter') { e.preventDefault(); $('btn-next').click(); }
      if (k === 'Escape') { e.preventDefault(); $('overlay').classList.remove('show'); $('btn-home').click(); }
      return;
    }
    if ($('title').classList.contains('active')) {
      if (k === 'Enter') { e.preventDefault(); $('btn-start').click(); }
      return;
    }
    if (!st || !$('game').classList.contains('active') || st.done || st.paused) return;
    const map = {
      ArrowLeft: () => kbdMove(-1, 0), ArrowRight: () => kbdMove(1, 0), ArrowUp: () => kbdMove(0, -1), ArrowDown: () => kbdMove(0, 1),
      Tab: () => kbdCycle(e.shiftKey),
      r: () => (st.selected ? transformPiece(st.selected, 'rotate') : toast('먼저 조각을 고르세요')),
      f: () => (st.selected ? transformPiece(st.selected, 'flip') : toast('먼저 조각을 고르세요')),
      Backspace: () => { if (st.selected && st.selected.loc === 'board') { toTray(st.selected); updateLabel(); coachUpdate(); } },
      Enter: () => check(),
      h: () => useHint(),
      Escape: () => $('btn-home').click(),
    };
    map.Delete = map.Backspace;
    map.R = map.r; map.F = map.f; map.H = map.h;
    map['ㄱ'] = map.r; map['ㄹ'] = map.f; map['ㅗ'] = map.h; // 한글 자판 상태에서도 R F H
    if (/^[1-4]$/.test(k)) { e.preventDefault(); return kbdPick(+k - 1); }
    if (map[k]) { e.preventDefault(); map[k](); }
  });

  // 자동 화면 검사(test/e2e)용 창구: 주소에 ?e2e 가 있을 때만 게임 상태를 읽을 수 있게 한다
  if (/[?&]e2e\b/.test(location.search)) window.__decalco = { st: () => st, L: () => L };

  renderTitle();
})();
