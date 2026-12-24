// Game Server — Battle Royale / Clash Squad online
// Matchmaking, room codes (max 4), host-only invite, chat relay, Top 100 BR leaderboard
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const LB_FILE = path.join(__dirname, 'leaderboard.json');

// ---------- Leaderboard (sirf Battle Royale score) ----------
let leaderboard = [];
try { leaderboard = JSON.parse(fs.readFileSync(LB_FILE, 'utf8')); } catch (e) { leaderboard = []; }
function saveLB() { try { fs.writeFileSync(LB_FILE, JSON.stringify(leaderboard)); } catch (e) {} }
function addScore(name, score) {
  name = String(name || 'Player').slice(0, 24);
  score = Math.max(0, Math.floor(Number(score) || 0));
  const found = leaderboard.find(p => p.name === name);
  if (found) { if (score > found.score) found.score = score; }
  else leaderboard.push({ name, score });
  leaderboard.sort((a, b) => b.score - a.score);
  leaderboard = leaderboard.slice(0, 100);
  saveLB();
  return leaderboard;
}

// ---------- HTTP ----------
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

  if (req.url === '/' || req.url === '/health') {
    return send(200, { ok: true, game: 'COD Real Game Server', playersOnline: clients.size, time: new Date().toISOString() });
  }
  if (req.url === '/leaderboard' && req.method === 'GET') {
    return send(200, { top100: leaderboard.slice(0, 100) });
  }
  if (req.url === '/leaderboard' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 10000) req.destroy(); });
    req.on('end', () => {
      try {
        const d = JSON.parse(body || '{}');
        if (d.mode && d.mode !== 'br') return send(400, { ok: false, error: 'Sirf Battle Royale score count hota hai' });
        return send(200, { ok: true, top100: addScore(d.name, d.score) });
      } catch (e) { return send(400, { ok: false, error: 'bad json' }); }
    });
    return;
  }
  send(404, { ok: false, error: 'not found' });
});

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server });
const clients = new Set();
const queues = { br: [], clash: [] };       // matchmaking queues
const rooms = new Map();                     // code -> {code, host, players:[], mode}
let nextId = 1;

function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function roomPlayers(room) { return room.players.map(p => ({ id: p.id, name: p.name, host: p === room.host })); }
function broadcast(room, obj, except) { room.players.forEach(p => { if (p !== except) send(p, obj); }); }
function makeCode() {
  let code;
  do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(code));
  return code;
}
function leaveAll(ws) {
  for (const mode of Object.keys(queues)) queues[mode] = queues[mode].filter(p => p !== ws);
  if (ws.room) {
    const room = ws.room;
    room.players = room.players.filter(p => p !== ws);
    broadcast(room, { type: 'player_left', id: ws.id, name: ws.name, players: roomPlayers(room) });
    if (room.players.length === 0) rooms.delete(room.code);
    else if (room.host === ws) { room.host = room.players[0]; broadcast(room, { type: 'new_host', hostId: room.host.id, players: roomPlayers(room) }); }
    ws.room = null;
  }
}
function startMatch(room) {
  room.started = true;
  broadcast(room, { type: 'match_start', mode: room.mode, code: room.code, players: roomPlayers(room) });
}
function tryMatch(mode) {
  const need = mode === 'clash' ? 8 : 20;   // Clash 4v4, BR up to 20
  const min = 2;
  const q = queues[mode];
  if (q.length >= need) {
    const players = q.splice(0, need);
    const room = { code: makeCode(), host: players[0], players, mode, started: false };
    rooms.set(room.code, room);
    players.forEach(p => { p.room = room; });
    startMatch(room);
  } else if (q.length >= min && !q.timer) {
    // 8 second wait, phir jitne hain un se match start
    q.timer = setTimeout(() => {
      q.timer = null;
      if (queues[mode].length >= min) {
        const players = queues[mode].splice(0, need);
        const room = { code: makeCode(), host: players[0], players, mode, started: false };
        rooms.set(room.code, room);
        players.forEach(p => { p.room = room; });
        startMatch(room);
      }
    }, 8000);
  }
  q.forEach(p => send(p, { type: 'queue_update', mode, waiting: q.length }));
}

