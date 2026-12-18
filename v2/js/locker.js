/* ── THE LOCKER ──────────────────────────────────────────
   What there is to own, how it looks, and the screen that shows it off.

   1. gear art   — what the better balls and outfits add on the court (patterns, trails, capes, crowns…).
                   render.js calls these while it draws the ball and the shooter.
   2. the climb  — lifetime tallies and the feats the rarest gear is earned by.
   3. the screen — a showcase that plays the selected item live, over a wall of cards drawn with the game's own pens.

   Nothing here touches gameplay or its seeded randomness: it is all looks. No shadowBlur anywhere.
   Loaded after render.js (it borrows drawShooter and drawBallShape) and before core-c.js (which wires the buttons). */

/* ══ 1. GEAR ART ═════════════════════════════════════════ */
const GLOW_STOPS = {
  gold:  [[0,'rgba(255,240,170,0.9)'],[0.4,'rgba(255,201,60,0.45)'],[1,'rgba(255,201,60,0)']],
  ice:   [[0,'rgba(240,252,255,0.95)'],[0.4,'rgba(120,205,255,0.5)'],[1,'rgba(45,120,255,0)']],
  sun:   [[0,'rgba(255,255,230,0.95)'],[0.35,'rgba(255,190,60,0.6)'],[1,'rgba(255,90,31,0)']],
  bolt:  [[0,'rgba(255,255,220,0.9)'],[0.4,'rgba(255,230,109,0.4)'],[1,'rgba(120,140,255,0)']],
  moon:  [[0,'rgba(255,255,240,0.6)'],[0.5,'rgba(220,225,255,0.25)'],[1,'rgba(220,225,255,0)']],
  white: [[0,'rgba(255,255,255,0.95)'],[0.4,'rgba(190,235,255,0.5)'],[1,'rgba(255,120,220,0)']],
  void:  [[0,'rgba(183,140,255,0.8)'],[0.45,'rgba(107,47,214,0.4)'],[1,'rgba(107,47,214,0)']],
  fire:  [[0,'rgba(255,230,170,0.9)'],[0.35,'rgba(255,120,50,0.55)'],[1,'rgba(255,46,99,0)']],
};
const glowCache = {};
function glowSpr(key){ return glowCache[key] || (glowCache[key] = makeGlow(64, GLOW_STOPS[key] || GLOW_STOPS.gold)); }
const gearNow = () => performance.now()/1000;
const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill(); };
/* a four-point twinkle and a five-point star */
function star4(x, y, s){
  ctx.beginPath(); ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
}
function star5(x, y, s, rot){
  ctx.beginPath();
  for(let i=0;i<10;i++){ const a = (rot || 0) - Math.PI/2 + i*Math.PI/5, r = i % 2 ? s*0.45 : s; ctx.lineTo(x + Math.cos(a)*r, y + Math.sin(a)*r); }
  ctx.closePath(); ctx.fill();
}

