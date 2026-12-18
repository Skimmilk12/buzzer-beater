/* Films the game playing itself in real time (a robot thumb that lets go near the band) and saves
   one picture every few hundred milliseconds, so the moments a player really sees can be reviewed.

   Run:   node v2/tools/film.js <width> <height> <error 0..3> <frames> <ms between> <ms to skip first>
   e.g.   node v2/tools/film.js 390 844 0.3 30 300 9000        (a tall phone, 9 seconds in)
   Optional: FILM_JS="clock = 3"  runs that line in the page just before filming starts.
   Pictures go to v2/tools/out/ (ignored by git) or to the folder named in FILM_OUT.
   Needs: the game served at http://127.0.0.1:8741/v2/ and Google Chrome installed. Nothing is
          downloaded or uploaded: it starts its own hidden Chrome with a throwaway profile and closes it. */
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


    const W0 = +(process.argv[2] || 1920), H0 = +(process.argv[3] || 1080);
    await send('Emulation.setDeviceMetricsOverride', { width: W0, height: H0, deviceScaleFactor: 1, mobile: false });
    let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
    await run(`localStorage.clear(); localStorage.setItem('buzzerBeaterHigh','60'); localStorage.setItem('bbCoins','85'); localStorage.setItem('bbPlayed','1'); localStorage.setItem('bbTut','1'); localStorage.setItem('bbGift', JSON.stringify({ day: dailyKey(), n: 1 }));`);
    p = loaded(); await send('Page.reload', { ignoreCache: true }); await p;
    await sleep(1200);
    // real-time play: a robot thumb that lets go in the band, with a little human error
    await run(`navigator.vibrate = () => true; $('giftOverlay').classList.add('hidden');
      window.__auto = true; window.__err = ${process.argv[4] || 0.3};
      (function thumb(){ if(!window.__auto) return; requestAnimationFrame(thumb);
        if(state !== 'play' || !ball || !ball.held) return;
        if(!charging){ if(!window.__wait) window.__wait = performance.now() + 380; if(performance.now() > window.__wait){ window.__wait = 0; window.__aim = (Math.random()*2 - 1)*window.__err; press('pointer'); } return; }
        const tg = hoop2 || hoop; if(chargeP >= perfectP(tg) + window.__aim*bandTol()) release('pointer'); })();
      startGame('classic');`);
    const T0 = Date.now(); const N = +(process.argv[5] || 40), EVERY = +(process.argv[6] || 250), SKIP = +(process.argv[7] || 0);
    await sleep(SKIP);
    if(process.env.FILM_JS) await run(process.env.FILM_JS);
    for(let i=0;i<N;i++){
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: { x:0, y:0, width: W0, height: H0, scale: W0 < 600 ? 1 : 0.5 } });
      fs.writeFileSync(path.join(OUT, 'f' + String(i).padStart(2,'0') + '.jpg'), Buffer.from(shot.data, 'base64'));
      const st = await run(`return JSON.stringify({t: ${'0'}, state, score, streak, quarter, clock: +clock.toFixed(1)})`);
      console.log(i, Date.now() - T0, st);
      await sleep(EVERY);
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
