// vscode-extension/extension.js
// Simple extension that opens a webview allowing users to create/join rooms.
const vscode = require('vscode');

function activate(context) {
  const disposable = vscode.commands.registerCommand('voiceRoom.open', () => {
    const panel = vscode.window.createWebviewPanel(
      'voiceRoom',
      'Voice Room',
      vscode.ViewColumn.One,
      { enableScripts: true }
    );
    panel.webview.html = getWebviewHTML();
  });
  context.subscriptions.push(disposable);
}

function getWebviewHTML() {
  // The webview connects to the deployed server (same origin will work if hosted)
  return `
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      body { font-family: Arial, sans-serif; padding:20px; max-width:700px; }
      input, button { margin:6px 0; padding:8px; width:100%; box-sizing:border-box; }
    </style>
  </head>
  <body>
    <h2>🔊 Voice Room (VS Code)</h2>
    <input id="name" placeholder="Your display name" />
    <input id="room" placeholder="Room code (to join) or leave blank to create" />
    <button id="create">Create Room</button>
    <button id="join">Join Room</button>
    <div id="info" style="margin-top:12px;white-space:pre-line"></div>

    <script src="https://cdn.socket.io/4.7.2/socket.io.min.js"></script>
    <script>
      // Connect to deployed backend (replace domain if you redeploy)
      const SOCKET_URL = 'https://voice-room-server-ri2x.onrender.com';
      const socket = io(SOCKET_URL);
      const info = document.getElementById('info');

      document.getElementById('create').onclick = () => {
        const name = document.getElementById('name').value || 'Anonymous';
        const room = generateRoom();
        socket.emit('create-room', { room, name });
        info.textContent = 'Room created: ' + room + '\nRun Python helper and join this room.';
      };

      document.getElementById('join').onclick = () => {
        const name = document.getElementById('name').value || 'Anonymous';
        const room = document.getElementById('room').value.trim();
        if (!room) return alert('Enter room code to join');
        socket.emit('join-room', { room, name });
        info.textContent = 'Joined room: ' + room;
      };

      function generateRoom() {
        return Array.from({length:9}, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random()*36)]).join('');
      }
    </script>
  </body>
  </html>`;
}

function deactivate() {}

module.exports = { activate, deactivate };
