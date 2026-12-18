'use strict';
/* ═══════════════════════════════════════════════════════════
   BUZZER BEATER — rooftop edition
   one-button arcade basketball · single file · no assets
   ═══════════════════════════════════════════════════════════ */

const GRAV = 1700, BALL_R = 13, RIM_R = 24;
const START_CLOCK = 24, MAX_CLOCK = 35;
const MAKES_PER_Q = 6;   // makes needed to advance a quarter (HUD pips + coaching text read this too)

/* Two world layouts sharing one physics/logic core.
   Landscape: the desktop rooftop. Portrait: one-handed phone court —
   shooter low-left, hoops climb the screen, steeper arcs. */
const LAYOUTS = {
  land: {
    W:960, H:540, FLOOR:470, LX:152, LY:352, SX:126,
    hoopX:[480,830], hoopY:[200,320],
    nearX:[490,600], nearY:[255,320], deepX:[700,830], deepY:[200,248],
    deepD:500, minMove:90, firstHoop:[520,300], angMax:1.27,
    VMIN:650, VMAX:1500,
    meter:{ x:58, top:240, h:180, w:15 },
    widthCss:'min(100vw, calc(100vh * 1.77778))', aspect:'16 / 9'
  },
  port: {
    W:540, H:960, FLOOR:870, LX:84, LY:760, SX:60,
    hoopX:[250,478], hoopY:[330,640],
    nearX:[240,330], nearY:[520,640], deepX:[400,478], deepY:[330,430],
    deepD:300, minMove:60, firstHoop:[300,560], angMax:1.35,
    VMIN:520, VMAX:1560,
    meter:{ x:30, top:470, h:200, w:14 },
    widthCss:'min(100vw, calc(100vh * 0.5625))', aspect:'9 / 16'
  }
};
let LMODE = 'land', L = LAYOUTS.land;
let W = L.W, H = L.H, FLOOR = L.FLOOR, LX = L.LX, LY = L.LY;
let VMIN = L.VMIN, VMAX = L.VMAX;

const stage  = document.getElementById('stage');
const cv     = document.getElementById('cv');
let ctx      = cv.getContext('2d');      // the locker borrows the pens by pointing this at its own canvas for a moment

if(!CanvasRenderingContext2D.prototype.roundRect){
  CanvasRenderingContext2D.prototype.roundRect = function(x,y,w,h,r){
    r = Math.min(r, w/2, h/2);
    this.moveTo(x+r,y); this.arcTo(x+w,y,x+w,y+h,r); this.arcTo(x+w,y+h,x,y+h,r);
    this.arcTo(x,y+h,x,y,r); this.arcTo(x,y,x+w,y,r); this.closePath();
    return this;
  };
}

const $ = id => document.getElementById(id);
const scoreEl = $('scoreEl'), clockEl = $('clockEl'), streakEl = $('streakEl'),
      bestEl = $('bestEl'), clockCell = $('clockCell');

const clamp = (v,a,b)=> v<a?a : v>b?b : v;
const lerp  = (a,b,t)=> a+(b-a)*t;
const rand  = (a,b)=> a+Math.random()*(b-a);   // cosmetic randomness only

/* gameplay randomness goes through rng so the Daily Challenge can seed it —
   every player gets the same hoops, wind, and modifiers on a given date */
