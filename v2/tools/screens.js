/* Stages the same nine moments as the store screenshots (title, basket, level card, two hoops, on fire,
   result, rivals, a play shot, new-court card) at any window size, to check the layout on that screen.

   Run:   node v2/tools/screens.js <width> <height>        e.g.  node v2/tools/screens.js 1024 768
   Pictures go to v2/tools/out/screens-<width>x<height>/ (ignored by git).
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const GAME = process.env.BB_URL || 'http://127.0.0.1:8741/v2/';
const PORT = 9347;
const SW = +process.argv[2] || 1280, SH = +process.argv[3] || 800;
const OUT = process.env.FILM_OUT || path.join(__dirname, 'out', 'screens-' + SW + 'x' + SH);
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* the same little test rig used while building: stop the clock and step the game by hand */
const RIG = `
  navigator.vibrate = () => true; togglePause = () => {};
  window._tick = tickGame; tickGame = () => {};
  window.__run = n => { for(let i=0;i<n;i++){ _tick(1/60); } scoreShown = score; updateHUD(); };
  window.__fly = () => { let n = 0; while(ball && !ball.held && state === 'play' && n++ < 500) _tick(1/60); };
  window.__shot = off => { press('pointer'); __run(2); chargeP = perfectP(hoop2 || hoop) + off*bandTol(); release('pointer'); __fly(); __run(8); };
  window.__midair = (off, frames) => { press('pointer'); __run(2); chargeP = perfectP(hoop2 || hoop) + off*bandTol(); release('pointer'); __run(frames); };
  window.__hold = id => { const e = $(id); e.style.animation = 'none'; e.style.opacity = 1; };
  window.__clean = () => { $('qBanner').classList.remove('show'); $('toasts').innerHTML = ''; bannerUntil = 0; hudBoxesAt = -1e9; };
  $('giftOverlay').classList.add('hidden');
`;

const SHOTS = [
  { out: 'v2-1-title-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '96', bbCoins: '140', bbPlayed: '1', bbTut: '1' },
    stage: `` },
  { out: 'v2-2-swish-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '60', bbCoins: '85', bbPlayed: '1', bbTut: '1' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; __shot(0); clock = 21; __shot(0); clock = 22; __shot(0.3); clock = 22.4; __run(4); __clean();` },
  { out: 'v2-3-level-up-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '130', bbCoins: '210', bbPlayed: '1', bbTut: '1', bbCourt: 'street' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; for(let i=0;i<6;i++){ clock = 22; __shot(i % 2 ? 0.4 : 0); } __run(6); __hold('qBanner');` },
  { out: 'v2-4-two-hoops-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '130', bbCoins: '210', bbPlayed: '1', bbTut: '1', bbCourt: 'beach' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; qModifiers = qModifiers.filter(m => m !== 'GOLD_RUSH'); let n = 0; while(!hoop2 && n++ < 60){ clock = 24; if(streak > 7) streak = 7; __shot(0); } levelHold = 0; __run(30); press('pointer'); __run(2); chargeP = perfectP(hoop2 || hoop) - 0.1; __run(1); __clean();` },
  { out: 'v2-5-on-fire-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '400', bbCoins: '520', bbPlayed: '1', bbTut: '1', bbCourt: 'neon' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; for(let i=0;i<11;i++){ clock = 26; __shot(0); } clock = 27; __clean(); __midair(0, 34);` },
  { out: 'v2-6-you-beat-a-rival-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '45', bbCoins: '85', bbPlayed: '1', bbTut: '1' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; let n = 0; while(score < 95 && n++ < 20){ clock = 20; __shot(0.7); } clock = 0.02; __run(500);`,
    wait: 3200, after: `clearTimeout(unlockTimer); $('unlockOverlay').classList.add('hidden'); $('finalScoreEl').textContent = score;` },
  { out: 'v2-7-rivals-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '130', bbCoins: '210', bbPlayed: '1', bbTut: '1' },
    stage: `openRivals();` },
  { out: 'v2-8-phone-1080x1920.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '60', bbCoins: '85', bbPlayed: '1', bbTut: '1', bbCourt: 'street' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; __shot(0); clock = 21; __shot(0); clock = 22; __shot(0); clock = 22.4; __shot(0.3); clock = 23; __run(4); __clean();` },
  { out: 'v2-9-new-court-1920x1080.png', w: SW, h: SH,
    save: { buzzerBeaterHigh: '45', bbCoins: '85', bbPlayed: '1', bbTut: '1' },
    stage: `startGame('classic'); __run(220); bannerUntil = 0; let n = 0; while(score < 95 && n++ < 20){ clock = 20; __shot(0.7); } clock = 0.02; __run(500);`,
    wait: 2600 },
];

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
