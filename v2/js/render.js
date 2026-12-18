/* ── v2 drawing ────────────────────────────────────────────
   Everything in play is drawn in WORLD space under a camera; the meter,
   banners and popups are drawn in SCREEN space so they stay crisp and put. */

/* camera ------------------------------------------------- */
function shotApexY(tg){
  // top of the perfect arc for this hoop, so the frame always holds the whole shot
  const d = tgtX(tg) - LX, h = LY - tgtY(tg) + 4;
  const th = shotAngle(Math.max(60, d), h);
  const vy = requiredV(tg)*Math.sin(th);
  return LY - vy*vy/(2*GRAV);
}
function camGoal(){
  const port = LMODE === 'port';
  if(state === 'over') return { x: W/2, y: H/2, z: 1 };
  let l = L.SX - (port ? 60 : 100), r = L.SX + 120, t = FLOOR - 190;
  if(state === 'title'){
    // landscape: shooter and first hoop, the poster shot. portrait: a hero close-up of the
    // shooter, so the logo and PLAY get the sky to themselves
    r = L.SX + (port ? 190 : 520);
  } else {
    const hs = hoop2 ? [hoop, hoop2] : [hoop];
    for(const hp of hs){
      r = Math.max(r, tgtX(hp) + RIM_R + 70);
      t = Math.min(t, tgtY(hp) - 120, shotApexY(hp) - 22);
    }
    if(ball && !ball.held){                    // overpowered moonshots: follow the ball up
      t = Math.min(t, ball.y - 44);
      r = Math.max(r, Math.min(W, ball.x + 44));
    }
  }
  // the scoreboard owns the top strip: the arc has to fit underneath it
  const hudPad = state === 'title' ? 0 : H*0.13;
  const z = clamp(Math.min(W/(r - l), (H - hudPad)/(H - t)), 1, port ? (state === 'title' ? 1.9 : 1.32) : 1.5);
  const hw = W/(2*z), hh = H/(2*z);
  return { x: clamp(l + hw, hw, W - hw), y: H - hh, z };
}
function updateCam(dt){
  const g = camGoal();
  if(!cam.ready){ cam.x = g.x; cam.y = g.y; cam.z = g.z; cam.ready = true; return; }
  const k = 1 - Math.exp(-dt*4.5);
  cam.x += (g.x - cam.x)*k; cam.y += (g.y - cam.y)*k; cam.z += (g.z - cam.z)*k;
}
function layerXf(p){
  const zL = 1 + (cam.z - 1)*p;
  ctx.translate(W/2, H/2); ctx.scale(zL, zL);
  ctx.translate(-W/2 - (cam.x - W/2)*p, -H/2 - (cam.y - H/2)*p);
}
const w2sX = x => (x - cam.x)*cam.z + W/2;
const w2sY = y => (y - cam.y)*cam.z + H/2;

/* ink helpers: every shape is a colour fill sitting on a fat INK stroke */
function inkLine(pts, w, col, ink){
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for(let i=2;i<pts.length;i+=2) ctx.lineTo(pts[i], pts[i+1]);
  };
  ctx.strokeStyle = INK; ctx.lineWidth = w + (ink === undefined ? 4.4 : ink); path(); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = w; path(); ctx.stroke();
}
function ik(ax, ay, bx, by, l1, l2, dir){
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.5;
  if(d > max){ dx *= max/d; dy *= max/d; d = max; }
  const a = (l1*l1 - l2*l2 + d*d)/(2*d), h = Math.sqrt(Math.max(0, l1*l1 - a*a));
  const ux = dx/d, uy = dy/d;
  return [ax + ux*a - uy*h*dir, ay + uy*a + ux*h*dir, ax + dx, ay + dy];
}

/* the ball ------------------------------------------------ */
function drawBallShape(b, live, skO){
  ctx.save();
  ctx.translate(b.x, b.y);
  const sp = Math.hypot(b.vx, b.vy);
  // flame aura by rarity tier — sprite-based, never shadowBlur
  if(live && fxTier() >= 1){
    const spr = ballFlameSprite();
    const ang = (!b.held && sp > 60) ? Math.atan2(b.vy, b.vx) : -Math.PI/2;
    const flick = 1 + 0.15*Math.sin(performance.now()/45) + (Math.random()-0.5)*0.1;
    // in the hands the aura stays tight, so it never washes out the shooter
    const sz = 72 * [1, 1, 1.3, 1.6, 1.6][fxTier()] * flick * (b.held ? 0.62 : 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (b.held ? 0.55 : 0.85) * b.alpha;
    ctx.drawImage(spr, -Math.cos(ang)*10 - sz/2, -Math.sin(ang)*10 - sz/2, sz, sz);
    ctx.globalAlpha = (b.held ? 0.3 : 0.5) * b.alpha;
    ctx.drawImage(spr, -Math.cos(ang)*22 - sz*0.35, -Math.sin(ang)*22 - sz*0.35, sz*0.7, sz*0.7);
    ctx.restore();
  }
  // squash & stretch: stretch along velocity in flight, squash on impacts
  if(!b.held && sp > 60){
    const ang = Math.atan2(b.vy, b.vx);
    const st = b.squashT > 0 ? -0.30 * (b.squashT/0.12) : clamp(sp/VMAX, 0, 1) * 0.2;
    ctx.rotate(ang); ctx.scale(1+st, 1-st); ctx.rotate(-ang);
  }
  ctx.rotate(b.rot);
  ctx.globalAlpha = b.alpha;
  const R2 = BALL_R + 1.5;
  const sk = skO || SKINS[skin] || SKINS.default;
  const fancy = !!(sk.pat || sk.glow || sk.ring) && typeof ballUnder === 'function';
  if(fancy) ballUnder(sk, R2, b);          // glows, rings and coronas that sit behind the ball
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(0, 0, R2 + 2.2, 0, Math.PI*2); ctx.fill();
  const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, R2 + 1);
  g.addColorStop(0, sk.c[0]); g.addColorStop(0.7, sk.c[1]); g.addColorStop(1, sk.c[2]);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, R2, 0, Math.PI*2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, R2, 0, Math.PI*2); ctx.clip();
  // a patterned ball paints its own face; plain ones (and a few patterns) keep the classic seams
  if(!(fancy && sk.pat && ballPat(sk, R2, b))){
    ctx.strokeStyle = sk.seam; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(-R2, 0); ctx.lineTo(R2, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -R2); ctx.lineTo(0, R2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-R2*1.25, 0, R2*1.05, -1, 1); ctx.stroke();
    ctx.beginPath(); ctx.arc(R2*1.25, 0, R2*1.05, Math.PI-1, Math.PI+1); ctx.stroke();
  }
  ctx.restore();
  if(fancy) ballOver(sk, R2, b);           // the front half of a ring, sparks in orbit
  ctx.restore();
}
/* the streak behind a ball in flight, and whatever its skin leaves in the air */
function drawTrail(tr, sk, tier, nowMs){
  const trailC = tier >= 4 ? 'hsl(' + ((nowMs/8)%360) + ',90%,65%)'
    : tier >= 3 ? '#9fd0ff'
    : tier >= 2 ? '#ffd23f'
    : tier >= 1 ? '#ff8c42'
    : (sk.trail === 'PRISM' ? 'hsl(' + ((nowMs/8)%360) + ',90%,65%)' : sk === SKINS.default ? CREAM : sk.trail);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = trailC;
  const n = tr.length;
  const seg = (from, to, wdt, alpha) => {
    ctx.globalAlpha = alpha; ctx.lineWidth = wdt;
    ctx.beginPath();
    ctx.moveTo(tr[from].x, tr[from].y);
    for(let i=from+1;i<=to;i++) ctx.lineTo(tr[i].x, tr[i].y);
    ctx.stroke();
  };
  const a = Math.floor(n/3), b2 = Math.floor(2*n/3);
  if(a > 0) seg(0, a, 4, 0.16);
  if(b2 > a) seg(a, b2, 8, 0.24);
  if(n-1 > b2) seg(b2, n-1, 13, 0.34);
  ctx.globalAlpha = 1;
  if(sk.tfx && typeof trailFx === 'function') trailFx(sk, tr, nowMs);
}

