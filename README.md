# LAST ONE ALIVE 3D

Third-person arena survival in the browser (Three.js), by Tarik Junior.
Entry for the Meshy Z-Axis Awards — Gaming track (deadline Jan 24, 2027 23:59 UTC; target submit by Jan 17, 2027).

Survive escalating infected waves across a day/night cycle, scavenge supply
crates, hold the barricade, complete 3 missions. Stylized flat-color low-poly
look: AI-generated untextured meshes finished with custom materials, fog and
day/night lighting. Non-gory by design.

## Run

```bash
npm install
npm run dev     # local dev
npm run build   # static build in dist/
```

## Assets & workflow declaration

Key 3D assets (survivor, infected, supply crate, watchtower, wrecked vehicle,
barricade, campfire, dead tree) were generated with Meshy AI (free plan,
Meshy 6 Lite) via image-to-3D from AI-generated concept images
(`concept-images/`; the crate's concept came from Meshy's own image step),
decimated to game-ready
triangle budgets (`scripts/optimize-assets.mjs`), and finished with custom
flat-color materials and lighting in Three.js. Game design, code, enemy AI,
missions, UI and demo video are original work by Tarik Junior.
Meshy assets are used under CC BY 4.0 — credit: Meshy AI (meshy.ai).

Raw Meshy downloads live in `assets-raw/` (not committed); optimized meshes
ship in `public/assets/`.

## Milestones

- Dec 20, 2026: rules re-verified, free Meshy account, test-asset GLB gate
  passed, December hero asset set, Three.js scaffold.
- Dec 21–27: playable prototype — movement, camera, arena, enemy AI, day/night.
  DONE Dec 26: infected FSM (spawn/chase/attack/stunned), shove, health +
  damage feedback, crate scavenging, day/night waves scaling by day, HUD,
  game over + restart, touch joystick + SHOVE button, synth sound effects.
- Dec 28–Jan 3: missions 1–3, crafting-lite, HUD, sound.
- Jan 1–4: January credit reset — second asset set (boss/props).
- Jan 4–10: polish, cover art, 60–90s demo video, workflow declaration.
- By Jan 17: submit Gaming entry.
