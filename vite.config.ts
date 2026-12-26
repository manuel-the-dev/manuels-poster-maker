import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { cutter } from './freistellen.ts'
import { musicProxy } from './proxy.ts'

// Abgeschottet darf das Freistellen mehrere Prozessorkerne nutzen.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }

export default defineConfig({
  plugins: [react(), musicProxy(), cutter()],
  // Vorab bündeln, sonst lädt Vite die Seite beim ersten Export neu.
  optimizeDeps: { include: ['pdf-lib', 'fontkit', '@mediapipe/tasks-vision', 'onnxruntime-web/wasm'] },
  worker: { format: 'es' },
  server: { host: 'localhost', port: 5180, strictPort: true, headers },
  preview: { host: 'localhost', port: 5180, strictPort: true, headers },
})
