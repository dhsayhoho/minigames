// npm install 때 자동 실행(prepare): 이 저장소의 git 훅 폴더를 .githooks 로 지정한다 (푸시 전 검사).
// git 이 없거나 저장소 밖이면 조용히 넘어간다.
const { execFileSync } = require('child_process');
try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: __dirname, stdio: 'ignore' });
} catch (e) { /* 무시 */ }
