/* ── courts: the four you unlock on the rival ladder ───────────────────
   Each court paints the same four layers the rooftop does (sky · far · near ·
   court) from W, H, FLOOR and LMODE, so the camera, physics and HUD never know
   the difference. Everything here runs once per repaint, never per frame. */

function nightOver(b, a){
  // GOD MODE dusk: tint only what this layer already painted
  b.save();
  b.globalCompositeOperation = 'source-atop';
  b.fillStyle = 'rgba(14,9,58,' + a + ')';
  b.fillRect(0, 0, W, H);
  b.restore();
}
function flatCloud(b, x, y, w, col, a){
  b.globalAlpha = a; b.fillStyle = col;
  b.beginPath(); b.roundRect(x, y, w, 10, 5); b.fill();
  b.beginPath(); b.roundRect(x + w*0.18, y - 9, w*0.55, 10, 5); b.fill();
  b.beginPath(); b.roundRect(x - w*0.12, y + 9, w*0.7, 9, 4); b.fill();
  b.globalAlpha = 1;
}
function halftone(b, cx, cy, r0, reach, col, aMax){
  b.fillStyle = col;
  const step = 15;
  for(let gy = cy - reach; gy < cy + reach; gy += step*0.866){
    const odd = Math.round((gy - cy)/(step*0.866)) & 1;
    for(let gx = cx - reach - (odd ? step/2 : 0); gx < cx + reach; gx += step){
      const d = Math.hypot(gx - cx, gy - cy);
      if(d < r0 + 6 || d > reach) continue;
      const k = 1 - (d - r0)/(reach - r0);
      b.globalAlpha = aMax*(0.25 + 0.75*k)*clamp(gy/70, 0, 1);   // fades out toward the top edge, so extra sky above joins cleanly
      b.beginPath(); b.arc(gx, gy, 0.8 + 4.6*k*k, 0, Math.PI*2); b.fill();
    }
  }
  b.globalAlpha = 1;
}
let bgStars = false;                // the current backdrop has a starry sky (the renderer carries it into extra sky)
function nightStars(b, n){
  bgStars = true;
  const R = mulberry32(11);
  b.fillStyle = '#fff3df';
  for(let i=0;i<n;i++){
    const x = R()*W, y = R()*FLOOR*0.62, sz = R() < 0.18 ? 2.2 : 1.3;
    b.globalAlpha = 0.25 + R()*0.6; b.fillRect(x, y, sz, sz);
  }
  b.globalAlpha = 1;
}
/* the painted floor every court shares: key under the shooter, centre mark,
   and the three-point zone that starts exactly where threes start */
