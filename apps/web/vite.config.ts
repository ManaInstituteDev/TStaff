import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ command }) => ({
  publicDir: command === 'build' ? false : 'public',
  resolve: {
    alias: command === 'build' ? [{
      find: /^(?:\.\.\/)+.*demo\/demo-(?:api|store|chat-attachments)\.js$/,
      replacement: fileURLToPath(new URL('./src/features/demo/demo-disabled.ts', import.meta.url)),
    }] : [],
  },
  plugins: [react(), {
    name: 'release-public-assets',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) return;
      await Promise.all(['fonts', 'atlas-network.svg'].map((asset) =>
        cp(fileURLToPath(new URL(`./public/${asset}`, import.meta.url)), resolve(dir, asset), { recursive: true }),
      ));
    },
  }],
  server: {
    port: 3100,
    host: true,
  },
}));

