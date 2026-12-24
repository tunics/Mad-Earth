import { studioPublisher } from './scripts/studio-publish.mjs';
import { pixelLabPublisher } from './scripts/pixel-lab-publish.mjs';
import { checkStudio, assetsFor } from './src/audio/studioRules';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import { voiceTakes } from './scripts/voice-takes.mjs';

export default defineConfig(({mode})=>({
  base: './',
  plugins: [studioPublisher({checkStudio,assetsFor}), pixelLabPublisher(), react(), tailwindcss(), voiceTakes(() => loadEnv(mode, process.cwd(), ['GEMINI_', 'GOOGLE_API_KEY']))],
  server: {
    port: 5173,
    watch: { ignored: ['**/.studio-backups/**','**/public/audio/voice/**','**/public/portraits-pixel/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**','**/.studio-backups/**'] },
    host: true,
  },
}));
