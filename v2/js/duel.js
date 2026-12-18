/* ── ONLINE DUEL ─────────────────────────────────────────
   Two players, live, on the same hoops: 60 seconds, most points wins.
   When no other player turns up within a few seconds, a bot steps in, so there is always a game (see BOTS below).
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
const DUEL_WIN_COINS = 15;

/* ── BOTS ────────────────────────────────────────────────
   A bot is always called a bot on screen. There are five, from easy to the best, and which one turns up is the
   luck of the draw (never the same one twice running). Each plays shot by shot with the game's own scoring (2s and
   3s, swish and perfect bonuses, the streak multiplier, gold hoops, a buzzer beater at the horn), so its score
   climbs the way a person's does. s is how good it is: 0 is a beginner, 1 hardly ever misses. A better bot pays
   more for a win. Bots use Math.random only, never the game's seeded rng. */
const DUEL_BOTS = [
  { name:'RUSTY',       short:'RUSTY',    s:0.30, tag:'EASY',     coins:5,  col:'#c98a5c', band:'#ff8a3c' },   // about 115 points a game
  { name:'BEEP BOOP',   short:'BEEP',     s:0.50, tag:'FAIR',     coins:8,  col:'#7af0e4', band:'#2de2e6' },   // about 200
  { name:'DUNKTRON',    short:'DUNKTRON', s:0.70, tag:'GOOD',     coins:11, col:'#ff8a3c', band:'#fff3df' },   // about 350
  { name:'SWISHBOT',    short:'SWISHBOT', s:0.85, tag:'TOUGH',    coins:15, col:'#27b7e6', band:'#ffc93c' },   // about 570
  { name:'THE MACHINE', short:'MACHINE',  s:0.96, tag:'THE BEST', coins:20, col:'#ff5d5d', band:'#1d1233' },   // about 790
];
const BOT_FLIGHT = 0.9;      // seconds a shot spends in the air: one let go before the horn can land after it
/* everything about how a bot plays follows from one number, s: 0 is a beginner, 1 hardly ever misses */
function botMake(s){
  return { s, tempo: 2.9 - 1.2*s, pMake: 0.42 + 0.57*s, pPerfect: 0.10 + 0.80*s, pSwish: 0.55 + 0.44*s,
    wave: Math.random()*6.283, streak: 0, makes: 0, shots: 0, next: 0, miss: false };
}
/* one shot: returns the points it scored (0 = a miss). lead = how far ahead the bot is, as a share of the scores */
function botShot(c, lead, buzzer){
  const lvl = Math.min(6, Math.floor(c.makes/6));           // levels get harder as the baskets add up, as they do for a player
  let p = c.pMake - 0.012*lvl*(1 - c.s)
    + 0.07*(1 - 0.7*c.s)*Math.sin(c.wave + c.shots*0.55)    // hot and cold spells, steadier the better the bot
    - (c.miss ? 0.06*(1 - c.s) : 0)                         // a miss rattles a weaker shooter
    - clamp(lead, -1, 1)*0.05;                              // digs in when behind, coasts a little when ahead
  c.shots++;
  if(Math.random() >= clamp(p, 0.05, 0.992)){ c.streak = 0; c.miss = true; return 0; }
  c.miss = false; c.streak++; c.makes++;
  const deep = Math.random() < (lvl === 0 ? 0.3 : 0.62), swish = Math.random() < c.pSwish;
  let pts = (hoopPts(deep) + (swish ? 1 : Math.random() < 0.25 ? 1 : 0) + (Math.random() < c.pPerfect ? 1 : 0)) * multFor(c.streak);
  if(c.makes > 4 && Math.random() < 0.3) pts *= 2;          // a gold hoop, or a gold-rush level
  return buzzer ? pts*3 : pts;
}
function botGap(c){ return c.tempo*(0.82 + 0.36*Math.random()) + (c.miss ? 0.25 : 0) + (Math.random() < 0.07 ? 0.5 + Math.random() : 0); }
function botFirst(c){ return 0.5 + c.tempo*0.55 + Math.random()*0.5; }
/* what a bot of each strength scores on average, found by playing it a few hundred quiet games (a few milliseconds) */
function duelNameOf(n){ return DUEL_ADJ[n[0] % DUEL_ADJ.length] + ' ' + DUEL_NOUN[n[1] % DUEL_NOUN.length]; }
/* an opponent is drawn with one of the rivals' faces, picked by their name so it is always the same one */
function duelRival(n){
  const i = (n[0]*5 + n[1]*3) % RIVALS.length, tpl = RIVALS[i];
  return { id:'duel-' + i, duel:true, col: tpl.col, look: tpl.look, score: 0, name: duelNameOf(n), short: DUEL_NOUN[n[1] % DUEL_NOUN.length] };
}
/* a bot is steel-skinned and wears a visor, so it never passes for a person */
function botRival(i){
  const b = DUEL_BOTS[i];
  return { id:'bot-' + i, duel:true, bot:true, lvl: i + 1, tag: b.tag, coins: b.coins, col: b.col, score: 0, name: b.name, short: b.short, acc:['shades'],
    look:{ skin:'#c9d3e6', skinShade:'#9aa7c2', hair:'#5d6a8a', style:'buzz', band: b.band } };
}

