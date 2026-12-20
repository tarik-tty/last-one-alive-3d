// Hero asset registry. Meshes are Meshy 6 Lite (free plan, untextured, CC BY 4.0),
// decimated by scripts/optimize-assets.mjs and finished here with flat-color
// materials + lighting — the game's stylized low-poly art direction.
// `height` = target world height in metres; loader normalizes scale/grounding.
export const HERO_ASSETS = [
  { name: 'survivor', file: 'assets/survivor.glb', height: 1.8, color: 0xb3392e, role: 'player' },
  { name: 'infected', file: 'assets/infected.glb', height: 1.8, color: 0x8a9478, role: 'enemy', position: [-3, 0, -4.5], rotationY: 0.5 },
  { name: 'crate', file: 'assets/crate.glb', height: 0.9, color: 0xa9743f, role: 'prop', position: [2.5, 0, -2] },
  { name: 'watchtower', file: 'assets/watchtower.glb', height: 7, color: 0x7a5c3e, role: 'prop', position: [-9, 0, -10] },
  { name: 'vehicle', file: 'assets/vehicle.glb', height: 1.9, color: 0x5d6d7a, role: 'prop', position: [8, 0, -7], rotationY: 0.6 },
  { name: 'barricade', file: 'assets/barricade.glb', height: 1.4, color: 0x8a6b45, role: 'prop', position: [0, 0, -6] },
  { name: 'campfire', file: 'assets/campfire.glb', height: 0.8, color: 0xd97b36, role: 'prop', position: [3.5, 0, 2.5] },
  { name: 'dead-tree', file: 'assets/dead-tree.glb', height: 5, color: 0x4c4238, role: 'prop', position: [-7, 0, 4] },
];
