/* ── v2 backdrop: golden-hour rooftop, painted as four parallax layers ──
   0 sky (fixed) · 1 far skyline · 2 near skyline · 3 the court itself.
   Each is rendered once offscreen; draw() slides them against the camera. */
function mulberry32(seed){
  return function(){
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed>>>15, 1|seed);
    t = t + Math.imul(t ^ t>>>7, 61|t) ^ t;
    return ((t ^ t>>>14)>>>0)/4294967296;
  };
}

const INK = '#1d1233';            // the one outline colour — everything in play wears it
const CREAM = '#fff3df';
const bgLayers = [0,1,2,3].map(() => document.createElement('canvas'));
const BG_PAR = [0, 0.22, 0.5, 1];  // how much each layer follows the camera
const bgCv = bgLayers[0];          // legacy name, kept so old references can't crash

/* camera: frames the shooter and the live hoop, eases between shots */
const cam = { x: 480, y: 270, z: 1, ready: false };
/* character moments, set by the game flow and played out by the renderer */
let celebT = 0, slumpT = 0, poseC = 0, lastDrawAt = 0;
let paintedCourt = '';

function paintBackdrop(){
  bgStars = false;
  const base = scaleF || 1;
  bgPaintedScale = base;
  paintedCourt = court;
  const s = Math.min(base*1.25, 2.6);          // headroom for camera zoom, capped for memory
  const res = [s*0.5, s*0.8, s, s];            // the sky is all gradients — half-res is plenty
  const cx = bgLayers.map((c, i) => {
    c.width = Math.round(W*res[i]); c.height = Math.round(H*res[i]);
    const b = c.getContext('2d');
    b.setTransform(res[i], 0, 0, res[i], 0, 0);
    b.clearRect(0, 0, W, H);
    return b;
  });
  const P = (COURTS[court] || COURTS.rooftop).paint;
  (P ? P.sky : paintSky)(cx[0], nightMode);
  (P ? P.far : paintFarCity)(cx[1], nightMode);
  (P ? P.near : paintNearCity)(cx[2], nightMode);
  (P ? P.court : paintCourt)(cx[3], nightMode);
  tintPage(cx[0], cx[3]);
}
/* Looks only: where the screen is wider than the game (a phone held sideways), the bars either side take
   a dimmed copy of the court's own sky and floor colours instead of a flat dark. */
function tintPage(sky, floor){
  try{
    // reading pixels back makes the browser finish all its drawing first (about 10 ms on a laptop, more on a
    // phone), so each court, day or night, is read once and remembered
    const memo = tintPage.memo || (tintPage.memo = {}), key = court + '|' + (nightMode ? 1 : 0) + '|' + LMODE;
    if(memo[key]){ document.body.style.background = memo[key]; return; }
    // read colours through a one-pixel scratch canvas, so the big backdrop layers are never read back
    // (reading a canvas directly can make the browser stop drawing it on the graphics card)
    if(!tintPage.pad) tintPage.pad = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const pad = tintPage.pad; pad.canvas.width = pad.canvas.height = 1;
    const px = (b, x, y) => {
      pad.setTransform(1, 0, 0, 1, 0, 0); pad.clearRect(0, 0, 1, 1);
      pad.drawImage(b.canvas, Math.round(x), Math.round(y), 1, 1, 0, 0, 1, 1);
      const d = pad.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
    };
    const dim = c => 'rgb(' + c.map((v, i) => Math.round(v*0.42 + [21, 12, 43][i]*0.58)).join(',') + ')';
    const sh = sky.canvas.height, fh = floor.canvas.height, f = FLOOR/H;
    const c0 = dim(px(sky, 1, 1)), c1 = dim(px(sky, 1, sh*f*0.55)), c2 = dim(px(sky, 1, sh*f - 3)), cf = dim(px(floor, 2, fh - 3));
    const pct = (f*100).toFixed(1) + '%';
    memo[key] = 'linear-gradient(to bottom, ' + c0 + ' 0%, ' + c1 + ' ' + (f*55).toFixed(1) + '%, ' + c2 + ' ' + pct + ', ' + cf + ' ' + pct + ', ' + cf + ' 100%)';
    document.body.style.background = memo[key];
  }catch(e){}
}

