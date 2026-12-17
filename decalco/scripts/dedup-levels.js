// 1~MAX단계에서 다른 챕터와 완성 모양이 겹치는 단계를 찾아, 씨앗을 밀어(SEED_SHIFT) 겹치지 않게 하는 표를 만든다.
// 출력된 표를 src/puzzle.js 의 SEED_SHIFT 에 붙여 넣는다. 출시 뒤에는 다시 돌리지 않는다 (문제가 바뀐다).
// 사용: node scripts/dedup-levels.js [MAX=1000]
const P = require('../src/puzzle.js');
const MAX = +process.argv[2] || 1000;
const seen = new Map();
for (let lv = 1; lv <= MAX; lv++) {
  for (;;) {
    const key = P.shapeKey(P.puzzleFor(lv, 0).puzzle.full);
    if (!seen.has(key)) { seen.set(key, lv); break; }
    P.SEED_SHIFT[lv] = (P.SEED_SHIFT[lv] || 0) + 1;
    P.forget(lv);
  }
}
console.log(JSON.stringify(P.SEED_SHIFT));
