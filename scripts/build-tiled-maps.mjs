// Regenerates public/maps/*.json from the live game layout (see mapBaseline.ts).
// Usage: npm run maps:build
import { createServer } from 'vite';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const server = await createServer({
  configFile: false,
  root,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});

try {
  const mod = await server.ssrLoadModule('/scripts/mapGenerator.ts');
  const outDir = resolve(root, 'public/maps');
  const results = await mod.writeTiledMaps(outDir);
  for (const result of results) {
    console.log(`${result.file}  (${result.bytes} bytes)`);
  }
  console.log(`Wrote ${results.length} Tiled maps to ${outDir}`);
} finally {
  await server.close();
}
