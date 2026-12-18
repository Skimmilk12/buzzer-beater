/* ── meta: the reasons to play one more run ────────────────────────────
   rivals  — ten scores to beat, in order; beating some unlocks a court
   coins   — earned every run, spent on outfits
   locker  — balls (earned by badges) · outfits (bought) · courts (won)
   None of this touches gameplay randomness: daily runs stay deterministic. */

const RIVALS = [
  { id:'ray',    name:'ROOKIE RAY',    short:'RAY',      score:25,  col:'#7af0e4' },
  { id:'lefty',  name:'LEFTY',         short:'LEFTY',    score:50,  col:'#ff8a3c', court:'street' },
  { id:'doc',    name:'DOC',           short:'DOC',      score:80,  col:'#b78cff' },
  { id:'splash', name:'SPLASH',        short:'SPLASH',   score:120, col:'#27b7e6', court:'beach' },
  { id:'tuna',   name:'BIG TUNA',      short:'TUNA',     score:170, col:'#ff5d5d' },
  { id:'ice',    name:'ICE',           short:'ICE',      score:230, col:'#bfe8ff', court:'gym' },
  { id:'prof',   name:'THE PROFESSOR', short:'PROF',     score:300, col:'#ffc93c' },
  { id:'night',  name:'MIDNIGHT',      short:'MIDNIGHT', score:380, col:'#ff4fa3', court:'neon' },
  { id:'mayor',  name:'THE MAYOR',     short:'MAYOR',    score:480, col:'#2faa72' },
  { id:'legend', name:'THE LEGEND',    short:'LEGEND',   score:600, col:'#ffe66d', kit:'champ' },
];
const RIVAL_BONUS = 40, MISSION_COINS = 15;

/* outfits: every colour the shooter wears except skin and hair */
const KITS = {
  rookie:   { name:'ROOKIE',     cost:0,   jersey:'#fff3df', trim:'#ff5d5d', shorts:'#ff5d5d', shoe:'#ffffff', sole:'#1cc0ad', band:'#1cc0ad' },
  city:     { name:'CITY BLUE',  cost:60,  jersey:'#3d7bff', trim:'#ffc93c', shorts:'#1f47b8', shoe:'#ffffff', sole:'#ffc93c', band:'#ffc93c' },
  sunset:   { name:'SUNSET',     cost:60,  jersey:'#ff8a3c', trim:'#fff3df', shorts:'#7a2f9a', shoe:'#fff3df', sole:'#ff5d5d', band:'#fff3df' },
  forest:   { name:'EVERGREEN',  cost:120, jersey:'#2faa72', trim:'#fff3df', shorts:'#fff3df', shoe:'#2faa72', sole:'#fff3df', band:'#ffc93c' },
  gum:      { name:'BUBBLEGUM',  cost:120, jersey:'#ff7ab8', trim:'#ffffff', shorts:'#7af0e4', shoe:'#ffffff', sole:'#ff7ab8', band:'#ffffff' },
  blackout: { name:'BLACKOUT',   cost:200, jersey:'#3a3358', trim:'#ffc93c', shorts:'#3a3358', shoe:'#ffc93c', sole:'#ffffff', band:'#ffc93c' },
  royal:    { name:'ROYALTY',    cost:300, jersey:'#7a3fd6', trim:'#ffc93c', shorts:'#ffc93c', shoe:'#ffffff', sole:'#7a3fd6', band:'#ffc93c' },
  ice:      { name:'ICE COLD',   cost:450, jersey:'#eaf8ff', trim:'#27b7e6', shorts:'#27b7e6', shoe:'#eaf8ff', sole:'#27b7e6', band:'#eaf8ff' },
  champ:    { name:'CHAMPION',   cost:-1,  jersey:'#ffc93c', trim:'#ffffff', shorts:'#fff3df', shoe:'#ffc93c', sole:'#ffffff', band:'#ffffff', rival:'legend' },
};
const KIT_BASE = { skin:'#a8623f', skinShade:'#8a4c30', hair:'#241338' };

let coins = 0, kit = 'rookie', ownedKits = new Set(['rookie']), lastPlayDay = '';
try{
  coins = parseInt(localStorage.getItem('bbCoins')) || 0;
  ownedKits = new Set(JSON.parse(localStorage.getItem('bbKits') || '["rookie"]'));
  ownedKits.add('rookie');
  kit = localStorage.getItem('bbKit') || 'rookie';
  lastPlayDay = localStorage.getItem('bbLastDay') || '';
}catch(e){}
if(!KITS[kit] || !ownedKits.has(kit)) kit = 'rookie';
let KIT = Object.assign({}, KIT_BASE, KITS[kit]);

