// Claude Code Stop 훅: 게임 코드가 바뀐 채로 작업을 끝내려 하면 퍼즐 검사(npm test)를 돌린다.
// 실패하면 종료 코드 2 → Claude 는 멈추지 못하고, 아래 실패 내용을 보고 고친다.
// 같은 멈춤 시도에서 두 번째 호출(stop_hook_active)이면 그냥 통과시킨다 (무한 반복 방지).
// Windows 에서도 돌도록 bash·jq 없이 Node 로만 쓴다.
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { /* 입력 없음 */ }
if (input.stop_hook_active) process.exit(0);

const git = (args, cwd) => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return ''; } };
const root = (git(['rev-parse', '--show-toplevel'], process.env.CLAUDE_PROJECT_DIR || process.cwd()) || '').trim();
if (!root) process.exit(0);

// 아직 커밋 안 한 변경 + 아직 푸시 안 한 커밋 중에 게임 폴더가 있는지
const changed = [
  ...git(['status', '--porcelain'], root).split('\n').map((l) => l.slice(3)),
  ...git(['diff', '--name-only', '@{upstream}..HEAD'], root).split('\n'),
].map((f) => f.trim()).filter(Boolean);
const games = [...new Set(changed.map((f) => f.split('/')[0]).filter((d) => fs.existsSync(path.join(root, d, 'test'))))];
if (!games.length) process.exit(0);

for (const g of games) {
  try {
    execFileSync(process.execPath, ['--test', 'test/*.test.js'], { cwd: path.join(root, g), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const out = String(e.stdout || '') + String(e.stderr || '');
    const lines = out.split('\n').filter((l) => /^not ok|error:|expected|actual|Error/.test(l.trim())).slice(0, 25);
    process.stderr.write(`[stop-check] ${g}/ 퍼즐 검사(npm test)가 실패했습니다. 고친 뒤 다시 끝내세요. 규칙을 일부러 바꾼 거라면 테스트와 docs/decisions.md 도 같이 고치세요.\n` + lines.join('\n') + '\n');
    process.exit(2);
  }
}
process.exit(0);
