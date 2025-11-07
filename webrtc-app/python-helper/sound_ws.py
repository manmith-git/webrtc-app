# python-helper/sound_ws.py
# Streams microphone audio (PCM) to the server WebSocket endpoint.
import sounddevice as sd
import asyncio
import websockets
import json
import numpy as np

# Server WebSocket endpoint (use your deployed Render URL)
SERVER_WS = "wss://voice-room-server-ri2x.onrender.com/pyws"

SAMPLE_RATE = 48000
CHANNELS = 1
BLOCKSIZE = 4800  # ~100ms blocks

async def main():
    room = input("Enter room code: ").strip()
    async with websockets.connect(SERVER_WS) as ws:
        await ws.send(json.dumps({"room": room, "role": "publisher"}))
        print("Connected to server, streaming microphone... (press Ctrl+C to stop)")

        loop = asyncio.get_event_loop()
        def callback(indata, frames, time, status):
            if status:
                print('Stream status:', status)
            # Convert float32 [-1,1] to int16 PCM little-endian
            pcm16 = (indata * 32767).astype(np.int16)
            # Send raw bytes over WebSocket
            loop.create_task(ws.send(pcm16.tobytes()))

        with sd.InputStream(samplerate=SAMPLE_RATE, channels=CHANNELS,
                            blocksize=BLOCKSIZE, dtype='float32', callback=callback):
            await asyncio.Future()  # run forever

if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Stopped.")
