import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HERO_ASSETS } from './assets.js';

// LAST ONE ALIVE 3D — scaffold (Dec 20, 2026)
// Third-person arena survival. Prototype milestone Dec 21-27: movement,
// camera, arena, one enemy type, day/night. Missions/crafting/HUD after.

const statusEl = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87a8c8);
scene.fog = new THREE.Fog(0x87a8c8, 30, 90);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 6, 10);

// --- Lighting: hemisphere + sun, driven by a day/night cycle ---
const hemi = new THREE.HemisphereLight(0xcfe5ff, 0x4a4234, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d9, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
scene.add(sun);
const campfireLight = new THREE.PointLight(0xff8c3a, 0, 12, 1.8);
campfireLight.position.set(3.5, 1.2, 2.5);
scene.add(campfireLight);

// --- Arena ground (procedural; hero assets are the Meshy meshes) ---
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(34, 48),
  new THREE.MeshStandardMaterial({ color: 0x5c6647, flatShading: true }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const fence = new THREE.Mesh(
  new THREE.TorusGeometry(34, 0.12, 6, 72),
  new THREE.MeshStandardMaterial({ color: 0x3d3428, flatShading: true }),
);
fence.rotation.x = Math.PI / 2;
fence.position.y = 1.1;
scene.add(fence);

// --- Load hero assets, normalize scale/grounding, apply flat materials ---
const loader = new GLTFLoader();
const loaded = {};
let settled = 0;

function normalize(object, targetHeight) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const scale = targetHeight / Math.max(size.y, 0.001);
  object.scale.setScalar(scale);
  const grounded = new THREE.Box3().setFromObject(object);
  const center = grounded.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= grounded.min.y;
  const wrapper = new THREE.Group();
  wrapper.add(object);
  return wrapper;
}

for (const asset of HERO_ASSETS) {
  loader.load(
    asset.file,
    (gltf) => {
      const material = new THREE.MeshStandardMaterial({
        color: asset.color, flatShading: true, roughness: 0.9, metalness: 0.05,
      });
      gltf.scene.traverse((node) => {
        if (node.isMesh) { node.material = material; node.castShadow = true; node.receiveShadow = true; }
      });
      const placed = normalize(gltf.scene, asset.height);
      if (asset.position) placed.position.set(...asset.position);
      if (asset.rotationY) placed.rotation.y = asset.rotationY;
      scene.add(placed);
      loaded[asset.name] = placed;
      if (asset.role === 'player') player.add(placed);
      report();
    },
    undefined,
    () => report(), // asset not generated yet — scaffold runs without it
  );
}
function report() {
  settled += 1;
  const names = Object.keys(loaded);
  statusEl.textContent = `Assets loaded: ${names.length}/${HERO_ASSETS.length}` +
    (names.length ? ` (${names.join(', ')})` : '') + ' · WASD to move';
}

// --- Player + third-person camera ---
const player = new THREE.Group();
scene.add(player);
const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const clock = new THREE.Clock();
const DAY_SECONDS = 120; // full day/night cycle
let cycle = 0.32; // start mid-morning
const daySky = new THREE.Color(0x87a8c8);
const nightSky = new THREE.Color(0x0b1026);
const duskSky = new THREE.Color(0xd98a5a);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Movement (camera-relative WASD, arena-clamped)
  const speed = keys.has('ShiftLeft') ? 7 : 4;
  const move = new THREE.Vector3(
    (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), 0,
    (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0),
  );
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(speed * dt);
    player.position.add(move);
    const r = Math.hypot(player.position.x, player.position.z);
    if (r > 32) player.position.multiplyScalar(32 / r);
    player.rotation.y = Math.atan2(move.x, move.z);
    player.position.y = Math.abs(Math.sin(t * 9)) * 0.06; // procedural bob (no rig on free meshes)
  } else {
    player.position.y = 0;
  }
  const camTarget = player.position.clone().add(new THREE.Vector3(0, 5.5, 9));
  camera.position.lerp(camTarget, 1 - Math.exp(-4 * dt));
  camera.lookAt(player.position.x, 1.4, player.position.z);

  // Day/night cycle: sun arc, sky blend, campfire glow at night
  cycle = (cycle + dt / DAY_SECONDS) % 1;
  const sunAngle = cycle * Math.PI * 2;
  const elevation = Math.sin(sunAngle);
  sun.position.set(Math.cos(sunAngle) * 40, Math.max(elevation, -0.2) * 40, 18);
  sun.intensity = THREE.MathUtils.clamp(elevation, 0, 1) * 2.2;
  hemi.intensity = 0.25 + THREE.MathUtils.clamp(elevation, 0, 1) * 0.65;
  const sky = elevation > 0.25 ? daySky : elevation > -0.05 ? duskSky : nightSky;
  scene.background.lerp(sky, 1 - Math.exp(-2 * dt));
  scene.fog.color.copy(scene.background);
  campfireLight.intensity = elevation < 0.1 ? 14 + Math.sin(t * 11) * 3 : 0;

  renderer.render(scene, camera);
}
animate();
