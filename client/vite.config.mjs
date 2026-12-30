import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  define: { __PUBLIC_DEMO__: JSON.stringify(process.env.PUBLIC_DEMO === '1') },
  server: { port: Number(process.env.PORT || 5173), strictPort: true, proxy: { '/api': 'http://localhost:3001' } },
  build: { outDir: 'build', emptyOutDir: true },
});