let rng = Math.random;
const randG = (a,b)=> a+rng()*(b-a);
function hashSeed(str){
  let h = 1779033703 ^ str.length;
  for(let i=0;i<str.length;i++){ h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h<<13 | h>>>19; }
  return (h ^= h >>> 16) >>> 0;
}
const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
function dailyKey(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function dailyLabel(){ const d = new Date(); return MONTHS[d.getMonth()] + ' ' + d.getDate(); }

/* ── audio (all synthesized) ───────────────────────────── */
const AudioFX = {
  ctx:null, master:null, muted:false, crowdGain:null,
  chargeOsc:null, chargeGain:null, lastClank:0, noiseBuf:null,
  init(){
    if(this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    // master -> tone (world muffle for slow-mo) -> compressor (stack safety) -> out
    this.tone = this.ctx.createBiquadFilter();
    this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.tone.Q.value = 0.0001;
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12; this.comp.knee.value = 24; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.003; this.comp.release.value = 0.25;
    this.master.connect(this.tone);
    this.tone.connect(this.comp);
    this.comp.connect(this.ctx.destination);
    const len = 2 * this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let last = 0;
    for(let i=0;i<len;i++){ const w = Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.5; }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value = 480;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0;
    src.connect(lp); lp.connect(this.crowdGain); this.crowdGain.connect(this.master);
    src.start();
  },
  resume(){ if(this.ctx && !this.muted && this.ctx.state!=='running') this.ctx.resume(); },
  crowdBase(v){ if(this.ctx) this.crowdGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.6); },
  swell(amount){
    if(!this.ctx) return;
    const g = this.crowdGain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.02), t);
    g.linearRampToValueAtTime(Math.min(0.3, 0.06+amount), t+0.18);
    g.setTargetAtTime(0.05, t+0.45, 0.6);
  },
  beep(freq, dur, type, vol, slide){
    if(!this.ctx || this.muted || this.adHush) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type||'square';
    o.frequency.setValueAtTime(freq, t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq+slide), t+dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t+dur+0.05);
  },
  thump(vol){ this.beep(110, 0.12, 'sine', vol||0.25, -70); },
  clank(){
    if(!this.ctx) return;
    const t = this.ctx.currentTime;
    if(t - this.lastClank < 0.07) return;
    this.lastClank = t;
    this.beep(285, 0.16, 'triangle', 0.22, -40);
    this.beep(427, 0.09, 'square', 0.06, -60);
  },
  swish(){
    if(!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type='bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(1600, t);
    bp.frequency.exponentialRampToValueAtTime(380, t+0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t+0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t+0.34);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t+0.4);
  },
  jingle(mult, combo){
    const lift = Math.pow(1.0595, Math.min(combo || 0, 10)) * (1 + 0.03*Math.min(mult || 1, 5));
    [523.25, 659.25, 783.99].forEach((f,i)=>
      setTimeout(()=> this.beep(f*lift, 0.12, 'square', 0.08), i*70));
  },
  buzzer(){
    if(!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [178, 182].forEach(f=>{
      const o = this.ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=f;
      const lp = this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t+0.03);
      g.gain.setValueAtTime(0.16, t+0.85);
      g.gain.linearRampToValueAtTime(0.0001, t+0.95);
      o.connect(lp); lp.connect(g); g.connect(this.master);
      o.start(t); o.stop(t+1);
    });
  },
  tick(){ this.beep(950, 0.04, 'square', 0.05); },
  chargeStart(){
    if(!this.ctx || this.muted) return;
    this.chargeStop();
    const o = this.ctx.createOscillator(); o.type='sine'; o.frequency.value=160;
    const g = this.ctx.createGain(); g.gain.value=0;
    o.connect(g); g.connect(this.master); o.start();
    g.gain.setTargetAtTime(0.035, this.ctx.currentTime, 0.05);
    this.chargeOsc = o; this.chargeGain = g;
  },
  chargeUpdate(p){ if(this.chargeOsc) this.chargeOsc.frequency.value = 160 + p*620; },
  chargeStop(){
    if(!this.chargeOsc) return;
    const o = this.chargeOsc, g = this.chargeGain;
    g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
    setTimeout(()=>{ try{ o.stop(); }catch(e){} }, 150);
    this.chargeOsc = null; this.chargeGain = null;
  },
  /* world muffle: pulls the master lowpass down so everything (music too)
     goes underwater during buzzer-beater slow-mo; fast=true snaps open */
  muffle(on, fast){
    if(!this.ctx) return;
    const t = this.ctx.currentTime, f = this.tone.frequency;
    f.cancelScheduledValues(t);
    if(on){ f.setTargetAtTime(420, t, 0.15); }
    else if(fast){ f.setValueAtTime(Math.max(f.value, 100), t); f.exponentialRampToValueAtTime(18000, t+0.06); }
    else { f.setTargetAtTime(18000, t, 0.2); }
  },
  noiseHit(rate, filterType, filterF, q, vol, dur){
    // shared one-shot noise voice for foley
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.playbackRate.value = rate;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = filterF; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t+0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random()*1.5); src.stop(t+dur+0.05);
  },
  bounce(impact){
    if(!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if(t - (this.lastBounce || 0) < 0.06) return;
    this.lastBounce = t;
    const f0 = (90 + 60*impact) * (0.94 + Math.random()*0.12);
    this.beep(f0, 0.1 + 0.05*impact, 'sine', 0.05 + 0.25*impact, -f0*0.55);
    this.noiseHit(1.2, 'bandpass', 700, 1, (0.05 + 0.25*impact)*0.3, 0.02);
  },
  boardThud(impact){
    if(!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if(t - (this.lastBoard || 0) < 0.07) return;
    this.lastBoard = t;
    this.beep(180, 0.12, 'sine', 0.18*impact, -90);
    this.noiseHit(0.8, 'bandpass', 350, 0.8, 0.10, 0.06);
    this.beep(520, 0.04, 'square', 0.03);   // faint glass ring
  },
  netSnap(){
    if(!this.ctx || this.muted) return;
    this.noiseHit(2.0, 'highpass', 2500, 1, 0.18, 0.08);
    this.beep(2800, 0.06, 'sine', 0.04, -1200);
  },
  whoosh(p){
    if(!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.playbackRate.value = 1.5;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(600 + 900*p, t);
    bp.frequency.exponentialRampToValueAtTime((600 + 900*p)*1.5, t+0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + 0.10*p, t+0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t+0.22);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t, Math.random()*1.5); src.stop(t+0.3);
  },
  /* brass-style announcer hit: detuned saw stack with a pitch scoop into a
     blooming lowpass — the NBA Jam energy without speech */
  brassHit(tOff, freqs, dur, peak, opts){
    if(!this.ctx || this.muted) return;
    opts = opts || {};
    const t = this.ctx.currentTime + (tOff || 0);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.exponentialRampToValueAtTime(opts.lpEnd || 2400, t+0.04);
    lp.frequency.setTargetAtTime(700, t+0.05, dur/3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t+0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    lp.connect(g); g.connect(this.master);
    for(const f of freqs){
      for(const det of [-7, 7]){
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = det;
        o.frequency.setValueAtTime(f/1.09, t);
        o.frequency.exponentialRampToValueAtTime(f, t+0.05);
        if(opts.fall) o.frequency.setTargetAtTime(f*0.97, t+dur-0.15, 0.08);
        o.connect(lp);
        o.start(t); o.stop(t+dur+0.05);
      }
    }
    if(opts.sub){
      const o = this.ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(opts.sub, t);
      if(opts.subDrop) o.frequency.exponentialRampToValueAtTime(opts.subDrop, t+dur*0.8);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.exponentialRampToValueAtTime(opts.subVol || 0.15, t+0.01);
      sg.gain.exponentialRampToValueAtTime(0.0001, t+dur*0.8);
      o.connect(sg); sg.connect(this.master);
      o.start(t); o.stop(t+dur);
    }
    if(opts.crash) this.crashAt(t, opts.crashDur || 0.4, opts.crash);
  },
  crashAt(t, dur, vol){
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.playbackRate.value = 2;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t+0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    src.connect(hp); hp.connect(g); g.connect(this.master);
    src.start(t, Math.random()*1.5); src.stop(t+dur+0.1);
  },
  clapLayer(tOff, dur){
    if(!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (tOff || 0);
    for(let i=0;i<12;i++){
      const t = t0 + Math.random()*dur*(0.3 + 0.7*(i/12));
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.playbackRate.value = 2;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.04 + Math.random()*0.04, t+0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t+0.03);
      src.connect(bp); bp.connect(g); g.connect(this.master);
      src.start(t, Math.random()*1.8); src.stop(t+0.06);
    }
  },
  /* escalating callout stingers: each tier = more hits, more voices, more bass */
  stinger(streakN){
    if(!this.ctx || this.muted) return;
    const norm = n => 0.5/Math.sqrt(n);
    if(streakN === 2){
      this.brassHit(0, [220, 329.63, 440], 0.25, norm(3)*0.8);
    } else if(streakN === 3){
      this.brassHit(0, [196, 293.66, 392], 0.18, norm(3)*0.9);
      this.brassHit(0.16, [220, 329.63, 440, 523.25], 0.4, norm(4)*0.9,
        { sub:110, subVol:0.12, crash:0.06, crashDur:0.3 });
    } else if(streakN === 5){
      this.brassHit(0, [220, 329.63, 440], 0.14, norm(3));
      this.brassHit(0.13, [196, 293.66, 392], 0.14, norm(3));
      this.brassHit(0.26, [220, 329.63, 440, 523.25, 659.25], 0.6, norm(5),
        { lpEnd:2800, sub:130, subDrop:55, subVol:0.16, crash:0.08, crashDur:0.5 });
    } else if(streakN === 7){
      this.brassHit(0, [220, 329.63, 440], 0.12, norm(3));
      this.brassHit(0.12, [220, 329.63, 440], 0.12, norm(3));
      this.brassHit(0.24, [220, 329.63, 440], 0.12, norm(3));
      this.brassHit(0.36, [220, 329.63, 440, 554.37, 659.25], 1.0, norm(5)*1.1,
        { lpEnd:3000, sub:55, subVol:0.18, crash:0.09, crashDur:0.7, fall:true });
      this.beep(70, 0.5, 'sine', 0.2, -30);   // timpani boom
    } else if(streakN >= 10){
      this.brassHit(0, [174.61, 261.63, 349.23], 0.18, norm(3));
      this.brassHit(0.18, [196, 293.66, 392], 0.18, norm(3));
      this.brassHit(0.36, [220, 329.63, 440, 554.37, 659.25, 880], 1.2, norm(6)*1.2,
        { lpEnd:3200, sub:55, subVol:0.2, crash:0.10, crashDur:1.0, fall:true });
      this.clapLayer(0.4, 1.2);
    }
  },
  /* synthesized crowd reactions: formant-swept noise + detuned choir.
     Pitch contour + density sells it — rises thrill, falls deflate. */
  crowdVox(kind){
    if(!this.ctx || this.muted) return;
    const prio = { aah:1, ooh:2, groan:2, roar:3, bigroar:4, gasp:5 }[kind];
    const t = this.ctx.currentTime;
    if(t - (this.lastVox || 0) < 0.25 && (this.lastVoxPrio || 0) >= prio) return;
    this.lastVox = t; this.lastVoxPrio = prio;
    const P = {
      ooh:    { dur:0.7, vol:0.22, f:[[400,280,6],[800,600,8]],   voiced:{n:4,  f0:220, f1:175, type:'triangle', vol:0.05} },
      aah:    { dur:0.9, vol:0.18, f:[[600,750,5],[1100,1300,5]] },
      roar:   { dur:1.4, vol:0.28, f:[[650,800,5],[1200,1400,5]], voiced:{n:6,  f0:115, f1:125, type:'sawtooth', vol:0.04} },
      bigroar:{ dur:2.0, vol:0.35, f:[[650,820,5],[1200,1450,5]], voiced:{n:10, f0:110, f1:122, type:'sawtooth', vol:0.045} },
      gasp:   { dur:0.3, vol:0.16, f:[[1500,1900,2]] },
      groan:  { dur:1.0, vol:0.20, f:[[500,320,5],[900,580,6]],   voiced:{n:5,  f0:180, f1:120, type:'triangle', vol:0.05} },
    }[kind];
    const vg = this.ctx.createGain();
    vg.gain.setValueAtTime(0.0001, t);
    vg.gain.exponentialRampToValueAtTime(P.vol, t+0.06);
    vg.gain.setValueAtTime(P.vol, t+0.2);
    vg.gain.setTargetAtTime(0.0001, t+0.21, P.dur/2.5);
    vg.connect(this.master);
    for(const fm of P.f){
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.playbackRate.value = 0.9;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = fm[2];
      bp.frequency.setValueAtTime(fm[0], t);
      bp.frequency.setTargetAtTime(fm[1], t, P.dur/3);
      src.connect(bp); bp.connect(vg);
      src.start(t, Math.random()*1.5); src.stop(t + P.dur + 0.3);
    }
    if(P.voiced){
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
      const vv = this.ctx.createGain(); vv.gain.value = P.voiced.vol;
      lp.connect(vv); vv.connect(vg);
      for(let i=0;i<P.voiced.n;i++){
        const o = this.ctx.createOscillator();
        o.type = P.voiced.type;
        const base = 90 + Math.random()*50;
        o.frequency.setValueAtTime(base * P.voiced.f0/110, t);
        o.frequency.setTargetAtTime(base * P.voiced.f1/110, t, P.dur/3);
        o.detune.value = (Math.random()-0.5)*80;
        o.connect(lp);
        o.start(t); o.stop(t + P.dur + 0.3);
      }
    }
  },
  goldChing(){
    if(!this.ctx || this.muted) return;
    this.beep(1568, 0.09, 'sine', 0.05);
    setTimeout(() => { if(this.ctx && !this.muted) this.beep(2093, 0.1, 'sine', 0.05); }, 50);
    this.noiseHit(2.2, 'highpass', 6000, 1, 0.06, 0.3);
  },
  toggleMute(){
    this.muted = !this.muted;
    if(this.master && this.ctx){
      // cancel in-flight gain automation (BB freeze dip) so mute always wins
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime);
    } else if(this.master){
      this.master.gain.value = this.muted ? 0 : 0.8;
    }
    if(this.ctx){
      if(this.muted) this.ctx.suspend();
      else if(state !== 'pause') this.ctx.resume();
    }
    return this.muted;
  }
};

/* ── lo-fi rooftop beat (all synthesized, ~84 BPM, 4-bar loop) ── */
const Music = {
  enabled: true, timer: null, step: 0, nextT: 0, gain: null, duck: 1,
  intensity: 2, targetIntensity: 2,   // stems follow the score multiplier
  STEP: 60/84/4,
  BARS: [
    { bass: 55.00, chord: [220.00, 261.63, 329.63, 392.00] },  // Am7
    { bass: 43.65, chord: [174.61, 220.00, 261.63, 329.63] },  // Fmaj7
    { bass: 65.41, chord: [196.00, 261.63, 329.63, 392.00] },  // C-ish
    { bass: 49.00, chord: [196.00, 246.94, 293.66, 369.99] },  // G6-ish
  ],
  start(){
    if(!AudioFX.ctx || this.timer) return;
    this.gain = AudioFX.ctx.createGain();
    this.gain.gain.value = this.enabled ? 0.16 : 0;
    this.gain.connect(AudioFX.master);
    this.nextT = AudioFX.ctx.currentTime + 0.1;
    this.timer = setInterval(()=> this.tick(), 120);
  },
  tick(){
    if(!AudioFX.ctx) return;
    const ct = AudioFX.ctx.currentTime;
    if(this.nextT < ct) this.nextT = ct + 0.05;  // skip missed steps after a long suspend
    while(this.nextT < ct + 0.35){
      this.schedule(this.step, this.nextT);
      this.step = (this.step + 1) % 64;
      this.nextT += this.STEP;
    }
  },
  note(freq, t, dur, type, vol, filterF){
    const c = AudioFX.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if(filterF){ const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterF; o.connect(f); node = f; }
    node.connect(g); g.connect(this.gain);
    o.start(t); o.stop(t + dur + 0.05);
  },
  hat(t, dur, vol){
    const c = AudioFX.ctx;
    const src = c.createBufferSource(); src.buffer = AudioFX.noiseBuf;
    src.playbackRate.value = 1.8;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.gain);
    src.start(t, Math.random()*1.5); src.stop(t + dur + 0.05);
  },
  snare(t){
    const c = AudioFX.ctx;
    const src = c.createBufferSource(); src.buffer = AudioFX.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    src.connect(f); f.connect(g); g.connect(this.gain);
    src.start(t, Math.random()*1.5); src.stop(t + 0.2);
    this.note(190, t, 0.07, 'triangle', 0.07);
  },
  kick(t){
    const c = AudioFX.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.gain);
    o.start(t); o.stop(t + 0.3);
  },
  setIntensity(n){ this.targetIntensity = clamp(n, 0, 4); },
  schedule(s, t){
    const B = this.BARS[(s/16)|0], st = s % 16;
    // commit intensity on musical boundaries: rises at the bar, drops at the half-bar
    if(st === 0) this.intensity = this.targetIntensity;
    else if(st === 8 && this.targetIntensity < this.intensity) this.intensity = this.targetIntensity;
    const lv = this.intensity;
    if(st === 0 || st === 10) this.kick(t);
    if(lv >= 4 && st === 6) this.kick(t);   // ghost kick
    if(lv >= 2 && (st === 4 || st === 12)) this.snare(t);
    if(lv >= 1 && st % 2 === 0) this.hat(t + (st % 4 === 2 ? 0.034 : 0), 0.035, st % 4 === 0 ? 0.05 : 0.09);
    if(lv >= 3 && st >= 8 && st % 2 === 1) this.hat(t + 0.034, 0.03, 0.04);   // back-half 16ths
    if(st === 0 || st === 7) this.note(B.bass, t, st === 0 ? 0.5 : 0.28, 'triangle', 0.2, 700);
    if(lv >= 3 && st === 11) this.note(B.bass*2, t, 0.14, 'triangle', 0.12, 900);   // octave pop
    if(lv >= 2 && st === 0) for(const f of B.chord)
      this.note(f * (1 + (Math.random()-0.5)*0.004), t + 0.01, 1.9, 'triangle', 0.04, 1300);
    if(lv >= 3 && st === 8) for(const f of B.chord)
      this.note(f * (1 + (Math.random()-0.5)*0.004), t + 0.01, 0.9, 'triangle', 0.02, 1300);
    if(lv >= 4 && st % 2 === 0)
      this.note(B.chord[(st/2) % 4] * 2, t + (st % 4 === 2 ? 0.034 : 0), 0.14, 'square', 0.04, 2200);
  },
  setEnabled(on){
    this.enabled = on;
    try{ localStorage.setItem('bbMusic', on ? '1' : '0'); }catch(e){}
    if(this.gain && AudioFX.ctx) this.gain.gain.setTargetAtTime(on ? 0.16*this.duck : 0.0001, AudioFX.ctx.currentTime, 0.1);
    $('musicBtn').classList.toggle('off', !on);
  },
  setDuck(d){
    if(this.duck === d) return;
    this.duck = d;
    if(this.gain && this.enabled && AudioFX.ctx) this.gain.gain.setTargetAtTime(0.16*d, AudioFX.ctx.currentTime, 0.25);
  }
};
try{ Music.enabled = localStorage.getItem('bbMusic') !== '0'; }catch(e){}

