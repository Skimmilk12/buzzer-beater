/* ── ONLINE DUEL ─────────────────────────────────────────
   Two players, live, on the same hoops: 60 seconds, most points wins.
   Each browser plays its own game from the seed the match server hands both of them, and tells the server its
   score as it goes; the server passes it to the other player and names the winner (see server/duel-server.js).

   Names are picked from the two word lists below and travel as two numbers, so nothing a player types can ever
   appear on someone else's screen.

   Loaded before core-c.js (its frame loop calls duelFrame) and after meta.js (it borrows the rivals' faces). */
const DUEL_SECS = 60;
/* the match server's public address, once it has a home (wss://…). Empty = the ONLINE button stays hidden,
   except on this computer, where a local server on port 8742 is used. */
const DUEL_SERVER = 'wss://buzzer-beater-duel.buzzer-beater-duel.workers.dev';   // the match server, on Cloudflare's free plan (v2/server/cloudflare)
const DUEL_URL = DUEL_SERVER || ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'ws://' + location.hostname + ':8742' : '');
const DUEL_ADJ = ['SWIFT','LUCKY','SLEEPY','MIGHTY','SNEAKY','JOLLY','COSMIC','TURBO','FUZZY','ROWDY','SILENT','GOLDEN','WILD','SPICY','CHILLY','BOUNCY',
  'CLEVER','DIZZY','ELECTRIC','FLYING','GIANT','HUNGRY','ICY','JUMPY','KIND','LOUD','MELLOW','NIMBLE','PEPPY','QUICK','ROYAL','SUNNY'];
const DUEL_NOUN = ['OTTER','FALCON','PANDA','TIGER','MOOSE','GECKO','WALRUS','BADGER','COBRA','DINGO','EAGLE','FERRET','GOOSE','HERON','IGUANA','JAGUAR',
  'KOALA','LLAMA','MANTIS','NEWT','OWL','PUFFIN','QUOKKA','RHINO','SLOTH','TOUCAN','URCHIN','VIPER','WOMBAT','YAK','ZEBRA','BISON'];
const DUEL_WIN_COINS = 15, DUEL_CPU_COINS = 5;

function duelNameOf(n){ return DUEL_ADJ[n[0] % DUEL_ADJ.length] + ' ' + DUEL_NOUN[n[1] % DUEL_NOUN.length]; }
/* an opponent is drawn with one of the rivals' faces, picked by their name so it is always the same one */
function duelRival(n, cpu){
  const i = cpu ? 0 : (n[0]*5 + n[1]*3) % RIVALS.length, tpl = RIVALS[i];
  return { id:'duel-' + i, duel:true, col: tpl.col, look: tpl.look, score: 0,
    name: cpu ? 'THE COMPUTER' : duelNameOf(n), short: cpu ? 'COMPUTER' : DUEL_NOUN[n[1] % DUEL_NOUN.length] };
}

