import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HERO_ASSETS } from './assets.js';

// LAST ONE ALIVE 3D — playable prototype (Dec 26, 2026; Dec 21-27 milestone)
// Third-person arena survival: scavenge supply crates by day, evade and shove
// back the infected by night. Stylized and non-gory by design (Meshy rules:
// no violent content) — the infected tag you, you shove them back, nobody
// bleeds. Missions/crafting/sound polish land in later milestones.

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
// Cap pixel ratio harder on small screens: low-end phone browsers stay smooth.
renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 820 ? 1.6 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87a8c8);
scene.fog = new THREE.Fog(0x87a8c8, 30, 92);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 220);
camera.position.set(0, 6, 10);

// ---------------------------------------------------------------- lighting
const hemi = new THREE.HemisphereLight(0xcfe5ff, 0x4a4234, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d9, 2.2);
sun.castShadow = true;
const shadowSize = innerWidth < 820 ? 1024 : 2048;
sun.shadow.mapSize.set(shadowSize, shadowSize);
sun.shadow.camera.left = -32; sun.shadow.camera.right = 32;
sun.shadow.camera.top = 32; sun.shadow.camera.bottom = -32;
scene.add(sun);
const campfireLight = new THREE.PointLight(0xff8c3a, 0, 13, 1.8);
campfireLight.position.set(3.5, 1.2, 2.5);
scene.add(campfireLight);

// ---------------------------------------------------------------- arena
const ARENA_R = 32;
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(34, 48),
  new THREE.MeshStandardMaterial({ color: 0x5c6647, flatShading: true }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Ground patches + fence posts: shared geometry/material, near-zero cost.
const patchGeo = new THREE.CircleGeometry(1, 9);
const patchMat = new THREE.MeshStandardMaterial({ color: 0x4e583c, flatShading: true });
for (let i = 0; i < 26; i++) {
  const p = new THREE.Mesh(patchGeo, patchMat);
  const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 28;
  p.position.set(Math.sin(a) * r, 0.01, Math.cos(a) * r);
  p.rotation.x = -Math.PI / 2;
  p.scale.setScalar(1.2 + Math.random() * 2.6);
  p.receiveShadow = true;
  scene.add(p);
}
const postGeo = new THREE.BoxGeometry(0.18, 1.5, 0.18);
const postMat = new THREE.MeshStandardMaterial({ color: 0x3d3428, flatShading: true });
for (let i = 0; i < 40; i++) {
  const a = (i / 40) * Math.PI * 2;
  const post = new THREE.Mesh(postGeo, postMat);
  post.position.set(Math.sin(a) * 33, 0.75, Math.cos(a) * 33);
  post.rotation.y = a;
  post.castShadow = true;
  scene.add(post);
}
const fenceRail = new THREE.Mesh(
  new THREE.TorusGeometry(33, 0.07, 5, 72),
  postMat,
);
fenceRail.rotation.x = Math.PI / 2;
fenceRail.position.y = 1.25;
scene.add(fenceRail);

// ---------------------------------------------------------------- assets
// Templates are cloned per spawn; clones share geometry + material.
const colliders = []; // {x, z, r}
const templates = {}; // role/name -> normalized wrapper (not in scene)
let playerMaterial = null;
let settled = 0;
const loadedNames = [];

function normalize(object, targetHeight) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  object.scale.setScalar(targetHeight / Math.max(size.y, 0.001));
  const grounded = new THREE.Box3().setFromObject(object);
  const center = grounded.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= grounded.min.y;
  const wrapper = new THREE.Group();
  wrapper.rotation.order = 'YXZ'; // yaw, then pitch/roll for tilt animations
  wrapper.add(object);
  return wrapper;
}

// Extra scattered clones of props so the arena reads as a place, not a stage.
const SCATTER = {
  'dead-tree': [[-16, -18, 0.7], [14, 10, 2.1], [20, -16, 4.0], [-22, 8, 1.2], [6, 20, 5.3]],
  barricade: [[-6, 12, 0.9], [12, 2, -0.7], [-14, -4, 1.8]],
  campfire: [],
};