/* ── canvas sizing ─────────────────────────────────────── */
let scaleF = 1, bgPaintedScale = 0, nightMode = false;
function resize(){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = stage.clientWidth, ch = stage.clientHeight;
  cv.width = Math.round(cw*dpr); cv.height = Math.round(ch*dpr);
  scaleF = cv.width / W;
  if(bgPaintedScale > 0 && Math.abs(scaleF - bgPaintedScale) > 0.1) paintBackdrop();
}
/* Tall phones: the 540×960 playfield keeps its exact size and rules, and the spare height becomes extra sky
   above it (SKYPAD, in game units). It is a view-only offset: game logic never reads it, so it can change
   at any moment (rotating, the browser's address bar sliding away) without touching a run. */
let SKYPAD = 0;
function setSkyPad(){
  // tall phones get up to 300 units of sky; 16:10, 3:2 and 4:3 screens held sideways get up to 180
  const want = Math.round(W * window.innerHeight / Math.max(1, window.innerWidth)) - H;
  const pad = Math.max(0, Math.min(LMODE === 'port' ? 300 : 180, want));
  SKYPAD = pad;
  const vh = H + pad;
  // sized from the visible height in pixels, so a phone browser's address bar never hides the floor
  stage.style.width = 'min(100vw, ' + Math.ceil(window.innerHeight * W / vh) + 'px)';
  stage.style.aspectRatio = W + ' / ' + vh;
}
function pickLayoutMode(){ return window.innerHeight > window.innerWidth ? 'port' : 'land'; }
function applyLayout(mode){
  if(typeof cam !== 'undefined') cam.ready = false;
  LMODE = mode; L = LAYOUTS[mode];
  W = L.W; H = L.H; FLOOR = L.FLOOR; LX = L.LX; LY = L.LY;
  VMIN = L.VMIN; VMAX = L.VMAX;
  setSkyPad();
  stage.classList.toggle('portrait', mode === 'port');
  vCacheMap = {};
  skyTintGrad = null;
  resize();          // scaleF first, so the backdrop paints at the right resolution
  paintBackdrop();
  buildAmbient();
}
window.addEventListener('resize', () => {
  setSkyPad();
  resize();
  const m = pickLayoutMode();
  if(m !== LMODE && state !== 'play' && state !== 'pause'){
    applyLayout(m);
    hoop.x = hoop.tx = L.firstHoop[0]; hoop.ry = hoop.try = L.firstHoop[1];
    hoop2 = null; fadingHoops.length = 0;
    // a recorded replay is in the old coordinate space — drop it
    bestShot = null; replayT = 0;
    $('overOverlay').classList.remove('replay');
    newBall();
  }
});
resize();