const Duel = {
  ws: null, phase: 'off',          // off | lobby | wait | paired | countdown | live | over
  q: 0, via: '', joining: false, readySent: false, pairedAt: 0, retries: 0, retryTimer: 0,
  me: [0, 0], online: 0, pending: null, waitSince: 0, roomCode: '',
  foe: null, foeRival: null, cpu: null, seed: 1,
  startAt: 0, endAt: 0, countTxt: '',
  foeScore: 0, foeSeen: 0, foeStreak: 0, lead: 0, leadSaidAt: 0,
  sentScore: -1, sentStreak: -1,
  result: null, final: null, verdict: '', settled: false, dropped: false, foeGone: false, wantAgain: false, foeWants: false,
  waitTimer: 0, reopen: null, bonus: 0,
  rec: { w:0, l:0, d:0, run:0 },
  cpuLevel: 0,
  now(){ return Date.now(); },      // the wall clock: it keeps going while a phone sleeps
  seen(){ return document.visibilityState !== 'hidden'; },
  /* every request to the server carries a fresh number, so an answer to an older request can be told apart */
  bump(){ this.q = this.q % 1000000 + 1; return this.q; },

  /* ── saved bits: the name you were dealt and your record ── */
  load(){
    try{
      const n = (localStorage.getItem('bbDuelName') || '').split(',').map(Number);
      if(n.length === 2 && n.every(x => Number.isInteger(x) && x >= 0 && x < 32)) this.me = n; else this.reroll(true);
      const r = JSON.parse(localStorage.getItem('bbDuelRec') || 'null');
      if(r && typeof r === 'object') for(const k of ['w','l','d','run']) if(Number.isFinite(r[k])) this.rec[k] = Math.max(0, r[k] | 0);
    }catch(e){ this.reroll(true); }
  },
  reroll(quiet){
    this.me = [(Math.random()*DUEL_ADJ.length) | 0, (Math.random()*DUEL_NOUN.length) | 0];
    try{ localStorage.setItem('bbDuelName', this.me.join(',')); }catch(e){}
    if(!quiet){ this.send({ t:'hello', n: this.me }); this.paintMe(); }
  },
  saveRec(){ try{ localStorage.setItem('bbDuelRec', JSON.stringify(this.rec)); }catch(e){} },

  /* ── the connection ── */
  connected(){ return !!this.ws && this.ws.readyState === 1; },
  send(o){ if(this.connected()){ try{ this.ws.send(JSON.stringify(o)); }catch(e){} } },
  connect(){
    if(this.ws && this.ws.readyState <= 1) return;
    if(!DUEL_URL){ this.panel('fail'); return; }
    let ws;
    try{ ws = new WebSocket(DUEL_URL); }catch(e){ this.panel('fail'); return; }
    this.ws = ws;
    let wasOpen = false;
    ws.onopen = () => {
      if(this.ws !== ws) return;
      wasOpen = true;
      // "still here", every 20 seconds: some hosts cannot check on a quiet connection themselves
      clearInterval(this.beat);
      this.beat = setInterval(() => { if(this.ws === ws) this.send({ t:'ping' }); else clearInterval(this.beat); }, 20000);
      this.send({ t:'hello', n: this.me });
      if(this.pending){ const p = this.pending; this.pending = null; this.send(p); }
      this.paintLobby();
    };
    ws.onmessage = e => { if(this.ws !== ws) return; let m = null; try{ m = JSON.parse(e.data); }catch(_){ return; } if(m) this.onMsg(m); };
    ws.onclose = ws.onerror = () => { if(this.ws === ws){ this.ws = null; this.onDrop(wasOpen); } };
  },
  onDrop(wasOpen){
    if(this.cpu || this.phase === 'off'){ this.pending = null; return; }     // a practice game needs no server
    if(this.phase === 'live'){ this.pending = null; this.dropped = true; return; }   // play on: the result screen says what happened
    if(this.phase === 'over'){
      this.pending = null;
      if(!this.settled) this.settle({ you: score, foe: this.foeScore, why:'lost' }); else { this.foeGone = true; this.paintOver(); }
      return;
    }
    if(this.phase === 'paired' || this.phase === 'countdown'){
      this.pending = null;
      if(state === 'title'){ this.toLobby(''); this.panel('fail'); } else this.toLobby('THE CONNECTION DROPPED BEFORE THE START.');
      return;
    }
    // in the lobby or waiting: a connection that was working gets a few quiet tries before giving up
    // (a phone often hangs up while its owner is in another app sending the friend code)
    if((wasOpen || this.retries > 0) && this.retries < 3){
      this.retries++;
      this.pending = this.phase !== 'wait' ? null : this.roomCode ? { t:'host', code: this.roomCode, q: this.q } : { t:'find', q: this.q };
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => { if(this.phase === 'lobby' || this.phase === 'wait') this.connect(); }, 400*this.retries);
      this.paintLobby();
      return;
    }
    this.pending = null; this.joining = false; this.phase = 'lobby'; this.panel('fail');
  },
  /* a match that never reached its first shot: back to the lobby, with a word about why */
  toLobby(msg){
    clearTimeout(this.waitTimer);
    this.cpu = null; this.foe = null; this.foeRival = null; this.result = null; this.joining = false;
    this.phase = 'lobby';
    if(state !== 'title'){ this.reopen = { msg }; goTitle(); return; }      // it was a rematch, asked for from the result screen
    this.panel('menu'); this.paintLobby();
    $('duelErr').textContent = msg || '';
  },
  fellThrough(why){
    if(why === 'late'){ this.toLobby('YOU WERE AWAY, SO THAT MATCH WAS CALLED OFF.'); return; }
    if(this.via === 'find' && state === 'title'){
      // a quick match loses nothing: straight back to looking
      this.find();
      $('duelWaitMore').textContent = 'That player left before the start. Looking for someone else…';
      return;
    }
    this.toLobby(why === 'noshow' ? 'THE OTHER PLAYER NEVER SHOWED UP.' : 'THE OTHER PLAYER LEFT BEFORE THE START.');
  },
  onMsg(m){
    switch(m.t){
      case 'online': this.online = m.n | 0; this.retries = 0; this.paintLobby(); break;
      case 'wait': break;
      case 'room': this.roomCode = String(m.code || '').slice(0, 4); this.paintWait(); break;
      case 'err':
        if(m.why === 'noroom' || m.why === 'busy'){
          if(this.phase !== 'lobby' && this.phase !== 'wait') break;
          this.joining = false; this.phase = 'lobby'; this.panel('menu');
          $('duelErr').textContent = m.why === 'noroom' ? 'NO GAME WITH THAT CODE. CHECK IT AND TRY AGAIN.' : 'THE SERVER IS BUSY. TRY AGAIN IN A MOMENT.';
        }
        else if(this.phase === 'paired' || this.phase === 'countdown') this.fellThrough(String(m.why));   // the other player left, or one of you never came back
        break;
      case 'paired': {
        // an opponent is found; the countdown waits until both of you are looking at the game
        if((m.q | 0) !== this.q || !(this.phase === 'wait' || this.joining || (this.phase === 'over' && this.wantAgain))) break;
        this.pair(m.foe && Array.isArray(m.foe.n) ? [m.foe.n[0] | 0, m.foe.n[1] | 0] : [0, 0]);
        break;
      }
      case 'match':
        if(this.phase !== 'paired') break;
        this.arm(this.foe, null, (m.seed | 0) || 1, clamp(+m.in || 4000, 1500, 10000));
        break;
      case 'foe':
        if(this.phase === 'live' || this.phase === 'over'){
          this.foeScore = Math.max(this.foeScore, m.s | 0); this.foeStreak = m.k | 0;
          if(this.phase === 'over' && !this.settled) this.paintOver();
        }
        break;
      case 'result':
        if(this.phase === 'countdown'){
          // they left before the first shot: no game and no result
          this.fellThrough('left');
          break;
        }
        this.result = { you: m.you | 0, foe: m.foe | 0, why: String(m.why || 'done') };
        if(this.phase === 'live'){
          // the server called it while this game was still going: time ran out, or they walked away
          if(state === 'pause') togglePause();
          if(state === 'play') endGame();
        } else if(this.phase === 'over') this.settle(this.result);
        break;
      case 'again': if(this.phase === 'over'){ this.foeWants = true; this.paintOver(); } break;
      case 'gone': if(this.phase === 'over'){ this.foeGone = true; this.wantAgain = false; this.foeWants = false; this.paintOver(); } break;
    }
  },

  /* ── the lobby ── */
  open(){
    if(state !== 'title' || this.phase !== 'off') return;
    AudioFX.init(); AudioFX.resume(); Music.start();
    this.cpu = null; this.phase = 'lobby'; this.roomCode = ''; this.joining = false; this.retries = 0;
    delete faceCache['duel-me'];
    $('duelErr').textContent = '';
    $('duelCode').value = '';
    this.paintMe(); this.panel('menu'); this.paintLobby();
    $('duelOverlay').classList.remove('hidden');
    this.connect();
  },
  /* leave the lobby and hang up */
  close(){
    this.leaveMatch();
    this.pending = null; this.joining = false; clearTimeout(this.retryTimer);
    const ws = this.ws; this.ws = null;
    if(ws){ try{ ws.close(); }catch(e){} }
    this.phase = 'off';
    $('duelOverlay').classList.add('hidden');
  },
  leaveMatch(){
    clearTimeout(this.waitTimer);
    if(!this.cpu && ['wait','paired','countdown','live','over'].includes(this.phase)){ this.bump(); this.send({ t:'leave' }); }
    this.cpu = null; this.foe = null; this.foeRival = null; this.result = null;
    if(this.phase !== 'off') this.phase = 'lobby';
  },
  panel(p){ $('duelCard').dataset.p = p; },
  paintMe(){
    const meR = { id:'duel-me', col:'#ffc93c', look:{} };
    delete faceCache['duel-me'];
    setFace($('duelFace'), meR);
    $('duelName').textContent = duelNameOf(this.me);
  },
  paintLobby(){
    const el = $('duelOnline');
    el.textContent = !DUEL_URL ? '' : !this.connected() ? 'CONNECTING…'
      : this.online <= 1 ? 'NOBODY ELSE IS ONLINE RIGHT NOW' : (this.online - 1) + ' OTHER PLAYER' + (this.online === 2 ? '' : 'S') + ' ONLINE NOW';
    const r = this.rec, n = r.w + r.l + r.d;
    $('duelRecord').textContent = n ? 'YOUR RECORD · ' + r.w + ' WON · ' + r.l + ' LOST' + (r.d ? ' · ' + r.d + ' DRAWN' : '') + (r.run >= 2 ? ' · ' + r.run + ' WINS IN A ROW' : '') : '';
  },
  paintWait(){
    const room = !!this.roomCode;
    $('duelWaitTitle').textContent = room ? 'YOUR CODE' : 'LOOKING FOR A PLAYER…';
    $('duelRoomCode').textContent = this.roomCode;
    $('duelRoomCode').style.display = room ? '' : 'none';
    $('duelWaitSub').textContent = room ? 'Your friend taps ONLINE on the title screen and types this code. The game starts the moment they join.'
      : 'The game starts the moment someone else taps QUICK MATCH.';
    $('duelCpuBtn').style.display = 'none'; $('duelWaitMore').textContent = '';
  },
  ask(o){ o.q = this.bump(); if(this.connected()) this.send(o); else { this.pending = o; this.connect(); } },
  find(){
    this.phase = 'wait'; this.via = 'find'; this.joining = false; this.roomCode = ''; this.waitSince = this.now();
    this.panel('wait'); this.paintWait();
    this.ask({ t:'find' });
  },
  host(){
    this.phase = 'wait'; this.via = 'room'; this.joining = false; this.roomCode = ''; this.waitSince = this.now();
    this.panel('wait'); this.paintWait(); $('duelWaitTitle').textContent = 'MAKING A CODE…';
    this.ask({ t:'host' });
  },
  join(){
    const code = $('duelCode').value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    $('duelCode').value = code;
    if(code.length !== 4){ $('duelErr').textContent = 'TYPE THE 4 LETTERS YOUR FRIEND WAS GIVEN.'; return; }
    $('duelErr').textContent = '';
    this.via = 'room'; this.joining = true;
    this.ask({ t:'join', code });
  },
  /* BACK: one step at a time */
  back(){
    if(this.phase === 'wait'){ this.bump(); this.send({ t:'cancel' }); this.pending = null; this.phase = 'lobby'; this.panel('menu'); this.paintLobby(); return; }
    if(this.phase === 'paired'){ this.bump(); this.send({ t:'leave' }); this.toLobby(''); return; }   // still waiting on them: free to go
    if(this.phase === 'countdown') return;      // the match is on: too late to slip away quietly
    this.close();
  },

  /* ── an opponent is found: show who, and tell the server once this player is looking ── */
  pair(n){
    clearTimeout(this.waitTimer);
    this.cpu = null; this.foe = n; this.foeRival = duelRival(n, false); this.joining = false;
    this.phase = 'paired'; this.pairedAt = this.now(); this.readySent = false; this.countTxt = '';
    this.showVs();
  },
  showVs(){
    setFace($('dvMe'), { id:'duel-me', col:'#ffc93c', look:{} });
    setFace($('dvFoe'), this.foeRival);
    $('dvMeName').textContent = duelNameOf(this.me);
    $('dvFoeName').textContent = this.foeRival.name;
    $('duelCount').textContent = 'GET READY'; $('duelVsNote').textContent = '';
    this.panel('vs');
    $('overOverlay').classList.add('hidden');      // a rematch starts from the result screen
    $('duelOverlay').classList.remove('hidden');
  },
  /* ── a match is set: the countdown, then the game ── */
  arm(n, cpu, seed, inMs){
    clearTimeout(this.waitTimer);
    this.cpu = cpu; this.foe = n; this.foeRival = duelRival(n, !!cpu); this.seed = seed;
    this.startAt = this.now() + inMs; this.endAt = this.startAt + DUEL_SECS*1000;
    this.foeScore = 0; this.foeSeen = 0; this.foeStreak = 0; this.lead = 0; this.leadSaidAt = 0;
    this.sentScore = -1; this.sentStreak = -1;
    this.result = null; this.final = null; this.verdict = ''; this.settled = false; this.dropped = false;
    this.foeGone = false; this.wantAgain = false; this.foeWants = false; this.bonus = 0;
    this.phase = 'countdown'; this.countTxt = ''; this.joining = false;
    this.showVs();
  },
  startCpu(){
    if(!this.cpu && this.phase !== 'lobby' && this.phase !== 'off'){ this.bump(); this.send({ t:'leave' }); }   // stop looking, or step away from a finished match
    this.pending = null;
    // the computer gets a little sharper each time you beat it
    const lvl = Math.min(6, this.cpuLevel);
    this.arm([0, 0], { p: 0.5 + lvl*0.04, gap: 2300 - lvl*90, next: 0, streak: 0 }, ((Math.random()*2**31) | 0) || 1, 3500);
    this.cpu.next = this.startAt + 1500;
  },
  begin(){
    this.phase = 'live';
    $('duelOverlay').classList.add('hidden');
    startGame('duel');
  },
  clockLeft(){ return clamp((this.endAt - this.now())/1000, 0, DUEL_SECS); },
  cpuStep(now){
    const c = this.cpu;
    while(c && now >= c.next && c.next < this.endAt){
      if(Math.random() < c.p){
        c.streak++;
        this.foeScore += ((Math.random() < 0.3 ? 3 : 2) + (Math.random() < 0.4 ? 1 : 0)) * multFor(c.streak);
      } else c.streak = 0;
      this.foeStreak = c.streak;
      c.next += c.gap*(0.8 + Math.random()*0.4);
    }
  },

  /* ── the game is over on this side ── */
  finish(){
    if(this.phase !== 'live') return;
    this.phase = 'over';
    if(this.cpu){
      this.cpuStep(this.endAt + 1);
      this.settle(this.result || { you: score, foe: this.foeScore, why:'done' });
      return;
    }
    if(this.result){ this.settle(this.result); return; }
    if(this.dropped || !this.connected()){ this.settle({ you: score, foe: this.foeScore, why:'lost' }); return; }
    this.send({ t:'final', s: score });
    this.paintOver();
    // the other player may have a last shot in the air; if nothing at all comes back, call it a lost connection
    this.waitTimer = setTimeout(() => { if(this.phase === 'over' && !this.settled) this.settle({ you: score, foe: this.foeScore, why:'lost' }); }, 14000);
  },
  /* walk out in the middle of a match */
  forfeit(){
    if(this.phase !== 'live') return;
    this.result = { you: score, foe: this.foeScore, why:'quit' };
    if(!this.cpu){ this.bump(); this.send({ t:'leave' }); }
    if(state === 'pause') togglePause();
    if(state === 'play') endGame();
  },
  settle(r){
    if(this.settled) return;
    this.settled = true; clearTimeout(this.waitTimer);
    this.final = r; this.foeScore = r.foe;
    const v = r.why === 'left' ? 'win' : r.why === 'quit' ? 'quit' : r.why === 'lost' ? 'lost'
      : r.you > r.foe ? 'win' : r.you < r.foe ? 'lose' : 'draw';
    this.verdict = v;
    if(this.cpu){ if(v === 'win') this.cpuLevel++; else if(v === 'lose') this.cpuLevel = Math.max(0, this.cpuLevel - 1); }
    else if(v !== 'lost'){
      // only games against a real person count toward the record
      if(v === 'win'){ this.rec.w++; this.rec.run++; } else if(v === 'draw'){ this.rec.d++; } else { this.rec.l++; this.rec.run = 0; }
      this.saveRec();
    }
    this.bonus = v === 'win' ? (this.cpu ? DUEL_CPU_COINS : DUEL_WIN_COINS) : 0;
    if(this.bonus){ addCoins(this.bonus); saveMeta(); }
    if(v === 'win' && state === 'over'){
      spawnParts(90, W/2, H*0.4, { colors:['#ffb000','#ff2e63','#2de2e6','#ffe9d6','#ffd23f'],
        shape:'rect', spMin:120, spMax:420, vy:-200, g:700, lifeMin:1.1, lifeMax:2.2, szMin:3, szMax:8 });
      AudioFX.jingle(5, 10);
    }
    this.paintOver();
  },
  paintOver(){
    if(state !== 'over' || mode !== 'duel') return;
    const f = this.foeRival, who = f ? f.name : 'THEM', v = this.verdict;
    $('finalLabelEl').textContent = this.cpu ? 'PRACTICE DUEL · YOUR SCORE' : 'ONLINE DUEL · YOUR SCORE';
    const g = $('gradeLine');
    g.textContent = !this.settled ? 'WAITING FOR THEIR LAST SHOT…'
      : v === 'win' ? (this.final.why === 'left' ? 'THEY LEFT · YOU WIN' : 'YOU WIN!')
      : v === 'lose' ? who + ' WINS' : v === 'draw' ? 'A DRAW' : v === 'quit' ? 'YOU LEFT THE MATCH' : 'CONNECTION LOST';
    g.className = v === 'win' ? 'dWin' : v === 'lose' || v === 'quit' ? 'dLose' : '';
    const mine = this.settled && this.final.why !== 'left' && this.final.why !== 'quit' && this.final.why !== 'lost' ? this.final.you : score;
    $('duelLine').textContent = 'YOU ' + mine + '  ·  ' + this.foeScore + ' ' + who;
    const ended = this.settled && ['left','quit','lost'].includes(this.final.why);
    const over = this.settled && (this.cpu ? false : (this.foeGone || !this.connected() || ended));
    $('overOverlay').classList.toggle('dWait', !this.settled);      // no walking off before the result is in
    $('againBtn').textContent = this.cpu ? 'PLAY AGAIN' : over || this.wantAgain ? 'NEW OPPONENT' : 'REMATCH';
    $('againBtn').style.visibility = this.settled ? '' : 'hidden';
    const r = this.rec;
    $('duelNote').textContent = !this.settled ? ''
      : this.cpu ? (v === 'win' ? 'THE COMPUTER PLAYS A LITTLE BETTER NEXT TIME' : 'PRACTICE GAMES DO NOT COUNT TOWARD YOUR RECORD')
      : this.foeGone && !ended ? who + ' HAS LEFT'
      : this.wantAgain ? 'REMATCH ASKED · WAITING FOR ' + who + ' TO SAY YES'
      : this.foeWants ? who + ' WANTS A REMATCH'
      : v === 'lost' ? 'THIS GAME DOES NOT COUNT'
      : 'YOUR RECORD · ' + r.w + ' WON · ' + r.l + ' LOST' + (r.run >= 2 ? ' · ' + r.run + ' WINS IN A ROW' : '');
    if(this.settled && lastPayout) $('coinGain').textContent = '+' + (lastPayout.gain + this.bonus);
  },
  /* the big button on the result screen */
  again(){
    if(this.phase !== 'over' || !this.settled) return;
    if(this.cpu){ this.startCpu(); return; }
    if(this.foeGone || !this.connected() || ['left','quit','lost'].includes(this.final.why)){ this.reopen = { find:true }; goTitle(); return; }
    if(this.wantAgain){ this.reopen = { find:true }; goTitle(); return; }   // tired of waiting for an answer: find someone else
    this.wantAgain = true; this.via = 'again'; this.send({ t:'again', q: this.bump() }); this.paintOver();
  },
  /* the title screen is back: hang up, unless the player only asked for someone new */
  onTitle(){
    if(this.reopen){
      const how = this.reopen; this.reopen = null;
      this.leaveMatch(); this.phase = 'off'; this.open();
      if(how.find) this.find(); else $('duelErr').textContent = how.msg || '';
    }
    else if(this.phase !== 'off') this.close();
  },
};

