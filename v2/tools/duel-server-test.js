/* Checks the match server by connecting pretend players to it.
   run: node v2/tools/duel-server-test.js      (starts its own server on port 8799, stops it at the end) */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8799;
// TEST_URL=ws://127.0.0.1:8787 checks a server that is already running (the Cloudflare version under "wrangler dev",
// started with READY_MS set to 1500) instead of starting the Node one
const URL_WS = process.env.TEST_URL || 'ws://127.0.0.1:' + PORT;
const srv = process.env.TEST_URL ? null
  : spawn(process.execPath, [path.join(__dirname, '..', 'server', 'duel-server.js')], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', READY_MS: '1500' }, stdio: ['ignore', 'pipe', 'inherit'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
function check(name, ok, extra){ console.log((ok ? 'ok:   ' : 'FAIL: ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if(!ok) failed++; }

function player(n){
  const ws = new WebSocket(URL_WS);
  const p = { ws, got: [], n };
  ws.onmessage = e => p.got.push(JSON.parse(e.data));
  p.send = o => ws.send(JSON.stringify(o));
  p.ready = new Promise((res, rej) => { ws.onopen = () => { p.send({ t:'hello', n }); res(); }; ws.onerror = rej; });
  p.last = t => [...p.got].reverse().find(m => m.t === t);
  p.wait = async (t, ms = 3000) => { const end = Date.now() + ms; while(Date.now() < end){ const m = p.last(t); if(m) return m; await sleep(20); } return null; };
  p.clear = () => { p.got.length = 0; };
  return p;
}

(async () => {
  if(srv) await new Promise(r => srv.stdout.once('data', r));
  const health = await fetch(URL_WS.replace(/^ws/, 'http') + '/').then(r => r.text());
  check('health page answers', /^ok( \d+)?$/.test(health), health);

  // quick match
  const a = player([1, 2]), b = player([3, 4]);
  await Promise.all([a.ready, b.ready]);
  a.send({ t:'find' });
  check('first player is told to wait', !!(await a.wait('wait')));
  b.send({ t:'find', q: 9 });
  const pa = await a.wait('paired'), pb = await b.wait('paired');
  check('both are paired', !!pa && !!pb);
  check('each sees the other\'s name', pa && pb && pa.foe.n.join() === '3,4' && pb.foe.n.join() === '1,2', [pa, pb]);
  check('the request number comes back', pb && pb.q === 9 && pa.q === 0, [pa, pb]);
  a.send({ t:'ready' });
  await sleep(300);
  check('no countdown until both are ready', !a.last('match') && !b.last('match'));
  b.send({ t:'ready' });
  const ma = await a.wait('match'), mb = await b.wait('match');
  check('both are matched', !!ma && !!mb);
  check('same seed, same length', ma && mb && ma.seed === mb.seed && ma.secs === 60 && ma.in > 3000, [ma, mb]);

  a.send({ t:'score', s: 6, k: 1 });
  await sleep(300);
  check('a score during the countdown is ignored', !b.last('foe'));
  await sleep(ma.in - 600);
  a.send({ t:'score', s: 6, k: 2 });
  const f1 = await b.wait('foe');
  check('scores reach the other player', f1 && f1.s === 6 && f1.k === 2, f1);
  b.clear();
  a.send({ t:'score', s: 3, k: 0 });      // going down
  a.send({ t:'score', s: 900, k: 0 });    // impossible jump
  await sleep(300);
  check('a falling or impossible score is ignored', !b.last('foe'), b.got);
  b.send({ t:'score', s: 20, k: 3 });
  a.send({ t:'final', s: 14 });
  b.send({ t:'final', s: 26 });
  const ra = await a.wait('result'), rb = await b.wait('result');
  check('both get the result', ra && rb && ra.you === 14 && ra.foe === 26 && rb.you === 26 && rb.foe === 14 && ra.why === 'done', [ra, rb]);

  // rematch
  a.clear(); b.clear();
  a.send({ t:'again' });
  check('the other player hears a rematch is wanted', !!(await b.wait('again')));
  b.send({ t:'again' });
  await a.wait('paired'); await b.wait('paired');
  a.send({ t:'ready' }); b.send({ t:'ready' });
  const m2a = await a.wait('match'), m2b = await b.wait('match');
  check('rematch starts with a new seed', m2a && m2b && m2a.seed === m2b.seed && m2a.seed !== ma.seed, [m2a, m2b]);

  // walking out of a live match
  await sleep(m2a.in + 200);
  a.clear(); b.clear();
  a.send({ t:'leave' });
  const left = await b.wait('result');
  check('leaving a live match gives it to the other player', left && left.why === 'left', left);
  b.clear();
  b.send({ t:'again' });
  check('no rematch with someone who left', !!(await b.wait('gone')));

  // private room
  a.clear(); b.clear();
  a.send({ t:'host' });
  const room = await a.wait('room');
  check('host gets a 4-letter code', room && /^[A-Z]{4}$/.test(room.code), room);
  b.send({ t:'join', code: 'ZZZZ' === (room && room.code) ? 'YYYY' : 'ZZZZ' });
  const err = await b.wait('err');
  check('a wrong code says so', err && err.why === 'noroom', err);
  b.send({ t:'join', code: room.code.toLowerCase() });
  check('the right code pairs them', !!(await a.wait('paired')) && !!(await b.wait('paired')));
  a.send({ t:'ready' }); b.send({ t:'ready' });
  const m3 = await a.wait('match');
  check('and the match starts when both are ready', !!m3 && !!(await b.wait('match')));

  // a connection that just dies in a live match
  await sleep(m3.in + 200);
  a.clear(); b.clear();
  b.ws.close();
  const dead = await a.wait('result');
  check('a dropped connection ends the match for the other player', dead && dead.why === 'left', dead);

  // leaving before the first shot is not a win for anyone
  const e = player([8, 8]), f = player([9, 9]);
  await Promise.all([e.ready, f.ready]);
  e.send({ t:'find' }); await e.wait('wait'); f.send({ t:'find' });
  await e.wait('paired'); await f.wait('paired');
  e.send({ t:'leave' });
  const el = await f.wait('err');
  check('leaving before the start calls the match off, with no winner', el && el.why === 'left' && !f.last('result'), f.got);

  // a player who never comes back to the game
  e.clear(); f.clear();
  e.send({ t:'find' }); await e.wait('wait'); f.send({ t:'find' });
  await e.wait('paired'); await f.wait('paired');
  e.send({ t:'ready' });
  const ne = await e.wait('err', 3000), nf = await f.wait('err', 3000);
  check('a no-show is called off for both', ne && ne.why === 'noshow' && nf && nf.why === 'late', [ne, nf]);

  // finishing, then leaving, does not hand the other player the game
  e.clear(); f.clear();
  e.send({ t:'find' }); await e.wait('wait'); f.send({ t:'find' });
  await e.wait('paired'); await f.wait('paired');
  e.send({ t:'ready' }); f.send({ t:'ready' });
  const m4 = await e.wait('match');
  await sleep(m4.in + 200);
  e.send({ t:'score', s: 50, k: 1 }); e.send({ t:'final', s: 50 }); e.send({ t:'leave' });
  await sleep(300);
  check('a finished player leaving does not end the other player\'s game', !f.last('result'), f.got);
  f.send({ t:'score', s: 10, k: 1 }); f.send({ t:'final', s: 10 });
  const fr = await f.wait('result');
  check('and the true result still arrives', fr && fr.you === 10 && fr.foe === 50 && fr.why === 'done' && !!(await f.wait('gone')), f.got);

  // an answer to an old request: cancel crosses a pairing
  e.clear(); f.clear();
  e.send({ t:'find', q: 1 }); await e.wait('wait'); f.send({ t:'find', q: 2 });
  await f.wait('paired');
  e.send({ t:'cancel' });
  const fc = await f.wait('err');
  check('cancelling after a pairing frees the other player', fc && fc.why === 'left', f.got);
  e.ws.close(); f.ws.close();

  // nonsense does not take the server down
  const c = player([0, 0]);
  await c.ready;
  c.ws.send('not json at all');
  await sleep(200);
  const d = player([5, 6]);
  await d.ready;
  d.send({ t:'find' });
  check('server survives a nonsense message', !!(await d.wait('wait')));

  // "still here" messages are accepted quietly and are not treated as nonsense
  d.clear();
  d.send({ t:'ping' }); d.send({ t:'ping' });
  await sleep(250);
  check('a "still here" message is taken quietly', d.ws.readyState === 1 && d.got.length === 0, d.got);
  // a flood is cut off
  const fl = player([7, 8]);
  await fl.ready;
  for(let i = 0; i < 60; i++) fl.send({ t:'ping' });
  await sleep(500);
  check('a flood of messages is cut off', fl.ws.readyState !== 1, fl.ws.readyState);

  a.ws.close(); d.ws.close();
  if(srv) srv.kill();
  console.log(failed ? failed + ' FAILED' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); if(srv) srv.kill(); process.exit(1); });