/* the hoop ------------------------------------------------ */
function drawHoopAt(hx, hy, opts){
  opts = opts || {};
  const bx = hx + RIM_R + 7, px = bx + 17;
  const golden = !!opts.golden;
  ctx.save();
  ctx.globalAlpha = (opts.alpha !== undefined ? Math.max(0, opts.alpha) : 1) * (opts.ghost ? 0.4 : 1);
  // pole, foot and arm
  inkLine([px, FLOOR - 2, px, hy - 98], 9, nightMode ? '#2b2170' : '#4a2a7c');
  ctx.strokeStyle = nightMode ? '#4a3da0' : '#7a52b3'; ctx.lineWidth = 2.2; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(px - 2.6, FLOOR - 6); ctx.lineTo(px - 2.6, hy - 94); ctx.stroke();
  inkLine([px - 12, FLOOR - 2, px + 12, FLOOR - 2], 5, '#4a2a7c');
  inkLine([px, hy - 90, bx + 6, hy - 74], 6, nightMode ? '#2b2170' : '#4a2a7c');
  // wind flag on the pole
  if(opts.flag && wind !== 0){
    const dir = Math.sign(wind), len = 16 + Math.abs(wind)/115*24;
    const fl = Math.sin(netT*1.7)*3;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(px, hy - 121); ctx.lineTo(px + dir*(len + 4), hy - 113 + fl); ctx.lineTo(px, hy - 103);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7af0e4';
    ctx.beginPath();
    ctx.moveTo(px, hy - 117.5); ctx.lineTo(px + dir*len, hy - 113 + fl); ctx.lineTo(px, hy - 106.5);
    ctx.closePath(); ctx.fill();
    inkLine([px, hy - 122, px, hy - 98], 3, '#4a2a7c', 3);
  }
  // backboard
  if(golden){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.8;
    ctx.drawImage(FX.glow.gold, bx - 26, hy - 104, 60, 136);
    ctx.restore();
  }
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(bx - 2.4, hy - 89, 14.8, 106, 4); ctx.fill();
  ctx.fillStyle = golden ? '#ffe98a' : CREAM;
  ctx.beginPath(); ctx.roundRect(bx, hy - 86.6, 10, 101.2, 2.4); ctx.fill();
  ctx.fillStyle = golden ? '#ffc93c' : '#ff5d5d';
  ctx.fillRect(bx, hy - 44, 3.4, 40);
  // what this hoop pays, in words, on every hoop in a game
  // (it steps out while an announcement card is sitting where it would be)
  const tagY = hy - 101;
  if((opts.pts || opts.deep) && !(performance.now() < bannerUntil && w2sY(tagY) < bannerBottom + 16)){
    const txt = hoopPts(!!opts.deep) + ' PTS', cx = bx + 5, cy = tagY, w = 46, h = 19;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(cx - w/2 - 2.6, cy - h/2 - 2.6, w + 5.2, h + 5.2, 9); ctx.fill();
    ctx.fillStyle = opts.deep ? '#ffc93c' : CREAM;
    ctx.beginPath(); ctx.roundRect(cx - w/2, cy - h/2, w, h, 6.5); ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '11.5px Bungee, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(txt, cx, cy + 4.2);
  }
  // rim — recoil offset is draw-only; physics still reads tg.ry
  const ry = hy + clamp(opts.rec || 0, -2, 4);
  const onFire = streak >= 3;
  if(onFire || golden){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.75;
    const gs = golden ? FX.glow.gold : FX.glow.fire;
    ctx.drawImage(gs, hx - RIM_R - 14, ry - 22, RIM_R + 20, 44);
    ctx.drawImage(gs, hx - 6, ry - 22, RIM_R + 20, 44);
    ctx.restore();
  }
  // net first, so the rim sits on top of it
  const sway = Math.sin(netT)*8*netSway;
  const snapY = netSnapAmt*12;
  const strands = 6, nl = 42;
  const netPath = () => {
    for(let i=0;i<strands;i++){
      const tx = lerp(hx - RIM_R + 3, hx + RIM_R - 3, i/(strands-1));
      const ex = lerp(hx - RIM_R*0.46, hx + RIM_R*0.46, i/(strands-1)) + sway;
      ctx.beginPath();
      ctx.moveTo(tx, ry + 2);
      ctx.quadraticCurveTo(lerp(tx, ex, 0.5) + sway*0.4, ry + nl*0.55 + snapY*0.6, ex, ry + nl + snapY);
      ctx.stroke();
    }
    for(const fy of [0.34, 0.66, 1]){
      ctx.beginPath();
      for(let i=0;i<strands;i++){
        const tx = lerp(hx - RIM_R + 3, hx + RIM_R - 3, i/(strands-1));
        const ex = lerp(hx - RIM_R*0.46, hx + RIM_R*0.46, i/(strands-1)) + sway;
        const pxn = lerp(tx, ex, fy) + sway*0.3*fy*(1 - fy)*4;
        const pyn = ry + 2 + (nl - 2 + snapY)*fy + ((i % 2) ? 2.4 : -1.2)*(fy < 1 ? 1 : 0);
        i === 0 ? ctx.moveTo(pxn, pyn) : ctx.lineTo(pxn, pyn);
      }
      ctx.stroke();
    }
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(29,18,51,0.55)'; ctx.lineWidth = 3.6; netPath();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 1.7; netPath();
  const rimCol = golden ? '#ffc93c' : onFire ? '#ff7a2e' : '#ff4a2e';
  inkLine([hx - RIM_R, ry, bx + 1, ry], 5.4, rimCol, 4);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(hx - RIM_R, ry, 5.6, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = rimCol;
  ctx.beginPath(); ctx.arc(hx - RIM_R, ry, 3.4, 0, Math.PI*2); ctx.fill();
  // a gold hoop wears its prize under the net for as long as it is up
  if(golden){
    ctx.font = '11px Bungee, "Arial Black", sans-serif'; ctx.textAlign = 'center';
    const gw = ctx.measureText('DOUBLE POINTS').width + 16, gy = hy + 62;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(hx - gw/2, gy - 10, gw, 19, 9.5); ctx.fill();
    ctx.fillStyle = '#ffc93c'; ctx.fillText('DOUBLE POINTS', hx, gy + 3.6);
  }
  ctx.restore();
}

function drawHoops(){
  const flying = ball && !ball.held;
  drawHoopAt(hoop.x, hoop.ry, {
    deep: hoop.tx - LX > L.deepD, golden: goldenHoop, flag: true, pts: state !== 'title',
    ghost: flying && ball.tgt && ball.tgt !== hoop, rec: hoop.rec
  });
  if(hoop2) drawHoopAt(hoop2.x, hoop2.ry, {
    deep: true, ghost: flying && ball.tgt !== hoop2, alpha: hoop2.alpha, rec: hoop2.rec
  });
  for(const f of fadingHoops) drawHoopAt(f.x, f.ry, { deep: true, alpha: f.alpha });
}

/* the shooter --------------------------------------------- */
/* KIT (the outfit colours) lives in meta.js */
/* where the held ball sits in the hands (draw-only; physics launches from LX,LY) */
function heldBallPos(){
  const now = performance.now()/1000;
  const idle = (charging || state !== 'play') ? 0 : Math.sin(now*3.2)*1.4;
  if(state === 'title'){
    // dribbling on the title screen: the game is alive before you touch it
    const ph = (now*1.5) % 1, k = Math.abs(Math.sin(ph*Math.PI));
    return [L.SX + 30, FLOOR - 13 - k*46, true];
  }
  // the body IS the meter: the ball rises from the chest to the set point as power builds
  return [lerp(L.SX + 23, LX, poseC) + Math.sin(poseC*Math.PI)*7, lerp(LY + 52, LY + 14, poseC) + idle, false];
}
let replayPose = false;   // during the best-shot replay the shooter holds his follow-through
function drawShooter(){
  const now = performance.now()/1000;
  const held = !!(ball && ball.held) && !replayPose;
  const title = state === 'title';
  const jumpK = jumpT > 0 ? 1 - jumpT/0.45 : 1;
  const jump = jumpT > 0 ? Math.sin(jumpK*Math.PI)*27 : 0;
  const cel = celebT > 0 ? celebT/0.7 : 0;                     // 1 → 0
  const hop = cel > 0 ? Math.abs(Math.sin((1 - cel)*Math.PI*2))*7*cel : 0;
  const slump = slumpT > 0 ? Math.sin(Math.min(1, slumpT/0.55)*Math.PI)*1 : 0;
  const breathe = Math.sin(now*3.2)*0.9;
  const c = poseC;
  const sx = L.SX, fy = FLOOR - jump - hop;

  // contact shadow
  ctx.fillStyle = 'rgba(29,18,51,0.30)';
  const shK = 1 - Math.min(0.5, (jump + hop)/70);
  ctx.beginPath(); ctx.ellipse(sx + 2, FLOOR + 5, 30*shK, 6*shK, 0, 0, Math.PI*2); ctx.fill();

  const hipX = sx - c*5 - slump*2, hipY = fy - 42 + c*10 + slump*5;
  const shX = hipX + 4 + c*7 + slump*8, shY = hipY - 33 + c*3 + slump*6 + breathe*0.5;
  // follow-through: 0 while the ball is in hand, 1 once the arm is fully extended
  const fol = (!held && !title) ? Math.min(1, jumpK*2.2) : 0;
  // the head rocks back to watch the shot, which also keeps the face clear of the raised arm
  const hdX = shX + 4 + c*2 + slump*3 - fol*(1 - slump)*7, hdY = shY - 18 + slump*6;
  const air = jump > 3;
  // feet: planted on the court, toes drop when airborne
  const fbx = sx - 13, ffx = sx + 13;
  const footY = fy - 4;
  const legB = ik(hipX - 3, hipY, fbx, footY, 21, 21, -1);
  const legF = ik(hipX + 3, hipY, ffx, footY, 21, 21, -1);

  let [bxh, byh, dribble] = heldBallPos();
  byh += slump*12;                                     // a miss: the next ball hangs low for a beat
  // hands
  let handS, handG;         // shooting hand (near side), guide hand (far side)
  if(title){
    handS = [bxh - 2, Math.min(byh - 13, FLOOR - 40)];
    handG = [shX - 10, shY + 30];
  } else if(held){
    handS = [bxh - 7, byh + 9];
    handG = cel > 0.05
      ? [shX - 4 + Math.sin(now*22)*2, shY - 34 - Math.abs(Math.sin((1 - cel)*Math.PI*3))*8]   // fist pump
      : [bxh + 9, byh - 3];
  } else {
    // released: hold the follow-through — arm up and out, wrist snapped — until the shot resolves
    handS = [lerp(LX - 3, shX + 27, fol), lerp(LY + 6, shY - 27, fol)];
    handG = [shX + 18, shY - 6];
    if(slump > 0.02){                                    // miss: both hands to the head
      handS = [lerp(handS[0], hdX + 8, slump), lerp(handS[1], hdY - 16, slump)];
      handG = [lerp(handG[0], hdX - 4, slump), lerp(handG[1], hdY - 17, slump)];
    }
  }
  const armG = ik(shX + 1, shY + 2, handG[0], handG[1], 17, 17, 1);
  const armS = ik(shX - 1 + fol*3, shY + 3, handS[0], handS[1], 18, 18, 1);

  const gear = (KIT.acc || KIT.pat) && typeof kitBack === 'function' ? { shX, shY, hipX, hipY, hdX, hdY } : null;
  if(gear) kitBack(gear, now);            // capes, wings and auras sit behind the body
  // far arm + far leg (shaded: they sit behind the body)
  inkLine([shX + 1, shY + 2, armG[0], armG[1], armG[2], armG[3]], 8.5, KIT.skinShade);
  inkLine([hipX - 3, hipY, legB[0], legB[1], legB[2], legB[3]], 11, KIT.skinShade);
  shoe(legB[2], legB[3], air, true);
  // torso
  inkLine([hipX, hipY - 2, shX, shY + 3], 25, KIT.jersey);
  if(gear && KIT.pat) kitTorso(gear, now);
  ctx.strokeStyle = KIT.trim; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipX + 9, hipY - 6); ctx.lineTo(shX + 9.5, shY + 3); ctx.stroke();
  // near leg, then the shorts over both thighs
  inkLine([hipX + 3, hipY, legF[0], legF[1], legF[2], legF[3]], 12, KIT.skin);
  shoe(legF[2], legF[3], air, false);
  const sB = [lerp(hipX - 3, legB[0], 0.72), lerp(hipY, legB[1], 0.72)];
  const sF = [lerp(hipX + 3, legF[0], 0.72), lerp(hipY, legF[1], 0.72)];
  inkLine([sB[0], sB[1], hipX - 3, hipY - 3, hipX + 3, hipY - 3, sF[0], sF[1]], 17, KIT.shorts);
  ctx.strokeStyle = CREAM; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(hipX + 9, hipY - 6); ctx.lineTo(sF[0] + 6.5, sF[1] - 1); ctx.stroke();
  // neck + head
  inkLine([shX + 1, shY, hdX - 1, hdY + 8], 8, KIT.skin);
  drawHead(hdX, hdY, cel, slump, held);
  // ball in hand sits between the far arm and the near arm
  if(held && ball) drawBallShape(Object.assign({}, ball, { x: bxh, y: byh, rot: dribble ? now*5 : 0 }), true);
  inkLine([shX - 1 + fol*3, shY + 3, armS[0], armS[1], armS[2], armS[3]], 9.5, KIT.skin);
  // hand: a wrist flick on the follow-through
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(armS[2], armS[3], 7.4, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = KIT.skin;
  ctx.beginPath(); ctx.arc(armS[2], armS[3], 5.2, 0, Math.PI*2); ctx.fill();
  if(fol > 0.5 && slump < 0.02){                         // the gooseneck: fingers flicked over
    inkLine([armS[2], armS[3], armS[2] + 8, armS[3] + 5], 5, KIT.skin, 3.6);
  }
  if(gear) kitFront(gear, now);
}
/* the rival you are chasing, watching from the sideline */
function drawSideRival(){
  const r = side.r;
  if(!r || side.a <= 0.01) return;
  const now = performance.now()/1000;
  const gx = L.SX + (LMODE === 'port' ? 132 : 210), gy = FLOOR - 4, s = 0.8;
  const beaten = side.mood === 'beaten', gone = side.mood === 'gone', laugh = side.mood === 'laugh', flinch = side.mood === 'flinch';
  // a duel: the other player is not a spectator. They face the hoop, hold a ball, and you watch every shot they take
  const duel = !!r.duel && state === 'play' && mode === 'duel';
  const dnow = duel ? Duel.now() : 0;
  let shot = null;                                    // their latest shot, while it matters to the pose
  if(duel) for(const h of Duel.shots) if(dnow >= h.at) shot = h;
  const sk = shot ? (dnow - shot.at)/520 : 9;          // 0..1 through the jump and follow-through
  const shooting = duel && sk < 1 && !laugh;
  const flying = duel && Duel.shots.some(h => dnow >= h.at + (h.land - h.at)*FOE_HOLD && dnow < h.land);
  const face = duel && !laugh ? 1 : -1;               // toward the hoop to play, toward you to gloat
  const hop = (laugh ? Math.abs(Math.sin(now*13))*6 : 0) + (shooting ? Math.sin(Math.PI*sk)*17 : 0);
  const walk = (1 - side.a)*70;                       // steps in from the hoop side, leaves the same way
  const keep = KIT;
  ctx.save();
  ctx.globalAlpha = Math.min(1, side.a*1.4);
  ctx.translate(gx + walk, gy);
  ctx.fillStyle = 'rgba(29,18,51,0.26)';
  ctx.beginPath(); ctx.ellipse(0, 7, 22, 4.6, 0, 0, Math.PI*2); ctx.fill();
  ctx.translate(0, -hop);
  ctx.scale(face*s, s);                               // a rival faces the shooter; a duel opponent faces the hoop
  KIT = Object.assign({}, KIT, r.look, { shoe:'#fff3df', sole:r.col, acc: r.acc || null, pat:null });   // a rival never wears the player's gear
  try{
  const sl = (beaten || gone) ? 1 : 0;
  const stride = side.a < 1 && !beaten ? Math.sin(now*14)*5 : 0;
  const hipY = -40 + sl*3, shY = hipY - 32 + sl*5 + Math.sin(now*2.4)*0.9 + (flinch ? 2 : 0);
  const shX = 3 + sl*5, hdX = shX + 4 + sl*3, hdY = shY - 18 + sl*5;
  inkLine([-3, hipY, -8 - stride, -4], 11, KIT.skinShade);
  shoe(-12 - stride, -3, false, true);
  inkLine([0, hipY - 2, shX, shY + 3], 25, r.col);
  inkLine([3, hipY, 8 + stride, -4], 12, KIT.skin);
  shoe(4 + stride, -3, false, false);
  inkLine([-5, hipY + 8, -3, hipY - 3, 3, hipY - 3, 6, hipY + 9], 17, '#3a2468');
  inkLine([shX + 1, shY, hdX - 1, hdY + 8], 8, KIT.skin);
  drawHead(hdX, hdY, laugh ? 1 : 0, sl, false);
  if(shooting){                                        // both arms up through the release
    inkLine([shX - 2, shY + 4, shX + 4, shY - 13, shX + 12, shY - 30], 8, KIT.skinShade);
    inkLine([shX, shY + 4, shX + 9, shY - 14, shX + 18, shY - 32], 8, KIT.skin);
    if(!flying && sk < 0.5) foeBallAt(shX + 17, shY - 46, 14, r.col, 1);
  } else if(duel && flinch){                           // you took the lead: hands to the head
    inkLine([shX, shY + 4, shX + 17, shY - 6, hdX + 10, hdY - 15], 8, KIT.skin);
    inkLine([shX, shY + 4, shX - 14, shY - 4, hdX - 7, hdY - 16], 8, KIT.skinShade);
  } else if(duel && !laugh){                           // waiting on the next shot, ball in both hands
    const bob = Math.sin(now*5.2)*1.6;
    inkLine([shX - 2, shY + 5, shX + 5, shY + 18, shX + 15, shY + 13 + bob], 8, KIT.skinShade);
    if(!flying) foeBallAt(shX + 21, shY + 9 + bob, 14, r.col, 1);
    inkLine([shX, shY + 5, shX + 9, shY + 19, shX + 20, shY + 15 + bob], 8, KIT.skin);
  } else if(beaten || gone){                           // hands to the head
    inkLine([shX, shY + 4, shX + 17, shY - 6, hdX + 10, hdY - 15], 8, KIT.skin);
    inkLine([shX, shY + 4, shX - 14, shY - 4, hdX - 7, hdY - 16], 8, KIT.skinShade);
  } else if(laugh){                                    // pointing at you
    inkLine([shX, shY + 5, shX + 16, shY + 4, shX + 31, shY - 4], 8, KIT.skin);
    inkLine([shX, shY + 5, shX - 9, shY + 19], 8, KIT.skinShade);
  } else {                                             // arms crossed
    inkLine([shX - 10, shY + 8, shX + 10, shY + 17], 8, KIT.skinShade);
    inkLine([shX + 11, shY + 8, shX - 9, shY + 17], 8, KIT.skin);
  }
  } finally { KIT = keep; ctx.restore(); }   // never leave the shooter wearing a rival's face
  if(duel) drawFoeShots(dnow, gx + walk + 15, gy - 97*s - 26, r.col);
  // who it is, and the number to pass
  ctx.globalAlpha = side.a*(gone ? 0.6 : 1);
  if(r.duel){
    // the other player: their name, and their score as it climbs
    if(duel && Duel.foeStreak >= 3) label(Duel.foeStreak + ' IN A ROW', gx + walk, gy - 100*s - 52 - hop, 11, '#ffc93c');
    label(r.short, gx + walk, gy - 100*s - 37 - hop, 12, r.col);
    label(Duel.shown() + ' PTS', gx + walk, gy - 100*s - 21 - hop, 13, CREAM);
  } else if(beaten || gone) label(r.short + ' ' + r.score, gx + walk, gy - 100*s - 22 - hop, 13, '#9a98ad');
  else {
    // the rival wears the goal: their name, and how many more points it takes to beat them
    label(r.short, gx + walk, gy - 100*s - 37 - hop, 12, r.col);
    label(Math.max(0, r.score - score) + ' TO GO', gx + walk, gy - 100*s - 21 - hop, 13, CREAM);
  }
  if(beaten || gone){
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    const tw = ctx.measureText(r.short + ' ' + r.score).width/2 + 3, ty = gy - 100*s - 27 - hop;
    ctx.beginPath(); ctx.moveTo(gx + walk - tw, ty); ctx.lineTo(gx + walk + tw, ty); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/* the other player's ball: their colour, never mistaken for yours */
const FOE_HOLD = 0.16;      // the first part of a shot's time is the jump, with the ball still in their hands
function foeBallAt(x, y, rad, col, a){
  ctx.save();
  ctx.globalAlpha *= a;
  // pale, with seams in their colour: nothing like the ball in your hands
  ctx.fillStyle = CREAM; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.5, rad*0.24);
  ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, rad - ctx.lineWidth/2, 0, Math.PI*2); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, rad*0.26);
  ctx.beginPath(); ctx.arc(x - rad*1.05, y, rad*1.25, -0.7, 0.7); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + rad*1.05, y, rad*1.25, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
  ctx.restore();
  ctx.restore();
}
/* every shot they have in the air, on its way to your hoop: a make drops through the net, a miss kicks off the rim */
function drawFoeShots(dnow, x0, y0, col){
  const R = BALL_R*0.88;
  for(const h of Duel.shots){
    const u = (dnow - h.at)/(h.land - h.at);
    if(u < FOE_HOLD) continue;
    const tx = h.make ? hoop.x : hoop.x - RIM_R + 2, ty = h.make ? hoop.ry - 3 : hoop.ry - 10;
    const cx = (x0 + tx)/2 + 18, cy = Math.min(y0, ty) - 175;
    const at = v => { const w = 1 - v; return [w*w*x0 + 2*w*v*cx + v*v*tx, w*w*y0 + 2*w*v*cy + v*v*ty]; };
    if(u <= 1){
      const v = (u - FOE_HOLD)/(1 - FOE_HOLD);
      for(let i = 3; i >= 1; i--){ const tv = v - i*0.045; if(tv > 0){ const q = at(tv); foeBallAt(q[0], q[1], R*(1 - i*0.16), col, 0.26 - i*0.05); } }
      const q = at(v); foeBallAt(q[0], q[1], R, col, 0.95);
    } else {
      const w = (dnow - h.land)/1000;
      if(h.make){ if(w < 0.28) foeBallAt(tx, ty + 8 + 300*w, R, col, 0.95*(1 - w/0.28)); }
      else if(w < 0.6) foeBallAt(tx - 170*w, ty - 190*w + 620*w*w, R, col, 0.95*(1 - w/0.6));
    }
  }
}
function shoe(x, y, air, far){
  ctx.save();
  ctx.translate(x, y);
  if(air) ctx.rotate(0.5);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(-9.5, -6, 27, 14.5, 6); ctx.fill();
  ctx.fillStyle = far ? '#d9d3e8' : KIT.shoe;
  ctx.beginPath(); ctx.roundRect(-7.3, -3.8, 22.6, 7.6, 3.8); ctx.fill();
  ctx.fillStyle = KIT.sole;
  ctx.fillRect(-7.3, 3.6, 22.6, 2.8);
  ctx.restore();
}
function drawHead(x, y, cel, slump, held){
  const r = 15;
  const hs = KIT.style || 'flat', bob = Math.sin(performance.now()/130)*2.2;
  // hair that sits behind the skull
  const blob = (cx, cy, rr) => {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, rr + 2.2, 0, Math.PI*2); ctx.fill();
  };
  const blobFill = (cx, cy, rr) => {
    ctx.fillStyle = KIT.hair; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI*2); ctx.fill();
  };
  if(hs === 'flat'){
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(x - r - 2.6, y - r - 9.6, r*2 + 3, 22, 6); ctx.fill();
    ctx.fillStyle = KIT.hair;
    ctx.beginPath(); ctx.roundRect(x - r - 0.4, y - r - 7.4, r*2 - 1.4, 20, 4.5); ctx.fill();
  } else if(hs === 'afro'){
    blob(x - 1.5, y - 6, r + 8); blobFill(x - 1.5, y - 6, r + 8);
  } else if(hs === 'bun'){
    blob(x - 7, y - r - 5, 7.5); blobFill(x - 7, y - r - 5, 7.5);
  } else if(hs === 'pony'){
    // a tail that swings a beat behind the head
    const tx = x - r - 9, ty = y + 2 + bob;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(x - r + 3, y - 9); ctx.quadraticCurveTo(tx - 4, y - 8, tx, ty + 12); ctx.stroke();
    ctx.strokeStyle = KIT.hair; ctx.lineWidth = 8.6;
    ctx.beginPath(); ctx.moveTo(x - r + 3, y - 9); ctx.quadraticCurveTo(tx - 4, y - 8, tx, ty + 12); ctx.stroke();
  } else if(hs === 'curls'){
    const pts = [[-13,-9,7],[-6,-15,7.5],[3,-17,7.5],[11,-13,6.5],[-15,0,6]];
    for(const [dx, dy, rr] of pts) blob(x + dx, y + dy, rr);
    for(const [dx, dy, rr] of pts) blobFill(x + dx, y + dy, rr);
  }
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(x, y, r + 2.2, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = KIT.skin;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
  if(hs !== 'flat'){
    // the hairline: a cap of hair over the top of the skull, above the headband
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.clip();
    ctx.fillStyle = KIT.hair;
    ctx.beginPath(); ctx.ellipse(x - 3, y - r + 1, r + 2, hs === 'buzz' ? 8 : 10, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
  // headband, tails flying behind
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.clip();
  ctx.fillStyle = KIT.band; ctx.fillRect(x - r, y - 10.5, r*2, 6.4);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - r, y - 10.5, r*2, 1.6);
  ctx.restore();
  const wag = Math.sin(performance.now()/130)*2.2;
  inkLine([x - r + 1, y - 7.5, x - r - 9, y - 5 + wag], 3.4, KIT.band, 3.2);
  inkLine([x - r + 1, y - 6.5, x - r - 7, y + 1 - wag], 3, KIT.band, 3.2);
  // ear
  ctx.fillStyle = KIT.skinShade;
  ctx.beginPath(); ctx.arc(x - 6, y + 2, 3.2, 0, Math.PI*2); ctx.fill();
  // eye looks at the hoop; brow sets the mood
  const lookY = slump > 0.2 ? 2 : -1.2;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(x + 7.4, y - 0.6, 4, 4.6, 0, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(x + 8.8, y - 0.6 + lookY, 2.2, 0, Math.PI*2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath();
  if(cel > 0.05){ ctx.moveTo(x + 3, y - 7.2); ctx.lineTo(x + 12, y - 8.4); }        // lifted, happy
  else if(slump > 0.2){ ctx.moveTo(x + 3, y - 8.2); ctx.lineTo(x + 12, y - 5.4); }   // crushed
  else { ctx.moveTo(x + 3, y - 5.2); ctx.lineTo(x + 12, y - 7.6); }                  // locked in
  ctx.stroke();
  // mouth
  ctx.beginPath();
  if(cel > 0.05){
    ctx.fillStyle = INK; ctx.arc(x + 7, y + 6.4, 4, 0.1, Math.PI - 0.1); ctx.fill();
  } else if(slump > 0.2){
    ctx.arc(x + 8, y + 9.5, 3, Math.PI + 0.5, -0.5); ctx.stroke();
  } else {
    ctx.moveTo(x + 5.5, y + 7); ctx.lineTo(x + 10.5, y + 6.6); ctx.stroke();
  }
  if(KIT.acc && typeof headAcc === 'function') headAcc(x, y, r, hs);     // shades, crowns, halos…
}

/* power meter (screen space) ------------------------------- */
function meterBox(){
  return LMODE === 'port'
    ? { x: 20, w: 24, top: H*0.40, h: H*0.30 }
    : { x: 30, w: 26, top: H*0.27, h: H*0.50 };
}
function drawMeter(){
  if(state !== 'play') return;
  const { x: mx, w: mW, top: mTop, h: mH } = meterBox();
  const tol = bandTol();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(mx - 5, mTop - 5, mW + 10, mH + 10, 12); ctx.fill();
  ctx.fillStyle = '#3a2468';
  ctx.beginPath(); ctx.roundRect(mx, mTop, mW, mH, 8); ctx.fill();
  // name the bar: a first-time player should not have to guess what it measures
  ctx.font = '10px Bungee, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText('POWER', mx + mW/2, mTop - 11);
  ctx.fillStyle = '#fff3df'; ctx.fillText('POWER', mx + mW/2, mTop - 11);
  // OLD GYM: the shot clock sits on top of the meter, where the eyes already are
  if(house && house.shotClock && state === 'play' && ball && ball.held && clock > 0){
    const left = Math.max(0, shotT), hot = left <= 1, cx = mx + mW/2, cy = mTop - 44;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(cx - 27, cy - 19, 54, 31, 9); ctx.fill();
    ctx.fillStyle = hot ? '#ff5d5d' : '#fff3df'; ctx.beginPath(); ctx.roundRect(cx - 24, cy - 16, 48, 25, 6.5); ctx.fill();
    ctx.fillStyle = INK; ctx.font = '17px Bungee, "Arial Black", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(left.toFixed(1), cx, cy + 3);
    ctx.font = '8px Bungee, "Arial Black", sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText('SHOT CLOCK', cx, cy - 23);
    ctx.fillStyle = hot ? '#ff5d5d' : '#fff3df'; ctx.fillText('SHOT CLOCK', cx, cy - 23);
  }
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mx, mTop, mW, mH, 8); ctx.clip();
  // charge fill (FLICKER strobes it)
  const flickerOn = !modOn('FLICKER') || (performance.now() % 500) < 290;
  const fh = mH*chargeP;
  if((charging || chargeP > 0) && flickerOn){
    const g = ctx.createLinearGradient(0, mTop + mH, 0, mTop);
    g.addColorStop(0, '#ffc93c'); g.addColorStop(1, '#ff5d5d');
    ctx.globalAlpha = charging ? 1 : 0.4;
    ctx.fillStyle = g;
    ctx.fillRect(mx, mTop + mH - fh, mW, fh);
    ctx.globalAlpha = 1;
  }
  // swish bands — teal for the main hoop, gold for the deep twin
  const bands = [{ tg: hoop, col: '#2de2e6' }];
  if(hoop2) bands.push({ tg: hoop2, col: '#ffc93c' });
  for(const bd of bands){
    const pp = perfectP(bd.tg);
    const by = mTop + mH*(1 - (pp + tol)), bh = mH*tol*2;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = bd.col;
    ctx.fillRect(mx, by, mW, bh);
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff';
    ctx.fillRect(mx, by, mW, Math.min(2, bh));
    // the PERFECT core: the bright middle third
    const ch = Math.max(3, bh*perfectFrac(tol));
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx, by + bh/2 - ch/2, mW, ch);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // band pointers outside the bar, so the target reads even at a glance
  for(const bd of bands){
    const cy = mTop + mH*(1 - perfectP(bd.tg));
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(mx + mW + 4, cy); ctx.lineTo(mx + mW + 17, cy - 8.5); ctx.lineTo(mx + mW + 17, cy + 8.5); ctx.fill();
    ctx.fillStyle = bd.col;
    ctx.beginPath(); ctx.moveTo(mx + mW + 8, cy); ctx.lineTo(mx + mW + 15, cy - 4.6); ctx.lineTo(mx + mW + 15, cy + 4.6); ctx.fill();
    if(hoop2){
      // two hoops, two bands: label each with what it pays
      const lbl = '' + hoopPts(tgtX(bd.tg) - LX > L.deepD);
      ctx.font = '13px Bungee, "Arial Black", sans-serif'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(lbl, mx + mW + 20, cy + 5);
      ctx.fillStyle = bd.col; ctx.fillText(lbl, mx + mW + 20, cy + 5);
    }
  }
  // warm-up: the band calls itself out
  if(tut){
    const cy = mTop + mH*(1 - perfectP(hoop)), pulse = 0.5 + 0.5*Math.sin(performance.now()/140);
    ctx.globalAlpha = 0.25 + 0.45*pulse;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(mx - 1.5, cy - mH*tol - 1.5, mW + 3, mH*tol*2 + 3);
    ctx.globalAlpha = 1;
    // a bigger, bouncing pointer — the coach line at the bottom carries the words
    const ax = mx + mW + 20 + pulse*6;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(ax - 4, cy); ctx.lineTo(ax + 20, cy - 15); ctx.lineTo(ax + 20, cy + 15); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(ax + 2, cy); ctx.lineTo(ax + 16, cy - 9); ctx.lineTo(ax + 16, cy + 9); ctx.fill();
  }
  // thumb
  if((charging || chargeP > 0) && flickerOn){
    const ty = mTop + mH - fh;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(mx - 9, ty - 5, mW + 18, 10, 5); ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath(); ctx.roundRect(mx - 6.6, ty - 2.6, mW + 13.2, 5.2, 2.6); ctx.fill();
  }
  // wind readout under the meter
  if(wind !== 0){
    const wy = mTop + mH + 26, cx = mx + mW/2, dir = Math.sign(wind), len = 12 + Math.abs(wind)/115*22;
    const arrow = () => {
      ctx.beginPath(); ctx.moveTo(cx - dir*len/2, wy); ctx.lineTo(cx + dir*len/2, wy);
      ctx.moveTo(cx + dir*len/2, wy); ctx.lineTo(cx + dir*(len/2 - 7), wy - 5);
      ctx.moveTo(cx + dir*len/2, wy); ctx.lineTo(cx + dir*(len/2 - 7), wy + 5);
      ctx.stroke();
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 7.5; arrow();
    ctx.strokeStyle = '#7af0e4'; ctx.lineWidth = 3.4; arrow();
    label('WIND', cx, wy + 22, 11, '#7af0e4');
  }
  drawRelease({ x: mx, w: mW, top: mTop, h: mH });
}
function label(text, x, y, size, col){
  ctx.font = size + 'px Bungee, "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size*0.28); ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = col; ctx.fillText(text, x, y);
}

function drawTrajectoryPreview(){
  if(!charging || !ball || !ball.held) return;
  if(modOn('FLICKER')) return;               // no training wheels in the dark
  if(attempts >= 4 && attemptsSinceBanner >= 2) return;    // reappears briefly after each new modifier
  const v = VMIN + chargeP*(VMAX-VMIN);
  let tg = hoop;
  if(hoop2 && Math.abs(v - requiredV(hoop2)) < Math.abs(v - requiredV(hoop))) tg = hoop2;
  const d = tgtX(tg) - LX, h = LY - tgtY(tg) + 4;
  const th = shotAngle(Math.max(60,d), h);
  let x = LX, y = LY, vx = v*Math.cos(th), vy = -v*Math.sin(th);
  // small steps so the preview matches the live ball's substepped flight
  const sdt = 0.005;
  for(let i=0;i<560;i++){
    vy += GRAV*sdt; vx += wind*sdt; x += vx*sdt; y += vy*sdt;
    if(y > FLOOR) break;
    if(i%14===0 && i > 0){
      ctx.fillStyle = 'rgba(29,18,51,0.45)';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = CREAM;
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI*2); ctx.fill();
    }
  }
}

/* the engine still speaks v1's palette; popups translate it to the poster colours */
const POP_COL = { '#ffb000':'#ffc93c', '#ff2e63':'#ff5d5d', '#ffe9d6':'#fff3df', '#ff8c42':'#ff9a4a', '#ffd23f':'#ffc93c' };

/* frame --------------------------------------------------- */
let skyStars = null;                // looks only: stars for the extra sky, built on first use
function draw(){
  const nowMs = performance.now();
  const rdt = Math.min(0.05, (nowMs - (lastDrawAt || nowMs))/1000);
  lastDrawAt = nowMs;
  if(state !== 'pause'){
    if(!(bbHeroT > 0 && freezeT > 0)) updateCam(rdt);
    poseC += ((charging ? chargeP : 0) - poseC) * (1 - Math.exp(-rdt*22));
    if(celebT > 0) celebT -= rdt;
    if(slumpT > 0) slumpT -= rdt;
  }

  ctx.setTransform(scaleF, 0, 0, scaleF, 0, SKYPAD*scaleF);   // everything below draws in playfield units; tall phones get sky above
  // screen shake
  if(shakeT > 0){
    const m = shakeMag*(shakeT/0.35);
    ctx.translate((Math.random()-0.5)*m, (Math.random()-0.5)*m);
  } else shakeMag = 0;
  // make-punch: a quick zoom toward the middle of the frame that eases back out
  if(camKick > 0.0015){
    if(!calmMotion()){ ctx.translate(W/2, H*0.55); ctx.scale(1 + camKick, 1 + camKick); ctx.translate(-W/2, -H*0.55); }
    if(state !== 'pause') camKick *= Math.exp(-rdt*10);
  } else camKick = 0;
  // buzzer-beater hero frame: camera punches in on the hoop over the freeze
  if(bbHeroT > 0 && freezeT > 0){
    const prog = clamp(1 - freezeT/0.45, 0, 1);
    const z = 1 + (calmMotion() ? 0 : 0.12)*Math.min(1, prog*1.6);
    const zx = w2sX(bbZoom.x), zy = w2sY(bbZoom.y);
    ctx.translate(zx, zy); ctx.scale(z, z); ctx.translate(-zx, -zy);
  }

  // sky
  ctx.drawImage(bgLayers[0], 0, 0, W, H);
  // tall phones: the sky's top edge carries on upward to fill the extra height
  if(SKYPAD > 0) ctx.drawImage(bgLayers[0], 0, 0, bgLayers[0].width, 1, -40, -SKYPAD - 40, W + 80, SKYPAD + 41);
  if(SKYPAD > 0 && bgStars){           // a night sky keeps its stars up there
    ctx.fillStyle = '#fff3df';
    if(!skyStars){ const R = mulberry32(12); skyStars = []; for(let i=0;i<90;i++) skyStars.push([R(), R(), R() < 0.18 ? 2.2 : 1.3, 0.25 + R()*0.6]); }
    for(const st of skyStars){
      const sy = -st[1]*300;
      if(sy < -SKYPAD) continue;
      ctx.globalAlpha = st[3]; ctx.fillRect(st[0]*W, sy, st[2], st[2]);
    }
    ctx.globalAlpha = 1;
  }
  // hot-streak sky tint, behind all gameplay
  if(skyTintA > 0.005){
    if(!skyTintGrad){
      skyTintGrad = ctx.createLinearGradient(0, 0, 0, FLOOR);
      skyTintGrad.addColorStop(0, 'rgba(255,46,99,1)');
      skyTintGrad.addColorStop(1, 'rgba(255,140,66,1)');
    }
    ctx.globalAlpha = skyTintA;
    ctx.fillStyle = skyTintGrad;
    ctx.fillRect(-40, -SKYPAD - 40, W + 80, FLOOR + SKYPAD + 40);
    ctx.globalAlpha = 1;
  }
  // ambient: night stars twinkle, the rare flyer crosses
  if(ambient){
    const now = nowMs/1000;
    if(nightMode){
      ctx.fillStyle = CREAM;
      for(const s of ambient.stars){
        ctx.globalAlpha = 0.25 + 0.5*(0.5 + 0.5*Math.sin(now*s.sp + s.ph));
        ctx.fillRect(s.x, s.y, 2.4, 2.4);
      }
      ctx.globalAlpha = 1;
    }
    if(ambient.flyer){
      const fl = ambient.flyer;
      if(nightMode){
        ctx.strokeStyle = 'rgba(200,200,220,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(fl.x-8, fl.y); ctx.lineTo(fl.x+8, fl.y); ctx.stroke();
        if(Math.sin(fl.t*6) > 0){ ctx.fillStyle = '#ff4533'; ctx.fillRect(fl.x+7, fl.y-2, 3, 3); }
      } else {
        const flap = Math.sin(fl.t*10)*5;
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(fl.x-9, fl.y - flap); ctx.lineTo(fl.x, fl.y); ctx.lineTo(fl.x+9, fl.y - flap);
        ctx.stroke();
      }
    }
  }
  // skyline layers slide against the camera
  for(const li of [1, 2]){
    ctx.save(); layerXf(BG_PAR[li]);
    ctx.drawImage(bgLayers[li], 0, 0, W, H);
    ctx.restore();
  }

  // last five seconds: the count stands huge in the sky behind the court and thumps once a second (looks only)
  if(state === 'play' && !tut && clock > 0 && clock <= 5 && levelHold <= 0){
    const n = Math.ceil(clock), f = n - clock;          // f runs 0 → 1 across each second
    const sc = 1.3 - 0.3*Math.min(1, f*5);
    ctx.save();
    ctx.globalAlpha = 0.44 - 0.2*f;
    ctx.font = Math.round((LMODE === 'port' ? 320 : 260)*sc) + 'px Bungee, "Arial Black", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff5d5d';
    ctx.fillText(n, W/2, H*(LMODE === 'port' ? 0.4 : 0.46));
    ctx.restore();
  }

  // ── world space ──
  ctx.save();
  layerXf(1);
  ctx.drawImage(bgLayers[3], 0, 0, W, H);
  const replaying = state === 'over' && bestShot && bestShot.f.length >= 36;
  if(state !== 'pause') sideTick(rdt);
  drawSideRival();
  if(!replaying) drawHoops();
  drawTrajectoryPreview();

  // trail: tapered motion streak (3 stroked segments — reads as speed)
  if(ball && !ball.held && ball.trail.length > 2) drawTrail(ball.trail, SKINS[skin] || SKINS.default, fxTier(), nowMs);

  if(!replaying){
    // ball shadow on the court: the depth cue that sells the arc
    if(ball && !ball.held && ball.y < FLOOR){
      const k = clamp(1 - (FLOOR - ball.y)/420, 0.25, 1);
      ctx.fillStyle = 'rgba(29,18,51,' + (0.30*k).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(ball.x, FLOOR + 6, 15*k, 4.4*k, 0, 0, Math.PI*2); ctx.fill();
    }
    for(const b of deadBalls) drawBallShape(b, false);
    drawShooter();
    if(ball && !ball.held) drawBallShape(ball, true);
  } else {
    // best-shot replay: slow-mo ghost loop behind the game-over overlay
    const f = bestShot.f, frames = f.length/3;
    const cycle = frames/(60*0.45) + 1.0;
    const tt = replayT % cycle;
    const fIdx = Math.min(frames - 1, tt*60*0.45);
    const i0 = Math.floor(fIdx), frac = fIdx - i0, i1 = Math.min(frames-1, i0+1);
    const rx = lerp(f[i0*3], f[i1*3], frac);
    const ry2 = lerp(f[i0*3+1], f[i1*3+1], frac);
    const rr = lerp(f[i0*3+2], f[i1*3+2], frac);
    const fade = tt > cycle - 0.4 ? Math.max(0, (cycle - tt)/0.4) : 1;
    drawHoopAt(bestShot.hx, bestShot.hy, { alpha: 0.9*fade, deep: bestShot.deep, golden: bestShot.golden });
    ctx.globalAlpha = 0.3*fade;
    ctx.strokeStyle = CREAM; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    for(let k = Math.max(0, i0-10); k <= i0; k++){
      k === Math.max(0, i0-10) ? ctx.moveTo(f[k*3], f[k*3+1]) : ctx.lineTo(f[k*3], f[k*3+1]);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    replayPose = true; drawShooter(); replayPose = false;
    drawBallShape({ x: rx, y: ry2, rot: rr, vx: 0, vy: 0, held: false, alpha: fade, squashT: 0 }, false);
  }

  // particles
  for(const p of particles){
    const t = 1 - p.life/p.max;
    ctx.globalAlpha = t;
    ctx.fillStyle = p.color;
    if(p.shape === 'rect'){
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size*0.6);
      ctx.restore();
    } else if(p.shape === 'ring'){
      ctx.strokeStyle = p.color; ctx.lineWidth = 4*t;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1-t)*46, 0, Math.PI*2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size*t, 0, Math.PI*2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // ── screen space ──
  drawMeter();
  drawFlyers(state === 'pause' ? 0 : rdt);
  if(replaying){
    ctx.globalAlpha = 0.9;
    label('▶ REPLAY · ' + bestShot.label, W/2, H*(LMODE === 'port' ? 0.075 : 0.085) - SKYPAD, 15, CREAM);
    ctx.globalAlpha = 1;
  }

  // buzzer-beater cinema: cold tint + letterbox bars
  if(bbCinemaAmt > 0.01){
    ctx.save();
    ctx.setTransform(scaleF, 0, 0, scaleF, 0, 0);
    ctx.fillStyle = 'rgba(80,140,255,' + (0.15*bbCinemaAmt).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H + SKYPAD);
    ctx.fillStyle = '#0a0618';
    const barH = H*0.045*bbCinemaAmt;
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H + SKYPAD - barH, W, barH);
    ctx.restore();
  }

  // tier flashes (GOD MODE entrance, fireworks) — brief, alpha-capped
  if(flashT > 0){
    ctx.globalAlpha = Math.min(1, flashPeak * (flashT/flashDur)) * (calmMotion() ? 0.35 : 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-40, -SKYPAD - 40, W + 80, H + SKYPAD + 80);
    ctx.globalAlpha = 1;
  }

  // popups: announcements live on the screen, score pops ride the world
  ctx.textAlign = 'center';
  // where the centred announcements sit this frame, so hoop-side tags can step out from under them
  const annRects = state === 'play' ? hudRects().slice() : [];
  for(const p of popups){
    if(!p.scr) continue;
    ctx.font = p.size + 'px Bungee, "Arial Black", sans-serif';
    const w2 = ctx.measureText(p.text).width/2;
    annRects.push([p.x - w2, p.x + w2, p.y - (p.t/p.life)*46 - p.size*0.8, p.y - (p.t/p.life)*46 + p.size*0.3]);
  }
  for(const p of popups){
    const t = p.t/p.life;
    const pop = p.t < 0.16 ? 0.55 + (p.t/0.16)*0.6 : p.t < 0.26 ? 1.15 - ((p.t - 0.16)/0.10)*0.15 : 1;
    ctx.globalAlpha = t > 0.6 ? 1-(t-0.6)/0.4 : 1;
    const size = Math.round(p.size*pop);
    ctx.font = size + 'px Bungee, "Arial Black", sans-serif';
    const hw = ctx.measureText(p.text).width/2 + 8;
    const px = clamp(p.scr ? p.x : w2sX(p.x), hw + 8, W - hw - 8);
    let py = (p.scr ? p.y : w2sY(p.y)) - t*46;
    if(!p.scr){
      py = Math.max(py, size*0.8 + 8 - SKYPAD);      // never off the top of the screen
      // step down past anything already placed, then claim the spot so the next tag avoids it too
      for(let guard = 0; guard < 7; guard++){
        const r = annRects.find(r => px + hw > r[0] && px - hw < r[1] && py + size*0.3 > r[2] && py - size*0.8 < r[3]);
        if(!r) break;
        py = r[3] + size*0.8 + 4;
      }
      annRects.push([px - hw, px + hw, py - size*0.8, py + size*0.3]);
    }
    ctx.lineWidth = Math.max(5, size*0.2); ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.strokeText(p.text, px, py);
    ctx.fillStyle = POP_COL[p.color] || p.color;
    ctx.fillText(p.text, px, py);
  }
  ctx.globalAlpha = 1;
}