/* once a frame, from the main loop */
function duelFrame(){
  const D = Duel;
  if(D.phase === 'off' || D.phase === 'lobby') return;
  const now = D.now();
  if(D.phase === 'wait'){
    // nobody about: offer a practice game instead of an empty wait
    if(!D.roomCode && now - D.waitSince > 7000 && $('duelCpuBtn').style.display === 'none'){
      $('duelCpuBtn').style.display = '';
      $('duelWaitMore').textContent = 'Nobody else is looking right now. Keep waiting, or warm up against the computer.';
    }
    return;
  }
  if(D.phase === 'paired'){
    // this runs only while the game is on screen, which is exactly when a player is ready
    if(!D.readySent && D.seen() && D.connected()){ D.readySent = true; D.send({ t:'ready' }); }
    if(now - D.pairedAt > 2500 && !$('duelVsNote').textContent) $('duelVsNote').textContent = 'Waiting for the other player to be ready…';
    return;
  }
  if(D.phase === 'countdown'){
    $('duelVsNote').textContent = '';
    const left = (D.startAt - now)/1000;
    const txt = left > 3 ? 'GET READY' : left > 0 ? String(Math.ceil(left)) : 'GO!';
    if(txt !== D.countTxt){
      D.countTxt = txt; $('duelCount').textContent = txt;
      if(left <= 3 && AudioFX.ctx && !AudioFX.muted) AudioFX.beep(left > 0 ? 440 : 880, left > 0 ? 0.09 : 0.3, 'square', 0.05);
    }
    if(left <= 0) D.begin();
    return;
  }
  if(D.phase !== 'live' || mode !== 'duel') return;
  if(D.cpu) D.cpuStep(now);
  if(state === 'play' && (score !== D.sentScore || streak !== D.sentStreak)){
    D.sentScore = score; D.sentStreak = streak;
    D.send({ t:'score', s: score, k: streak });
  }
  if(state !== 'play') return;
  // their basket lands on your court as a number over their head
  if(D.foeScore !== D.foeSeen){
    const gain = D.foeScore - D.foeSeen; D.foeSeen = D.foeScore;
    if(gain > 0 && side.r === D.foeRival){
      popup('+' + gain, L.SX + (LMODE === 'port' ? 132 : 210), FLOOR - 150, D.foeRival.col, 22);
      sideReact('laugh', 0.5);
    }
  }
  // say it once when the lead changes hands
  const lead = Math.sign(score - D.foeScore);
  if(lead !== D.lead){
    if(lead !== 0 && now - D.leadSaidAt > 3500 && clock > 0){
      D.leadSaidAt = now;
      popup(lead > 0 ? 'YOU TAKE THE LEAD' : D.foeRival.short + ' TAKES THE LEAD', W/2, H*0.27, lead > 0 ? '#2de2e6' : '#ff5d5d', LMODE === 'port' ? 20 : 26, true);
    }
    D.lead = lead;
  }
}

