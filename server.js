// Глубина Десяти — сервер комнат для онлайн-лобби на 2 игрока
// Node.js 18+
// Установка: npm install
// Запуск: npm start
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const crypto = require('crypto');

const PORT = process.env.PORT || 8080;
const rooms = new Map();
const server = http.createServer((req, res) => {
  res.writeHead(200, {'content-type':'text/plain; charset=utf-8'});
  res.end('Depth10 room server is running');
});
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function code() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}
function leave(ws) {
  const room = rooms.get(ws.roomCode);
  if (!room) return;
  room.delete(ws);
  for (const peer of room) send(peer, {type:'peer', connected:false});
  if (!room.size) rooms.delete(ws.roomCode);
  ws.roomCode = null;
}
wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'create') {
      if (ws.roomCode) leave(ws);
      let id; do { id = code(); } while (rooms.has(id));
      rooms.set(id, new Set([ws]));
      ws.roomCode = id;
      send(ws, {type:'created', code:id, role:'host'});
      return;
    }
    if (msg.type === 'join') {
      const id = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
      const room = rooms.get(id);
      if (!room) return send(ws, {type:'error', message:'Комната не найдена'});
      if (room.size >= 2) return send(ws, {type:'error', message:'В комнате уже 2 игрока'});
      if (ws.roomCode) leave(ws);
      room.add(ws); ws.roomCode = id;
      send(ws, {type:'joined', code:id, role:'guest'});
      for (const peer of room) if (peer !== ws) send(peer, {type:'peer', connected:true});
      return;
    }
    if (msg.type === 'state' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const state = msg.state || {};
      // Только безопасные числовые координаты/показатели, без пересылки произвольных данных.
      const clean = {};
      for (const k of ['x','y','dir','floor','hp'])
        if (Number.isFinite(state[k])) clean[k] = state[k];
      for (const peer of room) if (peer !== ws) send(peer, {type:'state', state:clean});
    }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => leave(ws));
});
server.listen(PORT, '0.0.0.0', () => console.log(`Depth10 server listening on ${PORT}`));
