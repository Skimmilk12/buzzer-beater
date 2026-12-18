/* ── HUD ───────────────────────────────────────────────── */
let lastScoreTxt='', lastClockTxt='', lastStreakTxt='', lastQuarter=0, lastPips=-1;
const pipEls = $('qPips').children;
const timeFillEl = $('timeFill'); let lastFillW = ''; let lastGhost = false, lastWarm = false, lastCoach = '';
let lastChase = '', lastComboFill = -1, lastGoal = '', lastMods = null, lastStreakN = -1, lastHold = false;
let lastFoeTxt = -1, goalMidDuel = false, lastVs = '', lastVsLead = 0, hudDuel = false;
function vsBump(el){ el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function updateHUD(){
  // the number waits for the sparks flying in from the basket, then counts up to meet them
  if(scoreShown > score) scoreShown = score;
  if(scoreShown < score && performance.now() >= scoreHoldUntil) scoreShown += Math.max(1, Math.ceil((score - scoreShown)*0.34));
  const s = String(scoreShown);
  if(s !== lastScoreTxt){
    scoreEl.textContent = s;
    scoreEl.classList.toggle('long', score >= 1000);
    // one pop when the count lands, not a forced layout on every counting frame
    if(lastScoreTxt !== '' && scoreShown > 0 && scoreShown === score){ scoreEl.classList.remove('bump'); void scoreEl.offsetWidth; scoreEl.classList.add('bump'); }
    lastScoreTxt = s;
  }
  if(state === 'play'){
    // the pill always names the next score worth passing: your best, then the next rival
    const ct = chaseTarget(), key = ct.title + (ct.solo || ct.duel ? '' : ct.score);
    const gc = $('goalCell');
    if(key !== lastChase){
      if(lastChase !== ''){ gc.classList.remove('swap'); void gc.offsetWidth; gc.classList.add('swap'); }
      $('bestLabel').textContent = ct.title;
      bestEl.textContent = ct.score;
      gc.classList.toggle('solo', !!ct.solo);
      gc.classList.toggle('rival', !!ct.rival);
      if(ct.rival) setFace($('goalFace'), ct.rival);
      if(ct.duel){
        setFace($('vsFace'), ct.rival); $('vsName').textContent = ct.rival.short;
        $('vsBar').style.setProperty('--foe', ct.rival.col);
        lastVs = ''; lastVsLead = 0;
      }
      if(!!ct.duel !== hudDuel){ hudDuel = !!ct.duel; $('hud').classList.toggle('duel', hudDuel); }
      lastChase = key;
    }
    if(ct.duel){
      // the duel scoreboard: both scores, the gap in plain words, and a rope the leader pulls their way
      const vk = score + '/' + ct.score, vb = $('vsBar');
      if(vk !== lastVs){
        const was = lastVs.split('/'), d = score - ct.score, ld = Math.sign(d);
        $('vsMe').textContent = score; $('vsFoe').textContent = ct.score;
        if(lastVs !== ''){ if(+was[0] !== score) vsBump($('vsMe')); if(+was[1] !== ct.score) vsBump($('vsFoe')); }
        $('vsGap').textContent = d === 0 ? 'TIED' : d > 0 ? 'YOU LEAD BY ' + d : 'BEHIND BY ' + (-d);
        vb.classList.toggle('ahead', d > 0); vb.classList.toggle('behind', d < 0);
        if(ld !== lastVsLead){ if(lastVs !== ''){ vb.classList.remove('swap'); void vb.offsetWidth; vb.classList.add('swap'); } lastVsLead = ld; }
        // the rope: level at the middle. A couple of baskets' lead moves it plainly, a runaway pulls it nearly all the way
        const reach = Math.max(30, (score + ct.score)*0.12);
        $('vsFill').style.width = (50 + 44*Math.tanh(d/reach)).toFixed(1) + '%';
        lastVs = vk;
      }
      vb.classList.toggle('tense', clock <= 10 && clock > 0);
    }
    if(ct.duel && lastFoeTxt !== ct.score){ bestEl.textContent = ct.score; lastFoeTxt = ct.score; }
    // the goal box fills as the score closes in on the target
    const gk = score + '/' + ct.score;
    if(gk !== lastGoal){
      // one plain number: how many more points the target needs (a rival falls when you reach its score, a best when you pass it)
      if(ct.duel){
        // a duel: how far ahead or behind you are, and a bar that is your share of all the points scored
        const d = score - ct.score;
        $('goalNow').textContent = d === 0 ? 'TIED' : Math.abs(d);
        $('goalMid').textContent = d === 0 ? '' : d > 0 ? ' AHEAD' : ' BEHIND';
        gc.classList.toggle('behind', d < 0);
        $('goalFill').style.width = (score + ct.score > 0 ? score/(score + ct.score)*100 : 50).toFixed(1) + '%';
        goalMidDuel = true;
      } else {
        if(goalMidDuel){ $('goalMid').textContent = ' TO GO'; gc.classList.remove('behind'); goalMidDuel = false; }
        $('goalNow').textContent = ct.solo ? score : Math.max(0, ct.score - score + (ct.rival ? 0 : 1));
        $('goalFill').style.width = (ct.solo || !(ct.score > 0) ? 100 : clamp(score/ct.score, 0, 1)*100).toFixed(1) + '%';
      }
      lastGoal = gk;
    }
  } else { lastChase = ''; lastGoal = ''; lastFoeTxt = -1; lastVs = ''; }
  // whole seconds until it gets tense, then tenths
  const c = tut ? 'WARM-UP' : clock >= 10 ? String(Math.floor(clock)) : (Math.floor(clock*10)/10).toFixed(1);
  if(c !== lastClockTxt){ clockEl.textContent = c; lastClockTxt = c; }
  // the time bar drains toward empty; a make visibly shoves it back up
  const fillW = tut ? '100%' : (clamp(clock/(mode === 'duel' ? DUEL_SECS : MAX_CLOCK), 0, 1)*100).toFixed(1) + '%';
  if(!!tut !== lastWarm){ lastWarm = !!tut; clockCell.classList.toggle('warm', lastWarm); }
  if(fillW !== lastFillW){ timeFillEl.style.width = fillW; lastFillW = fillW; }
  clockCell.classList.toggle('low', state==='play' && clock <= 5 && clock > 0);
  if(quarter !== lastQuarter){
    $('clockLabel').textContent = 'LEVEL ' + quarter;
    lastQuarter = quarter;
  }
  const pipN = makes % MAKES_PER_Q;   // makes banked toward the next quarter
  if(pipN !== lastPips){
    for(let i=0;i<pipEls.length;i++) pipEls[i].classList.toggle('on', i < pipN);
    lastPips = pipN;
  }
  // the twists in force right now, always on screen
  const mk = (house ? house.title + '|' : '') + activeMods.join('+');
  if(mk !== lastMods){
    const row = $('modRow');
    row.innerHTML = '';
    if(house){ const c = document.createElement('span'); c.textContent = house.title; c.className = 'house'; row.appendChild(c); }
    stage.classList.toggle('mods3', (house ? 1 : 0) + activeMods.length >= 3);
    for(const m of activeMods){ const c = document.createElement('span'); c.textContent = MOD_INFO[m].title; if(MOD_INFO[m].good) c.className = 'good'; row.appendChild(c); }
    lastMods = mk;
  }
  const hold = state === 'play' && levelHold > 0;
  if(hold !== lastHold){ clockCell.classList.toggle('hold', hold); $('barLbl').textContent = hold ? 'PAUSED' : 'TIME'; lastHold = hold; }
  if(streak !== lastStreakN){ $('streakN').textContent = streak; lastStreakN = streak; }
  const mult = multFor(streak);
  const st = '×' + mult;
  if(st !== lastStreakTxt){
    const pill = $('comboPill'), was = parseInt(lastStreakTxt.slice(1)) || 1;
    // spell out what the number does: the streak multiplies points (the word drops away on a narrow phone)
    streakEl.innerHTML = (mult > 1 ? '<small class="lw">POINTS </small>' : '') + st;
    pill.className = 'pill comboPill m' + mult;
    void pill.offsetWidth;
    pill.classList.add(mult > was ? 'up' : (was > 1 ? 'broke' : 'idle'));
    lastStreakTxt = st;
  }
  // how close the next multiplier is
  const lo = streak>=7 ? 7 : streak>=5 ? 5 : streak>=3 ? 3 : streak>=2 ? 2 : 0, hi = [2,3,5,7,7][[0,2,3,5,7].indexOf(lo)];
  const cf = streak >= 7 ? 100 : Math.round((streak - lo)/(hi - lo)*100);
  if(cf !== lastComboFill){ $('comboFill').style.width = cf + '%'; lastComboFill = cf; }
  // long shots arc up behind the scoreboard: fade it so the ball is never hidden
  const ghost = state === 'play' && !!ball && !ball.held && w2sY(ball.y) < H*0.17;
  if(ghost !== lastGhost){ $('hud').classList.toggle('ghost', ghost); lastGhost = ghost; }
  Music.setDuck(state === 'play' && (clock <= 5 || timeScale < 0.9) ? 0.35 : 1);
  // the coach line: one short instruction at a time, only on a first-ever run
  let coach = '';
  if(state === 'play' && ball && ball.held){
    if(tut){
      if(charging) coach = Math.abs(chargeP - perfectP(hoop)) <= bandTol() ? 'NOW!' : 'LET GO IN THE TEAL';
      else if(tut.noteT > 0) coach = tut.note;
      else coach = tut.tries === 0 ? 'HOLD ANYWHERE' : 'HOLD AGAIN';
    } else if(firstVisit && attempts === 0 && !charging) coach = 'HOLD, THEN LET GO';
  }
  if(coach !== lastCoach){
    const fh = $('fingerHint');
    fh.classList.toggle('show', !!coach);
    fh.classList.toggle('now', coach === 'NOW!');
    fh.classList.toggle('finger', coach.indexOf('HOLD') === 0);
    $('coachTxt').textContent = coach;
    lastCoach = coach;
  }
}

/* ── input ─────────────────────────────────────────────── */
function press(src){
  if(Portal.adActive) return;   // never restart over a playing ad
  AudioFX.init(); AudioFX.resume(); Music.start();
  // never start/charge beneath an open modal (locker, save manager)
  if(modalOpen()){
    // keyboard players can still answer the card in front of them
    if(src === 'key'){
      if(!$('howOverlay').classList.contains('hidden')) closeHow();
      else if(!$('rivalsOverlay').classList.contains('hidden')) closeRivals();
      else if(!$('unlockOverlay').classList.contains('hidden')) closeUnlock(true);
      else if(!$('giftOverlay').classList.contains('hidden')) collectGift();
    }
    return;
  }
  if(state === 'title'){
    // first-ever visit: any touch starts the game — no reading required
    if(src === 'key' || firstVisit) startGame('classic');
    return;
  }
  if(state === 'pause'){
    state = prevPauseState;
    if(house && house.shotClock) shotT = house.shotClock;   // a fresh shot clock after a pause
    Portal.gameplayStart();
    $('pauseOverlay').classList.add('hidden');
    stage.classList.remove('trayOpen');
    return;
  }
  if(state === 'over'){
    // whole-stage taps wait out the overlay fade; R / RUN IT BACK stay at 250ms
    if(mode !== 'duel' && performance.now() - overAt > 700) startGame();   // a duel's next game is a choice: its own buttons
    return;
  }
  if(mode === 'duel' && clock <= 0) return;   // time is up: no new shot
  if(state === 'play' && ball && ball.held && !charging){
    charging = true; chargeSrc = src; chargeT = 0; chargeP = 0;
    AudioFX.chargeStart();
  }
}
function release(src){
  if(charging && src !== chargeSrc) return; // only the input that started the charge may fire it
  if(state === 'play' && charging && ball && ball.held) shoot();
  else { charging = false; AudioFX.chargeStop(); }
}

stage.addEventListener('pointerdown', e => {
  e.preventDefault();
  // preventDefault blocks click-to-focus, which kills keyboard input when the
  // game runs inside an iframe (itch.io) — take focus back explicitly
  window.focus();
  press('pointer');
});
window.addEventListener('pointerup',   () => release('pointer'));
window.addEventListener('pointercancel', () => { charging = false; chargeSrc = null; chargeP = 0; AudioFX.chargeStop(); });
window.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  // typing in the save box (or any input) must never trigger hotkeys; Escape still closes the card
  if(e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') && e.code !== 'Escape') return;
  if(e.code === 'Space'){
    e.preventDefault();
    if(!e.repeat) press('key');
  } else if(e.code === 'KeyM'){
    if(!e.repeat) $('muteBtn').textContent = AudioFX.toggleMute() ? '🔇' : '🔊';
  } else if(e.code === 'KeyN'){
    if(!e.repeat) Music.setEnabled(!Music.enabled);
  } else if(e.code === 'KeyF'){
    if(!e.repeat) toggleFullscreen();
  } else if(e.code === 'KeyG' && state === 'title'){
    if(!e.repeat) startGodDemo();   // localhost-only inside; no-op in production
  } else if(e.code === 'KeyP'){
    if(!e.repeat && !modalOpen()) togglePause();
  } else if(e.code === 'Escape'){
    // Escape backs out of whatever card is open; during a game it pauses
    if(e.repeat) return;
    if(!$('howOverlay').classList.contains('hidden')) closeHow();
    else if(!$('rivalsOverlay').classList.contains('hidden')) closeRivals();
    else if(!$('lockerOverlay').classList.contains('hidden')) closeLocker();
    else if(!$('unlockOverlay').classList.contains('hidden')) closeUnlock(false);
    else if(!$('duelOverlay').classList.contains('hidden')) Duel.back();
    else if(!$('saveOverlay').classList.contains('hidden')) $('closeSaveBtn').click();
    else if(!$('giftOverlay').classList.contains('hidden')) $('giftBtn').click();   // the gift is theirs either way
    else if(!modalOpen() && (state === 'play' || state === 'pause') && !document.fullscreenElement && !document.webkitFullscreenElement) togglePause();
  } else if(e.code === 'KeyR' && state === 'over' && mode !== 'duel'){
    if(!modalOpen() &&
       !Portal.adActive &&
       performance.now() - overAt > 250) startGame();
  }
});
window.addEventListener('keyup', e => { if(e.code === 'Space') release('key'); });

