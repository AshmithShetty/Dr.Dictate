# Voice Scribe

A voice-first clinical consultation **demo** with separate doctor and patient views. It uses fictional profiles. Local multilingual Whisper transcribes microphone audio; local Qwen3 0.6B drafts the structured report and patient explanation. No API key is needed.

## Run locally

Requires Node.js 20 or newer.

```sh
npm ci
npm run dev
```

## Run with Docker

```sh
docker compose up --build
```

Open `http://localhost:3000`. Compose starts the web app, a local Whisper speech service, and the CPU-only llama.cpp server with Qwen3 0.6B Q4. The main screen can open while the local models finish starting; model-powered features become available when they are ready. Model files are downloaded during the Docker build, so no model download, secret key, or external inference service is needed at runtime. The first build downloads about 486 MB of Whisper weights plus 484 MB of Qwen weights, as well as container images and dependencies. Allow extra time for the first build. No `.env` file is required; `.env.example` documents the optional `LLM_URL` override.

For local development without Docker, install Python 3.11 and run the ASR service in a second terminal:

```sh
python -m pip install -r asr/requirements.txt
python asr/setup_models.py
python asr/server.py
```

For Qwen drafts outside Docker, download the GGUF linked in `llm/Dockerfile` and run a local llama.cpp server on port 8080 with `--alias qwen3-0.6b --ctx-size 8192 --parallel 1 --jinja`. The local model must be running to draft a report or summary. Then run `npm run dev` in the project directory. Vite forwards `/asr` WebSocket traffic to port 8765 and `/api` requests to port 8766.

## Demo workflow

1. Choose **Doctor** to see three doctor profile cards, then open one of six patient profiles. Choose **Patient** to see the six patient profile cards and that patient’s published sessions.
2. Start a session. Confirm consent, record with the microphone, and correct the transcript. **Use sample transcript** provides an example that goes through the local model.
3. Qwen receives the complete transcript and the predefined report form. It returns `symptoms`, `diagnosis`, `treatmentAdvice`, `followUp`, and prescription rows as JSON. Each medicine row has `name` (including stated strength), `dose.morning`, `dose.afternoon`, `dose.night`, and `duration`. The three dose values are counts; spoken evening doses use the night slot in this demo. Unstated details show `Not stated`; no prescription row is added when no medicine was prescribed. The backend checks the JSON shape and normalizes empty fields to `Not stated`; it does not erase clinical values based on keyword or exact-quote rules. Review and correct the editable report against the transcript before approval.
4. Select English, Hindi, or Telugu. Qwen writes one short patient summary from the approved report, including prescription details. Edit and approve the summary to publish the session.
5. Switch to **Patient**, choose the same fictional patient, and open the published session. A patient can have multiple sessions.

If Qwen is unavailable or returns invalid JSON, the app shows an error and lets the doctor retry; it does not silently replace the model output with a rule-based report. No generated clinical field should be treated as correct until the doctor checks it. Free-form and mixed-language dictation may need substantial correction.

Sessions saved under an earlier report format remain visible. Old medicine schedules cannot be reliably converted into the new three dose slots, so those slots show `Not stated`. Regenerate an older draft, or start a new session to try the new format.

## How the patient summary works

Qwen reads the complete approved report and writes a short patient paragraph in English, Hindi, or Telugu. It writes the medicine wording from the approved prescription rows. The app checks the response shape and keeps the model's paragraph for doctor review; it does not replace it with template sentences. The doctor must check and approve the summary before it appears in the patient view. Copying uses the approved text shown on screen.

## Storage and speech limitations

Twelve fictional published sessions are bundled with the app: two for each patient, each linked to one of the three doctors and dated before 27 Nov 2026. They appear on a fresh visit and replace older bundled examples on reload. User-created sessions are stored in browser `localStorage` on the **same browser and origin**. They survive reloads but do not sync between devices; clearing site data removes user-created sessions. The role chooser is for a fictional demo and does not provide authentication or real patient access control. Do not use real patient data.

Microphone input uses `getUserMedia` and streams audio to the Whisper service started by Compose. Speech recognition runs locally in that service and does not use browser Web Speech, an API key, or an external runtime service. Transcript text appears in roughly eight-second segments, plus inference time. After stopping, the service transcribes the full recording once more to correct words split by the live segments; this may take additional time. Manual edits made during recording are preserved. The model supports English, Hindi, and Telugu, but mixed-language speech and medical terms may still be misheard. The doctor must correct the transcript, especially medicine names and dosages. The transcript stays editable for corrections, and the sample transcript remains available for the demo.

## Stack

React, TypeScript, Vite, CSS, browser `getUserMedia`, faster-whisper, Python, llama.cpp/Qwen3, browser `localStorage`, nginx, Docker Compose.
