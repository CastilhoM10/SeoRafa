import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // workspace packages export TS source, so bundle them into the build
  noExternal: [/^@seorafa\//],
});