function floorMural(b, o){
  const port = LMODE === 'port', fh = H - FLOOR;
  const fl = b.createLinearGradient(0, FLOOR, 0, H);
  fl.addColorStop(0, o.base[0]); fl.addColorStop(1, o.base[1]);
  b.fillStyle = fl; b.fillRect(0, FLOOR, W, fh);
  b.save();
  b.beginPath(); b.rect(0, FLOOR, W, fh); b.clip();
  const tpx = LX + L.deepD;
  const cxm = W*0.5, cym = FLOOR + fh*0.62, rx = W*(port ? 0.26 : 0.17), ry = fh*0.52;
  const zones = () => {
    if(o.key){
      b.fillStyle = o.key;
      b.beginPath(); b.moveTo(L.SX - 86, FLOOR); b.lineTo(L.SX + 118, FLOOR);
      b.lineTo(L.SX + 150, H); b.lineTo(L.SX - 118, H); b.fill();
    }
    if(o.mid){ b.fillStyle = o.mid; b.beginPath(); b.ellipse(cxm, cym, rx, ry, 0, 0, Math.PI*2); b.fill(); }
    if(o.deep){
      b.fillStyle = o.deep;
      b.beginPath(); b.moveTo(tpx, FLOOR); b.lineTo(W + 10, FLOOR); b.lineTo(W + 10, H); b.lineTo(tpx - 22, H); b.fill();
    }
  };
  zones();
  if(o.seams){
    // boards or slabs: seams bunch up toward the back edge, the cheap way to say "depth"
    b.strokeStyle = o.seams; b.lineWidth = 1.2;
    const rows = 6, R = mulberry32(o.seed || 5);
    for(let i=1;i<rows;i++){
      const y = FLOOR + fh*Math.pow(i/rows, 1.5);
      b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke();
    }
    for(let i=0;i<rows;i++){
      const y0 = FLOOR + fh*Math.pow(i/rows, 1.5), y1 = FLOOR + fh*Math.pow((i+1)/rows, 1.5);
      for(let x = R()*60; x < W; x += 70 + R()*90){
        b.beginPath(); b.moveTo(x, y0); b.lineTo(x - (y1 - y0)*0.25, y1); b.stroke();
      }
    }
  }
  const lines = (col, w, a) => {
    b.strokeStyle = col; b.lineWidth = w; b.globalAlpha = a;
    b.beginPath(); b.ellipse(cxm, cym, rx, ry, 0, 0, Math.PI*2); b.stroke();
    b.beginPath(); b.moveTo(tpx, FLOOR); b.lineTo(tpx - 22, H); b.stroke();
    b.beginPath(); b.moveTo(L.SX + 118, FLOOR); b.lineTo(L.SX + 150, H); b.stroke();
    b.globalAlpha = 1;
  };
  if(o.glow){ lines(o.glow, 14, 0.16); lines(o.glow, 8, 0.25); }
  lines(o.line, 3.5, 1);
  b.fillStyle = o.text; b.globalAlpha = o.textA || 0.55;
  b.font = (port ? '15px' : '21px') + ' Bungee, "Arial Black", sans-serif';
  b.textAlign = 'center';
  b.fillText(o.word || 'BUZZER BEATER', cxm, cym + (port ? 6 : 8));
  b.globalAlpha = 0.9; b.fillStyle = o.line;
  b.font = (port ? '13px' : '15px') + ' Bungee, "Arial Black", sans-serif';
  b.textAlign = 'left';
  b.fillText(o.deepWord || '3 PTS', tpx + 12, FLOOR + fh*0.5 + 5);
  b.globalAlpha = 1;
  const sh = b.createLinearGradient(0, FLOOR, 0, H);
  sh.addColorStop(0, 'rgba(255,255,255,' + (o.shine === undefined ? 0.16 : o.shine) + ')');
  sh.addColorStop(0.25, 'rgba(255,255,255,0)');
  sh.addColorStop(0.7, 'rgba(29,18,51,0)'); sh.addColorStop(1, 'rgba(29,18,51,0.34)');
  b.fillStyle = sh; b.fillRect(0, FLOOR, W, fh);
  if(o.night){ b.fillStyle = 'rgba(16,10,60,0.42)'; b.fillRect(0, FLOOR, W, fh); }
  b.restore();
  b.fillStyle = o.line; b.fillRect(0, FLOOR - 1, W, 4);
}
function chainLink(b, x0, top, bot, col, post, gap){
  b.save();
  b.beginPath(); b.rect(x0, top, W, bot - top); b.clip();
  b.strokeStyle = col; b.lineWidth = 1;
  b.beginPath();
  const span = bot - top;
  for(let fx = x0 - span; fx < W + span; fx += 11){
    b.moveTo(fx, top); b.lineTo(fx + span, bot);
    b.moveTo(fx, top); b.lineTo(fx - span, bot);
  }
  b.stroke();
  b.restore();
  b.strokeStyle = post; b.lineWidth = 4; b.lineCap = 'round';
  b.beginPath(); b.moveTo(x0, top); b.lineTo(W + 10, top); b.stroke();
  for(let px = x0; px < W + 20; px += gap){
    b.beginPath(); b.moveTo(px, top - 4); b.lineTo(px, bot); b.stroke();
  }
}