/* ── wiring ── */
Duel.load();
$('duelOverlay').addEventListener('pointerdown', e => e.stopPropagation());
for(const id of ['duelBtn','duelQuitBtn']) $(id).addEventListener('pointerdown', e => e.stopPropagation());
$('duelBtn').addEventListener('click', e => { e.stopPropagation(); Duel.open(); });
$('duelFindBtn').addEventListener('click', () => Duel.find());
$('duelHostBtn').addEventListener('click', () => Duel.host());
$('duelJoinBtn').addEventListener('click', () => Duel.join());
$('duelCode').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); Duel.join(); } });
$('duelCode').addEventListener('input', () => { const el = $('duelCode'); el.value = el.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
$('duelReroll').addEventListener('click', () => Duel.reroll());
$('duelCpuBtn').addEventListener('click', () => Duel.startCpu());
$('duelCpuBtn2').addEventListener('click', () => Duel.startCpu());
$('duelRetryBtn').addEventListener('click', () => { Duel.phase = 'lobby'; Duel.retries = 0; Duel.panel('menu'); Duel.paintLobby(); Duel.connect(); });
$('duelBack').addEventListener('click', () => Duel.back());
$('duelQuitBtn').addEventListener('click', e => { e.stopPropagation(); Duel.forfeit(); });
if(!DUEL_URL) $('duelBtn').style.display = 'none';