function rivalsBeaten(b){ b = b === undefined ? best : b; let n = 0; for(const r of RIVALS) if(b >= r.score) n++; return n; }
function nextRival(b){ b = b === undefined ? best : b; return RIVALS.find(r => r.score > b) || null; }
function courtRival(id){ return RIVALS.find(r => r.court === id) || null; }
function courtUnlocked(id){ const r = courtRival(id); return !r || best >= r.score; }
function kitOwned(id){ return ownedKits.has(id); }
// a save from another device may name a court this best score has not won
if(!courtUnlocked(court)){ court = 'rooftop'; paintBackdrop(); }

function saveMeta(){
  try{
    localStorage.setItem('bbCoins', String(coins));
    localStorage.setItem('bbKits', JSON.stringify([...ownedKits]));
    localStorage.setItem('bbKit', kit);
    localStorage.setItem('bbCourt', court);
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
  kit = id; KIT = Object.assign({}, KIT_BASE, KITS[id]); saveMeta();
}
function setCourt(id){
  if(!COURTS[id] || !courtUnlocked(id) || id === court) return;
  court = id; saveMeta(); paintBackdrop();
}

/* the target shown in the HUD pill mid-run: the next score worth passing */
let runStartBest = 0;
function chaseTarget(){
  if(mode === 'daily') return { label:'TODAY', score:bestDaily, rival:null };
  const r = RIVALS.find(x => x.score > Math.max(score, runStartBest));
  if(runStartBest > 0 && score <= runStartBest) return { label:'BEST', score:runStartBest, rival:null };
  if(r) return { label:r.short, score:r.score, rival:r };
  return { label:'BEST', score:Math.max(best, score), rival:null };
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
  let gain = makes + swishes + bbCount*5 + goldens*3 + (quarter - 1)*2;
  parts.push(['RUN', gain]);
  const today = dailyKey();
  if(gain > 0 && lastPlayDay !== today){
    parts.push(['FIRST GAME TODAY ×2', gain]);
    gain *= 2;
    lastPlayDay = today;
    try{ localStorage.setItem('bbLastDay', today); }catch(e){}
  }
  const beaten = mode === 'classic' ? RIVALS.filter(r => r.score > prevBest && score >= r.score) : [];
  let newCourt = null, newKit = null;
  for(const r of beaten){
    gain += RIVAL_BONUS; parts.push(['BEAT ' + r.name, RIVAL_BONUS]);
    if(r.court) newCourt = r.court;
    if(r.kit && !ownedKits.has(r.kit)){ ownedKits.add(r.kit); newKit = r.kit; }
  }
  lastPayout = { gain, parts, beaten, newCourt, newKit };
  if(newCourt){
    // step onto the new court straight away: the reward is felt on the very next run
    court = newCourt;
    addToast('NEW COURT — ' + COURTS[newCourt].name, 'you beat ' + courtRival(newCourt).name + ' · it is yours');
  }
  if(newKit) addToast('NEW OUTFIT — ' + KITS[newKit].name, 'only legends wear it');
  if(gain > 0) addCoins(gain);
  saveMeta();
  renderLadder(prevBest);
  return lastPayout;
}

/* game-over ladder strip: where this run landed between two rivals */
function renderLadder(prevBest){
  const box = $('ladderBox');
  if(!box) return;
  if(mode !== 'classic'){ box.style.display = 'none'; return; }
  box.style.display = '';
  const p = lastPayout || { beaten:[], gain:0 };
  const nx = nextRival(best);
  const lo = nx ? (RIVALS[RIVALS.indexOf(nx) - 1] || { score:0, short:'START' }) : RIVALS[RIVALS.length - 1];
  const msg = $('ladderMsg');
  msg.classList.toggle('win', p.beaten.length > 0);
  if(p.beaten.length){
    const last = p.beaten[p.beaten.length - 1];
    msg.textContent = 'YOU BEAT ' + last.name + '!' + (p.newCourt ? '  NEW COURT: ' + COURTS[p.newCourt].name : '');
  } else if(nx){
    const need = nx.score - score;
    msg.textContent = need <= 15 ? 'SO CLOSE — ' + need + ' MORE BEATS ' + nx.name : need + ' MORE TO BEAT ' + nx.name;
  } else msg.textContent = 'EVERY RIVAL BEATEN — YOU RUN THIS CITY';
  if(nx){
    $('ldrFrom').textContent = lo.score;
    $('ldrTo').textContent = nx.short + ' ' + nx.score;
    $('ldrDot').style.background = nx.col;
    const span = nx.score - lo.score;
    const at = v => Math.max(0, Math.min(1, (v - lo.score)/span))*100;
    $('ldrBest').style.width = at(best) + '%';
    const fill = $('ldrFill');
    fill.style.transition = 'none'; fill.style.width = '0%';
    void fill.offsetWidth;
    fill.style.transition = ''; fill.style.width = at(score) + '%';
    $('ldrPrize').textContent = nx.court ? 'WINS ' + COURTS[nx.court].name : nx.kit ? 'WINS ' + KITS[nx.kit].name : '+' + RIVAL_BONUS + ' COINS';
    $('ladderRow').style.display = '';
  } else $('ladderRow').style.display = 'none';
  $('coinGain').textContent = '+' + p.gain;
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
    $('rvDot').style.background = '#ffe66d';
  } else {
    $('rvTag').textContent = 'RIVAL ' + (n + 1) + ' OF ' + RIVALS.length;
    $('rvName').textContent = nx.name;
    $('rvScore').textContent = nx.score;
    $('rvPrize').textContent = nx.court ? 'wins ' + COURTS[nx.court].name : nx.kit ? 'wins ' + KITS[nx.kit].name : 'wins ' + RIVAL_BONUS + ' coins';
    $('rvDot').style.background = nx.col;
  }
  const pips = $('rvPips');
  if(pips.children.length !== RIVALS.length){
    pips.innerHTML = '';
    for(let i=0;i<RIVALS.length;i++) pips.appendChild(document.createElement('i'));
  }
  for(let i=0;i<RIVALS.length;i++) pips.children[i].className = i < n ? 'on' : (i === n ? 'next' : '');
}

