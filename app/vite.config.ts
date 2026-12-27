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
