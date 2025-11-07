const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const rooms = {};

function safeSend(ws, msg) {
  try {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  } catch (e) {}
}

function broadcastToRoom(roomId, message, exceptClientId = null) {
  const room = rooms[roomId];
  if (!room) return;
  for (const id in room) {
    if (id !== exceptClientId) safeSend(room[id].ws, message);
  }
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }

    if (msg.type === 'join') {
      const { roomId, clientId, name } = msg;
      if (!roomId || !clientId) return;
      ws.roomId = roomId;
      ws.clientId = clientId;
      rooms[roomId] = rooms[roomId] || {};
      rooms[roomId][clientId] = { ws, name };

      const others = Object.keys(rooms[roomId])
        .filter(i => i !== clientId)
        .map(i => ({ clientId: i, name: rooms[roomId][i].name }));

      safeSend(ws, { type: 'room-members', members: others });
      broadcastToRoom(roomId, { type: 'user-joined', clientId, name }, clientId);
      return;
    }

    if (msg.type === 'signal') {
      const { roomId, to, from, data } = msg;
      const target = rooms[roomId]?.[to];
      if (target) safeSend(target.ws, { type: 'signal', from, data });
      return;
    }

    if (msg.type === 'chat') {
      const { roomId, name, message } = msg;
      broadcastToRoom(roomId, { type: 'chat', name, message });
      return;
    }
  });

  ws.on('close', () => {
    const { roomId, clientId } = ws;
    if (roomId && clientId && rooms[roomId]) {
      delete rooms[roomId][clientId];
      broadcastToRoom(roomId, { type: 'user-left', clientId });
      if (Object.keys(rooms[roomId]).length === 0) delete rooms[roomId];
    }
  });
});

server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