function paintSky(b, night){
  const port = LMODE === 'port';
  const g = b.createLinearGradient(0, 0, 0, FLOOR);
  if(night){
    g.addColorStop(0,'#090726'); g.addColorStop(0.4,'#15104a');
    g.addColorStop(0.75,'#2c1c6e'); g.addColorStop(1,'#56307f');
  } else {
    g.addColorStop(0,'#2b1a63'); g.addColorStop(0.32,'#6d2d8c');
    g.addColorStop(0.58,'#de4f7b'); g.addColorStop(0.8,'#ff8658'); g.addColorStop(1,'#ffcf70');
  }
  b.fillStyle = g; b.fillRect(0, 0, W, H);
  const R = mulberry32(11);
  const sunX = port ? W*0.56 : W*0.40, sunY = FLOOR - (port ? 190 : 96), sunR = port ? 74 : 84;
  if(night){
    bgStars = true;
    for(let i=0;i<140;i++){
      const x = R()*W, y = R()*FLOOR*0.6, a = 0.25 + R()*0.6, sz = R()<0.18 ? 2.2 : 1.3;
      b.globalAlpha = a; b.fillStyle = CREAM; b.fillRect(x, y, sz, sz);
    }
    b.globalAlpha = 1;
    const mg = b.createRadialGradient(sunX, sunY-60, 10, sunX, sunY-60, 170);
    mg.addColorStop(0,'rgba(200,190,255,0.35)'); mg.addColorStop(1,'rgba(200,190,255,0)');
    b.fillStyle = mg; b.fillRect(sunX-180, sunY-240, 360, 360);
    b.fillStyle = '#efeaff';
    b.beginPath(); b.arc(sunX, sunY-60, 40, 0, Math.PI*2); b.fill();
    b.fillStyle = '#d6cdf5';
    b.beginPath(); b.arc(sunX-12, sunY-68, 8, 0, Math.PI*2); b.fill();
    b.beginPath(); b.arc(sunX+13, sunY-48, 5, 0, Math.PI*2); b.fill();
    return;
  }
  // halftone burst around the sun — the screen-printed poster tell
  b.fillStyle = '#ffe9a8';
  const step = 15, reach = port ? 300 : 340;
  for(let gy = sunY - reach; gy < FLOOR; gy += step*0.866){
    const odd = Math.round((gy - sunY)/(step*0.866)) & 1;
    for(let gx = sunX - reach - (odd ? step/2 : 0); gx < sunX + reach; gx += step){
      const d = Math.hypot(gx - sunX, gy - sunY);
      if(d < sunR + 6 || d > reach) continue;
      const k = 1 - (d - sunR)/(reach - sunR);
      b.globalAlpha = (0.10 + 0.34*k)*clamp(gy/70, 0, 1);   // fades out toward the top edge
      b.beginPath(); b.arc(gx, gy, 0.8 + 4.6*k*k, 0, Math.PI*2); b.fill();
    }
  }
  b.globalAlpha = 1;
  const sg = b.createRadialGradient(sunX, sunY, sunR*0.6, sunX, sunY, sunR*2.4);
  sg.addColorStop(0,'rgba(255,236,170,0.75)'); sg.addColorStop(1,'rgba(255,200,120,0)');
  b.fillStyle = sg; b.fillRect(sunX - sunR*2.5, sunY - sunR*2.5, sunR*5, sunR*5);
  b.fillStyle = '#fff3c4';
  b.beginPath(); b.arc(sunX, sunY, sunR, 0, Math.PI*2); b.fill();
  // flat poster clouds: stacked capsules
  const cloud = (x, y, w, a) => {
    b.globalAlpha = a; b.fillStyle = '#ffd9b0';
    b.beginPath(); b.roundRect(x, y, w, 9, 5); b.fill();
    b.beginPath(); b.roundRect(x + w*0.18, y - 8, w*0.55, 9, 5); b.fill();
    b.beginPath(); b.roundRect(x - w*0.12, y + 8, w*0.7, 8, 4); b.fill();
    b.globalAlpha = 1;
  };
  cloud(W*0.08, FLOOR*0.30, W*0.22, 0.34);
  cloud(W*0.62, FLOOR*0.20, W*0.26, 0.28);
  cloud(W*0.70, FLOOR*0.50, W*0.18, 0.4);
}

