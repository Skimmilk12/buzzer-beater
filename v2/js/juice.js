/* ── juice: the feedback that makes a make feel like a make ────────────
   Everything here is presentation plus two honest rule additions:
   · PERFECT — a release in the bright core of the band scores +1 (before the
     multiplier), exactly like a swish does. Decided by where you let go: no dice.
   · run coins — counted live so you watch them pile up, paid out at the end. */

const PERFECT_FRAC = 0.34;        // the core is the middle third of the band
// The meter moves in frame-sized steps, so a core thinner than one 60 Hz step would be
// pure luck on a 60 Hz screen and easy on a 144 Hz one. Never let it get thinner than that.
function perfectFrac(tol){
  const step = (1/60)/chargeDur();
  return Math.min(0.85, Math.max(PERFECT_FRAC, step*0.5/Math.max(tol, 1e-6)));   // capped so the band's own colour still shows
}
let runCoins = 0, runCoinsShown = 0, perfects = 0, perfectStreak = 0;
let camKick = 0;                  // a zoom punch that decays (render.js applies it)
let relFx = null;                 // the last release, held on the meter: { t, kind, p }
let scoreShown = 0, scoreHoldUntil = 0;
const flyers = [];                // screen-space sparks: basket → HUD

function buzz(p){ try{ if(navigator.vibrate && !AudioFX.muted) navigator.vibrate(p); }catch(e){} }

/* centre of a HUD element in canvas units */
function hudPoint(el){
  const c = cv.getBoundingClientRect(), r = el.getBoundingClientRect();
  if(!c.width || !r.width) return null;
  return { x: (r.left + r.width/2 - c.left)*W/c.width, y: (r.top + r.height/2 - c.top)*(H + SKYPAD)/c.height - SKYPAD };
}

function resetJuice(){
  runCoins = 0; runCoinsShown = 0; perfects = 0; perfectStreak = 0;
  camKick = 0; relFx = null; scoreShown = 0; scoreHoldUntil = 0; flyers.length = 0;
  side.r = null; side.mood = 'idle'; side.t = 0; side.a = 0;
  const rc = $('runCoinEl'); if(rc) rc.textContent = '0';
}

/* called from shoot(): judge the release the instant the ball leaves the hand */
function judgeRelease(off, tol){
  const a = Math.abs(off);
  const kind = a <= tol*perfectFrac(tol) ? 'perfect' : a <= tol ? 'good' : off < 0 ? 'soft' : 'hard';
  relFx = { t: 0, kind, p: chargeP };
  if(kind === 'perfect'){
    perfectStreak++;
    // each straight perfect rings a step higher — a little scale you climb with your thumb
    const step = Math.min(perfectStreak - 1, 9);
    const f = 880*Math.pow(2, [0,2,4,7,9,12,14,16,19,21][step]/12);
    AudioFX.beep(f, 0.13, 'triangle', 0.16);
    AudioFX.beep(f*1.5, 0.09, 'sine', 0.08);
    const mb = meterBox();
    for(let i=0;i<9;i++){
      flyers.push({ kind:'spark', t: -i*0.012, dur: 0.34 + Math.random()*0.2,
        x0: mb.x + mb.w/2, y0: mb.top + mb.h*(1 - chargeP),
        x1: mb.x + mb.w/2 + 40 + Math.random()*70, y1: mb.top + mb.h*(1 - chargeP) + (Math.random() - 0.5)*110,
        col: i % 2 ? '#ffc93c' : '#ffffff' });
    }
    buzz(10);
  } else perfectStreak = 0;
  return kind;
}

