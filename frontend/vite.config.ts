import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// 多页：官网 / 控制台 / 回复页。outDir 由启动脚本指向临时目录，构建成功后再原子替换 dist
export default defineConfig({
  build: {
    outDir: process.env.JR_OUT_DIR ?? 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app.html'),
        reply: resolve(__dirname, 'reply.html'),
        sub: resolve(__dirname, 'sub.html'),
      },
    },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:19885', '/mcp': 'http://127.0.0.1:19885' } },
});