function fallbackTemplate(asset) {
  // If a GLB ever fails, the game still plays with a flat-color stand-in.
  const geo = asset.role === 'crate'
    ? new THREE.BoxGeometry(0.9, 0.9, 0.9)
    : new THREE.CapsuleGeometry(0.38, 1.0, 3, 8);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: asset.color, flatShading: true, roughness: 0.9,
  }));
  mesh.position.y = asset.height / 2;
  mesh.castShadow = true;
  const wrapper = new THREE.Group();
  wrapper.rotation.order = 'YXZ';
  wrapper.add(mesh);
  return wrapper;
}

const player = new THREE.Group();
player.rotation.order = 'YXZ';
scene.add(player);

const loader = new GLTFLoader();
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
      loadedNames.push(asset.name);
      if (asset.role === 'player') {
        playerMaterial = material;
        player.add(placed);
      } else if (asset.role === 'enemy' || asset.role === 'crate') {
        templates[asset.role] = placed; // template only; clones enter the scene
      } else {
        placed.position.set(...asset.position);
        if (asset.rotationY) placed.rotation.y = asset.rotationY;
        scene.add(placed);
        if (asset.collider) colliders.push({ x: asset.position[0], z: asset.position[2], r: asset.collider });
        for (const [x, z, ry] of SCATTER[asset.name] || []) {
          const clone = placed.clone();
          clone.position.set(x, 0, z);
          clone.rotation.y = ry;
          scene.add(clone);
          if (asset.collider) colliders.push({ x, z, r: asset.collider });
        }
      }
      report();
    },
    undefined,
    () => {
      const placed = fallbackTemplate(asset);
      if (asset.role === 'player') player.add(placed);
      else if (asset.role === 'enemy' || asset.role === 'crate') templates[asset.role] = placed;
      else { placed.position.set(...asset.position); scene.add(placed); }
      report();
    },
  );
}
function report() {
  settled += 1;
  statusEl.textContent = `Assets loaded: ${loadedNames.length}/${HERO_ASSETS.length}` +
    (loadedNames.length ? ` (${loadedNames.join(', ')})` : '');
}

