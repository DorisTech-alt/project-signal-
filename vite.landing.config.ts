import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Standalone public Early Access landing page. It builds to dist-landing and is
// never copied into the Capacitor webDir (dist) or bundled into the APK.
export default defineConfig({
  root: 'web/landing',
  base: './',
  envDir: '../..',
  publicDir: 'public',
  plugins: [react()],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: {
    outDir: '../../dist-landing',
    emptyOutDir: true,
  },
});
