/* Loads the game at many phone and tablet sizes and prints how the stage fits each one, then changes
   the size in the middle of a game (a browser's address bar sliding away) to check nothing breaks.
   Each line: window width height, layout, extra sky, stage left top width height, canvas pixels.

   Run:   node v2/tools/viewport-sizes.js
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
    const M = `(() => { const r = stage.getBoundingClientRect(); return [innerWidth, innerHeight, LMODE, SKYPAD, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), cv.width + 'x' + cv.height].join(' '); })()`;
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
    await sleep(1200);
    console.log('390x844 ', await q(M));
    for(const [w, h] of [[360, 640], [412, 915], [600, 800], [360, 740], [430, 932], [844, 390], [1280, 800], [1024, 768], [1500, 1000], [1366, 768], [1100, 1000], [390, 844]]){
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await sleep(700);
      console.log(w + 'x' + h + ' ', await q(M));
    }
    // mid-run: the address bar slides away (taller viewport) while playing
    await run(`$('giftOverlay').classList.add('hidden'); localStorage.setItem('bbTut','1'); tutSeen = true; startGame('classic');`);
    await sleep(500);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await sleep(600);
    console.log('play 390x780 ', await q(M), await q('state'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(600);
    console.log('play 390x844 ', await q(M), await q('state'));
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
