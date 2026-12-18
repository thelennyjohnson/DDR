import { defineConfig } from 'vite'

// Multi-page build: the hidden /record page is included in dist output.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        record: 'record.html',
        gallery: 'gallery.html',
      },
    },
  },
})
