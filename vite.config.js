import { defineConfig } from 'vite';
import { omr } from './server/omr.js';
export default defineConfig({ base: './', plugins: [omr()], server: { host: '127.0.0.1', port: 5173 }, preview: { host: '127.0.0.1', port: 5173 }, build: { chunkSizeWarningLimit: 9000 }, test: { include: ['test/*.test.js'] } });
