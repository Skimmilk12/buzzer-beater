/* ── game state ────────────────────────────────────────── */
let state = 'title';            // title | play | pause | over
let mode = 'classic';           // classic | daily | duel (online, see duel.js)
let duelEndT = 0;               // duel: a beat for a made last shot to land before the result screen
let score = 0, clock = START_CLOCK, streak = 0;
let attempts = 0, makes = 0, swishes = 0, bbCount = 0, bestStreak = 0, banks = 0;
let twinHints = 0;   // how many times this game has explained the two hoops (looks only)
let threes = 0, goldens = 0, swishStreak = 0, pbCrossed = false, rattleT = 0;
let flashT = 0, flashDur = 0.12, flashPeak = 0.4, skyTintA = 0, emberAcc = 0;
let skyTintGrad = null;
let bbCinema = false, bbCinemaAmt = 0, bbHeroT = 0, bbExplode = false, sirenT = 0;
const bbZoom = { x: 0, y: 0 };
let bestShot = null, replayT = 0;   // the run's most spectacular make, replayed on game over
let ambient = null;                 // twinkle stars, flickering windows, clouds, the occasional bird
function buildAmbient(){
  ambient = { stars: [], wins: [], clouds: [], flyer: null, nextFlyer: 25 + Math.random()*25 };
  for(let i=0;i<16;i++) ambient.stars.push({ x: Math.random()*W, y: Math.random()*FLOOR*0.38, sp: 1 + Math.random()*2, ph: Math.random()*6.3 });
  for(let i=0;i<10;i++) ambient.wins.push({ x: Math.random()*W, y: FLOOR - 16 - Math.random()*68, sp: 0.4 + Math.random()*1.2, ph: Math.random()*6.3 });
  for(let i=0;i<3;i++) ambient.clouds.push({ x: Math.random()*W, y: 30 + Math.random()*FLOOR*0.28, spd: 2 + Math.random()*4, sc: 0.7 + Math.random()*0.8 });
}
const fireworks = [];   // queued skyline bursts {x, y, t}
function applyFireClass(){
  const t = fxTier();
  stage.classList.toggle('fire', t === 1);
  stage.classList.toggle('fire2', t >= 2);
}
let best = 0, bestDaily = 0;
try{
  best = parseInt(localStorage.getItem('buzzerBeaterHigh')) || 0;
  bestDaily = parseInt(localStorage.getItem('bbDaily-' + dailyKey())) || 0;
}catch(e){}
bestEl.textContent = best;
/* keep the daily best honest if the page lives past midnight */
let bestDailyDay = dailyKey(), runDailyKey = dailyKey();
function syncBestDaily(){
  const k = dailyKey();
  if(k !== bestDailyDay){
    bestDailyDay = k;
    try{
      bestDaily = parseInt(localStorage.getItem('bbDaily-' + k)) || 0;
      missionsDone = new Set(JSON.parse(localStorage.getItem('bbMissions-' + k) || '[]'));
    }catch(e){ bestDaily = 0; missionsDone = new Set(); }
  }
}

/* the live home of the game — every share card carries this link.
   Portal builds (CrazyGames/Poki) blank this out: portals forbid external links. */
const SHARE_URL = 'https://skimmilk12.github.io/buzzer-beater/';

/* Portal adapter: every method is a safe no-op unless a portal SDK is present.
   The portal build variant injects the SDK script tag; this facade activates
   itself only when it finds one. Pages/itch/local builds are untouched. */
const Portal = {
  active: false, sdk: null, lastAdAt: 0, runsSinceAd: 0, adActive: false,
  async init(){
    if(!(window.CrazyGames && window.CrazyGames.SDK)) return;
    try{
      await window.CrazyGames.SDK.init();
      this.sdk = window.CrazyGames.SDK;
      this.active = true;
      try{ this.sdk.game.loadingStop(); }catch(e){}
    }catch(e){ this.active = false; }
  },
  gameplayStart(){ if(this.active) try{ this.sdk.game.gameplayStart(); }catch(e){} },
  gameplayStop(){ if(this.active) try{ this.sdk.game.gameplayStop(); }catch(e){} },
  happy(){ if(this.active) try{ this.sdk.game.happytime(); }catch(e){} },
  // interstitial between runs: never before run 3, never more than once per 2 minutes
  maybeMidgame(){
    if(!this.active) return;
    this.runsSinceAd++;
    if(this.runsSinceAd < 3 || performance.now() - this.lastAdAt < 120000) return;
    const hush = on => {
      AudioFX.adHush = on;
      if(!AudioFX.ctx) return;
      if(on){ AudioFX.master.gain.value = 0; AudioFX.ctx.suspend(); }
      else if(!AudioFX.muted){
        // read the LIVE mute state — a player who muted mid-ad stays muted
        AudioFX.master.gain.value = 0.8;
        if(state !== 'pause') AudioFX.ctx.resume();   // a paused game stays silent until it is resumed
      }
    };
    // While an ad is up the game will not restart. If the portal never reports back (a blocked or lost ad),
    // let go after a few seconds so the player is never stuck on the result screen.
    let guard = 0, started = false, finished = false;
    const done = () => { if(finished) return; finished = true; clearTimeout(guard); this.lastAdAt = performance.now(); this.adActive = false; hush(false); };
    try{
      this.adActive = true;
      guard = setTimeout(() => { if(!started) done(); }, 6000);
      this.sdk.ad.requestAd('midgame', {
        adStarted: () => {
          // an ad that shows up late, after the wait was given up on, must not play over a live game
          started = true; finished = false; clearTimeout(guard);
          this.adActive = true;
          if(state === 'play') togglePause();
          guard = setTimeout(done, 120000); hush(true);
        },
        adFinished: () => { this.runsSinceAd = 0; done(); },
        adError: done,
      });
    }catch(e){ done(); }
  }
};

/* quarters & modifiers — every modifier preserves the band promise:
   a release inside the band is ALWAYS a swish */
const MOD_POOL = ['WIND','DOUBLE_RIM','HURRY_UP','SNIPER','FLICKER','GOLD_RUSH'];
const MOD_INFO = {
  WIND:       { title:'WIND',       sub:'the wind pushes the ball. The teal band moves to match, so keep trusting it' },
  DOUBLE_RIM: { title:'STIFF RIM',  sub:'shots that hit the rim no longer bounce in' },
  HURRY_UP:   { title:'FAST METER', sub:'the power meter moves faster' },
  SNIPER:     { title:'SMALL BAND', sub:'the teal band is smaller' },
  FLICKER:    { title:'FLICKER',    sub:'the meter blinks. Keep your eyes on it' },
  // the one twist that is a gift: level-ups are not only bad news
  GOLD_RUSH:  { title:'GOLD RUSH',  sub:'every hoop is gold. Double points all level', good:true },
};
/* House rules: every court after the first plays by one rule of its own, a catch and a reward together.
   Classic games only: the daily challenge has to be the same game for everyone, whatever courts they own.
   Each rule keeps the band promise (a release inside the band is always a swish). */
const COURT_RULES = {
  street: { title:'NO EASY BUCKETS', sub:'a miss costs 1 second · a swish adds 1 extra', missSec:1, swishSec:1 },
  beach:  { title:'SEA BREEZE',      sub:'windy from the first shot · 3-pointers pay 4', mod:'WIND', deepPts:4 },
  gym:    { title:'SHOT CLOCK',      sub:'shoot within 3 seconds · every hoop is worth 1 more point', shotClock:3, extraPt:1 },
  neon:   { title:'MOVING HOOP',     sub:'the hoop moves while you aim · gold hoops come more often', sway:0.3, goldEvery:3 },
};
let house = null;            // the rule this run is played by (null: none)
let shotT = 0, swayT = 0;    // the gym's shot clock, the midnight hoop's travel
function modOn(m){ return activeMods.includes(m) || !!(house && house.mod === m); }
function deepPts(){ return (house && house.deepPts) || 3; }
/* what a hoop is worth before any bonus: the number printed on its tag */
function hoopPts(deep){ return (deep ? deepPts() : 2) + ((house && house.extraPt) || 0); }
function courtRuleText(id){ const r = COURT_RULES[id]; return r ? r.title + ': ' + r.sub : 'no house rule. The friendly one'; }
let bannerNote = '';  // a rival beaten on the same basket as a level-up rides on the level card
let levelHold = 0;   // seconds the clock stays paused after a level-up, so the card can be read
let quarter = 1, qModifiers = [], activeMods = [], wind = 0, goldenHoop = false, attemptsSinceBanner = 99;
let hoop2 = null;   // twin-hoop possessions: a safe 2 and a deep 3 — power picks the shot
const fadingHoops = [];   // replaced twin hoops fading out (so makes don't blink the hoop away)
function shuffleMods(){
  const p = MOD_POOL.slice();
  for(let i=p.length-1;i>0;i--){ const j = (rng()*(i+1))|0; [p[i],p[j]] = [p[j],p[i]]; }
  return p;
}

/* badges & ball skins */
const SKINS = {
  default:{ name:'PEBBLE',  c:['#ff9d52','#ed6a1f','#c44d10'], seam:'rgba(60,20,8,0.8)',     trail:'#ffb000' },
  splash: { name:'SPLASH',  c:['#7ef3f6','#2de2e6','#0e8fa3'], seam:'rgba(8,50,60,0.8)',     trail:'#2de2e6' },
  gold:   { name:'PAYDAY',  c:['#ffe98a','#ffb000','#b87400'], seam:'rgba(90,60,0,0.85)',    trail:'#ffd23f' },
  inferno:{ name:'INFERNO', c:['#ff9d52','#ff2e63','#8f0f33'], seam:'rgba(70,5,25,0.85)',    trail:'#ff2e63' },
  galaxy: { name:'GALAXY',  c:['#b78cff','#6b2fd6','#2a1060'], seam:'rgba(220,200,255,0.5)', trail:'#b78cff' },
  eight:  { name:'8-BALL',  c:['#5a5a66','#22222a','#0a0a0e'], seam:'rgba(230,230,240,0.7)', trail:'#cfd6ff' },
  prism:  { name:'PRISM',   c:['#ffffff','#e0e0e0','#9a9aa8'], seam:'rgba(40,40,40,0.6)',    trail:'PRISM' },
};
const BADGES = [
  { id:'splash',  icon:'💦', name:'SPLASH ARTIST',  desc:'8 swishes in one game' },
  { id:'gold',    icon:'🚨', name:'CLUTCH GENE',    desc:'hit a buzzer beater' },
  { id:'inferno', icon:'🔥', name:'EN FUEGO',       desc:'make 5 in a row' },
  { id:'galaxy',  icon:'🌌', name:'CENTURY CLUB',   desc:'score 100 in one game' },
  { id:'eight',   icon:'🎱', name:'DOUBLE OT',      desc:'2 buzzer beaters in one game' },
  { id:'prism',   icon:'👑', name:'ROOFTOP LEGEND', desc:'score 500 in one game' },
];
let unlocked = new Set(), skin = 'default';
try{
  unlocked = new Set(JSON.parse(localStorage.getItem('bbBadges') || '[]'));
  skin = localStorage.getItem('bbSkin') || 'default';
}catch(e){}
if(skin !== 'default' && !unlocked.has(skin)) skin = 'default';