$('muteBtn').addEventListener('pointerdown', e => {
  e.stopPropagation();
  AudioFX.init();
  $('muteBtn').textContent = AudioFX.toggleMute() ? '🔇' : '🔊';
});
$('againBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('againBtn').addEventListener('click', () => {
  if(state !== 'over' || Portal.adActive || performance.now() - overAt <= 250) return;
  if(mode === 'duel') Duel.again(); else startGame();
});

function refreshDailySub(){
  syncBestDaily();
  $('dailySub').textContent = dailyLabel()
    + (bestDaily > 0 ? ' · best ' + bestDaily : '')
    + (dailyStreak.count > 1 && dailyStreak.last === dailyKey() ? ' · 🔥' + dailyStreak.count : '');
}
function applyTitleVariant(){
  // first-ever visit: just logo + PLAY + tap-anywhere; chips/missions appear from visit 2
  $('firstCta').style.display = firstVisit ? 'block' : 'none';
  document.querySelector('.subRow').style.display = firstVisit ? 'none' : 'flex';
  $('duelBtn').style.display = firstVisit || !DUEL_URL ? 'none' : '';   // online play waits until the first game is done
  $('missionBox').style.display = firstVisit ? 'none' : 'block';
  $('rivalCard').style.display = firstVisit ? 'none' : '';
  renderCourtLine();
  document.querySelector('#titleOverlay .howto').style.display = firstVisit ? '' : 'none';
}
function goTitle(){
  state = 'title';
  house = null;   // the title screen shows standard hoops
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  stage.classList.remove('playing');
  $('overOverlay').classList.add('hidden');
  closeLocker();
  $('howOverlay').classList.add('hidden');
  $('rivalsOverlay').classList.add('hidden');
  $('titleOverlay').classList.remove('hidden');
  $('missionBox').classList.remove('open');
  applyTitleVariant();
  $('bestLabel').textContent = 'BEST';
  bestEl.textContent = best;
  refreshDailySub();
  stage.classList.remove('trayOpen');
  if(paintedCourt !== court) paintBackdrop();
  renderBadgeWall();
  renderMissions();
  renderRivalCard();
  renderWallet(true);
  maybeGift();
  AudioFX.crowdBase(0.02);
  Duel.onTitle();   // hang up an online duel, or go straight back to looking for a new opponent
}
/* Copy the score text. Inside a game portal's frame the modern clipboard is often switched off,
   so fall back to the old select-and-copy way before giving up. */