/* coins earned mid-run: counted now, flown to the counter, paid at the buzzer */
function earn(n, wx, wy){
  if(n <= 0) return;
  runCoins += n;
  const tgt = hudPoint($('runCoinEl').parentNode);
  if(!tgt){ runCoinsShown = runCoins; return; }
  const sx = w2sX(wx), sy = w2sY(wy);
  for(let i=0;i<n && i<8;i++){
    flyers.push({ kind:'coin', t: -0.1 - i*0.07, dur: 0.5 + Math.random()*0.12,
      x0: sx + (Math.random() - 0.5)*30, y0: sy + (Math.random() - 0.5)*18, x1: tgt.x, y1: tgt.y,
      n: i === Math.min(n, 8) - 1 ? n - i : 1 });
  }
}
/* points streak from the basket to the scoreboard, and the number waits for them */
function flyPoints(wx, wy, col, big){
  const tgt = hudPoint(scoreEl);
  if(!tgt) return;
  const sx = w2sX(wx), sy = w2sY(wy), n = big ? 9 : 5;
  for(let i=0;i<n;i++){
    flyers.push({ kind:'pt', t: -i*0.03, dur: 0.36 + Math.random()*0.1,
      x0: sx + (Math.random() - 0.5)*26, y0: sy + (Math.random() - 0.5)*20, x1: tgt.x, y1: tgt.y, col });
  }
  scoreHoldUntil = performance.now() + 330;
}

function drawFlyers(dt){
  for(let i=flyers.length-1;i>=0;i--){
    const f = flyers[i];
    f.t += dt;
    if(f.t < 0) continue;
    const k = f.t/f.dur;
    if(k >= 1){
      flyers.splice(i, 1);
      if(f.kind === 'coin'){
        runCoinsShown = Math.min(runCoins, runCoinsShown + f.n);
        const el = $('runCoinEl');
        el.textContent = runCoinsShown;
        const pill = el.parentNode;
        pill.classList.remove('got'); void pill.offsetWidth; pill.classList.add('got');
        AudioFX.beep(1568 + Math.random()*120, 0.05, 'square', 0.035);
      }
      continue;
    }
    if(f.kind === 'spark'){
      const e = 1 - (1 - k)*(1 - k);
      const x = f.x0 + (f.x1 - f.x0)*e, y = f.y0 + (f.y1 - f.y0)*e;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = f.col;
      ctx.save(); ctx.translate(x, y); ctx.rotate(k*5);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
      ctx.globalAlpha = 1;
      continue;
    }
    // ease-in along a lifted arc: hangs for a beat, then snaps home
    const e = k*k*(3 - 2*k), lift = f.kind === 'coin' ? 70 : 46;
    const mx = (f.x0 + f.x1)/2, my = Math.min(f.y0, f.y1) - lift;
    const u = 1 - e;
    const x = u*u*f.x0 + 2*u*e*mx + e*e*f.x1, y = u*u*f.y0 + 2*u*e*my + e*e*f.y1;
    if(f.kind === 'coin'){
      const r = 7.5 - 2*e;
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, r + 2.4, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(x - r*0.3, y - r*0.3, r*0.42, 0, Math.PI*2); ctx.fill();
    } else {
      const r = 5 - 2*e;
      if(f.px !== undefined){
        ctx.strokeStyle = f.col; ctx.lineWidth = r*1.3; ctx.lineCap = 'round'; ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      f.px = x; f.py = y;
    }
  }
  if(relFx){ relFx.t += dt; if(relFx.t > 0.75) relFx = null; }
}

/* the release verdict, pinned to the meter where the thumb was */
function drawRelease(mb){
  if(!relFx || state !== 'play') return;
  const k = relFx.t/0.75, y = mb.top + mb.h*(1 - relFx.p);
  const good = relFx.kind === 'perfect' || relFx.kind === 'good';
  const col = relFx.kind === 'perfect' ? '#ffc93c' : relFx.kind === 'good' ? '#2de2e6' : '#ff8f8f';
  const a = k < 0.7 ? 1 : 1 - (k - 0.7)/0.3;
  ctx.globalAlpha = a;
  // the frozen thumb
  ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(mb.x - 9, y - 5, mb.w + 18, 10, 5); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(mb.x - 6.6, y - 2.6, mb.w + 13.2, 5.2, 2.6); ctx.fill();
  if(relFx.kind === 'perfect'){
    const r = 10 + k*46;
    ctx.globalAlpha = a*(1 - k);
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 5*(1 - k) + 1;
    ctx.beginPath(); ctx.arc(mb.x + mb.w/2, y, r, 0, Math.PI*2); ctx.stroke();
    ctx.globalAlpha = a;
  }
  const pop = k < 0.14 ? 0.6 + 0.4*(k/0.14)*1.25 : 1;
  const txt = relFx.kind === 'perfect' ? (perfectStreak > 1 ? 'PERFECT ×' + perfectStreak : 'PERFECT!')
            : relFx.kind === 'good' ? 'GOOD' : relFx.kind === 'soft' ? 'TOO SOFT' : 'TOO HARD';
  const size = (relFx.kind === 'perfect' ? 21 : good ? 16 : 14)*pop;
  ctx.font = size + 'px Bungee, "Arial Black", sans-serif';
  ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size*0.3); ctx.strokeStyle = INK;
  const tx = mb.x + mb.w + 22, ty = y + size*0.36 - (good ? k*10 : 0);
  ctx.strokeText(txt, tx, ty);
  ctx.fillStyle = col; ctx.fillText(txt, tx, ty);
  ctx.globalAlpha = 1;
}

