import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const alias = {
  '@renderer': resolve('src/renderer/src'),
  '@shared': resolve('src/shared')
}

export default defineConfig({
  test: {
    globals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.{ts,tsx}',
        'src/renderer/src/test/**',
        'src/main/test-utils.ts'
      ],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 }
    },
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'node',
          globals: true,
          environment: 'node',
          include: ['src/main/**/*.test.ts', 'src/preload/**/*.test.ts', 'src/shared/**/*.test.ts']
        }
      },
      {
        plugins: [react()],
        // UI tests back their fake API with the real repository, which uses node:sqlite.
        resolve: { alias },
        test: {
          name: 'renderer',
          globals: true,
          // jsdom, but resolved like Node so the fake API can use the real node:sqlite repository.
          environment: './src/renderer/src/test/jsdom-node-environment.ts',
          include: ['src/renderer/**/*.test.{ts,tsx}'],
          setupFiles: ['src/renderer/src/test/setup.ts']
        }
      }
    ]
  }
})
