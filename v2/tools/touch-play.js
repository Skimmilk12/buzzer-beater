/* A phone-sized, touch-only first session: tap PLAY, do the warm-up, play, lose, take the reward card.
   Prints what happened at each step and any error the page throws; saves pictures along the way.

   Run:   node v2/tools/touch-play.js
   Pictures go to v2/tools/out/ (ignored by git) or to the folder named in FILM_OUT.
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
    listeners.push(m => {
      if(m.method === 'Runtime.exceptionThrown') console.log('!! EXCEPTION', (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300));
      if(m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) console.log('!! console.' + m.params.type, JSON.stringify(m.params.args.map(a => a.value || a.description)).slice(0, 300));
    });



    // a phone: touch only, 390x844, 3x pixels
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36' });
    let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
    await run(`localStorage.clear();`);
    p = loaded(); await send('Page.reload', { ignoreCache: true }); await p;
    await sleep(1500);
    const touch = async (type, x, y) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const tap = async (x, y, hold) => { await touch('touchStart', x, y); await sleep(hold || 60); await touch('touchEnd', x, y); };
    const q = async js => JSON.parse(await run('return JSON.stringify(' + js + ')'));
    const log = (k, v) => console.log(k, JSON.stringify(v));
    log('boot', await q(`{state, LMODE, w: innerWidth, h: innerHeight, portrait: stage.classList.contains('portrait'), touch: 'ontouchstart' in window}`));
    { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-a-title.jpg'), Buffer.from(sh.data, 'base64')); }
    // tap PLAY
    const pb = await q(`(() => { const r = $('classicBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height}; })()`);
    log('playBtn', pb);
    await tap(pb.x, pb.y);
    await sleep(900);
    { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-b-warmup.jpg'), Buffer.from(sh.data, 'base64')); }
    log('afterPlay', await q(`{state, tut: !!tut, held: !!(ball && ball.held)}`));
    // warm-up: hold anywhere until the meter reaches the band, three times
    let frameMs = [];
    for(let i=0;i<7;i++){
      const st = await q(`{state, tut: !!tut, score, held: !!(ball && ball.held)}`);
      if(st.state !== 'play') break;
      // wait for the ball to be back in hand
      for(let k=0;k<40;k++){ if((await q(`!!(ball && ball.held)`))) break; await sleep(120); }
      await touch('touchStart', 200, 600);
      let rel = false;
      for(let k=0;k<200;k++){
        const m = await q(`{c: charging, p: chargeP, t: perfectP(hoop2||hoop)}`);
        if(m.c && m.p >= m.t - 0.004){ rel = true; break; }
        await sleep(8);
      }
      await touch('touchEnd', 200, 600);
      await sleep(500);
    { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-c-shot' + i + '.jpg'), Buffer.from(sh.data, 'base64')); }
      await sleep(1200);
      log('shot' + i, Object.assign({rel}, await q(`{state, tut: !!tut, score, makes, clock: +clock.toFixed(1)}`)));
    }
    log('audio', await q(`{ctx: AudioFX.ctx ? AudioFX.ctx.state : 'none', muted: AudioFX.muted, music: Music.enabled}`));
    // let the clock run out with a ball in the air, then play again by touch
    await run(`clock = 1.2; levelHold = 0;`);
    await sleep(4200);
    log('over', await q(`{state, score, over: !$('overOverlay').classList.contains('hidden')}`));
    { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-d-over.jpg'), Buffer.from(sh.data, 'base64')); }
    // the reward card: tap its button
    const ul = await q(`(() => { const o = $('unlockOverlay'); const r = $('ulBtn').getBoundingClientRect(); return {open: !o.classList.contains('hidden'), x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    if(ul.open){ await tap(ul.x, ul.y); await sleep(1200); log('rewardTap', await q(`{state, court, unlockOpen: !$('unlockOverlay').classList.contains('hidden'), clock: +clock.toFixed(1)}`));
      { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-f-cage.jpg'), Buffer.from(sh.data, 'base64')); }
      await run(`clock = 0.3; levelHold = 0;`); await sleep(4200); }
    const ab = await q(`(() => { const r = $('againBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(ab.x, ab.y); await sleep(1200);
    log('again', await q(`{state, score, clock: +clock.toFixed(1), tut: !!tut}`));
    // daily challenge from the menu
    await run(`clock = 0.3; levelHold = 0;`); await sleep(3800);
    const mb = await q(`(() => { const r = $('menuBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(mb.x, mb.y); await sleep(900);
    log('menu', await q(`{state}`));
    const db = await q(`(() => { const r = $('dailyBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(db.x, db.y); await sleep(1200);
    log('daily', await q(`{state, mode, top: $('qTop').textContent, title: $('qTitle').textContent}`));
    // locker and rivals by touch
    await run(`clock = 0.3; levelHold = 0;`); await sleep(3800);
    await tap(mb.x, mb.y); await sleep(900);
    const lb = await q(`(() => { const r = $('lockerBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(lb.x, lb.y); await sleep(900);
    log('locker', await q(`{open: !$('lockerOverlay').classList.contains('hidden')}`));
    { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, 'touch-e-locker.jpg'), Buffer.from(sh.data, 'base64')); }
    const bb = await q(`(() => { const r = $('lockerBackBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(bb.x, bb.y); await sleep(700);
    const rc = await q(`(() => { const r = $('rivalCard').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2}; })()`);
    await tap(rc.x, rc.y); await sleep(700);
    log('rivals', await q(`{locker: !$('lockerOverlay').classList.contains('hidden'), rivals: !$('rivalsOverlay').classList.contains('hidden'), state}`));
    await run(`closeRivals(); startGame('classic');`); await sleep(600);
    // frame cost while playing
    log('frame', await q(`(() => { const t0 = performance.now(); for(let i=0;i<60;i++){ lastDrawAt = performance.now() - 16.67; draw(); } return {msPerDraw: +((performance.now() - t0)/60).toFixed(2), dpr: devicePixelRatio, cw: cv.width, ch: cv.height}; })()`));
    // open the menu with a tap, then HOW TO PLAY, then close
    const tb = await q(`(() => { const r = $('trayBtn').getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height}; })()`);
    await tap(tb.x, tb.y); await sleep(500);
    log('afterMenuTap', Object.assign({tb}, await q(`{state, pause: !$('pauseOverlay').classList.contains('hidden'), tray: stage.classList.contains('trayOpen')}`)));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    fs.writeFileSync(path.join(OUT, 'touch-menu.jpg'), Buffer.from(shot.data, 'base64'));
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