const Duel = {
  ws: null, phase: 'off',          // off | lobby | wait | paired | countdown | live | over
  q: 0, via: '', joining: false, readySent: false, pairedAt: 0, retries: 0, retryTimer: 0,
  me: [0, 0], online: 0, pending: null, waitSince: 0, roomCode: '',
  foe: null, foeRival: null, cpu: null, seed: 1,
  startAt: 0, endAt: 0, countTxt: '',
  foeScore: 0, foeStreak: 0, lead: 0, leadSaidAt: 0, saidTen: false, beatAt: 0,
  shots: [],                       // the other side's shots in the air on this screen: { at, land, make, pts, owe }
  sentScore: -1, sentStreak: -1,
  result: null, final: null, verdict: '', settled: false, dropped: false, foeGone: false, wantAgain: false, foeWants: false,
  waitTimer: 0, reopen: null, bonus: 0,
  rec: { w:0, l:0, d:0, run:0 },
  botAt: 0, quick: false, away: false, readyAt: 0, lastBot: -1,
  now(){ return Date.now(); },      // the wall clock: it keeps going while a phone sleeps
  seen(){ return document.visibilityState !== 'hidden'; },
  /* every request to the server carries a fresh number, so an answer to an older request can be told apart */
  bump(){ this.q = this.q % 1000000 + 1; return this.q; },

  /* ── saved bits: the name you were dealt and your record ── */
  load(){
    // each saved value is read on its own, so one damaged one cannot take the others with it
    try{
      const n = (localStorage.getItem('bbDuelName') || '').split(',').map(Number);
      if(n.length === 2 && n.every(x => Number.isInteger(x) && x >= 0 && x < 32)) this.me = n; else this.reroll(true);
    }catch(e){ this.reroll(true); }
    try{
      const r = JSON.parse(localStorage.getItem('bbDuelRec') || 'null');
      if(r && typeof r === 'object') for(const k of ['w','l','d','run']) if(Number.isFinite(r[k])) this.rec[k] = Math.max(0, r[k] | 0);
    }catch(e){}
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
    const noServer = () => { if(!(this.phase === 'wait' && this.via === 'find')) this.panel('fail'); };   // a quick match gets its bot either way
    if(!DUEL_URL){ noServer(); return; }
    let ws;
    try{ ws = new WebSocket(DUEL_URL); }catch(e){ noServer(); return; }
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
    if(this.phase === 'wait' && this.via === 'find'){
      // no server, so no player can turn up: the bot need not keep them waiting
      this.pending = null; this.online = 0; this.botAt = Math.min(this.botAt, this.now() + 1200); return;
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
    if(this.cpu && m.t !== 'online') return;     // a bot game is being played here: a late word about an older request changes nothing
    switch(m.t){
      case 'online':
        this.online = m.n | 0; this.retries = 0; this.paintLobby();
        // the first count can arrive after QUICK MATCH was pressed: if people are about, give them longer to turn up
        if(this.phase === 'wait' && this.via === 'find' && this.online > 1 && this.botAt - this.waitSince < 7000) this.botAt = this.waitSince + 7000 + Math.random()*3000;
        break;
      case 'wait': break;
      case 'room':
        if(this.phase !== 'wait' || this.via !== 'room') break;      // an answer to a code that was asked for and then given up
        this.roomCode = String(m.code || '').slice(0, 4); this.paintWait(); break;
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
          const s2 = Math.max(this.foeScore, m.s | 0), k2 = m.k | 0, gain = s2 - this.foeScore;
          if(this.phase === 'live' && state === 'play'){
            // their basket (or a miss that ended a run) is played out on this court: the points show when the ball drops
            const t = this.now();
            if(gain > 0) this.shots.push({ at: t, land: t + 600, make: true, pts: gain, owe: gain });
            else if(k2 === 0 && this.foeStreak > 0) this.shots.push({ at: t, land: t + 600, make: false, pts: 0, owe: 0 });
          }
          this.foeScore = s2; this.foeStreak = k2;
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
      : this.online <= 1 ? 'NO OTHER PLAYERS ONLINE RIGHT NOW · A BOT WILL PLAY YOU' : (this.online - 1) + ' OTHER PLAYER' + (this.online === 2 ? '' : 'S') + ' ONLINE NOW';
    const r = this.rec, n = r.w + r.l + r.d;
    $('duelRecord').textContent = n ? 'YOUR RECORD · ' + r.w + ' WON · ' + r.l + ' LOST' + (r.d ? ' · ' + r.d + ' DRAWN' : '') + (r.run >= 2 ? ' · ' + r.run + ' WINS IN A ROW' : '') : '';
  },
  paintWait(){
    const room = !!this.roomCode;
    $('duelWaitTitle').textContent = room ? 'YOUR CODE' : 'LOOKING FOR A PLAYER…';
    $('duelRoomCode').textContent = this.roomCode;
    $('duelRoomCode').style.display = room ? '' : 'none';
    $('duelWaitSub').textContent = room ? 'Your friend taps ONLINE on the title screen and types this code. The game starts the moment they join.'
      : 'If no player turns up in a few seconds, a bot steps in. You always get a game.';
    $('duelWaitMore').textContent = '';
  },
  ask(o){ o.q = this.bump(); if(this.connected()) this.send(o); else { this.pending = o; this.connect(); } },
  find(){
    this.cpu = null; this.away = false;
    this.phase = 'wait'; this.via = 'find'; this.joining = false; this.roomCode = ''; this.waitSince = this.now();
    // how long a person gets to turn up before a bot takes the game: longer when the server says somebody else is about
    this.botAt = this.waitSince + (this.online > 1 ? 7000 + Math.random()*3000 : this.quick ? 1200 + Math.random()*800 : 2500 + Math.random()*1500);
    this.quick = false;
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
    if(this.phase === 'countdown'){ if(this.cpu) this.toLobby(''); return; }      // against a person the match is on: too late to slip away quietly
    this.close();
  },

  /* ── an opponent is found: show who, and tell the server once this player is looking ── */
  pair(n){
    clearTimeout(this.waitTimer);
    this.cpu = null; this.foe = n; this.foeRival = duelRival(n); this.joining = false;
    this.phase = 'paired'; this.pairedAt = this.now(); this.readySent = false; this.countTxt = '';
    this.showVs();
  },
  showVs(){
    setFace($('dvMe'), { id:'duel-me', col:'#ffc93c', look:{} });
    setFace($('dvFoe'), this.foeRival);
    $('dvMeName').textContent = duelNameOf(this.me);
    $('dvFoeName').textContent = this.foeRival.name;
    const f = this.foeRival, lv = $('dvFoeLvl');
    lv.innerHTML = ''; lv.style.display = f.bot ? '' : 'none';
    if(f.bot){
      const tag = document.createElement('em'); tag.className = 'botTag'; tag.textContent = 'BOT'; $('dvFoeName').appendChild(tag);
      // how good this one is, at a glance: five pips and a word, and what beating it pays
      for(let i = 1; i <= DUEL_BOTS.length; i++){ const pip = document.createElement('i'); if(i <= f.lvl) pip.className = 'on'; lv.appendChild(pip); }
      const w = document.createElement('span'); w.textContent = f.tag + ' · WIN +' + f.coins; lv.appendChild(w);
    }
    $('duelCount').textContent = 'GET READY'; $('duelVsNote').textContent = '';
    this.panel('vs');
    $('overOverlay').classList.add('hidden');      // a rematch starts from the result screen
    $('duelOverlay').classList.remove('hidden');
  },
  /* ── a match is set: the countdown, then the game ── */
  arm(n, cpu, seed, inMs){
    clearTimeout(this.waitTimer);
    this.cpu = cpu; this.foe = n; this.foeRival = cpu ? botRival(cpu.bot) : duelRival(n); this.seed = seed;
    this.startAt = this.now() + inMs; this.endAt = this.startAt + DUEL_SECS*1000;
    this.foeScore = 0; this.foeStreak = 0; this.lead = 0; this.leadSaidAt = 0; this.saidTen = false; this.beatAt = 0; this.shots = [];
    this.sentScore = -1; this.sentStreak = -1;
    this.result = null; this.final = null; this.verdict = ''; this.settled = false; this.dropped = false;
    this.foeGone = false; this.wantAgain = false; this.foeWants = false; this.bonus = 0;
    this.phase = 'countdown'; this.countTxt = ''; this.joining = false;
    this.showVs();
  },
  /* no player turned up (or the server could not be reached): a bot takes the game. Which of the five is the luck
     of the draw, but never the one just played. (pick is for tests.) */
  startBot(why, pick){
    if(!this.cpu && this.phase !== 'lobby' && this.phase !== 'off'){ this.bump(); this.send({ t:'leave' }); }   // stop looking, or step away from a finished match
    this.pending = null;
    let i = pick;
    if(!(i >= 0 && i < DUEL_BOTS.length)){
      const n = DUEL_BOTS.length, last = this.lastBot;
      if(last >= 0 && last < n){ i = Math.floor(Math.random()*(n - 1)); if(i >= last) i++; }
      else i = Math.floor(Math.random()*n);
      i = clamp(i, 0, n - 1);
    }
    this.lastBot = i;
    const c = botMake(DUEL_BOTS[i].s);
    c.bot = i; c.pend = null;
    c.note = why || 'No other player was looking, so a bot stepped in.';
    this.arm([0, 0], c, ((Math.random()*2**31) | 0) || 1, 3500);
    c.next = this.startAt + botFirst(c)*1000;
  },
  begin(){
    this.phase = 'live';
    $('duelOverlay').classList.add('hidden');
    startGame('duel');
  },
  clockLeft(){ return clamp((this.endAt - this.now())/1000, 0, DUEL_SECS); },
  /* the bot's shots that have landed by now. c.next is when its next one comes down; a shot let go before the horn
     still counts, and if it drops it is a buzzer beater, as it would be for a player */
  botInAir(){ const c = this.cpu; return !!c && c.next - BOT_FLIGHT*1000 < this.endAt; },
  botRoll(){
    const c = this.cpu;
    const pts = botShot(c, (this.foeScore - score)/Math.max(150, score, this.foeScore), c.next > this.endAt);
    return { pts, streak: c.streak };
  },
  cpuStep(now){
    const c = this.cpu;
    while(c && now >= c.next && this.botInAir()){
      const p = c.pend || this.botRoll();      // already decided when the ball left its hands, unless no frame saw that
      c.pend = null;
      this.foeScore += p.pts; this.foeStreak = p.streak;
      c.next += botGap(c)*1000;
    }
  },
  /* the other side's score as this screen shows it: a basket counts when its ball drops through the net */
  shown(){ let s = this.foeScore; for(const h of this.shots) s -= h.owe; return Math.max(0, s); },

  /* ── the game is over on this side ── */
  finish(){
    if(this.phase !== 'live') return;
    this.phase = 'over';
    if(this.cpu){
      const done = () => { if(this.phase !== 'over' || this.settled || !this.cpu) return; if(!this.result) this.cpuStep(1e15); this.settle(this.result || { you: score, foe: this.foeScore, why:'done' }); };
      this.cpuStep(this.now());
      // the bot may have a last shot in the air, the same as a person would
      if(!this.result && this.botInAir()){ this.paintOver(); this.waitTimer = setTimeout(done, clamp(this.cpu.next - this.now() + 350, 200, 2500)); }
      else done();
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
    this.final = r; this.foeScore = r.foe; this.shots = [];
    const v = r.why === 'left' ? 'win' : r.why === 'quit' ? 'quit' : r.why === 'lost' ? 'lost'
      : r.you > r.foe ? 'win' : r.you < r.foe ? 'lose' : 'draw';
    this.verdict = v;
    if(v !== 'lost'){
      // every finished duel counts toward the record, against a person or a bot
      if(v === 'win'){ this.rec.w++; this.rec.run++; } else if(v === 'draw'){ this.rec.d++; } else { this.rec.l++; this.rec.run = 0; }
      this.saveRec();
    }
    this.bonus = v === 'win' ? (this.cpu ? DUEL_BOTS[this.cpu.bot].coins : DUEL_WIN_COINS) : 0;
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
    $('finalLabelEl').textContent = this.cpu ? 'DUEL AGAINST A BOT · YOUR SCORE' : 'ONLINE DUEL · YOUR SCORE';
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
      : this.cpu && v === 'quit' ? 'YOUR RECORD · ' + r.w + ' WON · ' + r.l + ' LOST'
      : this.cpu ? 'YOUR RECORD · ' + r.w + ' WON · ' + r.l + ' LOST' + (r.run >= 2 ? ' · ' + r.run + ' WINS IN A ROW' : '')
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
    if(this.cpu){ this.quick = true; this.reopen = { find:true }; goTitle(); return; }   // back to looking: a person if one is about, a bot if not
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
    if(D.via === 'find' && !D.roomCode && now >= D.botAt) D.startBot();      // nobody about: a bot takes the game
    return;
  }
  if(D.phase === 'paired'){
    // this runs only while the game is on screen, which is exactly when a player is ready
    if(!D.readySent && D.seen() && D.connected()){ D.readySent = true; D.readyAt = now; D.send({ t:'ready' }); }
    if(now - D.pairedAt > 2500 && !$('duelVsNote').textContent) $('duelVsNote').textContent = 'Waiting for the other player to be ready…';
    // a quick-match stranger who is not looking at the game (their tab is in the background) does not get to hold this one up
    if(D.via === 'find' && D.readySent && now - D.readyAt > 8000) D.startBot('That player was not ready, so a bot stepped in.');
    return;
  }
  if(D.phase === 'countdown'){
    $('duelVsNote').textContent = D.cpu ? D.cpu.note : '';
    if(D.cpu && now - D.startAt > 500){
      // the page was out of sight when a bot game should have started: a bot can wait, so the countdown starts over
      const late = now + 3500 - D.startAt;
      D.startAt += late; D.endAt += late; D.cpu.next += late; D.countTxt = '';
    }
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
  const c = D.cpu, f = D.foeRival;
  // a bot's shot is decided as it leaves its hands, so the ball you watch tells the truth about where it is going
  if(c && !c.pend && now >= c.next - BOT_FLIGHT*1000 && now < c.next && D.botInAir()){
    c.pend = D.botRoll();
    D.shots.push({ at: c.next - BOT_FLIGHT*1000, land: c.next, make: c.pend.pts > 0, pts: c.pend.pts, owe: 0 });
  }
  // their shots come down on your hoop
  for(const h of D.shots){
    if(h.done || now < h.land) continue;
    h.done = true; h.owe = 0;
    const snd = AudioFX.ctx && !AudioFX.muted;
    if(h.make){
      popup(f.short + ' +' + h.pts, hoop.x - 70, hoop.ry + 62, f.col, h.pts >= 10 ? 24 : 19);
      netSway = Math.max(netSway, 0.8); netSnapAmt = Math.max(netSnapAmt, 0.6);
      if(snd){ AudioFX.beep(520, 0.09, 'triangle', 0.05, -200); AudioFX.beep(260, 0.12, 'sine', 0.05, -60); }
    } else if(snd) AudioFX.beep(170, 0.05, 'square', 0.03, -30);
  }
  if(D.shots.length && now - D.shots[0].land > 700) D.shots.shift();
  // say it once when the lead changes hands, and let them rub it in (or wince)
  const foeNow = D.shown(), lead = Math.sign(score - foeNow);
  if(lead !== D.lead){
    if(lead !== 0 && now - D.leadSaidAt > 3500 && clock > 0){
      D.leadSaidAt = now;
      popup(lead > 0 ? 'YOU TAKE THE LEAD' : f.short + ' TAKES THE LEAD', W/2, H*0.27, lead > 0 ? '#2de2e6' : '#ff5d5d', LMODE === 'port' ? 20 : 26, true);
      sideReact(lead > 0 ? 'flinch' : 'laugh', 1.2);
      if(AudioFX.ctx && !AudioFX.muted){
        if(lead > 0){ AudioFX.beep(520, 0.09, 'square', 0.05); AudioFX.beep(780, 0.16, 'square', 0.05, 120); }
        else { AudioFX.beep(330, 0.1, 'sawtooth', 0.045); AudioFX.beep(220, 0.22, 'sawtooth', 0.045, -60); }
      }
    }
    D.lead = lead;
  }
  // ten seconds left: say where the game stands, and in a close one let the seconds thump
  const left = D.clockLeft(), gap = score - foeNow;
  if(left <= 10 && left > 0){
    if(!D.saidTen && left > 8){
      popup(gap > 0 ? '10 SECONDS · YOU LEAD BY ' + gap : gap < 0 ? '10 SECONDS · ' + (-gap) + ' BEHIND' : '10 SECONDS · ALL TIED',
        W/2, H*0.33, gap > 0 ? '#2de2e6' : gap < 0 ? '#ff5d5d' : '#ffc93c', LMODE === 'port' ? 17 : 24, true);
    }
    D.saidTen = true;
    const sec = Math.ceil(left);
    if(sec !== D.beatAt){ D.beatAt = sec; if(Math.abs(gap) <= 45 && AudioFX.ctx && !AudioFX.muted) AudioFX.thump(0.2); }
  }
}

/* out of sight: a player who cannot see the game must not be handed to someone as an opponent */
document.addEventListener('visibilitychange', () => {
  const D = Duel, hidden = document.visibilityState === 'hidden';
  if(D.phase === 'wait' && D.via === 'find'){
    if(hidden){ D.away = true; D.bump(); D.send({ t:'cancel' }); D.pending = null; }
    else if(D.away){ D.away = false; if(D.now() < D.botAt) D.ask({ t:'find' }); }      // back in time: look again
  }
});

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
$('duelCpuBtn2').addEventListener('click', () => Duel.startBot('The match server is out of reach, so a bot stepped in.'));
$('duelRetryBtn').addEventListener('click', () => { Duel.phase = 'lobby'; Duel.retries = 0; Duel.panel('menu'); Duel.paintLobby(); Duel.connect(); });
$('duelBack').addEventListener('click', () => Duel.back());
$('duelQuitBtn').addEventListener('click', e => { e.stopPropagation(); Duel.forfeit(); });
if(!DUEL_URL) $('duelBtn').style.display = 'none';