/* end screen: the final score counts up instead of just appearing */
let tallyRun = 0;
function tallyScore(el, to){
  const my = ++tallyRun, t0 = performance.now(), dur = Math.min(900, 280 + to*5);
  let lastTick = -1;
  const step = () => {
    if(my !== tallyRun) return;
    const k = Math.min(1, (performance.now() - t0)/dur);
    const v = Math.round(to*(1 - Math.pow(1 - k, 2.4)));
    el.textContent = v;
    const tick = Math.floor(k*14);
    if(tick !== lastTick && k < 1){ lastTick = tick; AudioFX.beep(520 + tick*46, 0.035, 'square', 0.03); }
    if(k < 1) setTimeout(step, 30);
    else { el.textContent = to; el.classList.remove('landed'); void el.offsetWidth; el.classList.add('landed'); }
  };
  step();
}

/* ── the rival on the sideline ───────────────────────────
   Whoever you are chasing stands courtside and watches. Pure theatre: it reads
   the score, it never touches it. */
const side = { r:null, mood:'idle', t:0, a:0 };
function sideTick(dt){
  if(state === 'play' && mode === 'duel' && Duel.foeRival){
    // a duel: the other player stands courtside for the whole game
    if(side.r !== Duel.foeRival){ side.r = Duel.foeRival; side.a = 0; side.mood = 'idle'; side.t = 0; }
    if(side.t > 0){ side.t -= dt; if(side.t <= 0) side.mood = 'idle'; }
    side.a = Math.min(1, side.a + dt*2.4);
    return;
  }
  if(state !== 'play' || mode !== 'classic' || tut){
    side.a = Math.max(0, side.a - dt*3);
    if(side.a <= 0) side.r = null;
    return;
  }
  if(side.t > 0){
    side.t -= dt;
    if(side.t <= 0) side.mood = side.mood === 'beaten' ? 'gone' : 'idle';
  }
  const want = RIVALS.find(x => x.score > Math.max(score, runStartBest)) || null;
  if(side.mood === 'beaten') return;
  if(side.mood === 'gone'){                       // beaten rival walks off, the next one steps up
    side.a -= dt*2.2;
    if(side.a <= 0){ side.a = 0; side.r = want; side.mood = 'idle'; }
    return;
  }
  if(side.r !== want){
    if(!side.r){ side.r = want; side.a = 0; }
    else if(side.mood === 'idle') side.mood = 'gone';
  }
  if(side.r) side.a = Math.min(1, side.a + dt*2.4);
}
function sideReact(mood, t){
  if(!side.r || side.mood === 'beaten' || side.mood === 'gone') return;
  side.mood = mood; side.t = t;
}
function sideBeaten(rv){
  if(side.r !== rv){ side.r = rv; side.a = 1; }
  side.mood = 'beaten'; side.t = 1.7;
}

/* seconds won by a basket pop on the time bar itself, so points and time never get mixed up */
function timeGainFx(n){
  const el = $('timeGain');
  if(!el) return;
  if(!n || isNaN(n)){ el.classList.remove('pop'); return; }   // clock already full: nothing was added
  el.classList.toggle('loss', n < 0);
  el.textContent = (n > 0 ? '+' : '−') + Math.abs(n) + ' SEC';
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
