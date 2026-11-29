import asyncio
import json
import threading
from functools import lru_cache
from urllib.parse import parse_qs, urlparse

import numpy as np
from faster_whisper import WhisperModel
from websockets.legacy.server import serve

from setup_models import MODEL_DIR
from ai import serve_api

LANGUAGES = {'en-IN': 'en', 'hi-IN': 'hi', 'te-IN': 'te'}
SAMPLE_RATE = 16000
CHUNK_BYTES = SAMPLE_RATE * 2 * 8  # Show each eight seconds of speech after local inference.


@lru_cache(maxsize=1)
def get_model():
    if not (MODEL_DIR / 'model.bin').is_file():
        raise FileNotFoundError('The local Whisper model is missing. Rebuild the ASR image.')
    return WhisperModel(str(MODEL_DIR), device='cpu', compute_type='int8')


def transcribe_audio(pcm, language):
    samples = np.frombuffer(pcm, dtype='<i2').astype(np.float32) / 32768.0
    if len(samples) < SAMPLE_RATE // 2:
        return ''
    segments, _ = get_model().transcribe(
        samples,
        language=language,
        task='transcribe',
        beam_size=5,
        vad_filter=True,
        vad_parameters={'min_silence_duration_ms': 500},
        condition_on_previous_text=False,
    )
    return ' '.join(segment.text.strip() for segment in segments).strip()


async def process_chunks(websocket, chunks, language):
    while True:
        pcm = await chunks.get()
        if pcm is None:
            return
        text = await asyncio.to_thread(transcribe_audio, pcm, language)
        if text:
            await websocket.send(json.dumps({'type': 'final', 'text': text}))


async def handle(websocket, path):
    selected = parse_qs(urlparse(path).query).get('lang', ['en-IN'])[0]
    if selected not in LANGUAGES:
        await websocket.send(json.dumps({'type': 'error', 'text': 'Unsupported recognition language.'}))
        await websocket.close()
        return

    chunks = asyncio.Queue(maxsize=4)
    pending = bytearray()
    recording = bytearray()
    worker = asyncio.create_task(process_chunks(websocket, chunks, LANGUAGES[selected]))
    try:
        async for data in websocket:
            if data == 'stop':
                if pending:
                    await chunks.put(bytes(pending))
                await chunks.put(None)
                await worker
                if recording:
                    # A full-context pass corrects words split by the live chunk boundaries.
                    complete = await asyncio.to_thread(transcribe_audio, bytes(recording), LANGUAGES[selected])
                    if complete:
                        await websocket.send(json.dumps({'type': 'replace', 'text': complete}))
                break
            if not isinstance(data, bytes):
                continue
            pending.extend(data)
            recording.extend(data)
            while len(pending) >= CHUNK_BYTES:
                await chunks.put(bytes(pending[:CHUNK_BYTES]))
                del pending[:CHUNK_BYTES]
    except Exception as error:
        if not websocket.closed:
            await websocket.send(json.dumps({'type': 'error', 'text': str(error)}))
    finally:
        if not worker.done():
            worker.cancel()
        await websocket.close()


async def main():
    print('Loading local multilingual Whisper model', flush=True)
    get_model()
    threading.Thread(target=serve_api, daemon=True).start()
    print('Local speech recognition listening on port 8765', flush=True)
    async with serve(handle, '0.0.0.0', 8765, max_size=2 ** 20):
        await asyncio.Future()


if __name__ == '__main__':
    asyncio.run(main())
