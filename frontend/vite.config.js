import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  plugins: [vue()],

  // 相对路径。产物由 PHP 从 assets/dist 里读出来拼地址，
  // 这里保持相对，代码分包的 chunk 才不会指错地方。
  base: '',

  build: {
    outDir: here('../assets/dist'),
    emptyOutDir: true,
    manifest: true,
    assetsDir: 'assets',
    rollupOptions: {
      // 入口是 src/main.js 而不是 index.html：
      // 页面由 WordPress 模板出，不需要 Vite 再生成一份 HTML。
      input: here('src/main.js'),
    },
  },

  server: {
    port: 5173,
    strictPort: true,
    cors: true,
    // 开发时把接口打回本机 WordPress，登录态跟着 cookie 走。
    proxy: {
      '/wp-json': { target: 'http://127.0.0.1', changeOrigin: true },
    },
  },
})
