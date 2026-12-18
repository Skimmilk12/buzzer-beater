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
    KIT = Object.assign({}, KIT, r.look);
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

/* outfits: every colour the shooter wears except skin and hair */
const KITS = {
  rookie:   { name:'ROOKIE',     cost:0,   jersey:'#fff3df', trim:'#ff5d5d', shorts:'#ff5d5d', shoe:'#ffffff', sole:'#1cc0ad', band:'#1cc0ad' },
  city:     { name:'CITY BLUE',  cost:60,  jersey:'#3d7bff', trim:'#ffc93c', shorts:'#1f47b8', shoe:'#ffffff', sole:'#ffc93c', band:'#ffc93c' },
  sunset:   { name:'SUNSET',     cost:60,  jersey:'#ff8a3c', trim:'#fff3df', shorts:'#7a2f9a', shoe:'#fff3df', sole:'#ff5d5d', band:'#fff3df' },
  forest:   { name:'EVERGREEN',  cost:120, jersey:'#2faa72', trim:'#fff3df', shorts:'#fff3df', shoe:'#2faa72', sole:'#fff3df', band:'#ffc93c' },
  gum:      { name:'BUBBLEGUM',  cost:120, jersey:'#ff7ab8', trim:'#ffffff', shorts:'#7af0e4', shoe:'#ffffff', sole:'#ff7ab8', band:'#ffffff' },
  blackout: { name:'BLACKOUT',   cost:300, jersey:'#3a3358', trim:'#ffc93c', shorts:'#3a3358', shoe:'#ffc93c', sole:'#ffffff', band:'#ffc93c' },
  royal:    { name:'ROYALTY',    cost:450, jersey:'#7a3fd6', trim:'#ffc93c', shorts:'#ffc93c', shoe:'#ffffff', sole:'#7a3fd6', band:'#ffc93c' },
  ice:      { name:'ICE COLD',   cost:700, jersey:'#eaf8ff', trim:'#27b7e6', shorts:'#27b7e6', shoe:'#eaf8ff', sole:'#27b7e6', band:'#eaf8ff' },
  champ:    { name:'CHAMPION',   cost:-1,  jersey:'#ffc93c', trim:'#ffffff', shorts:'#fff3df', shoe:'#ffc93c', sole:'#ffffff', band:'#ffffff', rival:'legend' },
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
/* balls you buy rather than earn */
const SHOP_BALLS = {
  mint:  { name:'FRESH',  c:['#d4fff7','#7af0e4','#2fae9c'], seam:'rgba(10,60,60,0.75)',    trail:'#7af0e4', cost:80 },
  gum:   { name:'BUBBLE', c:['#ffd6ea','#ff7ab8','#c23f80'], seam:'rgba(90,10,50,0.75)',    trail:'#ff7ab8', cost:80 },
  beach: { name:'SUNNY',  c:['#ffffff','#ffd23f','#ff5d5d'], seam:'rgba(29,18,51,0.7)',     trail:'#ffd23f', cost:200 },
  lava:  { name:'MAGMA',  c:['#ffe08a','#ff5a1f','#5a0f0f'], seam:'rgba(255,220,120,0.75)', trail:'#ff5a1f', cost:200 },
  void:  { name:'VOID',   c:['#6a5acd','#241650','#05030f'], seam:'rgba(45,226,230,0.85)',  trail:'#2de2e6', cost:400 },
};
Object.assign(SKINS, SHOP_BALLS);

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
  court = id; saveMeta(); paintBackdrop();
}

