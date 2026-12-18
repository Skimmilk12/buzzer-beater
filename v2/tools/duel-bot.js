/* A pretend second player for trying the online duel alone.
   run: node v2/tools/duel-bot.js [CODE]      no code = quick match; with a code it joins that friend game.
   env: BOT_URL (default ws://127.0.0.1:8742), BOT_PTS (points per basket, default 4), BOT_EVERY (ms, default 2500),
        BOT_SECS (how long it plays, default 60), BOT_REMATCH=1 to say yes to one rematch, BOT_QUIT=ms to walk out mid-game,
        BOT_REAL=1 to score like a person (misses, streaks), BOT_LOOP=1 to look for a new match after every game */
'use strict';
const url = process.env.BOT_URL || 'ws://127.0.0.1:8742', code = process.argv[2];
const PTS = +(process.env.BOT_PTS || 4), EVERY = +(process.env.BOT_EVERY || 2500), SECS = +(process.env.BOT_SECS || 60);
let rematches = process.env.BOT_LOOP ? Infinity : process.env.BOT_REMATCH ? 1 : 0, requeue = null;
const ws = new WebSocket(url);
const send = o => ws.send(JSON.stringify(o));
let timer = null, score = 0, streak = 0;
ws.onopen = () => { send({ t:'hello', n:[7, 3] }); send(code ? { t:'join', code } : { t:'find' }); console.log('bot: connected, ' + (code ? 'joining ' + code : 'looking for a match')); };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if(m.t === 'paired'){ console.log('bot: paired, saying ready'); clearTimeout(requeue); send({ t:'ready' }); }
  else if(m.t === 'err'){ console.log('bot: ' + JSON.stringify(m)); if(process.env.BOT_LOOP && !code) send({ t:'find' }); }
  else if(m.t === 'match'){
    console.log('bot: matched, seed ' + m.seed + ', starts in ' + m.in + ' ms');
    score = 0; streak = 0; clearInterval(timer); clearTimeout(requeue);
    setTimeout(() => {
      const t0 = Date.now();
      timer = setInterval(() => {
        if(Date.now() - t0 >= SECS*1000){ clearInterval(timer); send({ t:'final', s: score }); console.log('bot: final ' + score); return; }
        if(process.env.BOT_REAL){
          // roughly a steady player: six shots in ten go in, and a run of makes multiplies like the real game
          if(Math.random() < 0.6){ streak++; const mult = streak >= 7 ? 5 : streak >= 5 ? 4 : streak >= 3 ? 3 : streak >= 2 ? 2 : 1; score += ((Math.random() < 0.3 ? 3 : 2) + (Math.random() < 0.4 ? 1 : 0))*mult; }
          else streak = 0;
          send({ t:'score', s: score, k: streak });
        } else { score += PTS; send({ t:'score', s: score, k: 1 }); }
      }, EVERY);
      if(process.env.BOT_QUIT) setTimeout(() => { console.log('bot: walking out'); clearInterval(timer); send({ t:'leave' }); }, +process.env.BOT_QUIT);
    }, m.in);
  } else if(m.t === 'result'){
    console.log('bot: result ' + JSON.stringify(m));
    clearInterval(timer);
    // stay for a rematch; if none is asked for in 25 seconds, go and look for someone else
    if(process.env.BOT_LOOP){ clearTimeout(requeue); requeue = setTimeout(() => { send({ t:'find' }); console.log('bot: looking for the next match'); }, 25000); }
  }
  else if(m.t === 'again'){ if(rematches-- > 0){ clearTimeout(requeue); console.log('bot: rematch accepted'); send({ t:'again' }); } else console.log('bot: rematch asked, ignoring'); }
  else if(m.t === 'gone'){ if(process.env.BOT_LOOP){ clearTimeout(requeue); send({ t:'find' }); console.log('bot: they left, looking for the next match'); } }
  else if(m.t === 'foe'){ if(m.done) console.log('bot: other player finished on ' + m.s); }
  else if(m.t !== 'online' && m.t !== 'wait') console.log('bot: ' + JSON.stringify(m));
};
ws.onclose = () => { console.log('bot: connection closed'); process.exit(0); };
setTimeout(() => process.exit(0), +(process.env.BOT_LIFE || 240000));
