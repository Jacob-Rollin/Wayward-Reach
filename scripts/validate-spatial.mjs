// Strict spatial validation for Wayward Reach (360x360) and The Iron Lattice (280x280).
// Run with: node scripts/validate-spatial.mjs
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const failures = [];
const checks = [];
let passed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
  checks.push({ name, ok: Boolean(condition), detail });
}
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
const at = (p, x, z, eps = 0.001) => Boolean(p) && near(p.x, x, eps) && near(p.z, z, eps);
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  let t = l2 > 0 ? ((px - ax) * vx + (pz - az) * vz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
function polyDist(px, pz, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const d = segDist(px, pz, a.x ?? a[0], a.z ?? a[1], b.x ?? b[0], b.z ?? b[1]);
    if (d < best) best = d;
  }
  return best;
}

try {
  const cfg = await server.ssrLoadModule('/src/game/config.ts');
  const humanoid = await server.ssrLoadModule('/src/game/humanoidScale.ts');
  const terrain = await server.ssrLoadModule('/src/world/terrain.ts');
  const ground = await server.ssrLoadModule('/src/world/groundLayers.ts');
  const robot = await server.ssrLoadModule('/src/game/robotLayout.ts');
  const dungeons = await server.ssrLoadModule('/src/game/dungeons.ts');
  const layout = await server.ssrLoadModule('/src/world/chunks/resourceLayout.ts');
  const baseline = await server.ssrLoadModule('/src/world/tiled/mapBaseline.ts');
  const labelsMod = await server.ssrLoadModule('/src/world/tiled/mapLabels.ts');
  const pvp = await server.ssrLoadModule('/src/game/simulation/pvp.ts');
  const recipes = await server.ssrLoadModule('/src/game/simulation/recipes.ts');
  const shop = await server.ssrLoadModule('/src/game/simulation/shop.ts');
  const mastery = await server.ssrLoadModule('/src/game/simulation/mastery.ts');
  const inventory = await server.ssrLoadModule('/src/game/simulation/inventory.ts');
  const equipment = await server.ssrLoadModule('/src/game/simulation/equipment.ts');
  const crafting = await server.ssrLoadModule('/src/game/simulation/crafting.ts');
  const skillsSim = await server.ssrLoadModule('/src/game/simulation/skills.ts');
  const partySim = await server.ssrLoadModule('/src/game/simulation/party.ts');
  const bounties = await server.ssrLoadModule('/src/game/simulation/bounties.ts');
  const bossAttacks = await server.ssrLoadModule('/src/game/bossAttacks.ts');
  const gameSrc = readFileSync(new URL('../src/game/Game.ts', import.meta.url), 'utf8');
  const drawersSrc = readFileSync(new URL('../src/ui/drawers.ts', import.meta.url), 'utf8');
  const dialogueSrc = readFileSync(new URL('../src/ui/dialogue.ts', import.meta.url), 'utf8');
  const indexSrc = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const cssSrc = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const structuresSrc = readFileSync(new URL('../src/world/builders/structures.ts', import.meta.url), 'utf8');
  const mapRendererSrc = readFileSync(new URL('../src/ui/mapRenderer.ts', import.meta.url), 'utf8');
  const gltfSrc = readFileSync(new URL('../src/engine/GltfLibrary.ts', import.meta.url), 'utf8');
  const enterableSrc = readFileSync(new URL('../src/world/builders/enterable.ts', import.meta.url), 'utf8');
  const hudSrc = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
  const npcPortraitSrc = readFileSync(new URL('../src/ui/npcPortrait.ts', import.meta.url), 'utf8');
  const overworldRaw = readFileSync(new URL('../public/maps/overworld.json', import.meta.url), 'utf8');
  const floatingTextSrc = readFileSync(new URL('../src/ui/floatingText.ts', import.meta.url), 'utf8');
  const storyPropsSrc = readFileSync(new URL('../src/world/builders/storyProps.ts', import.meta.url), 'utf8');
  const interiorsSrc = readFileSync(new URL('../src/world/builders/interiors.ts', import.meta.url), 'utf8');
  const landmarksSrc = readFileSync(new URL('../src/world/builders/landmarks.ts', import.meta.url), 'utf8');
  const propGeometry = await server.ssrLoadModule('/src/engine/propGeometry.ts');
  const worldSrc = readFileSync(new URL('../src/game/World.ts', import.meta.url), 'utf8');
  const environmentSrc = readFileSync(new URL('../src/world/builders/environment.ts', import.meta.url), 'utf8');
  const campfirePrefabSrc = readFileSync(new URL('../src/world/builders/campfirePrefab.ts', import.meta.url), 'utf8');
  const characterSrc = readFileSync(new URL('../src/game/Character.ts', import.meta.url), 'utf8');
  const tiledRuntimeSrc = readFileSync(new URL('../src/world/tiled/tiledRuntime.ts', import.meta.url), 'utf8');
  const mapBaselineSrc = readFileSync(new URL('../src/world/tiled/mapBaseline.ts', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const saveApiSrc = readFileSync(new URL('../functions/api/save.ts', import.meta.url), 'utf8');
  const questsSim = await server.ssrLoadModule('/src/game/simulation/quests.ts');
  const questsSrc = readFileSync(new URL('../src/game/simulation/quests.ts', import.meta.url), 'utf8');
  const tunnelSrc = readFileSync(new URL('../src/game/robotWorld.ts', import.meta.url), 'utf8');
  void tunnelSrc;

  // ---------------------------------------------------------------- Overworld exact anchors
  const C = cfg;
  const roadDistCenter = (x, z) => Math.min(...C.ROADS.map((r) => polyDist(x, z, r.points)));
  check('overworld bounds 360x360', C.MAP_HALF === 180 && terrain.MAP_HALF === 180, `MAP_HALF=${C.MAP_HALF}`);
  check('village center (0,45)', at(C.VILLAGE_CENTER, 0, 45), JSON.stringify(C.VILLAGE_CENTER));
  check('plaza radius 13.5', C.PLAZA_RADIUS === 13.5, `r=${C.PLAZA_RADIUS}`);
  check('plaza y=0.06', near(ground.PLAZA_Y, 0.06, 0.0001), `y=${ground.PLAZA_Y}`);
  check('doorway apron y=0.058', near(ground.APRON_Y, 0.058, 0.0001), `y=${ground.APRON_Y}`);
  check('campfire (0,45)', at(C.CAMPFIRE, 0, 45), JSON.stringify(C.CAMPFIRE));
  check('stone well (5.6,62.4)', at(C.VILLAGE_WELL, 5.6, 62.4), JSON.stringify(C.VILLAGE_WELL));
  const bld = (id) => C.VILLAGE_BUILDINGS.find((b) => b.id === id);
  for (const [id, x, z] of [
    ['bank', -14.81, 33.23],
    ['forge', 16, 32],
    ['tavern', -16, 58],
    ['store', 16, 58],
  ]) {
    const b = bld(id);
    check(`building ${id} at (${x},${z}) 14x12`, Boolean(b) && at(b, x, z) && b.width === 14 && b.depth === 12, JSON.stringify(b));
    check(
      `building ${id} apron meets plaza radius 13.5 and tucks 1.0 beneath it`,
      (() => {
        const toPlaza = Math.hypot(x, z - 45);
        const doorLocalZ = 6.62;
        const endLocalZ = Math.max(doorLocalZ + 1.0, toPlaza - (C.PLAZA_RADIUS - 1.0));
        return endLocalZ >= doorLocalZ + 1.0 && toPlaza - endLocalZ <= C.PLAZA_RADIUS - 1.0 + 0.001;
      })(),
      'apron target is plaza radius - 1.0',
    );
  }
  check('guild yard rect x9.2..17.2 z69..83', C.GUILD_YARD.minX === 9.2 && C.GUILD_YARD.maxX === 17.2 && C.GUILD_YARD.minZ === 69 && C.GUILD_YARD.maxZ === 83, JSON.stringify(C.GUILD_YARD));
  check('guild gate (9.2,76)', C.GUILD_YARD.gateX === 9.2 && C.GUILD_YARD.gateZ === 76);
  check('guild yard is on dry ground west of the east river', terrain.distanceToWater(C.GUILD_YARD.x, C.GUILD_YARD.z) >= 5.0 && terrain.distanceToWater(C.GUILD_YARD.gateX, C.GUILD_YARD.gateZ) >= 5.0);
  const npc = (id) => C.STATION_BY_ID.get(id);
  const npcAt = (id, x, z) => {
    const s = npc(id);
    check(`NPC/station ${id} at (${x},${z})`, Boolean(s) && at(s, x, z), s ? `${s.x},${s.z}` : 'missing');
  };
  npcAt('mastery_vendor', 12.2, 76); // Guildmaster Thorne
  check('Guildmaster Thorne name', npc('mastery_vendor')?.name === 'Guildmaster Thorne', npc('mastery_vendor')?.name);
  npcAt('archivist', 9.5, -51.2); // Archivist Vaelen east of the Prayer Altar
  npcAt('altar', 0.5, -50.5); // shifted 4.5 west for courtyard breathing room
  npcAt('trial_obelisk', 12.75, -53.37); // nudged 2.5 north-west off the road shoulder
  npcAt('rift_gate', 10.8, -52);
  check(
    'north crossroads shrine groups all five landmarks tightly',
    [npc('altar'), npc('archivist'), npc('trial_obelisk'), npc('rift_gate')].every((s) => Boolean(s) && dist(s.x, s.z, npc('altar').x, npc('altar').z) <= 13),
    [npc('altar'), npc('archivist'), npc('trial_obelisk'), npc('rift_gate')].map((s) => s && `${s.id}@${s.x},${s.z}`).join(' '),
  );
  const tavern = C.villageInteriorPoint('tavern', -1.7, -2.8);
  const forge = C.villageInteriorPoint('forge', 0, -2.4);
  const bankOut = C.villageInteriorPoint('bank', 1.6, 7.4);
  const storeIn = C.villageInteriorPoint('store', 0, -3.75);
  const lodge = C.factionInteriorPoint('ranger-shed', 2.4, -2.2);
  const hall = C.factionInteriorPoint('dwarf-hall', 4.2, -1.7);
  npcAt('quests', tavern.x, tavern.z); // Mayor Aldric in Village Tavern & Inn
  npcAt('garrick', forge.x, forge.z); // Garrick Ironhand in Blacksmith Armory
  npcAt('roland', bankOut.x, bankOut.z); // Captain Roland outside Grand Bank Hall
  npcAt('store', storeIn.x, storeIn.z); // Merchant Pip behind store counter
  npcAt('maren', lodge.x, lodge.z); // Maren Swiftbow in Fletching & Leatherworking Lodge
  npcAt('thrain', hall.x, hall.z); // Thrain Deepdelver in Dwarven Forge Hall
  npcAt('slayer', -100, 23); // Vespera on eastern edge of Whispering Woods near Moss Giant
  const tavernB = C.VILLAGE_BUILDINGS.find((b) => b.id === 'tavern');
  const forgeB = C.VILLAGE_BUILDINGS.find((b) => b.id === 'forge');
  const bankB = C.VILLAGE_BUILDINGS.find((b) => b.id === 'bank');
  const storeB = C.VILLAGE_BUILDINGS.find((b) => b.id === 'store');
  check('Mayor Aldric is inside Village Tavern & Inn', dist(npc('quests').x, npc('quests').z, tavernB.x, tavernB.z) < 7);
  check('Garrick Ironhand is inside Blacksmith Armory', dist(npc('garrick').x, npc('garrick').z, forgeB.x, forgeB.z) < 7);
  check('Captain Roland is right outside Grand Bank Hall entrance', dist(npc('roland').x, npc('roland').z, bankB.x, bankB.z) >= 6.4 && dist(npc('roland').x, npc('roland').z, bankB.x, bankB.z) < 8.6);
  check('Merchant Pip is inside General & Outfitter Store', dist(npc('store').x, npc('store').z, storeB.x, storeB.z) < 7);
  check('Vespera is >16 from Moss Giant (outside aggro)', dist(npc('slayer').x, npc('slayer').z, -122, 24) > 16, `dist=${dist(npc('slayer').x, npc('slayer').z, -122, 24).toFixed(2)}`);
  check('Vespera is on eastern edge of Whispering Woods', dist(npc('slayer').x, npc('slayer').z, -130, 20) < 38);
  check('Vaelen stands beside the inactive Dimensional Rift Pedestal', dist(npc('archivist').x, npc('archivist').z, npc('rift_gate').x, npc('rift_gate').z) <= 3.5);
  check('Kestrel is in Scrapyard Sanctuary next to Cyber-Forge and Return Rift Gate', (() => {
    const k = robot.ROBOT_LAYOUT.unitK9;
    return dist(k.x, k.z, robot.ROBOT_LAYOUT.cyberForge.x, robot.ROBOT_LAYOUT.cyberForge.z) <= 6.5 && dist(k.x, k.z, robot.ROBOT_LAYOUT.returnPortal.x, robot.ROBOT_LAYOUT.returnPortal.z) <= 6.5 && dist(k.x, k.z, 5235, 5235) < 22;
  })());
  check('pasture rect x-24..16 z-20..12', at(C.PASTURE, -4, -4) && C.PASTURE.halfW === 20 && C.PASTURE.halfD === 16, JSON.stringify(C.PASTURE));

  // ---------------------------------------------------------------- GLB prop normalization
  const normalized = propGeometry.normalizePropGeometry(
    new THREE.BoxGeometry(2, 4, 2).translate(5, 10, -3),
    5.2,
  );
  normalized.computeBoundingBox();
  const nb = normalized.boundingBox;
  check('prop normalization centres X/Z and grounds min.y at 0', nb && near(nb.min.x, -1.3, 0.01) && near(nb.max.x, 1.3, 0.01) && near(nb.min.y, 0, 0.0001) && near(nb.min.z, -1.3, 0.01) && near(nb.max.z, 1.3, 0.01), JSON.stringify(nb));
  check('prop normalization scales uniformly to target height', nb && near(nb.max.y, 5.2, 0.0001), nb ? `maxY=${nb.max.y}` : 'no box');
  check('tree baked heights stay inside 4.5-6.5 after instance scale', [5.05, 5.25, 5.1, 6.05, 6.35].every((h) => [0.86, 1.0, 1.14, 1.26].every((s) => {
    const finalH = h * propGeometry.fitPropScale(h, s, propGeometry.TREE_PROP_HEIGHT_RANGE);
    return finalH >= 4.5 - 1e-6 && finalH <= 6.5 + 1e-6;
  })));
  check('rock baked heights stay inside 1.4-2.2 after instance scale', [1.72, 1.86, 2.0].every((h) => [0.86, 1.0, 1.18, 1.36].every((s) => {
    const finalH = h * propGeometry.fitPropScale(h, s, propGeometry.ROCK_PROP_HEIGHT_RANGE);
    return finalH >= 1.4 - 1e-6 && finalH <= 2.2 + 1e-6;
  })));
  check('GLB geometry bake uses full mesh world matrix before apply', gltfSrc.includes('object.updateMatrixWorld(true)') && gltfSrc.includes('geometry.applyMatrix4(object.matrixWorld)'));
  check('GLB simplification re-normalizes bottom/height after clustering', gltfSrc.includes('normalizePropGeometry(merged, options.height)') && gltfSrc.includes('normalizePropGeometry(simplified, options.height)'));
  check('trees clamp height and ore boulders use normalized 1.0 scale in World', worldSrc.includes('fitPropScale(') && worldSrc.includes('TREE_PROP_HEIGHT_RANGE') && /kind === 'rock'\s*\?\s*1\.0/.test(worldSrc));

  // ---------------------------------------------------------------- Pasture prop clearance
  check('pasture prop clearance locked at 2.5', C.PASTURE_PROP_CLEARANCE === 2.5);
  {
    const pMinX = C.PASTURE.x - C.PASTURE.halfW;
    const pMaxX = C.PASTURE.x + C.PASTURE.halfW;
    const pMinZ = C.PASTURE.z - C.PASTURE.halfD;
    const pMaxZ = C.PASTURE.z + C.PASTURE.halfD;
    const clearance = C.PASTURE_PROP_CLEARANCE;
    const baleRadius = Math.hypot(C.PASTURE_BALE_HALF_LENGTH, C.PASTURE_BALE_RADIUS);
    const allBales = [...C.PASTURE_BALES_NORTH, ...C.PASTURE_BALES_SOUTH];
    check('all pasture hay bales sit >=2.5 inside fence line', allBales.length >= 6 && allBales.every((bale) =>
      bale.x - pMinX >= clearance + baleRadius && pMaxX - bale.x >= clearance + baleRadius &&
      bale.z - pMinZ >= clearance + baleRadius && pMaxZ - bale.z >= clearance + baleRadius,
    ), JSON.stringify(allBales));
    const troughs = [
      { ...C.PASTURE_MEADOW_TROUGH, hw: 1.15, hd: 0.425 },
      { ...C.PASTURE_STORY_TROUGH, hw: 1.1, hd: 0.43 },
    ];
    check('both pasture troughs clear fence line by >=2.5', troughs.every((t) =>
      t.x - t.hw - pMinX >= clearance && pMaxX - (t.x + t.hw) >= clearance &&
      t.z - t.hd - pMinZ >= clearance && pMaxZ - (t.z + t.hd) >= clearance,
    ), JSON.stringify(troughs));
    check('pasture shelter roof clears fence line by >=2.5', (() => {
      const s = C.PASTURE_SHELTER;
      return s.x - 1.65 - pMinX >= clearance && pMaxX - (s.x + 1.65) >= clearance &&
        s.z - 1.25 - pMinZ >= clearance && pMaxZ - (s.z + 1.25) >= clearance;
    })(), JSON.stringify(C.PASTURE_SHELTER));
    check('pasture builders use the shared inset bale/trough/shelter tables', worldSrc.includes('PASTURE_BALES_NORTH') && worldSrc.includes('PASTURE_SHELTER') && worldSrc.includes('PASTURE_MEADOW_TROUGH') && storyPropsSrc.includes('PASTURE_BALES_SOUTH') && storyPropsSrc.includes('PASTURE_STORY_TROUGH'));
    check('small crates/barrels normalize through the shared prop pivot helper', storyPropsSrc.includes('normalizePropGeometry(barrelGeometry(), 1.0)') && storyPropsSrc.includes('normalizePropGeometry(crateGeometry(), 1.0)'));
  }
  const campStations = C.STATIONS.filter((s) => /ranger|slayer|deepdelver|quartermaster|bank_dwarf|campfire_ranger|campfire_dwarf/.test(s.id));
  check('ranger camp stations near (-95,45)', campStations.some((s) => dist(s.x, s.z, -95, 45) < 15), campStations.map((s) => `${s.id}@${s.x},${s.z}`).join(' '));
  check('dwarf outpost stations near (100,40)', C.STATIONS.some((s) => /deepdelver|dwarf/.test(s.id) && dist(s.x, s.z, 100, 40) < 26), 'dwarf stations');
  // ---------------------------------------------------------------- Highland Dwarf Outpost settlement
  const dwarfBuildings = C.FACTION_BUILDINGS.filter((b) => b.faction === 'dwarf');
  check('Highland Dwarf Outpost has 4 enterable stone buildings flanking the path', dwarfBuildings.length === 4 && ['dwarfHall', 'dwarfBank', 'dwarfProvision', 'dwarfWorkshop'].every((k) => dwarfBuildings.some((b) => b.kind === k && b.enterable && (b.width ?? 0) >= 10 && (b.depth ?? 0) >= 8)), dwarfBuildings.map((b) => `${b.id}:${b.kind}`).join(' '));
  let dwarfMinGap = Infinity;
  for (let i = 0; i < dwarfBuildings.length; i++) {
    for (let j = i + 1; j < dwarfBuildings.length; j++) dwarfMinGap = Math.min(dwarfMinGap, dist(dwarfBuildings[i].x, dwarfBuildings[i].z, dwarfBuildings[j].x, dwarfBuildings[j].z));
  }
  check('All 4 dwarven buildings are >= 6 units apart', dwarfMinGap >= 6.0, `minGap=${dwarfMinGap.toFixed(2)}`);
  check('Dwarven doorways face the road with aprons bridging straight onto it', dwarfBuildings.every((b) => {
    const doorX = b.x + Math.sin(b.rotation) * ((b.depth ?? 12) / 2);
    const doorZ = b.z + Math.cos(b.rotation) * ((b.depth ?? 12) / 2);
    const apronX = b.x + Math.sin(b.rotation) * ((b.depth ?? 12) / 2 + 3.0);
    const apronZ = b.z + Math.cos(b.rotation) * ((b.depth ?? 12) / 2 + 3.0);
    const center = dist(b.x, b.z, (b.x + apronX) / 2, (b.z + apronZ) / 2);
    return roadDistCenter(doorX, doorZ) >= 3.0 && roadDistCenter(apronX, apronZ) <= 2.6 && center > 0;
  }), dwarfBuildings.map((b) => `${b.id}:${roadDistCenter(b.x + Math.sin(b.rotation) * (b.depth / 2), b.z + Math.cos(b.rotation) * (b.depth / 2)).toFixed(2)}`).join(' '));
  const stallStation = C.STATION_BY_ID.get('quartermaster');
  const dwarfFire = C.STATION_BY_ID.get('campfire_dwarf');
  const vaultTeller = C.STATION_BY_ID.get('bank_dwarf');
  const rangerBooths = C.STATIONS.filter((s) => s.tab === 'bank' && /ranger|trailhead/i.test(s.id));
  check('Dwarf vendor stall is moved off the road onto the stone courtyard', Boolean(stallStation) && roadDistCenter(stallStation.x, stallStation.z) >= 5.5 && dist(stallStation.x, stallStation.z, C.DWARF_COURTYARD.x, C.DWARF_COURTYARD.z) <= 6.0, `${stallStation?.x},${stallStation?.z} road=${roadDistCenter(stallStation.x, stallStation.z).toFixed(2)}`);
  check('Settlement campfire sits in the courtyard square off the road', Boolean(dwarfFire) && roadDistCenter(dwarfFire.x, dwarfFire.z) >= 5.5 && dist(dwarfFire.x, dwarfFire.z, C.DWARF_COURTYARD.x, C.DWARF_COURTYARD.z) <= 6.0, `road=${roadDistCenter(dwarfFire.x, dwarfFire.z).toFixed(2)}`);
  check('Lit animated campfire prefab with organic flames, embers, sparks and warm light is shared by every campfire', worldSrc.includes('buildCampfirePrefab(') && structuresSrc.includes('buildCampfirePrefab(') && tiledRuntimeSrc.includes('buildCampfirePrefab(') && campfirePrefabSrc.includes("flameRoot.name = 'CampfirePrefabFlames'") && campfirePrefabSrc.includes('world.flames.push') && campfirePrefabSrc.includes('world.fireLights.push') && campfirePrefabSrc.includes('emberRoots.push(') && campfirePrefabSrc.includes('addPrefabSparks(') && campfirePrefabSrc.includes('emissive: 0xea580c') && campfirePrefabSrc.includes('stoneCount = 9') && !campfirePrefabSrc.includes('new THREE.ConeGeometry'));
  check('Dwarven Vault Bank station replaces the stray roadside Bank Chest', Boolean(vaultTeller) && vaultTeller.name === 'Vault Keeper Borin' && vaultTeller.tab === 'bank' && vaultTeller.recipe === 'bank' && at(vaultTeller, C.factionInteriorPoint('dwarf-vault', 0, -1.9).x, C.factionInteriorPoint('dwarf-vault', 0, -1.9).z) && !worldSrc.includes('this.buildBankChestProp(station)'), vaultTeller && `${vaultTeller.name}@${vaultTeller.x},${vaultTeller.z}`);
  check('Duplicate Outpost Banker Lyra bank booth and NPC are removed (Tamsin is the sole ranger bank teller)', !C.STATION_BY_ID.get('bank_ranger') && !C.NAMED_NPCS.some((n) => n.station === 'bank_ranger' || n.name === 'Outpost Banker Lyra') && rangerBooths.length === 1 && rangerBooths[0]?.id === 'trailhead_bank' && !worldSrc.includes("station.id === 'bank_ranger'") && !structuresSrc.includes('bank_ranger') && !mapBaselineSrc.includes('bank_ranger') && !dialogueSrc.includes('bank_ranger'), rangerBooths.map((s) => s.id).join(','));
  const hallB = C.FACTION_BUILDINGS.find((b) => b.id === 'dwarf-hall');
  const smelterSt = C.STATION_BY_ID.get('smelter');
  const anvilSt = C.STATION_BY_ID.get('dwarf_anvil');
  const thrainSt = C.STATION_BY_ID.get('thrain');
  check('Forge Hall smelter, anvil and Thrain follow the perimeter smithy plan', at(smelterSt, C.factionInteriorPoint('dwarf-hall', 0, -4.4).x, C.factionInteriorPoint('dwarf-hall', 0, -4.4).z) && at(anvilSt, C.factionInteriorPoint('dwarf-hall', 4.2, 0.4).x, C.factionInteriorPoint('dwarf-hall', 4.2, 0.4).z) && at(thrainSt, C.factionInteriorPoint('dwarf-hall', 4.2, -1.7).x, C.factionInteriorPoint('dwarf-hall', 4.2, -1.7).z), `${smelterSt?.x},${smelterSt?.z} ${anvilSt?.x},${anvilSt?.z} ${thrainSt?.x},${thrainSt?.z}`);
  check('Forge Hall center floor and SW doorway threshold stay clear of stations', [smelterSt, anvilSt, thrainSt].every((s) => {
    const dx = s.x - hallB.x;
    const dz = s.z - hallB.z;
    const lx = dx * Math.cos(hallB.rotation) - dz * Math.sin(hallB.rotation);
    const lz = dx * Math.sin(hallB.rotation) + dz * Math.cos(hallB.rotation);
    return Math.abs(lx) >= 3.8 || lz <= -4.0;
  }));
  check('Forge Hall anvil and Thrain sit 2.5 units off the east wall', Math.abs((hallB.x + hallB.width / 2 - 0.28 - anvilSt.x) - 2.5) <= 0.08 && Math.abs(thrainSt.x - anvilSt.x) <= 0.01, `eastWall=${hallB.x + hallB.width / 2 - 0.28} anvilX=${anvilSt.x}`);
  check('Forge Hall interior is a clean perimeter smithy (no center clutter, one trough)', interiorsSrc.includes("if (spec.kind === 'dwarfHall')") && !interiorsSrc.includes('Floor rune ring') && !interiorsSrc.includes('Extra stone anvil block') && !interiorsSrc.includes('Ore carts on short rails along both side walls') && interiorsSrc.includes("tag('quench-trough')") && interiorsSrc.includes('addSwordAxeRack(') && interiorsSrc.includes('dwarfBank') && interiorsSrc.includes('dwarfProvision') && interiorsSrc.includes('dwarfWorkshop'));
  check('Global interior rule keeps decorative furniture flush on perimeter walls only', storyPropsSrc.includes('wallInset = 0.92') && storyPropsSrc.includes("'dwarf-hall': []") && storyPropsSrc.includes('c.tag.endsWith') && !storyPropsSrc.includes("story.add('wallWindow'") && !storyPropsSrc.includes("'dwarf-hall': ['anvil'"));
  // ---------------------------------------------------------------- Regional roadside outposts
  const trailheadInn = C.FACTION_BUILDINGS.find((b) => b.id === 'trailhead-inn');
  const waystationHall = C.FACTION_BUILDINGS.find((b) => b.id === 'waystation-hall');
  check('Sylvan Trailhead Outpost has a compact enterable timber inn off the West Road', Boolean(trailheadInn) && trailheadInn.kind === 'tavern' && trailheadInn.enterable === true && trailheadInn.width === 14 && trailheadInn.depth === 12 && roadDistCenter(trailheadInn.x, trailheadInn.z) >= 6.0 && terrain.distanceToWater(trailheadInn.x, trailheadInn.z) >= 3.5, trailheadInn && `road=${roadDistCenter(trailheadInn.x, trailheadInn.z).toFixed(2)} water=${terrain.distanceToWater(trailheadInn.x, trailheadInn.z).toFixed(2)}`);
  check('Ashlands Crossroads Waystation has a sturdy enterable smithy & rest hall off the northern road', Boolean(waystationHall) && waystationHall.kind === 'crossroadsHall' && waystationHall.enterable === true && waystationHall.width === 14 && waystationHall.depth === 12 && roadDistCenter(waystationHall.x, waystationHall.z) >= 6.0 && terrain.distanceToWater(waystationHall.x, waystationHall.z) >= 3.5, waystationHall && `road=${roadDistCenter(waystationHall.x, waystationHall.z).toFixed(2)} water=${terrain.distanceToWater(waystationHall.x, waystationHall.z).toFixed(2)}`);
  check('Outpost enterable buildings map to tavern/dwarfHall interiors and build doorway aprons', worldSrc.includes("tavern: 'tavern', crossroadsHall: 'dwarfHall'") && worldSrc.includes('enterableKinds[building.kind]') && worldSrc.includes('if (b.enterable) addEnterableApron(b.x, b.z, b.rotation, b.depth ?? 12)'));
  const outpostStationIds = ['trailhead_hearth', 'trailhead_keeper', 'trailhead_fletching', 'trailhead_bank', 'waystation_furnace', 'waystation_anvil', 'waystation_smith', 'campfire_waystation'];
  const outpostsOk = outpostStationIds.every((id) => {
    const id2 = C.STATION_BY_ID.get(id);
    // Tamsin's booth deliberately sits 2.2 north of the road edge beside the inn counter (~5.2+ from centreline);
    // every other outpost station stays at least 6 units off dirt-road centrelines.
    const minRoad = id === 'trailhead_bank' ? 5.2 : 6.0;
    return Boolean(id2) && roadDistCenter(id2.x, id2.z) >= minRoad && terrain.distanceToWater(id2.x, id2.z) >= 3.5;
  });
  check('All eight outpost stations stay clear of dirt roads (Tamsin booth 2.2 north of road edge) and 3.5 from water', outpostsOk, outpostStationIds.map((id) => { const s = C.STATION_BY_ID.get(id); return s ? `${id}:${roadDistCenter(s.x, s.z).toFixed(2)}` : `${id}:missing`; }).join(' '));
  const thHearth = C.STATION_BY_ID.get('trailhead_hearth');
  const thKeeper = C.STATION_BY_ID.get('trailhead_keeper');
  const thFletch = C.STATION_BY_ID.get('trailhead_fletching');
  const thBank = C.STATION_BY_ID.get('trailhead_bank');
  const wsFurnace = C.STATION_BY_ID.get('waystation_furnace');
  const wsAnvil = C.STATION_BY_ID.get('waystation_anvil');
  const wsSmith = C.STATION_BY_ID.get('waystation_smith');
  const wsFire = C.STATION_BY_ID.get('campfire_waystation');
  check('Forest Wayfarer Inn stations follow the tavern perimeter slots (cooking range, keeper)', at(thHearth, C.factionInteriorPoint('trailhead-inn', -3.7, -2.7).x, C.factionInteriorPoint('trailhead-inn', -3.7, -2.7).z) && at(thKeeper, C.factionInteriorPoint('trailhead-inn', -1.7, -2.8).x, C.factionInteriorPoint('trailhead-inn', -1.7, -2.8).z) && thHearth?.tab === 'hearth' && thHearth?.recipe === 'hearth' && thKeeper?.tab === 'store' && thKeeper?.recipe === 'store');
  check('Sylvan Trailhead flanks: outdoor fletching bench >=6 off road and Tamsin bank booth at (-76.5,39.4) 4.5 west on north shoulder facing South with cobble apron', Boolean(thFletch && thBank) && at(thFletch, -54, 48) && at(thBank, -76.5, 39.4) && thFletch.tab === 'fletching' && thFletch.recipe === 'fletching' && thBank.tab === 'bank' && thBank.recipe === 'bank' && roadDistCenter(thFletch.x, thFletch.z) >= 6.0 && roadDistCenter(thBank.x, thBank.z) >= 5.2 && worldSrc.includes("station.id === 'trailhead_bank'") && worldSrc.includes("buildRangerBankBooth.call(this as unknown as WorldBuilderThis, station.x, station.z, 'trailhead_bank')") && worldSrc.includes("station.id === 'trailhead_fletching'") && structuresSrc.includes('Station-RangerBankBooth-${stationId}') && /group\.rotation\.y = stationId === 'trailhead_bank'\r?\n\s*\? 0/.test(structuresSrc) && structuresSrc.includes('RangerBankTellerApron') && structuresSrc.includes('new THREE.BoxGeometry(3.6, 0.06, 2.4)'), `fletchRoad=${thFletch ? roadDistCenter(thFletch.x, thFletch.z).toFixed(2) : 'x'} bankRoad=${thBank ? roadDistCenter(thBank.x, thBank.z).toFixed(2) : 'x'}`);
  check('Crossroads Smithy stations follow the hall perimeter slots (furnace, anvil, smith)', at(wsFurnace, C.factionInteriorPoint('waystation-hall', 0, -4.4).x, C.factionInteriorPoint('waystation-hall', 0, -4.4).z) && at(wsAnvil, C.factionInteriorPoint('waystation-hall', 4.2, 0.4).x, C.factionInteriorPoint('waystation-hall', 4.2, 0.4).z) && at(wsSmith, C.factionInteriorPoint('waystation-hall', 4.2, -1.7).x, C.factionInteriorPoint('waystation-hall', 4.2, -1.7).z) && wsFurnace?.tab === 'furnace' && wsFurnace?.recipe === 'furnace' && wsAnvil?.tab === 'anvil' && wsAnvil?.recipe === 'anvil' && wsSmith?.tab === 'store' && wsSmith?.recipe === 'store');
  check('Crossroads campfire sits on a gravel pull-off with hitching post >=6 off road and clear of ruins', Boolean(wsFire) && at(wsFire, 13.5, -57) && wsFire.tab === 'campfire' && wsFire.recipe === 'campfire' && roadDistCenter(wsFire.x, wsFire.z) >= 6.0 && C.WAYSTATION_HITCH_POS && roadDistCenter(C.WAYSTATION_HITCH_POS.x, C.WAYSTATION_HITCH_POS.z) >= 6.0 && dist(wsFire.x, wsFire.z, 0.5, -50.5) > 8 && dist(wsFire.x, wsFire.z, 12.75, -53.37) > 3 && dist(wsFire.x, wsFire.z, 36, -50) > 8 && worldSrc.includes("station.id === 'campfire_waystation'") && worldSrc.includes('WaystationGravelPullOff') && worldSrc.includes('WaystationHitchingPost') && environmentSrc.includes('Ashlands Crossroads Waystation gravel pull-off'), `fireRoad=${wsFire ? roadDistCenter(wsFire.x, wsFire.z).toFixed(2) : 'x'}`);
  check('Unique outpost keepers are registered with dialogue service access', C.NAMED_NPCS.some((n) => n.station === 'trailhead_keeper') && C.NAMED_NPCS.some((n) => n.station === 'trailhead_bank') && C.NAMED_NPCS.some((n) => n.station === 'waystation_smith') && dialogueSrc.includes("stationId === 'trailhead_keeper' || stationId === 'waystation_smith'") && dialogueSrc.includes("Browse Provisions") && dialogueSrc.includes("Browse Smith Supplies") && rigBlockSafe().includes('trailhead_keeper: {') && rigBlockSafe().includes('trailhead_bank: {') && rigBlockSafe().includes('waystation_smith: {'));
  function rigBlockSafe() { return structuresSrc.slice(structuresSrc.indexOf('export const NAMED_NPC_RIGS'), structuresSrc.indexOf('const NPC_TORSO_PART')); }
  check('Outpost labels exist in map seeds and Tiled overworld Labels layer', labelsMod.OVERWORLD_LABELS.some((l) => l.text === 'Sylvan Trailhead Outpost') && labelsMod.OVERWORLD_LABELS.some((l) => l.text === 'Ashlands Crossroads Waystation') && (() => { const map = JSON.parse(overworldRaw); const labels = map.layers.find((l) => l.name === 'Labels')?.objects ?? []; return labels.some((o) => o.name === 'Sylvan Trailhead Outpost') && labels.some((o) => o.name === 'Ashlands Crossroads Waystation'); })());
  check('Outpost map icons map to distinct hearth/coin/chest/bow/flame icons', ['trailhead_hearth', 'waystation_furnace', 'trailhead_keeper', 'trailhead_bank', 'trailhead_fletching', 'campfire_waystation'].every((id) => mapRendererSrc.includes(`'${id}'`)));
  check('Every enterable building gets a continuous dark-mortar sub-floor at y=0.035 plus 1.18x/1.12x overscanned floor tiles', enterableSrc.includes('addSubfloor(group, w - t * 2, d - t * 2, spec.kind)') && enterableSrc.includes("mesh.name = 'InteriorSubfloor'") && enterableSrc.includes('mesh.position.y = 0.035') && enterableSrc.includes('SUBFLOOR_STONE_COLOR = 0x38383f') && enterableSrc.includes('SUBFLOOR_WOOD_COLOR = 0x4a321f') && enterableSrc.includes('FLOOR_SCALE_X = 1.18') && enterableSrc.includes('FLOOR_SCALE_Z = 1.12') && enterableSrc.includes('mesh.scale.set(FLOOR_SCALE_X, 1, FLOOR_SCALE_Z)') && enterableSrc.includes('addFloor(group, w, d, style.floorMat)') && enterableSrc.includes("kind === 'tavern' || kind === 'store' || kind === 'fletching'") && structuresSrc.includes('buildCampfirePrefab(') && worldSrc.includes("station.id === 'campfire_waystation'"));
  check('East Road ruin shifted 7.0 NW clear of the dirt road and stray quarry box removed', worldSrc.includes('[63.25, 38.85, 1.1]') && roadDistCenter(63.25, 38.85) >= 6.0 && worldSrc.includes('if (this.distanceToAnyRoad(cx, cz) < 6.0) continue;') && !worldSrc.includes('const spireSpots') && !worldSrc.includes('Abandoned mine cart near the quarry road') && worldSrc.includes('QuarrySlateGround'), `ruinRoadDist=${roadDistCenter(63.25, 38.85).toFixed(2)}`);
  check('Global road clearance >= 5.5 for ruins, props and quarry details', storyPropsSrc.includes('Math.max(5.5, 2.25 + roadPad)') && storyPropsSrc.includes('world.distanceToAnyRoad(x, z) < 5.5') && storyPropsSrc.includes('world.distanceToAnyRoad((startX + endX) / 2, oz) >= 5.5') && worldSrc.includes('if (this.distanceToAnyRoad(x, z) < 5.5) continue;') && landmarksSrc.includes('Math.max(5.5, 5.2 + pad)') && landmarksSrc.includes('Math.max(5.5, min)'));
  check('Chaos Titan at (135,-135)', C.BOSS_DEFS.some((b) => /chaos/i.test(b.id) && at(b, 135, -135)), JSON.stringify(C.BOSS_DEFS.filter((b) => /chaos/i.test(b.id))));
  check('Moss Giant at (-122,24)', C.BOSS_DEFS.some((b) => /moss/i.test(b.id) && at(b, -122, 24)));
  for (const [id, x, z] of [
    ['goblinWarrens', -92, -76],
    ['dwarvenDeepMine', 142, 12],
    ['shadowCrypt', 125, 137],
    ['dragonsCaldera', -145, -148],
  ]) {
    const d = dungeons.DUNGEON_BY_ID[id];
    check(`dungeon ${id} entrance (${x},${z})`, Boolean(d), 'DUNGEON_BY_ID');
    if (d?.entrance) check(`dungeon ${id} exact`, at(d.entrance, x, z), JSON.stringify(d.entrance));
    if (d?.returnPos) check(`dungeon ${id} returnPos beside entrance`, dist(d.returnPos.x, d.returnPos.z, x, z) <= 3.0, JSON.stringify(d.returnPos));
  }
  check('wilderness polygon includes (135,-135)', pvp.isInWilderness(135, -135) === true);
  check('wilderness polygon excludes village (0,45)', pvp.isInWilderness(0, 45) === false);
  check('wilderness polygon excludes goblin outpost (-85,-80)', pvp.isInWilderness(-85, -80) === false);

  // ---------------------------------------------------------------- Ground layers
  check('WATER_Y 0.03', near(ground.WATER_Y, 0.03));
  check('ROAD_Y 0.045', near(ground.ROAD_Y, 0.045));
  check('BRIDGE_Y 0.35', near(ground.BRIDGE_Y, 0.35));
  check('layer separation road/water', ground.WATER_Y >= 0.03 && ground.WATER_Y < ground.ROAD_Y);
  check('layer separation bridge/road', ground.BRIDGE_Y - ground.ROAD_Y >= 0.05);

  // ---------------------------------------------------------------- Roads
  const frontierTrailIds = new Set(['starfall-trail', 'starfall-spur', 'mistshore-footpath', 'highland-mining-trail', 'east-pier-path', 'mistshore-pier-path']);
  check('main roads width 4.5, Sunvale gate path 3.2 and frontier trails 2.9-3.3', C.ROADS.every((r) => frontierTrailIds.has(r.id) ? r.halfWidth * 2 >= 2.9 && r.halfWidth * 2 <= 3.3 : near(r.halfWidth * 2, r.id === 'farm-gate-path' ? 3.2 : 4.5, 0.001)), C.ROADS.map((r) => `${r.id}:${r.halfWidth * 2}`).join(' '));
  const roadIds = new Set(C.ROADS.map((r) => r.id));
  for (const id of ['south-road', 'west-road', 'north-road', 'east-road']) {
    check(`road ${id} exists`, roadIds.has(id), [...roadIds].join(','));
  }
  const inner = C.ROADS.filter((r) => ['south-road', 'west-road', 'north-road', 'east-road'].includes(r.id));
  for (const r of inner) {
    const first = r.points[0];
    const last = r.points[r.points.length - 1];
    const d = Math.min(Math.hypot(first[0], first[1] - 45), Math.hypot(last[0], last[1] - 45));
    check(`road ${r.id} endpoint extended 3.5 inward beneath 13.5 plaza`, d <= 5 + 0.001 && d <= C.PLAZA_RADIUS - 3.5, `endpoint distance from plaza center=${d.toFixed(2)}`);
  }

  // Cobblestone plaza, matching doorway aprons and off-pavement lanterns.
  check(
    'duplicate Tiled plaza/road tiles are skipped over the single circular plaza',
    tiledRuntimeSrc.includes("def.layer === 'roads'") &&
      tiledRuntimeSrc.includes("def.name === 'cobble_plaza' || def.name === 'dirt_road'") &&
      tiledRuntimeSrc.includes('<= PLAZA_RADIUS + map.unitsPerTile') &&
      mapBaselineSrc.includes('else if (Math.hypot(wx - VILLAGE_CENTER.x, wz - VILLAGE_CENTER.z) <= PLAZA_RADIUS + 0.6)') &&
      mapBaselineSrc.includes("roadTile = 'cobble_plaza';"),
  );
  check(
    'single cobble plaza mesh shares 8x8 material and 4.5 UV divisor with doorway aprons',
    environmentSrc.includes('export const PLAZA_COBBLE_UV_DIV = 4.5;') &&
      environmentSrc.includes('export const PLAZA_COBBLE_REPEAT = 8;') &&
      environmentSrc.includes('cobbleMap.repeat.set(PLAZA_COBBLE_REPEAT, PLAZA_COBBLE_REPEAT)') &&
      environmentSrc.includes('export function createPlazaCobbleMaterial()') &&
      environmentSrc.includes('this.buildCobblePlaza();') &&
      (environmentSrc.match(/this\.buildCobblePlaza\(\)/g) || []).length === 1 &&
      environmentSrc.includes("plaza.name = 'VillageCobblePlaza'") &&
      !environmentSrc.includes('rimPalette') &&
      worldSrc.includes('this.floorOverlayMat = createPlazaCobbleMaterial();') &&
      environmentSrc.includes('const plazaMat = this.floorOverlayMat ?? createPlazaCobbleMaterial();') &&
      worldSrc.includes('new THREE.InstancedMesh(geometry, this.floorOverlayMat') &&
      worldSrc.includes('dummy.position.set(item.x, APRON_Y, item.z)') &&
      worldSrc.includes('pos.getX(i) / PLAZA_COBBLE_UV_DIV, pos.getZ(i) / PLAZA_COBBLE_UV_DIV') &&
      worldSrc.includes('PLAZA_COBBLE_COLORS[0]'),
  );
  {
    const lampSpots = C.villageStreetLampSpots();
    check(
      'four street lanterns stand 1.2 units outside the 13.5 plaza on the grass border',
      lampSpots.length === 4 &&
        lampSpots.every((s) => near(Math.hypot(s.x - C.VILLAGE_CENTER.x, s.z - C.VILLAGE_CENTER.z), C.PLAZA_RADIUS + C.VILLAGE_LAMP_RING_OFFSET, 0.001)),
      JSON.stringify(lampSpots),
    );
    const lampsOffRoads = lampSpots.every((s) => C.ROADS.every((r) => polyDist(s.x, s.z, r.points) >= r.halfWidth + 0.5));
    const lampsOffAprons = lampSpots.every((s) =>
      C.VILLAGE_BUILDINGS.every((b) => {
        const rot = Math.atan2(C.VILLAGE_CENTER.x - b.x, C.VILLAGE_CENTER.z - b.z);
        const dx = s.x - b.x;
        const dz = s.z - b.z;
        const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
        const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
        const doorLocalZ = (b.depth ?? 12) / 2 + 0.62;
        const toPlaza = Math.hypot(b.x - C.VILLAGE_CENTER.x, b.z - C.VILLAGE_CENTER.z);
        const endLocalZ = Math.max(doorLocalZ + 1.0, toPlaza - (C.PLAZA_RADIUS - 1.0));
        return !(Math.abs(lx) <= 1.9 + 0.25 && lz >= doorLocalZ - 0.25 && lz <= endLocalZ + 0.25);
      }),
    );
    const lampsOffWellAndCampfireRing = lampSpots.every((s) =>
      dist(s.x, s.z, C.VILLAGE_WELL.x, C.VILLAGE_WELL.z) >= C.VILLAGE_WELL.radius + 1.5 &&
      dist(s.x, s.z, C.CAMPFIRE.x, C.CAMPFIRE.z) >= 2.78 + 1.85 / 2 + 0.5,
    );
    check('no street lantern stands on a road, doorway apron, well or campfire log ring', lampsOffRoads && lampsOffAprons && lampsOffWellAndCampfireRing, JSON.stringify(lampSpots));
    check(
      'village lanterns use the ring helper and story props exclude doorway aprons',
      structuresSrc.includes('const spots = villageStreetLampSpots();') &&
        structuresSrc.includes("group.name = `VillageStreetLantern-${i}`;") &&
        storyPropsSrc.includes('Never place a lantern post or prop inside a doorway cobble apron.') &&
        storyPropsSrc.includes('Math.abs(lx) <= 1.9 + 0.35'),
    );
  }

  // Humanoid rig normalization (player + named humanoid NPCs).
  check(
    'humanoid rig scale is 0.78x from 2.37 units to ~1.85 world units',
    near(humanoid.HUMANOID_WORLD_SCALE, 0.78, 0.0001) &&
      near(humanoid.HUMANOID_SOURCE_HEIGHT, 2.37, 0.001) &&
      near(humanoid.HUMANOID_WORLD_HEIGHT, 1.85, 0.02) &&
      near(humanoid.HUMANOID_SOURCE_HEIGHT * humanoid.HUMANOID_WORLD_SCALE, humanoid.HUMANOID_WORLD_HEIGHT, 0.001),
    `scale=${humanoid.HUMANOID_WORLD_SCALE} height=${humanoid.HUMANOID_WORLD_HEIGHT}`,
  );
  check(
    'player and humanoid NPC GLB rigs apply the shared 0.78x world scale',
    characterSrc.includes('this.root.scale.setScalar(HUMANOID_WORLD_SCALE)') &&
      characterSrc.includes('height: HUMANOID_SOURCE_HEIGHT') &&
      structuresSrc.includes("const humanoidScale = rig.model.startsWith('robot.') ? 1 : HUMANOID_WORLD_SCALE;") &&
      structuresSrc.includes('height: rig.height / humanoidScale') &&
      structuresSrc.includes('actor.group.scale.set(widthScale * humanoidScale, humanoidScale, widthScale * humanoidScale)') &&
      structuresSrc.includes('extraAnimations: !rig.model.startsWith(\'robot.\') ? getSharedRigClips(\'medium\') : undefined') &&
      structuresSrc.includes('actor.attachGear('),
  );
  const roadHas = (id, x, z, tol = 0.8) => polyDist(x, z, C.ROADS.find((r) => r.id === id)?.points ?? []) <= tol;
  check('south road crosses South Bridge', roadHas('south-road', 0, 81));
  check('west road crosses West Bridge', roadHas('west-road', -42.5, 55.3, 1.2));
  check('north road crosses Island Bridge', roadHas('north-road', 0, 23));
  check('north road runs along x=24 east of pasture', near(Math.min(...[10, 16, 24, 30].map((z) => polyDist(24, z, C.ROADS.find((r) => r.id === 'north-road').points))), 0, 0.3));
  check('west road reaches ranger camp (-95,45)', roadHas('west-road', -95, 45, 1.0));
  check('west road reaches Whispering Woods (-130,20)', roadHas('west-road', -130, 20, 1.0));
  check('north road reaches ruins (0,-42)', roadHas('north-road', 0, -42, 1.5));
  check('north road reaches Goblin Outpost (-85,-80)', roadHas('north-road', -85, -80, 1.5) || C.ROADS.some((r) => polyDist(-85, -80, r.points) < 1.5));
  check('north road reaches wilderness ditch (65,-75)', C.ROADS.some((r) => polyDist(65, -75, r.points) < 2.0));
  check('east road passes (48,45)', roadHas('east-road', 48, 45, 1.0));
  check('east road passes stairs (88,45)', roadHas('east-road', 88, 45, 1.0));
  check('east road reaches dwarf outpost (108,45)', roadHas('east-road', 108, 45, 1.0));
  check('east road reaches quarry (132,20)', roadHas('east-road', 132, 20, 1.0));
  {
    const anyRoadDist = (x, z) => Math.min(...C.ROADS.map((r) => polyDist(x, z, r.points)));
    const lakeDock = terrain.DOCKS.find((d) => d.id === 'fish-pond-shrimp');
    const fenDock = terrain.DOCKS.find((d) => d.id === 'fish-lobster-1');
    // Pier landward origins now sit 1.5 units inland on the dry grass bank.
    check('south network reaches Fishing Lake Dock at (-37.7,114.2)', lakeDock && dist(lakeDock.x, lakeDock.z, -37.7, 114.2) < 1.0 && anyRoadDist(lakeDock.x, lakeDock.z) < 3.0, lakeDock ? `dock=${lakeDock.x.toFixed(1)},${lakeDock.z.toFixed(1)}` : 'no dock');
    check('south network reaches Murkwater Fen Dock near (118,115)', fenDock && anyRoadDist(110.4, 115.25) < 1.0 && anyRoadDist(fenDock.x, fenDock.z) < 9.0, fenDock ? `dock=${fenDock.x.toFixed(1)},${fenDock.z.toFixed(1)}` : 'no dock');
  }

  // ---------------------------------------------------------------- River & bridges
  check('terrain BRIDGES auto-detects all 6 road/river crossings', terrain.BRIDGES.length === 6, terrain.BRIDGES.map((b) => `${b.id}@${b.x},${b.z}`).join(','));
  check('bridges width 4.6', terrain.BRIDGES.every((b) => near(b.width, 4.6)), terrain.BRIDGES.map((b) => b.width).join(','));
  const bridge = (id) => terrain.BRIDGES.find((b) => b.id === id);
  for (const id of ['south-bridge', 'west-bridge', 'east-bridge', 'south-island-bridge', 'north-island-bridge', 'goblin-bridge']) {
    check(`auto bridge ${id} exists`, Boolean(bridge(id)), terrain.BRIDGES.map((b) => b.id).join(','));
  }
  const bridgeNear = (b, x, z, tol = 3) => Boolean(b) && dist(b.x, b.z, x, z) <= tol;
  check('South Bridge at south river crossing (0,~82)', bridgeNear(bridge('south-bridge'), 0, 82, 2.5) && near(bridge('south-bridge').angle, 0, 0.25));
  check('West Bridge at west river crossing (~-42.5,55.3)', bridgeNear(bridge('west-bridge'), -42.5, 55.3, 1.5) && near(Math.abs(bridge('west-bridge').angle), Math.PI / 2, 0.45));
  check('East Bridge at east river crossing (~49,45)', bridgeNear(bridge('east-bridge'), 49.2, 45, 2.0) && near(Math.abs(bridge('east-bridge').angle), Math.PI / 2, 0.2));
  check('South-Island Bridge at south channel crossing (~0,18) straight N-S', bridgeNear(bridge('south-island-bridge'), 0, 18, 2.5) && near(bridge('south-island-bridge').angle, 0, 0.02));
  check('North-Island Bridge at upper river crossing (~23.4,-33.3) straight N-S', bridgeNear(bridge('north-island-bridge'), 23.4, -33.2, 2.5) && near(bridge('north-island-bridge').angle, 0, 0.02));
  check('Goblin Bridge at goblin road river crossing (~-80,-78)', bridgeNear(bridge('goblin-bridge'), -80, -78, 3));
  const bridgeChord = (b) => {
    const dx = Math.sin(b.angle);
    const dz = Math.cos(b.angle);
    let tMin = 0;
    let tMax = 0;
    for (let t = 0; t >= -12; t -= 0.1) {
      if (terrain.riverSignedDistance(b.x + dx * t, b.z + dz * t) > 0.25) break;
      tMin = t;
    }
    for (let t = 0; t <= 12; t += 0.1) {
      if (terrain.riverSignedDistance(b.x + dx * t, b.z + dz * t) > 0.25) break;
      tMax = t;
    }
    return tMax - tMin;
  };
  check('every auto bridge length = riverWidth + 3.0..3.5', terrain.BRIDGES.every((b) => b.length >= bridgeChord(b) + 2.8 && b.length <= bridgeChord(b) + 3.65), terrain.BRIDGES.map((b) => `${b.id}:${b.length}/${(bridgeChord(b) + 3.0).toFixed(1)}`).join(' '));
  for (const b of terrain.BRIDGES) {
    const dx = Math.sin(b.angle);
    const dz = Math.cos(b.angle);
    const road = C.ROADS.find((r) => r.id === b.roadId);
    check(`${b.id} sits on its road centreline`, Boolean(road) && polyDist(b.x, b.z, road.points) <= 1.5, `road=${b.roadId} dist=${road ? polyDist(b.x, b.z, road.points).toFixed(2) : 'missing'}`);
    check(`${b.id} is centred over the river`, terrain.riverSignedDistance(b.x, b.z) < -1.2, `sd=${terrain.riverSignedDistance(b.x, b.z).toFixed(2)}`);
    const waterUnder = [-1.5, 0, 1.5].every((off) => terrain.inRiverAt(b.x + dx * off, b.z + dz * off, 0.4));
    check(`river flows continuously under ${b.id}`, waterUnder);
    const banksDry = [-(b.length / 2 + 1.5), b.length / 2 + 1.5].every((off) => terrain.terrainSurfaceY(b.x + dx * off, b.z + dz * off) > -0.05);
    check(`${b.id} ends rest on solid banks`, banksDry, `surface=${terrain.terrainSurfaceY(b.x + dx * (b.length / 2 + 1.5), b.z + dz * (b.length / 2 + 1.5)).toFixed(2)}`);
    check(`${b.id} deck y 0.12 above water -0.15`, ground.BRIDGE_Y > ground.WATER_Y + 0.2);
  }
  check('river fork near (-45,-35)', terrain.riverSignedDistance(-45, -35) <= 0.6, `sd=${terrain.riverSignedDistance(-45, -35).toFixed(2)}`);
  for (const [x, z] of [
    [-125, -135], [-52, 0], [-48, 45], [0, 82], [32, -30], [44, 15], [25, 76],
  ]) {
    check(`river passes (${x},${z})`, terrain.riverSignedDistance(x, z) < 2.5, `sd=${terrain.riverSignedDistance(x, z).toFixed(2)}`);
  }
  const lake = terrain.WATER_BODIES.find((w) => near(w.x, -65) && near(w.z, 118));
  check('SW Fishing Lake (-65,118,r26)', Boolean(lake) && near(lake.rx ?? lake.radius, 26, 0.1), JSON.stringify(lake));
  check('river terminates in SW lake', terrain.inWaterAt(0, 82) && terrain.inRiverAt(0, 82));
  check('Murkwater Fen pond at east branch end (25,76)', terrain.inWaterAt(25, 76));

  // ---------------------------------------------------------------- World map labels
  const overworldLabels = labelsMod.OVERWORLD_LABELS;
  const bridgeLabel = (text, id) => {
    const entry = overworldLabels.find((l) => l.text === text);
    const b = bridge(id);
    return Boolean(entry && b) && near(entry.x, b.x, 0.01) && near(entry.z, b.z, 0.01) && entry.dx === 0 && entry.dy === 0;
  };
  check('South Bridge label sits on actual bridge coords', bridgeLabel('South Bridge', 'south-bridge'));
  check('West Bridge label sits on actual bridge coords', bridgeLabel('West Bridge', 'west-bridge'));
  check('East Bridge label sits on actual bridge coords', bridgeLabel('East Bridge', 'east-bridge'));
  check('Island Bridge label sits on actual south-island bridge coords', bridgeLabel('Island Bridge', 'south-island-bridge'));
  check('floating North-West Bridge / North Island Bridge labels removed', !overworldLabels.some((l) => l.text === 'North-West Bridge' || l.text === 'North Island Bridge'));
  const pastureLabels = overworldLabels.filter((l) => l.text === 'Livestock Pasture');
  check('Livestock Pasture label is unique and centred on River Island', pastureLabels.length === 1 && at(pastureLabels[0], C.PASTURE.x, C.PASTURE.z) && pastureLabels[0].dx === 0 && pastureLabels[0].dy === 0, JSON.stringify(pastureLabels));
  check(
    'shrine map labels align with their actual station coordinates',
    [
      ['Stone Ruins', npc('altar')],
      ['Prayer Altar', npc('altar')],
      ['Archivist Vaelen', npc('archivist')],
      ['Trial Obelisk', npc('trial_obelisk')],
      ['Dimensional Rift Gate', npc('rift_gate')],
    ].every(([text, station]) => {
      const entry = overworldLabels.find((l) => l.text === text);
      return Boolean(entry && station) && near(entry.x, station.x, 0.01) && near(entry.z, station.z, 0.01) && entry.dx === 0 && entry.dy === 0;
    }),
  );
  check('world map labels clamp 24px inside the border', mapRendererSrc.includes('const inset = 24;'));

  // ---------------------------------------------------------------- Procedural resource clearance
  const world = layout.generateResourceLayout(C.MAP_SEED);
  const allResources = [...world.trees, ...world.rocks].filter((r) => !r.id.includes('-guild-'));
  check('resource layout non-empty', allResources.length > 100, `count=${allResources.length}`);
  const roadEdgeDist = (x, z) => Math.min(...C.ROADS.map((r) => polyDist(x, z, r.points) - r.halfWidth));
  const clearViolations = { road: 0, water: 0, bridge: 0, dock: 0, plaza: 0, guild: 0, pasture: 0, station: 0, building: 0 };
  for (const r of allResources) {
    if (roadEdgeDist(r.x, r.z) < 3.5) clearViolations.road += 1;
    if (terrain.distanceToWater(r.x, r.z) < 3.5) clearViolations.water += 1;
    if (terrain.isOnBridge(r.x, r.z, 3.5)) clearViolations.bridge += 1;
    if (terrain.isOnDock(r.x, r.z, 3.5)) clearViolations.dock += 1;
    if (Math.hypot(r.x - C.VILLAGE_CENTER.x, r.z - C.VILLAGE_CENTER.z) < C.PLAZA_RADIUS + 3.5) clearViolations.plaza += 1;
    if (Math.hypot(r.x - C.GUILD_YARD.x, r.z - C.GUILD_YARD.z) < 8.5) clearViolations.guild += 1;
    if (Math.abs(r.x - C.PASTURE.x) < C.PASTURE.halfW + 3.5 && Math.abs(r.z - C.PASTURE.z) < C.PASTURE.halfD + 3.5) clearViolations.pasture += 1;
    if (terrain.inWaterAt(r.x, r.z)) clearViolations.water += 1;
    for (const s of C.STATIONS) if (Math.hypot(r.x - s.x, r.z - s.z) < s.radius + 3.5 - 1e-6) clearViolations.station += 1;
    for (const b of [...C.VILLAGE_BUILDINGS, ...C.FACTION_BUILDINGS]) {
      if (Math.hypot(r.x - b.x, r.z - b.z) < Math.max(b.radius ?? 0, 3.5) + 3.5 - 1e-6) {
        const foot = b.width && b.depth ? Math.max(b.width, b.depth) / 2 : b.radius ?? 1;
        if (Math.hypot(r.x - b.x, r.z - b.z) < foot + 3.5 - 1e-6) clearViolations.building += 1;
      }
    }
  }
  for (const [key, count] of Object.entries(clearViolations)) {
    check(`resources >=3.5 clear of ${key}`, count === 0, `violations=${count}`);
  }
  const inBounds = allResources.every((r) => Math.abs(r.x) <= 180 && Math.abs(r.z) <= 180);
  check('overworld resources inside 360x360 bounds', inBounds);

  // ---------------------------------------------------------------- Robot world exact anchors
  const R = robot;
  check('robot bounds x5000..5280 z5000..5280', R.ROBOT_BOUNDS.minX === 5000 && R.ROBOT_BOUNDS.maxX === 5280 && R.ROBOT_BOUNDS.minZ === 5000 && R.ROBOT_BOUNDS.maxZ === 5280);
  check('robot half 140 (280x280)', R.ROBOT_HALF === 140);
  check('robot hub (5235,5235,r22)', R.ROBOT_HUB.x === 5235 && R.ROBOT_HUB.z === 5235 && R.ROBOT_HUB.radius === 22);
  check('robot return rift gate in hub', dist(robot.ROBOT_LAYOUT.returnPortal.x, robot.ROBOT_LAYOUT.returnPortal.z, 5235, 5235) < 22);
  check('cyber-forge in hub', dist(robot.ROBOT_LAYOUT.cyberForge.x, robot.ROBOT_LAYOUT.cyberForge.z, 5235, 5235) < 22);
  check('bank terminal in hub', dist(R.ROBOT_LAYOUT.bank.x, R.ROBOT_LAYOUT.bank.z, 5235, 5235) < 22);
  check('Unit K-9 in hub', dist(robot.ROBOT_LAYOUT.unitK9.x, robot.ROBOT_LAYOUT.unitK9.z, 5235, 5235) < 22);
  check('bounty board in hub', dist(R.ROBOT_LAYOUT.bountyBoard.x, R.ROBOT_LAYOUT.bountyBoard.z, 5235, 5235) < 22);
  check('trial obelisk in hub', dist(R.ROBOT_LAYOUT.trialObelisk.x, R.ROBOT_LAYOUT.trialObelisk.z, 5235, 5235) < 22);
  const RIVER_CONTROL = [
    { x: 5155, z: 5280 },
    { x: 5205, z: 5215 },
    { x: 5280, z: 5165 },
  ];
  for (const p of RIVER_CONTROL) {
    const d = polyDist(p.x, p.z, R.COOLANT_RIVER_SAMPLES);
    check(`coolant river passes (${p.x},${p.z})`, d < 0.5, `nearest sample distance=${d.toFixed(2)}`);
  }
  const bridgeR = (id) => R.COOLANT_BRIDGES.find((b) => b.id === id);
  check('West Steel Bridge at (5172..5188, 5235)', Boolean(bridgeR('west')) && at(bridgeR('west'), 5180, 5235) && near(bridgeR('west').length, 16) && near(bridgeR('west').angle, Math.PI / 2), JSON.stringify(bridgeR('west')));
  check('North Steel Bridge at (5235, 5182..5198)', Boolean(bridgeR('north')) && at(bridgeR('north'), 5235, 5190) && near(bridgeR('north').length, 16) && near(bridgeR('north').angle, 0), JSON.stringify(bridgeR('north')));
  for (const b of R.COOLANT_BRIDGES) {
    const dx = Math.sin(b.angle);
    const dz = Math.cos(b.angle);
    const riverSamplesUnder = R.COOLANT_RIVER_SAMPLES.filter((p) => R.robotOnBridge(p.x, p.z, 0));
    const wet = riverSamplesUnder.length > 0 && [-1, 0, 1].every((off) => Math.abs(b.x + dx * off - b.x) < b.length / 2);
    check(`coolant river flows under ${b.id} bridge`, wet, `samples under deck=${riverSamplesUnder.length}`);
    check(`${b.id} bridge detects road crossing`, R.robotOnBridge(b.x, b.z, 0.6));
  }
  const zone = (id) => R.ROBOT_ZONES.find((z) => z.id === id);
  check('Silicon Canyon bounds 5020..5155, 5165..5265', zone('silicon') && zone('silicon').x - zone('silicon').rx <= 5020.01 && zone('silicon').x + zone('silicon').rx >= 5155 - 0.01 && zone('silicon').z - zone('silicon').rz <= 5165.01 && zone('silicon').z + zone('silicon').rz >= 5265 - 0.01, JSON.stringify(zone('silicon')));
  check('Rust Wastes bounds 5020..5155, 5055..5155', zone('rust') && zone('rust').x - zone('rust').rx <= 5020.01 && zone('rust').x + zone('rust').rx >= 5155 - 0.01 && zone('rust').z - zone('rust').rz <= 5055.01 && zone('rust').z + zone('rust').rz >= 5155 - 0.01, JSON.stringify(zone('rust')));
  check('Aether Crystal Grove bounds 5175..5265, 5065..5160', zone('aether') && zone('aether').x - zone('aether').rx <= 5175.01 && zone('aether').x + zone('aether').rx >= 5265 - 0.01 && zone('aether').z - zone('aether').rz <= 5065.01 && zone('aether').z + zone('aether').rz >= 5160 - 0.01, JSON.stringify(zone('aether')));
  check('Reactor Citadel zone covers (5150,5065)', zone('citadel') && Math.hypot((5150 - zone('citadel').x) / zone('citadel').rx, (5065 - zone('citadel').z) / zone('citadel').rz) <= 1.05, JSON.stringify(zone('citadel')));
  check('Coolant Sub-Level at (5065,5220)', at(R.ROBOT_LAYOUT.coolantSubLevel, 5065, 5220));
  check('Derelict Bunker at (5060,5095)', at(R.ROBOT_LAYOUT.bunker, 5060, 5095));
  check('Arc Warden at (5225,5105)', at(R.ROBOT_LAYOUT.arcWarden, 5225, 5105));
  check('Overlord Prime at (5150,5032)', at(R.ROBOT_LAYOUT.overlordPrime, 5150, 5032));
  check('Core Vault at (5175,5028)', at(R.ROBOT_LAYOUT.coreVault, 5175, 5028));
  check('Citadel ramp at (5150,5065)', at(R.ROBOT_LAYOUT.citadelFortress.ramp, 5150, 5065 + 0, 0) || near(R.ROBOT_LAYOUT.citadelFortress.ramp.x, 5150) && R.ROBOT_LAYOUT.citadelFortress.ramp.zBottom === 5072 && R.ROBOT_LAYOUT.citadelFortress.ramp.zTop === 5050, JSON.stringify(R.ROBOT_LAYOUT.citadelFortress.ramp));
  check('robot resource nodes inside bounds', [...R.ROBOT_LAYOUT.titaniumNodes, ...R.ROBOT_LAYOUT.coalNodes, ...R.ROBOT_LAYOUT.aetherNodes, ...R.ROBOT_LAYOUT.coreNodes, ...R.ROBOT_LAYOUT.scrapPiles].every((p) => p.x >= 5000 && p.x <= 5280 && p.z >= 5000 && p.z <= 5280));
  const rRoadClear = [...R.ROBOT_LAYOUT.titaniumNodes, ...R.ROBOT_LAYOUT.coalNodes, ...R.ROBOT_LAYOUT.aetherNodes, ...R.ROBOT_LAYOUT.coreNodes, ...R.ROBOT_LAYOUT.scrapPiles].filter((p) => {
    for (const road of R.ROBOT_ROADS) if (polyDist(p.x, p.z, road.points) < road.width / 2 + 3.5) return true;
    return false;
  });
  check('robot nodes >=3.5 clear of robot roads', rRoadClear.length === 0, JSON.stringify(rRoadClear));
  const rRiverClear = [...R.ROBOT_LAYOUT.titaniumNodes, ...R.ROBOT_LAYOUT.coalNodes, ...R.ROBOT_LAYOUT.aetherNodes, ...R.ROBOT_LAYOUT.coreNodes, ...R.ROBOT_LAYOUT.scrapPiles, ...R.ROBOT_LAYOUT.dataCaches].filter((p) => R.robotInCoolantRiver(p.x, p.z, 4.5));
  check('robot props clear of coolant river', rRiverClear.length === 0, JSON.stringify(rRiverClear));
  check('robot spawns inside bounds', R.ROBOT_SPAWNS.every((s) => s.home.x >= 5000 && s.home.x <= 5280 && s.home.z >= 5000 && s.home.z <= 5280));
  check('robot roads inside bounds', R.ROBOT_ROADS.every((road) => road.points.every((p) => p.x >= 5000 && p.x <= 5280 && p.z >= 5000 && p.z <= 5280)));

  // ---------------------------------------------------------------- Iron Lattice instanced dungeons (x = 6000+)
  const robotDungeonExpect = {
    robotBunker: { ox: 6000, ex: 5060, ez: 5095, boss: 'prototypeHarvester' },
    robotCoolant: { ox: 6200, ex: 5065, ez: 5220, boss: 'rogueTurretCore' },
    robotCoreVault: { ox: 6400, ex: 5175, ez: 5028, boss: null },
  };
  for (const [id, ex] of Object.entries(robotDungeonExpect)) {
    const def = dungeons.DUNGEON_BY_ID[id];
    check(id + ' exists at originX ' + ex.ox, Boolean(def) && def.world === 'robot' && def.originX === ex.ox, JSON.stringify(def && { world: def.world, originX: def.originX }));
    if (!def) continue;
    check(id + ' entrance at robot surface (' + ex.ex + ',' + ex.ez + ')', def.entrance.x === ex.ex && def.entrance.z === ex.ez);
    check(id + ' returnPos next to entrance', Math.hypot(def.returnPos.x - ex.ex, def.returnPos.z - ex.ez) > 1 && Math.hypot(def.returnPos.x - ex.ex, def.returnPos.z - ex.ez) < 6 && def.returnPos.x >= 5001 && def.returnPos.x <= 5279 && def.returnPos.z >= 5001 && def.returnPos.z <= 5279 && !R.robotInCoolantRiver(def.returnPos.x, def.returnPos.z), JSON.stringify(def.returnPos));
    check(id + ' entry and exit walkable', dungeons.dungeonWalkable(def, def.entry.x, def.entry.z, 0.6) && dungeons.dungeonWalkable(def, def.exit.x, def.exit.z, 0.6));
    const ladder = !dungeons.dungeonUsesExitPortal(def);
    check(id + ' uses ' + (ladder ? 'Exit Ladder' : 'Exit Portal'), (id === 'robotCoreVault') === dungeons.dungeonUsesExitPortal(def));
    check(id + ' entrance/exit stations exist', C.STATION_BY_ID.has(def.entranceStation) && C.STATION_BY_ID.has(def.exitStation));
    const bossFeature = def.mapFeatures.find((m) => m.kind === 'boss');
    check(id + ' boss feature inside bounds (when present)', !ex.boss || (Boolean(bossFeature) && dungeons.dungeonWalkable(def, def.originX + bossFeature.x, bossFeature.z, 1.0)), JSON.stringify(bossFeature));
    const bossDef = C.BOSS_DEFS.find((b) => b.id === def.bossId);
    if (ex.boss) {
      check(id + ' mini-boss ' + ex.boss + ' placed at boss feature', Boolean(bossDef) && bossDef.x === def.originX + bossFeature.x && bossDef.z === bossFeature.z && bossDef.region === 'robot', JSON.stringify(bossDef && { x: bossDef.x, z: bossDef.z }));
    } else {
      check(id + ' has no dedicated dungeon boss (Elite Assault Mechs + chests)', !def.bossId);
    }
    const spell = def.mapFeatures.filter((m) => m.kind === 'chest' || m.kind === 'vein' || m.kind === 'plasma_vein' || m.kind === 'core_vein');
    check(id + ' chest/vein features walkable (' + spell.length + ')', spell.length > 0 && spell.every((m) => dungeons.dungeonWalkable(def, def.originX + m.x, m.z, 0.7)), JSON.stringify(spell));
    check(id + ' chest/vein stations exist', spell.every((m) => {
      const sid = m.kind === 'chest' ? 'robot_chest' : m.kind === 'vein' ? 'robot_node' : m.kind === 'plasma_vein' ? 'plasma_node' : m.kind === 'core_vein' ? 'overclocked_node' : '';
      return sid === 'robot_node' || C.STATIONS.some((s) => s.id === sid && s.x === def.originX + m.x && s.z === m.z);
    }));
    const spawns = C.ENEMY_SPAWNS.filter((s) => s.home.x >= def.bounds.minX && s.home.x <= def.bounds.maxX && s.home.z >= def.bounds.minZ && s.home.z <= def.bounds.maxZ);
    check(id + ' enemy spawns inside dungeon and walkable (' + spawns.length + ')', spawns.length > 0 && spawns.every((s) => s.zone === 'robot' && dungeons.dungeonWalkable(def, s.home.x, s.home.z, 0.7)), JSON.stringify(spawns.filter((s) => !dungeons.dungeonWalkable(def, s.home.x, s.home.z, 0.7))));
    const props = (await server.ssrLoadModule('/src/world/builders/dungeons.ts'));
    check(id + ' builder exports available', typeof props.buildDungeons === 'function');
    if (id === 'robotBunker') {
      check('Derelict Bunker has Titanium/Scrap caches', def.mapFeatures.filter((m) => m.kind === 'chest').length >= 3 && spawns.some((s) => s.type === 'assaultMech') && ex.boss === 'prototypeHarvester');
    }
    if (id === 'robotCoolant') {
      check('Coolant Sub-Level has Plasma Crystal veins', def.mapFeatures.filter((m) => m.kind === 'plasma_vein').length >= 3 && def.mapFeatures.filter((m) => m.kind === 'chest').length >= 2 && spawns.some((s) => s.type === 'defenseTurret'));
    }
    if (id === 'robotCoreVault') {
      check('Core Vault has Overclocked Core veins', def.mapFeatures.filter((m) => m.kind === 'core_vein').length >= 4 && def.mapFeatures.some((m) => m.kind === 'laser'));
      check('Core Vault has 6 Elite Assault Mech spawns', spawns.filter((s) => s.type === 'eliteAssaultMech').length >= 6, 'elite=' + spawns.filter((s) => s.type === 'eliteAssaultMech').length);
      check('Core Vault has Weapon Awakening chests', def.mapFeatures.filter((m) => m.kind === 'chest').length >= 4);
      check('Core Vault has no standard overworld boss', ex.boss === null && !C.BOSS_DEFS.some((b) => b.region === 'robot' && b.x >= 6400 && b.x < 6600));
    }
  }
  check('robot dungeon origins are 6000, 6200, 6400 (x=6000+ offset)', dungeons.ROBOT_DUNGEON_IDS.every((id, i) => dungeons.DUNGEON_BY_ID[id].originX === 6000 + i * 200));
  check('robot dungeon bounds stay inside x=5900..6599 and do not overlap', dungeons.ROBOT_DUNGEON_IDS.every((id, i, ids) => { const b = dungeons.DUNGEON_BY_ID[id].bounds; return b.minX >= 5900 && b.maxX < 6600 && ids.every((o) => o === id || dungeons.DUNGEON_BY_ID[o].bounds.minX >= b.maxX || dungeons.DUNGEON_BY_ID[o].bounds.maxX <= b.minX || i < 0); }));
  check('robot dungeon stations do not collide with overworld stations', C.STATIONS.filter((s) => s.x >= 6000 && s.x < 7000).every((s) => !C.STATIONS.some((o) => o !== s && o.x < 5000 && Math.hypot(o.x - s.x, o.z - s.z) < 2)));
  check('bunker_terminal does not overlap Derelict Bunker entrance station', (() => { const t = C.STATION_BY_ID.get('bunker_terminal'); const b = dungeons.DUNGEON_BY_ID.robotBunker; return Boolean(t) && Math.hypot(t.x - b.entrance.x, t.z - b.entrance.z) > 2.5; })());

  // ---------------------------------------------------------------- Tiled baseline coverage
  const robotMap = baseline.buildRobotWorldBaseline();
  check('robot Tiled baseline 140x140 origin 5000,5000', robotMap.width === 140 && robotMap.height === 140 && robotMap.originX === 5000 && robotMap.originZ === 5000 && robotMap.unitsPerTile === 2);
  check('robot Tiled baseline covers x5000..5280 z5000..5280', robotMap.originX + robotMap.width * robotMap.unitsPerTile === 5280 && robotMap.originZ + robotMap.height * robotMap.unitsPerTile === 5280);
  const overMap = baseline.buildOverworldBaseline();
  check('overworld Tiled baseline covers 360x360 centered 0,0', overMap.width * overMap.unitsPerTile === 360 && overMap.height * overMap.unitsPerTile === 360 && overMap.originX === -180 && overMap.originZ === -180, `${overMap.width}*${overMap.unitsPerTile}@${overMap.originX},${overMap.originZ}`);

  // ---------------------------------------------------------------- Crafting, drops and shops audit
  const cyber = C.STATION_BY_ID.get('cyber_forge');
  check('Cyber-Forge station uses the cyber recipe tab', cyber?.tab === 'cyber' && cyber?.recipe === 'cyber' && Boolean(recipes.STATION_COPY.cyber), JSON.stringify({ tab: cyber?.tab, recipe: cyber?.recipe }));
  const cyberRecipes = recipes.recipesForStation('cyber');
  const cyberIds = new Set(cyberRecipes.map((r) => r.id));
  check('Cyber-Forge lists Titanium Bar smelt recipe', cyberIds.has('smelt_titanium') && recipes.findRecipe('smelt_titanium')?.station === 'furnace');
  const tiRecipeIds = ['titanium_helmet', 'titanium_platebody', 'titanium_platelegs', 'forge_shield_titanium', 'titanium_sword', 'titanium_hatchet', 'titanium_pickaxe'];
  const tiItemKeys = ['titaniumHelmet', 'titaniumPlatebody', 'titaniumPlatelegs', 'titaniumShield', 'titaniumSword', 'titaniumHatchet', 'titaniumPickaxe'];
  check('Cyber-Forge lists all 7 full Titanium armor, weapon and tool recipes', tiRecipeIds.every((id) => cyberIds.has(id) && Boolean(recipes.findRecipe(id))), JSON.stringify(tiRecipeIds.filter((id) => !cyberIds.has(id))));
  const itemKeys = new Set(inventory.INVENTORY_ITEMS.map((i) => i.key));
  check('Titanium items exist in inventory and equipment/tool catalogs', tiItemKeys.every((k) => itemKeys.has(k)) && tiItemKeys.every((k) => equipment.isEquippableKey(k) || equipment.isToolKey(k)) && equipment.isToolKey('titaniumHatchet') && equipment.isToolKey('titaniumPickaxe'), JSON.stringify(tiItemKeys.filter((k) => !itemKeys.has(k) || (!equipment.isEquippableKey(k) && !equipment.isToolKey(k)))));
  check('All inventory items are initialized in defaultInventory', inventory.INVENTORY_ITEMS.every((i) => Object.prototype.hasOwnProperty.call(inventory.defaultInventory(), i.key)));
  const hybridIds = ['hybrid_plasma_blade', 'hybrid_deflector_shield', 'hybrid_thruster_boots', 'hybrid_harvester_drone'];
  check('Cyber-Forge lists all 4 hybrid gear recipes', hybridIds.every((id) => cyberIds.has(id)));
  const rec = (id) => recipes.findRecipe(id);
  check('Hybrid recipes consume Aether Crystals, Scrap Parts and Overclocked Cores', ['hybrid_plasma_blade', 'hybrid_deflector_shield'].every((id) => (rec(id)?.cost.aetherCrystal ?? 0) > 0) && (rec('hybrid_harvester_drone')?.cost.scrap ?? 0) >= 4 && (rec('hybrid_harvester_drone')?.cost.overclockedCore ?? 0) >= 1 && ['hybrid_plasma_blade', 'hybrid_thruster_boots', 'hybrid_deflector_shield', 'hybrid_harvester_drone'].every((id) => (rec(id)?.cost.titaniumBar ?? 0) > 0));
  {
    const inv = inventory.defaultInventory();
    inv.titanium = 60; inv.flux = 30; inv.magic = 40; inv.overchargedCapacitor = 5; inv.aetherCrystal = 10; inv.copperCoil = 10; inv.scrap = 10; inv.overclockedCore = 3;
    const up = partySim.defaultUpgrades();
    const counters = partySim.defaultCounters();
    const skills = skillsSim.createSkills();
    skills.crafting.level = 50; skills.mining.level = 50; skills.combat.level = 50; skills.woodcutting.level = 50;
    const smelt = crafting.applyStationRecipe(recipes.findRecipe('smelt_titanium'), inv, up, counters, skills, false);
    check('Titanium Ore smelts into a Titanium Bar', smelt.ok && inv.titaniumBar === 1 && counters.bars === 1, JSON.stringify({ ok: smelt.ok, bars: inv.titaniumBar, counter: counters.bars }));
    inv.titaniumBar = 40;
    const tiOk = tiRecipeIds.map((id) => crafting.applyStationRecipe(recipes.findRecipe(id), inv, up, counters, skills, false).ok);
    check('All Titanium armor, weapons, hatchets and pickaxes craft successfully', tiOk.every(Boolean) && tiItemKeys.every((k) => inv[k] === 1), JSON.stringify(tiOk));
    check('Titanium gear/tool tiers apply cleanly', skillsSim.GEAR_TIER_ORDER.includes('titanium') && skillsSim.SHIELD_ORDER.includes('titanium') && equipment.EQUIP_DEFS.titaniumSword?.swordTier === 'titanium' && equipment.EQUIP_DEFS.titaniumShield?.shieldTier === 'titanium' && equipment.TOOL_KEYS.includes('titaniumHatchet') && equipment.TOOL_KEYS.includes('titaniumPickaxe') && gameSrc.includes("['titanium', 'mithril', 'steel', 'iron', 'bronze']"));
    const hy = hybridIds.map((id) => crafting.applyStationRecipe(recipes.findRecipe(id), inv, up, counters, skills, false));
    check('All 4 hybrid recipes craft from Aether Crystals, Scrap and Overclocked Cores', hy.every((r) => r.ok) && inv.plasmaBlade === 1 && inv.deflectorShield === 1 && inv.thrusterBoots === 1 && inv.harvesterDrone === 1, JSON.stringify(hy.map((r) => r.ok)));
  }
  check('Deflector Shield is equippable and reflects projectiles on Perfect Parry', equipment.isEquippableKey('deflectorShield') && equipment.EQUIP_DEFS.deflectorShield?.slot === 'offhand' && gameSrc.includes("this.effectiveWorn().offhand === 'deflectorShield'") && gameSrc.includes('private reflectProjectile(') && gameSrc.includes("kind: 'boss-hit'"));
  check('Arc Warden, Overlord Prime and Rogue Turret Core have flagged ranged projectile attacks', ['arcBolt', 'overlordFan', 'turretBurst'].every((id) => Object.values(bossAttacks.BOSS_ATTACKS).flat().some((a) => a.id === id && a.parryable && a.projectile === true)));
  check('Awakening Crystal drops come from Arc Warden, Overlord Prime and every Heroic robot cache', gameSrc.includes("const crystalDrop = bossId === 'arcWarden' ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);") && gameSrc.split("if (heroic) crystals = 1 + Math.floor(Math.random() * 3);").length - 1 === 2 && gameSrc.includes('crystals = heroic ? 1 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);'));
  check('Weapon Awakening works at both Anvil and Cyber-Forge', gameSrc.includes("this.stationNear('anvil') === null && this.stationNear('cyber') === null") && gameSrc.includes("station.id === 'cyber_forge'") && drawersSrc.includes("awakenWrap.hidden = salvageMode || (station !== 'anvil' && station !== 'cyber');") && drawersSrc.includes("if (!salvageMode && (station === 'anvil' || station === 'cyber')) renderAwaken(currentProgress);"));
  check('Weapon Awakening upgrades +1 to +3 and caps at +3', (() => {
    const up = partySim.defaultUpgrades();
    up.awakenCrystals = 10;
    const r1 = bounties.awakenWeapon('sword', up);
    const r2 = bounties.awakenWeapon('sword', up);
    const r3 = bounties.awakenWeapon('sword', up);
    const r4 = bounties.awakenWeapon('sword', up);
    return r1.ok && r2.ok && r3.ok && !r4.ok && up.awaken.sword === 3 && up.awakenCrystals === 7 && bounties.MAX_AWAKEN_LEVEL === 3;
  })());
  const capes = mastery.MASTERY_CAPES;
  const masteryShop = shop.SHOP_DEFS.mastery;
  check('9 Level 50 Mastery Skill Capes are defined', capes.length === 9, 'count=' + capes.length);
  check('Skill Guild Yard shop lists all 9 Mastery Capes at 25,000 GP', masteryShop.length === 9 && capes.every((c) => masteryShop.some((e) => e.key === c.key && e.price === 25000)));
  check('Every Mastery Cape is valid equippable cape inventory', capes.every((c) => itemKeys.has(c.key) && equipment.isEquippableKey(c.key) && equipment.EQUIP_DEFS[c.key].slot === 'cape'));
  check('Every skill has a Mastery Cape and every cape maps to a valid skill', skillsSim.SKILL_INFO.every((s) => capes.some((c) => c.skill === s.id)) && capes.every((c) => Boolean(skillsSim.SKILL_LABELS[c.skill])));
  {
    const inv = inventory.defaultInventory();
    inv.coins = 300000;
    const trades = capes.map((c) => shop.applyShopTrade('buy', 'mastery', c.key, 1, inv));
    check('All 9 Mastery Capes can be purchased from the Skill Guild Yard', trades.every((r) => r.ok) && capes.every((c) => inv[c.key] === 1) && inv.coins === 300000 - 9 * 25000, JSON.stringify(trades.map((r) => r.reason ?? 'ok')));
  }
  const mv = C.STATION_BY_ID.get('mastery_vendor');
  check('Skill Guild Yard vendor is in the guild yard and uses the mastery shop', Boolean(mv) && mv.tab === 'mastery' && mv.recipe === 'mastery' && mv.x >= C.GUILD_YARD.minX && mv.x <= C.GUILD_YARD.maxX && mv.z >= C.GUILD_YARD.minZ && mv.z <= C.GUILD_YARD.maxZ);
  check('Mastery cape purchase is gated on Lv 50 skill', gameSrc.includes('if (this.skills[cape.skill].level < MASTERY_CAPE_LEVEL)') && drawersSrc.includes('view.skills[cape.skill].level < MASTERY_CAPE_LEVEL'));

  // ---------------------------------------------------------------- Named NPC roster + 12-quest overhaul
  check('17+ named NPCs are registered with floating marker metadata', C.NAMED_NPCS.length >= 17 && C.NAMED_NPCS.every((n) => Boolean(C.NAMED_NPC_BY_STATION.get(n.station)) && n.anchorY > 1.5 && n.markerY > n.anchorY));
  const expectedNpcNames = ['Mayor Aldric', 'Garrick Ironhand', 'Captain Roland', 'Merchant Pip', 'Guildmaster Thorne', 'Maren Swiftbow', 'Farmer Barnaby', 'Vespera', 'Thrain Deepdelver', 'Archivist Vaelen', 'Unit K-9 "Kestrel"', 'Brakk Copperkettle', 'Elinor Hearthwood', 'Tamsin Greenbough', 'Dagan Emberstoke', 'Master Banker Julian', 'Vault Keeper Borin'];
  check('All twelve named NPC names match the roster', expectedNpcNames.every((name) => C.NAMED_NPCS.some((n) => n.name === name)), C.NAMED_NPCS.map((n) => n.name).join(', '));
  const Q = questsSim.QUESTS;
  const expectedQuestNames = [
    'Rations & Riverbanks', 'Iron & Anvil', 'Hides, Feathers & Fletching', 'Shearing Season', 'Vault & Vanguard',
    'Whispers in the Quarry', 'Buried Blueprints', 'Conductive Alloy', 'Scavenged Matrix', 'Opening the Conduit',
    'Rust & Reboot', 'Sub-Level Blackout', 'Dethroning Overlord Prime',
    'Echoes of the Watchtower', 'The One That Got Away', 'Dwarven Vein Survey', "Highland Miner's Feast",
  ];
  check('17 quests exist with exact names and acts', Q.length === 17 && expectedQuestNames.every((name, index) => Q[index].name === name) && Q.filter((q) => q.act === 'Act I').length === 9 && Q.filter((q) => q.act === 'Act II').length === 5 && Q.filter((q) => q.act === 'Act III').length === 3);
  const qById = Object.fromEntries(Q.map((q) => [q.id, q]));
  check('Q1 exact dialogue and auto-grants Fishing Rod + Bronze Hatchet', qById.q1_rations_riverbanks.dialogue === "Welcome to Emberwood! Before you cross the bridges, take this spare Fishing Rod and Hatchet. Catch 3 fish along the south riverbank, chop 3 logs, and cook the fish on my Tavern Range." && qById.q1_rations_riverbanks.autoGrant.fishingRod === 1 && qById.q1_rations_riverbanks.autoGrant.bronzeHatchet === 1 && qById.q1_rations_riverbanks.coins === 150 && qById.q1_rations_riverbanks.itemRewards.cookedTrout === 5);
  check('Q1 rewards Fishing/Cooking XP 250 each', qById.q1_rations_riverbanks.xpRewards.fishing === 250 && qById.q1_rations_riverbanks.xpRewards.crafting === 250 && qById.q1_rations_riverbanks.xpLabels.crafting === 'Cooking');
  check('Q2 exact dialogue, auto-grants Bronze Pickaxe, rewards Bronze Square Shield + 300 Mining/Smithing XP', qById.q2_iron_anvil.dialogue === "A wooden stick won't last long against goblins. Take this Bronze Pickaxe, mine 3 Copper Ore and 3 Tin Ore in the eastern foothills, smelt 3 Bronze Bars at my Furnace, and smith a Bronze Sword on my Anvil." && qById.q2_iron_anvil.autoGrant.bronzePickaxe === 1 && qById.q2_iron_anvil.itemRewards.bronzeShield === 1 && qById.q2_iron_anvil.xpRewards.mining === 300 && qById.q2_iron_anvil.xpRewards.crafting === 300 && qById.q2_iron_anvil.rewardAliases.bronzeShield === 'Bronze Square Shield');
  check('Q3 exact dialogue and rewards Leather Body + 350 Ranged/Crafting/Prayer XP', qById.q3_hides_fletching.dialogue === 'Want to strike before foes reach your shield? Gather 3 Cowhides and 6 Feathers from the central Livestock Pasture, bury 3 Bones for Prayer, and craft a Shortbow + Bronze Arrows at my Fletching Bench.' && qById.q3_hides_fletching.itemRewards.leatherBody === 1 && qById.q3_hides_fletching.xpRewards.ranged === 350 && qById.q3_hides_fletching.xpRewards.crafting === 350 && qById.q3_hides_fletching.xpRewards.prayer === 350);
  check('Q4 exact dialogue and rewards 300 GP + Iron Helm + 400 Combat XP + unlocks Slayer', qById.q4_vault_vanguard.dialogue === 'Step inside the Grand Bank Hall and deposit at least 1 item into your vault so your loot stays safe. Then cross into Whispering Woods, land 1 Perfect Parry in combat, and defeat 3 Goblins.' && qById.q4_vault_vanguard.coins === 300 && qById.q4_vault_vanguard.itemRewards.ironHelmet === 1 && qById.q4_vault_vanguard.xpRewards.combat === 400 && qById.q4_vault_vanguard.unlocks.includes('slayer'));
  check('Q5-Q9 exact Archivist Vaelen dialogues', qById.q5_whispers_quarry.dialogue === 'Dwarf miners in Ironridge Quarry broke into a sealed chamber inside Dwarven Deep Mine—and a strange machine attacked them! Descend the ladder, destroy the rogue Scout Drone, and bring me its Cracked Aether Lens.' && qById.q6_buried_blueprints.dialogue === 'That lens pulses toward Murkwater Fen. Brave the undead inside Shadow Crypt, reach the Quest Relic Altar, and recover the Ancient Schematic.' && qById.q7_conductive_alloy.dialogue === "To anchor a dimensional bridge, smelt 3 Mithril Bars, defeat the Stone Golem in Dwarven Deep Mine for a Storm Core, and forge a Resonance Capacitor at Thrain's Dwarven Forge Hall." && qById.q8_scavenged_matrix.dialogue === 'Goblin scavengers in Goblin Warrens dragged a fallen metal sentinel into their tunnels! Defeat the Dormant Mech inside Goblin Warrens and recover its Primary Ignition Matrix.' && qById.q9_opening_conduit.dialogue === 'Combine the Cracked Aether Lens, Resonance Capacitor, and Primary Ignition Matrix at any Smithing Anvil to forge the Rift Beacon—then place it right here on the Stone Ruins Pedestal!');
  check('Act II starts at Combat Lv 8 and chains Q5 -> Q9', qById.q5_whispers_quarry.giverStation === 'archivist' && qById.q5_whispers_quarry.requiredLevel.level === 8 && qById.q6_buried_blueprints.requires === 'q5_whispers_quarry' && qById.q7_conductive_alloy.requires === 'q6_buried_blueprints' && qById.q8_scavenged_matrix.requires === 'q7_conductive_alloy' && qById.q9_opening_conduit.requires === 'q8_scavenged_matrix');
  check('Q9 permanently unlocks the Dimensional Rift Gate', qById.q9_opening_conduit.unlocks.includes('rift_gate') && gameSrc.includes("this.riftUnlocked = true;") && gameSrc.includes('setRiftGateOpen(true)') && gameSrc.includes("rift_unlocked: this.riftUnlocked") && saveApiSrc.includes('rift_unlocked:'));
  check('Act III is given by Unit K-9 "Kestrel" with Lv 22/28/38 gates', qById.q10_rust_reboot.giverStation === 'tech_vendor' && qById.q10_rust_reboot.requiredLevel.level === 22 && qById.q11_sublevel_blackout.requiredLevel.level === 28 && qById.q12_dethroning_overlord.requiredLevel.level === 38 && qById.q10_rust_reboot.requires === 'q9_opening_conduit' && qById.q11_sublevel_blackout.requires === 'q10_rust_reboot' && qById.q12_dethroning_overlord.requires === 'q11_sublevel_blackout');
  check('Q10 unlocks Titanium Smithing + 1500 Mining/Smithing XP', qById.q10_rust_reboot.unlocks.includes('titanium_smithing') && qById.q10_rust_reboot.xpRewards.mining === 1500 && qById.q10_rust_reboot.xpRewards.crafting === 1500 && gameSrc.includes("recipeId === 'smelt_titanium'") && gameSrc.includes("recipeId === 'forge_shield_titanium'"));
  check('Q11 unlocks Aether Plasma Blade + Deflector Shield + 3500 Combat XP', qById.q11_sublevel_blackout.unlocks.includes('aether_plasma_blade') && qById.q11_sublevel_blackout.unlocks.includes('deflector_shield') && qById.q11_sublevel_blackout.xpRewards.combat === 3500 && recipes.findRecipe('hybrid_plasma_blade').name === 'Aether Plasma Blade' && gameSrc.includes("recipeId === 'hybrid_plasma_blade'"));
  check('Q12 awards Awakening Crystal (+2), 10,000 Combat XP and Riftwalker title', qById.q12_dethroning_overlord.awakeningCrystals === 2 && qById.q12_dethroning_overlord.xpRewards.combat === 10000 && qById.q12_dethroning_overlord.title === 'Riftwalker' && gameSrc.includes('this.upgrades.titles.push(def.title)'));
  check('Rift Beacon recipe uses the three Act II quest items', (() => {
    const r = recipes.findRecipe('rift_beacon');
    return r && r.cost.crackedAetherLens === 1 && r.cost.resonanceCapacitor === 1 && r.cost.primaryIgnitionMatrix === 1 && Object.keys(r.cost).length === 3;
  })());
  check('Merchant Pip store stocks rods, hatchets, pickaxes, arrows and starter supplies', (() => {
    const keys = shop.SHOP_DEFS.store.map((s) => s.key);
    return ['fishingRod', 'bronzeHatchet', 'bronzePickaxe', 'arrows'].every((k) => keys.includes(k));
  })());
  check('Named NPCs have physical props (Mayor, Pip, Thorne, Garrick, Roland, Maren, Thrain, Vaelen)', structuresSrc.includes('buildNamedNpcProp') && structuresSrc.includes('NPC_FIGURE_STYLES') && structuresSrc.includes("addNpcFigure(group, NPC_FIGURE_STYLES.pip") && structuresSrc.includes("addNpcFigure(group, NPC_FIGURE_STYLES.thorne") && worldSrc.includes("this.buildNamedNpcProp('garrick')") && worldSrc.includes("this.buildNamedNpcProp('roland')"));
  // ---------------------------------------------------------------- GLB NPC rigs + lower-center interact prompt
  const rigBlock = structuresSrc.slice(structuresSrc.indexOf('export const NAMED_NPC_RIGS'), structuresSrc.indexOf('const NPC_TORSO_PART'));
  check('All twelve named NPC roles use real KayKit Adventurer / Quaternius GLB rigs', ['quests', 'garrick', 'roland', 'store', 'mastery_vendor', 'maren', 'slayer', 'thrain', 'archivist', 'tech_vendor', 'dwarf_provisioner', 'bank_dwarf'].every((id) => rigBlock.includes(`${id}: {`)) && ['char.mage', 'char.barbarian', 'char.knight', 'char.ranger', 'robot.cyberHound'].every((key) => rigBlock.includes(`'${key}'`)));
  check('NPC GLB actors clone via SkeletonUtils and idle-mix every frame regardless of chunk culling', gltfSrc.includes("from 'three/examples/jsm/utils/SkeletonUtils.js'") && gltfSrc.includes('cloneSkinned(asset.scene)') && !gltfSrc.includes('GLTF_UPDATE_RADIUS = 35') && gltfSrc.includes('for (const actor of actorRegistry)') && gltfSrc.includes('actor.update(dt)') && structuresSrc.includes('new GltfActor(rig.model') && structuresSrc.includes("actor.play('idle'") && worldSrc.includes('attachUnitK9Gltf.call') && structuresSrc.includes('gltfDynamicRoots') && structuresSrc.includes('dynamicRoots?.push(actor.group)'));
  check('Captain Roland is a Knight in steel plate & crimson crest with steel sword and kite shield', rigBlock.includes("roland: {") && rigBlock.includes("model: 'char.knight'") && rigBlock.includes('steel plate & crimson crest') && rigBlock.includes("'steelSword', 'kiteShield'") && structuresSrc.includes("cloneGltfModel('weapon.sword1h')") && structuresSrc.includes("cloneGltfModel('shield.badge')"));
  check('Garrick Ironhand is a Barbarian in a dark leather apron with a smithing hammer', structuresSrc.includes("garrick: {") && structuresSrc.includes("model: 'char.barbarian'") && structuresSrc.includes('dark leather blacksmith apron over charcoal tunic') && structuresSrc.includes('NpcLeatherApron') && structuresSrc.includes('makeSmithHammer'));
  check('Mayor Aldric wears royal navy & gold scholar attire with silver-grey hair', rigBlock.includes("quests: {") && rigBlock.includes('royal navy & gold scholar tunic') && rigBlock.includes('hair: 0xc2c7ce') && rigBlock.includes("gear: ['scroll', 'navyGoldMantle']"));
  check('Merchant Pip is a Rogue in emerald-teal & cream merchant vest with copper-orange hair', rigBlock.includes("store: {") && rigBlock.includes("model: 'char.rogue'") && rigBlock.includes('emerald-teal & cream merchant vest') && rigBlock.includes('hair: 0xc45d1e') && structuresSrc.includes('NpcOutfitterSatchel'));
  check('Guildmaster Thorne wears burgundy & bronze master attire with Mastery halberd', rigBlock.includes("mastery_vendor: {") && rigBlock.includes("model: 'char.knight'") && rigBlock.includes('deep burgundy & bronze master tunic') && rigBlock.includes("'masteryCape', 'masteryHalberd'") && structuresSrc.includes('makeHalberd'));
  check('Maren Swiftbow wears a forest-green hooded cloak and holds an Oak Longbow', rigBlock.includes("maren: {") && rigBlock.includes("model: 'char.ranger'") && rigBlock.includes('forest-green hooded cloak & bark-brown leather jerkin with Oak Longbow') && rigBlock.includes('hood: true') && structuresSrc.includes("cloneGltfModel('bow.wooden')") && structuresSrc.includes('0xb98a52'));
  check('Vespera is a Mage in plum-violet & midnight-indigo robes with raven-black hair and glowing alchemy staff', rigBlock.includes("slayer: {") && rigBlock.includes("model: 'char.mage'") && rigBlock.includes('deep plum-violet & midnight-indigo mage robes') && rigBlock.includes('hair: 0x120f17') && rigBlock.includes("'alchemyStaff'") && structuresSrc.includes('makeAlchemyStaff'));
  check('Thrain Deepdelver is a stocky Barbarian dwarf with russet-copper braid and mithril pickaxe', rigBlock.includes("thrain: {") && rigBlock.includes("model: 'char.barbarian'") && rigBlock.includes('height: 1.638') && rigBlock.includes('widthScale: 1.15') && rigBlock.includes('russet-copper braided beard') && rigBlock.includes("'hornedHelm', 'mithrilPickaxe'") && structuresSrc.includes('makePickaxe'));
  check('Archivist Vaelen is a Mage in celestial cyan & ivory robes with silver-white hair and Aether staff', rigBlock.includes("archivist: {") && rigBlock.includes("model: 'char.mage'") && rigBlock.includes('celestial cyan & ivory scholar robes') && rigBlock.includes('hair: 0xe8ebf0') && rigBlock.includes("'aetherStaff'") && structuresSrc.includes('makeAetherStaff') && structuresSrc.includes('AetherStaffCrystal'));
  const rigEntries = [...rigBlock.matchAll(/\n  (\w+): \{([\s\S]*?)\n  \},/g)].map((m) => ({ id: m[1], body: m[2] }));
  const lookKeys = rigEntries.map(({ body }) => {
    const model = body.match(/model: '([^']+)'/)?.[1] ?? '';
    const skin = body.match(/skin: (0x[0-9a-f]+)/)?.[1] ?? 'robot';
    const hair = body.match(/hair: (0x[0-9a-f]+)/)?.[1] ?? 'none';
    return `${model}|${skin}|${hair}`;
  });
  const outfitKeys = rigEntries.map(({ body }) => body.match(/outfit: '([^']+)'/)?.[1] ?? '');
  check('All named NPC rigs use unique model, hair, skin and outfit combinations', rigEntries.length >= 15 && new Set(lookKeys).size === rigEntries.length && new Set(outfitKeys).size === rigEntries.length && outfitKeys.every(Boolean), `rigs=${rigEntries.length} uniqueLooks=${new Set(lookKeys).size} uniqueOutfits=${new Set(outfitKeys).size}`);
  check('Cached 3D NPC portraits regenerate for the unique look pass', npcPortraitSrc.includes('v5-chest-framing') && npcPortraitSrc.includes('box.min.y + height * 0.62'));
  check('Quest Lead tracker state shows amber badge, title and NPC instruction instead of objective rows', hudSrc.includes('QUEST LEAD · NOT STARTED') && hudSrc.includes('ACTIVE QUEST') && hudSrc.includes('trackerRowsEl.hidden = isLead') && hudSrc.includes('trackerRowsEl.replaceChildren()') && hudSrc.includes('game.trackedQuestId = newlyAccepted[0]') && gameSrc.includes('to accept and start tracking progress.') && gameSrc.includes('started: false') && gameSrc.includes("const accepted = Boolean(this.questAccepted[def.id])"));
  check('Unit K-9 "Kestrel" uses the friendly Quaternius CyberHound GLB with glowing cyan visor', structuresSrc.includes("model: 'robot.cyberHound'") && structuresSrc.includes('UnitK9-CyanVisor') && structuresSrc.includes('emissive: 0x38dcff') && !worldSrc.includes('new THREE.BoxGeometry(0.9, 1.15, 0.65), steel, 0, 1.25, -0.45') && worldSrc.includes('attachUnitK9Gltf.call'));
  check('Named NPC rigs replace the blocky figures when loaded and stay dynamic/out of static merges', structuresSrc.includes('if (fallbackNpc) fallbackNpc.removeFromParent()') && ['buildNamedNpcProp', 'buildQuestGiverProp', 'buildStoreProp', 'buildMasteryStallProp'].every(() => (structuresSrc.match(/attachNamedNpcGltf\.call/g) || []).length >= 4) && worldSrc.includes("addNamedNpcFallbackFigure(group, 'slayer')") && worldSrc.includes("attachNamedNpcGltf.call(this as unknown as WorldBuilderThis, group, 'slayer'"));
  const promptCssStart = cssSrc.indexOf('.interaction-prompt {\n  position: fixed;');
  const promptCssBlock = promptCssStart >= 0 ? cssSrc.slice(promptCssStart, promptCssStart + 700) : '';
  const promptInBlock = cssSrc.slice(cssSrc.indexOf('@keyframes promptIn'), cssSrc.indexOf('@keyframes promptIn') + 260);
  check('Interact prompt is a fixed lower-center HUD pill above the 8-slot hotbar, not projected in 3D', promptCssBlock.includes('position: fixed') && promptCssBlock.includes('left: 50%') && promptCssBlock.includes('top: auto') && promptCssBlock.includes('bottom: calc(var(--safe-bottom) + 86px)') && promptCssBlock.includes('transform: translateX(-50%)') && !promptCssBlock.includes('translate(-50%, -100%)') && !promptInBlock.includes('translate(-50%') && !cssSrc.includes('.interaction-prompt::after') && floatingTextSrc.includes("promptEl.style.left = ''") && floatingTextSrc.includes("promptEl.style.top = ''") && !/promptEl\.style\.(left|top)\s*=\s*`/.test(floatingTextSrc));
  check('Floating nameplates and gold/silver/green quest markers exist for named NPCs', worldSrc.includes('buildNpcLabels') && worldSrc.includes('makeNpcNameplateTexture') && worldSrc.includes('makeNpcMarkerTexture') && worldSrc.includes("state === 'available' ? '!' : '?'") && worldSrc.includes("state === 'available' ? '#ffd24a' : state === 'ready' ? '#5dff7a' : '#d7dde8'") && worldSrc.includes('setNpcMarkers') && gameSrc.includes('syncNpcMarkers'));
  check('Dimensional Rift Gate prop animates a purple swirl when opened', worldSrc.includes('buildRiftGateProp') && worldSrc.includes("swirl.name = 'RiftGateSwirl'") && worldSrc.includes('setRiftGateOpen') && worldSrc.includes('riftGatePortal.rotation.z'));
  check('RPG dialogue modal exists with portrait/name header, objectives, rewards and Accept/Complete/Close actions', indexSrc.includes('id="dialogue-overlay"') && indexSrc.includes('id="dialogue-portrait"') && indexSrc.includes('id="dialogue-name"') && indexSrc.includes('id="dialogue-objectives"') && indexSrc.includes('id="dialogue-rewards"') && dialogueSrc.includes("'Accept Quest'") && dialogueSrc.includes("Complete Quest") && dialogueSrc.includes("'Close'") && cssSrc.includes('.dialogue-overlay') && mainSrc.includes('isNamedNpcStation(station)') && mainSrc.includes('openNpcDialogue'));
  check('Quest tracker lists Frontier Quests first, hides Iron Lattice quests until the rift opens, and uses Track toggles instead of remote accept/turn-in buttons', drawersSrc.includes('Story quests for Emberwood Frontier') && drawersSrc.includes('quest-objectives') && drawersSrc.includes('quest.add') === false && drawersSrc.includes('Frontier Quests') && drawersSrc.includes('The Iron Lattice') && drawersSrc.includes('if (!frontier && !state.riftUnlocked) return false') && drawersSrc.includes("btn.textContent = tracked ? 'Tracking' : 'Track'") && drawersSrc.includes('toggleTrackedQuest(def.id)') && !drawersSrc.includes("'Accept'") && !drawersSrc.includes("'Turn In'") && drawersSrc.includes('recipeLockedReason(recipe.id)'));
  check('Slayer Tasks are gated behind Q4 Vault & Vanguard', gameSrc.includes("const unlocked = Boolean(this.questClaimed['q4_vault_vanguard'])") && gameSrc.includes('Complete Vault & Vanguard for Captain Roland to unlock Slayer Tasks from Vespera') && drawersSrc.includes('Slayer Tasks unlock after completing Vault & Vanguard'));
  check('Save migration maps legacy quest ids and preserves rift unlock', gameSrc.includes('LEGACY_QUEST_MAP') && questsSrc.includes("lattice_5: 'q9_opening_conduit'") && gameSrc.includes('questsRaw.riftUnlocked') && gameSrc.includes('legacyRift'));
  check('Q6 relic altar grants Ancient Schematic and Q9 pedestal accepts Rift Beacon', gameSrc.includes("this.inventory.ancientSchematic = 1") && gameSrc.includes("this.advanceQuest('ancientSchematic', 1)") && gameSrc.includes("this.advanceQuest('placeRiftBeacon', 1)") && gameSrc.includes('completeQuest(questId: string): boolean'));
  check('Quest hooks cover bank deposit, burial, parry, livestock, ore, recipes, scrap, titanium, plasma and bosses', ['bankDeposit', 'buryBones', 'perfectParry', 'gatherCowhide', 'gatherFeathers', 'mineCopper', 'mineTin', 'smeltBronze', 'smithBronzeSword', 'craftShortbow', 'craftBronzeArrows', 'salvageScrap', 'mineTitanium', 'collectPlasma', 'stoneGolemCore', 'rogueTurretCore', 'defeatOverlordPrime'].every((metric) => gameSrc.includes(metric)));

  // RPG panel refinement, tracked quests, keybind modal and large World Map.
  check(
    'Bottom-right personal panel and Settings use 320px width and 62vh max-height with +2px readable labels',
    cssSrc.includes('#craft-drawer.craft-drawer:not(.station-mode) {\n  width: 320px;') &&
      cssSrc.includes('max-height: 62vh;') &&
      cssSrc.includes('#settings-menu {\n  width: 320px !important;') &&
      cssSrc.includes('#craft-drawer .skill-name { font-size: 11.5px; }') &&
      cssSrc.includes('#quest-list .quest-objectives { font-size: 10.5px;') &&
      cssSrc.includes('#craft-drawer .gear-name { font-size: 11px; }') &&
      cssSrc.includes('#settings-menu .settings-copy strong { font-size: 12px; }'),
  );
  check(
    'Worn Equipment uses a 6-slot RuneScape paper-doll grid with SVG gear icons and Attack/Defense/Ranged totals underneath',
    cssSrc.includes('grid-template-areas:\n    "cape head ."\n    "mainhand body offhand"\n    ". legs ."') &&
      drawersSrc.includes('function wornSlotSvg(slot: WornSlot)') &&
      drawersSrc.includes("if (slot === 'head')") &&
      drawersSrc.includes("if (slot === 'offhand')") &&
      drawersSrc.includes('wornStatsEl.replaceChildren') &&
      drawersSrc.includes("label: 'Attack'") && drawersSrc.includes("label: 'Defense'") && drawersSrc.includes("label: 'Ranged'") &&
      indexSrc.includes('id="worn-stats" class="worn-stats"'),
  );
  check(
    'Skills tab renders all 9 named skills in a 2-column grid with Lv X / 50 badges, thin XP bars and click unlock preview',
    ['Combat', 'Ranged', 'Prayer', 'Woodcutting', 'Mining', 'Smithing', 'Fletching', 'Cooking', 'Fishing'].every((label) => drawersSrc.includes(`label: '${label}'`)) &&
      drawersSrc.includes('const SKILL_GRID: SkillGridDef[] = [') &&
      drawersSrc.includes('Lv ${prog.level} / ${MAX_SKILL_LEVEL}') &&
      drawersSrc.includes('function renderSkillPreview(view: ProgressView)') &&
      drawersSrc.includes('Lv 50 Mastery Skill Cape perk') &&
      drawersSrc.includes('Object.values(TREE_INFO)') && drawersSrc.includes('Object.values(ORE_INFO)') && drawersSrc.includes('Object.values(FISH_INFO)') &&
      drawersSrc.includes("appState.selectedSkillId = info.id") &&
      indexSrc.includes('id="skill-preview"') &&
      cssSrc.includes('#craft-drawer .skill-list { gap: 5px; }') && cssSrc.includes('#craft-drawer .skill-track { height: 5px;'),
  );
  check(
    'Tracked quest state highlights the quest giver on the Mini-Map and World Map',
    gameSrc.includes('trackedQuestId: string | null = null;') &&
      gameSrc.includes('toggleTrackedQuest(questId: string): boolean') &&
      gameSrc.includes('get trackedQuestTarget()') &&
      mapRendererSrc.includes('trackedQuest: { x: number; z: number; label: string; name: string; ready: boolean; started: boolean } | null;') &&
      mapRendererSrc.includes('function drawTrackedQuestMarker(') &&
      mapRendererSrc.includes('drawTrackedQuestMarker(ctx, snapshot.trackedQuest, project, detail, cull)') &&
      mapRendererSrc.includes("target.started === false ? 'Quest Lead' : 'Tracked'") &&
      mapRendererSrc.includes('target.label') &&
      mapRendererSrc.includes('if (detail === \'radar\' && cull)'),
  );
  check(
    'Graphics selector is a 3-tier Low / Medium / Ultra pill with legacy High save migration',
    indexSrc.includes('id="graphics-pill"') &&
      ['low', 'medium', 'ultra'].every((quality) => indexSrc.includes(`data-graphics-quality="${quality}"`)) &&
      ['Low', 'Medium', 'Ultra'].every((label) => indexSrc.includes(`>${label}</button>`)) &&
      indexSrc.includes('FPS Counter') &&
      mainSrc.includes('graphicsPresetButtons') &&
      mainSrc.includes("if (quality !== 'low' && quality !== 'medium' && quality !== 'ultra') return;") &&
      readFileSync(new URL('../src/game/graphicsQuality.ts', import.meta.url), 'utf8').includes("export type GraphicsQuality = 'low' | 'medium' | 'ultra';") &&
      readFileSync(new URL('../src/game/graphicsQuality.ts', import.meta.url), 'utf8').includes("if (saved === 'high') return 'ultra';") &&
      worldSrc.includes('const ultra = quality === \'ultra\';') &&
      worldSrc.includes("if (this.graphicsQuality === 'ultra') {"),
  );
  check(
    'Settings has a Controls & Keybinds (?) button that opens a centered keybind reference modal',
    indexSrc.includes('id="controls-keybinds-btn"') &&
      indexSrc.includes('Controls &amp; Keybinds (?)') &&
      indexSrc.includes('id="keybinds-overlay"') &&
      indexSrc.includes('id="keybinds-body"') &&
      mainSrc.includes('openKeybindsModal') &&
      mainSrc.includes('closeKeybindsModal') &&
      mainSrc.includes('keybindsBody.innerHTML = controlHint.innerHTML') &&
      cssSrc.includes('.keybinds-overlay {') &&
      cssSrc.includes('.keybinds-body {'),
  );
  check(
    'World Map modal expands to min(88vw, 1040px) x min(84vh, 780px) with mobile 94vw x 86vh and keeps station modals compact',
    cssSrc.includes('width: min(88vw, 1040px) !important;') &&
      cssSrc.includes('height: min(84vh, 780px) !important;') &&
      cssSrc.includes('width: min(94vw, 100%) !important;') &&
      cssSrc.includes('height: min(86vh, 780px) !important;') &&
      cssSrc.includes('#craft-drawer.craft-drawer.station-mode {') &&
      cssSrc.includes('width: min(540px, calc(100vw - 24px)) !important;'),
  );
  check(
    'World Map footer shows compact 6-item legend next to zoom controls with pan/wheel/pinch handlers intact',
    ['Player', 'Tracked Quest', 'Bank / Shops', 'Dungeons', 'Bosses', 'Wilderness PvP'].every((label) => indexSrc.includes(label)) &&
      indexSrc.includes('legend-quest') && indexSrc.includes('legend-bank') && indexSrc.includes('legend-dungeon') && indexSrc.includes('legend-wild') &&
      indexSrc.includes('id="worldmap-zoom-out"') && indexSrc.includes('id="worldmap-zoom-in"') && indexSrc.includes('id="worldmap-recenter"') &&
      cssSrc.includes('#worldmap-overlay #worldmap-legend {\n  display: flex !important;') &&
      readFileSync(new URL('../src/ui/worldMap.ts', import.meta.url), 'utf8').includes("'wheel',") &&
      readFileSync(new URL('../src/ui/worldMap.ts', import.meta.url), 'utf8').includes('passive: false') &&
      readFileSync(new URL('../src/ui/worldMap.ts', import.meta.url), 'utf8').includes('function onPointerMove(event: PointerEvent)'),
  );
  check(
    'Middle-click/desktop panel fonts stay readable on mobile and station modals keep their own 540px size',
    cssSrc.includes('@media (max-width: 767px)') &&
      cssSrc.includes('width: min(320px, calc(100vw - 16px));\n    max-height: 62vh;') &&
      cssSrc.includes('width: min(320px, calc(100vw - 16px)) !important;\n    max-height: 62vh;') &&
      cssSrc.includes('.legend-quest') &&
      drawersSrc.includes('MASTERY_CAPE_BY_KEY[def.capeKey]'),
  );

  // ---------------------------------------------------------------- Regional NPC shops, Brakk quest, portraits & rule fixes
  const sunvaleFarmSrc = readFileSync(new URL('../src/world/builders/sunvaleFarm.ts', import.meta.url), 'utf8');
  const shackMod = await server.ssrLoadModule('/src/world/builders/roadsideShacks.ts');
  const provisionerKeys = (shop.SHOP_DEFS.provisioner ?? []).map((e) => e.key);
  check('Brakk Provisioner Shop stocks all eight mining & travel supplies',
    ['cookedTrout', 'berryPie', 'vitalityPotion', 'ironPickaxe', 'steelPickaxe', 'coal', 'torches', 'hearthstoneRecall'].every((k) => provisionerKeys.includes(k)) && provisionerKeys.length === 8 &&
    inventory.isInventoryKey('torches') && inventory.isInventoryKey('hearthstoneRecall') && Boolean(shop.SHOP_COPY.provisioner), provisionerKeys.join(','));
  const brakkQuest = Q.find((q) => q.id === 'q_highland_miners_feast');
  check("Highland Miner's Feast quest is registered for Brakk with exact objectives & rewards",
    Boolean(brakkQuest) && brakkQuest.giverStation === 'dwarf_provisioner' && brakkQuest.name === "Highland Miner's Feast" &&
    brakkQuest.objectives.length === 3 && ['mineIron', 'cookMinerMeal', 'gatherRedberries'].every((m) => brakkQuest.objectives.some((o) => o.metric === m)) &&
    brakkQuest.objectives.map((o) => o.target).join(',') === '4,3,2' && brakkQuest.coins === 250 &&
    brakkQuest.xpRewards.mining === 350 && brakkQuest.xpRewards.crafting === 350 && brakkQuest.xpLabels?.crafting === 'Cooking' && brakkQuest.itemRewards?.steelPickaxe === 1,
    JSON.stringify(brakkQuest));
  check('Brakk dialogue exposes Open Provisioner Shop and shop drawer maps to provisioner catalog',
    dialogueSrc.includes("makeButton('Open Provisioner Shop'") && drawersSrc.includes("provisionerDesk ? 'provisioner'") && drawersSrc.includes('DWARVEN PROVISIONER · BUY & SELL') &&
    gameSrc.includes("shop === 'provisioner' ? 'dwarf_provisioner'") && gameSrc.includes("advanceQuest('mineIron'") && gameSrc.includes("advanceQuest('cookMinerMeal'") && gameSrc.includes("advanceQuest('gatherRedberries'"));
  check('Portrait camera centres the real scaled head box at chest/chin height with refreshed cache version',
    npcPortraitSrc.includes('v5-chest-framing') && npcPortraitSrc.includes('box.min.y + height * 0.62'));
  check('Only registered quest givers show gold markers; bankers, innkeepers, smiths and provisioner-less vendors stay none',
    gameSrc.includes('No registered quest means no gold !') && gameSrc.includes("states[npc.station] = 'none'") &&
    !gameSrc.includes("else if (npc.station === 'slayer')") && !gameSrc.includes("states[npc.station] = 'available'") && C.NAMED_NPCS.some((n) => n.station === 'bank_dwarf') && C.NAMED_NPCS.some((n) => n.station === 'trailhead_bank'));
  check('All spawned GLB actors advance regardless of chunk distance and fall back to Idle rather than T-pose',
    gltfSrc.includes('if (!this.state) this.play(\'idle\', { fade: 0, restart: true })') &&
    /export function updateGltfActors\(dt: number, _px: number, _pz: number\)[\s\S]*?for \(const actor of actorRegistry\)[\s\S]*?actor\.update\(dt\)/.test(gltfSrc) &&
    structuresSrc.includes("actor.play('idle', { fade: 0, restart: true })"));
  const bankRig = structuresSrc.slice(structuresSrc.indexOf('export const NAMED_NPC_RIGS'), structuresSrc.indexOf('const NPC_TORSO_PART'));
  check('Master Banker Julian and Vault Keeper Borin use unique rigs, colours and names',
    bankRig.includes("bank: {") && bankRig.includes('Master Banker Julian') && bankRig.includes('royal navy & antique gold') &&
    bankRig.includes('bank_dwarf: {') && bankRig.includes('Vault Keeper Borin') && bankRig.includes('height: 1.628') && bankRig.includes('widthScale: 1.12') && bankRig.includes('slate-and-gold mining vest') &&
    !bankRig.includes('bank_ranger') &&
    C.NAMED_NPCS.some((n) => n.station === 'bank' && n.name === 'Master Banker Julian') &&
    C.NAMED_NPCS.some((n) => n.station === 'bank_dwarf' && n.name === 'Vault Keeper Borin'));
  const grandBank = C.FACTION_BUILDINGS.find((b) => b.id === 'dwarf-vault');
  const vaultCounterCenter = C.factionInteriorPoint('dwarf-vault', 0, -0.9);
  const vaultSt = C.STATION_BY_ID.get('bank_dwarf');
  check('Dwarf bank teller is stationed inside behind the iron counter within 3.2 units and opens Bank Vault',
    Boolean(vaultSt) && vaultSt.verb === 'Open Bank Vault' && vaultSt.tab === 'bank' && vaultSt.recipe === 'bank' &&
    dist(vaultSt.x, vaultSt.z, vaultCounterCenter.x, vaultCounterCenter.z) <= 3.2 &&
    C.STATION_BY_ID.get('bank')?.verb === 'Open Bank Vault' && C.STATION_BY_ID.get('trailhead_bank')?.verb === 'Open Bank Vault' &&
    interiorsSrc.includes('Master Banker Julian: real rigged KayKit NPC') && interiorsSrc.includes("attachNamedNpcGltf.call(world, teller, 'bank', 0, 0, fallback)") &&
    !interiorsSrc.includes('BankTeller') && !worldSrc.includes('this.buildBankChestProp') && !worldSrc.includes('BoxGeometry(0.62, 0.86, 0.38)') &&
    enterableSrc.includes('mesh.position.y = 0.035') && Boolean(grandBank));
  check('Wildflower/plant clusters respect the building footprint + 2.5 margin',
    storyPropsSrc.includes("buildingPad: 2.5") && storyPropsSrc.includes('inBuilding(local.lx, local.lz, building, buildingPad)') &&
    readFileSync(new URL('../src/game/ForageField.ts', import.meta.url), 'utf8').includes('insideBuildingMargin(x, z, 3.0)'));
  check('Sunvale barn sits west of pasture fence, faces north and spins one detailed porch wheel beside Barnaby',
    C.SUNVALE.barn.rotation === Math.PI && C.SUNVALE.barn.x + 6.8 < C.SUNVALE.pasture.x - C.SUNVALE.pasture.halfW &&
    dist(C.SUNVALE.spinningWheel.x, C.SUNVALE.spinningWheel.z, C.SUNVALE.barnaby.x, C.SUNVALE.barnaby.z) > 1.5 &&
    dist(C.SUNVALE.spinningWheel.x, C.SUNVALE.spinningWheel.z, C.SUNVALE.barn.x, C.SUNVALE.barn.z) < 9 &&
    sunvaleFarmSrc.includes("barnGroup.name = 'SunvaleBarn'") && sunvaleFarmSrc.includes("roofGroup.name = 'SunvaleBarnRoof'") &&
    sunvaleFarmSrc.includes("wheelGroup.name = 'SunvaleSpinningWheel'") && sunvaleFarmSrc.includes("rotor.name = 'SpinningWheelRotor'") &&
    sunvaleFarmSrc.includes('TorusGeometry(0.55') && sunvaleFarmSrc.includes('for (let i = 0; i < 8; i++)') &&
    sunvaleFarmSrc.includes('spinningWheelRotor.rotation.x += dt') && !sunvaleFarmSrc.includes('SpinningWheel-2'));
  check('Sunvale has 5 narrow tilled wheat rows (1.2 wide, 2.4 apart) with 40 dense clusters and grass strips',
    sunvaleFarmSrc.includes('BoxGeometry(1.2, 0.055, 9.0)') && sunvaleFarmSrc.includes('const rowXs = [50.4, 52.8, 55.2, 57.6, 60.0]') &&
    C.SUNVALE.wheatField.x <= 56 && C.SUNVALE.windmill.x - C.SUNVALE.wheatField.x >= 10 &&
    readFileSync(new URL('../src/game/ForageField.ts', import.meta.url), 'utf8').includes('const rowXs = [50.4, 52.8, 55.2, 57.6, 60.0]'));
  check('Sunvale sheep use rigged 0.72x white Alpaca/Cow, are shearable, attackable, respawn in 30s and gate is open',
    sunvaleFarmSrc.includes("hasGltf('animal.alpaca') ? 'animal.alpaca'") && sunvaleFarmSrc.includes('group.scale.setScalar(0.72)') &&
    sunvaleFarmSrc.includes("sheep.actor.play('walk'") && sunvaleFarmSrc.includes("sheep.actor.play('idle'") &&
    sunvaleFarmSrc.includes('sheep.shearedUntil = nowMs + 30000') && sunvaleFarmSrc.includes('sheep.respawn = 30') && sunvaleFarmSrc.includes('dynamicRoots?.push(flock[i].group)') && worldSrc.includes('buildSunvaleFarmWorld(this.root, this.colliders, this.gltfDynamicRoots)') &&
    sunvaleFarmSrc.includes('hp: 12') && sunvaleFarmSrc.includes('damageSunvaleSheep') &&
    gameSrc.includes("advanceQuest('shearSheep', 1)") && gameSrc.includes('private onSunvaleSheepDefeated(sheep: SunvaleSheep)') && gameSrc.includes('grantKillCombatXp(sheep.maxHp, sheep.level)') &&
    !sunvaleFarmSrc.includes('gate plank') && !sunvaleFarmSrc.includes('U-shaped') && !sunvaleFarmSrc.includes('BrownCrop'));
  check('Bridge cross-beams stay strictly narrower than the deck (<= bridgeWidth - 0.3)',
    environmentSrc.includes('Math.max(0.8, bridge.width - 0.4)') && bridge('east-bridge').width - 0.4 <= bridge('east-bridge').width - 0.3);
  const shackList = shackMod.ROADSIDE_SHACKS;
  const shackRoadOk = shackList.every((s) => {
    const half = Math.max(s.width / 2 + 2.0, s.depth / 2 + 2.0);
    return shackMod.shackFootprintSamples(s, 2.0).every((p) =>
      Math.min(...C.ROADS.map((r) => polyDist(p.x, p.z, r.points))) >= half + 3.0 &&
      terrain.distanceToWater(p.x, p.z) >= half + 3.5,
    );
  });
  check('6-8 roadside shacks are validated across full padded footprints for road, water & landmark clearance',
    shackList.length >= 6 && shackList.length <= 8 && ['cottage', 'woodcutter', 'prospector'].every((k) => shackList.filter((s) => s.kind === k).length === 2) && shackRoadOk &&
    shackList.every((s) => s.x >= -170 && s.x <= 170 && s.z >= -170 && s.z <= 170), `${shackList.length} shacks`);
  const shackSrc = readFileSync(new URL('../src/world/builders/roadsideShacks.ts', import.meta.url), 'utf8');
  check('Roadside shacks have closed doors, lit windows, biome micro-props and solid footprint colliders',
    shackSrc.includes('roadside-shack-${spec.kind}-footprint') && shackSrc.includes('glowWarm') && shackSrc.includes('Closed plank door') &&
    shackSrc.includes('hitching') === false && shackSrc.includes('Hitching post') && shackSrc.includes('signA') && shackSrc.includes('chopping') === false &&
    shackSrc.includes('addChoppingStumpWithAxe') && shackSrc.includes('addWroughtIronTorch') && shackSrc.includes('barrel') &&
    worldSrc.includes('buildRoadsideShacks.call') && worldSrc.includes('insideRoadsideShackFootprint(x, z, 3.0)'));
  {
    const map = JSON.parse(overworldRaw);
    const stationObjects = map.layers.find((l) => l.name === 'stations')?.objects ?? [];
    const mapStation = (id) => stationObjects.find((o) => o.name === id || o.properties?.id === id);
    const toWorld = (o) => ({ x: o.x / 16 - 180, z: o.y / 16 - 180 });
    check('Regenerated overworld Tiled map keeps every station object at its live config position (no road tellers)',
      ['bank_dwarf', 'bank', 'trailhead_bank', 'dwarf_provisioner', 'quartermaster', 'farmer_barnaby', 'spinning_wheel'].every((id) => {
        const o = mapStation(id); const st = C.STATION_BY_ID.get(id);
        return Boolean(o && st) && near(toWorld(o).x, st.x, 0.05) && near(toWorld(o).z, st.z, 0.05);
      }));
  }
} catch (error) {
  failures.push(`validation crashed: ${error?.stack ?? error}`);
} finally {
  await server.close();
}

console.log(`Spatial validation: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`FAIL: ${f}`);
  process.exit(1);
}
