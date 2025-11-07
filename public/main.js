const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
let localStream;
const peers = {};
let ws;
const clientId = crypto.randomUUID();
let name = '', roomId = '';
let audioMuted = false;
let videoOff = false;

const $ = id => document.getElementById(id);
$('join').onclick = joinRoom;
$('muteBtn').onclick = toggleMute;
$('cameraBtn').onclick = toggleCamera;
$('sendBtn').onclick = sendChat;
$('chatInput').addEventListener('keypress', e => { if (e.key === 'Enter') sendChat(); });

async function startLocal() {
  localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  $('localVideo').srcObject = localStream;
}

function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${protocol}://${location.hostname}:3000`);
  ws.onmessage = ev => onWsMessage(JSON.parse(ev.data));
}

async function joinRoom() {
  name = $('name').value.trim();
  roomId = $('room').value.trim();
  if (!name || !roomId) return alert('Enter name and room ID');
  await startLocal();
  connectWS();
  ws.onopen = () => ws.send(JSON.stringify({ type: 'join', roomId, clientId, name }));
  $('meName').textContent = name;
  $('lobby').classList.add('hidden');
  $('roomArea').classList.remove('hidden');
}

function sendSignal(to, data) {
  ws.send(JSON.stringify({ type: 'signal', roomId, to, from: clientId, data }));
}

async function onWsMessage(msg) {
  if (msg.type === 'room-members') {
    for (const m of msg.members) await createPeer(m.clientId, m.name, true);
  } else if (msg.type === 'user-joined') {
    await createPeer(msg.clientId, msg.name, false);
  } else if (msg.type === 'signal') {
    handleSignal(msg.from, msg.data);
  } else if (msg.type === 'user-left') {
    removePeer(msg.clientId);
  } else if (msg.type === 'chat') {
    addChatMessage(`${msg.name}: ${msg.message}`);
  }
}

async function createPeer(remoteId, remoteName, isInitiator) {
  if (peers[remoteId]) return;
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const remoteStream = new MediaStream();

  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  video.srcObject = remoteStream;

  const card = document.createElement('div');
  card.className = 'remote-card';
  card.innerHTML = `<h3>${remoteName}</h3>`;
  card.appendChild(video);
  $('remotes').appendChild(card);

  peers[remoteId] = { pc, card };

  localStream.getTracks().forEach(t => pc.addTrack(t, localStream));

  pc.ontrack = ev => ev.streams[0].getTracks().forEach(t => remoteStream.addTrack(t));
  pc.onicecandidate = ev => {
    if (ev.candidate) sendSignal(remoteId, { type: 'ice', candidate: ev.candidate });
  };

  if (isInitiator) {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal(remoteId, { type: 'sdp', sdp: pc.localDescription });
  }
}

async function handleSignal(from, data) {
  if (!peers[from]) await createPeer(from, 'unknown', false);
  const pc = peers[from].pc;
  if (data.type === 'sdp') {
    const sdp = data.sdp;
    if (sdp.type === 'offer') {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal(from, { type: 'sdp', sdp: pc.localDescription });
    } else if (sdp.type === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    }
  } else if (data.type === 'ice') {
    try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (e) {}
  }
}

function removePeer(id) {
  const p = peers[id];
  if (!p) return;
  p.pc.close();
  p.card.remove();
  delete peers[id];
}

function toggleMute() {
  audioMuted = !audioMuted;
  localStream.getAudioTracks().forEach(t => t.enabled = !audioMuted);
  $('muteBtn').textContent = audioMuted ? 'Unmute' : 'Mute';
}

function toggleCamera() {
  videoOff = !videoOff;
  localStream.getVideoTracks().forEach(t => t.enabled = !videoOff);
  $('cameraBtn').textContent = videoOff ? 'Camera On' : 'Camera Off';
}

function sendChat() {
  const input = $('chatInput');
  const message = input.value.trim();
  if (!message) return;
  ws.send(JSON.stringify({ type: 'chat', roomId, name, message }));
  addChatMessage(`You: ${message}`);
  input.value = '';
}

function addChatMessage(msg) {
  const div = document.createElement('p');
  div.textContent = msg;
  $('chatMessages').appendChild(div);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
}
