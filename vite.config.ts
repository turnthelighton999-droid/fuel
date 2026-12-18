import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// FUEL_WEB=1 builds the web / iPhone app for GitHub Pages; otherwise the Windows (Electron) app.
const web = process.env.FUEL_WEB === '1';
export default defineConfig({
  base: web ? '/fuel/' : './',
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [
    react(),
    ...(web ? [VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['apple-touch-icon.png', 'favicon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2,wasm}'], maximumFileSizeToCacheInBytes: 6 * 1024 * 1024, cleanupOutdatedCaches: true },
      manifest: {
        name: 'Fuel', short_name: 'Fuel', description: 'Diet, calorie and workout tracker',
        start_url: '/fuel/', scope: '/fuel/', display: 'standalone', orientation: 'portrait',
        background_color: '#F4F5F2', theme_color: '#F4F5F2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })] : [])
  ]
});