/* ── THE CAGE: a midday city playground ────────────── */
const STREET = {
  sky(b, night){
    const port = LMODE === 'port';
    const g = b.createLinearGradient(0, 0, 0, FLOOR);
    if(night){ g.addColorStop(0,'#0a0a33'); g.addColorStop(0.6,'#1b2a6b'); g.addColorStop(1,'#3a4f9a'); }
    else { g.addColorStop(0,'#1f8fe8'); g.addColorStop(0.6,'#6ec6f7'); g.addColorStop(1,'#d2f0ff'); }
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    if(night){ nightStars(b, 120); return; }
    const sx = W*0.78, sy = FLOOR*(port ? 0.2 : 0.22);
    halftone(b, sx, sy, 46, 230, '#ffffff', 0.3);
    b.fillStyle = '#fffbe0'; b.beginPath(); b.arc(sx, sy, 46, 0, Math.PI*2); b.fill();
    flatCloud(b, W*0.06, FLOOR*0.22, W*0.24, '#ffffff', 0.85);
    flatCloud(b, W*0.46, FLOOR*0.4, W*0.2, '#ffffff', 0.7);
    flatCloud(b, W*0.74, FLOOR*0.56, W*0.22, '#ffffff', 0.6);
  },
  far(b, night){
    const R = mulberry32(31), k = LMODE === 'port' ? 1.7 : 1;
    const g = b.createLinearGradient(0, FLOOR - 240*k, 0, FLOOR);
    g.addColorStop(0, '#7fb6e6'); g.addColorStop(1, '#a8d3f2');
    b.fillStyle = g;
    let x = -30;
    while(x < W + 30){
      const w = 50 + R()*70, h = (90 + R()*140)*k;
      b.fillRect(x, FLOOR - h, w, h + 70);
      if(R() < 0.3) b.fillRect(x + w*0.3, FLOOR - h - 14*k, w*0.4, 14*k + 1);
      x += w + R()*12 - 3;
    }
    if(night) nightOver(b, 0.6);
  },
  near(b, night){
    const R = mulberry32(17), k = LMODE === 'port' ? 1.6 : 1;
    const walls = [['#c9563c','#a8412f'], ['#d98a4a','#b86a35'], ['#b5493f','#8f3530'], ['#e0b070','#c08c50']];
    let x = -40;
    while(x < W + 40){
      const w = 80 + R()*90, h = (70 + R()*110)*k, top = FLOOR - h;
      const [c0, c1] = walls[(R()*walls.length)|0];
      const g = b.createLinearGradient(0, top, 0, FLOOR);
      g.addColorStop(0, c0); g.addColorStop(1, c1);
      b.fillStyle = g; b.fillRect(x, top, w, h + 70);
      b.fillStyle = 'rgba(29,18,51,0.28)'; b.fillRect(x, top, w, 7);           // cornice
      if(R() < 0.35){                                                          // rooftop water tank
        b.fillStyle = '#6b4a3a'; b.fillRect(x + w*0.55, top - 26, 22, 18);
        b.fillRect(x + w*0.55 + 3, top - 8, 3, 8); b.fillRect(x + w*0.55 + 16, top - 8, 3, 8);
      }
      for(let wy = top + 18; wy < FLOOR - 14; wy += 26){
        for(let wx = x + 12; wx < x + w - 16; wx += 24){
          b.fillStyle = (night ? R() < 0.5 : R() < 0.15) ? '#ffe08a' : '#3d2a55';
          b.fillRect(wx, wy, 11, 15);
          b.fillStyle = 'rgba(255,243,223,0.5)'; b.fillRect(wx - 1, wy + 15, 13, 2);   // sill
        }
      }
      x += w + R()*10 - 2;
    }
    if(night) nightOver(b, 0.55);
  },
  court(b, night){
    const port = LMODE === 'port';
    // a tagged handball wall behind the shooter
    const bw = port ? 100 : 156, bh = port ? 160 : 140;
    b.fillStyle = '#3a3360'; b.fillRect(-20, FLOOR - bh, bw + 20, bh);
    b.fillStyle = '#4b437a'; b.fillRect(-20, FLOOR - bh, bw + 24, 8);
    b.save(); b.beginPath(); b.rect(-20, FLOOR - bh + 8, bw + 20, bh); b.clip();
    b.lineCap = 'round'; b.lineJoin = 'round';
    const tag = (col, w) => {                              // a spray-painted crown: sharp points, flat base
      b.strokeStyle = col; b.lineWidth = w;
      const X = f => bw*f, Y = f => FLOOR - bh*f;
      b.beginPath();
      b.moveTo(X(0.14), Y(0.34)); b.lineTo(X(0.10), Y(0.74)); b.lineTo(X(0.32), Y(0.52));
      b.lineTo(X(0.50), Y(0.84)); b.lineTo(X(0.68), Y(0.52)); b.lineTo(X(0.90), Y(0.74));
      b.lineTo(X(0.86), Y(0.34)); b.closePath();
      b.stroke();
    };
    tag('#1d1233', 14); tag('#ff5d5d', 8);
    b.fillStyle = '#7af0e4';
    b.beginPath(); b.arc(bw*0.30, FLOOR - bh*0.18, 6, 0, Math.PI*2); b.fill();
    b.beginPath(); b.arc(bw*0.50, FLOOR - bh*0.16, 7, 0, Math.PI*2); b.fill();
    b.beginPath(); b.arc(bw*0.70, FLOOR - bh*0.18, 6, 0, Math.PI*2); b.fill();
    b.restore();
    // the cage: tall chain-link all the way round
    const fTop = FLOOR - (port ? 190 : 150);
    chainLink(b, bw + 6, fTop, FLOOR - 12, 'rgba(29,18,51,0.30)', '#2a2350', port ? 108 : 132);
    // kerb
    b.fillStyle = '#8a93ad'; b.fillRect(0, FLOOR - 14, W, 14);
    b.fillStyle = '#c3cadc'; b.fillRect(0, FLOOR - 14, W, 4);
    floorMural(b, { base:['#5b6a92','#3f4a6e'], key:'#ff8a3c', mid:null, deep:'#2faa72', line:'#fff3df',
      text:'#fff3df', textA:0.5, seams:'rgba(29,18,51,0.16)', seed:9, night, word:'THE CAGE' });
    if(night) nightOver(b, 0.35);
  }
};

