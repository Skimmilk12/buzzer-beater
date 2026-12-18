/* Packs the v2 remake into single-file builds — nothing is uploaded, it only writes files.

   node v2/build.js

   Output (in the repo's dist/ folder):
     dist/v2-itch/index.html         for itch.io: one self-contained page
     dist/v2-crazygames/index.html   for CrazyGames: SDK added, outside links removed

   Both strip the install-as-app bits (manifest, offline worker): the portals host
   the files themselves, inside an iframe where neither applies.                   */
const fs = require('fs');
const path = require('path');

const SRC = __dirname;
const DIST = path.join(__dirname, '..', 'dist');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const checks = [];
const must = (html, needle, what) => { if(!html.includes(needle)) throw new Error(what + ' not found'); };

let html = read('index.html');

// 1. inline the stylesheet
const cssTag = '<link rel="stylesheet" href="css/game.css">';
must(html, cssTag, 'stylesheet link');
html = html.replace(cssTag, () => '<style>\n' + read('css/game.css') + '\n</style>');
checks.push('stylesheet inlined');

// 2. inline every script, in page order
let scripts = 0;
html = html.replace(/<script src="(js\/[\w-]+\.js)"><\/script>/g, (m, f) => {
  const code = read(f);
  if(code.includes('</script')) throw new Error(f + ' contains a closing script tag');
  scripts++;
  return '<script>\n' + code + '\n</script>';
});
if(scripts < 8) throw new Error('expected 8 scripts, inlined ' + scripts);
checks.push(scripts + ' scripts inlined');

// 3. no install surface inside a portal iframe
const manifest = '<link rel="manifest" href="./manifest.webmanifest">';
must(html, manifest, 'manifest link');
const swBlock = /if\('serviceWorker' in navigator && location\.protocol === 'https:'\)\{\s*navigator\.serviceWorker\.register\('\.\/sw\.js'\)\.catch\(\(\)=>\{\}\);\s*\}/;
if(!swBlock.test(html)) throw new Error('offline worker registration not found');
html = html.replace(/<link rel="apple-touch-icon" href="\.\/icon-192\.png">\r?\n/, '').replace(swBlock, '');
checks.push('offline worker and app icon links removed');

function write(name, out){
  const dir = path.join(DIST, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), out);
  console.log('built dist/' + name + '/index.html  (' + Math.round(out.length/1024) + ' KB)');
}

const shareLine = "const SHARE_URL = 'https://skimmilk12.github.io/buzzer-beater/';";
must(html, shareLine, 'share link line');

// itch.io: a shared score sends friends to the itch page they can play it on; drop the manifest
const itchShare = "const SHARE_URL = 'https://skimmilk12.itch.io/buzzer-beater';";
write('v2-itch', html.replace(manifest + '\r\n', '').replace(manifest + '\n', '').replace(shareLine, itchShare));
checks.push('itch build shares the itch page link');

// CrazyGames: their SDK instead of the manifest, and no links that leave the portal
const sdk = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>';
write('v2-crazygames', html.replace(manifest, sdk).replace(shareLine, "const SHARE_URL = '';"));

checks.forEach(c => console.log('  ok: ' + c));
