import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages サブディレクトリ配信対応:
// デフォルト './' によりリポジトリ名に依存せず相対解決でき、
// CI等で VITE_BASE_PATH='/KeibaLab/' を明示指定した場合もそのまま反映される。
export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: ['sql.js'],
  },
});
