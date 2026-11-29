import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], server: { proxy: { '/asr': { target: 'ws://localhost:8765', ws: true }, '/api': { target: 'http://localhost:8766' } } } });
