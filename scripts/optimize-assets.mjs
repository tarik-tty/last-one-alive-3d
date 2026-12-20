// Decimate raw Meshy GLBs (Meshy 6 Lite "High Detail" ships ~100k tris, untextured)
// down to game-ready flat-color low-poly meshes in public/assets/.
// Usage: npm run optimize-assets
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RAW = new URL('../assets-raw/', import.meta.url).pathname;
const OUT = new URL('../public/assets/', import.meta.url).pathname;
// Target triangle budget per hero asset; characters get a little more.
const BUDGET = { survivor: 6000, infected: 6000, watchtower: 5000, vehicle: 5000 };
const DEFAULT_BUDGET = 3000;

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

for (const file of readdirSync(RAW).filter((f) => f.endsWith('.glb'))) {
  const name = file.replace(/\.glb$/, '');
  const doc = await io.read(join(RAW, file));
  const trisBefore = countTris(doc);
  const budget = BUDGET[name] ?? DEFAULT_BUDGET;
  const ratio = Math.min(1, budget / Math.max(1, trisBefore));
  await doc.transform(
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }),
    prune(),
  );
  const outPath = join(OUT, file);
  await io.write(outPath, doc);
  const kb = Math.round(statSync(outPath).size / 1024);
  console.log(`${name}: ${trisBefore} -> ${countTris(doc)} tris, ${kb} KB`);
}

function countTris(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      tris += (indices ? indices.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
    }
  }
  return Math.round(tris);
}
