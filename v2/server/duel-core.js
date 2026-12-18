/* BUZZER BEATER — the rules of the online duel's match server, with no networking in them.
 *
 * What it does: pairs two players (quick match, or a private room with a 4-letter code), tells both the same
 * hoop seed and the same start moment, passes each player's score to the other while they play, and decides
 * the winner when both have finished (or when time is up and a player has gone quiet).
 * A match only starts once both players have said they are looking at the game ('ready'), so nobody's 60
 * seconds run out while their tab is in the background.
 *
 * What it does not do: it never plays the game. Each browser plays its own 60 seconds and reports its score,
 * so a player who edits their browser can lie about it. The checks below only stop the silly cases.
 *
 * Two homes use this one file, so both behave the same:
 *   duel-server.js            a plain Node program (this computer, or any ordinary host)
 *   cloudflare/worker.js      Cloudflare's free plan
 * Each hands over connections with lobby.join(address, wire), where wire = { send(text), close(), ping()? }.
 *
 * Messages are small JSON objects. Player names are never free text: a client sends two numbers that index
 * word lists the game ships with, so nothing a player types can reach another player's screen.
 */
'use strict';
function createLobby(opt){
  opt = opt || {};
  const rand = opt.randomInt;       // n → a whole number from 0 up to n - 1, from a source nobody can predict
  const MATCH_SECS = 60;            // length of a duel
  const START_IN_MS = 4500;         // countdown both players see before the first shot
  const GRACE_MS = 9000;            // after time is up: room for a last shot in the air, slow motion and lag
  const READY_MS = opt.readyMs || 30000;   // how long a quick-match pairing waits for both players to be looking at the game
  const READY_ROOM_MS = 120000;     // friends get longer: the host may be in another app sending the code
  const IDLE_MS = 10*60*1000;       // a connection doing nothing at all in the lobby is dropped after this
  const QUIET_MS = 150*1000;        // where the host cannot ping: a browser that has said nothing for this long is gone
  const MAX_CLIENTS = 2000;
  const MAX_PER_ADDRESS = 30;       // connections from one address (a school or an office can share one)
  const MAX_SCORE = 5000;           // far above anything 60 seconds can produce
  const MAX_STEP = 400;             // most a score may jump in one message (a gold buzzer beater on a hot streak)
  const MAX_TEXT = 2048;            // nothing this game sends is anywhere near that long
  const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I or O: they read as 1 and 0

  const clients = new Set();
  const perAddress = new Map();     // address → how many connections it holds
  const rooms = new Map();          // code → client waiting for a friend
  let queued = null;                // the one player waiting for a quick match
  let nextId = 1;
  // a timer that never keeps a Node program alive on its own
  const later = (fn, ms) => { const t = setTimeout(fn, ms); if(t && t.unref) t.unref(); return t; };

  function send(c, obj){ if(c && c.open) c.wire.send(JSON.stringify(obj)); }
  function countAll(){ return clients.size; }
  /* everyone in the lobby hears how many are online, at most once every second and a half */
  let countDue = false;
  function tellCount(){
    if(countDue) return;
    countDue = true;
    later(() => { countDue = false; for(const c of clients) if(!c.match) send(c, { t:'online', n: countAll() }); }, 1500);
  }

  function unwait(c){
    if(queued === c) queued = null;
    if(c.code){ rooms.delete(c.code); c.code = null; }
  }

  function pair(a, b, viaRoom){
    unwait(a); unwait(b);
    const m = { a, b, seed: 0, startAt: 0, started: false, done: false, timer: null, ready: new Set() };
    a.match = b.match = m;
    for(const c of [a, b]){ c.score = 0; c.streak = 0; c.final = null; c.again = false; }
    // q is the number of the request each player made, handed back so a browser can tell an old answer from a new one
    send(a, { t:'paired', q: a.q, foe: { n: b.name } });
    send(b, { t:'paired', q: b.q, foe: { n: a.name } });
    m.timer = later(() => noShow(m), viaRoom ? READY_ROOM_MS : READY_MS);
    tellCount();
  }

  /* both players are looking at the game: same seed, same start moment */
  function start(m){
    clearTimeout(m.timer);
    m.started = true;
    m.seed = 1 + rand(2**31 - 2);
    m.startAt = Date.now() + START_IN_MS;
    for(const c of [m.a, m.b]) send(c, { t:'match', seed: m.seed, in: START_IN_MS, secs: MATCH_SECS });
    m.timer = later(() => finish(m, 'time'), START_IN_MS + MATCH_SECS*1000 + GRACE_MS);
  }

  /* one of them never came back to the game: call the pairing off */
  function noShow(m){
    if(m.done || m.started) return;
    m.done = true;
    for(const c of [m.a, m.b]) if(c.match === m){ c.match = null; send(c, { t:'err', why: m.ready.has(c) ? 'noshow' : 'late' }); }
  }

  function finish(m, why){
    if(m.done) return;
    m.done = true;
    clearTimeout(m.timer);
    const fa = m.a.final === null ? m.a.score : m.a.final, fb = m.b.final === null ? m.b.score : m.b.final;
    // a player who posted a final score and left has no screen to tell; the other still gets the true result
    if(m.a.match === m){ send(m.a, { t:'result', you: fa, foe: fb, why }); if(m.b.match !== m) send(m.a, { t:'gone' }); }
    if(m.b.match === m){ send(m.b, { t:'result', you: fb, foe: fa, why }); if(m.a.match !== m) send(m.b, { t:'gone' }); }
  }

  function leaveMatch(c){
    const m = c.match;
    if(!m) return;
    const other = m.a === c ? m.b : m.a;
    c.match = null;
    if(m.done){
      if(other.match === m) send(other, { t:'gone' });      // no rematch to wait for
      return;
    }
    if(!m.started || Date.now() < m.startAt){
      // before the first shot there is no game to win: the other player goes back to looking
      m.done = true; clearTimeout(m.timer);
      if(other.match === m){ other.match = null; send(other, { t:'err', why:'left' }); }
      return;
    }
    if(c.final !== null) return;       // their game is finished and posted: the match stands, the other plays theirs out
    // walking out of a live match hands it to the other player
    m.done = true; clearTimeout(m.timer);
    if(other.match === m) send(other, { t:'result', you: other.final === null ? other.score : other.final, foe: c.score, why: 'left' });
  }

  /* a new request drops any pairing that has not reached its first shot; a live match must be left on purpose */
  function freeUp(c){
    const m = c.match;
    if(m && !m.done && m.started && Date.now() >= m.startAt) return false;
    leaveMatch(c); unwait(c);
    return true;
  }

  function onMessage(c, msg){
    if(!msg || typeof msg.t !== 'string') return;
    switch(msg.t){
      case 'hello': {
        const n = msg.n;
        if(Array.isArray(n) && n.length === 2 && n.every(x => Number.isInteger(x) && x >= 0 && x < 64)) c.name = n;
        send(c, { t:'online', n: countAll() });
        break;
      }
      case 'find': {
        if(!freeUp(c)) return;
        c.q = msg.q | 0;
        if(queued && queued !== c && queued.open) pair(queued, c, false);
        else { queued = c; send(c, { t:'wait' }); }
        break;
      }
      case 'host': {
        if(!freeUp(c)) return;
        c.q = msg.q | 0;
        // a host whose connection blinked may ask for the code they already gave their friend
        let code = typeof msg.code === 'string' && /^[A-HJ-NP-Z]{4}$/.test(msg.code) && !rooms.has(msg.code) ? msg.code : '';
        for(let tries = 0; tries < 50 && (!code || rooms.has(code)); tries++){
          code = '';
          for(let i = 0; i < 4; i++) code += CODE_LETTERS[rand(CODE_LETTERS.length)];
        }
        if(rooms.has(code)){ send(c, { t:'err', why:'busy' }); return; }
        c.code = code; rooms.set(code, c);
        send(c, { t:'room', code });
        break;
      }
      case 'join': {
        if(!freeUp(c)) return;
        c.q = msg.q | 0;
        const code = String(msg.code || '').toUpperCase().slice(0, 4);
        const host = rooms.get(code);
        if(!host || host === c || !host.open){
          if(++c.badJoins > 12) return c.kill();              // nobody mistypes a code that often: this is guessing
          send(c, { t:'err', why:'noroom' }); return;
        }
        pair(host, c, true);
        break;
      }
      case 'cancel': freeUp(c); break;
      case 'ready': {
        const m = c.match;
        if(!m || m.done || m.started) return;
        m.ready.add(c);
        if(m.ready.has(m.a) && m.ready.has(m.b)) start(m);
        break;
      }
      case 'score': {
        const m = c.match;
        if(!m || m.done || !m.started || c.final !== null) return;
        const s = msg.s | 0;
        if(Date.now() < m.startAt - 500) return;                       // nobody scores during the countdown
        if(s < c.score || s > MAX_SCORE || s - c.score > MAX_STEP) return;
        c.score = s; c.streak = Math.max(0, Math.min(99, msg.k | 0));
        send(m.a === c ? m.b : m.a, { t:'foe', s: c.score, k: c.streak });
        break;
      }
      case 'final': {
        const m = c.match;
        if(!m || m.done || !m.started || c.final !== null) return;
        const s = msg.s | 0;
        c.final = (s >= c.score && s <= MAX_SCORE && s - c.score <= MAX_STEP) ? s : c.score;
        c.score = c.final;
        const other = m.a === c ? m.b : m.a;
        send(other, { t:'foe', s: c.final, k: 0, done: true });
        if(other.final !== null) finish(m, 'done');
        break;
      }
      case 'again': {
        const m = c.match;
        if(!m || !m.done) return;
        const other = m.a === c ? m.b : m.a;
        if(other.match !== m || !other.open){ send(c, { t:'gone' }); return; }
        c.again = true; c.q = msg.q | 0;
        if(other.again) pair(m.a, m.b, false);
        else send(other, { t:'again' });
        break;
      }
      case 'leave': leaveMatch(c); unwait(c); tellCount(); break;
    }
  }

function onClose(c){
    if(!clients.delete(c)) return;
    c.open = false;
    unwait(c);
    leaveMatch(c);
    const left = (perAddress.get(c.ip) || 1) - 1;
    if(left > 0) perAddress.set(c.ip, left); else perAddress.delete(c.ip);
    tellCount();
  }

  /* ── what a host calls ── */
  function canJoin(ip){ return clients.size < MAX_CLIENTS && (perAddress.get(ip) || 0) < MAX_PER_ADDRESS; }
  function join(ip, wire){
    const now = Date.now();
    const c = { id: nextId++, ip, wire, q: 0, open: true, name: [0, 0], match: null, code: null, score: 0, streak: 0, final: null, again: false,
      alive: true, msgs: 0, msgWindow: now, lastMsg: now, lastSeen: now, badJoins: 0 };
    c.gone = () => onClose(c);                                   // the connection has ended
    c.kill = () => { try{ wire.close(); }catch(e){} onClose(c); };   // end it from this side
    /* one text message from the browser */
    c.text = text => {
      if(!c.open) return;
      const t = Date.now();
      // a real game sends about one message every two seconds: forty in ten is already far too many
      if(t - c.msgWindow > 10000){ c.msgWindow = t; c.msgs = 0; }
      if(++c.msgs > 40 || typeof text !== 'string' || text.length > MAX_TEXT) return c.kill();
      let msg = null;
      try{ msg = JSON.parse(text); }catch(e){ return c.kill(); }
      c.alive = true; c.lastSeen = t;
      if(msg && msg.t === 'ping') return;                        // "still here": not counted as doing something in the lobby
      c.lastMsg = t;
      try{ onMessage(c, msg); }catch(e){ if(opt.log) opt.log('message failed', e); }
    };
    perAddress.set(ip, (perAddress.get(ip) || 0) + 1);
    clients.add(c);
    tellCount();
    return c;
  }
  /* call about every 30 seconds: drops players whose connection died without saying goodbye, and lobby idlers */
  function sweep(){
    const now = Date.now();
    for(const c of [...clients]){
      // a finished match counts as doing nothing: two forgotten result screens must not keep the place awake all day
      const busy = (c.match && !c.match.done) || c.code || queued === c;
      if(!busy && now - c.lastMsg > IDLE_MS){ c.kill(); continue; }
      if(c.wire.ping){ if(!c.alive){ c.kill(); continue; } c.alive = false; c.wire.ping(); }
      else {
        // someone holding a friend code, or paired and not yet started, may be in another app passing the code on:
        // a phone freezes the page there, so they get the whole ready window and a bit more before being called gone
        const waitingOnFriend = c.code || (c.match && !c.match.done && !c.match.started);
        if(now - c.lastSeen > (waitingOnFriend ? READY_ROOM_MS + 180000 : QUIET_MS)) c.kill();
      }
    }
  }
  return { canJoin, join, sweep, count: countAll };
}
module.exports = { createLobby };