// ---------------------------------------------------------------- sound
// Tiny WebAudio synth — no audio files. Starts on first user gesture.
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ } }
  if (audioCtx?.state === 'suspended') audioCtx.resume();
}
function beep(freq, dur = 0.12, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
const sfx = {
  collect: () => { beep(660, 0.1, 'triangle', 0.09); beep(990, 0.14, 'triangle', 0.09, null, 0.07); },
  hit: () => beep(160, 0.18, 'sawtooth', 0.07, 70),
  shove: () => beep(320, 0.12, 'square', 0.05, 140),
  dawn: () => [523, 659, 784].forEach((f, i) => beep(f, 0.22, 'triangle', 0.06, null, i * 0.12)),
  dusk: () => [392, 330, 262].forEach((f, i) => beep(f, 0.26, 'triangle', 0.06, null, i * 0.14)),
  over: () => [440, 349, 262, 196].forEach((f, i) => beep(f, 0.34, 'triangle', 0.08, null, i * 0.2)),
};

// ---------------------------------------------------------------- game state
const DAY_SECONDS = 75; // full day/night cycle
const game = {
  state: 'playing', // 'playing' | 'gameover'
  day: 1,
  cycle: 0.16, // morning
  phase: 'day', // 'day' | 'dusk' | 'night'
  health: 100,
  supplies: 0,
  shoves: 0,
  survived: 0,
  lastDamageAt: -99,
  spawnTimer: 0.5,
  totalSpawned: 0,
  shoveCooldown: 0,
  shake: 0,
  hurtFlash: 0,
  overTimer: 0,
};
const infected = []; // {obj, state, stateT, cooldown, knock:Vector3, speedMul, phase}
const crates = []; // {obj, ring, phase}
const CRATE_TARGET = 5;

const keys = new Set();
const joy = { x: 0, y: 0, active: false };

function infectedTarget() {
  return game.phase === 'night'
    ? Math.min(4 + (game.day - 1) * 2, 14)
    : Math.min(2 + (game.day - 1), 6);
}
function infectedSpeed() {
  const base = Math.min(2.6 + (game.day - 1) * 0.22, 3.8);
  return base * (game.phase === 'night' ? 1.25 : game.phase === 'dusk' ? 1.12 : 1);
}
function infectedDamage() {
  return Math.min(8 + (game.day - 1), 14);
}

// ---------------------------------------------------------------- HUD
const healthBar = $('health-bar'), healthLabel = $('health-label');
const statDay = $('stat-day'), statSupplies = $('stat-supplies'), statInfected = $('stat-infected');
const bannerEl = $('banner'), toastEl = $('toast'), vignetteEl = $('vignette');
let bannerT = 0, toastT = 0;
const hudCache = {};

function setText(el, key, text) {
  if (hudCache[key] !== text) { hudCache[key] = text; el.textContent = text; }
}
function showBanner(main, sub = '') {
  $('banner-main').textContent = main;
  $('banner-sub').textContent = sub;
  bannerEl.style.opacity = '1';
  bannerT = 2.6;
}
function showToast(text) {
  toastEl.textContent = text;
  toastEl.style.opacity = '1';
  toastT = 1.6;
}
function updateHud() {
  const hp = Math.max(0, Math.round(game.health));
  healthBar.style.width = `${hp}%`;
  healthBar.style.background = hp > 50 ? '#7fb069' : hp > 25 ? '#e8b34b' : '#c0392b';
  setText(healthLabel, 'hp', `HEALTH ${hp}`);
  const icon = game.phase === 'day' ? '☀' : game.phase === 'dusk' ? '🌇' : '🌙';
  const phaseName = game.phase === 'day' ? 'DAY' : game.phase === 'dusk' ? 'DUSK' : 'NIGHT';
  setText(statDay, 'day', `${icon} ${phaseName} ${game.day}`);
  setText(statSupplies, 'sup', `📦 Supplies: ${game.supplies}`);
  setText(statInfected, 'inf', `Infected nearby: ${infected.length}`);
}

// ---------------------------------------------------------------- spawning
function spawnInfected() {
  if (!templates.enemy) return false;
  const obj = templates.enemy.clone();
  // Day 1's first three approach from the treeline ahead so the threat reads;
  // after that they come from anywhere on the arena edge.
  let angle, radius;
  if (game.day === 1 && game.totalSpawned < 3) {
    angle = Math.PI + (Math.random() - 0.5) * 1.4; // front arc (-z)
    radius = 19 + Math.random() * 4;
  } else {
    angle = Math.random() * Math.PI * 2;
    radius = 28 + Math.random() * 3;
  }
  obj.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  obj.scale.setScalar(0.01);
  scene.add(obj);
  infected.push({
    obj, state: 'spawning', stateT: 0, cooldown: 0,
    knock: new THREE.Vector3(), speedMul: 0.9 + Math.random() * 0.2,
    phase: Math.random() * Math.PI * 2,
  });
  game.totalSpawned += 1;
  return true;
}

const ringGeo = new THREE.RingGeometry(0.85, 1.08, 28);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xe8b34b, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false,
});
function spawnCrate(first = false) {
  if (!templates.crate) return false;
  const obj = templates.crate.clone();
  let x, z, tries = 0;
  do {
    const a = Math.random() * Math.PI * 2;
    const r = first ? 7 : 6 + Math.random() * 22;
    x = Math.sin(a) * r; z = Math.cos(a) * r;
    tries += 1;
  } while (tries < 12 && Math.hypot(x - player.position.x, z - player.position.z) < 5);
  obj.position.set(x, 0, z);
  obj.rotation.y = Math.random() * Math.PI;
  scene.add(obj);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.03, z);
  scene.add(ring);
  crates.push({ obj, ring, phase: Math.random() * Math.PI * 2 });
  return true;
}

