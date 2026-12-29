import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from "path"
import tailwindcss from "@tailwindcss/vite"

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || 'http://localhost:3000'
  return {
    plugins: [react(), tailwindcss()],
    build: {
      outDir: 'dist',
    },
    // Boards engine (OpenPencil, 21 Boards): these packages load their .wasm next to themselves with
    // `new URL('./x.wasm', import.meta.url)`. Pre-bundling moves them into .vite/deps, where that file is
    // missing (the dev server then answers index.html), so they are served as they are.
    optimizeDeps: {
      exclude: ['@open-pencil/taffy', '@open-pencil/canvaskit', 'harfbuzzjs'],
    },
    // The Boards canvas is a small Vue island; Vue's esm-bundler build reads these flags.
    define: {
      __VUE_OPTIONS_API__: 'true',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    server: {
      open: true,
      // Guide llms.txt files are served by the API; any Guide page URL + /llms.txt works on the app domain too
      // (vercel.json does the same in production).
      proxy: {
        '^/llms\\.txt$': { target: apiUrl, changeOrigin: true, rewrite: () => '/guide/llms.txt' },
        '^/guide/(.+/)?llms(-full)?\\.txt$': { target: apiUrl, changeOrigin: true },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
})