function copyText(txt){
  const oldWay = () => {
    const ta = document.createElement('textarea');
    try{
      ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, txt.length);
      return document.execCommand('copy');
    }catch(e){ return false; }
    finally{ ta.remove(); }   // never leave it behind: a focused text box would swallow the game's keys
  };
  const say = ok => ok ? addToast('📋 COPIED', 'go talk trash') : addToast('COULD NOT COPY', 'this browser blocked it');
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => say(true), () => say(oldWay()));
  else say(oldWay());
}
function doShare(){
  const txt = shareText();
  if(navigator.share){
    // the share sheet can be refused outright inside a portal's frame: then copy instead. Closing the sheet is not a failure.
    let p;
    try{ p = navigator.share({ text: txt }); }catch(e){ copyText(txt); return; }
    if(p && p.catch) p.catch(e => { if(!e || e.name !== 'AbortError') copyText(txt); });
  } else copyText(txt);
}
for(const id of ['classicBtn','dailyBtn','shareBtn','menuBtn','lockerBtn','lockerBackBtn','ldEquipBtn']){
  $(id).addEventListener('pointerdown', e => e.stopPropagation());
}
$('lockerOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('lockerBtn').addEventListener('click', e => { e.stopPropagation(); openLocker(); });
$('courtLine').addEventListener('click', e => { e.stopPropagation(); lockerTab = 'courts'; openLocker(); });
$('lockerBackBtn').addEventListener('click', e => { e.stopPropagation(); closeLocker(); });
$('ldEquipBtn').addEventListener('click', e => {
  e.stopPropagation();
  lockerAction();
});
for(const t of ['looks','balls','kits','courts']){
  $('tab_' + t).addEventListener('pointerdown', e => e.stopPropagation());
  $('tab_' + t).addEventListener('click', e => { e.stopPropagation(); setLockerTab(t); });
}
$('missionBox').addEventListener('pointerdown', e => e.stopPropagation());
$('missionBox').addEventListener('click', e => {
  e.stopPropagation();
  if(state === 'title') $('missionBox').classList.toggle('open');
});
$('classicBtn').addEventListener('click', e => {
  e.stopPropagation();
  if(state !== 'title') return;
  AudioFX.init(); AudioFX.resume(); Music.start(); startGame('classic');
});
$('dailyBtn').addEventListener('click', e => {
  e.stopPropagation();
  if(state !== 'title') return;
  AudioFX.init(); AudioFX.resume(); Music.start(); startGame('daily');
});
$('shareBtn').addEventListener('click', e => { e.stopPropagation(); if(state === 'over') doShare(); });
$('menuBtn').addEventListener('click', e => { e.stopPropagation(); if(state === 'over') goTitle(); });
$('musicBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('musicBtn').addEventListener('click', e => {
  e.stopPropagation();
  AudioFX.init(); AudioFX.resume();
  Music.setEnabled(!Music.enabled);
  Music.start();
});

