/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

/**
 * AUTO-46 · App de fichaje. Se publica en la misma app de DigitalOcean que el panel, bajo `/fichar`, así llama a `/api`
 * con rutas relativas (mismo origen). `base` hace que los assets se pidan a `/fichar/assets/…`.
 */
export default defineConfig({
  base: '/fichar/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['test/**/*.spec.{ts,tsx}'],
    globals: true,
  },
  resolve: {
    alias: {
      '@yorga/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
    },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 300 },
  server: {
    port: 5175,
    // API_PORT permite apuntar a otra API local (p. ej. un worktree en :3046).
    proxy: { '/api': { target: `http://localhost:${process.env.API_PORT ?? 3000}`, changeOrigin: true } },
  },
});