wss.on('connection', (ws) => {
  ws.id = nextId++;
  ws.name = 'Player' + ws.id;
  ws.room = null;
  clients.add(ws);
  send(ws, { type: 'connected', id: ws.id });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (msg.name) ws.name = String(msg.name).slice(0, 24);

    switch (msg.type) {
      case 'join_queue': { // auto matchmaking: br ya clash
        const mode = msg.mode === 'clash' ? 'clash' : 'br';
        leaveAll(ws);
        queues[mode].push(ws);
        send(ws, { type: 'searching', mode, waiting: queues[mode].length });
        tryMatch(mode);
        break;
      }
      case 'cancel_queue':
        leaveAll(ws);
        send(ws, { type: 'queue_cancelled' });
        break;

      case 'create_room': { // code wala room, max 4 players
        leaveAll(ws);
        const room = { code: makeCode(), host: ws, players: [ws], mode: msg.mode || 'friends', started: false };
        rooms.set(room.code, room);
        ws.room = room;
        send(ws, { type: 'room_created', code: room.code, players: roomPlayers(room), maxPlayers: 4 });
        break;
      }
      case 'join_room': {
        const room = rooms.get(String(msg.code || ''));
        if (!room) return send(ws, { type: 'error', error: 'Room nahi mila, code check karo' });
        if (room.players.length >= 4) return send(ws, { type: 'error', error: 'Room full hai (max 4 players)' });
        if (room.started) return send(ws, { type: 'error', error: 'Match shuru ho chuka hai' });
        leaveAll(ws);
        room.players.push(ws);
        ws.room = room;
        send(ws, { type: 'room_joined', code: room.code, players: roomPlayers(room), maxPlayers: 4 });
        broadcast(room, { type: 'player_joined', id: ws.id, name: ws.name, players: roomPlayers(room) }, ws);
        break;
      }
      case 'invite': { // sirf host invite kar sakta hai
        if (!ws.room) return send(ws, { type: 'error', error: 'Pehle room banao' });
        if (ws.room.host !== ws) return send(ws, { type: 'error', error: 'Sirf host invite kar sakta hai' });
        send(ws, { type: 'invite_code', code: ws.room.code });
        break;
      }
      case 'start_match': { // sirf host start karega
        if (!ws.room) return send(ws, { type: 'error', error: 'Room mein nahi ho' });
        if (ws.room.host !== ws) return send(ws, { type: 'error', error: 'Sirf host match start kar sakta hai' });
        startMatch(ws.room);
        break;
      }
      case 'chat': {
        const text = String(msg.text || '').slice(0, 200);
        if (!text) break;
        if (ws.room) broadcast(ws.room, { type: 'chat', from: ws.name, text });
        else send(ws, { type: 'chat', from: ws.name, text });
        break;
      }
      case 'game_event': { // player position / shoot waghera dusre players ko bhejo
        if (ws.room) broadcast(ws.room, { type: 'game_event', from: ws.id, name: ws.name, data: msg.data }, ws);
        break;
      }
      case 'submit_score': { // sirf BR score leaderboard mein
        if (msg.mode && msg.mode !== 'br') return send(ws, { type: 'error', error: 'Sirf Battle Royale score count hota hai' });
        send(ws, { type: 'leaderboard', top100: addScore(ws.name, msg.score) });
        break;
      }
      case 'get_leaderboard':
        send(ws, { type: 'leaderboard', top100: leaderboard.slice(0, 100) });
        break;
      case 'ping':
        send(ws, { type: 'pong' });
        break;
      case 'leave':
        leaveAll(ws);
        send(ws, { type: 'left' });
        break;
    }
  });

  ws.on('close', () => { leaveAll(ws); clients.delete(ws); });
});

server.listen(PORT, () => console.log('Game server chal raha hai port ' + PORT));
