import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 英検2級 単熟語マスター Vite設定
// サブディレクトリ公開や同一Wi-Fiスマホ接続に対応するため base: './' と host: true を指定
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
    port: 5174,
  },
  build: {
    rollupOptions: {
      output: {
        // ライブラリと年度別問題データを分割して初期読み込みを高速化
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('/src/data/questions/') || id.includes('\\src\\data\\questions\\')) {
            if (/year202[45]/.test(id)) return 'data-questions-recent';
            if (/year202[123]/.test(id)) return 'data-questions-archive';
            return 'data-questions-index';
          }
          return undefined;
        },
      },
    },
  },
});
