import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';

mkdirSync('dist/vercel', { recursive: true });

await build({
  entryPoints: ['src/server/vercel.ts'],
  outfile: 'dist/vercel/api.mjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  external: ['hono', 'hono/*', 'zod', 'node:*'],
  logLevel: 'info',
});
