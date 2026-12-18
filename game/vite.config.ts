import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import { voiceTakes } from './scripts/voice-takes.mjs';

export default defineConfig(({mode})=>({
  base: './',
  plugins: [react(), tailwindcss(), voiceTakes(() => loadEnv(mode, process.cwd(), ['GEMINI_', 'GOOGLE_API_KEY']))],
  server: {
    port: 5173,
    host: true,
  },
}));
