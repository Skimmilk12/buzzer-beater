/* ── meta: the reasons to play one more run ────────────────────────────
   rivals  — ten scores to beat, in order; beating some unlocks a court
   coins   — earned every run, spent on outfits
   locker  — balls (earned by badges) · outfits (bought) · courts (won)
   None of this touches gameplay randomness: daily runs stay deterministic. */

const RIVALS = [
  { id:'ray',    name:'ROOKIE RAY',    short:'RAY',      score:40,  col:'#7af0e4',
    look:{ skin:'#f3d3b0', skinShade:'#dcb48c', hair:'#e6b84a', style:'curls', band:'#1cc0ad' },
    say:'First day. Go easy on me?', lose:'Whoa. Teach me that.' },
  { id:'lefty',  name:'LEFTY',         short:'LEFTY',    score:90,  col:'#ff8a3c', court:'street',
    look:{ skin:'#a8623f', skinShade:'#8a4c30', hair:'#241338', style:'buzz', band:'#fff3df' },
    say:'The Cage is my house.', lose:'Fine. The Cage is yours.' },
  { id:'doc',    name:'DOC',           short:'DOC',      score:150,  col:'#b78cff',
    look:{ skin:'#6b3f2a', skinShade:'#553020', hair:'#d9d6e8', style:'afro', band:'#ffc93c' },
    say:'I have seen a thousand jumpers.', lose:'Never seen one like that.' },
  { id:'splash', name:'SPLASH',        short:'SPLASH',   score:210, col:'#27b7e6', court:'beach',
    look:{ skin:'#e8b98a', skinShade:'#cf9a6c', hair:'#1f8fd6', style:'pony', band:'#fff3df' },
    say:'Nothing but net, every time.', lose:'Okay, you are wetter than me.' },
  { id:'tuna',   name:'BIG TUNA',      short:'TUNA',     score:280, col:'#ff5d5d',
    look:{ skin:'#c98a5c', skinShade:'#ad7046', hair:'#241338', style:'flat', band:'#1d1233' },
    say:'Small fish do not scare me.', lose:'That is a big fish story.' },
  { id:'ice',    name:'ICE',           short:'ICE',      score:350, col:'#bfe8ff', court:'gym',
    look:{ skin:'#f3d3b0', skinShade:'#dcb48c', hair:'#eaf8ff', style:'buzz', band:'#27b7e6' },
    say:'I never sweat.', lose:'...is it warm in here?' },
  { id:'prof',   name:'THE PROFESSOR', short:'PROF',     score:450, col:'#ffc93c',
    look:{ skin:'#8a5433', skinShade:'#6f4028', hair:'#9a98ad', style:'curls', band:'#ff5d5d' },
    say:'Class is in session.', lose:'Top marks. Class dismissed.' },
  { id:'night',  name:'MIDNIGHT',      short:'MIDNIGHT', score:560, col:'#ff4fa3', court:'neon',
    look:{ skin:'#6b3f2a', skinShade:'#553020', hair:'#ff4fa3', style:'bun', band:'#2de2e6' },
    say:'I only play after dark.', lose:'You own the night now.' },
  { id:'mayor',  name:'THE MAYOR',     short:'MAYOR',    score:700, col:'#2faa72',
    look:{ skin:'#e8b98a', skinShade:'#cf9a6c', hair:'#3a2468', style:'flat', band:'#ffc93c' },
    say:'This whole city votes for me.', lose:'You have my vote.' },
  { id:'legend', name:'THE LEGEND',    short:'LEGEND',   score:900, col:'#ffe66d', kit:'champ',
    look:{ skin:'#a8623f', skinShade:'#8a4c30', hair:'#fff3df', style:'afro', band:'#ffe66d' },
    say:'Nobody has ever passed me.', lose:'Somebody finally did.' },
];
/* a rival's face, painted once with the same pen as the shooter */
const faceCache = {};
function rivalFace(r){
  if(faceCache[r.id]) return faceCache[r.id];
  if(typeof drawHead !== 'function') return '';
  const c = document.createElement('canvas'); c.width = c.height = 150;
  const keep = KIT;
  try{
    KIT = r.id === 'duel-me' ? Object.assign({}, KIT) : Object.assign({}, KIT, r.look, { acc: r.acc || null, pat:null });
    ctx.save(); ctx.setTransform(2.6, 0, 0, 2.6, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = r.col; ctx.fillRect(0, 0, 60, 60);
    drawHead(29, 35, 0, 0, false);
    ctx.restore();
    c.getContext('2d').drawImage(cv, 0, 0, 150, 150, 0, 0, 150, 150);
    faceCache[r.id] = c.toDataURL();
  }catch(e){ try{ ctx.restore(); }catch(_){} }
  KIT = keep;
  return faceCache[r.id] || '';
}
function setFace(el, r){
  if(!el) return;
  const url = r ? rivalFace(r) : '';
  el.style.background = url ? 'url(' + url + ') center/cover ' + r.col : (r ? r.col : '#ffe66d');
}
const RIVAL_BONUS = 40, MISSION_COINS = 15;

/* How rare a thing is. The ladder is meant to be long: the first few items take minutes, the rare ones an evening,
   the legendary ones many hours, and the mythic ones are there to be wanted more than owned. */
const RARITY = {
  common: { name:'COMMON',    col:'#b9b3cc', rank:0 },
  rare:   { name:'RARE',      col:'#4fb4ff', rank:1 },
  epic:   { name:'EPIC',      col:'#b57bff', rank:2 },
  legend: { name:'LEGENDARY', col:'#ffc93c', rank:3 },
  mythic: { name:'MYTHIC',    col:'#ff5fa8', rank:4 },
};
/* outfits: every colour the shooter wears except skin and hair, plus what the better ones add:
   acc = things worn (shades, cape, crown…), pat = what the jersey itself does. cost -1 = cannot be bought:
   it is won from a rival, or earned by a feat (see FEATS in locker.js). */
const KITS = {
  rookie:   { name:'ROOKIE',     r:'common', cost:0,   jersey:'#fff3df', trim:'#ff5d5d', shorts:'#ff5d5d', shoe:'#ffffff', sole:'#1cc0ad', band:'#1cc0ad', say:'the day-one threads' },
  city:     { name:'CITY BLUE',  r:'common', cost:60,  jersey:'#3d7bff', trim:'#ffc93c', shorts:'#1f47b8', shoe:'#ffffff', sole:'#ffc93c', band:'#ffc93c', say:'downtown colours' },
  sunset:   { name:'SUNSET',     r:'common', cost:60,  jersey:'#ff8a3c', trim:'#fff3df', shorts:'#7a2f9a', shoe:'#fff3df', sole:'#ff5d5d', band:'#fff3df', say:'golden hour, all day' },
  forest:   { name:'EVERGREEN',  r:'common', cost:150, jersey:'#2faa72', trim:'#fff3df', shorts:'#fff3df', shoe:'#2faa72', sole:'#fff3df', band:'#ffc93c', say:'fresh off the park court' },
  gum:      { name:'BUBBLEGUM',  r:'common', cost:150, jersey:'#ff7ab8', trim:'#ffffff', shorts:'#7af0e4', shoe:'#ffffff', sole:'#ff7ab8', band:'#ffffff', say:'sweet, with a pop' },
  blackout: { name:'BLACKOUT',   r:'rare', cost:500,  jersey:'#3a3358', trim:'#ffc93c', shorts:'#3a3358', shoe:'#ffc93c', sole:'#ffffff', band:'#ffc93c', acc:['shades'], say:'comes with the shades' },
  pin:      { name:'PINSTRIPE',  r:'rare', cost:700,  jersey:'#fff3df', trim:'#27306b', shorts:'#fff3df', shoe:'#27306b', sole:'#ffffff', band:'#27306b', pat:'pin', patCol:'#27306b', acc:['cap'], cap:'#27306b', say:'old-school stripes and a cap' },
  royal:    { name:'ROYALTY',    r:'rare', cost:900,  jersey:'#7a3fd6', trim:'#ffc93c', shorts:'#ffc93c', shoe:'#ffffff', sole:'#7a3fd6', band:'#ffc93c', say:'purple and gold' },
  ice:      { name:'ICE COLD',   r:'rare', cost:1400, jersey:'#eaf8ff', trim:'#27b7e6', shorts:'#27b7e6', shoe:'#eaf8ff', sole:'#27b7e6', band:'#eaf8ff', acc:['phones'], phones:'#27b7e6', say:'headphones on, world off' },
  ninja:    { name:'SHADOW',     r:'epic', cost:2500, jersey:'#2a2440', trim:'#ff3b5c', shorts:'#2a2440', shoe:'#2a2440', sole:'#ff3b5c', band:'#ff3b5c', acc:['mask'], say:'masked. nobody sees the shot coming' },
  dj:       { name:'HEADLINER',  r:'epic', cost:3200, jersey:'#241650', trim:'#2de2e6', shorts:'#ff4fa3', shoe:'#2de2e6', sole:'#ff4fa3', band:'#ff4fa3', acc:['phones','shades'], phones:'#2de2e6', say:'neon, shades and the big headphones' },
  hero:     { name:'CAPED',      r:'epic', cost:4200, jersey:'#12b8a6', trim:'#ffe66d', shorts:'#241650', shoe:'#ffe66d', sole:'#12b8a6', band:'#241650', acc:['cape','mask'], cape:'#ff5d5d', say:'a cape that flies when you do' },
  astro:    { name:'MOONWALKER', r:'legend', cost:12000, jersey:'#f2f4fa', trim:'#ff8a3c', shorts:'#f2f4fa', shoe:'#d9deea', sole:'#ff8a3c', band:'#ff8a3c', acc:['helmet'], say:'a glass helmet, for very deep threes' },
  gold:     { name:'GOLD RUSH',  r:'legend', cost:16000, jersey:'#ffc93c', trim:'#fff3df', shorts:'#e0a015', shoe:'#ffc93c', sole:'#fff3df', band:'#fff3df', pat:'shine', acc:['shades'], say:'solid gold that never stops gleaming' },
  angel:    { name:'HALO',       r:'legend', cost:20000, jersey:'#ffffff', trim:'#ffe08a', shorts:'#fff3df', shoe:'#ffffff', sole:'#ffe08a', band:'#ffe08a', acc:['wings','halo'], say:'wings and a halo. heaven sent' },
  champ:    { name:'CHAMPION',   r:'legend', cost:-1, rival:'legend', jersey:'#fff8e6', trim:'#ffc93c', shorts:'#ffc93c', shoe:'#ffc93c', sole:'#ffffff', band:'#ffc93c', acc:['cape','crown'], cape:'#d63a4a', say:'the crown, taken from THE LEGEND' },
  flame:    { name:'ON FIRE',    r:'mythic', cost:-1, feat:'bb250', jersey:'#ff5a1f', trim:'#ffe08a', shorts:'#8f0f33', shoe:'#ffe08a', sole:'#ff2e63', band:'#ffe08a', pat:'shine', acc:['aura'], say:'you are literally on fire' },
  cosmic:   { name:'COSMIC',     r:'mythic', cost:-1, feat:'days100', jersey:'#2a1060', trim:'#b78cff', shorts:'#120a3a', shoe:'#b78cff', sole:'#2de2e6', band:'#2de2e6', pat:'galaxy', acc:['orbit'], say:'a jersey cut from the night sky' },
};
/* players: who is taking the shot — all free, pick the one that feels like you */
const LOOKS = {
  ace:   { name:'ACE',   skin:'#a8623f', skinShade:'#8a4c30', hair:'#241338', style:'flat' },
  nova:  { name:'NOVA',  skin:'#6b3f2a', skinShade:'#553020', hair:'#241338', style:'afro' },
  kiko:  { name:'KIKO',  skin:'#e8b98a', skinShade:'#cf9a6c', hair:'#2a1c3a', style:'bun' },
  jules: { name:'JULES', skin:'#f3d3b0', skinShade:'#dcb48c', hair:'#c2502e', style:'pony' },
  rio:   { name:'RIO',   skin:'#c98a5c', skinShade:'#ad7046', hair:'#5a3320', style:'curls' },
  dash:  { name:'DASH',  skin:'#8a5433', skinShade:'#6f4028', hair:'#e6b84a', style:'buzz' },
};
/* every ball that is not one of the badge balls: bought with coins, or (cost -1) earned by a feat.
   pat = what is painted on it, tfx = what it leaves in the air, glow = the light it gives off */
const SHOP_BALLS = {
  mint:   { name:'FRESH',      r:'common', cost:80,   c:['#d4fff7','#7af0e4','#2fae9c'], seam:'rgba(10,60,60,0.75)',    trail:'#7af0e4', say:'minty' },
  gum:    { name:'BUBBLE',     r:'common', cost:80,   c:['#ffd6ea','#ff7ab8','#c23f80'], seam:'rgba(90,10,50,0.75)',    trail:'#ff7ab8', say:'pink all over' },
  beach:  { name:'BEACH BALL', r:'rare',   cost:500,  c:['#ffffff','#fff3df','#d9d3e8'], seam:'rgba(29,18,51,0.5)',     trail:'#ffd23f', pat:'wedges', w:['#ff5d5d','#ffd23f','#27b7e6'], say:'six panels of summer' },
  melon:  { name:'MELON',      r:'rare',   cost:600,  c:['#a8ee8c','#4fbf55','#1f8a3a'], seam:'rgba(20,80,30,0.8)',     trail:'#ff5d7a', pat:'melon', say:'ripe' },
  lava:   { name:'MAGMA',      r:'rare',   cost:800,  c:['#6a2418','#3a0d0a','#1c0504'], seam:'rgba(255,220,120,0.75)', trail:'#ff5a1f', pat:'cracks', tfx:'embers', say:'cracked rock, glowing from inside' },
  void:   { name:'VOID',       r:'rare',   cost:1000, c:['#6a5acd','#241650','#05030f'], seam:'rgba(45,226,230,0.85)',  trail:'#2de2e6', glow:'void', say:'it hums' },
  disco:  { name:'DISCO',      r:'epic',   cost:2500, c:['#f4f6ff','#b9c0d8','#6a708c'], seam:'rgba(0,0,0,0)',          trail:'#ffffff', pat:'disco', tfx:'sparkle', say:'a mirror ball that scatters light' },
  moon:   { name:'FULL MOON',  r:'epic',   cost:3200, c:['#fbf8ea','#d5cfbb','#8d8a80'], seam:'rgba(0,0,0,0)',          trail:'#fff3df', pat:'craters', tfx:'stars', glow:'moon', say:'leaves a trail of stars' },
  eye:    { name:'EYEBALL',    r:'epic',   cost:4000, c:['#ffffff','#f6f0f2','#cbbfc6'], seam:'rgba(0,0,0,0)',          trail:'#ff5d5d', pat:'eye', say:'it watches the hoop for you' },
  pixel:  { name:'8-BIT',      r:'epic',   cost:5000, c:['#ffb066','#ed6a1f','#c44d10'], seam:'rgba(0,0,0,0)',          trail:'#ff9d52', pat:'pixel', tfx:'blocks', say:'from an older, blockier game' },
  solid:  { name:'SOLID GOLD', r:'legend', cost:10000, c:['#fff6c2','#ffc93c','#b87400'], seam:'rgba(120,76,0,0.7)',    trail:'#ffd23f', pat:'shine', tfx:'coins', glow:'gold', say:'24 carat. it sheds gold in the air' },
  comet:  { name:'COMET',      r:'legend', cost:14000, c:['#ffffff','#a9e8ff','#2a8fd6'], seam:'rgba(255,255,255,0.75)', trail:'#9fd0ff', pat:'ice', tfx:'fire', fc:'ice', glow:'ice', say:'burns cold, with a blue tail' },
  thunder:{ name:'THUNDER',    r:'legend', cost:18000, c:['#565c9c','#1f2350','#0a0c26'], seam:'rgba(0,0,0,0)',         trail:'#ffe66d', pat:'bolt', tfx:'bolt', glow:'bolt', say:'a storm in a ball. lightning follows it' },
  saturn: { name:'SATURN',     r:'legend', cost:-1, feat:'makes5k',  c:['#ffe7b0','#e8b86a','#a87830'], seam:'rgba(0,0,0,0)', trail:'#ffe7b0', pat:'bands', ring:true, tfx:'stars', say:'a ringed planet, in your hands' },
  sun:    { name:'SUPERNOVA',  r:'mythic', cost:-1, feat:'score1500', c:['#ffffff','#ffe66d','#ff9a1f'], seam:'rgba(0,0,0,0)', trail:'#ffb000', pat:'sun', tfx:'fire', fc:'sun', glow:'sun', say:'a star. do not stare at it' },
  hole:   { name:'BLACK HOLE', r:'mythic', cost:-1, feat:'makes25k', c:['#000000','#000000','#000000'], seam:'rgba(0,0,0,0)', trail:'#b78cff', pat:'hole', ring:true, tfx:'warp', glow:'void', say:'light cannot escape it. neither can the net' },
  one:    { name:'THE ONE',    r:'mythic', cost:-1, feat:'all',      c:['#ffffff','#f0fbff','#bfe8ff'], seam:'rgba(0,0,0,0)', trail:'PRISM', pat:'one', tfx:'rainbow', glow:'white', say:'for the player who has everything' },
};
Object.assign(SKINS, SHOP_BALLS);
/* the badge balls get a rarity too, and a little more to look at */
{
  const R = { default:'common', inferno:'common', gold:'common', splash:'rare', galaxy:'rare', eight:'rare', prism:'epic' };
  for(const id in R) if(SKINS[id]) SKINS[id].r = R[id];
  SKINS.galaxy.pat = 'stars'; SKINS.eight.pat = 'eight'; SKINS.prism.pat = 'prism'; SKINS.prism.tfx = 'sparkle';
  const SAY = { default:'the day-one ball', inferno:'runs hot', gold:'money in the bank', splash:'nothing but net', galaxy:'full of stars',
    eight:'call your shot', prism:'every colour at once, always turning' };
  for(const id in SAY) if(SKINS[id]) SKINS[id].say = SAY[id];
}

let coins = 0, kit = 'rookie', ownedKits = new Set(['rookie']), lastPlayDay = '';
let look = 'ace', ownedBalls = new Set();
// each value loads on its own: one damaged entry must not wipe the others on the next save
const loadKey = (k, f) => { try{ const v = localStorage.getItem(k); if(v !== null) f(v); }catch(e){} };
const strList = v => { const a = JSON.parse(v); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; };
loadKey('bbCoins', v => { coins = Math.max(0, parseInt(v) || 0); });
loadKey('bbKits', v => { ownedKits = new Set(strList(v)); });
ownedKits.add('rookie');
loadKey('bbKit', v => { kit = v; });
loadKey('bbLastDay', v => { lastPlayDay = v; });
loadKey('bbLook', v => { look = v; });
loadKey('bbBalls', v => { ownedBalls = new Set(strList(v)); });
// core-b only knows badge balls, so it will have reset a bought one: put it back
loadKey('bbSkin', sv => { if(SHOP_BALLS[sv] && ownedBalls.has(sv)) skin = sv; });
// prizes follow the best score, so an imported or older save can never be locked out of one
for(const r of RIVALS) if(r.kit && best >= r.score) ownedKits.add(r.kit);
/* Courts already won stay won. They used to be worked out from the best score alone, so when the rival scores
   were raised a save could lose a court it had earned. A save from before this list existed gets the courts
   its best score had won under the scores of that time. */
let ownedCourts = new Set(), courtsKnown = false;
loadKey('bbCourts', v => { ownedCourts = new Set(strList(v).filter(id => COURTS[id])); courtsKnown = true; });
if(!courtsKnown){
  const WAS = { street: 50, beach: 120, gym: 230, neon: 380 };
  for(const id in WAS) if(best >= WAS[id]) ownedCourts.add(id);
}
// like outfits, a court the best score has won is written down, so a later change of scores cannot take it back
for(const r of RIVALS) if(r.court && best >= r.score) ownedCourts.add(r.court);
try{ localStorage.setItem('bbCourts', JSON.stringify([...ownedCourts])); }catch(e){}
if(!LOOKS[look]) look = 'ace';
if(!KITS[kit] || !ownedKits.has(kit)) kit = 'rookie';
let KIT = Object.assign({}, LOOKS[look], KITS[kit]);

function rivalsBeaten(b){ b = b === undefined ? best : b; let n = 0; for(const r of RIVALS) if(b >= r.score) n++; return n; }
function nextRival(b){ b = b === undefined ? best : b; return RIVALS.find(r => r.score > b) || null; }
function courtRival(id){ return RIVALS.find(r => r.court === id) || null; }
/* the court a rival still has to give: none if the player already owns it (an older save can) */
function prizeCourt(r){ return r && r.court && !ownedCourts.has(r.court) ? r.court : null; }
function courtUnlocked(id){ const r = courtRival(id); return !r || ownedCourts.has(id) || best >= r.score; }
function kitOwned(id){ return ownedKits.has(id); }
// a save from another device may name a court this best score has not won
if(!courtUnlocked(court)){ court = 'rooftop'; paintBackdrop(); }

function saveMeta(){
  try{
    localStorage.setItem('bbCoins', String(coins));
    localStorage.setItem('bbKits', JSON.stringify([...ownedKits]));
    localStorage.setItem('bbKit', kit);
    localStorage.setItem('bbCourt', court);
    localStorage.setItem('bbCourts', JSON.stringify([...ownedCourts]));
    localStorage.setItem('bbLook', look);
    localStorage.setItem('bbBalls', JSON.stringify([...ownedBalls]));
  }catch(e){}
}
function addCoins(n){
  coins += n;
  try{ localStorage.setItem('bbCoins', String(coins)); }catch(e){}
  renderWallet();
}
let walletShown = -1, walletAnim = 0;
function renderWallet(instant){
  const el = $('coinEl');
  if(!el) return;
  renderShopNudge();
  if(instant || walletShown < 0 || state === 'play'){ walletShown = coins; el.textContent = coins; return; }
  // count up so a payout is felt, not just read
  const from = walletShown, to = coins, t0 = performance.now(), my = ++walletAnim;
  const dur = Math.min(900, 260 + Math.abs(to - from)*14);
  $('wallet').classList.remove('pay'); void $('wallet').offsetWidth; $('wallet').classList.add('pay');
  const step = () => {
    if(my !== walletAnim) return;
    const k = Math.min(1, (performance.now() - t0)/dur);
    walletShown = Math.round(from + (to - from)*(1 - Math.pow(1 - k, 3)));
    el.textContent = walletShown;
    if(k < 1) setTimeout(step, 33);
  };
  step();
}
function setKit(id){
  if(!KITS[id] || !ownedKits.has(id)) return;
  kit = id; KIT = Object.assign({}, LOOKS[look], KITS[id]); saveMeta();
}
function setLook(id){
  if(!LOOKS[id]) return;
  look = id; KIT = Object.assign({}, LOOKS[id], KITS[kit]); saveMeta();
}
function setCourt(id){
  if(!COURTS[id] || !courtUnlocked(id) || id === court) return;
  court = id; saveMeta(); paintBackdrop(); renderCourtLine();
}

/* the target shown in the HUD pill mid-run: the next score worth passing */
let runStartBest = 0;
function chaseTarget(){
  if(mode === 'duel' && Duel.foeRival) return { label:Duel.foeRival.short, title:'VS ' + Duel.foeRival.short, score:Duel.foeScore, rival:Duel.foeRival, duel:true };
  // title/solo drive the goal box in the HUD: what you are trying to pass, in plain words
  if(mode === 'daily'){
    if(bestDaily > 0 && score <= bestDaily) return { label:'TODAY', title:"BEAT TODAY'S BEST", score:bestDaily, rival:null };
    return { label:'TODAY', title: bestDaily > 0 ? 'NEW BEST TODAY' : 'DAILY SCORE', score:score, rival:null, solo:true };
  }
  // one goal at a time, and it is the same rival the banner and the sideline show
  const r = RIVALS.find(x => x.score > Math.max(score, runStartBest));
  if(r) return { label:r.short, title:'BEAT ' + r.short, score:r.score, rival:r };
  if(runStartBest > 0 && score <= runStartBest) return { label:'BEST', title:'BEAT YOUR BEST', score:runStartBest, rival:null };
  return { label:'BEST', title:'NEW BEST', score:Math.max(best, score), rival:null, solo:true };
}
/* called on every make: did this basket pass a rival for the first time? */
function rivalCrossed(prev, now){
  if(mode !== 'classic') return null;
  let hit = null;
  for(const r of RIVALS) if(r.score > runStartBest && prev < r.score && now >= r.score) hit = r;
  return hit;
}

/* end of run: pay out, settle the ladder, hand over anything won */
let lastPayout = null;
function settleRun(prevBest){
  const parts = [];
  let gain = runCoins;
  parts.push(['THIS GAME', gain]);
  const today = dailyKey();
  if(gain > 0 && lastPlayDay < today){     // '<' so a clock set backwards cannot pay the bonus twice
    parts.push(['FIRST GAME TODAY ×2', gain]);
    gain *= 2;
    lastPlayDay = today;
    try{ localStorage.setItem('bbLastDay', today); }catch(e){}
  }
  const beaten = mode === 'classic' ? RIVALS.filter(r => r.score > prevBest && score >= r.score) : [];
  let newCourt = null, newKit = null;
  for(const r of beaten){
    gain += RIVAL_BONUS; parts.push(['BEAT ' + r.name, RIVAL_BONUS]);
    if(r.court && !ownedCourts.has(r.court)){ ownedCourts.add(r.court); newCourt = r.court; }
    if(r.kit && !ownedKits.has(r.kit)){ ownedKits.add(r.kit); newKit = r.kit; }
  }
  // missions were paid as they were completed; list them so the total on screen matches the wallet
  if(missionCoinsRun > 0) parts.push(['MISSIONS', missionCoinsRun]);
  lastPayout = { gain: gain + missionCoinsRun, parts, beaten, newCourt, newKit };
  // step onto the new court straight away: the reward is felt on the very next run
  if(newCourt) court = newCourt;
  if(newCourt || newKit) queueUnlock(newCourt, newKit);
  if(gain > 0) addCoins(gain);
  saveMeta();
  try{ lifeAddRun(lastPayout.gain); }catch(e){}          // the lifetime tallies the rarest gear is earned by
  renderLadder(prevBest);
  return lastPayout;
}

/* game-over ladder strip: where this run landed between two rivals */
function renderLadder(prevBest){
  const box = $('ladderBox');
  if(!box) return;
  const p = lastPayout || { beaten:[], gain:0 };
  renderPayout(p);
  if(mode !== 'classic'){ box.style.display = 'none'; return; }
  box.style.display = '';
  const nx = nextRival(best);
  const lo = nx ? (RIVALS[RIVALS.indexOf(nx) - 1] || { score:0, short:'START' }) : RIVALS[RIVALS.length - 1];
  const msg = $('ladderMsg');
  msg.classList.toggle('win', p.beaten.length > 0);
  if(p.beaten.length){
    const last = p.beaten[p.beaten.length - 1];
    msg.textContent = (p.beaten.length > 1 ? 'YOU BEAT ' + p.beaten.length + ' RIVALS!' : 'YOU BEAT ' + last.name + '!') + (p.newCourt ? '  NEW COURT: ' + COURTS[p.newCourt].name : '');
  } else if(nx){
    const need = nx.score - score;
    msg.textContent = need <= 15 ? 'SO CLOSE — ' + need + ' MORE BEATS ' + nx.name : need + ' MORE TO BEAT ' + nx.name;
  } else msg.textContent = 'EVERY RIVAL BEATEN — YOU RUN THIS CITY';
  if(nx){
    $('ldrFrom').textContent = lo.score;
    $('ldrTo').textContent = nx.short + ' ' + nx.score;
    setFace($('ldrDot'), nx);
    const span = nx.score - lo.score;
    const at = v => Math.max(0, Math.min(1, (v - lo.score)/span))*100;
    $('ldrBest').style.width = at(best) + '%';
    const fill = $('ldrFill');
    fill.style.transition = 'none'; fill.style.width = '0%';
    void fill.offsetWidth;
    fill.style.transition = ''; fill.style.width = at(score) + '%';
    $('ldrPrize').textContent = prizeCourt(nx) ? 'WINS ' + COURTS[nx.court].name : nx.kit ? 'WINS ' + KITS[nx.kit].name : '+' + RIVAL_BONUS + ' COINS';
    $('ladderRow').style.display = '';
  } else $('ladderRow').style.display = 'none';
}

/* the coin line under the stats: shown after every run, classic or daily */
function renderPayout(p){
  $('coinGain').textContent = '+' + p.gain;
  const why = $('coinWhy');
  if(why){
    why.innerHTML = '';
    const parts = (p.parts || []).filter(x => x[1] > 0);
    if(parts.length > 1){
      for(const [k, v] of parts){
        const c = document.createElement('span');
        c.textContent = k + (k.indexOf('×2') >= 0 ? '' : ' +' + v);
        why.appendChild(c);
      }
    }
    const n = shopNudge();
    if(n){
      const c = document.createElement('span');
      if(n.can){
        c.className = 'buy'; c.textContent = 'YOU CAN BUY THE ' + n.item.name + ' ' + n.item.what + '  ▸';
        c.addEventListener('pointerdown', e => e.stopPropagation());
        c.addEventListener('click', e => { e.stopPropagation(); if(state === 'over') openShopAt(n.item); });
      } else {
        c.className = 'hint'; c.textContent = n.need + ' MORE COINS FOR THE ' + n.item.name + ' ' + n.item.what;
      }
      why.appendChild(c);
    } else if(parts.length <= 1){
      const c = document.createElement('span'); c.className = 'hint';
      c.textContent = 'PERFECT releases and swishes pay extra coins';
      why.appendChild(c);
    }
  }
}

/* title screen: who is next */
function renderRivalCard(){
  const card = $('rivalCard');
  if(!card) return;
  const nx = nextRival(best), n = rivalsBeaten(best);
  if(!nx){
    $('rvTag').textContent = 'ALL 10 RIVALS BEATEN';
    $('rvName').textContent = 'CITY CHAMPION';
    $('rvScore').textContent = best;
    $('rvPrize').textContent = 'your best';
    setFace($('rvDot'), null);
    $('rvSay').textContent = '';
  } else {
    $('rvTag').textContent = 'RIVAL ' + (n + 1) + ' OF ' + RIVALS.length + ' · SEE ALL ▸';
    $('rvName').textContent = nx.name;
    $('rvScore').textContent = nx.score;
    $('rvPrize').textContent = 'to beat · wins ' + (prizeCourt(nx) ? COURTS[nx.court].name : nx.kit ? KITS[nx.kit].name : RIVAL_BONUS + ' coins');
    setFace($('rvDot'), nx);
    $('rvSay').textContent = '“' + nx.say + '”';
  }
  const pips = $('rvPips');
  if(pips.children.length !== RIVALS.length){
    pips.innerHTML = '';
    for(let i=0;i<RIVALS.length;i++) pips.appendChild(document.createElement('i'));
  }
  for(let i=0;i<RIVALS.length;i++) pips.children[i].className = i < n ? 'on' : (i === n ? 'next' : '');
}

/* the locker itself (its screen, the gear art, the long-haul feats) lives in locker.js */

/* ── daily gift: a reason to open the game tomorrow ─ */
const GIFTS = [10, 15, 20, 25, 30, 40, 60];
let gift = { day:'', n:0 };
try{ gift = JSON.parse(localStorage.getItem('bbGift') || '{"day":"","n":0}'); }catch(e){}
if(!gift || typeof gift !== 'object' || typeof gift.day !== 'string' || !(gift.n >= 0)) gift = { day:'', n:0 };
gift.n = Math.floor(gift.n) || 0;
let giftShown = 0;                  // the day number printed on the open card
function giftDue(){
  const today = dailyKey();
  if(gift.day >= today) return 0;   // collected today, or the clock was set backwards
  return gift.day === dayKeyOffset(-1) ? (gift.n % GIFTS.length) + 1 : 1;
}
function maybeGift(){
  const n = giftDue(), ov = $('giftOverlay');
  if(!ov || !n || firstVisit || state !== 'title'){ if(ov) ov.classList.add('hidden'); return; }
  giftShown = n;
  $('giftDay').textContent = 'DAY ' + n;
  const row = $('giftRow');
  row.innerHTML = '';
  GIFTS.forEach((g, i) => {
    const d = document.createElement('div');
    d.className = 'giftDot' + (i + 1 < n ? ' got' : i + 1 === n ? ' now' : '');
    const c = document.createElement('i'); c.className = 'coin';
    const t = document.createElement('span'); t.textContent = g;
    d.appendChild(c); d.appendChild(t); row.appendChild(d);
  });
  $('giftBtn').textContent = 'COLLECT +' + GIFTS[n - 1];
  $('giftNext').textContent = n < GIFTS.length ? 'come back tomorrow for ' + GIFTS[n] : 'a full week — the streak starts over tomorrow';
  ov.classList.remove('hidden');
}
function collectGift(){
  // pay what the card promised, even if midnight passed while it was open
  if(!giftDue()) { $('giftOverlay').classList.add('hidden'); return; }
  const n = giftShown || giftDue();
  giftShown = 0;
  gift = { day: dailyKey(), n };
  try{ localStorage.setItem('bbGift', JSON.stringify(gift)); }catch(e){}
  $('giftOverlay').classList.add('hidden');
  addCoins(GIFTS[n - 1]);
  AudioFX.jingle(5, 6 + n);
  addToast('DAILY GIFT — DAY ' + n, '+' + GIFTS[n - 1] + ' coins');
}

/* a house rule is spelled out on the first three games on its court (looks only; counted in memory if storage is blocked) */
const houseSeen = {};
function houseRuleDue(){
  let n = houseSeen[court] || 0;
  try{ n = Math.max(n, parseInt(localStorage.getItem('bbRule_' + court) || '0', 10) || 0); }catch(e){}
  if(n >= 3) return false;
  houseSeen[court] = n + 1;
  try{ localStorage.setItem('bbRule_' + court, String(n + 1)); }catch(e){}
  return true;
}
/* the title screen names the court in play and its rule, once there is more than one court to choose from */
function renderCourtLine(){
  const el = $('courtLine'); if(!el) return;
  const owned = Object.keys(COURTS).filter(courtUnlocked).length;
  el.style.display = (firstVisit || owned < 2) ? 'none' : '';
  el.textContent = '';
  const add = (tag, txt) => { const n = document.createElement(tag); n.textContent = txt; el.appendChild(n); };
  add('small', 'COURT'); add('b', COURTS[court].name); add('em', courtRuleText(court)); add('u', 'CHANGE ▸');
}
/* run intro: name the rival once whenever the target changes */
let vsShownFor = '';
function vsIntro(){
  if(tut) return;
  if(mode === 'daily'){
    // say what the daily is, every time: it is the one mode a player cannot guess
    showBanner('DAILY CHALLENGE', bestDaily > 0 ? 'same hoops as before — beat your ' + bestDaily : 'everyone in the world gets the same hoops today', dailyLabel());
    return;
  }
  if(mode === 'duel' && Duel.foeRival){
    setFace($('qFace'), Duel.foeRival);
    showBanner('60 SECONDS', 'most points wins · you both get the same hoops', 'VS ' + Duel.foeRival.name, true, 'baskets add points, not time');
    return;
  }
  if(mode !== 'classic') return;
  const nx = nextRival(best);
  // a court with a house rule says so for its first few games; after that the tag under the level is enough
  const tellRule = house && houseRuleDue();
  if(!nx || vsShownFor === nx.id){
    if(tellRule){ showBanner(house.title, house.sub, COURTS[court].name + ' · HOUSE RULE'); levelHold = Math.max(levelHold, 2); }
    return;
  }
  vsShownFor = nx.id;
  setFace($('qFace'), nx);
  showBanner('BEAT ' + nx.name, 'score ' + nx.score + ' to win ' + (prizeCourt(nx) ? COURTS[nx.court].name : nx.kit ? 'the ' + KITS[nx.kit].name + ' outfit' : RIVAL_BONUS + ' coins'),
    '“' + nx.say + '”', true, tellRule ? 'house rule — ' + house.sub : '');
  if(house) levelHold = Math.max(levelHold, 2);   // on a rule court the clocks wait for the card
}

/* ── the reward moment: a new court or the champion outfit gets its own card ─ */
function modalOpen(){
  return ['saveOverlay','lockerOverlay','giftOverlay','unlockOverlay','howOverlay','rivalsOverlay','duelOverlay'].some(id => { const e = $(id); return !!e && !e.classList.contains('hidden'); });
}
function courtPicture(pic, id){
  const b = pic.getContext('2d'), P = (COURTS[id] || COURTS.rooftop).paint;
  const k = pic.width / W;
  const stars = bgStars;            // the painters set this for the live backdrop; a thumbnail must not change it
  b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, pic.width, pic.height);
  for(const f of [P ? P.sky : paintSky, P ? P.far : paintFarCity, P ? P.near : paintNearCity, P ? P.court : paintCourt]){
    b.save();
    b.setTransform(k, 0, 0, k, 0, pic.height - H*k);       // game-sized painting, floor at the bottom edge
    try{ f(b, false); }catch(e){}
    b.restore();
  }
  bgStars = stars;
}
let unlockTimer = 0;
function queueUnlock(newCourt, newKit){
  clearTimeout(unlockTimer);
  // wait for the score to finish counting, and skip the card if they are already playing again
  unlockTimer = setTimeout(() => {
    if(state !== 'over'){
      if(newCourt) addToast('NEW COURT — ' + COURTS[newCourt].name, 'you beat ' + courtRival(newCourt).name);
      if(newKit) addToast('NEW OUTFIT — ' + KITS[newKit].name, 'only legends wear it');
      return;
    }
    const pic = $('ulPic'), sw = $('ulSw');
    if(newCourt){
      $('ulHead').textContent = 'NEW COURT UNLOCKED';
      $('ulName').textContent = COURTS[newCourt].name;
      $('ulWhy').textContent = 'you beat ' + courtRival(newCourt).name + ' — it is yours';
      $('ulRule').textContent = COURT_RULES[newCourt] ? 'house rule — ' + courtRuleText(newCourt) : '';
      $('ulBtn').textContent = 'PLAY ON IT';
      pic.style.display = ''; sw.style.display = 'none';
      courtPicture(pic, newCourt);
    } else {
      $('ulHead').textContent = 'NEW OUTFIT UNLOCKED';
      $('ulName').textContent = KITS[newKit].name;
      $('ulWhy').textContent = 'you beat THE LEGEND — only champions wear it';
      $('ulRule').textContent = '';
      $('ulBtn').textContent = 'WEAR IT';
      pic.style.display = 'none'; sw.style.display = '';
      sw.style.background = swatchKit(KITS[newKit]);
    }
    $('unlockOverlay').dataset.kit = newCourt ? '' : newKit;
    $('unlockOverlay').classList.remove('hidden');
    AudioFX.jingle(5, 12);
  }, 1500);
}
function closeUnlock(go){
  const ov = $('unlockOverlay');
  if(ov.classList.contains('hidden')) return;
  ov.classList.add('hidden');
  if(ov.dataset.kit && go) setKit(ov.dataset.kit);
  if(go && state === 'over' && !Portal.adActive) startGame();
}