/* the target shown in the HUD pill mid-run: the next score worth passing */
let runStartBest = 0;
function chaseTarget(){
  // title/solo drive the goal box in the HUD: what you are trying to pass, in plain words
  if(mode === 'daily'){
    if(bestDaily > 0 && score <= bestDaily) return { label:'TODAY', title:"TODAY'S BEST", score:bestDaily, rival:null };
    return { label:'TODAY', title: bestDaily > 0 ? 'NEW BEST TODAY' : 'DAILY SCORE', score:score, rival:null, solo:true };
  }
  // one goal at a time, and it is the same rival the banner and the sideline show
  const r = RIVALS.find(x => x.score > Math.max(score, runStartBest));
  if(r) return { label:r.short, title:'BEAT ' + r.short, score:r.score, rival:r };
  if(runStartBest > 0 && score <= runStartBest) return { label:'BEST', title:'YOUR BEST', score:runStartBest, rival:null };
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

/* ── the locker: four tabs over one grid ─────────── */
let lockerTab = 'balls', lockerSel = skin;
const swatchBall = sk => 'radial-gradient(circle at 35% 30%, ' + sk.c[0] + ', ' + sk.c[1] + ' 60%, ' + sk.c[2] + ')';
const swatchKit = k => 'linear-gradient(180deg, ' + k.jersey + ' 0 46%, ' + k.trim + ' 46% 56%, ' + k.shorts + ' 56% 100%)';
const swatchLook = l => 'linear-gradient(180deg, ' + l.hair + ' 0 36%, ' + l.skin + ' 36% 100%)';
const swatchCourt = c => 'linear-gradient(180deg, ' + c.sw[0] + ' 0 58%, ' + c.sw[1] + ' 58% 100%)';
function lockerItems(){
  if(lockerTab === 'looks') return Object.keys(LOOKS).map(id => {
    const l = LOOKS[id];
    return { id, name:l.name, sw:swatchLook(l), has:true, on: look === id, desc:'free — pick the one that feels like you', cost:-1 };
  });
  if(lockerTab === 'kits') return Object.keys(KITS).map(id => {
    const k = KITS[id], has = kitOwned(id);
    return { id, name:k.name, sw:swatchKit(k), has, on: kit === id,
      desc: has ? (id === 'rookie' ? 'the day-one threads' : 'yours') : k.rival ? 'beat ' + RIVALS.find(r => r.id === k.rival).name + ' to win it' : 'costs ' + k.cost + ' coins',
      cost: k.cost };
  });
  if(lockerTab === 'courts') return Object.keys(COURTS).map(id => {
    const c = COURTS[id], has = courtUnlocked(id), r = courtRival(id);
    return { id, name:c.name, sw:swatchCourt(c), has, on: court === id,
      desc: has ? c.desc : 'beat ' + r.name + ' (' + r.score + ') to win it', cost:-1, lock: r ? 'BEAT ' + r.short : '' };
  });
  return ['default', ...BADGES.map(b => b.id), ...Object.keys(SHOP_BALLS)].map(id => {
    const sk = SKINS[id], b = BADGES.find(x => x.id === id), shop = !!SHOP_BALLS[id];
    const has = id === 'default' || unlocked.has(id) || ownedBalls.has(id);
    return { id, name:sk.name, sw:swatchBall(sk), has, on: skin === id,
      desc: id === 'default' ? 'the day-one ball' : shop ? (has ? 'yours' : 'costs ' + sk.cost + ' coins')
          : (has ? 'unlocked — ' + b.desc : b.desc + ' to unlock'),
      cost: shop ? sk.cost : -1, lock: b ? 'EARN IT' : '' };
  });
}
function lockerEquipped(){ return lockerTab === 'kits' ? kit : lockerTab === 'courts' ? court : lockerTab === 'looks' ? look : skin; }
function renderBadgeWall(){
  const wall = $('lockerGrid');
  if(!wall) return;
  wall.innerHTML = '';
  const items = lockerItems();
  if(!items.some(it => it.id === lockerSel)) lockerSel = lockerEquipped();
  for(const it of items){
    const cell = document.createElement('div');
    cell.className = 'skinCell' + (lockerTab === 'kits' || lockerTab === 'courts' ? ' sq' : '') + (it.has ? '' : ' locked')
      + (it.on ? ' equipped' : '') + (lockerSel === it.id ? ' sel' : '');
    const dot = document.createElement('i');
    dot.style.background = it.sw;
    const lbl = document.createElement('span');
    lbl.textContent = it.has ? it.name : (it.cost > 0 ? it.cost : (it.lock || 'LOCKED'));
    if(!it.has && it.cost > 0) lbl.className = 'price';
    cell.appendChild(dot); cell.appendChild(lbl);
    cell.addEventListener('pointerdown', e => e.stopPropagation());
    cell.addEventListener('click', e => {
      e.stopPropagation();
      lockerSel = it.id;
      if(it.has) lockerEquip(it.id);
      renderBadgeWall();
    });
    wall.appendChild(cell);
  }
  renderLockerDetail(lockerSel);
  for(const t of ['looks','balls','kits','courts']) $('tab_' + t).classList.toggle('on', lockerTab === t);
  const ballsOwned = 1 + unlocked.size + ownedBalls.size, kitsOwned = ownedKits.size,
        courtsOwned = Object.keys(COURTS).filter(courtUnlocked).length;
  $('tab_balls').lastChild.textContent = ' ' + ballsOwned + '/' + (1 + BADGES.length + Object.keys(SHOP_BALLS).length);
  $('tab_kits').lastChild.textContent = ' ' + kitsOwned + '/' + Object.keys(KITS).length;
  $('tab_courts').lastChild.textContent = ' ' + courtsOwned + '/' + Object.keys(COURTS).length;
  lockerCount = ballsOwned + kitsOwned + courtsOwned;
  renderShopNudge();
}
/* what the wallet can buy right now, and the next thing worth saving for */
let lockerCount = 0;
function shopList(){
  const out = [];
  for(const id in KITS) if(KITS[id].cost > 0 && !ownedKits.has(id)) out.push({ tab:'kits', id, name:KITS[id].name, cost:KITS[id].cost, what:'OUTFIT' });
  for(const id in SHOP_BALLS) if(!ownedBalls.has(id)) out.push({ tab:'balls', id, name:SHOP_BALLS[id].name, cost:SHOP_BALLS[id].cost, what:'BALL' });
  return out.sort((a, b) => a.cost - b.cost);
}
function shopNudge(){
  const l = shopList();
  if(!l.length) return null;
  const can = l.filter(x => x.cost <= coins);
  if(can.length) return { can:true, item:can[can.length - 1] };
  return { can:false, item:l[0], need:l[0].cost - coins };
}
function renderShopNudge(){
  const btn = $('lockerBtn'), sub = $('lockerSub');
  if(!btn || !sub) return;
  const n = shopNudge(), can = !!(n && n.can);
  btn.classList.toggle('can', can);
  sub.textContent = can ? 'NEW GEAR TO BUY' : lockerCount + ' ITEMS';
}
/* from the result screen: straight to the thing you can now afford */
function openShopAt(item){
  goTitle();
  $('giftOverlay').classList.add('hidden');
  lockerTab = item.tab;
  openLocker();
  lockerSel = item.id;
  renderBadgeWall();
}
function lockerEquip(id){
  if(lockerTab === 'kits') setKit(id);
  else if(lockerTab === 'courts') setCourt(id);
  else if(lockerTab === 'looks') setLook(id);
  else { skin = id; try{ localStorage.setItem('bbSkin', id); }catch(_){} }
}
function renderLockerDetail(id){
  const it = lockerItems().find(x => x.id === id);
  if(!it) return;
  const sw = $('ldSwatch');
  sw.style.background = it.sw;
  sw.classList.toggle('sq', lockerTab === 'kits' || lockerTab === 'courts');
  $('ldName').textContent = it.name;
  $('ldDesc').textContent = it.desc;
  const btn = $('ldEquipBtn');
  const buyable = !it.has && it.cost > 0;
  btn.textContent = it.has ? (it.on ? 'EQUIPPED' : 'EQUIP')
    : buyable ? (coins >= it.cost ? 'BUY · ' + it.cost : 'NEED ' + (it.cost - coins) + ' MORE') : 'LOCKED';
  btn.classList.toggle('locked', !it.has && !(buyable && coins >= it.cost));
  btn.classList.toggle('buy', buyable && coins >= it.cost);
}
function lockerAction(){
  const it = lockerItems().find(x => x.id === lockerSel);
  if(!it) return;
  if(it.has){ lockerEquip(it.id); }
  else if(it.cost > 0 && coins >= it.cost && (lockerTab === 'kits' || lockerTab === 'balls')){
    coins -= it.cost;
    if(lockerTab === 'kits'){ ownedKits.add(it.id); setKit(it.id); }
    else { ownedBalls.add(it.id); skin = it.id; try{ localStorage.setItem('bbSkin', it.id); }catch(_){} }
    saveMeta(); renderWallet();
    AudioFX.jingle(5, 8);
    addToast(lockerTab === 'kits' ? 'NEW OUTFIT — ' + it.name : 'NEW BALL — ' + it.name, lockerTab === 'kits' ? 'looking sharp' : 'fresh out the box');
  } else return;
  renderBadgeWall();
}
function setLockerTab(t){
  lockerTab = t; lockerSel = lockerEquipped();
  renderBadgeWall();
}
function openLocker(){
  if(state !== 'title') return;
  lockerSel = lockerEquipped();
  renderBadgeWall();
  $('lockerOverlay').classList.remove('hidden');
}
function closeLocker(){
  $('lockerOverlay').classList.add('hidden');
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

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

/* run intro: name the rival once whenever the target changes */
let vsShownFor = '';
function vsIntro(){
  if(tut) return;
  if(mode === 'daily'){
    // say what the daily is, every time: it is the one mode a player cannot guess
    showBanner('DAILY CHALLENGE', bestDaily > 0 ? 'same hoops as before — beat your ' + bestDaily : 'everyone in the world gets the same hoops today', dailyLabel());
    return;
  }
  if(mode !== 'classic') return;
  const nx = nextRival(best);
  if(!nx || vsShownFor === nx.id) return;
  vsShownFor = nx.id;
  setFace($('qFace'), nx);
  showBanner('BEAT ' + nx.name, 'score ' + nx.score + ' to win ' + (prizeCourt(nx) ? COURTS[nx.court].name : nx.kit ? 'the ' + KITS[nx.kit].name + ' outfit' : RIVAL_BONUS + ' coins'),
    '“' + nx.say + '”', true);
}

/* ── the reward moment: a new court or the champion outfit gets its own card ─ */
function modalOpen(){
  return ['saveOverlay','lockerOverlay','giftOverlay','unlockOverlay','howOverlay','rivalsOverlay'].some(id => { const e = $(id); return !!e && !e.classList.contains('hidden'); });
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
      $('ulBtn').textContent = 'PLAY ON IT';
      pic.style.display = ''; sw.style.display = 'none';
      courtPicture(pic, newCourt);
    } else {
      $('ulHead').textContent = 'NEW OUTFIT UNLOCKED';
      $('ulName').textContent = KITS[newKit].name;
      $('ulWhy').textContent = 'you beat THE LEGEND — only champions wear it';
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
