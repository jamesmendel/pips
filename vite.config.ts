import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // Works at any address, including a subfolder.
  build: { target: 'es2022' },
  worker: { format: 'es' },
  plugins: [
    VitePWA({
      // A new version waits until the app is next opened, so it never interrupts a game.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // The tile reader, with OpenCV inside, is about 16 MB before compression.
        maximumFileSizeToCacheInBytes: 24 * 1024 * 1024,
      },
      manifest: {
        name: 'Pipcounter',
        short_name: 'Pipcounter',
        description: 'Keeps score in Mexican Train by reading the tiles left in each hand.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1d5647',
        theme_color: '#1d5647',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
