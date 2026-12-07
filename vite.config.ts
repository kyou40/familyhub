/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { contentSecurityPolicy } from './scripts/csp';

/** Production builds carry the CSP and referrer policy as meta tags (GitHub Pages sends no headers). */
function securityMeta(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'familyhub-security-meta',
    apply: 'build',
    transformIndexHtml() {
      if (!supabaseUrl) {
        console.warn('VITE_SUPABASE_URL is not set: building without a content security policy.');
        return [];
      }
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(supabaseUrl) }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
      ];
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: '/familyhub/',
  plugins: [
    react(),
    securityMeta(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL),
    // K.8: the service worker precaches the app shell only; API calls are never cached.
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      scope: '/familyhub/',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The HEIC converter (DEC-41, 3 MB) is fetched only when an iPhone photo needs it.
        globIgnores: ['**/heic-to-*.js'],
      },
      devOptions: { enabled: false },
      manifest: {
        name: 'FamilyHub',
        short_name: 'FamilyHub',
        description: 'One family, one place, everything organised.',
        start_url: '/familyhub/',
        scope: '/familyhub/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#9FCFF2',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./supabase/functions/_shared', import.meta.url)),
    },
  },
  server: { fs: { allow: ['..', '.'] } },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['tests/unit/setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    coverage: { provider: 'v8', include: ['src/**', 'supabase/functions/_shared/**'] },
  },
}));