/* ── BOARDWALK: surf, palms and a plank court ──────── */
const BEACH = {
  sky(b, night){
    const port = LMODE === 'port';
    const g = b.createLinearGradient(0, 0, 0, FLOOR);
    if(night){ g.addColorStop(0,'#0b1240'); g.addColorStop(0.6,'#22408a'); g.addColorStop(1,'#5a7cc0'); }
    else { g.addColorStop(0,'#12a5e0'); g.addColorStop(0.55,'#7fe0ee'); g.addColorStop(0.85,'#ffe9b8'); g.addColorStop(1,'#fff3cf'); }
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    if(night){ nightStars(b, 120); return; }
    const sx = W*0.24, sy = FLOOR*(port ? 0.24 : 0.26);
    halftone(b, sx, sy, 52, 250, '#fffbe0', 0.36);
    b.fillStyle = '#fff7c2'; b.beginPath(); b.arc(sx, sy, 52, 0, Math.PI*2); b.fill();
    flatCloud(b, W*0.52, FLOOR*0.2, W*0.24, '#ffffff', 0.8);
    flatCloud(b, W*0.72, FLOOR*0.44, W*0.2, '#ffffff', 0.65);
  },
  far(b, night){
    const port = LMODE === 'port', k = port ? 1.5 : 1;
    const top = FLOOR - 120*k;
    // headland
    b.fillStyle = '#4fb59a';
    b.beginPath(); b.moveTo(W*0.56, top + 4); b.quadraticCurveTo(W*0.74, top - 60*k, W*0.9, top - 22*k);
    b.quadraticCurveTo(W*0.98, top - 30*k, W + 20, top - 8); b.lineTo(W + 20, top + 6); b.fill();
    // the sea
    const g = b.createLinearGradient(0, top, 0, FLOOR);
    g.addColorStop(0, '#1486cf'); g.addColorStop(1, '#3fd0d8');
    b.fillStyle = g; b.fillRect(-20, top, W + 40, 120*k + 80);
    const R = mulberry32(41);
    b.fillStyle = '#ffffff';
    for(let i=0;i<46;i++){
      const y = top + 6 + R()*110*k, x = R()*W, w = 14 + R()*40*(y - top)/(110*k);
      b.globalAlpha = 0.25 + R()*0.45; b.fillRect(x, y, w, 2.2);
    }
    b.globalAlpha = 1;
    // sails on the horizon
    for(const [sx, s] of [[W*0.18, 1], [W*0.37, 0.7], [W*0.48, 1.2]]){
      b.fillStyle = '#ffffff';
      b.beginPath(); b.moveTo(sx, top - 2); b.lineTo(sx, top - 26*s); b.lineTo(sx + 14*s, top - 2); b.fill();
      b.fillStyle = '#ff5d5d';
      b.beginPath(); b.moveTo(sx - 2, top - 2); b.lineTo(sx - 2, top - 18*s); b.lineTo(sx - 11*s, top - 2); b.fill();
    }
    if(night) nightOver(b, 0.6);
  },
  near(b, night){
    const port = LMODE === 'port', k = port ? 1.5 : 1;
    // sand
    b.fillStyle = '#f6d99a'; b.fillRect(-40, FLOOR - 40*k, W + 80, 40*k + 90);
    b.fillStyle = '#ffe9b8'; b.fillRect(-40, FLOOR - 40*k, W + 80, 5);
    const palm = (x, h, lean) => {
      b.strokeStyle = '#8a5a3c'; b.lineWidth = 9; b.lineCap = 'round';
      b.beginPath(); b.moveTo(x, FLOOR + 10); b.quadraticCurveTo(x + lean*0.3, FLOOR - h*0.5, x + lean, FLOOR - h); b.stroke();
      b.strokeStyle = '#6d4530'; b.lineWidth = 2;
      for(let t=0.15;t<1;t+=0.14){
        const u = 1 - t, px = u*u*x + 2*u*t*(x + lean*0.3) + t*t*(x + lean), py = u*u*(FLOOR + 10) + 2*u*t*(FLOOR - h*0.5) + t*t*(FLOOR - h);
        b.beginPath(); b.moveTo(px - 5, py); b.lineTo(px + 5, py - 2); b.stroke();
      }
      const tx = x + lean, ty = FLOOR - h;
      for(const [dx, dy, col] of [[-62,10,'#1f8a56'],[-46,-26,'#2fae6e'],[-8,-44,'#1f8a56'],[40,-30,'#2fae6e'],[60,6,'#1f8a56'],[22,24,'#2fae6e'],[-30,26,'#2fae6e']]){
        b.fillStyle = col;
        b.beginPath(); b.moveTo(tx, ty);
        b.quadraticCurveTo(tx + dx*0.5 - dy*0.25, ty + dy*0.5 + dx*0.25 - 10, tx + dx, ty + dy);
        b.quadraticCurveTo(tx + dx*0.5 + dy*0.12, ty + dy*0.5 - dx*0.12 + 2, tx, ty);
        b.fill();
      }
      b.fillStyle = '#6d4530';
      b.beginPath(); b.arc(tx - 3, ty + 4, 4.5, 0, Math.PI*2); b.arc(tx + 5, ty + 5, 4, 0, Math.PI*2); b.fill();
    };
    palm(W*0.34, 150*k, 26); palm(W*0.52, 108*k, -18); palm(W*0.9, 170*k, -30);
    // lifeguard tower
    const lx = W*0.68, lt = FLOOR - 96*k;
    b.strokeStyle = '#fff3df'; b.lineWidth = 4;
    b.beginPath(); b.moveTo(lx + 6, lt + 40); b.lineTo(lx - 4, FLOOR + 10); b.moveTo(lx + 50, lt + 40); b.lineTo(lx + 60, FLOOR + 10); b.stroke();
    b.fillStyle = '#ff5d5d'; b.fillRect(lx, lt, 56, 42);
    b.fillStyle = '#fff3df'; b.fillRect(lx, lt + 14, 56, 8); b.fillRect(lx - 6, lt + 40, 68, 5);
    b.fillStyle = '#d94848'; b.beginPath(); b.moveTo(lx - 8, lt); b.lineTo(lx + 28, lt - 16); b.lineTo(lx + 64, lt); b.fill();
    // umbrellas
    for(const [ux, col] of [[W*0.16, '#ffc93c'], [W*0.8, '#7af0e4']]){
      b.strokeStyle = '#fff3df'; b.lineWidth = 3;
      b.beginPath(); b.moveTo(ux, FLOOR - 44*k); b.lineTo(ux, FLOOR + 6); b.stroke();
      b.fillStyle = col; b.beginPath(); b.arc(ux, FLOOR - 40*k, 30, Math.PI, 0); b.fill();
      b.fillStyle = '#fff3df'; b.beginPath(); b.moveTo(ux, FLOOR - 40*k); b.arc(ux, FLOOR - 40*k, 30, Math.PI*1.33, Math.PI*1.67); b.fill();
    }
    if(night) nightOver(b, 0.55);
  },
  court(b, night){
    const port = LMODE === 'port';
    // surf shack behind the shooter
    const bw = port ? 100 : 156, bh = port ? 154 : 134;
    b.fillStyle = '#0f6f7c'; b.fillRect(-20, FLOOR - bh, bw + 20, bh);
    b.strokeStyle = 'rgba(255,255,255,0.10)'; b.lineWidth = 2;
    for(let y = FLOOR - bh + 16; y < FLOOR; y += 16){ b.beginPath(); b.moveTo(-20, y); b.lineTo(bw, y); b.stroke(); }
    b.fillStyle = '#ffc93c'; b.beginPath(); b.moveTo(-20, FLOOR - bh); b.lineTo(bw + 16, FLOOR - bh); b.lineTo(bw + 6, FLOOR - bh - 16); b.lineTo(-20, FLOOR - bh - 16); b.fill();
    b.fillStyle = '#ff5d5d';
    for(let x = -14; x < bw; x += 26) b.fillRect(x, FLOOR - bh - 16, 13, 16);
    // boards leaning on the wall
    for(const [x, col, h] of [[bw*(port ? 0.06 : 0.16), '#ff8a3c', bh*0.86], [bw*(port ? 0.24 : 0.36), '#fff3df', bh*0.72]]){
      b.fillStyle = '#1d1233'; b.beginPath(); b.ellipse(x, FLOOR - h*0.5 - 6, 12, h*0.5 + 2, 0.06, 0, Math.PI*2); b.fill();
      b.fillStyle = col; b.beginPath(); b.ellipse(x, FLOOR - h*0.5 - 6, 9.5, h*0.5 - 1, 0.06, 0, Math.PI*2); b.fill();
      b.strokeStyle = '#1d1233'; b.lineWidth = 1.6; b.beginPath(); b.moveTo(x + 3, FLOOR - h - 2); b.lineTo(x - 3, FLOOR - 10); b.stroke();
    }
    // rope rail
    b.strokeStyle = '#8a5a3c'; b.lineWidth = 5; b.lineCap = 'round';
    for(let px = bw + 30; px < W + 40; px += (port ? 100 : 124)){ b.beginPath(); b.moveTo(px, FLOOR - 40); b.lineTo(px, FLOOR); b.stroke(); }
    b.strokeStyle = '#fff3df'; b.lineWidth = 2.4;
    b.beginPath();
    for(let px = bw + 30; px < W + 40; px += (port ? 100 : 124)){
      b.moveTo(px, FLOOR - 36); b.quadraticCurveTo(px + (port ? 50 : 62), FLOOR - 20, px + (port ? 100 : 124), FLOOR - 36);
    }
    b.stroke();
    floorMural(b, { base:['#eec07e','#c98f55'], key:'#18b6c9', mid:'#fff3df', deep:'#ff6f61', line:'#fff3df',
      text:'#1d1233', seams:'rgba(110,62,28,0.34)', seed:13, night, word:'BOARDWALK', deepWord:'DEEP' });
    if(night) nightOver(b, 0.3);
  }
};

