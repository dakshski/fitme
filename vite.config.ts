import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base + hash routing: the build works from any folder on any static host.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt", not "autoUpdate": an update must never reload the app mid-workout.
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'favicon.svg'],
      manifest: {
        name: 'FitMe', short_name: 'FitMe',
        description: 'Personal training, nutrition and progress tracker. Works offline.',
        start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
        background_color: '#100d16', theme_color: '#100d16', categories: ['health', 'fitness'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Workout', url: './#/workout', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Log food', url: './#/nutrition', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: 'index.html', cleanupOutdatedCaches: true },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
})
