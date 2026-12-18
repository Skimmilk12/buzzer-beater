/* Stages the screens that show each court's house rule (title, locker, the rule cards, each court in play,
   the pause card, the new-court card) at any window size, to check they read well on that screen.

   Run:   node v2/tools/courts.js <width> <height>        e.g.  node v2/tools/courts.js 390 844
   Pictures go to v2/tools/out/courts-<width>x<height>/ (ignored by git).
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const GAME = process.env.BB_URL || 'http://127.0.0.1:8741/v2/';
const PORT = 9347;
const SW = +process.argv[2] || 1280, SH = +process.argv[3] || 800;
const OUT = process.env.FILM_OUT || path.join(__dirname, 'out', 'courts-' + SW + 'x' + SH);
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

const ALL = { buzzerBeaterHigh: '600', bbCoins: '140', bbPlayed: '1', bbTut: '1' };   // a best of 600 owns every court
const GO = `startGame('classic'); __run(220); bannerUntil = 0; levelHold = 0; `;
const SHOTS = [
  { out: '1-title.png', save: { ...ALL, bbCourt: 'street' }, stage: `` },
  { out: '2-locker.png', save: { ...ALL, bbCourt: 'street' }, stage: `lockerTab = 'courts'; openLocker(); renderLockerDetail('gym');` },
  { out: '3-rival-card-with-rule.png', save: { ...ALL, bbCourt: 'gym' }, stage: `startGame('classic'); __run(30); __hold('qBanner');` },
  { out: '4-rule-card.png', save: { ...ALL, bbCourt: 'neon' }, stage: `vsShownFor = nextRival(best).id; startGame('classic'); __run(30); __hold('qBanner');` },
  { out: '5-cage-miss.png', save: { ...ALL, bbCourt: 'street' }, wait: 250,
    stage: GO + `__shot(0); press('pointer'); __run(2); chargeP = 0.9; release('pointer'); __fly(); __run(10); __clean();` },
  { out: '6-boardwalk.png', save: { ...ALL, bbCourt: 'beach' },
    stage: GO + `let n = 0; while(!(hoop.tx - LX > L.deepD && !hoop2) && n++ < 40){ clock = 24; __shot(0.1); } __clean(); press('pointer'); __run(14);` },
  { out: '7-gym-shot-clock.png', save: { ...ALL, bbCourt: 'gym' }, stage: GO + `__shot(0); __shot(0); __run(140); __clean();` },
  { out: '8-midnight.png', save: { ...ALL, bbCourt: 'neon' }, stage: GO + `__shot(0); __shot(0); __clean(); press('pointer'); __run(10);` },
  { out: '9-pause.png', save: { ...ALL, bbCourt: 'gym' },
    stage: GO + `for(let i=0;i<7;i++){ clock = 24; __shot(0.2); } __clean(); renderPauseInfo(); $('pauseWhy').textContent = 'GAME PAUSED'; $('pauseOverlay').classList.remove('hidden');` },
  { out: '11-three-tags.png', save: { ...ALL, bbCourt: 'street' },
    stage: GO + `quarter = 5; activeMods = ['HURRY_UP', 'SNIPER']; streak = 7; score = 480; __run(2); __clean();` },
  { out: '12-long-goal.png', save: { buzzerBeaterHigh: '460', bbCoins: '140', bbPlayed: '1', bbTut: '1', bbCourt: 'street' },
    stage: GO + `quarter = 2; activeMods = ['SNIPER']; streak = 7; score = 480; __run(2); __clean();` },
  { out: '10-new-court.png', save: { buzzerBeaterHigh: '300', bbCoins: '140', bbPlayed: '1', bbTut: '1' }, wait: 3200,
    stage: `state = 'over'; queueUnlock('gym', null);` },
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