/* ── OLD GYM: hardwood, bleachers and banners ──────── */
const GYM = {
  sky(b, night){
    const port = LMODE === 'port';
    // the back wall
    b.fillStyle = night ? '#2b2350' : '#f3dfb4'; b.fillRect(0, 0, W, H);
    b.fillStyle = night ? '#1b1638' : '#2f8274'; b.fillRect(0, FLOOR*0.62, W, H);
    b.fillStyle = night ? '#3a3068' : '#fff3df'; b.fillRect(0, FLOOR*0.62 - 6, W, 6);
    // tall windows throwing afternoon light
    const n = port ? 2 : 4, ww = W/(n*2.1), wt = FLOOR*0.1, wh = FLOOR*0.36;
    for(let i=0;i<n;i++){
      const x = W*(i + 0.5)/n - ww/2;
      b.fillStyle = night ? '#141a4a' : '#fffbe0';
      b.beginPath(); b.roundRect(x, wt, ww, wh, [ww/2, ww/2, 4, 4]); b.fill();
      b.strokeStyle = night ? '#3a3068' : '#e2c68c'; b.lineWidth = 4;
      b.beginPath(); b.moveTo(x + ww/2, wt); b.lineTo(x + ww/2, wt + wh);
      b.moveTo(x, wt + wh*0.45); b.lineTo(x + ww, wt + wh*0.45); b.stroke();
      if(!night){
        const sg = b.createLinearGradient(0, wt, 0, FLOOR);
        sg.addColorStop(0, 'rgba(255,246,190,0.34)'); sg.addColorStop(1, 'rgba(255,246,190,0)');
        b.fillStyle = sg;
        b.beginPath(); b.moveTo(x, wt + wh); b.lineTo(x + ww, wt + wh); b.lineTo(x + ww + 130, FLOOR); b.lineTo(x + 60, FLOOR); b.fill();
      }
    }
  },
  far(b, night){
    // bleachers with a crowd
    const port = LMODE === 'port', k = port ? 1.5 : 1;
    const R = mulberry32(53), rows = 6, rh = 22*k, top = FLOOR - rows*rh - 6;
    const shirts = ['#ff5d5d','#ffc93c','#7af0e4','#b78cff','#fff3df','#3d7bff','#ff8a3c'];
    for(let r=0;r<rows;r++){
      const y = top + r*rh;
      b.fillStyle = r % 2 ? '#8a5433' : '#a56a40'; b.fillRect(-30, y, W + 60, rh + 80);
      b.fillStyle = 'rgba(255,220,170,0.25)'; b.fillRect(-30, y, W + 60, 3);
      for(let x = -20 + R()*14; x < W + 20; x += 19 + R()*9){
        if(R() < 0.16) continue;                                  // empty seats keep it honest
        const col = shirts[(R()*shirts.length)|0], up = R() < 0.12 ? 7 : 0;
        b.fillStyle = col; b.beginPath(); b.roundRect(x - 7, y - 6 - up, 14, 16, 5); b.fill();
        b.fillStyle = ['#8a4c30','#c98a5c','#5d3422','#e6b58a'][(R()*4)|0];
        b.beginPath(); b.arc(x, y - 11 - up, 5.4, 0, Math.PI*2); b.fill();
      }
    }
    if(night) nightOver(b, 0.6);
  },
  near(b, night){
    // championship banners hanging from the rafters, blue wall pads along the baseline
    const port = LMODE === 'port';
    const cols = ['#ff5d5d','#2de2e6','#ffc93c','#b78cff','#ff8a3c'];
    const n = port ? 4 : 7, bwid = port ? 54 : 62, bhgt = port ? 120 : 88;
    b.fillStyle = '#3d2a55'; b.fillRect(-40, 0, W + 80, 10);
    for(let i=0;i<n;i++){
      const x = W*(i + 0.5)/n - bwid/2 + (i % 2 ? 8 : -6), y = 8;
      b.fillStyle = '#1d1233';
      b.beginPath(); b.moveTo(x - 3, y); b.lineTo(x + bwid + 3, y); b.lineTo(x + bwid + 3, y + bhgt + 3); b.lineTo(x + bwid/2, y + bhgt - 14); b.lineTo(x - 3, y + bhgt + 3); b.fill();
      b.fillStyle = cols[i % cols.length];
      b.beginPath(); b.moveTo(x, y); b.lineTo(x + bwid, y); b.lineTo(x + bwid, y + bhgt - 2); b.lineTo(x + bwid/2, y + bhgt - 18); b.lineTo(x, y + bhgt - 2); b.fill();
      b.fillStyle = '#fff3df'; b.fillRect(x + 8, y + 12, bwid - 16, 5); b.fillRect(x + 8, y + bhgt*0.55, bwid - 16, 3);
      b.fillStyle = '#1d1233'; b.globalAlpha = 0.75;
      b.font = '17px Bungee, "Arial Black", sans-serif'; b.textAlign = 'center';
      b.fillText(String(19 + i*7 % 80).padStart(2, '0'), x + bwid/2, y + bhgt*0.45);
      b.globalAlpha = 1;
    }
    b.fillStyle = '#27408f'; b.fillRect(-40, FLOOR - 46, W + 80, 130);
    b.fillStyle = '#3558c0'; b.fillRect(-40, FLOOR - 46, W + 80, 6);
    b.strokeStyle = 'rgba(29,18,51,0.35)'; b.lineWidth = 2;
    for(let x = -40; x < W + 40; x += 64){ b.beginPath(); b.moveTo(x, FLOOR - 46); b.lineTo(x, FLOOR + 40); b.stroke(); }
    if(night) nightOver(b, 0.55);
  },
  court(b, night){
    const port = LMODE === 'port';
    // scorer's corner behind the shooter: dark pad wall and a ball rack
    const bw = port ? 96 : 150, bh = port ? 140 : 120;
    b.fillStyle = '#1b2a66'; b.fillRect(-20, FLOOR - bh, bw + 20, bh);
    b.fillStyle = '#2c44a0'; b.fillRect(-20, FLOOR - bh, bw + 24, 8);
    b.fillStyle = '#fff3df'; b.globalAlpha = 0.9;
    b.font = (port ? '15px' : '19px') + ' Bungee, "Arial Black", sans-serif'; b.textAlign = 'center';
    b.fillText('HOME', bw*0.42, FLOOR - bh*0.62);
    b.globalAlpha = 1;
    const rx = bw*0.46, ry = FLOOR - 4;
    b.strokeStyle = '#c3cadc'; b.lineWidth = 3;
    b.beginPath(); b.moveTo(rx - 4, ry); b.lineTo(rx - 4, ry - 46); b.moveTo(rx + 62, ry); b.lineTo(rx + 62, ry - 46);
    b.moveTo(rx - 4, ry - 22); b.lineTo(rx + 62, ry - 22); b.moveTo(rx - 4, ry - 44); b.lineTo(rx + 62, ry - 44); b.stroke();
    for(const [dx, dy] of [[8,-31],[30,-31],[52,-31],[8,-53],[30,-53]]){
      b.fillStyle = '#1d1233'; b.beginPath(); b.arc(rx + dx, ry + dy, 10.5, 0, Math.PI*2); b.fill();
      b.fillStyle = '#f08a3c'; b.beginPath(); b.arc(rx + dx, ry + dy, 8.6, 0, Math.PI*2); b.fill();
    }
    b.fillStyle = '#7a4a2a'; b.fillRect(0, FLOOR - 8, W, 8);
    floorMural(b, { base:['#f0b468','#cf8a44'], key:'#ff5d5d', mid:'#f6c98a', deep:'#d99a52', line:'#fff3df',
      text:'#1d1233', seams:'rgba(120,66,26,0.30)', seed:21, night, shine:0.3, word:'HOME COURT' });
    if(night) nightOver(b, 0.3);
  }
};

