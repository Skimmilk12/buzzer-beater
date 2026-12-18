/* BUZZER BEATER — the online duel's match server on Cloudflare (Workers free plan).
 *
 * The rules are in ../duel-core.js, the same file the Node version (../duel-server.js) uses.
 * Every player in the world connects to one "lobby" object, which lives in memory only while somebody is
 * connected. Nothing is stored: when the last player leaves, it forgets everything, which is what we want.
 *
 *   try it here:   npx wrangler dev        (from this folder)
 *   put it live:   npx wrangler deploy     (needs a Cloudflare account, signed in with: npx wrangler login)
 */
import { DurableObject } from 'cloudflare:workers';
import core from '../duel-core.js';

/* a whole number from 0 up to n - 1 that nobody can predict */
function randomInt(n){
  const box = new Uint32Array(1), top = Math.floor(0x100000000/n)*n;
  do crypto.getRandomValues(box); while(box[0] >= top);
  return box[0] % n;
}

export class DuelLobby extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.allow = String(env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);   // empty = any site
    this.lobby = core.createLobby({ randomInt, readyMs: +(env.READY_MS || 0), log: (...a) => console.error(...a) });
    this.sweeper = null;
  }
  async fetch(request){
    if((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket'){
      return new Response('ok ' + this.lobby.count(), { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    }
    const ip = request.headers.get('CF-Connecting-IP') || '?';
    const origin = request.headers.get('Origin') || '';
    if((this.allow.length && !this.allow.includes(origin)) || !this.lobby.canJoin(ip)) return new Response('no room', { status: 400 });
    const [toBrowser, mine] = Object.values(new WebSocketPair());
    mine.accept();
    const c = this.lobby.join(ip, {
      send(text){ try{ mine.send(text); }catch(e){} },
      close(){ try{ mine.close(1000, 'bye'); }catch(e){} },
      // no ping here: Cloudflare gives no way to send one, so the game says "still here" every 20 seconds instead
    });
    mine.addEventListener('message', ev => { if(typeof ev.data === 'string') c.text(ev.data); else c.kill(); });
    mine.addEventListener('close', () => { c.gone(); try{ mine.close(); }catch(e){} });
    mine.addEventListener('error', () => c.gone());
    // tidy up twice a minute while anyone is here; stop when the place is empty so Cloudflare can put it to sleep
    if(!this.sweeper) this.sweeper = setInterval(() => {
      this.lobby.sweep();
      if(!this.lobby.count()){ clearInterval(this.sweeper); this.sweeper = null; }
    }, 30000);
    return new Response(null, { status: 101, webSocket: toBrowser });
  }
}

export default {
  async fetch(request, env){
    // a plain visit (a health check, a passing robot) is answered here, so it never wakes the lobby up
    if((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket'){
      return new Response('ok', { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    }
    // one lobby for everybody: two players can only meet if they are in the same one
    return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch(request);
  },
};