/* ── the locker: three tabs over one grid ─────────── */
let lockerTab = 'balls', lockerSel = skin;
const swatchBall = sk => 'radial-gradient(circle at 35% 30%, ' + sk.c[0] + ', ' + sk.c[1] + ' 60%, ' + sk.c[2] + ')';
const swatchKit = k => 'linear-gradient(180deg, ' + k.jersey + ' 0 46%, ' + k.trim + ' 46% 56%, ' + k.shorts + ' 56% 100%)';
const swatchCourt = c => 'linear-gradient(180deg, ' + c.sw[0] + ' 0 58%, ' + c.sw[1] + ' 58% 100%)';
function lockerItems(){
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
  return ['default', ...BADGES.map(b => b.id)].map(id => {
    const sk = SKINS[id], has = id === 'default' || unlocked.has(id), b = BADGES.find(x => x.id === id);
    return { id, name:sk.name, sw:swatchBall(sk), has, on: skin === id,
      desc: id === 'default' ? 'the day-one ball' : (has ? 'unlocked — ' + b.desc : 'locked — ' + b.desc), cost:-1 };
  });
}
function lockerEquipped(){ return lockerTab === 'kits' ? kit : lockerTab === 'courts' ? court : skin; }
function renderBadgeWall(){
  const wall = $('lockerGrid');
  if(!wall) return;
  wall.innerHTML = '';
  const items = lockerItems();
  if(!items.some(it => it.id === lockerSel)) lockerSel = lockerEquipped();
  for(const it of items){
    const cell = document.createElement('div');
    cell.className = 'skinCell' + (lockerTab !== 'balls' ? ' sq' : '') + (it.has ? '' : ' locked')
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
  for(const t of ['balls','kits','courts']) $('tab_' + t).classList.toggle('on', lockerTab === t);
  const ballsOwned = 1 + unlocked.size, kitsOwned = ownedKits.size,
        courtsOwned = Object.keys(COURTS).filter(courtUnlocked).length;
  $('tab_balls').lastChild.textContent = ' ' + ballsOwned + '/' + (1 + BADGES.length);
  $('tab_kits').lastChild.textContent = ' ' + kitsOwned + '/' + Object.keys(KITS).length;
  $('tab_courts').lastChild.textContent = ' ' + courtsOwned + '/' + Object.keys(COURTS).length;
  $('lockerSub').textContent = (ballsOwned + kitsOwned + courtsOwned) + ' ITEMS';
}
function lockerEquip(id){
  if(lockerTab === 'kits') setKit(id);
  else if(lockerTab === 'courts') setCourt(id);
  else { skin = id; try{ localStorage.setItem('bbSkin', id); }catch(_){} }
}
function renderLockerDetail(id){
  const it = lockerItems().find(x => x.id === id);
  if(!it) return;
  const sw = $('ldSwatch');
  sw.style.background = it.sw;
  sw.classList.toggle('sq', lockerTab !== 'balls');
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
  else if(lockerTab === 'kits' && it.cost > 0 && coins >= it.cost){
    coins -= it.cost; ownedKits.add(it.id);
    setKit(it.id); saveMeta(); renderWallet();
    AudioFX.jingle(5, 8);
    addToast('NEW OUTFIT — ' + it.name, 'looking sharp');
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
