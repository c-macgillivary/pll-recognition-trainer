import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base: './'` makes the built site work from any sub-path
// (GitHub Pages project sites, Vercel, Netlify, Cloudflare Pages, a plain folder...).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // The Firebase chunk for Google sync is large but only loaded when sync is configured.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'node',
  },
});
