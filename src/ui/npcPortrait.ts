// Offscreen 3D NPC head-and-shoulders portraits, rendered once per NPC from the
// actual loaded GLB rig and cached as PNG data URLs (zero runtime FPS cost).
import * as THREE from 'three';
import { GltfActor, getSharedRigClips, hasGltf, tintGltfObject } from '../engine/GltfLibrary';
import { createGltfPalette } from '../engine/GltfPalette';
import { DEFAULT_APPEARANCE } from '../game/progression';
import { gameMaterial } from '../game/Character';
import { HUMANOID_WORLD_SCALE } from '../game/humanoidScale';
import { NAMED_NPC_RIGS } from '../world/builders/structures';

const PORTRAIT_SIZE = 160;
/** Bump when framing changes so cached data URLs regenerate on first talk. */
const PORTRAIT_CACHE_VERSION = 'v5-chest-framing';
const portraitCache = new Map<string, string>();
let renderer: THREE.WebGLRenderer | null = null;

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    return renderer;
  } catch {
    renderer = null;
    return null;
  }
}

function createPortraitActor(stationId: string): THREE.Group | null {
  const rig = NAMED_NPC_RIGS[stationId];
  if (!rig || !hasGltf(rig.model)) return null;
  const robot = rig.model.startsWith('robot.');
  const humanoidScale = robot ? 1 : HUMANOID_WORLD_SCALE;
  const sharedRig = rig.model === 'char.ranger' || rig.model === 'char.rogue' || rig.model === 'char.skeleton' || rig.model === 'char.skeletonMage';
  const actor = new GltfActor(rig.model, {
    height: rig.height / humanoidScale,
    name: `Portrait-${stationId}`,
    hideBuiltIn: rig.hideBuiltIn,
    extraAnimations: sharedRig ? getSharedRigClips('medium') : undefined,
    register: false,
  });
  const widthScale = rig.widthScale ?? 1;
  actor.group.scale.set(widthScale * humanoidScale, humanoidScale, widthScale * humanoidScale);
  if (!robot) createGltfPalette(actor, DEFAULT_APPEARANCE, rig.palette);

  if (stationId === 'tech_vendor') {
    // Unit K-9's chrome-and-cobalt CyberHound head with its glowing cyan visor.
    tintGltfObject(actor.group, 0x7f9cc4, 0.34);
    const visorMat = gameMaterial(0x7df3ff, { emissive: 0x38dcff, emissiveIntensity: 2.4, roughness: 0.3, metalness: 0.1 });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), visorMat);
    visor.position.set(0, rig.height * 0.78, 0.4);
    actor.group.add(visor);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.07), gameMaterial(0x26343c, { roughness: 0.5, metalness: 0.45 }));
    brow.position.set(0, rig.height * 0.78 + 0.085, 0.37);
    actor.group.add(brow);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.12), gameMaterial(0x394752, { roughness: 0.5, metalness: 0.45 }));
      ear.position.set(side * 0.26, rig.height * 0.86, 0.05);
      ear.rotation.z = side * -0.3;
      actor.group.add(ear);
    }
  } else {
    // Show the real role outfit on the portrait: cape/hood, scholar mantle or
    // simple shoulder cloak in the rig's palette colours.
    const cloth = gameMaterial(rig.palette.shirt ?? 0x3a4a6a, { roughness: 0.9 });
    const trim = gameMaterial(rig.cape?.trim ?? 0xc9a04e, { roughness: 0.5, metalness: 0.3 });
    const shoulders = new THREE.Group();
    shoulders.name = `PortraitShoulders-${stationId}`;
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.2, 0.42), cloth);
    mantle.position.set(0, rig.height * 0.77, -0.05);
    shoulders.add(mantle);
    for (const side of [-1, 1] as const) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), cloth);
      pad.position.set(side * 0.36, rig.height * 0.78, 0);
      pad.scale.set(1.05, 0.72, 1.0);
      shoulders.add(pad);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.3), trim);
      edge.position.set(side * 0.35, rig.height * 0.72, 0.06);
      shoulders.add(edge);
    }
    actor.group.add(shoulders);
    if (rig.cape?.hood) {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth);
      hood.position.set(0, rig.height * 0.93, -0.09);
      actor.group.add(hood);
    }
  }
  actor.play('idle', { fade: 0, restart: true });
  actor.active = true;
  actor.group.updateMatrixWorld(true);
  return actor.group;
}

/** Returns a cached 160x160 PNG data URL of the NPC's actual 3D bust, or null. */
export function getNpcPortrait(stationId: string): string | null {
  const cacheKey = `${PORTRAIT_CACHE_VERSION}:${stationId}`;
  const cached = portraitCache.get(cacheKey);
  if (cached) return cached;
  const gl = getRenderer();
  if (!gl) return null;
  const model = createPortraitActor(stationId);
  if (!model) return null;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18221e);
  // Reset the cloned bust before measuring it so its local Box3 is stable.
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);
  scene.add(model);

  // Warm key light + cool rim light sculpt the face and armour edges.
  const key = new THREE.DirectionalLight(0xffd7a3, 2.7);
  key.position.set(2.2, 2.6, 3.2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 2.0);
  rim.position.set(-2.2, 1.8, -2.4);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xb8c8c0, 0.75));

  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return null;
  // Chin/neck level on KayKit's stylized proportions: full face, eyes, hair/hat
  // and upper tunic shoulders sit centered in the portrait square.
  const height = box.max.y - box.min.y;
  const targetY = box.min.y + height * 0.62;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 30);
  camera.position.set(0.45, targetY + 0.06, 1.85);
  camera.lookAt(0, targetY, 0);

  try {
    // Render one frame into the reusable offscreen canvas, capture PNG, then
    // dispose the temporary cloned materials so gameplay has zero extra cost.
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(scene, camera);
    const url = gl.domElement.toDataURL('image/png');
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of mats) material?.dispose?.();
    });
    camera.clearViewOffset();
    portraitCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}
