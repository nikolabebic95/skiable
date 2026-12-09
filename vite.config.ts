import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The site is served from https://<user>.github.io/<repo>/, so every URL is relative (base './').
export default defineConfig({
  root: 'app',
  base: './',
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: ['es2022', 'safari15'],
    chunkSizeWarningLimit: 1500,
  },
  server: { host: true },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      injectManifest: {
        rollupFormat: 'iife',
        // App shell and icons. Map data, the base map and live status are handled at runtime.
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,json,webmanifest}'],
        globIgnores: ['data/**', 'status/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      manifest: {
        id: './',
        name: 'Skiable — live ski map',
        short_name: 'Skiable',
        description: 'Ski map with your position and live open/closed runs and lifts.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f2efe9',
        theme_color: '#0b3d91',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
