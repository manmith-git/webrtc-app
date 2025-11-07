// server/index.js
// Voice Room backend: Socket.IO signaling + WebSocket audio relay for Python helper.
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const WebSocket = require("ws");

const app = express();
const server = http.createServer(app);

// Allow origin from environment or default to *
const corsOrigin = process.env.CORS_ORIGIN || "*";
const io = new Server(server, {
  cors: {
    origin: corsOrigin
  },
});

// WebSocket server for Python helper (binary PCM frames)
const WS_PATH = process.env.WS_PATH || "/pyws";
const wss = new WebSocket.Server({ server, path: WS_PATH });

const PORT = process.env.PORT || 3000;
const rooms = {}; // rooms[roomId] = { socketId: displayName, ... }

app.use(express.static(__dirname + "/public"));

// Socket.IO: handle create/join room and participant lists
io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("create-room", ({ room, name }) => {
    socket.join(room);
    rooms[room] = rooms[room] || {};
    rooms[room][socket.id] = name || "Anonymous";
    io.to(room).emit("participants", Object.values(rooms[room]));
  });

  socket.on("join-room", ({ room, name }) => {
    socket.join(room);
    rooms[room] = rooms[room] || {};
    rooms[room][socket.id] = name || "Anonymous";
    io.to(room).emit("participants", Object.values(rooms[room]));
  });

  socket.on("disconnect", () => {
    for (const r in rooms) {
      if (rooms[r][socket.id]) {
        delete rooms[r][socket.id];
        io.to(r).emit("participants", Object.values(rooms[r]));
      }
    }
  });
});

// WebSocket: Python helper connects and streams raw PCM bytes
wss.on("connection", (ws) => {
  ws.once("message", (msg) => {
    try {
      const init = JSON.parse(msg.toString());
      const { room, role } = init;
      ws.room = room;
      ws.role = role;
      console.log(`Python helper connected to room: ${room} (role=${role})`);

      ws.on("message", (data) => {
        // Forward binary PCM frames to Socket.IO clients in the same room
        if (ws.role === "publisher") {
          io.to(room).emit("py-audio", data);
        }
      });
    } catch (err) {
      console.error("Invalid init from Python helper:", err);
      ws.close();
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Voice Room server running on port ${PORT}`);
});
