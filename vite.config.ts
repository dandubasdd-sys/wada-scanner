import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Two builds:
//  - default ("production"): GitHub Pages PWA with service worker and a Content Security Policy.
//  - "artifact": the same app for a claude.ai artifact (no service worker, no CSP meta, search meta).
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:";

const SEARCH =
  'A phone camera tool that matches clothes to the 159 colours and 348 combinations of the 1933 Japanese colour dictionary. ' +
  'Photograph an outfit, tap each garment, and see the closest combination, the colour that would complete it and a 0-100 harmony score. ' +
  'Paper tones and serif type like a printed colour book; includes a wardrobe and a browser of every plate.';

function headTags(mode: string): Plugin {
  return {
    name: 'head-tags',
    transformIndexHtml(html) {
      if (mode === 'artifact') {
        return html.replace('<!--head-extra-->', `<meta name="claude:search" content="${SEARCH}">`);
      }
      return html.replace('<!--head-extra-->', `<meta http-equiv="Content-Security-Policy" content="${CSP}">`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    preact(),
    headTags(mode),
    ...(mode === 'artifact'
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            injectRegister: null,
            includeAssets: ['icon.svg'],
            manifest: {
              name: 'Wada Scanner',
              short_name: 'Wada',
              description: "Match outfits to Sanzo Wada's colour combinations",
              theme_color: '#F2EBDD',
              background_color: '#F2EBDD',
              display: 'standalone',
              orientation: 'portrait',
              start_url: './',
              scope: './',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: { globPatterns: ['**/*.{js,css,html,json,woff2,png,svg}'] },
          }),
        ]),
  ],
  resolve: mode === 'artifact' ? { alias: { 'virtual:pwa-register': '/src/pwa-stub.ts' } } : {},
  build: { target: 'es2020', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
}));
