import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from "path"
import tailwindcss from "@tailwindcss/vite"

/**
 * `unifont` (OpenPencil's web-font loader, Boards) imports `dirname`, `isAbsolute`, `relative` from node:path,
 * `fileURLToPath`, `pathToFileURL` from node:url and `env` from node:process for its local npm provider and proxy
 * check, which never run in the browser. Vite's empty built-in stub has no named exports, which fails the production
 * build; unifont alone gets small stand-ins.
 */
function unifontNodeShims(): Plugin {
  const shim = path.resolve(__dirname, './vite-shims/unifont-node.js')
  return {
    name: 'unifont-node-shims',
    enforce: 'pre',
    resolveId(source, importer) {
      if ((source === 'node:path' || source === 'node:url' || source === 'node:process') && importer && /[\\/]unifont[\\/]/.test(importer)) return shim
      return null
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || 'http://localhost:3000'
  return {
    plugins: [react(), tailwindcss(), unifontNodeShims()],
    build: {
      outDir: 'dist',
    },
    // Boards engine workers (e.g. OpenPencil's .fig compression) are module workers that import shared chunks;
    // Vite's default IIFE worker format cannot code-split, so production builds failed.
    worker: {
      format: 'es',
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
      // Guide and API reference llms.txt files are served by the API; any of their page URLs + /llms.txt works on the app domain too
      // (vercel.json does the same in production).
      proxy: {
        '^/llms\\.txt$': { target: apiUrl, changeOrigin: true, rewrite: () => '/guide/llms.txt' },
        '^/guide/(.+/)?llms(-full)?\\.txt$': { target: apiUrl, changeOrigin: true },
        // API reference: any /api-reference page URL + /llms.txt, and llms-full.txt (api/src/modules/api-reference).
        '^/api-reference/(.+/)?llms(-full)?\\.txt$': { target: apiUrl, changeOrigin: true },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
})