/* ── the whole ladder on one card: who is beaten, who is next, what each one gives ─ */
function openRivals(){
  const list = $('rvList'), nx = nextRival(best);
  list.innerHTML = '';
  $('rvLead').textContent = nx
    ? 'Beat a rival by reaching their score in one game. Your best so far: ' + best + '.'
    : 'Every rival beaten. Your best: ' + best + '.';
  for(const r of RIVALS){
    const row = document.createElement('div');
    const done = best >= r.score;
    row.className = 'rvRow' + (done ? ' done' : r === nx ? ' next' : '');
    const f = document.createElement('i'); setFace(f, r);
    const nm = document.createElement('b'); nm.textContent = r.name;
    const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = r.score;
    const pz = document.createElement('em');
    // a court shows as the prize if this rival gave it, or still can; an older save may already own it
    pz.textContent = (r.court && (best >= r.score || prizeCourt(r))) ? COURTS[r.court].name + ' court' : r.kit ? KITS[r.kit].name + ' outfit' : '+' + RIVAL_BONUS + ' coins';
    if(r.court || r.kit) pz.className = 'big';
    const stt = document.createElement('u'); stt.textContent = done ? '✓' : r === nx ? 'NEXT' : '';
    row.appendChild(f); row.appendChild(nm); row.appendChild(sc); row.appendChild(pz); row.appendChild(stt);
    list.appendChild(row);
  }
  $('rivalsOverlay').classList.remove('hidden');
}
function closeRivals(){
  $('rivalsOverlay').classList.add('hidden');
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