// Shove shockwave ring (single reused mesh).
const shoveRing = new THREE.Mesh(
  new THREE.RingGeometry(0.9, 1.05, 36),
  new THREE.MeshBasicMaterial({ color: 0xf5f0e6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
);
shoveRing.rotation.x = -Math.PI / 2;
shoveRing.position.y = 0.05;
scene.add(shoveRing);
let shoveRingT = 1;

// ---------------------------------------------------------------- actions
function shove() {
  if (game.state !== 'playing' || game.shoveCooldown > 0) return;
  game.shoveCooldown = 0.9;
  shoveRingT = 0;
  shoveRing.position.set(player.position.x, 0.05, player.position.z);
  sfx.shove();
  let hitAny = false;
  for (const inf of infected) {
    const dx = inf.obj.position.x - player.position.x;
    const dz = inf.obj.position.z - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 2.4 && inf.state !== 'spawning') {
      const push = 9.5 * (1 - d / 3.2);
      inf.knock.set((dx / (d || 1)) * push, 0, (dz / (d || 1)) * push);
      inf.state = 'stunned';
      inf.stateT = 0;
      hitAny = true;
    }
  }
  if (hitAny) game.shoves += 1;
}

function damagePlayer(amount) {
  if (game.state !== 'playing') return;
  game.health -= amount;
  game.lastDamageAt = game.survived;
  game.hurtFlash = 1;
  game.shake = Math.min(game.shake + 0.35, 0.6);
  sfx.hit();
  if (game.health <= 0) {
    game.health = 0;
    game.state = 'gameover';
    game.overTimer = 0;
    sfx.over();
  }
  updateHud();
}

function collectCrate(crate) {
  scene.remove(crate.obj);
  scene.remove(crate.ring);
  crates.splice(crates.indexOf(crate), 1);
  game.supplies += 10;
  const healed = Math.min(6, 100 - game.health);
  game.health += healed;
  showToast(healed > 0.5 ? `📦 +10 supplies · +${Math.round(healed)} health` : '📦 +10 supplies');
  sfx.collect();
  updateHud();
  setTimeout(() => { if (game.state === 'playing') spawnCrate(); }, 1200);
}

function restart() {
  for (const inf of infected) scene.remove(inf.obj);
  infected.length = 0;
  for (const c of crates) { scene.remove(c.obj); scene.remove(c.ring); }
  crates.length = 0;
  Object.assign(game, {
    state: 'playing', day: 1, cycle: 0.16, phase: 'day', health: 100,
    supplies: 0, shoves: 0, survived: 0, lastDamageAt: -99,
    spawnTimer: 0.5, totalSpawned: 0, shoveCooldown: 0, shake: 0, hurtFlash: 0,
  });
  player.position.set(0, 0, 0);
  player.rotation.set(0, Math.PI, 0);
  $('gameover').style.display = 'none';
  for (let i = 0; i < CRATE_TARGET; i++) spawnCrate(i === 0);
  showBanner('DAY 1', 'Scavenge crates while it is light. Shove the infected back!');
  updateHud();
}

// ---------------------------------------------------------------- input
const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', (e) => {
  ensureAudio();
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) shove();
  if (e.code === 'KeyR' && game.state === 'gameover') restart();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
$('restart-btn').addEventListener('click', () => { ensureAudio(); restart(); });

