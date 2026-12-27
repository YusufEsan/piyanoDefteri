import { defineConfig } from 'vite';
import { omr } from './server/omr.js';
// Geliştirirken yalıtım başlıklarını sunucu verir, yayında public/sw.js
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
export default defineConfig({ base: './', plugins: [omr()], worker: { format: 'es' }, optimizeDeps: { include: ['pdfjs-dist'] }, server: { host: '127.0.0.1', port: 5173, headers }, preview: { host: '127.0.0.1', port: 5173 }, build: { chunkSizeWarningLimit: 9000 }, test: { include: ['test/*.test.js'] } });
