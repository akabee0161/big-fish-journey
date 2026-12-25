import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig({
  base: '/play/big-fish-journey/',
  build: {
    outDir: 'out/play/big-fish-journey',
    emptyOutDir: true,
  },
  server: {
    watch: {
      // ゲームのソースと関係の無い大きなフォルダ（Python の仮想環境・生成物）を監視しない
      ignored: ['**/.venv/**', '**/pixel-asset-forge/build/**', '**/voice-asset-forge/local/**', '**/out/**', '**/.claude/**', '**/.superpowers/**'],
    },
  },
  test: {
    globals: true,
    environment: 'node',
    exclude: [...configDefaults.exclude, '.claude/**', '.superpowers/**', 'pixel-asset-forge/**', 'voice-asset-forge/**'],
  },
});
