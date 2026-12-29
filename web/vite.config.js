import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// --mode preview: 확정 전 질문까지 보여주는 내부 확인용
export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH || '/',
  plugins: [vue()],
  resolve: {
    alias: {
      '@items': fileURLToPath(
        new URL(`./data/items${mode === 'preview' ? '.preview' : ''}.json`, import.meta.url),
      ),
    },
  },
}))
