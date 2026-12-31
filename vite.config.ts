import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: { popup: 'popup.html', page: 'page.html', background: 'src/background.ts' },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
