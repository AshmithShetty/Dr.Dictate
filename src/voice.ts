export class VoiceStream {
  private socket: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentOutput: GainNode | null = null;
  private committed = '';
  private initialText = '';
  private manuallyEdited = false;
  private stopping = false;

  constructor(initialText: string, private onText: (text: string) => void, private onError: (message: string) => void, private onStopped: () => void) {
    this.committed = initialText.trim();
    this.initialText = this.committed;
  }

  async start(language: string): Promise<void> {
    try {
      // Create and unlock audio while the microphone click is still a user gesture.
      const context = new AudioContext();
      this.context = context;
      void context.resume().catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      this.stream = stream;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.socket = new WebSocket(`${protocol}//${location.host}/asr?lang=${encodeURIComponent(language)}`);
      await new Promise<void>((resolve, reject) => {
        const socket = this.socket!;
        socket.onopen = () => resolve();
        socket.onerror = () => reject(new Error('Local speech service is unavailable. Start the ASR service with Docker Compose.'));
        socket.onclose = () => reject(new Error('Local speech service disconnected.'));
      });
      const socket = this.socket;
      if (!socket) throw new Error('Local speech connection did not open.');
      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data) as { type: string; text?: string };
          if (data.type === 'partial') this.onText([this.committed, data.text || ''].filter(Boolean).join(' ').trim());
          if (data.type === 'final') {
            this.committed = [this.committed, data.text || ''].filter(Boolean).join(' ').trim();
            this.onText(this.committed);
          }
          if (data.type === 'replace' && !this.manuallyEdited) {
            this.committed = [this.initialText, data.text || ''].filter(Boolean).join(' ').trim();
            this.onText(this.committed);
          }
          if (data.type === 'error') this.onError(data.text || 'Speech recognition failed.');
        } catch { this.onError('Could not read the speech result.'); }
      };
      socket.onclose = () => { this.releaseAudio(); this.onStopped(); if (!this.stopping) this.onError('Local speech service disconnected.'); };
      this.source = context.createMediaStreamSource(stream);
      this.processor = context.createScriptProcessor(4096, 1, 1);
      this.silentOutput = context.createGain();
      this.silentOutput.gain.value = 0;
      this.processor.onaudioprocess = event => {
        if (this.socket?.readyState !== WebSocket.OPEN || this.stopping) return;
        const input = event.inputBuffer.getChannelData(0);
        const ratio = context.sampleRate / 16000;
        const result = new Int16Array(Math.floor(input.length / ratio));
        for (let index = 0; index < result.length; index++) {
          const start = Math.floor(index * ratio);
          const end = Math.min(input.length, Math.floor((index + 1) * ratio));
          let sample = 0;
          for (let offset = start; offset < Math.max(start + 1, end); offset++) sample += input[offset];
          sample /= Math.max(1, end - start);
          result[index] = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
        }
        socket.send(result.buffer);
      };
      this.source.connect(this.processor);
      this.processor.connect(this.silentOutput);
      this.silentOutput.connect(context.destination);
    } catch (error) {
      this.releaseAudio(); this.socket?.close();
      throw error;
    }
  }

  stop(): void {
    if (this.stopping) return;
    this.stopping = true;
    this.releaseAudio();
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send('stop');
      // Whisper may need several seconds to finish queued audio after Stop.
      window.setTimeout(() => { if (this.socket?.readyState === WebSocket.OPEN) {
        this.onError('Final transcription timed out. Review the text already shown.');
        this.socket.close();
      } }, 120000);
    } else this.socket?.close();
  }

  updateText(text: string): void {
    this.committed = text.trim();
    this.manuallyEdited = true;
  }

  private releaseAudio(): void {
    this.processor?.disconnect(); this.source?.disconnect(); this.silentOutput?.disconnect();
    this.processor = null; this.source = null; this.silentOutput = null;
    this.stream?.getTracks().forEach(track => track.stop()); this.stream = null;
    if (this.context) { void this.context.close().catch(() => {}); this.context = null; }
  }
}
