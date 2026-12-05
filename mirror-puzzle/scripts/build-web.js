// 웹 파일을 만든다. 게임 코드(index.html, src/)는 웹과 앱이 같이 쓴다.
//   node scripts/build-web.js             → www/      앱(Capacitor)용. 광고는 AdMob
//   node scripts/build-web.js web         → dist-web/ 웹용. 광고 없음 + PWA(홈 화면 설치, 오프라인)
//   node scripts/build-web.js web <폴더>   → 웹용을 만들고 그 폴더에 배포 (그 폴더의 privacy.html 은 남긴다)
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const root = path.join(__dirname, '..');
const target = process.argv[2] === 'web' ? 'web' : 'app';
const out = path.join(root, target === 'web' ? 'dist-web' : 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(root, 'src'), path.join(out, 'src'), { recursive: true });
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

if (target === 'web') {
  const w = path.join(root, 'web');
  fs.copyFileSync(path.join(w, 'manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
  fs.copyFileSync(path.join(w, 'pwa.js'), path.join(out, 'pwa.js'));
  fs.cpSync(path.join(w, 'icons'), path.join(out, 'icons'), { recursive: true });
  html = html
    .replace('</head>', [
      '<meta name="description" content="두 조각을 맞붙여 대칭 모양을 만드는 두뇌 퍼즐">',
      '<link rel="manifest" href="manifest.webmanifest">',
      '<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">',
      '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
      '<meta name="mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-title" content="미러 퍼즐">',
      '</head>'].join('\n'))
    .replace('</body>', '<script src="pwa.js"></script>\n</body>');
}
fs.writeFileSync(path.join(out, 'index.html'), html);

if (target === 'web') {
  // 오프라인 캐시 목록과 버전을 서비스 워커에 넣는다
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(out, p).split(path.sep).join('/')); } };
  walk(out);
  let rev = 'dev';
  try { rev = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch (e) { /* git 없음 */ }
  const version = 'mirror-' + rev + '-' + Date.now().toString(36);
  const sw = fs.readFileSync(path.join(root, 'web', 'sw.js'), 'utf8')
    .replace('__VERSION__', version)
    .replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')], null, 2));
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
  console.log('dist-web/ 준비 완료 (' + version + ', 파일 ' + files.length + '개)');

  const dest = process.argv[3];
  if (dest) {
    const d = path.resolve(dest);
    if (!fs.existsSync(d)) throw new Error('배포 폴더가 없습니다: ' + d);
    for (const f of fs.readdirSync(d)) if (f !== 'privacy.html') fs.rmSync(path.join(d, f), { recursive: true, force: true });
    fs.cpSync(out, d, { recursive: true });
    console.log('배포 폴더에 복사: ' + d);
  }
} else {
  console.log('www/ 준비 완료');
}
