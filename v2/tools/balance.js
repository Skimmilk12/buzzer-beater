/* Balance check: plays whole games with a simulated thumb whose timing is off by a human-like amount
   (a bell curve, in milliseconds), and prints how far each kind of player gets.
   For each skill level: scores (low / middle / high of the games played), seconds a game lasts,
   level reached, share of shots made, and how many games in a hundred beat each rival.

   Run:   node v2/tools/balance.js [games per skill, default 40] [skills in ms, default 15,25,35,50,70]
          BAL_THINK=45 makes the player pause 45 frames (0.75 s) between shots instead of 15.
   Optional: BAL_JS="..." runs that code in the page first, to try different rules without editing the game.
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const GAME = process.env.BB_URL || 'http://127.0.0.1:8741/v2/';   // BB_URL points the test at a packaged build
const PORT = 9347;
const OUT = process.env.FILM_OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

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




    const q = async js => JSON.parse(await run('return JSON.stringify(' + js + ')'));

    const GAMES = +process.argv[2] || 40;
    const SIGMAS = (process.argv[3] || '15,25,35,50,70').split(',').map(Number);
    // frames the player waits between shots: 15 (a quarter second) is someone in the flow, 45 is someone taking their time
    const THINK = Math.max(0, parseInt(process.env.BAL_THINK || '15', 10) || 0);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
    await run(`localStorage.clear(); localStorage.setItem('bbTut','1'); localStorage.setItem('bbPlayed','1'); localStorage.setItem('bbGift', JSON.stringify({ day: dailyKey(), n: 1 }));`);
    p = loaded(); await send('Page.reload', { ignoreCache: true }); await p;
    await sleep(1000);
    await run(`
      $('giftOverlay').classList.add('hidden'); navigator.vibrate = () => true; togglePause = () => {};
      window._tick = tickGame; tickGame = () => {}; draw = () => {};
      window.__gauss = () => { let u = 0; while(!u) u = Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*Math.random()); };
      // one whole game; think = frames the player waits between shots
      window.__game = (sigma, think) => {
        startGame('classic'); for(let i=0;i<5;i++) _tick(1/60);
        let shots = 0, guard = 0, ticks = 0;
        const B = [50, 100, 150, 200, 300, 1e9], bk = B.map(() => [0, 0, 0]);   // per score bracket: shots, makes, frames
        const bi = () => B.findIndex(x => score < x);
        while(state === 'play' && guard++ < 400000){
          bannerUntil = 0; if(popups.length > 6) popups.length = 6;      // looks only; keeps the run fast
          if(ball && ball.held && !charging && levelHold <= 0){
            const b0 = bi(), m0 = makes, t0 = ticks;
            for(let i=0;i<think && state === 'play';i++){ _tick(1/60); ticks++; }
            if(state !== 'play') break;
            press('pointer');
            const tg = (hoop2 && Math.random() < 0.5) ? hoop2 : hoop;
            const t = perfectP(tg)*chargeDur() + __gauss()*sigma/1000;
            const n = Math.max(1, Math.round(t*60));
            for(let i=0;i<n;i++){ _tick(1/60); ticks++; }
            release('pointer'); shots++;
            let fly = 0; while(ball && !ball.held && state === 'play' && fly++ < 600){ _tick(1/60); ticks++; }
            bk[b0][0]++; bk[b0][1] += makes > m0 ? 1 : 0; bk[b0][2] += ticks - t0;
          } else { _tick(1/60); ticks++; }
        }
        $('toasts').innerHTML = ''; toastQ.length = 0; clearTimeout(unlockTimer); $('unlockOverlay').classList.add('hidden');
        return [score, shots, makes, quarter, Math.round(ticks/60), bk];
      };
    `);
    if(process.env.BAL_JS) await run(process.env.BAL_JS);   // try out different rules without editing the game: BAL_JS="bandTol = () => 0.05"
    const rivals = await q('RIVALS.map(r => [r.short, r.score])');
    const pick = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length*f))];
    console.log('games per skill: ' + GAMES + '   (scores and seconds are shown as low 10% / middle / top 10%)');
    for(const sg of SIGMAS){
      const res = [];
      for(let g = 0; g < GAMES; g++) res.push(await q('__game(' + sg + ', ' + THINK + ')'));
      const sc = res.map(r => r[0]), se = res.map(r => r[4]);
      const shots = res.reduce((a, r) => a + r[1], 0), makes = res.reduce((a, r) => a + r[2], 0);
      console.log('timing off by ~' + sg + ' ms:  score ' + [pick(sc, 0.1), pick(sc, 0.5), pick(sc, 0.9)].join(' / ')
        + '   seconds ' + [pick(se, 0.1), pick(se, 0.5), pick(se, 0.9)].join(' / ')
        + '   level ' + pick(res.map(r => r[3]), 0.5) + '   shots made ' + Math.round(100*makes/shots) + '%   best ' + Math.max(...sc)
        + '   baskets per game ' + Math.round(makes/res.length) + '   seconds per shot ' + (se.reduce((a, b) => a + b, 0)/shots).toFixed(2));
      const names = ['0-49', '50-99', '100-149', '150-199', '200-299', '300+'];
      console.log('    by score reached, shots made % (seconds spent there per game): ' + names.map((nm, i) => {
        const sh = res.reduce((a, r) => a + r[5][i][0], 0), mk = res.reduce((a, r) => a + r[5][i][1], 0), fr = res.reduce((a, r) => a + r[5][i][2], 0);
        return sh ? nm + ': ' + Math.round(100*mk/sh) + '% (' + Math.round(fr/60/res.length) + 's)' : nm + ': -';
      }).join('   '));
      console.log('    beats (games in 100): ' + rivals.map(r => r[0] + ' ' + Math.round(100*sc.filter(s => s >= r[1]).length/sc.length)).join(', '));
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
