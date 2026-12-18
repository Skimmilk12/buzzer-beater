/* Stages the online duel's screens (title button, lobby, friend code, countdown, the game with the other player
   on the court, the result) at any window size, to check they read well on that screen.

   Run:   node v2/tools/duel-screens.js <width> <height>        e.g.  node v2/tools/duel-screens.js 390 844
   Pictures go to v2/tools/out/duel-<width>x<height>/ (ignored by git).
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. The match server does not
   have to be running: every screen here is staged by hand. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const GAME = process.env.BB_URL || 'http://127.0.0.1:8741/v2/';
const PORT = 9347;
const SW = +process.argv[2] || 1280, SH = +process.argv[3] || 800;
const OUT = process.env.FILM_OUT || path.join(__dirname, 'out', 'duel-' + SW + 'x' + SH);
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* the same little test rig used while building: stop the clock and step the game by hand */
const RIG = `
  navigator.vibrate = () => true; window._pause = togglePause; togglePause = () => {};
  window._tick = tickGame; tickGame = () => {};
  window.__run = n => { for(let i=0;i<n;i++){ _tick(1/60); } scoreShown = score; updateHUD(); };
  window.__fly = () => { let n = 0; while(ball && !ball.held && state === 'play' && n++ < 500) _tick(1/60); };
  window.__shot = off => { press('pointer'); __run(2); chargeP = perfectP(hoop2 || hoop) + off*bandTol(); release('pointer'); __fly(); __run(8); };
  window.__midair = (off, frames) => { press('pointer'); __run(2); chargeP = perfectP(hoop2 || hoop) + off*bandTol(); release('pointer'); __run(frames); };
  window.__hold = id => { const e = $(id); e.style.animation = 'none'; e.style.opacity = 1; };
  window.__clean = () => { $('qBanner').classList.remove('show'); $('toasts').innerHTML = ''; bannerUntil = 0; hudBoxesAt = -1e9; };
  $('giftOverlay').classList.add('hidden');
`;

const ALL = { buzzerBeaterHigh: '200', bbCoins: '140', bbPlayed: '1', bbTut: '1', bbDuelName: '9,3', bbDuelRec: '{"w":3,"l":1,"d":0,"run":2}' };
/* a staged match against a silent opponent, 41 seconds left */
const LIVE = `Duel.phase = 'lobby'; Duel.arm([12, 6], null, 77, 0); Duel.begin(); Duel.endAt = Duel.now() + 41000; __run(200); __clean(); `;
/* the same against a bot that has been told to hold its fire, so the picture is the same every time */
const BOT = `Duel.phase = 'lobby'; Duel.startBot('', 2); Duel.cpu.next = 1e15;
  Duel.startAt = Duel.now(); Duel.endAt = Duel.now() + 41000; Duel.begin(); __run(200); __clean(); `;
const SHOTS = [
  { out: '1-title.png', save: ALL, stage: `` },
  { out: '2-lobby.png', save: ALL, stage: `Duel.open(); Duel.online = 4; Duel.paintLobby(); $('duelOnline').textContent = '3 OTHER PLAYERS ONLINE NOW';` },
  { out: '3-friend-code.png', save: ALL, stage: `Duel.open(); Duel.phase = 'wait'; Duel.roomCode = 'HKTW'; Duel.panel('wait'); Duel.paintWait();` },
  { out: '2b-lobby-nobody.png', save: ALL, stage: `Duel.open(); Duel.connected = () => true; Duel.online = 1; Duel.paintLobby();` },
  { out: '4-looking.png', save: ALL, stage: `Duel.open(); Duel.find(); Duel.botAt = 1e15;` },
  { out: '4b-bot-steps-in.png', save: ALL, stage: `Duel.open(); Duel.find(); Duel.lastBot = -1; Duel.startBot('', 4);`, wait: 900 },
  { out: '5-countdown.png', save: ALL, stage: `Duel.open(); Duel.arm([12, 6], null, 77, 2500);`, wait: 800 },
  { out: '13-bot-playing.png', save: ALL, stage: BOT + `__shot(0); Duel.foeScore = 31; Duel.foeStreak = 3; duelFrame(); __run(20);
      { const t = Date.now(); Duel.now = () => t; Duel.shots.push({ at: t - 560, land: t + 340, make: true, pts: 6, owe: 0 }); } __midair(0, 14);` },
  { out: '15-bot-jump.png', save: ALL, stage: BOT + `for(let i=0;i<3;i++) __shot(0); Duel.foeScore = 12; duelFrame(); __run(20); __clean();
      { const t = Date.now(); Duel.now = () => t; Duel.shots.push({ at: t - 200, land: t + 700, make: true, pts: 6, owe: 0 }); } __run(2);` },
  { out: '16-bot-miss.png', save: ALL, stage: BOT + `for(let i=0;i<4;i++) __shot(0); Duel.foeScore = 9; duelFrame(); __run(20); __clean();
      { const t = Date.now(); Duel.now = () => t; Duel.shots.push({ at: t - 1080, land: t - 180, make: false, pts: 0, owe: 0, done: true }); } __run(2);` },
  { out: '14-bot-beaten.png', save: ALL, wait: 900,
    stage: BOT + `for(let i=0;i<6;i++) __shot(0); Duel.foeScore = 58; Duel.endAt = Duel.now(); Duel.cpu.next = 1e15; __run(4);` },
  { out: '6-cannot-connect.png', save: ALL, stage: `Duel.open(); Duel.panel('fail');` },
  { out: '7-playing-behind.png', save: ALL, stage: LIVE + `__shot(0); Duel.foeScore = 31; duelFrame(); __run(20); __midair(0, 14);` },
  { out: '8-playing-ahead.png', save: ALL, stage: LIVE + `for(let i=0;i<5;i++) __shot(0); Duel.foeScore = 22; duelFrame(); __run(30); __clean();` },
  { out: '9-pause.png', save: ALL, stage: LIVE + `__shot(0); Duel.foeScore = 31; duelFrame(); __run(5); _pause();` },
  { out: '10-you-win.png', save: ALL, wait: 900,
    stage: LIVE + `for(let i=0;i<6;i++) __shot(0); Duel.cpu = null; Duel.result = { you: score, foe: 58, why: 'done' }; Duel.foeScore = 58; Duel.endAt = Duel.now(); __run(4);` },
  { out: '11-you-lose.png', save: ALL, wait: 900,
    stage: LIVE + `__shot(0); __shot(0); Duel.cpu = null; Duel.result = { you: score, foe: 96, why: 'done' }; Duel.foeScore = 96; Duel.endAt = Duel.now(); __run(4); Duel.foeWants = true; Duel.paintOver();` },
  { out: '12-waiting-for-them.png', save: ALL, wait: 900,
    stage: LIVE + `__shot(0); __shot(0); Duel.cpu = null; Duel.connected = () => true; Duel.send = () => {}; Duel.foeScore = 18; Duel.endAt = Duel.now(); __run(4);` },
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