function paintFarCity(b, night){
  const R = mulberry32(23), k = LMODE === 'port' ? 1.7 : 1;
  const g = b.createLinearGradient(0, FLOOR - 250*k, 0, FLOOR);
  if(night){ g.addColorStop(0,'#241a5c'); g.addColorStop(1,'#3d2678'); }
  else { g.addColorStop(0,'#a8437f'); g.addColorStop(1,'#f06d72'); }
  b.fillStyle = g;
  let x = -30;
  while(x < W + 30){
    const w = 44 + R()*70, h = (80 + R()*150)*k, top = FLOOR - h;
    b.fillRect(x, top, w, h + 60);
    const kind = R();
    if(kind < 0.25){ b.fillRect(x + w*0.25, top - 16*k, w*0.5, 16*k + 1); }           // stepped crown
    else if(kind < 0.4){ b.fillRect(x + w*0.48, top - 34*k, 3, 34*k + 1); }           // spire
    x += w + R()*10 - 4;
  }
}

function paintNearCity(b, night){
  const R = mulberry32(7), k = LMODE === 'port' ? 1.6 : 1;
  let x = -40;
  while(x < W + 40){
    const w = 62 + R()*96, h = (46 + R()*120)*k, top = FLOOR - h;
    const g = b.createLinearGradient(0, top, 0, FLOOR);
    if(night){ g.addColorStop(0,'#120c3a'); g.addColorStop(1,'#1f1452'); }
    else { g.addColorStop(0,'#4a2070'); g.addColorStop(1,'#7c2f7a'); }
    b.fillStyle = g;
    b.fillRect(x, top, w, h + 60);
    const prop = R();
    if(prop < 0.22){
      // water tower — the rooftop skyline's signature shape
      const tx = x + w*0.3;
      b.fillRect(tx, top - 30, 26, 20);
      b.beginPath(); b.moveTo(tx - 3, top - 30); b.lineTo(tx + 13, top - 42); b.lineTo(tx + 29, top - 30); b.fill();
      b.fillRect(tx + 3, top - 10, 3, 10); b.fillRect(tx + 20, top - 10, 3, 10);
    } else if(prop < 0.45){
      b.fillRect(x + w*0.62, top - 22, 3, 22); b.fillRect(x + w*0.62 - 6, top - 16, 15, 2);
    }
    b.fillStyle = night ? '#ffd98a' : '#ffd27a';
    for(let wy = top + 10; wy < FLOOR - 8; wy += 15){
      for(let wx = x + 8; wx < x + w - 10; wx += 14){
        const lit = R() < (night ? 0.5 : 0.2), al = 0.45 + R()*0.5;
        if(lit){ b.globalAlpha = al; b.fillRect(wx, wy, 6, 8); }
      }
    }
    b.globalAlpha = 1;
    x += w + R()*16 - 2;
  }
}

