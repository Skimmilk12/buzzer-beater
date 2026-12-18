/* BUZZER BEATER — match server for the online duel, as a plain Node program.
 *
 * The rules (pairing, rooms, scores, who wins) live in duel-core.js, shared with the Cloudflare version in
 * cloudflare/worker.js. This file is only the plumbing: it answers the connection and passes messages along.
 *
 * No packages to install: this file speaks WebSocket by hand on top of Node's own http module.
 *   run:    node v2/server/duel-server.js            (port 8742, this computer only, unless PORT or HOST is set)
 *   health: GET /  → "ok" and the number of players connected
 *
 */
'use strict';
const http = require('http');
const crypto = require('crypto');
const { createLobby } = require('./duel-core.js');

const PORT = +(process.env.PORT || 8742);
// on this computer only this computer can reach it; a hosting service sets PORT, and there it listens to the world
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const ALLOW = (process.env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);   // empty = any site
const lobby = createLobby({ randomInt: n => crypto.randomInt(n), readyMs: +(process.env.READY_MS || 0), log: (...a) => console.error(...a) });

/* ── WebSocket by hand (RFC 6455: text frames up to 64 KB are all this needs) ─ */
function frame(opcode, payload){
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | opcode, len])
    : Buffer.from([0x80 | opcode, 126, len >> 8, len & 255]);
  return Buffer.concat([head, payload]);
}

function attach(socket, ip){
  let frames = 0, frameWindow = Date.now();
  const c = lobby.join(ip, {
    send(text){
      // a client that stops reading is cut off rather than allowed to pile messages up in memory
      if(socket.writableLength > 65536){ c.kill(); return; }
      try{ socket.write(frame(1, Buffer.from(text))); }catch(e){}
    },
    close(){ try{ socket.destroy(); }catch(e){} },
    ping(){ try{ socket.write(frame(9, Buffer.alloc(0))); }catch(e){} },
  });
  let buf = Buffer.alloc(0);
  const drop = () => c.kill();
  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    if(buf.length > 8192) return drop();                 // nothing this game sends is anywhere near that big
    for(;;){
      if(buf.length < 2) return;
      const fin = buf[0] & 0x80, opcode = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if(len === 126){ if(buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if(len === 127) return drop();
      if(!masked || !fin) return drop();                 // browsers always mask; fragments are never needed here
      if(buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4), data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for(let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(off + 4 + len);
      if(opcode === 8) return drop();
      // forty frames of any kind in ten seconds is far too many, pings included
      const now = Date.now();
      if(now - frameWindow > 10000){ frameWindow = now; frames = 0; }
      if(++frames > 40 || socket.writableLength > 65536) return drop();
      if(opcode === 9){ try{ socket.write(frame(10, data.subarray(0, 125))); }catch(e){} continue; }
      if(opcode === 10){ c.alive = true; continue; }
      if(opcode !== 1) continue;
      c.text(data.toString('utf8'));
      if(!c.open) return;
    }
  });
  socket.on('close', () => c.gone());
  socket.on('error', () => c.gone());
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  res.end('ok ' + lobby.count());
});
server.on('upgrade', (req, socket) => {
  socket.on('error', () => {});      // a visitor who hangs up rudely must never take the server down
  const key = req.headers['sec-websocket-key'];
  const origin = req.headers.origin || '';
  // behind a hosting service's front door every visitor arrives from the same machine: it passes the real address along
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || socket.remoteAddress || '?';
  if(!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket'
     || (ALLOW.length && !ALLOW.includes(origin)) || !lobby.canJoin(ip)){
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  attach(socket, ip);
});
// a player whose connection died without saying goodbye is dropped within a minute
setInterval(() => lobby.sweep(), 30000).unref();

process.on('uncaughtException', e => console.error('kept running after', e));
server.listen(PORT, HOST, () => console.log('duel server listening on ' + HOST + ':' + PORT));