/* save backup — itch's shared iframe origin has a history of localStorage
   wipes, so players get a copy-paste escape hatch */
const SAVE_KEYS_FIXED = ['buzzerBeaterHigh','bbBadges','bbSkin','bbMusic','bbStreak','bbStars','bbPlayed','bbTut','bbCoins','bbKits','bbKit','bbCourt','bbCourts','bbLastDay','bbGift','bbLook','bbBalls','bbLife','bbDuelRec','bbDuelName'];
const SAVE_PREFIXES = ['bbDaily-','bbMissions-'];
function pruneOldDays(){
  // per-day keys older than a week serve no purpose — keep storage lean
  try{
    const cutoff = dayKeyOffset(-7), dead = [];
    for(let i=0;i<localStorage.length;i++){
      const k = localStorage.key(i);
      if(!k) continue;
      for(const p of SAVE_PREFIXES){
        if(k.indexOf(p) === 0 && k.slice(p.length) < cutoff) dead.push(k);
      }
    }
    dead.forEach(k => localStorage.removeItem(k));
  }catch(e){}
}
function isSaveKey(k){
  return SAVE_KEYS_FIXED.indexOf(k) >= 0 || SAVE_PREFIXES.some(p => k.indexOf(p) === 0);
}
function exportSave(){
  const data = { v: 1 };
  try{
    for(let i=0;i<localStorage.length;i++){
      const k = localStorage.key(i);
      if(k && isSaveKey(k)) data[k] = localStorage.getItem(k);
    }
  }catch(e){}
  return btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
function importSave(code){
  let data;
  try{ data = JSON.parse(decodeURIComponent(escape(atob(code.trim())))); }catch(e){ return false; }
  if(!data || data.v !== 1) return false;
  try{
    for(const k of Object.keys(data)){
      if(k !== 'v' && isSaveKey(k)) localStorage.setItem(k, String(data[k]));
    }
    // a code made before won courts were stored has no list: clear this device's, so the courts are worked out again on reload
    if(!('bbCourts' in data)) localStorage.removeItem('bbCourts');
  }catch(e){ return false; }
  return true;
}
/* in-game fullscreen keeps keyboard focus inside the game — the itch page's
   own fullscreen button moves focus to the parent and kills key input */
function toggleFullscreen(){
  const de = document.documentElement;
  if(document.fullscreenElement || document.webkitFullscreenElement){
    try{ const p = (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document); if(p && p.catch) p.catch(()=>{}); }catch(e){}
  } else if(de.requestFullscreen){
    de.requestFullscreen().catch(()=>{});
  } else if(de.webkitRequestFullscreen){
    de.webkitRequestFullscreen();
  }
  window.focus();
}
if((!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen)
   || (document.fullscreenEnabled === false && document.webkitFullscreenEnabled !== true)){
  $('fsBtn').style.display = 'none';   // iPhones have no element fullscreen; a portal's frame may forbid it (the portal has its own button)
}
/* one menu button: opens the settings tray, and pauses a live run while it's open */
$('trayBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('trayBtn').addEventListener('click', e => {
  e.stopPropagation();
  const open = !stage.classList.contains('trayOpen');
  stage.classList.toggle('trayOpen', open);
  if(open && state === 'play') togglePause();
  else if(!open && state === 'pause') togglePause();
});
$('fsBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('fsBtn').addEventListener('click', e => { e.stopPropagation(); toggleFullscreen(); });

$('saveOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('saveBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('saveBtn').addEventListener('click', e => {
  e.stopPropagation();
  if(state === 'play') return;
  $('saveBox').value = exportSave();
  $('saveOverlay').classList.remove('hidden');
});
$('closeSaveBtn').addEventListener('click', e => {
  e.stopPropagation();
  $('saveOverlay').classList.add('hidden');
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
});
$('copySaveBtn').addEventListener('click', e => {
  e.stopPropagation();
  const box = $('saveBox');
  box.select();
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(box.value).then(
      () => addToast('📋 SAVE COPIED', 'keep it somewhere safe'),
      () => addToast('SELECT & COPY BY HAND', ''));
  } else {
    try{ document.execCommand('copy'); addToast('📋 SAVE COPIED', ''); }catch(_){ addToast('SELECT & COPY BY HAND', ''); }
  }
});
$('importSaveBtn').addEventListener('click', e => {
  e.stopPropagation();
  if(importSave($('saveBox').value)){
    pruneOldDays();
    addToast('✅ SAVE RESTORED', 'reloading…');
    setTimeout(() => location.reload(), 900);
  } else {
    addToast('❌ INVALID CODE', 'paste the whole code exactly');
  }
});

/* the pause card doubles as "where am I?": the goal, the clock, the streak and the level, in one sentence each */
function renderPauseInfo(){
  const box = $('pauseInfo'), rows = [];
  if(tut){
    rows.push(['WARM-UP', 'Make ' + TUT_MAKES + ' shots to start. The clock has not started yet.']);
  } else if(mode === 'duel' && Duel.foeRival){
    const d = score - Duel.foeScore, left = Math.ceil(Duel.clockLeft());
    rows.push(['GOAL', 'Finish with more points than ' + Duel.foeRival.name + '. You are ' + (d === 0 ? 'level' : Math.abs(d) + (d > 0 ? ' ahead' : ' behind')) + '.']);
    rows.push(['TIME', left + ' second' + (left === 1 ? '' : 's') + ' left. This is a live match, so the clock does not stop while you are here.']);
    const m = multFor(streak);
    rows.push(['STREAK', m > 1 ? streak + ' in a row: every basket pays ×' + m + '. One miss resets it.'
      : 'Score 2 in a row and your points start to multiply.']);
  } else {
    const ct = chaseTarget(), left = Math.max(0, ct.score - score + (ct.rival ? 0 : 1));
    rows.push(['GOAL', ct.rival ? 'Beat ' + ct.rival.name + ': ' + left + ' more point' + (left === 1 ? '' : 's') + ' before the clock runs out.'
      : ct.solo ? (mode === 'daily' ? 'Score as much as you can before the clock runs out.' : 'New best! Every point now raises it.')
      : (mode === 'daily' ? "Pass today's best of " : 'Pass your best of ') + ct.score + ': ' + left + ' more point' + (left === 1 ? '' : 's') + '.']);
    rows.push(['TIME', Math.ceil(clock) + ' second' + (Math.ceil(clock) === 1 ? '' : 's') + ' left. Every basket adds more.']);
    const m = multFor(streak);
    rows.push(['STREAK', m > 1 ? streak + ' in a row: every basket pays ×' + m + '. One miss resets it.'
      : 'Score 2 in a row and your points start to multiply.']);
    const toGo = MAKES_PER_Q - (makes % MAKES_PER_Q);
    rows.push(['LEVEL ' + quarter, toGo + ' more basket' + (toGo === 1 ? '' : 's') + ' to level ' + (quarter + 1)
      + (activeMods.length ? '. This level: ' + activeMods.map(k => MOD_INFO[k].title).join(' and ') : '') + '.']);
    if(house) rows.push(['COURT', COURTS[court].name + ' house rule: ' + house.sub + '.']);
  }
  box.textContent = '';
  for(const [k, v] of rows){
    const b = document.createElement('b'); b.textContent = k;
    const s = document.createElement('span'); s.textContent = v;
    box.appendChild(b); box.appendChild(s);
  }
}
function togglePause(away){
  if(state === 'play'){
    // auto-pauses say why, so they don't read as something the player triggered
    $('pauseWhy').textContent = mode === 'duel' ? 'THE MATCH CLOCK KEEPS RUNNING' : away ? 'PAUSED — YOU LEFT THE GAME WINDOW' : 'GAME PAUSED';
    $('duelQuitBtn').style.display = mode === 'duel' ? '' : 'none';
    renderPauseInfo();
    prevPauseState = 'play';
    state = 'pause';
    charging = false; chargeSrc = null; chargeP = 0;
    AudioFX.chargeStop();
    if(AudioFX.ctx) AudioFX.ctx.suspend();
    Portal.gameplayStop();
    $('pauseOverlay').classList.remove('hidden');
  } else if(state === 'pause'){
    state = prevPauseState;
    if(house && house.shotClock) shotT = house.shotClock;
    AudioFX.resume();
    Portal.gameplayStart();
    $('pauseOverlay').classList.add('hidden');
    stage.classList.remove('trayOpen');
  }
}
document.addEventListener('visibilitychange', () => {
  if(document.hidden && state === 'play' && mode !== 'duel') togglePause(true);   // a live duel cannot be paused
  // iOS can re-suspend the context after lock screen / calls — wake it
  else if(!document.hidden) AudioFX.resume();
});
window.addEventListener('blur', () => { if(state === 'play' && mode !== 'duel') togglePause(true); });

/* ── main loop ─────────────────────────────────────────── */
/* boot */
Portal.init();
pruneOldDays();
applyLayout(pickLayoutMode());
hoop.x = hoop.tx = L.firstHoop[0]; hoop.ry = hoop.try = L.firstHoop[1];
newBall();
renderBadgeWall();
renderMissions();
renderRivalCard();
renderWallet(true);
maybeGift();
$('giftOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('giftOverlay').addEventListener('click', e => e.stopPropagation());
$('rivalCard').addEventListener('pointerdown', e => e.stopPropagation());
$('rivalCard').addEventListener('click', e => { e.stopPropagation(); if(state === 'title') openRivals(); });
$('rivalsOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('rivalsOverlay').addEventListener('click', e => { e.stopPropagation(); if(e.target === $('rivalsOverlay')) closeRivals(); });
$('rvClose').addEventListener('click', e => { e.stopPropagation(); closeRivals(); });
/* how-to-play card: opens from the title, the pause screen and the result screen */
function openHow(){
  if(state === 'play') return;     // never over a live game: the clock would run behind the card
  setFace($('howFace'), nextRival(best) || RIVALS[RIVALS.length - 1]);
  $('howOverlay').classList.remove('hidden');
}
function closeHow(){
  $('howOverlay').classList.add('hidden');
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();   // so Enter does not re-open it
}
$('howOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('howOverlay').addEventListener('click', e => { e.stopPropagation(); if(e.target === $('howOverlay')) closeHow(); });
$('howClose').addEventListener('click', e => { e.stopPropagation(); closeHow(); });
for(const id of ['howBtn','howBtn2','howBtn3']){
  $(id).addEventListener('pointerdown', e => e.stopPropagation());
  $(id).addEventListener('click', e => { e.stopPropagation(); openHow(); });
}
$('unlockOverlay').addEventListener('pointerdown', e => e.stopPropagation());
$('unlockOverlay').addEventListener('click', e => { e.stopPropagation(); if(e.target === $('unlockOverlay')) closeUnlock(false); });
$('ulBtn').addEventListener('click', e => { e.stopPropagation(); closeUnlock(true); });
$('giftBtn').addEventListener('pointerdown', e => e.stopPropagation());
$('giftBtn').addEventListener('click', e => { e.stopPropagation(); AudioFX.init(); collectGift(); });
refreshDailySub();
$('musicBtn').classList.toggle('off', !Music.enabled);
applyTitleVariant();

/* dev-only GOD MODE showcase — G on the title screen, localhost only */
function startGodDemo(){
  if(location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  togglePause = () => {};
  startGame('classic');
  streak = 10; applyFireClass();
  nightMode = true; paintBackdrop();
  score = 188; clock = 30;
  flashT = 0.12; flashDur = 0.12; flashPeak = 0.4;
  Music.setIntensity(4);
  if(window.__godDemo) clearInterval(window.__godDemo);
  window.__godDemo = setInterval(() => {
    if(state !== 'play') return;
    clock = 30;
    if(ball && ball.held && !charging){
      chargeP = clamp(perfectP(hoop2 || hoop), 0, 1);
      charging = true; chargeSrc = 'key';
      shoot();
    }
  }, 1700);
}
if('serviceWorker' in navigator && location.protocol === 'https:'){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}

let last = performance.now(), seenVW = window.innerWidth, seenVH = window.innerHeight;
function frame(now){
  requestAnimationFrame(frame);
  // catch DPR-only changes (e.g. dragging between monitors) that fire no resize event
  // some phone browsers change the visible height (address bar sliding away) without a resize event
  if(window.innerWidth !== seenVW || window.innerHeight !== seenVH){ seenVW = window.innerWidth; seenVH = window.innerHeight; setSkyPad(); resize(); }
  if(cv.width !== Math.round(stage.clientWidth * Math.min(2, window.devicePixelRatio || 1))) resize();
  const dt = Math.min(0.05, (now-last)/1000);
  last = now;
  duelFrame();
  if(state !== 'pause') tickGame(dt);
  draw();
  updateHUD();
}
requestAnimationFrame(frame);

/* paint every rival's face once, shortly after boot, so none has to be drawn in the middle of a game */
setTimeout(() => { try{ if(state === 'title') RIVALS.forEach(rivalFace); }catch(e){} }, 600);
