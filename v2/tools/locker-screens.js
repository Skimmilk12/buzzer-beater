/* Photographs the locker (every tab, a few chosen items, the moment of buying) at any window size.

   Run:   node v2/tools/locker-screens.js <width> <height>        e.g.  node v2/tools/locker-screens.js 390 844
   Pictures go to v2/tools/out/locker-<width>x<height>/ (ignored by git).
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const GAME = process.env.BB_URL || 'http://127.0.0.1:8741/v2/';
const PORT = 9347;
const SW = +process.argv[2] || 1280, SH = +process.argv[3] || 800;
const OUT = process.env.FILM_OUT || path.join(__dirname, 'out', 'locker-' + SW + 'x' + SH);
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const RIG = `navigator.vibrate = () => true; $('giftOverlay').classList.add('hidden'); $('lockerOverlay').style.transition = 'none';
  window.__open = (tab, id) => { lockerTab = tab; openLocker(); if(id){ lockerSel = id; renderBadgeWall(); const c = document.querySelector('.lkCard.sel'); if(c) c.scrollIntoView({ block:'center' }); } };
`;
/* a player a few evenings in: some coins, the early gear, the first rivals beaten */
const MID = { buzzerBeaterHigh: '380', bbCoins: '1134', bbPlayed: '1', bbTut: '1', bbKits: '["rookie","city","sunset","forest"]', bbKit: 'city',
  bbBalls: '["mint","gum","beach"]', bbBadges: '["inferno","gold","splash","galaxy"]', bbSkin: 'beach',
  bbLife: '{"makes":1840,"swishes":600,"perfects":410,"bb":37,"games":96,"days":11,"coins":5200,"day":""}' };
const RICH = Object.assign({}, MID, { bbCoins: '21500' });
const SHOTS = [
  { out: '1-title.png', save: MID, stage: `` },
  { out: '2-balls.png', save: MID, stage: `__open('balls');` },
  { out: '3-ball-legendary.png', save: MID, stage: `__open('balls', 'thunder');` },
  { out: '4-ball-mythic.png', save: MID, stage: `__open('balls', 'hole');` },
  { out: '5-ball-feat.png', save: MID, stage: `__open('balls', 'saturn');` },
  { out: '6-outfits.png', save: MID, stage: `__open('kits');` },
  { out: '7-outfit-legendary.png', save: MID, stage: `__open('kits', 'angel');` },
  { out: '8-outfit-mythic.png', save: MID, stage: `__open('kits', 'flame');` },
  { out: '9-outfit-epic.png', save: MID, stage: `__open('kits', 'hero');` },
  { out: '10-courts.png', save: MID, stage: `__open('courts', 'beach');` },
  { out: '11-player.png', save: MID, stage: `__open('looks');` },
  { out: '12-can-buy.png', save: RICH, stage: `__open('balls', 'comet');` },
  { out: '13-just-bought.png', save: RICH, stage: `__open('balls', 'comet'); lockerAction();`, wait: 260 },
].map(s => ({ w: SW, h: SH, ...s }));

async function main(){
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-shots-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--window-size=1920,1080', 'about:blank'],
    { stdio: 'ignore' });
  try{
    let target = null;
    for(let i=0;i<40 && !target;i++){
      await sleep(250);
      try{ const list = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json(); target = list.find(t => t.type === 'page'); }catch(e){}
    }
    if(!target) throw new Error('Chrome did not start');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let seq = 0; const waiting = new Map(), listeners = [];
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if(m.id && waiting.has(m.id)){ const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
      else for(const l of listeners) l(m);
    };
    const send = (method, params) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
    const loaded = () => new Promise(res => { const l = m => { if(m.method === 'Page.loadEventFired'){ listeners.splice(listeners.indexOf(l), 1); res(); } }; listeners.push(l); });
    const run = async code => {
      const r = await send('Runtime.evaluate', { expression: '(async () => {' + code + '\n})()', awaitPromise: true, returnByValue: true });
      if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
      return r.result.value;
    };
    await send('Page.enable'); await send('Runtime.enable');

    for(const s of SHOTS){
      await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: false });
      let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
      await run(`localStorage.clear(); const save = ${JSON.stringify(s.save)}; for(const k in save) localStorage.setItem(k, save[k]);
                 localStorage.setItem('bbGift', JSON.stringify({ day: dailyKey(), n: 1 }));`);
      p = loaded(); await send('Page.reload', { ignoreCache: true }); await p;
      await sleep(1200);
      await run(RIG + s.stage);
      await sleep(s.wait || 500);
      if(s.after) await run(s.after);
      await sleep(250);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const dest = path.join(OUT, s.out);
      fs.writeFileSync(dest, Buffer.from(shot.data, 'base64'));
      console.log('wrote ' + s.out + '  (' + Math.round(fs.statSync(dest).size/1024) + ' KB)');
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