/* a ring round a ball: the back half is drawn before the ball, the front half after */
function ballRing(sk, R, b, front){
  ctx.save(); ctx.rotate(-b.rot - 0.38);
  const a0 = front ? 0 : Math.PI, a1 = front ? Math.PI : Math.PI*2;
  const arc = (rx, ry, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, a0, a1); ctx.stroke(); };
  if(sk.pat === 'hole'){ arc(R*1.9, R*0.55, 7.4, INK); arc(R*1.9, R*0.55, 4.6, '#ff8a3c'); arc(R*1.6, R*0.43, 2.2, '#ffe9a8'); }
  else { arc(R*1.85, R*0.5, 7.6, INK); arc(R*1.85, R*0.5, 4.4, '#f3dca8'); arc(R*1.55, R*0.4, 1.8, '#c79a55'); }
  ctx.restore();
}
/* three sparks circling THE ONE */
function ballOrbit(R, b, front){
  const t = gearNow();
  ctx.save(); ctx.rotate(-b.rot);
  for(let i=0;i<3;i++){
    const a = t*(2.4 + i*0.5) + i*2.1, tilt = i*1.05 - 0.6;
    if((Math.sin(a) > 0) !== front) continue;
    const ox = Math.cos(a)*R*1.75, oy = Math.sin(a)*R*0.5;
    const x = ox*Math.cos(tilt) - oy*Math.sin(tilt), y = ox*Math.sin(tilt) + oy*Math.cos(tilt);
    ctx.fillStyle = INK; dot(x, y, 4);
    ctx.fillStyle = ['#2de2e6','#ff7ab8','#ffe66d'][i]; dot(x, y, 2.6);
  }
  ctx.restore();
}
function ballUnder(sk, R, b){
  const t = gearNow();
  if(sk.glow){
    const s = R*(sk.glow === 'sun' ? 5.6 : 4.3)*(1 + 0.06*Math.sin(t*7));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.8;
    ctx.drawImage(glowSpr(sk.glow), -s/2, -s/2, s, s);
    ctx.restore();
  }
  if(sk.pat === 'sun'){
    // a corona that turns slowly and flickers
    ctx.save(); ctx.rotate(-b.rot + t*0.6);
    for(let k=0;k<2;k++){
      ctx.rotate(k*0.26); ctx.fillStyle = k ? '#ffe66d' : '#ff8a1f';
      ctx.beginPath();
      for(let i=0;i<24;i++){ const a = i/24*Math.PI*2, rr = i % 2 ? R*1.02 : R*(1.5 + 0.12*Math.sin(t*5 + i)) - k*3; ctx.lineTo(Math.cos(a)*rr, Math.sin(a)*rr); }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  if(sk.ring) ballRing(sk, R, b, false);
  if(sk.pat === 'one') ballOrbit(R, b, false);
}
function ballOver(sk, R, b){
  if(sk.ring) ballRing(sk, R, b, true);
  if(sk.pat === 'one') ballOrbit(R, b, true);
}
/* what is painted on the ball (the pen is already clipped to its circle). true = no classic seams on top */
function ballPat(sk, R, b){
  const t = gearNow(), p = sk.pat;
  if(p === 'stars'){
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for(const [x, y, r] of [[-7,-6,1.3],[5,-9,1],[8,3,1.4],[-3,8,1.1],[-10,4,0.9],[2,-2,0.8]]) dot(x, y, r);
    ctx.fillStyle = '#ffe66d'; star4(6, -4, 3.6);
    return false;
  }
  if(p === 'prism'){
    // six facets whose colours drift round the wheel
    for(let i=0;i<6;i++){
      ctx.fillStyle = 'hsl(' + ((t*50 + i*60) % 360) + ',88%,' + (i % 2 ? 62 : 70) + '%)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R + 1, i*Math.PI/3, (i + 1)*Math.PI/3); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; dot(-R*0.3, -R*0.34, R*0.34);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; star4(R*0.25, R*0.1, R*0.42);
    return true;
  }
  if(p === 'eight'){
    ctx.fillStyle = '#f4f4f8'; dot(-R*0.2, -R*0.2, R*0.52);
    ctx.strokeStyle = '#0a0a0e'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(-R*0.2, -R*0.36, 2.2, 0, Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-R*0.2, -R*0.04, 2.9, 0, Math.PI*2); ctx.stroke();
    return true;
  }
  if(p === 'wedges'){
    for(let i=0;i<6;i++){
      ctx.fillStyle = i % 2 ? '#ffffff' : sk.w[(i/2) % 3];
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R + 1, i*Math.PI/3, (i + 1)*Math.PI/3); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = INK; dot(0, 0, R*0.26); ctx.fillStyle = '#ffffff'; dot(0, 0, R*0.17);
    return true;
  }
  if(p === 'melon'){
    ctx.strokeStyle = '#1b6b2e'; ctx.lineWidth = 2.6;
    for(const k of [0.05, 0.42, 0.8]){ ctx.beginPath(); ctx.ellipse(0, 0, R*k + 0.5, R*1.02, 0, 0, Math.PI*2); ctx.stroke(); }
    return true;
  }
  if(p === 'cracks'){
    const lines = [[-R,-3,-6,-1,-2,-6,3,-3,8,-8,R,-6], [-2,-6,-4,2,-9,7,-7,R], [3,-3,5,4,2,9,6,R], [-6,-1,-R,5], [8,-8,6,-R]];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for(const [col, w, al] of [['#ff5a1f', 3.4, 1], ['#ffe08a', 1.4, 0.7 + 0.3*Math.sin(t*4)]]){
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha *= al;
      for(const l of lines){ ctx.beginPath(); ctx.moveTo(l[0], l[1]); for(let i=2;i<l.length;i+=2) ctx.lineTo(l[i], l[i+1]); ctx.stroke(); }
    }
    return true;
  }
  if(p === 'disco'){
    const s = 4.6;
    ctx.fillStyle = '#3a3f5a'; ctx.fillRect(-R - 1, -R - 1, R*2 + 2, R*2 + 2);
    for(let gy=-4; gy<4; gy++) for(let gx=-4; gx<4; gx++){
      const h = (((gx + 9)*73856093) ^ ((gy + 9)*19349663)) >>> 0;
      const tw = Math.sin(t*3.2 + (h % 628)/100);
      ctx.fillStyle = tw > 0.88 ? '#ffffff' : tw > 0.62 ? ['#2de2e6','#ff7ab8','#ffe66d'][h % 3] : ['#aab2cc','#8e96b4','#c9cfe2','#737a98'][h % 4];
      ctx.fillRect(gx*s + 0.4, gy*s + 0.4, s - 0.8, s - 0.8);
    }
    return true;
  }
  if(p === 'craters'){
    for(const [x, y, r] of [[-5,-4,4.6],[5,3,3.5],[-2,7.5,2.6],[7,-7,2.5],[-10,5,2.1]]){
      ctx.fillStyle = 'rgba(118,113,100,0.6)'; dot(x, y, r);
      ctx.strokeStyle = 'rgba(255,255,245,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0.3, 2.2); ctx.stroke();
    }
    return true;
  }
  if(p === 'eye'){
    // it looks where it is going; in the hand it looks around
    ctx.save(); ctx.rotate(-b.rot);
    const sp = Math.hypot(b.vx || 0, b.vy || 0);
    const a = sp > 40 ? Math.atan2(b.vy, b.vx) : Math.sin(t*0.9)*2.4 - 0.6, k = sp > 40 ? 0.34 : 0.24;
    const ix = Math.cos(a)*R*k, iy = Math.sin(a)*R*k;
    ctx.strokeStyle = 'rgba(226,58,58,0.6)'; ctx.lineWidth = 1; ctx.lineCap = 'round';
    for(const [x0, y0, x1, y1, x2, y2] of [[-R,-4,-9,-6,-6,-2],[-R+2,7,-8,5,-6,8],[R,-6,10,-3,7,-6],[R-2,8,9,5,6,7],[2,-R,3,-10,0,-8]]){
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.fillStyle = INK; dot(ix, iy, R*0.58);
    ctx.fillStyle = '#27b7e6'; dot(ix, iy, R*0.5);
    ctx.fillStyle = '#7ad8f5'; dot(ix - 1, iy - 1, R*0.36);
    ctx.fillStyle = INK; dot(ix*1.15, iy*1.15, R*0.25);
    ctx.fillStyle = '#ffffff'; dot(ix - 3, iy - 3.4, 2);
    ctx.restore();
    return true;
  }
  if(p === 'pixel'){
    // big square pixels that never turn, the way an old game would draw a ball
    ctx.save(); ctx.rotate(-b.rot);
    const s = 5, cols = ['#ffc98c','#ff9d52','#ed6a1f','#c44d10'];
    for(let gy=-4; gy<4; gy++) for(let gx=-4; gx<4; gx++){
      const seam = gx === 0 || gy === -1 || (Math.abs(gx + 0.5) > 2 && Math.abs(gy + 0.5) < 2 && (gx === -3 || gx === 2));
      ctx.fillStyle = seam ? '#5a1f08' : cols[Math.min(3, Math.floor(Math.hypot(gx*s + 7, gy*s + 8)/9))];
      ctx.fillRect(gx*s, gy*s, s + 0.3, s + 0.3);
    }
    ctx.restore();
    return true;
  }
  if(p === 'shine'){
    ctx.save(); ctx.rotate(-b.rot + 0.6);
    const x = ((t*0.8) % 1.7 - 0.85)*R*2.4;
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x - 2.6, -R*1.5, 5.2, R*3);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 4.6, -R*1.5, 2, R*3);
    ctx.restore();
    return false;
  }
  if(p === 'ice'){
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-5, -6, 6, 2.6, -0.6, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5, 5, 4.4, 1.8, -0.6, 0, Math.PI*2); ctx.fill();
    return false;
  }
  if(p === 'bolt'){
    // lightning that jumps to a new shape many times a second
    ctx.save(); ctx.rotate(-b.rot);
    let s = Math.floor(t*14)*9301 + 49297;
    const rnd = () => { s = (s*1103515245 + 12345) & 0x7fffffff; return s/0x7fffffff; };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for(let k=0;k<2;k++){
      const a = rnd()*Math.PI*2, pts = [];
      for(let i=0;i<=4;i++){ const u = i/4*2 - 1, j = (i === 0 || i === 4) ? 0 : (rnd() - 0.5)*R*0.9; pts.push(Math.cos(a)*R*u - Math.sin(a)*j, Math.sin(a)*R*u + Math.cos(a)*j); }
      for(const [col, w] of [['#ffe66d', 2.8], ['#ffffff', 1.1]]){
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
        for(let i=2;i<pts.length;i+=2) ctx.lineTo(pts[i], pts[i+1]);
        ctx.stroke();
      }
    }
    ctx.restore();
    return true;
  }
  if(p === 'bands'){
    ctx.save(); ctx.rotate(-b.rot - 0.38);
    const cols = ['#f6e2b6','#d9a55c','#f0cf90','#b98643','#e9c27e','#c99652','#f3dca8'];
    for(let i=0;i<7;i++){ ctx.fillStyle = cols[i]; ctx.fillRect(-R - 1, -R + i*(R*2/7), R*2 + 2, R*2/7 + 0.5); }
    ctx.fillStyle = 'rgba(160,90,40,0.55)'; ctx.beginPath(); ctx.ellipse(4, 3, 4, 2, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
    return true;
  }
  if(p === 'sun'){
    ctx.save(); ctx.rotate(-b.rot + t*0.4);
    ctx.strokeStyle = 'rgba(255,138,31,0.6)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for(let i=0;i<5;i++){ ctx.beginPath(); ctx.arc(Math.cos(i*1.3)*5, Math.sin(i*1.9)*5, 4 + i, i, i + 1.6 + 0.4*Math.sin(t*3 + i)); ctx.stroke(); }
    ctx.restore();
    return true;
  }
  if(p === 'hole'){
    ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R - 1.3, 0, Math.PI*2); ctx.stroke();
    ctx.save(); ctx.rotate(-b.rot + t*2.2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, R - 1.3, 0, 1.1); ctx.stroke();
    ctx.restore();
    return true;
  }
  if(p === 'one'){
    ctx.save(); ctx.rotate(-b.rot + t*1.2);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for(let i=0;i<3;i++){ ctx.strokeStyle = ['rgba(45,226,230,0.55)','rgba(255,122,184,0.55)','rgba(255,230,109,0.6)'][i]; ctx.beginPath(); ctx.arc(0, 0, R*(0.3 + i*0.22), i*2.1, i*2.1 + 2.2); ctx.stroke(); }
    ctx.restore();
    return true;
  }
  return false;
}
/* what a ball leaves in the air: tr is its recent path, oldest first */
function trailFx(sk, tr, nowMs){
  const n = tr.length, t = nowMs/1000, f = sk.tfx;
  if(n < 3) return;
  ctx.save();
  if(f === 'fire'){
    const spr = glowSpr(sk.fc || 'fire');
    ctx.globalCompositeOperation = 'lighter';
    for(let i=0;i<n;i++){ const k = i/(n - 1), s = 16 + 40*k; ctx.globalAlpha = 0.12 + 0.5*k; ctx.drawImage(spr, tr[i].x - s/2, tr[i].y - s/2, s, s); }
  } else if(f === 'bolt'){
    let s = Math.floor(t*20)*7919 + 31;
    const rnd = () => { s = (s*1103515245 + 12345) & 0x7fffffff; return s/0x7fffffff; };
    const pts = [];
    for(let i=0;i<n;i+=2){
      const a = tr[Math.min(n - 1, i + 1)], b = tr[Math.max(0, i - 1)], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      const j = (rnd() - 0.5)*18*(i > 0 && i < n - 2 ? 1 : 0);
      pts.push(tr[i].x - dy/d*j, tr[i].y + dx/d*j);
    }
    pts.push(tr[n - 1].x, tr[n - 1].y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for(const [col, w, al] of [['#ffe66d', 4.2, 0.85], ['#ffffff', 1.6, 1]]){
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = al;
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for(let i=2;i<pts.length;i+=2) ctx.lineTo(pts[i], pts[i+1]); ctx.stroke();
    }
  } else if(f === 'rainbow'){
    const cols = ['#ff5d5d','#ffc93c','#5fe08a','#2de2e6','#b57bff'];
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.6; ctx.globalAlpha = 0.85;
    for(let j=0;j<5;j++){
      const off = (j - 2)*3.4;
      ctx.strokeStyle = cols[j]; ctx.beginPath();
      for(let i=Math.floor(n/5); i<n; i++){
        const a = tr[Math.min(n - 1, i + 1)], b = tr[Math.max(0, i - 1)], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
        ctx.lineTo(tr[i].x - dy/d*off, tr[i].y + dx/d*off);
      }
      ctx.stroke();
    }
  } else if(f === 'warp'){
    ctx.lineWidth = 2;
    for(let i=0;i<n;i+=2){ const k = i/(n - 1); ctx.globalAlpha = 0.15 + 0.6*k; ctx.strokeStyle = i % 4 ? '#b78cff' : '#ff8a3c'; ctx.beginPath(); ctx.ellipse(tr[i].x, tr[i].y, 5 + 12*(1 - k), 3 + 7*(1 - k), t*2 + i, 0, Math.PI*2); ctx.stroke(); }
  } else {
    // little things strewn along the path: twinkles, stars, coins, blocks, embers
    const cols = f === 'coins' ? ['#ffc93c','#ffe98a'] : f === 'stars' ? ['#ffe66d','#fff3df'] : f === 'blocks' ? ['#ff9d52','#ffd23f','#ed6a1f']
      : f === 'embers' ? ['#ff5a1f','#ffe08a'] : sk === SKINS.prism ? ['#ff5d5d','#ffc93c','#5fe08a','#2de2e6','#b57bff'] : ['#ffffff','#2de2e6','#ff7ab8'];
    for(let i=0;i<n - 1;i++){
      const p = tr[i], k = i/(n - 1);
      const h = Math.abs(Math.sin(p.x*12.9898 + p.y*78.233)*43758.5453) % 1;     // the same for a spot on the path every frame
      const x = p.x + (h - 0.5)*22*(1 - k*0.5), y = p.y + ((h*7.3) % 1 - 0.5)*22*(1 - k*0.5) - (f === 'embers' ? (1 - k)*14 : 0);
      const s = (2.2 + h*3.4)*(0.45 + 0.55*k);
      ctx.globalAlpha = (0.25 + 0.75*k)*(f === 'sparkle' ? 0.55 + 0.45*Math.sin(t*14 + h*40) : 1);
      const col = cols[Math.floor(h*97) % cols.length];
      if(f === 'blocks'){ ctx.fillStyle = col; ctx.fillRect(Math.round(x/4)*4 - s, Math.round(y/4)*4 - s, s*2, s*2); }
      else if(f === 'coins'){ ctx.fillStyle = INK; dot(x, y, s + 1.3); ctx.fillStyle = col; dot(x, y, s); ctx.fillStyle = '#fff6c2'; dot(x - s*0.3, y - s*0.3, s*0.35); }
      else if(f === 'stars'){ ctx.fillStyle = col; star5(x, y, s*1.5, h*6); }
      else if(f === 'embers'){ ctx.fillStyle = col; dot(x, y, s*0.7); }
      else { ctx.fillStyle = col; star4(x, y, s*1.7); }
    }
  }
  ctx.restore();
}

/* ── outfits: what is worn behind the body, on the jersey, in front, and on the head ── */
const hasAcc = a => !!KIT.acc && KIT.acc.indexOf(a) >= 0;
function kitBack(g, now){
  if(hasAcc('aura')){
    // flames licking up behind the whole figure
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const spr = glowSpr('fire');
    for(let i=0;i<6;i++){
      const k = i/5, s = 50 + 12*Math.sin(now*9 + i*1.7);
      ctx.globalAlpha = 0.5;
      ctx.drawImage(spr, lerp(g.hipX, g.hdX, k) - 6 + Math.sin(now*7 + i*2)*3 - s/2, lerp(g.hipY + 14, g.hdY - 14, k) - s/2, s, s);
    }
    ctx.restore();
    const spots = [[g.hipX - 15, g.hipY + 4, -0.5], [lerp(g.hipX, g.shX, 0.5) - 16, lerp(g.hipY, g.shY, 0.5), -0.6], [g.shX - 14, g.shY - 2, -0.5],
                   [g.hdX - 15, g.hdY - 8, -0.35], [g.hdX - 5, g.hdY - 17, -0.1], [g.hdX + 7, g.hdY - 16, 0.25]];
    spots.forEach(([x, y, lean], i) => {
      const h = 17 + 7*Math.sin(now*11 + i*2.3), sway = Math.sin(now*8 + i)*3;
      for(const [col, w, hh] of [[INK, 8.5, h + 3], ['#ff5a1f', 6, h], ['#ffe66d', 2.6, h*0.55]]){
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(x - w, y + 4); ctx.quadraticCurveTo(x - w*0.6 + lean*8, y - hh*0.5, x + lean*hh*0.6 + sway, y - hh);
        ctx.quadraticCurveTo(x + w*0.6 + lean*8, y - hh*0.5, x + w, y + 4); ctx.closePath(); ctx.fill();
      }
    });
  }
  if(hasAcc('orbit')) kitOrbit(g, now, false);
  if(hasAcc('wings')){
    const flap = Math.sin(now*3)*0.16;
    for(let pass=0; pass<2; pass++) for(let i=0;i<4;i++){     // ink first, then the feathers, so they read as one wing
      ctx.save();
      ctx.translate(g.shX - 6, g.shY + 5 + i*5);
      ctx.rotate(-2.62 + i*0.3 + flap*(1 + i*0.35));
      const len = 46 - i*8;
      if(pass === 0){ ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(len*0.5, 0, len*0.5 + 2.6, 8.6, 0, 0, Math.PI*2); ctx.fill(); }
      else {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(len*0.5, 0, len*0.5, 6, 0, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#dfe9fa'; ctx.beginPath(); ctx.ellipse(len*0.56, 2.2, len*0.36, 2.2, 0, 0, Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }
  }
  if(hasAcc('cape')){
    const w1 = Math.sin(now*4)*3.5, w2 = Math.sin(now*4 + 1.3)*3.5, col = KIT.cape || KIT.trim;
    const path = () => {
      ctx.beginPath(); ctx.moveTo(g.shX + 5, g.shY - 1); ctx.lineTo(g.shX - 8, g.shY);
      ctx.quadraticCurveTo(g.hipX - 20 + w1*0.5, lerp(g.shY, g.hipY, 0.55), g.hipX - 25 + w1, g.hipY + 15);
      ctx.quadraticCurveTo(g.hipX - 15, g.hipY + 20 + w2*0.4, g.hipX - 5 + w2, g.hipY + 19);
      ctx.closePath();
    };
    ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 4.4; path(); ctx.stroke();
    ctx.fillStyle = col; path(); ctx.fill();
    ctx.strokeStyle = 'rgba(29,18,51,0.22)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(g.shX - 4, g.shY + 6); ctx.quadraticCurveTo(g.hipX - 14 + w1*0.5, lerp(g.shY, g.hipY, 0.6), g.hipX - 16 + w1, g.hipY + 12); ctx.stroke();
  }
}
/* three stars circling the body: the far ones are drawn before it, the near ones after */
function kitOrbit(g, now, front){
  const cx = (g.hipX + g.shX)/2, cy = (g.hipY + g.shY)/2 - 8;
  for(let i=0;i<3;i++){
    const a = now*1.7 + i*2.094;
    if((Math.sin(a) > 0) !== front) continue;
    const x = cx + Math.cos(a)*33, y = cy + Math.sin(a)*10 - Math.cos(a)*9;
    ctx.fillStyle = INK; star5(x, y, 7.4, a);
    ctx.fillStyle = ['#ffe66d','#2de2e6','#ff7ab8'][i]; star5(x, y, 5, a);
  }
}
function kitTorso(g, now){
  const ax = g.hipX, ay = g.hipY - 2, bx = g.shX, by = g.shY + 3;
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, px = -dy/d, py = dx/d;
  ctx.save();
  if(KIT.pat === 'pin'){
    ctx.strokeStyle = KIT.patCol || KIT.trim; ctx.lineWidth = 1.2; ctx.lineCap = 'butt';
    for(const o of [-8, -4, 0, 4, 8]){ ctx.beginPath(); ctx.moveTo(ax + px*o - dx*0.12, ay + py*o - dy*0.12); ctx.lineTo(bx + px*o + dx*0.12, by + py*o + dy*0.12); ctx.stroke(); }
  } else if(KIT.pat === 'shine'){
    const u = (now*0.75) % 1.6 - 0.2;
    if(u > 0 && u < 1){
      ctx.lineCap = 'butt';
      for(const [uu, w, al] of [[u, 5, 0.6], [u + 0.14, 2, 0.35]]){
        if(uu > 1) continue;
        ctx.strokeStyle = 'rgba(255,255,255,' + al + ')'; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(ax + dx*uu + px*11, ay + dy*uu + py*11); ctx.lineTo(ax + dx*uu - px*11, ay + dy*uu - py*11); ctx.stroke();
      }
    }
  } else if(KIT.pat === 'galaxy'){
    ctx.lineCap = 'round'; ctx.lineWidth = 25;
    ctx.strokeStyle = 'hsl(' + (262 + 26*Math.sin(now*0.8)) + ',68%,24%)';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = 'rgba(255,95,168,0.4)'; dot(ax + dx*0.35 + px*3, ay + dy*0.35 + py*3, 6);
    ctx.fillStyle = 'rgba(45,226,230,0.3)'; dot(ax + dx*0.75 - px*4, ay + dy*0.75 - py*4, 5);
    for(let i=0;i<9;i++){
      const u = ((i*0.37) % 1)*1.05 - 0.02, o = ((i*0.61) % 1 - 0.5)*19;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.65*Math.abs(Math.sin(now*2.2 + i*1.9))) + ')';
      dot(ax + dx*u + px*o, ay + dy*u + py*o, 0.9 + (i % 3)*0.5);
    }
  }
  ctx.restore();
}
function kitFront(g, now){ if(hasAcc('orbit')) kitOrbit(g, now, true); }
/* things worn on the head. x,y is its centre, r its radius, hs the hair style (which sets how high a hat sits) */
function headAcc(x, y, r, hs){
  const now = gearNow();
  const top = hs === 'afro' ? y - 29 : hs === 'flat' ? y - 24.5 : hs === 'curls' ? y - 24 : y - 16.5;
  ctx.save();
  if(hasAcc('mask')){
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.clip();
    ctx.fillStyle = KIT.band; ctx.fillRect(x - r, y - 8, r*2, 12.5);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + 7.6, y - 0.8, 4.2, 3.3, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = INK; dot(x + 9, y - 0.9, 2);
  }
  if(hasAcc('shades')){
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 2, y - 2.4); ctx.lineTo(x - 7, y - 1.2); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x + 1.2, y - 6, 16.4, 10, 3.2); ctx.fill();
    ctx.fillStyle = '#3a2468'; ctx.beginPath(); ctx.roundRect(x + 3, y - 4.4, 12.8, 6.8, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + 6, y + 1); ctx.lineTo(x + 9.5, y - 3.4); ctx.stroke();
  }
  if(hasAcc('cap')){
    const col = KIT.cap || KIT.trim, cy = y - 3;
    const dome = rr => { ctx.beginPath(); ctx.arc(x - 0.5, cy, rr, Math.PI, Math.PI*2); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = INK; dome(r + 4); ctx.beginPath(); ctx.roundRect(x + 5, cy - 4.4, 22, 8.6, 4); ctx.fill();
    ctx.fillStyle = col; dome(r + 1.8); ctx.beginPath(); ctx.roundRect(x + 6, cy - 2.4, 19, 4.6, 2.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(x - 4, cy - 4, 8, Math.PI, Math.PI*1.7); ctx.lineTo(x - 4, cy - 4); ctx.fill();
    ctx.fillStyle = INK; dot(x - 0.5, cy - r - 2, 2.6); ctx.fillStyle = col; dot(x - 0.5, cy - r - 2, 1.4);
  }
  if(hasAcc('phones')){
    const col = KIT.phones || KIT.trim;
    ctx.lineCap = 'round';
    for(const [c2, w] of [[INK, 7.4], [col, 3.4]]){ ctx.strokeStyle = c2; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x - 3, y + 1, Math.max(r + 5, y - top + 6), Math.PI*1.12, Math.PI*1.62); ctx.stroke(); }
    ctx.fillStyle = INK; dot(x - 7, y + 2, 8.6);
    ctx.fillStyle = col; dot(x - 7, y + 2, 6.3);
    ctx.fillStyle = INK; dot(x - 7, y + 2, 2.8);
  }
  if(hasAcc('crown')){
    const by = top + 3, cx = x - 2;
    const pts = [cx - 12, by, cx - 14, by - 13, cx - 7, by - 6.5, cx, by - 16, cx + 7, by - 6.5, cx + 14, by - 13, cx + 12, by];
    const path = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for(let i=2;i<pts.length;i+=2) ctx.lineTo(pts[i], pts[i+1]); ctx.closePath(); };
    ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 4.6; path(); ctx.stroke();
    ctx.fillStyle = '#ffc93c'; path(); ctx.fill();
    ctx.fillStyle = '#fff1b0'; ctx.fillRect(cx - 11, by - 4, 22, 2);
    ctx.fillStyle = '#ff5d5d'; dot(cx, by - 9.5, 2.1);
    ctx.fillStyle = '#2de2e6'; dot(cx - 8.5, by - 6.6, 1.5); dot(cx + 8.5, by - 6.6, 1.5);
  }
  if(hasAcc('halo')){
    const hy = top - 8 + Math.sin(now*2.4)*1.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.55; ctx.drawImage(glowSpr('gold'), x - 25, hy - 24, 48, 48); ctx.restore();
    for(const [c2, w] of [[INK, 6.2], ['#ffe66d', 3.2]]){ ctx.strokeStyle = c2; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(x - 1, hy, 13.5, 4.4, 0, 0, Math.PI*2); ctx.stroke(); }
  }
  if(hasAcc('helmet')){
    const cx = x - 1, cy = y - 4, R = Math.max(r + 11, y - top + 8);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(cx, y + r + 6, 15, 5.6, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#d9deea'; ctx.beginPath(); ctx.ellipse(cx, y + r + 6, 12.6, 3.4, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(190,235,255,0.17)'; dot(cx, cy, R);
    ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(cx, cy, R - 0.4, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R - 6, Math.PI*1.12, Math.PI*1.42); ctx.stroke();
  }
  ctx.restore();
}

/* ══ 2. THE CLIMB ════════════════════════════════════════ */
/* everything the player has ever done, added up: the rarest gear is earned from these, not bought */
let life = { makes:0, swishes:0, perfects:0, bb:0, games:0, days:0, coins:0, day:'' };
loadKey('bbLife', v => {
  const o = JSON.parse(v);
  if(!o || typeof o !== 'object') return;
  for(const k in life){
    if(k === 'day'){ if(typeof o.day === 'string') life.day = o.day; }
    else if(Number.isFinite(o[k])) life[k] = Math.max(0, Math.floor(o[k]));
  }
});
const num = n => Math.round(n).toLocaleString('en-US');
const FEATS = {
  makes5k:   { txt:'sink 5,000 baskets, all games added up',  unit:'BASKETS', now:() => life.makes, need:5000 },
  makes25k:  { txt:'sink 25,000 baskets, all games added up', unit:'BASKETS', now:() => life.makes, need:25000 },
  score1500: { txt:'score 1,500 in a single classic game',    unit:'BEST SCORE', now:() => best, need:1500 },
  bb250:     { txt:'hit 250 buzzer beaters, all games added up', unit:'BUZZER BEATERS', now:() => life.bb, need:250 },
  days100:   { txt:'play on 100 different days',              unit:'DAYS', now:() => life.days, need:100 },
  all:       { txt:'own every other ball and outfit',         unit:'ITEMS', now:() => gearOwned(true), need:0 },
};
const ballIds = () => ['default', ...BADGES.map(b => b.id), ...Object.keys(SHOP_BALLS)];
const ballOwned = id => id === 'default' || unlocked.has(id) || ownedBalls.has(id);
/* balls and outfits owned; skipLast leaves out the one prize that is earned by owning the rest */
function gearOwned(skipLast){
  let n = 0;
  for(const id of ballIds()) if(ballOwned(id) && !(skipLast && SKINS[id].feat === 'all')) n++;
  for(const id in KITS) if(ownedKits.has(id)) n++;
  return n;
}
FEATS.all.need = ballIds().length + Object.keys(KITS).length - 1;
function featDone(f){ const F = FEATS[f]; return !!F && F.now() >= F.need; }
/* hand over anything a feat has earned */
function checkFeats(say){
  let got = false;
  for(let pass=0; pass<2; pass++){      // twice: the last prize depends on the others
    for(const id in SHOP_BALLS){
      const b = SHOP_BALLS[id];
      if(b.feat && !ownedBalls.has(id) && featDone(b.feat)){ ownedBalls.add(id); got = true; if(say) addToast(RARITY[b.r].name + ' BALL — ' + b.name, 'earned: ' + FEATS[b.feat].txt); }
    }
    for(const id in KITS){
      const k = KITS[id];
      if(k.feat && !ownedKits.has(id) && featDone(k.feat)){ ownedKits.add(id); got = true; if(say) addToast(RARITY[k.r].name + ' OUTFIT — ' + k.name, 'earned: ' + FEATS[k.feat].txt); }
    }
  }
  if(got) saveMeta();
  return got;
}
/* once at the end of every game, whatever the mode */
function lifeAddRun(gain){
  life.makes += makes; life.swishes += swishes; life.perfects += perfects; life.bb += bbCount; life.games++;
  life.coins += Math.max(0, gain | 0);
  const today = dailyKey();
  if(life.day < today){ life.day = today; life.days++; }      // only forwards: winding the clock back and forth earns nothing
  try{ localStorage.setItem('bbLife', JSON.stringify(life)); }catch(e){}
  checkFeats(true);
}
try{ checkFeats(false); }catch(e){}

/* ══ 3. THE SCREEN ═══════════════════════════════════════ */
let lockerTab = 'balls', lockerSel = skin, lockerOpenNow = false, lockerCount = 0, lockerTotal = 0;
let lkBurst = null;                      // the little celebration when something new is bought
const swatchKit = k => 'linear-gradient(180deg, ' + k.jersey + ' 0 46%, ' + k.trim + ' 46% 56%, ' + k.shorts + ' 56% 100%)';
const swatchCourt = c => 'linear-gradient(180deg, ' + c.sw[0] + ' 0 58%, ' + c.sw[1] + ' 58% 100%)';
/* point the game's pens at another canvas for a moment */
function withCtx(c2, fn){ const keep = ctx; ctx = c2; try{ fn(); } finally { ctx = keep; } }
/* the shooter, wearing kitObj, drawn so that his feet stand at (fx, fy) at the given size */
function drawShooterOn(c2, kitObj, fx, fy, scale, noBall){
  const keep = KIT, keepBall = ball;
  KIT = kitObj;
  if(noBall) ball = null;                // a card shows the outfit, not whatever ball happens to be mid-bounce
  try{ withCtx(c2, () => { c2.save(); c2.translate(fx, fy); c2.scale(scale, scale); c2.translate(-L.SX, -FLOOR); drawShooter(); c2.restore(); }); }
  finally { KIT = keep; ball = keepBall; }
}
const kitFor = (lookId, kitId) => Object.assign({}, LOOKS[lookId] || LOOKS.ace, KITS[kitId] || KITS.rookie);

/* every card's picture is drawn once with the real pens and kept */
const THUMB = 132, thumbs = {};
function thumbCanvas(key, paint){
  if(thumbs[key]) return thumbs[key];
  const c = document.createElement('canvas'); c.width = c.height = THUMB*2;
  const g = c.getContext('2d'); g.scale(2, 2);
  try{ paint(g); }catch(e){}
  return thumbs[key] = c;
}
function thumbBall(id){
  return thumbCanvas('b:' + id, g => withCtx(g, () => {
    g.translate(THUMB/2, THUMB/2); g.scale(2.25, 2.25);
    drawBallShape({ x:0, y:0, vx:0, vy:0, rot:-0.45, alpha:1, held:true, squashT:0 }, false, SKINS[id]);
  }));
}
function thumbBust(lookId, kitId){
  // head and shoulders: where the hat, the shades and the cape are
  return thumbCanvas('k:' + lookId + ':' + kitId, g => {
    g.translate(THUMB/2, THUMB/2); g.scale(1.16, 1.16); g.translate(-5, 96);
    drawShooterOn(g, kitFor(lookId, kitId), 0, 0, 1, true);
  });
}
/* courts: each backdrop is painted once, small, and the real one put back */
const courtPics = {};
function buildCourtPics(){
  const key = LMODE + (nightMode ? 'n' : 'd');
  if(courtPics.key === key) return;
  courtPics.key = key;              // set first: a painter that fails must not have this tried again every frame
  // painted small, straight into a spare canvas: the real backdrop is never touched
  const side = Math.min(W, H), k = 320/side;
  const wide = document.createElement('canvas'); wide.width = Math.round(W*k); wide.height = Math.round(H*k);
  const sx = LMODE === 'land' ? (W - side)*0.72*k : 0, sy = LMODE === 'land' ? 0 : wide.height - 320;
  for(const id in COURTS){
    try{
      courtPicture(wide, id);
      const c = document.createElement('canvas'); c.width = c.height = 320;
      c.getContext('2d').drawImage(wide, sx, sy, 320, 320, 0, 0, 320, 320);
      courtPics[id] = c;
    }catch(e){}
  }
}
function thumbCourt(id){
  buildCourtPics();
  return thumbCanvas('c:' + id + ':' + courtPics.key, g => { if(courtPics[id]) g.drawImage(courtPics[id], 0, 0, THUMB, THUMB); });
}

/* one list per tab. how = the line under the name; prog = how far along a locked item is */
function lockerItems(){
  const rank = it => RARITY[it.r].rank*1e6 + (it.cost > 0 ? it.cost : it.has || it.free ? 0 : 9e5);
  if(lockerTab === 'looks') return Object.keys(LOOKS).map(id => {
    const l = LOOKS[id];
    return { id, name:l.name, r:'common', has:true, on: look === id, how:'every player is free. pick the one that feels like you', cost:-1, art:() => thumbBust(id, kit) };
  });
  if(lockerTab === 'kits') return Object.keys(KITS).map(id => {
    const k = KITS[id], has = kitOwned(id), rv = k.rival ? RIVALS.find(r => r.id === k.rival) : null, F = k.feat ? FEATS[k.feat] : null;
    return { id, name:k.name, r:k.r, has, on: kit === id, cost:k.cost, free: id === 'rookie', say:k.say,
      how: k.say, req: has ? (rv ? 'won from ' + rv.name : F ? 'earned: ' + F.txt : '') : rv ? 'beat ' + rv.name + ' (' + rv.score + ') to win it' : F ? F.txt : '',
      prog: has ? null : rv ? { now: best, need: rv.score, unit:'BEST SCORE' } : F ? { now: F.now(), need: F.need, unit: F.unit } : { now: coins, need: k.cost, unit:'COINS' },
      art:() => thumbBust(look, id) };
  }).sort((a, b) => rank(a) - rank(b));
  if(lockerTab === 'courts') return Object.keys(COURTS).map(id => {
    const c = COURTS[id], has = courtUnlocked(id), r = courtRival(id);
    return { id, name:c.name, r: ['common','rare','rare','epic','epic'][Math.min(4, Object.keys(COURTS).indexOf(id))], has, on: court === id, cost:-1,
      how: (COURT_RULES[id] ? 'house rule: ' : '') + courtRuleText(id), req: has || !r ? '' : 'beat ' + r.name + ' (' + r.score + ') to win it',
      prog: has ? null : { now: best, need: r.score, unit:'BEST SCORE' }, art:() => thumbCourt(id) };
  });
  return ballIds().map(id => {
    const sk = SKINS[id], b = BADGES.find(x => x.id === id), has = ballOwned(id), F = sk.feat ? FEATS[sk.feat] : null;
    return { id, name:sk.name, r: sk.r || 'common', has, on: skin === id, cost: sk.cost > 0 ? sk.cost : -1, free: id === 'default' || !!b, say: sk.say,
      how: sk.say || '', req: has ? (b ? 'earned: ' + b.desc : F ? 'earned: ' + F.txt : '') : b ? b.desc + ' to unlock it' : F ? F.txt : '',
      prog: has || b ? null : F ? { now: F.now(), need: F.need, unit: F.unit } : { now: coins, need: sk.cost, unit:'COINS' },
      art:() => thumbBall(id) };
  }).sort((a, b) => rank(a) - rank(b));
}
function lockerEquipped(){ return lockerTab === 'kits' ? kit : lockerTab === 'courts' ? court : lockerTab === 'looks' ? look : skin; }
/* (the name is older than the screen: this repaints the whole wall of cards) */
function renderBadgeWall(){
  const wall = $('lockerGrid');
  if(!wall) return;
  const ballsOwned = ballIds().filter(ballOwned).length, kitsOwned = ownedKits.size,
        courtsOwned = Object.keys(COURTS).filter(courtUnlocked).length;
  const ballsAll = ballIds().length, kitsAll = Object.keys(KITS).length, courtsAll = Object.keys(COURTS).length;
  lockerCount = ballsOwned + kitsOwned + courtsOwned; lockerTotal = ballsAll + kitsAll + courtsAll;
  renderShopNudge();
  if(!lockerOpenNow) return;             // the cards are only drawn while someone is looking at them
  const items = lockerItems();
  if(!items.some(it => it.id === lockerSel)) lockerSel = lockerEquipped();
  wall.innerHTML = '';
  for(const it of items){
    const cell = document.createElement('div');
    cell.className = 'lkCard r-' + it.r + (it.has ? '' : ' locked') + (it.on ? ' equipped' : '') + (lockerSel === it.id ? ' sel' : '');
    cell.setAttribute('role', 'button');
    cell.appendChild(it.art());
    const nm = document.createElement('b'); nm.textContent = it.name; cell.appendChild(nm);
    const st = document.createElement('span');
    if(it.on){ st.className = 'on'; st.textContent = 'EQUIPPED'; }
    else if(it.has){ st.className = 'own'; st.textContent = 'OWNED'; }
    else if(it.cost > 0){ st.className = 'price' + (coins >= it.cost ? ' can' : ''); st.textContent = num(it.cost); }
    else { st.className = 'lock'; st.textContent = 'LOCKED'; }
    cell.appendChild(st);
    if(!it.has && it.prog){ const bar = document.createElement('u'); bar.style.width = Math.max(2, Math.min(100, it.prog.now/it.prog.need*100)) + '%'; cell.appendChild(bar); }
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
  $('tab_balls').lastChild.textContent = ' ' + ballsOwned + '/' + ballsAll;
  $('tab_kits').lastChild.textContent = ' ' + kitsOwned + '/' + kitsAll;
  $('tab_courts').lastChild.textContent = ' ' + courtsOwned + '/' + courtsAll;
  $('lkCollTxt').textContent = lockerCount + ' OF ' + lockerTotal + ' COLLECTED';
  $('lkCollBar').style.width = (lockerCount/lockerTotal*100) + '%';
}
/* what the wallet can buy right now, and the next thing worth saving for */
function shopList(){
  const out = [];
  for(const id in KITS) if(KITS[id].cost > 0 && !ownedKits.has(id)) out.push({ tab:'kits', id, name:KITS[id].name, cost:KITS[id].cost, what:'OUTFIT' });
  for(const id in SHOP_BALLS) if(SHOP_BALLS[id].cost > 0 && !ownedBalls.has(id)) out.push({ tab:'balls', id, name:SHOP_BALLS[id].name, cost:SHOP_BALLS[id].cost, what:'BALL' });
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
  sub.textContent = can ? 'NEW GEAR TO BUY' : lockerTotal ? lockerCount + ' OF ' + lockerTotal : '';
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
  delete faceCache['duel-me'];           // the player's own portrait in a duel follows what they wear
  if(lockerTab === 'kits') setKit(id);
  else if(lockerTab === 'courts') setCourt(id);
  else if(lockerTab === 'looks') setLook(id);
  else { skin = id; try{ localStorage.setItem('bbSkin', id); }catch(_){} }
}
let lockerShown = null;                  // the item the showcase is playing
function renderLockerDetail(id){
  const it = lockerItems().find(x => x.id === id);
  if(!it) return;
  lockerShown = it;
  $('lkShow').dataset.r = it.r;
  $('lkRar').textContent = lockerTab === 'looks' ? 'PLAYER' : RARITY[it.r].name + (lockerTab === 'balls' ? ' BALL' : lockerTab === 'kits' ? ' OUTFIT' : ' COURT');
  $('ldName').textContent = it.name;
  $('ldDesc').textContent = it.how || '';
  $('lkReq').textContent = it.req || '';
  $('lkReq').style.display = it.req ? '' : 'none';
  $('lkReq').classList.toggle('done', !!it.has);
  const pg = $('lkProg');
  if(it.prog){
    pg.style.display = '';
    $('lkProgBar').style.width = Math.max(1.5, Math.min(100, it.prog.now/it.prog.need*100)) + '%';
    $('lkProgTxt').textContent = num(Math.min(it.prog.now, it.prog.need)) + ' / ' + num(it.prog.need) + ' ' + it.prog.unit;
  } else pg.style.display = 'none';
  const btn = $('ldEquipBtn');
  const buyable = !it.has && it.cost > 0;
  btn.textContent = it.has ? (it.on ? 'EQUIPPED' : 'EQUIP')
    : buyable ? (coins >= it.cost ? 'BUY · ' + num(it.cost) : num(it.cost - coins) + ' COINS TO GO') : 'LOCKED';
  btn.classList.toggle('locked', (it.has && it.on) || (!it.has && !(buyable && coins >= it.cost)));
  btn.classList.toggle('buy', buyable && coins >= it.cost);
}
function lockerAction(){
  if(!lockerOpenNow) return;        // the button can still be reached by keyboard while the screen is hidden
  const it = lockerItems().find(x => x.id === lockerSel);
  if(!it) return;
  if(it.has){ lockerEquip(it.id); }
  else if(it.cost > 0 && coins >= it.cost && (lockerTab === 'kits' || lockerTab === 'balls')){
    coins -= it.cost;
    if(lockerTab === 'kits'){ ownedKits.add(it.id); setKit(it.id); }
    else { ownedBalls.add(it.id); skin = it.id; try{ localStorage.setItem('bbSkin', it.id); }catch(_){} }
    saveMeta(); renderWallet();
    checkFeats(true);
    AudioFX.jingle(5, RARITY[it.r].rank >= 2 ? 12 : 8);
    if(RARITY[it.r].rank >= 3) setTimeout(() => { if(AudioFX.ctx) AudioFX.jingle(7, 14); }, 240);
    lkBurst = { t0: performance.now(), col: RARITY[it.r].col, n: 26 + RARITY[it.r].rank*14 };
    addToast('NEW ' + RARITY[it.r].name + (lockerTab === 'kits' ? ' OUTFIT — ' : ' BALL — ') + it.name, it.say || 'yours');
  } else return;
  renderBadgeWall();
}
function setLockerTab(t){
  lockerTab = t; lockerSel = lockerEquipped();
  renderBadgeWall();
  $('lockerGrid').scrollTop = 0;
}
function openLocker(){
  if(state !== 'title') return;
  checkFeats(true);
  lockerOpenNow = true;
  lockerSel = lockerEquipped();
  renderBadgeWall();
  $('lockerOverlay').classList.remove('hidden');
  cancelAnimationFrame(lockerRaf);
  lockerRaf = requestAnimationFrame(lockerFrame);
}
function closeLocker(){
  const was = lockerOpenNow;
  lockerOpenNow = false;
  cancelAnimationFrame(lockerRaf);
  $('lockerOverlay').classList.add('hidden');
  if(was && document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/* ── the showcase: the selected item, alive ── */
let lockerRaf = 0;
function lockerFrame(){
  if(!lockerOpenNow) return;
  lockerRaf = requestAnimationFrame(lockerFrame);
  paintShowcase();
}
function paintShowcase(){
  const cvs = $('lkStage'), it = lockerShown;
  if(!cvs || !it) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(cvs.clientWidth*dpr), h = Math.round(cvs.clientHeight*dpr);
  if(w < 8 || h < 8) return;
  if(cvs.width !== w || cvs.height !== h){ cvs.width = w; cvs.height = h; }
  const g = cvs.getContext('2d'), t = performance.now()/1000, rank = RARITY[it.r].rank;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  const col = it.r === 'mythic' ? 'hsl(' + ((t*40) % 360) + ',90%,66%)' : RARITY[it.r].col;
  // the light the item stands in: brighter, and turning, the rarer it is
  const cx = w/2, cy = h*0.5, rad = Math.max(w, h)*0.62;
  const bg = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
  bg.addColorStop(0, col); bg.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.2 + rank*0.07; g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if(rank >= 2){
    g.save(); g.translate(cx, cy); g.rotate(t*0.25); g.fillStyle = col; g.globalAlpha = 0.05 + rank*0.022;
    for(let i=0;i<10;i++){ g.rotate(Math.PI/5); g.beginPath(); g.moveTo(0, 0); g.lineTo(rad*1.2, -rad*0.11); g.lineTo(rad*1.2, rad*0.11); g.closePath(); g.fill(); }
    g.restore();
  }
  if(rank >= 3){
    g.fillStyle = '#ffffff';
    for(let i=0;i<14;i++){
      const px = (i*0.6180339) % 1, sp = 0.05 + (i % 5)*0.016, py = 1 - ((t*sp + i*0.37) % 1);
      g.globalAlpha = 0.25 + 0.5*Math.abs(Math.sin(t*2.6 + i));
      g.beginPath(); g.arc(px*w, py*h, (1 + (i % 3))*dpr*0.9, 0, Math.PI*2); g.fill();
    }
  }
  g.globalAlpha = 1;
  if(lockerTab === 'balls'){
    // the ball flies a lazy figure of eight, so its trail shows
    const S = Math.min(h/104, w/86), ww = w/S, hh = h/S, A = Math.max(6, Math.min(ww/2 - 30, 80)), B = Math.min(hh*0.14, 26);
    const pos = tt => ({ x: ww/2 + A*Math.sin(tt*2.5), y: hh*0.47 + B*Math.sin(tt*5 + 0.6) });
    const tr = []; for(let i=13;i>=0;i--) tr.push(pos(t - i/60));
    const p = tr[13], q = tr[12];
    const b = { x:p.x, y:p.y, vx:(p.x - q.x)*60, vy:(p.y - q.y)*60, rot:t*4.4, alpha:1, held:false, squashT:0 };
    g.save(); g.scale(S, S);
    withCtx(g, () => { drawTrail(tr, SKINS[it.id], 0, t*1000); drawBallShape(b, false, SKINS[it.id]); });
    g.restore();
  } else if(lockerTab === 'courts'){
    buildCourtPics();
    const pic = courtPics[it.id], s = Math.min(w*0.86, h*0.9);
    if(pic){
      const x = (w - s)/2, y = (h - s)/2, rr = s*0.07;
      g.save(); g.beginPath(); g.roundRect(x, y, s, s, rr); g.clip(); g.drawImage(pic, x, y, s, s); g.restore();
      g.strokeStyle = '#1d1233'; g.lineWidth = Math.max(3, s*0.022); g.beginPath(); g.roundRect(x, y, s, s, rr); g.stroke();
    }
  } else {
    // the player, wearing it, dribbling
    const S = Math.min(h/205, w/150), fy = h*0.5 + 78*S;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(w/2, fy + 6*S, 62*S, 9*S, 0, 0, Math.PI*2); g.fill();
    g.strokeStyle = col; g.globalAlpha = 0.55; g.lineWidth = 2*S; g.beginPath(); g.ellipse(w/2, fy + 6*S, 62*S, 9*S, 0, 0, Math.PI*2); g.stroke(); g.globalAlpha = 1;
    drawShooterOn(g, lockerTab === 'looks' ? kitFor(it.id, kit) : kitFor(look, it.id), w/2 - 12*S, fy, S);
  }
  // the moment of buying: a burst in the item's colour
  if(lkBurst){
    const age = (performance.now() - lkBurst.t0)/1000;
    if(age > 1.3) lkBurst = null;
    else {
      g.save();
      g.globalAlpha = Math.max(0, 0.7 - age*2.4); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      for(let i=0;i<lkBurst.n;i++){
        const a = i*2.399963, sp = (0.22 + ((i*0.137) % 1)*0.5)*Math.min(w, h);
        const x = cx + Math.cos(a)*sp*age*1.5, y = cy + Math.sin(a)*sp*age*1.5 + h*0.55*age*age;
        g.globalAlpha = Math.max(0, 1 - age/1.3); g.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? lkBurst.col : '#ffc93c';
        g.save(); g.translate(x, y); g.rotate(a + age*9); g.fillRect(-4*dpr, -2.4*dpr, 8*dpr, 4.8*dpr); g.restore();
      }
      g.restore();
    }
  }
}
