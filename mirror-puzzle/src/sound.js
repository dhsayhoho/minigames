// 효과음. 소리 파일 없이 Web Audio로 그때그때 만든다.
// 브라우저는 첫 터치 전에는 소리를 못 내게 막으므로, 첫 터치 때 오디오를 깨운다.
(function (root) {
  'use strict';

  let ctx = null, master = null, noiseBuf = null;
  let enabled = true;
  try { enabled = localStorage.getItem('mirror.sound') !== 'false'; } catch (e) { /* 저장 불가 환경 */ }

  function ensure() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    // 아이폰: 무음 스위치가 켜져 있어도 게임 소리는 나게 (소리 끄기는 게임 안 버튼으로)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 미지원 */ }
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function unlock() {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    // 아이폰 사파리는 무음 버퍼를 한 번 틀어야 확실히 열린다
    if (!unlock.done) {
      unlock.done = true;
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start(0);
    }
  }
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) =>
    root.addEventListener(ev, unlock, { capture: true, passive: true }));
  // 앱 전환 뒤 돌아오면 다시 깨운다
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && enabled && ctx.state !== 'running') ctx.resume().catch(() => {});
  });

  // 음 하나: 주파수 f(→ f2로 미끄러짐), 길이 dur초, 파형 type, 크기 vol, 시작 지연 at초
  function tone(f, dur, type, vol, at, f2) {
    const t = ctx.currentTime + (at || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // 바람 소리: 걸러낸 잡음이 from→to 로 쓸려 간다
  function swoosh(from, to, dur, vol) {
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  const SOUNDS = {
    pick: () => tone(620, 0.06, 'sine', 0.12, 0, 760),            // 집기: 톡
    drop: () => tone(420, 0.07, 'sine', 0.12, 0, 330),            // 놓기
    snap: () => { tone(1500, 0.025, 'square', 0.06); tone(900, 0.06, 'triangle', 0.16, 0.02); }, // 딸깍
    rotate: () => swoosh(500, 2200, 0.14, 0.25),                  // 슉
    flip: () => swoosh(2200, 500, 0.14, 0.25),
    select: () => tone(880, 0.035, 'sine', 0.07),
    wrong: () => { tone(220, 0.14, 'triangle', 0.22); tone(165, 0.22, 'triangle', 0.22, 0.13); }, // 뚜둥
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.45 : 0.16, 'triangle', 0.18, i * 0.09)), // 띠리링
    star: (i) => { const f = [1319, 1568, 1976][i] || 1976; tone(f, 0.3, 'sine', 0.15); tone(f * 2, 0.2, 'sine', 0.04); }, // 띵
    hint: () => { tone(700, 0.08, 'sine', 0.12, 0, 1100); tone(1400, 0.1, 'sine', 0.06, 0.06); },
    tick: () => tone(1250, 0.03, 'square', 0.05),                 // 째깍
    timeup: () => { tone(330, 0.2, 'sawtooth', 0.08); tone(247, 0.35, 'sawtooth', 0.08, 0.18); },
  };

  function play(name, arg, delay) {
    if (!enabled || !SOUNDS[name]) return;
    if (delay) { setTimeout(() => play(name, arg), delay * 1000); return; }
    const c = ensure();
    if (!c || c.state !== 'running') return;
    try { SOUNDS[name](arg); } catch (e) { /* 소리는 실패해도 게임은 계속 */ }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem('mirror.sound', String(enabled)); } catch (e) { /* 저장 불가 환경 */ }
    if (enabled) unlock();
    else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  root.Sound = { play, setEnabled, isEnabled: () => enabled };
})(window);