// Virtual joystick: pointer events, so it also answers a mouse drag.
const joyEl = $('joystick'), knobEl = $('joystick-knob');
function joyMove(e) {
  const rect = joyEl.getBoundingClientRect();
  let dx = e.clientX - (rect.left + rect.width / 2);
  let dy = e.clientY - (rect.top + rect.height / 2);
  const max = rect.width / 2 - 8;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
  knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joy.x = dx / max;
  joy.y = dy / max;
}
joyEl.addEventListener('pointerdown', (e) => {
  ensureAudio();
  joy.active = true;
  joyEl.setPointerCapture(e.pointerId);
  joyMove(e);
});
joyEl.addEventListener('pointermove', (e) => { if (joy.active) joyMove(e); });
const joyEnd = () => {
  joy.active = false; joy.x = 0; joy.y = 0;
  knobEl.style.transform = 'translate(-50%,-50%)';
};
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);
$('shove-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); ensureAudio(); shove(); });

// ---------------------------------------------------------------- helpers
function pushOutOfColliders(pos, radius) {
  for (const c of colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d = Math.hypot(dx, dz);
    const min = c.r + radius;
    if (d > 0.001 && d < min) {
      pos.x = c.x + (dx / d) * min;
      pos.z = c.z + (dz / d) * min;
    }
  }
  const r = Math.hypot(pos.x, pos.z);
  if (r > ARENA_R) { pos.x *= ARENA_R / r; pos.z *= ARENA_R / r; }
}
function turnToward(obj, targetAngle, dt, rate = 10) {
  let diff = targetAngle - obj.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  obj.rotation.y += diff * (1 - Math.exp(-rate * dt));
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
const daySky = new THREE.Color(0x87a8c8);
const nightSky = new THREE.Color(0x0b1026);
const duskSky = new THREE.Color(0xd98a5a);
let debugT = 0;

player.rotation.y = Math.PI; // face the treeline (-z), where day 1 approaches from
showBanner('DAY 1', 'Scavenge crates while it is light. Shove the infected back!');
updateHud();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // --- day/night cycle drives phase, waves and lighting ---
  const prevCycle = game.cycle;
  game.cycle = (game.cycle + dt / DAY_SECONDS) % 1;
  const sunAngle = game.cycle * Math.PI * 2;
  const elevation = Math.sin(sunAngle);
  const phase = elevation > 0.18 ? 'day' : elevation > -0.05 ? 'dusk' : 'night';
  if (game.cycle < prevCycle && game.state === 'playing') { // wrapped past dawn
    game.day += 1;
    showBanner(`DAY ${game.day}`, 'You made it through the night. Scavenge while it is light.');
    sfx.dawn();
  } else if (phase === 'night' && game.phase !== 'night' && game.state === 'playing') {
    showBanner('🌙 NIGHT FALLS', `Day ${game.day} — more infected, and faster. Keep moving!`);
    sfx.dusk();
  }
  game.phase = phase;
  sun.position.set(Math.cos(sunAngle) * 40, Math.max(elevation, -0.2) * 40, 18);
  sun.intensity = THREE.MathUtils.clamp(elevation, 0, 1) * 2.2;
  hemi.intensity = 0.25 + THREE.MathUtils.clamp(elevation, 0, 1) * 0.65;
  const sky = phase === 'day' ? daySky : phase === 'dusk' ? duskSky : nightSky;
  scene.background.lerp(sky, 1 - Math.exp(-2 * dt));
  scene.fog.color.copy(scene.background);
  campfireLight.intensity = elevation < 0.1 ? 14 + Math.sin(t * 11) * 3 : 0;

  if (game.state === 'playing') {
    game.survived += dt;
    game.shoveCooldown = Math.max(0, game.shoveCooldown - dt);

    // --- player movement (keyboard + joystick, arena + prop collision) ---
    const input = new THREE.Vector3(
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x,
      0,
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + joy.y,
    );
    const inputMag = Math.min(input.length(), 1);
    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight') || inputMag > 0.92;
    if (inputMag > 0.08) {
      const speed = (sprinting ? 7.2 : 4.4) * inputMag;
      input.normalize().multiplyScalar(speed * dt);
      player.position.add(input);
      pushOutOfColliders(player.position, 0.45);
      turnToward(player, Math.atan2(input.x, input.z), dt, 12);
      player.position.y = Math.abs(Math.sin(t * (sprinting ? 12 : 9))) * 0.07;
      player.rotation.x = sprinting ? 0.12 : 0.05;
    } else {
      player.position.y = 0;
      player.rotation.x *= Math.exp(-8 * dt);
    }

    // --- slow regen once you have shaken them off ---
    if (game.survived - game.lastDamageAt > 6 && game.health < 100) {
      game.health = Math.min(100, game.health + 1.2 * dt);
    }

    // --- spawning: waves scale with day, surge at night ---
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      if (infected.length < infectedTarget() && spawnInfected()) {
        game.spawnTimer = game.phase === 'night' ? 1.1 : 2.4;
      } else {
        game.spawnTimer = 0.6;
      }
    }
    if (crates.length < CRATE_TARGET && templates.crate) spawnCrate(crates.length === 0);
  }

  // --- infected FSM: spawning -> chase -> attack (cooldown) / stunned ---
  const speedNow = infectedSpeed();
  for (const inf of infected) {
    const pos = inf.obj.position;
    inf.stateT += dt;
    inf.cooldown = Math.max(0, inf.cooldown - dt);

    // knockback always applies and decays
    if (inf.knock.lengthSq() > 0.01) {
      pos.addScaledVector(inf.knock, dt);
      inf.knock.multiplyScalar(Math.exp(-4.5 * dt));
      pushOutOfColliders(pos, 0.45);
    }

    const dx = player.position.x - pos.x;
    const dz = player.position.z - pos.z;
    const dist = Math.hypot(dx, dz);

    if (inf.state === 'spawning') {
      const s = Math.min(inf.stateT / 0.55, 1);
      inf.obj.scale.setScalar(0.01 + 0.99 * s);
      if (s >= 1) { inf.state = 'chase'; inf.stateT = 0; }
    } else if (inf.state === 'stunned') {
      // Knocked flat, then scrambles back up. No gore, just slapstick.
      const k = Math.min(inf.stateT / 0.25, 1);
      const recover = inf.stateT > 1.1 ? Math.min((inf.stateT - 1.1) / 0.4, 1) : 0;
      inf.obj.rotation.x = -1.25 * k * (1 - recover);
      if (inf.stateT >= 1.5) { inf.state = 'chase'; inf.stateT = 0; inf.obj.rotation.x = 0; }
    } else if (game.state === 'playing' && inf.state === 'chase') {
      turnToward(inf.obj, Math.atan2(dx, dz), dt, 6);
      inf.obj.rotation.z = Math.sin(t * 7 + inf.phase) * 0.07; // shamble wobble
      inf.obj.rotation.x = 0.14; // hunched lean
      if (dist > 1.25) {
        pos.x += (dx / dist) * speedNow * inf.speedMul * dt;
        pos.z += (dz / dist) * speedNow * inf.speedMul * dt;
        pos.y = Math.abs(Math.sin(t * 8 + inf.phase)) * 0.05;
        pushOutOfColliders(pos, 0.45);
      } else if (inf.cooldown <= 0) {
        inf.state = 'attack';
        inf.stateT = 0;
        inf.cooldown = 1.0;
        damagePlayer(infectedDamage()); // a tag, not a wound
      }
    } else if (inf.state === 'attack') {
      // Lunge in, then recover.
      const lunge = inf.stateT < 0.16 ? 3.2 : -1.4;
      if (dist > 0.6) {
        pos.x += (dx / dist) * lunge * dt;
        pos.z += (dz / dist) * lunge * dt;
      }
      inf.obj.rotation.x = 0.14 + Math.sin(Math.min(inf.stateT / 0.38, 1) * Math.PI) * 0.35;
      if (inf.stateT >= 0.38) { inf.state = 'chase'; inf.stateT = 0; }
    } else {
      inf.obj.rotation.z = Math.sin(t * 2 + inf.phase) * 0.04; // idle after game over
      pos.y = 0;
    }
  }
  // Separation so they mob you as a crowd, not a single stacked mesh.
  for (let i = 0; i < infected.length; i++) {
    for (let j = i + 1; j < infected.length; j++) {
      const a = infected[i].obj.position, b = infected[j].obj.position;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.95) {
        const push = ((0.95 - d) / d) * 0.5;
        a.x -= dx * push; a.z -= dz * push;
        b.x += dx * push; b.z += dz * push;
      }
    }
  }

  // --- crates: bob, spin, collect on walk-over ---
  ringMat.opacity = 0.55 + Math.sin(t * 3.5) * 0.25;
  for (const crate of [...crates]) {
    crate.obj.position.y = 0.07 + Math.sin(t * 2.2 + crate.phase) * 0.07;
    crate.obj.rotation.y += dt * 0.7;
    const d = Math.hypot(crate.obj.position.x - player.position.x, crate.obj.position.z - player.position.z);
    if (game.state === 'playing' && d < 1.5) collectCrate(crate);
  }

  // --- feedback: hurt vignette, player flash, shove ring, camera shake ---
  game.hurtFlash = Math.max(0, game.hurtFlash - dt * 2.2);
  vignetteEl.style.opacity = String(game.hurtFlash * 0.9);
  if (playerMaterial) {
    playerMaterial.emissive.setRGB(game.hurtFlash * 0.55, game.hurtFlash * 0.08, game.hurtFlash * 0.05);
  }
  if (shoveRingT < 1) {
    shoveRingT = Math.min(shoveRingT + dt * 3.2, 1);
    shoveRing.scale.setScalar(0.4 + shoveRingT * 2.1);
    shoveRing.material.opacity = (1 - shoveRingT) * 0.8;
  }
  game.shake = Math.max(0, game.shake - dt * 1.6);
  const shakeX = (Math.random() - 0.5) * game.shake * 0.35;
  const shakeY = (Math.random() - 0.5) * game.shake * 0.25;

  // --- game over: fall, then show stats ---
  if (game.state === 'gameover') {
    game.overTimer += dt;
    player.rotation.x = Math.max(player.rotation.x - dt * 2.4, -Math.PI / 2);
    if (game.overTimer > 0.85 && $('gameover').style.display !== 'flex') {
      const score = game.supplies * 10 + Math.floor(game.survived) * 2 + game.shoves * 5;
      $('gameover-stats').innerHTML =
        `You survived <b>${game.day} day${game.day > 1 ? 's' : ''}</b> (${Math.floor(game.survived)}s)<br>` +
        `📦 Supplies scavenged: <b>${game.supplies}</b> · Shoves: <b>${game.shoves}</b><br>` +
        `Score: <b>${score}</b>`;
      $('gameover').style.display = 'flex';
    }
  }

  // --- camera follow ---
  const camTarget = new THREE.Vector3(player.position.x + shakeX, 5.5 + shakeY, player.position.z + 9);
  camera.position.lerp(camTarget, 1 - Math.exp(-4 * dt));
  camera.lookAt(player.position.x, 1.4, player.position.z);

  // --- banner/toast fade + HUD ---
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) bannerEl.style.opacity = '0'; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.style.opacity = '0'; }
  updateHud();

  if (params.has('debug')) {
    debugT -= dt;
    if (debugT <= 0) {
      debugT = 0.25;
      const nearest = infected.length
        ? Math.min(...infected.map((i) => Math.hypot(i.obj.position.x - player.position.x, i.obj.position.z - player.position.z)))
        : null;
      const el = $('debug');
      el.style.display = 'block';
      el.textContent = JSON.stringify({
        state: game.state, day: game.day, phase: game.phase,
        health: Math.round(game.health), supplies: game.supplies, shoves: game.shoves,
        infected: infected.length, crates: crates.length,
        nearest: nearest === null ? null : +nearest.toFixed(2),
        survived: +game.survived.toFixed(1), assets: `${loadedNames.length}/${HERO_ASSETS.length}`,
      });
    }
  }

  renderer.render(scene, camera);
}
animate();
