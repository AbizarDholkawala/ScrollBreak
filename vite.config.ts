import { defineConfig, build } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve } from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));

function collectFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectFiles(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function buildExtensionScriptsPlugin() {
  let isBuildingSubBundles = false;

  return {
    name: 'scrollbreak-mv3-scripts',
    buildStart(this: { addWatchFile: (id: string) => void; meta: { watchMode: boolean } }) {
      if (this.meta.watchMode) {
        for (const file of collectFiles(resolve(rootDir, 'src/content'))) {
          this.addWatchFile(file);
        }
      }
    },
    async closeBundle() {
      if (isBuildingSubBundles) return;
      isBuildingSubBundles = true;
      try {
        await build({
          configFile: false,
          plugins: [react()],
          define: {
            'process.env.NODE_ENV': JSON.stringify('production'),
          },
          build: {
            outDir: resolve(rootDir, 'dist'),
            emptyOutDir: false,
            copyPublicDir: false,
            sourcemap: false,
            minify: 'esbuild',
            lib: {
              entry: resolve(rootDir, 'src/content/index.tsx'),
              name: 'ScrollBreakContent',
              formats: ['iife'],
              fileName: () => 'content.js',
            },
            rollupOptions: {
              output: {
                inlineDynamicImports: true,
              },
            },
          },
        });

        await build({
          configFile: false,
          build: {
            outDir: resolve(rootDir, 'dist'),
            emptyOutDir: false,
            copyPublicDir: false,
            sourcemap: false,
            minify: 'esbuild',
            lib: {
              entry: resolve(rootDir, 'src/content/history-hook.ts'),
              name: 'ScrollBreakHistoryHook',
              formats: ['iife'],
              fileName: () => 'history-hook.js',
            },
            rollupOptions: {
              output: {
                inlineDynamicImports: true,
              },
            },
          },
        });
      } finally {
        isBuildingSubBundles = false;
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), buildExtensionScriptsPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: resolve(rootDir, 'popup.html'),
        options: resolve(rootDir, 'options.html'),
        background: resolve(rootDir, 'src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