/* first-visit onboarding: straight into a gentle first run, no reading */
let firstVisit = true;
try{ firstVisit = !localStorage.getItem('bbPlayed'); }catch(e){}
/* warm-up: a first-ever run opens with the clock held until three shots drop.
   The band is wider and the meter slows inside it, so the first shot is nearly
   unmissable — then the same run simply carries on with the clock running. */
let tut = null, tutSeen = false;
try{ tutSeen = !!localStorage.getItem('bbTut'); }catch(e){}
const TUT_MAKES = 3, TUT_TRIES = 8;
function tutShot(made){
  tut.tries++;
  if(made) tut.makes++;
  if(tut.makes >= TUT_MAKES || tut.tries >= TUT_TRIES){ endTut(); return; }
  const left = TUT_MAKES - tut.makes;
  tut.note = made ? (left === 1 ? 'ONE MORE!' : 'NICE! ' + left + ' MORE')
           : (tut.off < 0 ? 'TOO SOFT' : 'TOO HARD') + ' — LET GO IN THE TEAL';
  tut.noteT = 1.7;
}
function endTut(){
  tut = null; tutSeen = true;
  try{ localStorage.setItem('bbTut', '1'); }catch(e){}
  clock = START_CLOCK;
  // the first real card of a first game names the goal, not only the clock
  const nx = mode === 'classic' && typeof nextRival === 'function' ? nextRival(best) : null;
  if(nx){
    vsShownFor = nx.id;
    setFace($('qFace'), nx);
    showBanner('BEAT ' + nx.name, 'score ' + nx.score + ' before the clock runs out', 'WARM-UP DONE · GAME ON', true, 'every basket adds time');
    levelHold = Math.max(levelHold, 2);   // the clock waits while the card is read (classic only)
  } else showBanner('GAME ON', 'the clock is running — every basket adds time', 'WARM-UP DONE');
  AudioFX.brassHit(0, [146.83, 220, 293.66], 0.35, 0.2, { sub:73.42, subVol:0.1 });
  AudioFX.swell(0.16);
  clockCell.classList.remove('gain'); void clockCell.offsetWidth; clockCell.classList.add('gain');
}