/* ── MIDNIGHT: neon after hours ────────────────────── */
const NEON = {
  sky(b, night){
    const port = LMODE === 'port';
    const g = b.createLinearGradient(0, 0, 0, FLOOR);
    g.addColorStop(0,'#05041a'); g.addColorStop(0.5,'#170a40'); g.addColorStop(0.85,'#5a1a80'); g.addColorStop(1,'#c2327f');
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    nightStars(b, 150);
    // the striped sun, half-set
    const sx = W*(port ? 0.56 : 0.44), sy = FLOOR - (port ? 300 : 200), sr = port ? 120 : 130;
    const glow = b.createRadialGradient(sx, sy, sr*0.5, sx, sy, sr*2);
    glow.addColorStop(0, 'rgba(255,90,160,0.45)'); glow.addColorStop(1, 'rgba(255,90,160,0)');
    b.fillStyle = glow; b.fillRect(sx - sr*2, sy - sr*2, sr*4, sr*4);
    const sg = b.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, '#ffe66d'); sg.addColorStop(0.5, '#ff7a59'); sg.addColorStop(1, '#ff2e88');
    b.save();
    b.beginPath(); b.arc(sx, sy, sr, 0, Math.PI*2); b.clip();
    b.fillStyle = sg; b.fillRect(sx - sr, sy - sr, sr*2, sr*2);
    b.globalCompositeOperation = 'destination-out';
    for(let i=0;i<7;i++){ const y = sy - sr*0.05 + i*sr*0.16; b.fillRect(sx - sr, y, sr*2, 2.5 + i*1.5); }
    b.restore();
    if(night){ b.fillStyle = 'rgba(40,10,90,0.25)'; b.fillRect(0, 0, W, H); }
  },
  far(b, night){
    const R = mulberry32(61), k = LMODE === 'port' ? 1.7 : 1;
    let x = -30;
    while(x < W + 30){
      const w = 44 + R()*70, h = (120 + R()*120)*k, top = FLOOR - h;
      b.fillStyle = '#1c0f4a'; b.fillRect(x, top, w, h + 70);
      b.fillStyle = R() < 0.5 ? '#ff4fa3' : '#2de2e6'; b.globalAlpha = 0.75;
      b.fillRect(x, top, w, 2);
      b.globalAlpha = 1;
      if(R() < 0.3){ b.fillStyle = '#1c0f4a'; b.fillRect(x + w*0.46, top - 30*k, 3, 30*k); b.fillStyle = '#ff4fa3'; b.fillRect(x + w*0.46 - 1, top - 30*k, 5, 4); }
      x += w + R()*10 - 4;
    }
  },
  near(b, night){
    const R = mulberry32(67), k = LMODE === 'port' ? 1.6 : 1;
    const neon = ['#ff4fa3', '#2de2e6', '#ffe66d', '#b78cff'];
    const signs = ['24H', 'HOOPS', 'OPEN', 'ARCADE'];
    let x = -40, si = 0;
    while(x < W + 40){
      const w = 70 + R()*96, h = (112 + R()*96)*k, top = FLOOR - h;
      b.fillStyle = '#0d0730'; b.fillRect(x, top, w, h + 70);
      for(let wy = top + 12; wy < FLOOR - 10; wy += 16){
        for(let wx = x + 9; wx < x + w - 10; wx += 15){
          if(R() < 0.34){ b.globalAlpha = 0.5 + R()*0.5; b.fillStyle = neon[(R()*neon.length)|0]; b.fillRect(wx, wy, 6, 8); }
        }
      }
      b.globalAlpha = 1;
      if(w > 104 && h > 70*k){
        // a glowing sign: wide soft strokes under a thin bright one
        const col = neon[si % neon.length], word = signs[si % signs.length]; si++;
        const sw = Math.min(w - 16, 20 + word.length*13), sx = x + (w - sw)/2, sy = top + 16;
        for(const [lw, a] of [[12, 0.12], [7, 0.22], [2.2, 1]]){
          b.strokeStyle = col; b.lineWidth = lw; b.globalAlpha = a;
          b.strokeRect(sx, sy, sw, 26);
        }
        b.globalAlpha = 1; b.fillStyle = col;
        b.font = '14px Bungee, "Arial Black", sans-serif'; b.textAlign = 'center';
        b.fillText(word, sx + sw/2, sy + 19);
      }
      x += w + R()*14 - 2;
    }
  },
  court(b, night){
    const port = LMODE === 'port';
    const bw = port ? 96 : 150, bh = port ? 150 : 132;
    b.fillStyle = '#0a0626'; b.fillRect(-20, FLOOR - bh, bw + 20, bh);
    b.fillStyle = '#1a0f4a'; b.fillRect(-20, FLOOR - bh, bw + 24, 8);
    // an arrow sign pointing at the court
    const ax = bw*0.2, ay = FLOOR - bh*0.66;
    for(const [lw, a] of [[13, 0.14], [8, 0.24], [3, 1]]){
      b.strokeStyle = '#2de2e6'; b.lineWidth = lw; b.globalAlpha = a; b.lineCap = 'round'; b.lineJoin = 'round';
      b.beginPath(); b.moveTo(ax, ay); b.lineTo(ax + bw*0.5, ay); b.moveTo(ax + bw*0.36, ay - 14); b.lineTo(ax + bw*0.5, ay); b.lineTo(ax + bw*0.36, ay + 14); b.stroke();
    }
    b.globalAlpha = 1;
    chainLink(b, bw + 6, FLOOR - (port ? 96 : 78), FLOOR - 20, 'rgba(183,140,255,0.22)', '#24156a', port ? 108 : 132);
    b.fillStyle = '#0a0626'; b.fillRect(0, FLOOR - 22, W, 22);
    b.fillStyle = '#ff4fa3'; b.globalAlpha = 0.9; b.fillRect(0, FLOOR - 23, W, 2); b.globalAlpha = 1;
    floorMural(b, { base:['#1a0f4a','#0c0626'], key:'#3a1470', mid:'#24156a', deep:'#101a5c', line:'#2de2e6', glow:'#2de2e6',
      text:'#ff4fa3', textA:0.95, seams:'rgba(45,226,230,0.16)', seed:27, night:false, shine:0.06, word:'MIDNIGHT' });
    if(night){ b.save(); b.globalCompositeOperation = 'source-atop'; b.fillStyle = 'rgba(255,60,160,0.10)'; b.fillRect(0, 0, W, H); b.restore(); }
  }
};

/* the catalogue: id → name, locker blurb, swatch colours, painters (null = the rooftop defaults) */
const COURTS = {
  rooftop: { name:'ROOFTOP',   desc:'golden hour, six floors up',   sw:['#ff8658','#1cc0ad'], paint:null },
  street:  { name:'THE CAGE',  desc:'midday at the city playground', sw:['#3fa9f5','#ff8a3c'], paint:STREET },
  beach:   { name:'BOARDWALK', desc:'salt air and a plank floor',    sw:['#27b7e6','#eec07e'], paint:BEACH },
  gym:     { name:'OLD GYM',   desc:'hardwood and a full house',     sw:['#2f8274','#f0b468'], paint:GYM },
  neon:    { name:'MIDNIGHT',  desc:'after hours, lights on',        sw:['#ff2e88','#170a40'], paint:NEON },
};

let court = 'rooftop';
try{ court = localStorage.getItem('bbCourt') || 'rooftop'; }catch(e){}
if(!COURTS[court]) court = 'rooftop';