function paintCourt(b, night){
  const port = LMODE === 'port';
  const fh = H - FLOOR;
  // stair bulkhead behind the shooter: a dark block so the player always pops
  const bw = port ? 96 : 150, bh = port ? 150 : 132;
  b.fillStyle = night ? '#150d3a' : '#2f1a55';
  b.fillRect(-20, FLOOR - bh, bw + 20, bh);
  b.fillStyle = night ? '#221660' : '#46277a';
  b.fillRect(-20, FLOOR - bh, bw + 26, 9);
  b.fillStyle = night ? '#0d0828' : '#1f1140';
  b.fillRect(bw*0.34, FLOOR - bh*0.62, bw*0.36, bh*0.62);          // door
  b.fillStyle = '#ffcf70'; b.globalAlpha = night ? 0.9 : 0.75;
  b.fillRect(bw*0.34 + 5, FLOOR - bh*0.62 + 6, bw*0.36 - 10, 12);   // lit transom
  b.globalAlpha = 1;

  // chain-link fence along the back edge
  const fTop = FLOOR - (port ? 96 : 78), fBot = FLOOR - 20;
  b.save();
  b.beginPath(); b.rect(bw + 6, fTop, W, fBot - fTop); b.clip();
  b.strokeStyle = night ? 'rgba(190,180,255,0.20)' : 'rgba(255,243,223,0.26)';
  b.lineWidth = 1;
  b.beginPath();
  const span = fBot - fTop;
  for(let fx = bw - span; fx < W + span; fx += 11){
    b.moveTo(fx, fTop); b.lineTo(fx + span, fBot);
    b.moveTo(fx, fTop); b.lineTo(fx - span, fBot);
  }
  b.stroke();
  b.restore();
  b.strokeStyle = night ? '#2a1c66' : '#3d2168'; b.lineWidth = 4; b.lineCap = 'round';
  b.beginPath(); b.moveTo(bw + 6, fTop); b.lineTo(W + 10, fTop); b.stroke();
  for(let px = bw + 6; px < W + 20; px += (port ? 108 : 132)){
    b.beginPath(); b.moveTo(px, fTop - 4); b.lineTo(px, fBot); b.stroke();
  }

  // parapet wall with a sun-struck coping
  b.fillStyle = night ? '#150d3a' : '#2a1747';
  b.fillRect(0, FLOOR - 22, W, 22);
  b.fillStyle = night ? '#221660' : '#43246b';
  b.fillRect(0, FLOOR - 22, W, 6);
  b.fillStyle = night ? 'rgba(160,150,255,0.5)' : 'rgba(255,170,110,0.85)';
  b.fillRect(0, FLOOR - 23, W, 2);

  // string lights swooping from the bulkhead across the court
  const lx0 = bw - 4, ly0 = FLOOR - bh - 4;
  const swoops = port ? 2 : 3, lx1 = W + 30, ly1 = ly0 - (port ? 60 : 26);
  b.strokeStyle = night ? '#0d0828' : '#2a1747'; b.lineWidth = 1.6;
  const bulbs = [];
  for(let i=0;i<swoops;i++){
    const ax = lerp(lx0, lx1, i/swoops), ay = lerp(ly0, ly1, i/swoops);
    const bx2 = lerp(lx0, lx1, (i+1)/swoops), by2 = lerp(ly0, ly1, (i+1)/swoops);
    const mx = (ax + bx2)/2, my = (ay + by2)/2 + 30;
    b.beginPath(); b.moveTo(ax, ay); b.quadraticCurveTo(mx, my, bx2, by2); b.stroke();
    for(let t = 0.08; t < 1; t += 0.14){
      const u = 1 - t;
      bulbs.push([u*u*ax + 2*u*t*mx + t*t*bx2, u*u*ay + 2*u*t*my + t*t*by2]);
    }
    if(i > 0){ b.lineWidth = 3; b.beginPath(); b.moveTo(ax, ay - 6); b.lineTo(ax, ay + 4); b.stroke(); b.lineWidth = 1.6; }
  }
  const bulbCols = ['#ffe08a', '#ff8f6b', '#7af0e4', '#ffe08a'];
  bulbs.forEach(([x, y], i) => {
    const col = bulbCols[i % bulbCols.length];
    const gg = b.createRadialGradient(x, y + 4, 1, x, y + 4, night ? 20 : 13);
    gg.addColorStop(0, night ? 'rgba(255,230,160,0.6)' : 'rgba(255,230,160,0.42)');
    gg.addColorStop(1, 'rgba(255,230,160,0)');
    b.fillStyle = gg; b.fillRect(x - 22, y - 18, 44, 44);
    b.fillStyle = col;
    b.beginPath(); b.arc(x, y + 4, 3.1, 0, Math.PI*2); b.fill();
  });

  // the court: a painted mural, the way city art-courts are
  const fl = b.createLinearGradient(0, FLOOR, 0, H);
  fl.addColorStop(0, '#1cc0ad'); fl.addColorStop(1, '#0f8f8c');
  b.fillStyle = fl; b.fillRect(0, FLOOR, W, fh);
  b.save();
  b.beginPath(); b.rect(0, FLOOR, W, fh); b.clip();
  b.fillStyle = '#ff5d5d';                                   // coral key under the shooter
  b.beginPath();
  b.moveTo(L.SX - 86, FLOOR); b.lineTo(L.SX + 118, FLOOR);
  b.lineTo(L.SX + 150, H); b.lineTo(L.SX - 118, H); b.fill();
  b.fillStyle = '#ffc93c';                                   // centre sun
  b.beginPath(); b.ellipse(W*0.5, FLOOR + fh*0.62, W*(port ? 0.26 : 0.17), fh*0.52, 0, 0, Math.PI*2); b.fill();
  const tpx = LX + L.deepD;                                  // everything past here is worth three
  b.fillStyle = '#2c5fd6';
  b.beginPath(); b.moveTo(tpx, FLOOR); b.lineTo(W + 10, FLOOR); b.lineTo(W + 10, H); b.lineTo(tpx - 22, H); b.fill();
  b.strokeStyle = CREAM; b.lineWidth = 3.5;
  b.beginPath(); b.ellipse(W*0.5, FLOOR + fh*0.62, W*(port ? 0.26 : 0.17), fh*0.52, 0, 0, Math.PI*2); b.stroke();
  b.beginPath(); b.moveTo(tpx, FLOOR); b.lineTo(tpx - 22, H); b.stroke();
  b.beginPath(); b.moveTo(L.SX + 118, FLOOR); b.lineTo(L.SX + 150, H); b.stroke();
  b.fillStyle = INK; b.globalAlpha = 0.55;
  b.font = (port ? '15px' : '21px') + ' Bungee, "Arial Black", sans-serif';
  b.textAlign = 'center';
  b.fillText('BUZZER BEATER', W*0.5, FLOOR + fh*0.62 + (port ? 6 : 8));
  b.globalAlpha = 0.9; b.fillStyle = CREAM;
  b.font = (port ? '13px' : '15px') + ' Bungee, "Arial Black", sans-serif';
  b.textAlign = 'left';
  b.fillText('3 PTS', tpx + 12, FLOOR + fh*0.5 + 5);
  b.globalAlpha = 1;
  // depth: light catches the back edge, the front edge falls into shadow
  const sh = b.createLinearGradient(0, FLOOR, 0, H);
  sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.25, 'rgba(255,255,255,0)');
  sh.addColorStop(0.7, 'rgba(29,18,51,0)'); sh.addColorStop(1, 'rgba(29,18,51,0.34)');
  b.fillStyle = sh; b.fillRect(0, FLOOR, W, fh);
  if(night){ b.fillStyle = 'rgba(16,10,60,0.42)'; b.fillRect(0, FLOOR, W, fh); }
  b.restore();
  b.fillStyle = CREAM; b.fillRect(0, FLOOR - 1, W, 4);
}
paintBackdrop();
// repaint once the webfont arrives so the court text isn't stuck in the fallback
if(document.fonts) document.fonts.ready.then(paintBackdrop);