/* daily streak (Duolingo model: one auto shield per week) */
let dailyStreak = { count:0, last:'', shieldWeek:'' };
try{ dailyStreak = JSON.parse(localStorage.getItem('bbStreak') || '{"count":0,"last":"","shieldWeek":""}'); }catch(e){}
function dayKeyOffset(off){
  const d = new Date(); d.setDate(d.getDate() + off);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function weekKey(){
  const d = new Date(), j = new Date(d.getFullYear(), 0, 1);
  return d.getFullYear() + '-' + Math.ceil((((d - j) / 86400000) + j.getDay() + 1) / 7);
}
function bumpDailyStreak(day){
  const today = day || dailyKey();
  if(dailyStreak.last === today) return;
  if(dailyStreak.last === dayKeyOffset(-1) || dailyStreak.count === 0){
    dailyStreak.count = dailyStreak.last === dayKeyOffset(-1) ? dailyStreak.count + 1 : 1;
  } else if(dailyStreak.last === dayKeyOffset(-2) && dailyStreak.shieldWeek !== weekKey()){
    dailyStreak.shieldWeek = weekKey();
    dailyStreak.count++;
    addToast('🛡 STREAK SHIELD', 'missed day covered — one per week');
  } else {
    dailyStreak.count = 1;
  }
  dailyStreak.last = today;
  try{ localStorage.setItem('bbStreak', JSON.stringify(dailyStreak)); }catch(e){}
  if(dailyStreak.count > 1) addToast('🔥 ' + dailyStreak.count + '-DAY STREAK', 'come back tomorrow');
}

/* three rotating daily missions — same three for every player on Earth */
const MISSION_POOL = [
  { id:'swish12', txt:'Swish 12 times in one game', check: s => s.swishes >= 12 },
  { id:'bank2',   txt:'Bank 2 shots in one game',  check: s => s.banks >= 2 },
  { id:'bb1',     txt:'Hit a buzzer beater',       check: s => s.bbCount >= 1 },
  { id:'score250', txt:'Score 250 in one game',    check: s => s.score >= 250 },
  { id:'streak8', txt:'Make 8 in a row',           check: s => s.bestStreak >= 8 },
  { id:'three6',  txt:'Make 6 three-pointers',     check: s => s.threes >= 6 },
  { id:'q5',      txt:'Reach level 5',                 check: s => s.quarter >= 5 },
  { id:'gold1',   txt:'Score on a gold hoop',      check: s => s.goldens >= 1 },
];
function todaysMissions(day){
  const r = mulberry32(hashSeed('missions-' + (day || dailyKey())));
  const pool = MISSION_POOL.slice(), out = [];
  for(let i=0;i<3;i++) out.push(pool.splice((r()*pool.length)|0, 1)[0]);
  return out;
}
let missionsDone = new Set(), stars = 0, missionCoinsRun = 0;   // missionCoinsRun: what this game's missions paid, for the result screen
try{
  missionsDone = new Set(JSON.parse(localStorage.getItem('bbMissions-' + dailyKey()) || '[]'));
  stars = parseInt(localStorage.getItem('bbStars')) || 0;
}catch(e){}
function checkMissions(day){
  const k = day || dailyKey();
  const s = { swishes, banks, bbCount, score, bestStreak, threes, goldens, quarter };
  for(const m of todaysMissions(k)){
    if(!missionsDone.has(m.id) && m.check(s)){
      missionsDone.add(m.id);
      stars++;
      addCoins(MISSION_COINS);
      missionCoinsRun += MISSION_COINS;
      try{
        localStorage.setItem('bbMissions-' + k, JSON.stringify([...missionsDone]));
        localStorage.setItem('bbStars', String(stars));
      }catch(e){}
      addToast('MISSION DONE: ' + m.txt, '+' + MISSION_COINS + ' coins');
    }
  }
  renderMissions();
}
function renderMissions(){
  const el = $('missionList');
  el.innerHTML = '';
  const ms = todaysMissions();
  let done = 0;
  for(const m of ms){
    if(missionsDone.has(m.id)) done++;
    const row = document.createElement('div');
    row.className = 'mission' + (missionsDone.has(m.id) ? ' done' : '');
    row.textContent = (missionsDone.has(m.id) ? '✓ ' : '○ ') + m.txt;
    el.appendChild(row);
  }
  // the closed box names the next thing to do and what it pays
  const next = ms.find(m => !missionsDone.has(m.id));
  $('missionTitle').textContent = next ? 'MISSION: ' + next.txt.toUpperCase() : "TODAY'S MISSIONS ALL DONE";
  $('missionCount').textContent = next ? done + '/' + ms.length + ' · +' + MISSION_COINS + ' COINS EACH' : '✓';
}

function award(id){
  if(unlocked.has(id)) return;
  unlocked.add(id);
  try{ localStorage.setItem('bbBadges', JSON.stringify([...unlocked])); }catch(e){}
  const b = BADGES.find(x => x.id === id);
  addToast(b.icon + ' BADGE — ' + b.name, 'new ball unlocked: ' + SKINS[id].name);
  renderBadgeWall();
}
function checkBadges(){
  if(swishes >= 8) award('splash');
  if(bbCount >= 1) award('gold');
  if(bbCount >= 2) award('eight');
  if(bestStreak >= 5) award('inferno');
  if(score >= 100) award('galaxy');
  if(score >= 500) award('prism');
}
/* badges and missions wait their turn: never on top of an announcement card (looks only, real time) */
const toastQ = []; let toastPump = 0;
function addToast(title, sub){
  toastQ.push([title, sub]);
  if(!toastPump) toastPump = setTimeout(pumpToasts, 60);
}
function pumpToasts(){
  toastPump = 0;
  if(!toastQ.length) return;
  const wait = bannerUntil - performance.now();
  if(wait > 0 && state === 'play'){ toastPump = setTimeout(pumpToasts, wait + 80); return; }
  const [title, sub] = toastQ.shift();
  showToast(title, sub);
  if(toastQ.length) toastPump = setTimeout(pumpToasts, 350);
}
function showToast(title, sub){
  $('toasts').classList.toggle('low', state === 'over');
  const t = document.createElement('div');
  t.className = 'toast';
  const b = document.createElement('b'); b.textContent = title; t.appendChild(b);
  if(sub){ const s = document.createElement('span'); s.textContent = sub; t.appendChild(s); }
  $('toasts').appendChild(t);
  hudBoxesAt = -1e9;               // floating score text should step around it from the next frame
  setTimeout(()=> t.classList.add('out'), 2800);
  setTimeout(()=> t.remove(), 3300);
}
/* the locker itself lives in meta.js */

let charging = false, chargeT = 0, chargeP = 0, chargeSrc = null;
let bbAttempt = false, hornDone = false;
let timeScale = 1, slowmoTarget = 1, freezeT = 0;
let shakeT = 0, shakeMag = 0;
let jumpT = 0;
let netSway = 0, netT = 0, netSnapAmt = 0;
let overAt = 0, prevPauseState = 'play';

const hoop = { x:560, ry:250, tx:560, try:250 };
let ball = null;
const deadBalls = [], particles = [], popups = [];

function newBall(){
  shotT = (house && house.shotClock) || 0;
  ball = { x:LX, y:LY+20, vx:0, vy:0, held:true, scored:false, touched:false, board:false,
           rot:0, air:0, trail:[], alpha:1, bounces:0, deadT:0, emitAcc:0, tgt:null, wax:0,
           snapped:false, nearMiss:false, squashT:0 };
}
newBall();

function moveHoop(){
  // exactly six rng draws per possession, mapped through the layout —
  // the daily stays deterministic on every device and orientation
  const u1 = rng(), u2 = rng(), u3 = rng(), u4 = rng(), u5 = rng(), u6 = rng();
  const span = L.hoopX[1] - L.hoopX[0];
  let nx = L.hoopX[0] + u1*span;
  let guard = 0;
  while(Math.abs(nx - hoop.tx) < L.minMove && guard++ < 5){
    nx = L.hoopX[0] + ((nx - L.hoopX[0] + span*0.37) % span);
  }
  hoop.tx = nx;
  hoop.try = L.hoopY[0] + u2*(L.hoopY[1]-L.hoopY[0]);
  if(hoop2){
    if(hoop2.alpha === undefined) hoop2.alpha = 1;
    fadingHoops.push(hoop2);
    if(fadingHoops.length > 3) fadingHoops.shift();
  }
  hoop2 = null;
  const rush = activeMods.includes('GOLD_RUSH');   // one hoop at a time, every one of them gold
  if(quarter >= 2 && u3 < 0.35 && !rush){
    // twin possession: near safe 2 + deep 3, separated so both arcs are clean
    hoop.tx = L.nearX[0] + u1*(L.nearX[1]-L.nearX[0]);
    hoop.try = L.nearY[0] + u2*(L.nearY[1]-L.nearY[0]);
    hoop2 = { tx: L.deepX[0] + u4*(L.deepX[1]-L.deepX[0]),
              try: L.deepY[0] + u5*(L.deepY[1]-L.deepY[0]), alpha: 0 };
    hoop2.x = hoop2.tx; hoop2.ry = hoop2.try;
    // said twice a game, then the numbered hoops speak for themselves (looks only)
    if(++twinHints <= 2) popup('2 OR 3? YOUR PICK', W/2, H*0.28, '#ffe9d6', 22);
  }
  wind = modOn('WIND') ? (u6 < 0.5 ? -1 : 1)*(45 + ((u6*7) % 1)*70) : 0;
  hoop.baseY = hoop.try;
  goldenHoop = !hoop2 && (rush || (streak > 0 && streak % ((house && house.goldEvery) || 4) === 0));   // heat check: every 4th straight make
  if(goldenHoop && !rush){
    // one centred line; the hoop itself wears a DOUBLE POINTS tag for as long as it is up
    popup('GOLD HOOP!', W/2, H*0.28, '#ffd23f', 28, true);
    [880, 1108.73, 1318.51].forEach((f, i) =>
      setTimeout(() => { if(AudioFX.ctx && !AudioFX.muted) AudioFX.beep(f, 0.08, 'triangle', 0.05); }, i*60));
  }
}

/* shot math: angle adapts to the look, power is the player's job.
   Aim uses the hoop's destination (tx/try) so shots released while the
   hoop is still sliding land where it settles. */
function shotAngle(d, h){
  if(h/d > 1.2){
    // hoop nearly overhead (portrait): a capped angle would graze the rim at
    // apex, so construct the arc from a guaranteed 100px apex clearance —
    // rise to h+M, drift d horizontally, drop M into the center
    const M = 100;
    const vy0 = Math.sqrt(2*GRAV*(Math.max(h, 0) + M));
    const tFlight = vy0/GRAV + Math.sqrt(2*M/GRAV);
    return Math.atan2(vy0, d/tFlight);
  }
  return clamp(0.96 + (h/d)*0.55, 1.03, L.angMax);
}
/* numeric solve (with wind) for the speed that drops the ball dead-center.
   Simulated with the same integrator as the live ball, so the band promise
   holds under every modifier. Cached per (hoop, wind). */
let vCacheMap = {};
function tgtX(tg){ return tg.tx !== undefined ? tg.tx : tg.x; }
function tgtY(tg){ return tg.try !== undefined ? tg.try : tg.ry; }
function requiredV(tg){
  tg = tg || hoop;
  const tx = tgtX(tg), ty = tgtY(tg);
  const key = tx.toFixed(1)+','+ty.toFixed(1)+','+wind.toFixed(1);
  if(vCacheMap[key] !== undefined) return vCacheMap[key];
  const d = Math.max(60, tx - LX), h = LY - ty + 4;
  const th = shotAngle(d, h);
  const cs = Math.cos(th), sn = Math.sin(th);
  const f = v => {
    let x = LX, y = LY, vx = v*cs, vy = -v*sn;
    const sdt = 0.004;
    for(let i=0;i<700;i++){
      const py = y;
      vy += GRAV*sdt; vx += wind*sdt; x += vx*sdt; y += vy*sdt;
      if(vy > 0 && py <= ty && y > ty) return x - tx;
      if(y > FLOOR + 100) break;
    }
    return -9999;
  };
  let lo = VMIN, hi = VMAX*1.15;
  for(let i=0;i<22;i++){ const m = (lo+hi)/2; if(f(m) < 0) lo = m; else hi = m; }
  if(Object.keys(vCacheMap).length > 24) vCacheMap = {};
  vCacheMap[key] = (lo+hi)/2;
  return vCacheMap[key];
}
function perfectP(tg){ return clamp((requiredV(tg)-VMIN)/(VMAX-VMIN), 0.02, 0.98); }
/* Difficulty, tuned with tools/balance.js (simulated thumbs with human timing error): the band and the meter
   tighten gently with the score and stop at a size a person can still hit, and the clock does the rest
   (see timeBonus). Before this the band shrank to a few milliseconds and every game ended in a long run of misses. */
function bandTol(){
  let t = Math.max(0.028, 0.048 - score*0.00006);
  if(tut) t *= 1.7;
  if(modOn('SNIPER')) t *= 0.65;
  // never thinner than the meter travels in one screen refresh (60 a second), or some sweeps could not be hit at all
  return Math.max(t, 0.625/60/chargeDur());
}
function chargeDur(){
  let d = Math.max(0.56, 0.9 - score*0.0008);
  if(modOn('HURRY_UP')) d *= 0.78;
  d *= Math.pow(0.98, Math.max(0, quarter-4));   // crunch time never plateaus
  return Math.max(0.4, d);
}
/* Seconds a basket puts back on the clock. Each level gives one less (4, 3, 2, then 1 for a swish), so the
   clock is what ends a run; a perfect release always earns one more, and a gold hoop two more. */
function timeBonus(swish, golden, perfect){
  return Math.max(1, (swish?4:3) - Math.min(3, quarter-1)) + (perfect?1:0) + (golden?2:0) + (swish && house && house.swishSec ? house.swishSec : 0);
}
/* a buzzer beater's overtime: generous the first time, less each time after, so a run cannot go on forever */
function overtimeBonus(n){ return [12, 9, 6][n-1] || 4; }
function pingpong(t){ t = t % 2; return t < 1 ? t : 2 - t; }
function multFor(s){ return s>=7?5 : s>=5?4 : s>=3?3 : s>=2?2 : 1; }
/* effect rarity tier: 0 cold, 1 ON FIRE(3), 2 EN FUEGO(5), 3 UNCONSCIOUS(7), 4 GOD MODE(10) */
function fxTier(){ return streak>=10?4 : streak>=7?3 : streak>=5?2 : streak>=3?1 : 0; }

/* pre-rendered glow/flame sprites: drawn with 'lighter' compositing.
   Replaces all per-frame shadowBlur (the most expensive call on mid phones). */
const FX = { flame: {}, glow: {}, prism: [] };
function makeGlow(size, stops){
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size/2, size/2, 1, size/2, size/2, size/2);
  for(const [p, col] of stops) grad.addColorStop(p, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}
function buildFxSprites(){
  FX.flame[1] = makeGlow(64, [[0,'rgba(255,230,170,0.9)'],[0.35,'rgba(255,140,66,0.55)'],[1,'rgba(255,46,99,0)']]);
  FX.flame[2] = makeGlow(72, [[0,'rgba(255,250,220,0.95)'],[0.35,'rgba(255,210,63,0.6)'],[1,'rgba(255,140,66,0)']]);
  FX.flame[3] = makeGlow(80, [[0,'rgba(240,250,255,0.95)'],[0.35,'rgba(140,200,255,0.6)'],[1,'rgba(45,120,255,0)']]);
  for(let i=0;i<6;i++){
    const h = i*60;
    FX.prism.push(makeGlow(80, [[0,'rgba(255,255,255,0.95)'],[0.35,'hsla('+h+',95%,65%,0.6)'],[1,'hsla('+((h+40)%360)+',95%,55%,0)']]));
  }
  FX.glow.gold = makeGlow(64, [[0,'rgba(255,233,138,0.8)'],[0.4,'rgba(255,210,63,0.4)'],[1,'rgba(255,210,63,0)']]);
  FX.glow.fire = makeGlow(64, [[0,'rgba(255,180,100,0.7)'],[0.4,'rgba(255,140,66,0.35)'],[1,'rgba(255,140,66,0)']]);
  FX.glow.teal = makeGlow(64, [[0,'rgba(150,245,248,0.8)'],[0.4,'rgba(45,226,230,0.4)'],[1,'rgba(45,226,230,0)']]);
  // soft cloud sprite: overlapping blobs
  const cc = document.createElement('canvas');
  cc.width = 200; cc.height = 70;
  const cg = cc.getContext('2d');
  for(const [bx2, by2, br] of [[60,42,30],[100,34,36],[140,44,28],[95,50,32]]){
    const grad = cg.createRadialGradient(bx2, by2, 2, bx2, by2, br);
    grad.addColorStop(0, 'rgba(72,48,120,0.55)');
    grad.addColorStop(1, 'rgba(72,48,120,0)');
    cg.fillStyle = grad;
    cg.fillRect(0, 0, 200, 70);
  }
  FX.cloud = cc;
}
buildFxSprites();
function ballFlameSprite(){
  const t = fxTier();
  if(goldenHoop && t >= 1) return FX.glow.gold;
  if(t >= 4) return FX.prism[Math.floor(performance.now()/90) % 6];
  return FX.flame[Math.min(t, 3)] || FX.flame[1];
}

/* ── particles & popups ────────────────────────────────── */
function spawnParts(n, x, y, opt){
  if(particles.length > 350) return;   // hard cap: stacked celebrations stay bounded
  for(let i=0;i<n;i++){
    const a = rand(0, Math.PI*2), sp = rand(opt.spMin||40, opt.spMax||220);
    particles.push({
      x, y,
      vx: Math.cos(a)*sp + (opt.vx||0), vy: Math.sin(a)*sp + (opt.vy||0),
      g: opt.g!==undefined?opt.g:600,
      life: 0, max: rand(opt.lifeMin||0.35, opt.lifeMax||0.8),
      size: rand(opt.szMin||2, opt.szMax||5),
      color: opt.colors[(Math.random()*opt.colors.length)|0],
      shape: opt.shape||'circle', rot: rand(0,6.3), vr: rand(-9,9)
    });
  }
}
function ring(x, y, color){
  particles.push({ x, y, vx:0, vy:0, g:0, life:0, max:0.45, size:6, color, shape:'ring', rot:0, vr:0 });
}
function popup(text, x, y, color, size, screen){
  size = size || 30;
  // clamp inside the canvas so hoop-anchored popups never clip at the edges
  ctx.font = size + 'px Bungee, "Arial Black", sans-serif';
  const hw = ctx.measureText(text).width/2 + 8;
  // v2: centred announcements stay in screen space; everything else rides the camera
  const scr = screen === undefined ? Math.abs(x - W/2) < 1 : !!screen;
  if(scr){
    // while the announcement card is up, centred lines sit under it (looks only)
    if(performance.now() < bannerUntil){
      hudRects();
      // popups drift up 46 units over their life, so start that far clear of the card's last line
      const minY = Math.max(H*0.47, bannerBottom + size*0.8 + 52);
      if(y < minY) y = minY;
    }
    // centred announcements stack instead of printing over each other
    for(let guard=0; guard<4; guard++){
      // text hangs from its baseline: a line occupies roughly [y - 0.8*size, y + 0.25*size]
      const hit = popups.find(p => p.scr && p.t < Math.max(0.5, p.life - 0.6)
        && y - size*0.8 < p.y + p.size*0.25 && y + size*0.25 > p.y - p.size*0.8);
      if(!hit) break;
      y = hit.y + hit.size*0.25 + size*0.8 + 4;
    }
  } else if(performance.now() < bannerUntil){
    // a basket scored while the announcement card is up: its lines start under the card, not on top of it (looks only)
    hudRects();
    // the card is measured on the screen and this line lives in the scene, so compare both in scene units
    // (they differ whenever the camera is zoomed in)
    const z = cam.z || 1, sceneX = sx => (sx - W/2)/z + cam.x, sceneY = sy => (sy - H/2)/z + cam.y;
    const minY = sceneY(bannerBottom) + size*0.8 + 52;
    if(y < minY){
      y = minY;
      for(let guard=0; guard<4; guard++){
        // anything young on the same row counts, centred announcements included, measured by its real width
        const hit = popups.map(p => p.scr ? { t: p.t, x: sceneX(p.x), y: sceneY(p.y), size: p.size/z, hw: (p.hw || 120)/z } : p)
          .find(p => p.t < 0.5 && Math.abs(p.x - x) < (p.hw || 120) + hw + 14
            && y - size*0.8 < p.y + p.size*0.25 && y + size*0.25 > p.y - p.size*0.8);
        if(!hit) break;
        y = hit.y + hit.size*0.25 + size*0.8 + 4;
      }
    }
  }
  popups.push({ text, x: scr ? clamp(x, hw, W-hw) : x, y, color, size, t:0, life:1.1, scr, hw });
}
/* people who ask their device for less motion get no screen shake and softer flashes (looks only) */
let calmAt = -1e9, calmIs = false;   // asked at most once a second: this is read every frame while an effect plays
function calmMotion(){
  const n = performance.now();
  if(n - calmAt > 1000){ calmAt = n; try{ calmIs = window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ calmIs = false; } }
  return calmIs;
}
function shake(mag){ if(calmMotion()) return; shakeMag = Math.max(shakeMag, mag); shakeT = 0.35; }

/* ── core flow ─────────────────────────────────────────── */
function startGame(m){
  if(m !== 'duel' && Duel.phase !== 'off') Duel.close();      // a title button reached by keyboard underneath the lobby
  clearTimeout(unlockTimer); $('unlockOverlay').classList.add('hidden');
  closeLocker();                    // a title button reached by keyboard underneath the locker
  $('giftOverlay').classList.add('hidden');
  $('howOverlay').classList.add('hidden'); $('rivalsOverlay').classList.add('hidden');
  tallyRun++;                       // stop the last result screen's count-up and its ticks
  if(m) mode = m;
  const lm = pickLayoutMode();
  if(lm !== LMODE) applyLayout(lm);
  syncBestDaily();
  runDailyKey = dailyKey();
  rng = mulberry32(mode === 'daily' ? hashSeed('bb-' + runDailyKey) : mode === 'duel' ? Duel.seed : (Math.random()*2**31)|0);
  qModifiers = shuffleMods();
  // the court's house rule (never in the daily, never over the warm-up); its own twist is not also dealt as a level twist
  house = (mode === 'classic' && !(firstVisit && !tutSeen) && COURT_RULES[court]) || null;
  if(house && house.mod) qModifiers = qModifiers.filter(m => m !== house.mod);
  swayT = 0;
  quarter = 1; activeMods = []; wind = 0; hoop2 = null; goldenHoop = false;
  if(modOn('WIND')) wind = (rng() < 0.5 ? -1 : 1)*(45 + rng()*70);
  fadingHoops.length = 0;
  attemptsSinceBanner = 99; banks = 0; vCacheMap = {};
  threes = 0; goldens = 0; swishStreak = 0; pbCrossed = false; rattleT = 0;
  bestEl.textContent = mode === 'daily' ? bestDaily : best;
  $('bestLabel').textContent = mode === 'daily' ? 'TODAY' : 'BEST';
  score = 0; clock = mode === 'duel' ? DUEL_SECS : START_CLOCK; streak = 0; levelHold = 0; bannerNote = ''; missionCoinsRun = 0; duelEndT = 0;
  runStartBest = mode === 'daily' ? bestDaily : best;
  resetJuice();
  stage.classList.remove('trayOpen');
  attempts = 0; makes = 0; swishes = 0; bbCount = 0; bestStreak = 0; twinHints = 0;
  bbAttempt = false; hornDone = false;
  timeScale = 1; slowmoTarget = 1; freezeT = 0;
  charging = false; chargeT = 0; chargeP = 0; chargeSrc = null;
  deadBalls.length = 0; particles.length = 0; popups.length = 0;
  hoop.x = hoop.tx = L.firstHoop[0]; hoop.ry = hoop.try = hoop.baseY = L.firstHoop[1];
  newBall();
  state = 'play';
  tut = (firstVisit && !tutSeen && mode === 'classic') ? { makes:0, tries:0, note:'', noteT:0, off:0 } : null;
  stage.classList.remove('fire','fire2','siren','urgent');
  if(nightMode || paintedCourt !== court){ nightMode = false; paintBackdrop(); }
  skyTintA = 0; flashT = 0; emberAcc = 0; fireworks.length = 0;
  bbCinema = false; bbCinemaAmt = 0; bbHeroT = 0; bbExplode = false; sirenT = 0;
  bestShot = null; replayT = 0;
  AudioFX.muffle(false, true);
  if(AudioFX.ctx && !AudioFX.muted) AudioFX.master.gain.setTargetAtTime(0.8, AudioFX.ctx.currentTime, 0.02);
  $('titleOverlay').classList.add('hidden');
  $('overOverlay').classList.add('hidden');
  $('pauseOverlay').classList.add('hidden');
  $('qBanner').classList.remove('show');
  stage.classList.add('playing');
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  Portal.gameplayStart();
  Music.setIntensity(0);
  AudioFX.crowdBase(0.045);
  vsIntro();
}

function gradeFor(s){
  // set against the simulated players: a clumsy thumb lands around 200, an average one 380, a skilled one 640
  return s>=650 ? ['S','LEGEND'] : s>=400 ? ['A','MVP'] : s>=260 ? ['B','ALL-STAR']
       : s>=100 ? ['C','STARTER'] : ['D','ROOKIE'];
}

function shareText(){
  const [g, name] = gradeFor(score);
  // spoiler-free run story, Wordle-style: quarters survived, fire, sirens
  const qReached = Math.max(1, Math.floor(makes/6) + 1);
  const story = '🟧'.repeat(Math.min(qReached - 1, 8)) + '🟥 Level ' + qReached
    + (bestStreak >= 3 ? ' · 🔥' + bestStreak : '')
    + (bbCount > 0 ? ' · ' + '🚨'.repeat(Math.min(bbCount, 5)) : '');
  const lines = [
    '🏀 BUZZER BEATER — ' + (mode==='daily' ? 'Daily ' + dailyLabel() : 'Classic'),
    score + ' PTS · ' + name,
    story,
    makes + '/' + attempts + ' shots made · ' + swishes + ' swishes',
    'beat that.'
  ];
  // classic games name the toughest rival this score beat: something for a friend to aim at
  if(mode !== 'daily' && typeof RIVALS !== 'undefined'){
    const rv = RIVALS.filter(r => score >= r.score).pop();
    if(rv) lines.splice(2, 0, 'took down ' + rv.name + ' (' + rv.score + ')');
  }
  if(SHARE_URL) lines.push(SHARE_URL);
  return lines.join('\n');
}

function endGame(){
  $('qBanner').classList.remove('show');
  state = 'over';
  overAt = performance.now();
  Portal.gameplayStop();
  if(mode !== 'duel') Portal.maybeMidgame();   // never an advert between a duel and its rematch
  duelEndT = 0;
  if(mode === 'duel') popups.length = 0;       // a duel stops mid-play: nothing from the last basket is left lying over the verdict
  window.dispatchEvent(new Event('resize'));   // settle any mid-run orientation change now
  charging = false;
  AudioFX.chargeStop();
  AudioFX.crowdBase(0.02);
  Music.setIntensity(2);
  AudioFX.muffle(false);
  if(AudioFX.ctx && !AudioFX.muted) AudioFX.master.gain.setTargetAtTime(0.8, AudioFX.ctx.currentTime, 0.05);
  bbCinema = false; bbExplode = false; bbHeroT = 0;
  streak = 0;   // a buzzer-held ending must go cold like a miss does
  stage.classList.remove('fire','fire2','siren','urgent');
  if(nightMode){ nightMode = false; paintBackdrop(); }
  checkBadges(true);
  checkMissions(runDailyKey);
  if(mode === 'daily') bumpDailyStreak(runDailyKey);
  if(firstVisit){
    firstVisit = false;
    try{ localStorage.setItem('bbPlayed', '1'); }catch(e){}
    $('firstCta').style.display = 'none';
  }
  const chasing = mode === 'daily' ? bestDaily : best;
  const prevBest = best;
  let isRecord;
  if(mode === 'daily'){
    isRecord = score > bestDaily;
    if(isRecord){
      bestDaily = score;
      try{ localStorage.setItem('bbDaily-' + runDailyKey, String(bestDaily)); }catch(e){}
    }
  } else if(mode === 'duel'){
    isRecord = false;       // a duel is about the other player, not the record book
  } else {
    isRecord = score > best;
    if(isRecord){
      best = score;
      try{ localStorage.setItem('buzzerBeaterHigh', String(best)); }catch(e){}
    }
  }
  if(isRecord && score > 0){
    // the one reserved over-the-top celebration: new personal best only
    spawnParts(110, W/2, H*0.4, { colors:['#ffb000','#ff2e63','#2de2e6','#ffe9d6','#ffd23f'],
      shape:'rect', spMin:120, spMax:420, vy:-200, g:700, lifeMin:1.1, lifeMax:2.2, szMin:3, szMax:8 });
    shake(12);
    AudioFX.swell(0.3);
    AudioFX.jingle(5, 8);
    setTimeout(() => { if(AudioFX.ctx) AudioFX.jingle(5, 12); }, 260);
    // skyline fireworks show, queued in tickGame (pause-safe, plays behind the overlay)
    for(let i=0;i<5;i++) fireworks.push({ x: rand(W*0.1, W*0.9), y: rand(H*0.12, H*0.3), t: 0.3 + i*0.5 });
  }
  stage.classList.remove('trayOpen');
  const payout = settleRun(prevBest);
  const gap = chasing - score;
  $('soClose').textContent = mode === 'duel' ? ''
    : (!isRecord && gap === 0 && chasing > 0) ? 'TIED YOUR BEST'
    : (!isRecord && gap > 0 && gap <= 15) ? 'SO CLOSE — ' + gap + ' OFF YOUR BEST'
    : '';
  // a run that dies in the 1st quarter gets one line of coaching: why it ended, how to go further
  const toQ2 = MAKES_PER_Q - makes;
  $('overTip').innerHTML = (toQ2 <= 0 || mode === 'duel' || (mode === 'classic' && makes > 0)) ? ''
    : makes === 0 ? 'LET GO IN THE <b>TEAL BAND</b> AND IT ALWAYS GOES IN · EVERY BASKET <b>ADDS TIME</b>'
    : 'EVERY BASKET <b>ADDS TIME</b> · ' + toQ2 + ' MORE ' + (toQ2 === 1 ? 'BASKET' : 'BASKETS') + ' TO REACH <b>LEVEL 2</b>';
  const [g, name] = gradeFor(score);
  $('gradeLine').textContent = name; $('gradeLine').className = '';
  $('againBtn').textContent = 'RUN IT BACK'; $('againBtn').style.visibility = '';
  $('overOverlay').classList.toggle('duel', mode === 'duel');
  $('finalLabelEl').textContent = mode === 'daily' ? 'DAILY · ' + dailyLabel() : "TIME'S UP · FINAL SCORE";
  $('finalScoreEl').textContent = '0';
  $('newRecord').style.display = isRecord && score>0 ? 'block' : 'none';
  $('newRecord').textContent = mode === 'daily' ? "★ TODAY'S BEST ★" : '★ NEW BEST SCORE ★';
  $('stFg').textContent = makes + '/' + attempts;
  $('stSw').textContent = swishes;
  $('stRun').textContent = bestStreak;
  $('stBb').textContent = bbCount;
  $('stLv').textContent = quarter;
  $('statLine').classList.toggle('noBb', bbCount === 0);
  $('overOverlay').classList.toggle('replay', !!bestShot);
  if(isRecord && score > 0){
    // let the confetti play in the clear before the stats panel covers it
    const run = ++tallyRun;
    setTimeout(() => {
      if(state !== 'over' || run !== tallyRun) return;
      $('overOverlay').classList.remove('hidden');
      tallyScore($('finalScoreEl'), score);      // count up once the panel is actually visible
    }, 650);
  } else {
    $('overOverlay').classList.remove('hidden');
    tallyScore($('finalScoreEl'), score);
  }
  if(mode === 'duel') Duel.finish();   // report the score; the result screen fills in when the winner is known
}

function shoot(){
  let v = VMIN + chargeP*(VMAX-VMIN);
  // twin possessions: release power picks which hoop you're attacking
  let tg = hoop;
  if(hoop2 && Math.abs(v - requiredV(hoop2)) < Math.abs(v - requiredV(hoop))) tg = hoop2;
  // the band is a promise: releases inside it snap to the perfect arc,
  // so the score-based band shrink is the real difficulty curve. Snapped
  // balls also bypass rim collision on the way in — the promise is
  // mechanical, immune to wind/modifier solver error.
  const offBand = Math.abs(chargeP - perfectP(tg));
  const inBand = offBand <= bandTol();
  if(inBand) v = requiredV(tg);
  ball.snapped = inBand;
  // grading is decoration on top of the promise above: it must never be able to stop a shot
  try{ ball.perfect = judgeRelease(chargeP - perfectP(tg), bandTol()) === 'perfect'; }
  catch(e){ ball.perfect = false; }
  if(tut) tut.off = chargeP - perfectP(tg);
  // just-missed-the-band shots get extra rim drama: loud clanks, rattle-outs,
  // the honest near-miss that fuels "one more run"
  ball.nearMiss = !inBand && offBand <= bandTol()*2.4;
  const d = tgtX(tg) - LX, h = LY - tgtY(tg) + 4;
  const th = shotAngle(Math.max(60,d), h);
  ball.held = false;
  ball.tgt = tg;
  ball.wax = wind;
  ball.rec = [];   // 60Hz flight recording for the best-shot replay
  ball.x = LX; ball.y = LY;
  ball.vx = v*Math.cos(th);
  ball.vy = -v*Math.sin(th);
  ball.air = 0;
  attempts++;
  attemptsSinceBanner++;
  jumpT = 0.45;
  charging = false;
  AudioFX.chargeStop();
  AudioFX.thump(0.12);
  AudioFX.whoosh(chargeP);
}

const CALLOUTS = {2:'HEATING UP', 3:'ON FIRE!', 5:'EN FUEGO!', 7:'UNCONSCIOUS!', 10:'GOD MODE'};

function resolveShot(made, swish, bank, tg, b){
  tg = tg || hoop;
  const hx = tg.x, hy = tg.ry;
  if(made){
    streak++;
    celebT = 0.7; slumpT = 0;      // v2: the shooter reacts
    sideReact('flinch', 0.45);
    bestStreak = Math.max(bestStreak, streak);
    makes++; if(swish) swishes++; if(bank) banks++;
    swishStreak = swish ? swishStreak + 1 : 0;
    const mult = multFor(streak);
    // a basket that also clears the level: the level card carries the news, so nothing is printed over it
    const levelUp = Math.floor(makes/MAKES_PER_Q) + 1 !== quarter;
    const deep = tgtX(tg) - LX > L.deepD;   // beyond the painted line: it's a three
    const wasGolden = goldenHoop;
    const perfect = !!(b && b.perfect);
    if(perfect) perfects++;
    let pts = (hoopPts(deep) + (swish?1:0) + (bank?1:0) + (perfect?1:0)) * mult;
    const rushGold = wasGolden && activeMods.includes('GOLD_RUSH');   // a gold-rush hoop doubles points only: no extra seconds, one coin
    const duel = mode === 'duel';     // a duel is a fixed 60 seconds: baskets add points, never time
    let tBonus = duel ? 0 : timeBonus(swish, wasGolden && !rushGold, perfect);
    let wasBB = false;
    if(bbAttempt){
      wasBB = true; bbCount++;
      pts *= 3; tBonus = duel ? 0 : overtimeBonus(bbCount);
      if(duel) duelEndT = 1.5;
      // the hero frame: world frozen 0.45s, camera punches in on the hoop,
      // sound stays underwater until the freeze breaks — then the explosion
      freezeT = 0.45;
      bbHeroT = 0.45;
      bbZoom.x = hx; bbZoom.y = hy;
      bbExplode = true;
      if(AudioFX.ctx && !AudioFX.muted) AudioFX.master.gain.setTargetAtTime(0.35, AudioFX.ctx.currentTime, 0.05);
      Portal.happy();   // the portal's celebration hook, reserved for the signature moment
      for(let i = popups.length - 1; i >= 0; i--) if(popups[i].text === 'LAST SHOT…') popups.splice(i, 1);   // its job is done
      popup('BUZZER BEATER!', W/2, H*0.37, '#ff2e63', 52);
      popup(duel ? 'TRIPLE POINTS' : 'TRIPLE POINTS · +' + tBonus + ' SECONDS', W/2, H*0.37+46, '#2de2e6', LMODE === 'port' ? 18 : 24);
      spawnParts(60, hx, hy, { colors:['#ffb000','#ff2e63','#2de2e6','#ffe9d6','#ff8c42'],
        shape:'rect', spMin:80, spMax:340, vy:-160, g:760, lifeMin:0.9, lifeMax:1.7, szMin:3, szMax:7 });
      shake(16);
      if(bbCount === 2){
        showBanner('DOUBLE OVERTIME', "they can't hear you");
        stage.classList.add('siren');
        sirenT = 1.6;
        for(let i=0;i<6;i++) AudioFX.brassHit(0.5 + i*0.22, [i%2 ? 660 : 880], 0.18, 0.09);
      }
    }
    if(wasGolden){ pts *= 2; goldens++; }
    if(deep) threes++;
    score += pts;
    const clockWas = clock;
    if(!tut && !duel){
      clock = Math.min(MAX_CLOCK, clock + tBonus);
      // tie the "+Ns" pop to the clock itself: restart the flash on the time bar
      clockCell.classList.remove('gain'); void clockCell.offsetWidth; clockCell.classList.add('gain');
    }
    hornDone = false;   // time is back on the clock — re-arm the horn
    // crossing your own record mid-run is a moment — mark it once
    const chasing = mode === 'daily' ? bestDaily : best;
    const rv = rivalCrossed(score - pts, score);
    if(!pbCrossed && !duel && chasing > 0 && score > chasing){
      pbCrossed = true;
      if(levelUp) bannerNote = 'NEW BEST';
      else if(!rv) popup('NEW BEST — KEEP GOING', W/2, H*0.25, '#ffd23f', 26, true);   // a beaten rival says it louder
      AudioFX.swell(0.18);
    }
    if(rv){
      // the win and the rival's last word stay up long enough to read
      if(levelUp) bannerNote = rv.name + ' BEATEN!';
      else if(performance.now() >= bannerUntil) rivalCard(rv);
      else {
        // a card is already up (a level just started): this one follows it, in the same run only (classic-only, real time)
        const run = tallyRun;
        setTimeout(() => { if(run === tallyRun && state === 'play') rivalCard(rv); }, bannerUntil - performance.now() + 120);
      }
      AudioFX.jingle(5, 10);
      sideBeaten(rv);
      spawnParts(46, W/2, H*0.22, { colors:['#ffc93c','#ff5d5d','#2de2e6','#fff3df'],
        shape:'rect', spMin:120, spMax:360, vy:-160, g:700, lifeMin:0.8, lifeMax:1.5, szMin:3, szMax:7 });
    }
    // one readable line per basket: the points, and underneath the reasons they are what they are
    popup('+'+pts, hx, hy-46, wasGolden ? '#ffd23f' : '#ffb000', 34);
    if(!tut) timeGainFx(Math.round(clock - clockWas));       // seconds are shown on the time bar itself, not next to the points
    const tags = [];
    if(perfect) tags.push('PERFECT'); else if(swish) tags.push('SWISH');
    if(bank) tags.push('BANK SHOT');
    if(deep) tags.push(hoopPts(true) + '-POINTER');
    if(wasGolden) tags.push('GOLD ×2');
    if(mult > 1) tags.push('×' + mult + (LMODE === 'port' ? '' : ' STREAK'));
    if(tags.length && !wasBB) popup(tags.join(' · '), hx, hy-88, perfect ? '#ffd23f' : swish ? '#2de2e6' : '#ffe9d6', LMODE === 'port' ? 17 : 20);
    if(CALLOUTS[streak]){
      if(!levelUp){
        popup(CALLOUTS[streak], W/2, H*0.315, streak>=5 ? '#ff2e63' : '#ff8c42', 40);
        // say what the hot streak is worth, every time the multiplier steps up
        if(mult > multFor(streak - 1)) popup('POINTS ×' + mult, W/2, H*0.315 + 30, '#fff3df', 20);
      }
      AudioFX.swell(0.12 + Math.min(streak,10)*0.015);
      AudioFX.stinger(streak);
    }
    applyFireClass();
    if(streak === 10){
      // GOD MODE entrance: white flash hides the night flip, brief slow pulse
      flashT = 0.12; flashDur = 0.12; flashPeak = 0.4;
      rattleT = Math.max(rattleT, 0.5);
      nightMode = true;
      paintBackdrop();
    }
    if(fxTier() >= 3 && !wasBB) freezeT = Math.max(freezeT, 0.06);   // T4 hitstop
    if(fxTier() >= 4) fireworks.push({ x: rand(W*0.15, W*0.85), y: rand(H*0.12, H*0.3), t: 0.35 });
    if(wasGolden) AudioFX.goldChing();
    if(streak >= 7) AudioFX.crowdVox('bigroar');
    else if(streak >= 5) AudioFX.crowdVox('roar');
    else if(streak >= 2) AudioFX.crowdVox('aah');
    Music.setIntensity(multFor(streak) - 1);   // the beat climbs with the multiplier
    ring(hx, hy, swish ? '#2de2e6' : '#ffb000');
    if(fxTier() >= 3) ring(hx, hy, '#ffffff');   // shockwave double-ring
    if(fxTier() >= 2) ring(hx, hy, '#ffd23f');   // EN FUEGO gold ring
    spawnParts(swish?22:12, hx, hy+6,
      { colors: wasGolden ? ['#ffd23f','#ffe98a','#ffffff']
              : swish ? ['#2de2e6','#ffe9d6','#ffb000'] : ['#ffb000','#ff8c42','#ffe9d6'],
        spMin:50, spMax:220, vy:60, g:500 });
    // v2 juice: points and coins leave the basket for the scoreboard; a beat of hit-stop sells the swish
    flyPoints(hx, hy, wasGolden || perfect ? '#ffc93c' : swish ? '#2de2e6' : '#fff3df', wasBB || mult >= 4);
    earn(1 + (swish?1:0) + (perfect?1:0) + (wasGolden ? (rushGold ? 1 : 3) : 0) + (wasBB?5:0), hx, hy);
    if(swish && !wasBB) freezeT = Math.max(freezeT, perfect ? 0.05 : 0.03);
    camKick = Math.max(camKick, wasBB ? 0 : perfect ? 0.05 : swish ? 0.032 : 0.016);
    buzz(wasBB ? [30, 50, 120] : perfect ? [12, 30, 18] : 14);
    netSway = 1;
    netSnapAmt = 1;
    tg.recV = (tg.recV || 0) + 80;
    AudioFX.netSnap();
    shake(swish?5:3);
    if(swish) AudioFX.swish();
    AudioFX.jingle(mult, swishStreak);   // Dunk Shot's ladder: each straight swish rings higher
    AudioFX.swell(0.05 + mult*0.025);
    // adopt as the run's best shot? (the array reference keeps growing the tail)
    if(b && b.rec){
      const heatGold = wasGolden && !rushGold;   // in a gold rush every hoop is gold, so it is not the highlight
      const prio = (wasBB ? 1000 : 0) + (heatGold ? 500 : 0)
                 + (deep && swish ? 200 + (tgtX(tg) - LX) : 0)
                 + (swish ? 100 : 10) + streak;
      if(!bestShot || prio > bestShot.prio){
        bestShot = { f: b.rec, prio, hx: tg.x, hy: tg.ry, deep,
                     golden: wasGolden, bb: wasBB,
                     label: wasBB ? 'THE DAGGER' : heatGold ? 'GOLD HOOP CASHED'
                          : (deep && swish) ? 'DEEPEST SPLASH' : swish ? 'PURE' : 'THE HUSTLE' };
      }
    }
    checkBadges(false);
    if(!tut) checkMissions(runDailyKey);     // missions pay the moment they are done, not quietly at the end
    const nq = Math.floor(makes/MAKES_PER_Q) + 1;
    if(nq !== quarter){ quarter = nq; startQuarter(); }
    moveHoop();
    bbAttempt = false; slowmoTarget = 1;
    newBall();
    if(tut) tutShot(true);
  } else {
    const lostStreak = streak;
    slumpT = 0.55; celebT = 0;     // v2: the shooter reacts
    sideReact('laugh', 0.8);
    if(lostStreak >= 3) buzz(40);
    if(lostStreak >= 2 && clock > 0 && !bbAttempt) popup('STREAK LOST', W/2, H*0.3, '#ff5d5d', 24);
    streak = 0;
    swishStreak = 0;
    applyFireClass();
    if(nightMode){
      nightMode = false;
      paintBackdrop();
      flashT = 0.08; flashDur = 0.08; flashPeak = 0.15;
    }
    if(b && b.touched && b.nearMiss) AudioFX.crowdVox('ooh');          // the rattle-out
    else if(b && !b.touched && !b.board) AudioFX.crowdVox('groan');    // airball
    else if(lostStreak >= 3) AudioFX.crowdVox('groan');                // a streak died
    Music.setIntensity(0);   // back to the heads-down groove
    if(tut) tutShot(false);
    // THE CAGE: a miss takes time off the clock (never the last second, so a miss alone cannot end the game)
    if(house && house.missSec && !bbAttempt && clock > 1){
      const was = clock;
      clock = Math.max(1, clock - house.missSec);
      timeGainFx(-Math.round(was - clock));
    }
    const ending = bbAttempt || clock <= 0;
    bbAttempt = false; slowmoTarget = 1;
    newBall();
    if(ending){
      bbCinema = false;
      AudioFX.muffle(false);   // surface gently into the groan
      popup("TIME'S UP", W/2, H*0.37, '#ffe9d6', 36);
      endGame();
    }
  }
}

function startQuarter(){
  if(quarter <= 1){ activeMods = []; vCacheMap = {}; return; }
  if(quarter <= 4){
    activeMods = [qModifiers[quarter-2]];
  } else {
    const p = MOD_POOL.filter(m => !(house && house.mod === m));
    const a = p.splice((rng()*p.length)|0, 1)[0];
    const b = p.splice((rng()*p.length)|0, 1)[0];
    activeMods = [a, b];
  }
  attemptsSinceBanner = 0;
  vCacheMap = {};
  // the level card: what just happened, and the one thing that is new
  const names = activeMods.map(m => MOD_INFO[m].title);
  const sub = quarter > 4
    ? 'two twists at once: ' + names.join(' + ')
    : (MOD_INFO[activeMods[0]].good ? 'bonus level: ' : 'new: ') + names[0] + ' — ' + MOD_INFO[activeMods[0]].sub;
  // the clock rule changes on levels 2 to 4, and the card says so
  showBanner('LEVEL ' + quarter, sub, (bannerNote ? bannerNote + ' · ' : '') + 'LEVEL ' + (quarter - 1) + ' CLEARED · +3 COINS', false,
    quarter <= 4 && mode !== 'duel' ? 'a swish now adds +' + (5 - quarter + ((house && house.swishSec) || 0)) + ' sec · a perfect adds 1 more' : '');
  bannerNote = '';
  if(mode !== 'duel') levelHold = 2;        // the clock waits while the card is up (ticks in game time, so daily runs stay identical)
  // clearing a quarter pays: three coins and a burst of confetti
  earn(3, LX, LY - 70);
  spawnParts(40, W/2, H*0.3, { colors:['#ffc93c','#ff5d5d','#2de2e6','#fff3df'],
    shape:'rect', spMin:100, spMax:340, vy:-140, g:700, lifeMin:0.8, lifeMax:1.5, szMin:3, szMax:7 });
  AudioFX.brassHit(0, [146.83, 220, 293.66], 0.35, 0.2, { sub:73.42, subVol:0.1 });   // broadcast bumper
  AudioFX.swell(0.16);
}

/* Floating score text must never hide under the scoreboard or the announcement card.
   These are the boxes it has to step around, in canvas units; looks only, re-read twice a second. */
let bannerUntil = 0, bannerBottom = 0, hudBoxes = [], hudBoxesAt = -1e9;
function hudRects(){
  const now = performance.now();
  if(now - hudBoxesAt < 500) return hudBoxes;
  hudBoxesAt = now; hudBoxes = []; bannerBottom = 0;
  try{
    const sr = stage.getBoundingClientRect();
    if(!(sr.width > 0)) return hudBoxes;
    const add = (r, pad) => { if(r && r.width > 0) hudBoxes.push([(r.left - sr.left)/sr.width*W - pad, (r.right - sr.left)/sr.width*W + pad, (r.top - sr.top)/sr.height*(H + SKYPAD) - SKYPAD - pad, (r.bottom - sr.top)/sr.height*(H + SKYPAD) - SKYPAD + pad]); };
    for(const sel of ['.scoreCell', '.clockCell', '#goalCell', '#trayBtn']){ const e = document.querySelector(sel); if(e) add(e.getBoundingClientRect(), 4); }
    for(const t of $('toasts').children) add(t.getBoundingClientRect(), 4);
    if(now < bannerUntil) for(const id of ['qTop', 'qTitle', 'qSub', 'qNote']){
      const e = $(id); if(!e || !e.firstChild) continue;
      const rg = document.createRange(); rg.selectNodeContents(e); const br = rg.getBoundingClientRect(); add(br, 10);
      if(br.width > 0) bannerBottom = Math.max(bannerBottom, (br.bottom - sr.top)/sr.height*(H + SKYPAD) - SKYPAD);
    }
    // the rival's face on the card is part of the card too
    if(now < bannerUntil && $('qBanner').classList.contains('vs')) add($('qFace').getBoundingClientRect(), 6);
  }catch(e){}
  return hudBoxes;
}
/* a beaten rival gets the announcement card to itself: face, last word, prize */
function rivalCard(rv){
  setFace($('qFace'), rv);
  showBanner(rv.name + ' BEATEN!', prizeCourt(rv) ? 'new court won: ' + COURTS[rv.court].name : rv.kit ? 'you won the ' + KITS[rv.kit].name + ' outfit' : '+' + RIVAL_BONUS + ' coins',
    '“' + rv.lose + '”', true);
  levelHold = Math.max(levelHold, 1.6);   // the clock waits while the card is up (rivals are classic-only; the daily never gets here)
}
function showBanner(title, sub, top, vs, note){
  bannerUntil = performance.now() + 2300; hudBoxesAt = -1e9;
  // a badge that is on screen steps aside for the card and comes back after it
  const live = [...$('toasts').children].filter(t => !t.classList.contains('out'));
  for(const t of live.reverse()){
    toastQ.unshift([t.firstChild ? t.firstChild.textContent : '', t.children[1] ? t.children[1].textContent : '']);
    t.remove();
  }
  if(toastQ.length && !toastPump) toastPump = setTimeout(pumpToasts, 2380);
  const el = $('qBanner');
  el.classList.toggle('vs', !!vs);
  $('qTop').textContent = top || '';
  $('qTitle').textContent = title;
  $('qSub').textContent = sub;
  $('qNote').textContent = note || '';
  el.classList.remove('show');
  void el.offsetWidth;          // restart the CSS animation
  el.classList.add('show');
}

function onBuzzer(){
  if(hornDone) return;
  hornDone = true;
  AudioFX.buzzer();
  if(ball && !ball.held){
    bbAttempt = true;
    slowmoTarget = 0.38;
    bbCinema = true;                 // letterbox + cold tint
    AudioFX.muffle(true);            // the whole world goes underwater
    AudioFX.crowdVox('gasp');
    AudioFX.crowdBase(0.005);        // the crowd holds its breath
    popup('LAST SHOT…', W/2, H*0.315, '#ffe9d6', 26);
  } else {
    endGame();
  }
}

/* ── physics ───────────────────────────────────────────── */
function stepBallPhysics(b, dt, isLive){
  const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy)*dt/6));
  const sdt = dt/steps;
  const tg = b.tgt || hoop;
  const hx = tg.x, hy = tg.ry;
  const bx = hx + RIM_R + 7;            // backboard front face
  const doubleRim = modOn('DOUBLE_RIM');
  const lip = (doubleRim ? 4.6 : 3.5) - (isLive && streak >= 3 ? 0.8 : 0)
            + (isLive && b.nearMiss ? 1.3 : 0);  // near-band misses catch iron, not air
  const rest = doubleRim ? 1.78 : 1.55, damp = doubleRim ? 0.97 : 0.92;
  for(let i=0;i<steps;i++){
    const px = b.x, py = b.y;
    b.vy += GRAV*sdt;
    b.vx += (b.wax || 0)*sdt;           // rooftop wind
    b.x += b.vx*sdt;
    b.y += b.vy*sdt;

    if(isLive && !b.scored){
      if(!b.snapped){
      // backboard
      if(b.vx>0 && px+BALL_R<=bx && b.x+BALL_R>bx && b.y>hy-88 && b.y<hy+16){
        b.x = bx-BALL_R; b.vx *= -0.55; b.touched = true; b.board = true;
        b.squashT = 0.12;
        AudioFX.boardThud(clamp(Math.abs(b.vx)/500, 0.2, 1)); shake(2);
        spawnParts(5, bx, b.y, { colors:['#ffe9d6','#ffb000'], spMin:30, spMax:120, g:500, lifeMin:0.2, lifeMax:0.4, szMin:1, szMax:3 });
      } else if(b.vx<0 && px-BALL_R>=bx+9 && b.x-BALL_R<bx+9 && b.y>hy-88 && b.y<hy+16){
        b.x = bx+9+BALL_R; b.vx *= -0.55; b.touched = true; b.board = true;
        b.squashT = 0.12;
        AudioFX.boardThud(clamp(Math.abs(b.vx)/500, 0.2, 1));
      }
      // rim lips
      for(const rpx of [hx-RIM_R, hx+RIM_R]){
        const dx = b.x-rpx, dy = b.y-hy, d2 = dx*dx+dy*dy, rr = BALL_R+lip;
        if(d2 < rr*rr && d2 > 0.0001){
          const d = Math.sqrt(d2), nx = dx/d, ny = dy/d;
          b.x = rpx + nx*rr; b.y = hy + ny*rr;
          const vn = b.vx*nx + b.vy*ny;
          if(vn < 0){
            b.vx -= rest*vn*nx; b.vy -= rest*vn*ny;
            b.vx *= damp; b.vy *= damp;
            b.touched = true;
            b.squashT = 0.12;
            tg.recV = (tg.recV || 0) + 50;
            AudioFX.clank(); shake(b.nearMiss ? 5 : 2.5);
            if(b.nearMiss) rattleT = 0.32;   // slow-mo beat on the agonizing rattle
            spawnParts(b.nearMiss ? 9 : 4, rpx, hy, { colors:['#ffe9d6'], spMin:20, spMax:110, g:500, lifeMin:0.15, lifeMax:0.35, szMin:1, szMax:2.5 });
          }
        }
      }
      }
      // score plane
      if(b.vy>0 && py <= hy && b.y > hy){
        const t = (hy-py)/(b.y-py);
        const xc = px + (b.x-px)*t;
        if(xc > hx-RIM_R+3 && xc < hx+RIM_R-3){
          b.scored = true;
          return 'made';
        }
      }
    }
    // floor
    if(b.y + BALL_R >= FLOOR){
      if(isLive && !b.scored) return 'miss';
      b.y = FLOOR-BALL_R;
      if(Math.abs(b.vy) > 60){
        b.vy = -Math.abs(b.vy)*0.55; b.vx *= 0.75; b.bounces++;
        b.squashT = 0.12;
        AudioFX.bounce(clamp(Math.abs(b.vy)/900, 0.05, 1));
      } else { b.vy = 0; b.vx *= 0.92; }
    }
  }
  if(isLive && (b.x > W+60 || b.x < -60 || b.air > 6)) return 'miss';
  return null;
}

