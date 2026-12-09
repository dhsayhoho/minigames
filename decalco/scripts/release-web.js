// 웹 배포 한 번에: 퍼즐 검사 → 웹 빌드 → 옆 저장소(dhsayhoho.github.io/decalco)에 복사 → 다음에 할 일 안내
//   npm run release:web
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
const site = path.resolve(root, '..', '..', 'dhsayhoho.github.io');
if (!fs.existsSync(path.join(site, '.git'))) {
  console.error('dhsayhoho.github.io 저장소가 minigames 옆에 없습니다: ' + site);
  process.exit(1);
}
const run = (args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
run(['--test', 'test/*.test.js']);
run([path.join(root, 'scripts', 'build-web.js'), 'web', path.join(site, 'decalco')]);
console.log('\n다음: 홈페이지 저장소를 커밋·푸시하면 1~3분 뒤 반영됩니다.');
console.log('  cd ' + site);
console.log('  git add -A && git commit -m "Update Decalco web version" && git push origin main');
