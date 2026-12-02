import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      // shadcn components import { cn } from "cn" — route to our configured
      // instance (QAD type tokens). Exact match only, so "cn/config" still resolves.
      { find: /^cn$/, replacement: path.resolve(import.meta.dirname, './src/lib/utils.ts') },
      { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
    ],
  },
})
