/* Taps every control on the title screen with real touch events on a phone-sized screen and prints
   what opened: rivals, how to play, locker, missions, daily challenge. Also reports each button's size.

   Run:   node v2/tools/touch-title.js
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
    const q = async js => JSON.parse(await run('return JSON.stringify(' + js + ')'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    let p = loaded(); await send('Page.navigate', { url: GAME }); await p;
    await run(`localStorage.clear(); localStorage.setItem('buzzerBeaterHigh','130'); localStorage.setItem('bbCoins','300'); localStorage.setItem('bbPlayed','1'); localStorage.setItem('bbTut','1'); localStorage.setItem('bbGift', JSON.stringify({ day: dailyKey(), n: 1 }));`);
    p = loaded(); await send('Page.reload', { ignoreCache: true }); await p;
    await sleep(1500);
    const touch = async (type, x, y) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(70); await touch('touchEnd', x, y); };
    const tapEl = async id => { const r = await q(`(() => { const r = $('${id}').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return {x: r.left + r.width/2, y: r.top + r.height/2, w: Math.round(r.width), h: Math.round(r.height), top: e ? (e.id || e.className || e.tagName) : null}; })()`); await tap(r.x, r.y); await sleep(900); return r; };
    const snap = async n => { const sh = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60, clip: {x:0,y:0,width:390,height:844,scale:1} }); fs.writeFileSync(path.join(OUT, n + '.jpg'), Buffer.from(sh.data, 'base64')); };
    const st = `{state, mode, gift: !$('giftOverlay').classList.contains('hidden'), locker: !$('lockerOverlay').classList.contains('hidden'), rivals: !$('rivalsOverlay').classList.contains('hidden'), how: !$('howOverlay').classList.contains('hidden'), missions: $('missionBox').classList.contains('open')}`;
    console.log('title   ', JSON.stringify(await q(st)));
    console.log('rivalCard', JSON.stringify(await tapEl('rivalCard')), JSON.stringify(await q(st))); await snap('t1-rivals');
    console.log('rvClose ', JSON.stringify(await tapEl('rvClose')), JSON.stringify(await q(st)));
    console.log('howBtn  ', JSON.stringify(await tapEl('howBtn')), JSON.stringify(await q(st))); await snap('t2-how');
    console.log('howClose', JSON.stringify(await tapEl('howClose')), JSON.stringify(await q(st)));
    console.log('locker  ', JSON.stringify(await tapEl('lockerBtn')), JSON.stringify(await q(st))); await snap('t3-locker');
    console.log('lockBack', JSON.stringify(await tapEl('lockerBackBtn')), JSON.stringify(await q(st)));
    console.log('mission ', JSON.stringify(await tapEl('missionHead')), JSON.stringify(await q(st))); await snap('t4-missions');
    console.log('mission2', JSON.stringify(await tapEl('missionHead')), JSON.stringify(await q(st)));
    console.log('daily   ', JSON.stringify(await tapEl('dailyBtn')), JSON.stringify(await q(st))); await snap('t5-daily');
    ws.close();
  } finally {
    chrome.kill();
    await sleep(600);
    try{ fs.rmSync(profile, { recursive: true, force: true }); }catch(e){}
  }
}
main().catch(e => { console.error('FAILED: ' + e.message); process.exit(1); });