/* ── update ────────────────────────────────────────────── */
function tickGame(dt){
  if(freezeT > 0){
    freezeT -= dt;
    if(freezeT <= 0 && bbExplode){
      // the freeze breaks: muffle snaps open in 60ms — that IS the explosion
      bbExplode = false;
      bbCinema = false;
      bbHeroT = 0;
      AudioFX.muffle(false, true);
      if(AudioFX.ctx && !AudioFX.muted) AudioFX.master.gain.setTargetAtTime(0.8, AudioFX.ctx.currentTime, 0.03);
      AudioFX.crowdBase(0.045);
      AudioFX.crowdVox('bigroar');
      AudioFX.clapLayer(0, 1.2);
      AudioFX.stinger(10);
      if(AudioFX.ctx && !AudioFX.muted) AudioFX.crashAt(AudioFX.ctx.currentTime, 1.2, 0.08);
      spawnParts(60, bbZoom.x, bbZoom.y, { colors:['#ffb000','#ff2e63','#2de2e6','#ffe9d6','#ff8c42'],
        shape:'rect', spMin:100, spMax:380, vy:-180, g:740, lifeMin:0.9, lifeMax:1.8, szMin:3, szMax:7 });
      ring(bbZoom.x, bbZoom.y, '#ffd23f');
      ring(bbZoom.x, bbZoom.y, '#2de2e6');
      ring(bbZoom.x, bbZoom.y, '#ffffff');
      shake(14);
    }
    return;
  }
  if(rattleT > 0) rattleT -= dt;
  bbCinemaAmt += ((bbCinema ? 1 : 0) - bbCinemaAmt) * Math.min(1, dt*6);
  if(sirenT > 0){ sirenT -= dt; if(sirenT <= 0) stage.classList.remove('siren'); }
  if(state === 'over') replayT += dt;
  // ambient drift: clouds + occasional flyer
  if(ambient){
    for(const c of ambient.clouds){
      c.x += c.spd*dt;
      if(c.x > W + 140) c.x = -140;
    }
    if(ambient.flyer){
      const fl = ambient.flyer;
      fl.x += fl.vx*dt; fl.t += dt;
      if(fl.x > W + 40) ambient.flyer = null;
    } else {
      ambient.nextFlyer -= dt;
      if(ambient.nextFlyer <= 0){
        ambient.flyer = { x: -30, y: H*0.1 + Math.random()*H*0.22, vx: 35 + Math.random()*20, t: 0 };
        ambient.nextFlyer = 25 + Math.random()*25;
      }
    }
  }
  const effSlow = rattleT > 0 ? Math.min(slowmoTarget, 0.55) : slowmoTarget;
  timeScale += (effSlow - timeScale)*Math.min(1, dt*8);
  const gdt = dt*timeScale;
  netT += gdt*16;
  netSway *= Math.max(0, 1 - 3*gdt);
  netSnapAmt *= Math.max(0, 1 - 6*gdt);
  if(jumpT > 0) jumpT -= gdt;
  if(shakeT > 0) shakeT -= dt;
  if(ball && ball.squashT > 0) ball.squashT -= gdt;
  // rim recoil springs (draw-only — physics reads tg.ry untouched)
  for(const hp of [hoop, hoop2]){
    if(!hp) continue;
    hp.recV = (hp.recV || 0) + (-(hp.rec || 0)*180 - (hp.recV || 0)*12)*gdt;
    hp.rec = (hp.rec || 0) + hp.recV*gdt;
  }
  // rarity ambience: sky tint breathes toward the tier target
  skyTintA += ([0, 0, 0.12, 0.20, 0.20][fxTier()] - skyTintA) * Math.min(1, gdt*2);
  if(flashT > 0) flashT -= dt;
  if(fxTier() >= 3 && state === 'play'){
    emberAcc += gdt;
    if(emberAcc >= 0.25){
      emberAcc = 0;   // drifting embers, bottom-right only (the meter owns the left strip)
      particles.push({ x: rand(W*0.55, W*0.97), y: H+6, vx: rand(-12,12), vy: -rand(30,60), g: -20,
        life: 0, max: rand(1.2, 2.2), size: rand(2,4), color: Math.random() < 0.5 ? '#ffd23f' : '#ff8c42',
        shape:'circle', rot:0, vr:0 });
    }
  } else emberAcc = 0;
  // queued skyline fireworks (GOD MODE makes, new-PB shows)
  for(let i=fireworks.length-1; i>=0; i--){
    fireworks[i].t -= gdt;
    if(fireworks[i].t <= 0){
      const fw = fireworks.splice(i,1)[0];
      spawnParts(26, fw.x, fw.y, { colors:['#ffd23f','#ff2e63','#2de2e6','#ffe9d6','#b78cff'],
        shape:'rect', spMin:60, spMax:240, g:300, lifeMin:0.6, lifeMax:1.2, szMin:2, szMax:5 });
      ring(fw.x, fw.y, '#ffe9d6');
      if(flashT <= 0){ flashT = 0.05; flashDur = 0.05; flashPeak = 0.06; }
      AudioFX.beep(1200 + Math.random()*600, 0.1, 'sine', 0.04, -800);
    }
  }

  // MIDNIGHT: the hoop glides up and down while the ball is in hand, and holds still once the ball is in the air
  if(house && house.sway && state === 'play' && ball && ball.held && !hoop2){
    swayT += gdt;
    const lo = L.hoopY[0], hi = L.hoopY[1], amp = Math.min(house.sway*(hi - lo), 48);
    const mid = clamp(hoop.baseY === undefined ? hoop.try : hoop.baseY, lo + amp, hi - amp);
    let top = mid - amp, bot = mid + amp;
    // a steep shot switches to a different arc (see shotAngle), and the band would jump as the hoop crossed that height:
    // keep the whole trip on one side of it
    const flip = LY + 4 - 1.2*Math.max(60, hoop.tx - LX);
    if(flip > top && flip < bot){ if(flip - top > bot - flip) bot = flip - 3; else top = flip + 3; }
    hoop.try = (top + bot)/2 + (bot - top)/2*Math.sin(swayT*2.1);
  }
  // hoop tween
  hoop.x  += (hoop.tx - hoop.x)*Math.min(1, gdt*9);
  hoop.ry += (hoop.try - hoop.ry)*Math.min(1, gdt*9);
  if(hoop2) hoop2.alpha = Math.min(1, (hoop2.alpha || 0) + gdt*5);
  for(let i=fadingHoops.length-1; i>=0; i--){
    fadingHoops[i].alpha -= gdt*2.5;
    if(fadingHoops[i].alpha <= 0) fadingHoops.splice(i,1);
  }

  if(state === 'play'){
    if(tut && tut.noteT > 0) tut.noteT -= dt;
    if(clock > 0 && !tut){
      const before = clock;
      if(mode === 'duel') clock = Duel.clockLeft();          // both players' clocks follow the same real seconds
      else if(levelHold > 0) levelHold -= gdt;
      else clock = Math.max(0, clock - gdt);
      if(clock <= 5.2 && clock > 0 && Math.ceil(clock) !== Math.ceil(before)) AudioFX.tick();
      if(before > 0 && clock === 0) onBuzzer();
    }
    if(duelEndT > 0){ duelEndT -= dt; if(duelEndT <= 0){ endGame(); return; } }
    stage.classList.toggle('urgent', clock > 0 && clock <= 5);
    // OLD GYM: the shot clock runs while the ball is in hand; when it runs out the ball goes up at whatever power is on the meter
    if(house && house.shotClock && ball && ball.held && clock > 0 && levelHold <= 0 && !bbAttempt){
      shotT -= gdt;
      if(shotT <= 0){
        popup('SHOT CLOCK!', W/2, H*0.3, '#ff5d5d', 26);
        if(AudioFX.ctx && !AudioFX.muted) AudioFX.beep(196, 0.22, 'square', 0.05);
        if(!charging) chargeP = 0;   // nobody was aiming: the ball is simply thrown away
        shoot();
      }
    }

    if(charging && ball.held){
      // warm-up: the meter climbs gently and all but stops inside the band
      chargeT += gdt * (tut ? (Math.abs(chargeP - perfectP(hoop)) <= bandTol() ? 0.28 : 0.6) : 1);
      chargeP = pingpong(chargeT/chargeDur());
      AudioFX.chargeUpdate(chargeP);
    }

    if(ball && !ball.held){
      ball.air += gdt;
      ball.rot += (ball.vx/BALL_R)*gdt*0.55;
      // fixed-interval emission so trail length and flame density
      // look the same at any refresh rate
      ball.emitAcc += gdt;
      while(ball.emitAcc >= 1/60){
        ball.emitAcc -= 1/60;
        if(ball.rec && ball.rec.length < 900) ball.rec.push(ball.x, ball.y, ball.rot);
        ball.trail.push({x:ball.x, y:ball.y});
        if(ball.trail.length > 14) ball.trail.shift();
        if(streak >= 3){
          particles.push({ x:ball.x+rand(-5,5), y:ball.y+rand(-5,5),
            vx:rand(-20,20), vy:rand(-90,-30), g:-150, life:0, max:rand(0.25,0.5),
            size:rand(3,7), color:['#ffd23f','#ff8c42','#ff2e63'][(Math.random()*3)|0],
            shape:'circle', rot:0, vr:0 });
        }
      }
      const b = ball;
      const result = stepBallPhysics(b, gdt, true);
      if(result){
        deadBalls.push(b);
        if(deadBalls.length > 4) deadBalls.shift();
        resolveShot(result==='made', result==='made' && !b.touched,
                    result==='made' && b.board, b.tgt, b);
      }
    }
  }

  // cosmetic balls
  for(let i=deadBalls.length-1; i>=0; i--){
    const b = deadBalls[i];
    b.rot += (b.vx/BALL_R)*gdt*0.55;
    b.deadT += gdt;
    if(b.squashT > 0) b.squashT -= gdt;
    // keep recording 0.5s of tail so the replay includes the net drop-through
    if(b.rec && b.deadT < 0.5 && b.rec.length < 960) b.rec.push(b.x, b.y, b.rot);
    stepBallPhysics(b, gdt, false);
    if(b.deadT > 1.6 || b.bounces > 4) b.alpha -= gdt*1.6;
    if(b.alpha <= 0 || b.x > W+80 || b.x < -80) deadBalls.splice(i,1);
  }

  // particles
  for(let i=particles.length-1; i>=0; i--){
    const p = particles[i];
    p.life += gdt;
    if(p.life >= p.max){ particles.splice(i,1); continue; }
    p.vy += p.g*gdt;
    p.x += p.vx*gdt; p.y += p.vy*gdt;
    p.rot += p.vr*gdt;
  }
  // popups
  for(let i=popups.length-1; i>=0; i--){
    const p = popups[i];
    p.t += dt;
    if(p.t >= p.life) popups.splice(i,1);
  }
}

