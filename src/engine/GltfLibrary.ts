import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalizePropGeometry } from './propGeometry';
import { auditNaturalMaterials } from './materialAudit';

/**
 * CC0 low-poly models copied from the official public repositories:
 *  - KayKit Character Pack Adventures 1.0 (characters + weapons/shields)
 *  - Quaternius showcase packs (livestock, enemies, gear, props)
 * Every asset is optional: when a file fails to load the game keeps its
 * procedural meshes.
 */
export const GLTF_URLS = {
  'char.knight': '/models/kaykit/characters/Knight.glb',
  'char.mage': '/models/kaykit/characters/Mage.glb',
  'char.barbarian': '/models/kaykit/characters/Barbarian.glb',
  'char.ranger': '/models/kaykit/Models, Characters, Props/Characters/gltf/Ranger.glb',
  'char.rogue': '/models/kaykit/Models, Characters, Props/Characters/gltf/Rogue.glb',
  'char.skeleton': '/models/kaykit/Models, Characters, Props/Characters/gltf/Skeleton_Warrior.glb',
  'char.skeletonMage': '/models/kaykit/Models, Characters, Props/Characters/gltf/Skeleton_Mage.glb',
  'animal.alpaca': '/models/quaternius/More Props/glTF/Alpaca.gltf',
  'animal.wolf': '/models/quaternius/More Props/glTF/Wolf.gltf',
  'animal.deer': '/models/quaternius/More Props/glTF/Deer.gltf',
  'monster.demon': '/models/quaternius/More Props/Big/glTF/Demon.gltf',
  'monster.orc': '/models/quaternius/More Props/Big/glTF/Orc.gltf',
  'monster.dragon': '/models/quaternius/More Props/Flying/glTF/Dragon.gltf',
  'monster.ghost': '/models/quaternius/More Props/Flying/glTF/Ghost.gltf',
  'monster.goleling': '/models/quaternius/More Props/Flying/glTF/Goleling.gltf',
  'monster.golelingEvolved': '/models/quaternius/More Props/Flying/glTF/Goleling_Evolved.gltf',
  'monster.alienCyclop': '/models/quaternius/More Props/glTF/Aliens/Alien_Cyclop.gltf',
  'prop.torchMetal': '/models/quaternius/More Props/Exports/glTF/Torch_Metal.gltf',
  'prop.weaponStand': '/models/quaternius/More Props/Exports/glTF/WeaponStand.gltf',
  'prop.swordBronze': '/models/quaternius/More Props/Exports/glTF/Sword_Bronze.gltf',
  'prop.shieldWooden': '/models/quaternius/More Props/Exports/glTF/Shield_Wooden.gltf',
  'prop.workbench': '/models/quaternius/More Props/Exports/glTF/Workbench.gltf',
  'prop.workbenchDrawers': '/models/quaternius/More Props/Exports/glTF/Workbench_Drawers.gltf',
  'prop.stallEmpty': '/models/quaternius/More Props/Exports/glTF/Stall_Empty.gltf',
  'prop.wallWindow': '/models/quaternius/More Props/glTF/Walls/WallWindow_Straight.gltf',
  'prop.wallWindowCap': '/models/quaternius/More Props/glTF/Walls/WallWindow_Cap_A.gltf',
  'prop.kaykitAnvil': '/models/kaykit/Models, Characters, Props/Assets/gltf/anvil.gltf',
  'prop.kaykitAxe': '/models/kaykit/Models, Characters, Props/Assets/gltf/axe.gltf',
  'prop.kaykitPickaxe': '/models/kaykit/Models, Characters, Props/Assets/gltf/pickaxe.gltf',
  'prop.kaykitHammer': '/models/kaykit/Models, Characters, Props/Assets/gltf/hammer.gltf',
  'prop.kaykitShovel': '/models/kaykit/Models, Characters, Props/Assets/gltf/shovel.gltf',
  'prop.kaykitSaw': '/models/kaykit/Models, Characters, Props/Assets/gltf/saw.gltf',
  'prop.kaykitTorch': '/models/kaykit/Models, Characters, Props/Models/gltf/torch.gltf.glb',
  'prop.kaykitWeaponRack': '/models/kaykit/Models, Characters, Props/Models/gltf/weaponRack.gltf.glb',
  'prop.kaykitCrate': '/models/kaykit/Models, Characters, Props/Models/gltf/crate.gltf.glb',
  'prop.kaykitBarrel': '/models/kaykit/Models, Characters, Props/Models/gltf/barrel.gltf.glb',
  'prop.kaykitBookcase': '/models/kaykit/Models, Characters, Props/Models/gltf/bookcaseFilled.gltf.glb',
  'weapon.sword1h': '/models/kaykit/weapons/sword_1handed.gltf',
  'weapon.sword2h': '/models/kaykit/weapons/sword_2handed.gltf',
  'weapon.dagger': '/models/kaykit/weapons/dagger.gltf',
  'weapon.staff': '/models/kaykit/Models, Characters, Props/Assets/gltf/staff.gltf',
  'shield.round': '/models/kaykit/weapons/shield_round.gltf',
  'shield.badge': '/models/kaykit/weapons/shield_badge.gltf',
  'shield.square': '/models/kaykit/weapons/shield_square.gltf',
  'gear.swordRusty': '/models/kaykit/Models, Characters, Props/Models/gltf/sword_common.gltf.glb',
  'gear.shieldBuckler': '/models/kaykit/Models, Characters, Props/Models/gltf/shield_common.gltf.glb',
  'bow.wooden': '/models/quaternius/gear/Bow_Wooden.glb',
  'helmet.1': '/models/quaternius/gear/Helmet1.glb',
  'helmet.2': '/models/quaternius/gear/Helmet2.glb',
  'helmet.3': '/models/quaternius/gear/Helmet3.glb',
  'cow': '/models/quaternius/More Props/glTF/Cow.gltf',
  'spider': '/models/quaternius/enemies/Spider.glb',
  'orc': '/models/quaternius/enemies/Orc.glb',
  'knight': '/models/quaternius/enemies/KnightCharacter.glb',
  'robot.cyberHound': '/models/quaternius/robot/CyberHound.glb',
  'robot.shieldBot': '/models/quaternius/robot/ShieldBot.glb',
  'robot.arcWarden': '/models/quaternius/robot/ArcWarden.glb',
  'prop.pine': '/models/quaternius/props/Resource_PineTree.glb',
  'prop.tree1': '/models/quaternius/props/Resource_Tree1.glb',
  'prop.tree2': '/models/quaternius/props/Resource_Tree2.glb',
  'prop.commonTree': '/models/quaternius/props/CommonTree_1.glb',
  'prop.willow': '/models/quaternius/props/Willow_1.glb',
  'prop.rock': '/models/quaternius/props/Rock_1.glb',
  'prop.rockMoss': '/models/quaternius/props/Rock_Moss_1.glb',
  'prop.gold': '/models/quaternius/props/Resource_Gold_1.glb',
  'prop.bonfire': '/models/quaternius/props/Bonfire_Lit.glb',
  'prop.torch': '/models/quaternius/props/Torch.glb',
  'prop.grassTuft': '/models/kaykit/Models, Characters, Props/Assets/gltf/Grass_2_A_Singlesided_Color1.gltf',
  'prop.grassTuftB': '/models/kaykit/Models, Characters, Props/Assets/gltf/Grass_1_B_Singlesided_Color1.gltf',
  'prop.pebble1': '/models/quaternius/More Props/glTF/Pebble_Round_1.gltf',
  'prop.pebble2': '/models/quaternius/More Props/glTF/Pebble_Round_3.gltf',
  'prop.pebble3': '/models/quaternius/More Props/glTF/Pebble_Square_2.gltf',
  'prop.kaykitLog': '/models/kaykit/Models, Characters, Props/Assets/gltf/Wood_Log_A.gltf',
  'prop.kaykitLogStack': '/models/kaykit/Models, Characters, Props/Assets/gltf/Wood_Log_Stack.gltf',
  'prop.kaykitBush': '/models/kaykit/Models, Characters, Props/Assets/gltf/Bush_1_A_Color1.gltf',
  'prop.kaykitBush2': '/models/kaykit/Models, Characters, Props/Assets/gltf/Bush_2_A_Color1.gltf',
  'prop.kaykitTree': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_3_A_Color1.gltf',
  'prop.kaykitTreeOak': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_1_A_Color1.gltf',
  'prop.kaykitTreePine': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_2_A_Color1.gltf',
  'prop.kaykitTreeBirch': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_3_A_Color1.gltf',
  'prop.kaykitTreeWillow': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_4_A_Color1.gltf',
  'prop.kaykitTreeMagic': '/models/kaykit/Models, Characters, Props/Assets/gltf/Tree_4_B_Color1.gltf',
  'prop.kaykitRock': '/models/kaykit/Models, Characters, Props/Assets/gltf/Rock_1_A_Color1.gltf',
  'prop.kaykitRock2': '/models/kaykit/Models, Characters, Props/Assets/gltf/Rock_2_A_Color1.gltf',
  'prop.kaykitRock3': '/models/kaykit/Models, Characters, Props/Assets/gltf/Rock_3_A_Color1.gltf',
  'prop.kaykitFence': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/neutral/fence_wood_straight.gltf',
  'prop.kaykitWindmill': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/red/building_windmill_red.gltf',
  'weapon.axeBronze': '/models/quaternius/More Props/Exports/glTF/Axe_Bronze.gltf',
  'weapon.pickaxeBronze': '/models/quaternius/More Props/Exports/glTF/Pickaxe_Bronze.gltf',
  // Loaded farm props (wooden trough, hay bales, woven rug).
  'prop.woodTrough': '/models/farm/WoodenTrough.gltf',
  'prop.hayBaleRound': '/models/farm/HayBale_Round.gltf',
  'prop.hayBaleRect': '/models/farm/HayBale_Rect.gltf',
  'prop.wovenRug': '/models/farm/WovenRug.gltf',
  // Interior furniture, containers and wall weapons (Quaternius More Props + KayKit).
  'prop.tableLarge': '/models/quaternius/More Props/Exports/glTF/Table_Large.gltf',
  'prop.bench': '/models/quaternius/More Props/Exports/glTF/Bench.gltf',
  'prop.chair': '/models/quaternius/More Props/Exports/glTF/Chair_1.gltf',
  'prop.chestWood': '/models/quaternius/More Props/Exports/glTF/Chest_Wood.gltf',
  'prop.ironChest': '/models/kaykit/Models, Characters, Props/Models/gltf/chest_common.gltf.glb',
  'prop.wallLantern': '/models/quaternius/More Props/Exports/glTF/Lantern_Wall.gltf',
  'prop.quiver': '/models/kaykit/Models, Characters, Props/Assets/gltf/quiver.gltf',
  'prop.bow': '/models/kaykit/Models, Characters, Props/Assets/gltf/bow_withString.gltf',
  'prop.battleaxe': '/models/kaykit/Models, Characters, Props/Assets/gltf/axe_2handed.gltf',
  'prop.greatsword': '/models/kaykit/Models, Characters, Props/Assets/gltf/sword_2handed.gltf',
  'prop.sword': '/models/kaykit/Models, Characters, Props/Assets/gltf/sword_1handed.gltf',
  'prop.kaykitCrateWood': '/models/quaternius/More Props/Exports/glTF/Crate_Wooden.gltf',
  'prop.kaykitShelf': '/models/quaternius/More Props/Exports/glTF/Shelf_Simple.gltf',
  // KayKit Medieval Hexagon sculpted buildings, wells, fences and props.
  'prop.kaykitHomeA': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/red/building_home_A_red.gltf',
  'prop.kaykitHomeB': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/green/building_home_B_green.gltf',
  'prop.kaykitHomeC': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/yellow/building_home_A_yellow.gltf',
  'prop.kaykitTowerA': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/red/building_tower_A_red.gltf',
  'prop.kaykitTowerB': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/yellow/building_tower_B_yellow.gltf',
  'prop.kaykitMarket': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/red/building_market_red.gltf',
  'prop.kaykitMarketGreen': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/green/building_market_green.gltf',
  'prop.kaykitWell': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/red/building_well_red.gltf',
  'prop.kaykitFenceStone': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/neutral/fence_stone_straight.gltf',
  'prop.kaykitFenceGate': '/models/kaykit/Models, Characters, Props/Assets/gltf/buildings/neutral/fence_wood_straight_gate.gltf',
  'prop.kaykitWheelbarrow': '/models/kaykit/Models, Characters, Props/Assets/gltf/decoration/props/wheelbarrow.gltf',
  'prop.kaykitTent': '/models/kaykit/Models, Characters, Props/Assets/gltf/decoration/props/tent.gltf',
  'prop.kaykitTreeCut': '/models/kaykit/Models, Characters, Props/Assets/gltf/decoration/nature/tree_single_A_cut.gltf',
  'prop.kaykitTreeCutB': '/models/kaykit/Models, Characters, Props/Assets/gltf/decoration/nature/tree_single_B_cut.gltf',
  'prop.kaykitRubble': '/models/kaykit/Models, Characters, Props/Assets/gltf/rubble_large.gltf',
  'prop.kaykitRubbleHalf': '/models/kaykit/Models, Characters, Props/Assets/gltf/rubble_half.gltf',
  'prop.kaykitPillar': '/models/kaykit/Models, Characters, Props/Models/gltf/pillar.gltf.glb',
  'prop.kaykitPillarBroken': '/models/kaykit/Models, Characters, Props/Models/gltf/pillar_broken.gltf.glb',
  'prop.kaykitPlank': '/models/kaykit/Models, Characters, Props/Assets/gltf/Wood_Plank_A.gltf',
  'prop.kaykitLogB': '/models/kaykit/Models, Characters, Props/Assets/gltf/Wood_Log_B.gltf',
  'prop.kaykitBarCopper': '/models/kaykit/Models, Characters, Props/Assets/gltf/Copper_Bar.gltf',
  'prop.kaykitBarIron': '/models/kaykit/Models, Characters, Props/Assets/gltf/Iron_Bar.gltf',
  'prop.kaykitBarSilver': '/models/kaykit/Models, Characters, Props/Assets/gltf/Silver_Bar.gltf',
  'prop.kaykitBarGold': '/models/kaykit/Models, Characters, Props/Assets/gltf/Gold_Bar.gltf',
  'prop.kaykitBarBarsGold': '/models/kaykit/Models, Characters, Props/Assets/gltf/Gold_Bars.gltf',
  'prop.kaykitBarBarsSilver': '/models/kaykit/Models, Characters, Props/Assets/gltf/Silver_Bars.gltf',
  'prop.kaykitBarBarsCopper': '/models/kaykit/Models, Characters, Props/Assets/gltf/Copper_Bars.gltf',
  'prop.kaykitBarBarsIron': '/models/kaykit/Models, Characters, Props/Assets/gltf/Iron_Bars.gltf',
  'prop.kaykitSwordDungeon': '/models/kaykit/Models, Characters, Props/Models/gltf/sword_rare.gltf.glb',
  'prop.kaykitStaffDungeon': '/models/kaykit/Models, Characters, Props/Models/gltf/staff_rare.gltf.glb',
  'prop.kaykitAxeDungeon': '/models/kaykit/Models, Characters, Props/Models/gltf/axeDouble_rare.gltf.glb',
} as const;

export type GltfKey = keyof typeof GLTF_URLS;

export interface GltfAsset {
  key: GltfKey;
  url: string;
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const assets = new Map<GltfKey, GltfAsset>();
let preloadPromise: Promise<void> | null = null;
let allLoadedPromise: Promise<void> | null = null;
let preloadStarted = false;

/** Shared KayKit Rig_Medium clips loaded once and reused by every matching skeleton. */
const RIG_MEDIUM_ANIMATION_URLS = [
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_General.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_MovementBasic.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_MovementAdvanced.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_CombatMelee.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_CombatRanged.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_Special.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_Simulation.glb',
  '/models/kaykit/Models, Characters, Props/Animations/gltf/Rig_Medium/Rig_Medium_Tools.glb',
] as const;
const sharedRigClips: THREE.AnimationClip[] = [];

export function getSharedRigClips(rig: 'medium'): THREE.AnimationClip[] {
  void rig;
  return sharedRigClips;
}

/**
 * Strips horizontal (X/Z) translation from root/hip position tracks on every
 * clip. In-place loops keep vertical bob and all rotations, but never lunge
 * forward and snap back at the loop point. Exported for tests.
 */
export function stripHorizontalRootMotion(clips: THREE.AnimationClip[]): void {
  // Covers humanoid and animal rigs (e.g. Quaternius Root/Armature/Body and
  // Chicken/Sheep variants). Node names may be suffixed like RootNode/RootJoint.
  const rootBone = /(^|[^a-z])(rootnode|rootjoint|animalarmature|chickenarmature|sheeparmature|root|hips?|pelvis|body|armature|master|rig)([^a-z]|$)/i;
  for (const clip of clips) {
    for (const track of clip.tracks) {
      const name = track.name;
      const dot = name.lastIndexOf('.');
      if (dot < 0) continue;
      const property = name.slice(dot + 1);
      if (property !== 'position') continue;
      const node = name.slice(0, dot);
      if (!rootBone.test(node)) continue;
      const values = (track as THREE.VectorKeyframeTrack).values;
      if (!values || values.length < 3) continue;
      for (let i = 0; i + 2 < values.length; i += 3) {
        values[i] = 0;
        values[i + 2] = 0;
      }
    }
  }
}

function logClips(key: GltfKey, url: string, clips: THREE.AnimationClip[]): void {
  const names = clips.map((clip) => clip.name);
  console.info(
    `[gltf] ${key} (${url}) embedded animations [${names.length}]: ${names.length > 0 ? names.join(', ') : '(none)'}`,
  );
}

/** Loads every model once, in parallel. A failed file is skipped (procedural fallback). */
/**
 * Collapses every primitive of a loaded model into as few draw calls as
 * possible without touching geometry: all skinning parts that share a
 * skeleton are merged into ONE SkinnedMesh (textured atlas material kept, or
 * material colours baked into vertex colours), and rigid parts are merged
 * the same way. A 12-part KayKit hero or 7-part cow costs one draw call.
 */
function optimizeGltfScene(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const skinned: THREE.SkinnedMesh[] = [];
  const rigid: THREE.Mesh[] = [];
  root.traverse((object) => {
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(object as THREE.SkinnedMesh);
    else if (object instanceof THREE.Mesh) rigid.push(object);
  });

  const bakeColor = (material: THREE.Material | undefined): THREE.Color => {
    const m = material as THREE.MeshStandardMaterial | undefined;
    return m?.color ? m.color.clone() : new THREE.Color(1, 1, 1);
  };

  const mergeBucket = (list: THREE.Mesh[], skinnedBind?: { skeleton: THREE.Skeleton; bindMatrix: THREE.Matrix4; bindMode: THREE.SkinnedMesh['bindMode'] }): void => {
    if (list.length < 2) return;
    const materials = list.map((mesh) => (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material));
    const shareMaterial = materials.every((mat) => mat && mat.uuid === materials[0]?.uuid);
    const useVertexColors = !shareMaterial;
    const geoms: THREE.BufferGeometry[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const mesh = list[i];
      const source = mesh.geometry as THREE.BufferGeometry;
      if (!source?.getAttribute?.('position')) continue;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      for (const name of Object.keys(geometry.attributes)) {
        if (name === 'position' || name === 'normal' || name === 'skinIndex' || name === 'skinWeight') continue;
        if (name === 'uv' && shareMaterial) continue;
        geometry.deleteAttribute(name);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const count = geometry.getAttribute('position').count;
      if (shareMaterial) {
        if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      if (useVertexColors) {
        const color = bakeColor(materials[i]);
        const colors = new Float32Array(count * 3);
        for (let v = 0; v < count; v += 1) {
          colors[v * 3] = color.r;
          colors[v * 3 + 1] = color.g;
          colors[v * 3 + 2] = color.b;
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      geoms.push(geometry);
    }
    if (geoms.length < 2) {
      for (const g of geoms) g.dispose();
      return;
    }
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (!merged) return;
    const template = list[0];
    const material = shareMaterial
      ? (materials[0] as THREE.Material)
      : new THREE.MeshLambertMaterial({ vertexColors: true });
    let result: THREE.Mesh;
    if (skinnedBind) {
      const skinMesh = new THREE.SkinnedMesh(merged, material);
      skinMesh.bind(skinnedBind.skeleton, skinnedBind.bindMatrix);
      skinMesh.bindMode = skinnedBind.bindMode;
      result = skinMesh;
    } else {
      result = new THREE.Mesh(merged, material);
    }
    result.name = `${template.name || 'Part'}-Merged`;
    result.castShadow = template.castShadow;
    result.receiveShadow = template.receiveShadow;
    result.frustumCulled = false;
    const parent = template.parent ?? root;
    result.position.copy(template.position);
    result.quaternion.copy(template.quaternion);
    result.scale.copy(template.scale);
    for (const mesh of list) mesh.removeFromParent();
    parent.add(result);
  };

  // Skinned parts: bucket by skeleton + bind matrix so each hero/creature is one draw.
  const skinBuckets = new Map<string, THREE.SkinnedMesh[]>();
  for (const mesh of skinned) {
    if (!mesh.skeleton) continue;
    const key = `${mesh.skeleton.uuid}|${mesh.bindMatrix.elements.map((v) => v.toFixed(3)).join(',')}|${mesh.bindMode}`;
    const list = skinBuckets.get(key) ?? [];
    list.push(mesh);
    skinBuckets.set(key, list);
  }
  for (const list of skinBuckets.values()) {
    mergeBucket(list, { skeleton: list[0].skeleton, bindMatrix: list[0].bindMatrix.clone(), bindMode: list[0].bindMode });
  }

  // Rigid parts (helmets, bows, weapons): one bucket per parent; multi-material
  // parts get their colours baked into vertex colours and become one mesh.
  const rigidBuckets = new Map<string, THREE.Mesh[]>();
  for (const mesh of rigid) {
    if (!mesh.parent) continue;
    const key = mesh.parent.uuid;
    const list = rigidBuckets.get(key) ?? [];
    list.push(mesh);
    rigidBuckets.set(key, list);
  }
  for (const list of rigidBuckets.values()) mergeBucket(list);
}

export function preloadGltfLibrary(timeoutMs = 12000): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadStarted = true;
  preloadPromise = (async () => {
    const loader = new GLTFLoader();
    const jobs = (Object.keys(GLTF_URLS) as GltfKey[]).map(async (key) => {
      try {
        const gltf = await loader.loadAsync(GLTF_URLS[key]);
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);
        // Natural material audit: sRGB albedo maps, linear normal/roughness,
        // and no vertexColors on geometry without COLOR_0.
        auditNaturalMaterials(scene);
        try {
          // Props are baked into world geometry later, so only actors and gear merge here.
          if (!key.startsWith('prop.')) optimizeGltfScene(scene);
        } catch (error) {
          console.warn(`[gltf] ${key} kept its original mesh layout.`, error);
        }
        const animations = gltf.animations ?? [];
        stripHorizontalRootMotion(animations);
        assets.set(key, { key, url: GLTF_URLS[key], scene, animations });
        logClips(key, GLTF_URLS[key], animations);
      } catch (error) {
        console.warn(`[gltf] ${key} could not load; procedural meshes stay active.`, error);
      }
    });
    // Shared KayKit Rig_Medium animation libraries (idle/walk/run/combat/hit/death).
    const rigJobs = RIG_MEDIUM_ANIMATION_URLS.map(async (url) => {
      try {
        const gltf = await loader.loadAsync(url);
        const clips = gltf.animations ?? [];
        stripHorizontalRootMotion(clips);
        for (const clip of clips) {
          if (clip.name && !sharedRigClips.some((existing) => existing.name === clip.name)) sharedRigClips.push(clip);
        }
      } catch (error) {
        console.warn(`[gltf] shared rig clips ${url} could not load.`, error);
      }
    });
    // When the shared KayKit library finishes loading, immediately bind Idle to
    // every live actor that spawned while the clips were still in flight.
    const sharedRigReady = Promise.all(rigJobs).then(() => refreshSharedRigActors());
    allLoadedPromise = Promise.all([...jobs, sharedRigReady]).then(() => undefined);
    await Promise.race([
      allLoadedPromise,
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, timeoutMs);
      }),
    ]);
  })();
  return preloadPromise;
}

export function gltfLoadingStarted(): boolean {
  return preloadStarted;
}

/** Resolves when every GLB/GLTF job has settled, even after the boot timeout. */
export function gltfLibraryFullyLoaded(): Promise<void> {
  if (!preloadPromise) void preloadGltfLibrary();
  if (allLoadedPromise) return allLoadedPromise;
  return (preloadPromise ?? Promise.resolve()).then(() => undefined);
}

export function hasGltf(key: GltfKey): boolean {
  return assets.has(key);
}

export function getGltf(key: GltfKey): GltfAsset | undefined {
  return assets.get(key);
}

export function gltfLibrarySummary(): Array<{ key: GltfKey; clips: string[]; nodes: number }> {
  return Array.from(assets.values()).map((asset) => {
    let nodes = 0;
    asset.scene.traverse(() => {
      nodes += 1;
    });
    return { key: asset.key, clips: asset.animations.map((clip) => clip.name), nodes };
  });
}

// ---------------------------------------------------------------------------
// Static prop geometry (baked once, used by the batched world prototypes)
// ---------------------------------------------------------------------------

export interface BakedPropOptions {
  /** Final world height in units. */
  height: number;
  /** Recolour wood/bark materials toward this colour. */
  trunkColor?: number;
  /** Recolour foliage materials toward this colour. */
  leafColor?: number;
  /** Recolour every material toward this colour (rocks, ore, props). */
  uniformTint?: number;
  tintStrength?: number;
  /** Extra lift after normalisation. */
  yOffset?: number;
  /**
   * Triangle budget for the baked mesh. Meshes above it are simplified by
   * vertex clustering so hundreds of merged trees stay cheap on phones.
   */
  maxTriangles?: number;
}

/** Triangles in a geometry (indexed or not). */
function bakedTriangleCount(geometry: THREE.BufferGeometry): number {
  const pos = geometry.getAttribute('position');
  if (!pos) return 0;
  return Math.floor((geometry.index ? geometry.index.count : pos.count) / 3);
}

/**
 * Vertex-clustering simplifier for baked props. Vertices snap to a grid, each
 * cell keeps the average position and colour of its vertices, and triangles
 * that collapse are dropped. More cells keep more detail, so a binary search
 * finds the finest grid that still fits the triangle budget.
 */
function simplifyBakedGeometry(source: THREE.BufferGeometry, targetTriangles: number): THREE.BufferGeometry | null {
  const pos = source.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || targetTriangles < 4) return null;
  const vertexCount = pos.count;
  const sourceTris = bakedTriangleCount(source);
  if (sourceTris <= targetTriangles) return null;
  const color = source.getAttribute('color') as THREE.BufferAttribute | undefined;
  const index = source.index;
  const px = pos.array as ArrayLike<number>;
  const corners = new Uint32Array(sourceTris * 3);
  for (let t = 0; t < sourceTris; t += 1) {
    corners[t * 3] = index ? index.getX(t * 3) : t * 3;
    corners[t * 3 + 1] = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    corners[t * 3 + 2] = index ? index.getX(t * 3 + 2) : t * 3 + 2;
  }
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (!(maxDim > 1e-6)) return null;

  const build = (cells: number): { geometry: THREE.BufferGeometry; triangles: number } | null => {
    const cellSize = maxDim / cells;
    const cellIndex = new Map<number, number>();
    const vertexCell = new Int32Array(vertexCount);
    const sx: number[] = [];
    const sy: number[] = [];
    const sz: number[] = [];
    const cr: number[] = [];
    const cg: number[] = [];
    const cb: number[] = [];
    const count: number[] = [];
    for (let i = 0; i < vertexCount; i += 1) {
      const x = px[i * 3];
      const y = px[i * 3 + 1];
      const z = px[i * 3 + 2];
      const ix = Math.floor((x - box.min.x) / cellSize);
      const iy = Math.floor((y - box.min.y) / cellSize);
      const iz = Math.floor((z - box.min.z) / cellSize);
      const key = (ix + 512) + (iy + 512) * 1024 + (iz + 512) * 1048576;
      let cell = cellIndex.get(key);
      if (cell === undefined) {
        cell = sx.length;
        cellIndex.set(key, cell);
        sx.push(0);
        sy.push(0);
        sz.push(0);
        cr.push(0);
        cg.push(0);
        cb.push(0);
        count.push(0);
      }
      vertexCell[i] = cell;
      sx[cell] += x;
      sy[cell] += y;
      sz[cell] += z;
      if (color) {
        cr[cell] += color.getX(i);
        cg[cell] += color.getY(i);
        cb[cell] += color.getZ(i);
      }
      count[cell] += 1;
    }
    const used = new Uint8Array(sx.length);
    const triOut: number[] = [];
    const seen = new Set<number>();
    for (let t = 0; t < sourceTris; t += 1) {
      const a = vertexCell[corners[t * 3]];
      const b = vertexCell[corners[t * 3 + 1]];
      const c = vertexCell[corners[t * 3 + 2]];
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c);
      const hi = Math.max(a, b, c);
      const mid = a + b + c - lo - hi;
      const faceKey = lo * 16777216 + mid * 65536 + hi;
      if (seen.has(faceKey)) continue;
      seen.add(faceKey);
      triOut.push(a, b, c);
      used[a] = 1;
      used[b] = 1;
      used[c] = 1;
    }
    if (triOut.length === 0) return null;
    // Compact unused cells so the geometry holds only referenced vertices.
    const remap = new Int32Array(sx.length).fill(-1);
    let next = 0;
    for (let c = 0; c < sx.length; c += 1) if (used[c]) remap[c] = next++;
    const outPos = new Float32Array(next * 3);
    for (let c = 0; c < sx.length; c += 1) {
      if (remap[c] < 0) continue;
      const n = Math.max(1, count[c]);
      const o = remap[c] * 3;
      outPos[o] = sx[c] / n;
      outPos[o + 1] = sy[c] / n;
      outPos[o + 2] = sz[c] / n;
    }
    const outIndex = new Uint32Array(triOut.length);
    for (let i = 0; i < triOut.length; i += 1) outIndex[i] = remap[triOut[i]];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    if (color) {
      const outColor = new Float32Array(next * 3);
      for (let c = 0; c < sx.length; c += 1) {
        if (remap[c] < 0) continue;
        const n = Math.max(1, count[c]);
        const o = remap[c] * 3;
        outColor[o] = cr[c] / n;
        outColor[o + 1] = cg[c] / n;
        outColor[o + 2] = cb[c] / n;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(outColor, 3));
    }
    geometry.setIndex(new THREE.BufferAttribute(outIndex, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return { geometry, triangles: triOut.length / 3 };
  };

  // More cells keep more triangles; find the finest grid within the budget.
  let lo = 2;
  let hi = 72;
  let best: THREE.BufferGeometry | null = null;
  let smallest: THREE.BufferGeometry | null = null;
  let smallestTris = Infinity;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const result = build(mid);
    if (!result) {
      hi = mid - 1;
      continue;
    }
    if (result.triangles <= targetTriangles) {
      best?.dispose();
      best = result.geometry;
      lo = mid + 1;
    } else {
      if (result.triangles < smallestTris) {
        smallest?.dispose();
        smallest = result.geometry;
        smallestTris = result.triangles;
      } else {
        result.geometry.dispose();
      }
      hi = mid - 1;
    }
  }
  if (best) {
    smallest?.dispose();
    return best;
  }
  return smallest;
}

/**
 * Flattens a loaded GLB into one vertex-coloured, non-indexed geometry that is
 * grounded at y = 0, centred in x/z and scaled to the requested height.
 * Returns null when the asset is unavailable so callers keep their fallback.
 */
export function bakedPropGeometry(key: GltfKey, options: BakedPropOptions): THREE.BufferGeometry | null {
  const asset = assets.get(key);
  if (!asset) return null;
  asset.scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.Color(1, 1, 1);
  const trunk = options.trunkColor !== undefined ? new THREE.Color(options.trunkColor) : null;
  const leaf = options.leafColor !== undefined ? new THREE.Color(options.leafColor) : null;
  const uniform = options.uniformTint !== undefined ? new THREE.Color(options.uniformTint) : null;
  const strength = options.tintStrength ?? 0.88;
  asset.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = (Array.isArray(object.material) ? object.material[0] : object.material) as THREE.MeshStandardMaterial;
    if (material?.color) base.copy(material.color);
    else base.setRGB(1, 1, 1);
    const matName = `${material?.name ?? ''} ${object.name ?? ''}`.toLowerCase();
    const color = base.clone();
    if (uniform) {
      // GLB prop materials default to pure white. Lerping from white leaves
      // 30-40% uninitialized white wash, so white-based materials take the
      // natural tint directly instead.
      const whiteBase = color.r > 0.82 && color.g > 0.82 && color.b > 0.82;
      if (whiteBase) color.copy(uniform);
      else color.lerp(uniform, strength);
    } else if (trunk && leaf) {
      const isWood = /wood|bark|trunk|stem/.test(matName);
      color.lerp(isWood ? trunk : leaf, strength);
    }
    const source = object.geometry as THREE.BufferGeometry;
    if (!source?.getAttribute?.('position')) return;
    // Bake the full parent chain first so rotated / multi-part GLB props keep
    // their upright orientation and trunk/canopy alignment.
    object.updateMatrixWorld(true);
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    // Strip morph targets so multi-asset static merges stay consistent (e.g. loaded bow).
    geometry.morphAttributes = {};
    geometry.morphTargetsRelative = false;
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    geometry.applyMatrix4(object.matrixWorld);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  });
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) return null;
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (!box) {
    merged.dispose();
    return null;
  }
  // KayKit Forest Nature trees use one palette material, so split the baked
  // vertex colours by height: lower trunk wood #6b4423, canopy bright leaf green.
  if (trunk && leaf) {
    const posAttr = merged.getAttribute('position');
    const colAttr = merged.getAttribute('color');
    if (posAttr && colAttr) {
      const y0 = box.min.y;
      const span = Math.max(0.001, box.max.y - y0);
      const trunkCut = y0 + span * 0.34;
      for (let i = 0; i < posAttr.count; i++) {
        if (posAttr.getY(i) <= trunkCut) {
          colAttr.setXYZ(i, trunk.r, trunk.g, trunk.b);
        }
      }
      colAttr.needsUpdate = true;
    }
  }
  normalizePropGeometry(merged, options.height);
  if (options.yOffset) merged.translate(0, options.yOffset, 0);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  if (options.maxTriangles && bakedTriangleCount(merged) > options.maxTriangles) {
    const simplified = simplifyBakedGeometry(merged, options.maxTriangles);
    if (simplified) {
      merged.dispose();
      // Clustering averages vertices inside each cell, which can lift the base
      // and shorten the prop. Re-normalize so the simplified mesh stays grounded
      // at y = 0 and keeps the requested height.
      normalizePropGeometry(simplified, options.height);
      if (options.yOffset) simplified.translate(0, options.yOffset, 0);
      return simplified;
    }
  }
  return merged;
}

/**
 * Splits a baked KayKit tree into its bark (trunk/branch) and leaf canopy
 * sub-geometries. The palette atlas stores bark in the orange row (v >= 0.25)
 * and leaves in the green row, so triangles separate cleanly without moving a
 * single vertex. Back faces / UV-less triangles fall back to the lower 34% of
 * the tree height. Both parts keep the original tree footprint and height.
 */
export function bakedTreeParts(
  key: GltfKey,
  options: { height: number; leafColor: number; maxTriangles?: number },
): { trunk: THREE.BufferGeometry | null; leaf: THREE.BufferGeometry | null } | null {
  const asset = assets.get(key);
  if (!asset) return null;
  asset.scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  asset.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = object.geometry as THREE.BufferGeometry;
    if (!source?.getAttribute?.('position')) return;
    object.updateMatrixWorld(true);
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.morphAttributes = {};
    geometry.morphTargetsRelative = false;
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') geometry.deleteAttribute(name);
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    geometry.applyMatrix4(object.matrixWorld);
    parts.push(geometry);
  });
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) return null;
  normalizePropGeometry(merged, options.height);
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (!box) {
    merged.dispose();
    return null;
  }
  const pos = merged.getAttribute('position');
  const uv = merged.getAttribute('uv');
  const normals = merged.getAttribute('normal');
  const yCut = box.min.y + (box.max.y - box.min.y) * 0.34;
  const trunkPositions: number[] = [];
  const trunkNormals: number[] = [];
  const leafPositions: number[] = [];
  const leafNormals: number[] = [];
  const triangleCount = Math.floor(pos.count / 3);
  let trunkTris = 0;
  let leafTris = 0;
  for (let t = 0; t < triangleCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const vRow = uv ? (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3 : -1;
    const yAvg = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const isTrunk = vRow >= 0 ? vRow >= 0.25 : yAvg <= yCut;
    if (isTrunk) {
      trunkTris += 1;
      for (const i of [i0, i1, i2]) {
        trunkPositions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        if (normals) trunkNormals.push(normals.getX(i), normals.getY(i), normals.getZ(i));
      }
    } else {
      leafTris += 1;
      for (const i of [i0, i1, i2]) {
        leafPositions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        if (normals) leafNormals.push(normals.getX(i), normals.getY(i), normals.getZ(i));
      }
    }
  }
  // Some stylised trees are all canopy or all trunk; keep a single clean part.
  if (trunkTris === 0 || leafTris === 0) {
    const leaf = merged.clone();
    leaf.deleteAttribute('uv');
    const leafColor = new THREE.Color(options.leafColor);
    const count = leaf.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = leafColor.r;
      colors[i * 3 + 1] = leafColor.g;
      colors[i * 3 + 2] = leafColor.b;
    }
    leaf.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.dispose();
    return { trunk: null, leaf };
  }
  const makePart = (positions: number[], partNormals: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (partNormals.length === positions.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(partNormals, 3));
    else g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };
  let trunk = makePart(trunkPositions, trunkNormals);
  let leaf = makePart(leafPositions, leafNormals);
  merged.dispose();
  const trunkTargetBox = trunk.boundingBox!.clone();
  const leafTargetBox = leaf.boundingBox!.clone();
  const refitToBox = (geometry: THREE.BufferGeometry, target: THREE.Box3): void => {
    geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    if (!b) return;
    const sx = (target.max.x - target.min.x) / Math.max(1e-5, b.max.x - b.min.x);
    const sy = (target.max.y - target.min.y) / Math.max(1e-5, b.max.y - b.min.y);
    const sz = (target.max.z - target.min.z) / Math.max(1e-5, b.max.z - b.min.z);
    const m = new THREE.Matrix4()
      .makeTranslation(target.min.x, target.min.y, target.min.z)
      .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
      .multiply(new THREE.Matrix4().makeTranslation(-b.min.x, -b.min.y, -b.min.z));
    geometry.applyMatrix4(m);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
  // Cylindrical world-scale UVs for the bark map (material repeats 1.5 x 3.0).
  const tPos = trunk.getAttribute('position');
  const tUv = new Float32Array(tPos.count * 2);
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    tUv[i * 2] = (Math.atan2(z, x) / (Math.PI * 2) + 0.5) * 2.2;
    tUv[i * 2 + 1] = (y / Math.max(0.001, options.height)) * 2.0;
  }
  trunk.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
  const leafColor = new THREE.Color(options.leafColor);
  const lPos = leaf.getAttribute('position');
  const lColors = new Float32Array(lPos.count * 3);
  for (let i = 0; i < lPos.count; i++) {
    lColors[i * 3] = leafColor.r;
    lColors[i * 3 + 1] = leafColor.g;
    lColors[i * 3 + 2] = leafColor.b;
  }
  leaf.setAttribute('color', new THREE.BufferAttribute(lColors, 3));
  const budget = options.maxTriangles ?? 220;
  if (bakedTriangleCount(leaf) > Math.round(budget * 0.72)) {
    const simplifiedLeaf = simplifyBakedGeometry(leaf, Math.round(budget * 0.72));
    if (simplifiedLeaf) {
      leaf.dispose();
      leaf = simplifiedLeaf;
    }
  }
  // Restore the original canopy envelope after clustering so the leaf clusters
  // never shrink into a flat cap or lift away from the upper branches.
  refitToBox(leaf, leafTargetBox);
  if (bakedTriangleCount(trunk) > Math.round(budget * 0.32)) {
    const simplifiedTrunk = simplifyBakedGeometry(trunk, Math.round(budget * 0.32));
    if (simplifiedTrunk) {
      trunk.dispose();
      trunk = simplifiedTrunk;
    }
  }
  // Restore the branch/trunk envelope so branches always reach into the canopy.
  refitToBox(trunk, trunkTargetBox);
  const sPos = trunk.getAttribute('position');
  const sBox = trunk.boundingBox;
  const sUv = new Float32Array(sPos.count * 2);
  for (let i = 0; i < sPos.count; i++) {
    sUv[i * 2] = (Math.atan2(sPos.getZ(i), sPos.getX(i)) / (Math.PI * 2) + 0.5) * 2.2;
    sUv[i * 2 + 1] = (sPos.getY(i) / Math.max(0.001, sBox?.max.y ?? options.height)) * 2.0;
  }
  trunk.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  // Final seat: the lowest leaf cluster overlaps the top branches, leaving zero
  // floating gap between branches and canopy.
  trunk.computeBoundingBox();
  leaf.computeBoundingBox();
  const minOverlap = Math.max(0.3, options.height * 0.06);
  if (trunk.boundingBox && leaf.boundingBox && leaf.boundingBox.min.y > trunk.boundingBox.max.y - minOverlap) {
    leaf.translate(0, trunk.boundingBox.max.y - minOverlap - leaf.boundingBox.min.y, 0);
    leaf.computeBoundingBox();
    leaf.computeBoundingSphere();
  }
  trunk.deleteAttribute('color');
  return { trunk, leaf };
}

// ---------------------------------------------------------------------------
// Gear tiers (material colour tinting through cloned materials only)
// ---------------------------------------------------------------------------

export type MetalTier = 'bronze' | 'iron' | 'steel' | 'mithril' | 'runite' | 'titanium' | 'aether';

export const TIER_TINTS: Record<MetalTier, { color: number; emissive: number; strength: number }> = {
  bronze: { color: 0xd97706, emissive: 0x7a3a12, strength: 0.86 },
  iron: { color: 0x94a3b8, emissive: 0x3b4a58, strength: 0.82 },
  steel: { color: 0xcbd5e1, emissive: 0x6e99c4, strength: 0.82 },
  mithril: { color: 0x68b5f8, emissive: 0x2f78b8, strength: 0.9 },
  runite: { color: 0x14b8a6, emissive: 0x0a6a62, strength: 0.86 },
  titanium: { color: 0xf8fafc, emissive: 0x3a6a8c, strength: 0.88 },
  aether: { color: 0xa855f7, emissive: 0x38bdf8, strength: 0.9 },
};

export function metalTierOfKey(key: string): MetalTier | null {
  for (const tier of ['bronze', 'iron', 'steel', 'mithril', 'runite', 'titanium', 'aether'] as const) {
    if (key.toLowerCase().includes(tier)) return tier;
  }
  return null;
}

/** Clones a loaded model and its materials so each wearer can be tinted and flashed alone. */
export function cloneGltfModel(key: GltfKey): THREE.Object3D | null {
  const asset = assets.get(key);
  if (!asset) return null;
  const model = cloneSkinned(asset.scene) as THREE.Object3D;
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = false;
    object.receiveShadow = false;
    object.frustumCulled = false;
    if (Array.isArray(object.material)) object.material = object.material.map((m) => m.clone());
    else if (object.material) object.material = object.material.clone();
  });
  return model;
}

/** Lerps every material colour of a cloned object toward a tier tint (keeps original as base). */
export function tintGltfObject(root: THREE.Object3D, colorHex: number, strength = 0.75, only?: RegExp): void {
  const target = new THREE.Color(colorHex);
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const meshes = Array.isArray(object.material)
      ? (object.material as THREE.MeshStandardMaterial[])
      : [object.material as THREE.MeshStandardMaterial];
    for (const material of meshes) {
      if (!material?.color) continue;
      if (only && !only.test(`${material.name} ${object.name}`)) continue;
      const base = (material.userData.gltfBaseColor as THREE.Color | undefined) ?? material.color.clone();
      material.userData.gltfBaseColor = base;
      material.color.copy(base).lerp(target, strength);
      if (material.emissive) {
        material.emissive.setHex(colorHex);
        material.emissiveIntensity = 0.12;
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Animated actor: AnimationMixer + Idle / Run / Attack / Block / Die states
// ---------------------------------------------------------------------------

export type GltfClipState =
  | 'idle'
  | 'run'
  | 'walk'
  | 'attack'
  | 'attack1hDiag'
  | 'attack1hHoriz'
  | 'attackChop'
  | 'attack2hSlice'
  | 'attack2hChop'
  | 'attack2hSpin'
  | 'idle2h'
  | 'rangedAim'
  | 'rangedShoot'
  | 'spellShoot'
  | 'spellRaise'
  | 'spellLong'
  | 'block'
  | 'blockHit'
  | 'cheer'
  | 'die'
  | 'hit'
  | 'dodgeForward'
  | 'dodgeLeft'
  | 'dodgeRight'
  | 'dodgeBackward'
  | 'jump';

/** Clip name candidates, checked in order (exact name or `Prefix|Alias` / `Prefix_Alias`). */
export const CLIP_ALIASES: Record<GltfClipState, string[]> = {
  idle: ['Idle', 'Idle_A', 'Idle_B', 'Unarmed_Idle', '2H_Melee_Idle', 'AnimalArmature|Idle', 'Spider_Idle', 'Rat_Idle', 'MonsterArmature|Idle', 'HumanArmature|Idle', 'Flying_Idle', 'Alien_Idle', 'Idle_2', 'Eating'],
  walk: ['Walking_A', 'Walk', 'AnimalArmature|Walk', 'Spider_Walk', 'Rat_Walk', 'MonsterArmature|Walk', 'HumanArmature|Walking'],
  run: ['Running_A', 'Gallop', 'Run', 'AnimalArmature|Gallop', 'Rat_Run', 'Spider_Walk', 'MonsterArmature|Walk', 'HumanArmature|Run', 'Armature|TRex_Run', 'Fast_Flying', 'Walk'],
  attack: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', 'Attack', 'Attack_Headbutt', 'Punch', 'Headbutt', 'Bite_Front', 'AnimalArmature|Attack', 'Spider_Attack', 'Rat_Attack', 'MonsterArmature|Bite_Front', 'HumanArmature|swordAttack', 'Armature|TRex_Attack'],
  attack1hDiag: ['1H_Melee_Attack_Slice_Diagonal'],
  attack1hHoriz: ['1H_Melee_Attack_Slice_Horizontal'],
  attackChop: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab'],
  attack2hSlice: ['2H_Melee_Attack_Slice', '2H_Melee_Attack_Slice_Diagonal'],
  attack2hChop: ['2H_Melee_Attack_Chop'],
  attack2hSpin: ['2H_Melee_Attack_Spin'],
  idle2h: ['2H_Melee_Idle'],
  rangedAim: ['2H_Ranged_Aiming', '1H_Ranged_Aiming'],
  rangedShoot: ['2H_Ranged_Shoot', '1H_Ranged_Shoot'],
  spellShoot: ['Spellcast_Shoot'],
  spellRaise: ['Spellcast_Raise'],
  spellLong: ['Spellcast_Long'],
  block: ['Blocking', 'Block'],
  blockHit: ['Block_Hit'],
  cheer: ['Cheer'],
  die: ['Death_A', 'Death', 'AnimalArmature|Death', 'Spider_Death', 'Rat_Death', 'MonsterArmature|Death', 'HumanArmature|Death', 'Armature|TRex_Death'],
  hit: ['Hit_A', 'Block_Hit', 'HitReact', 'HitRecieve', 'Idle_HitReact1', 'MonsterArmature|HitRecieve', 'AnimalArmature|Idle_HitReact_Left', 'Idle_HitReact_Left'],
  dodgeForward: ['Dodge_Forward'],
  dodgeLeft: ['Dodge_Left'],
  dodgeRight: ['Dodge_Right'],
  dodgeBackward: ['Dodge_Backward'],
  jump: ['Jump_Full_Short', 'Jump_Full_Long', 'Jump_Start'],
};

function clipMatches(clipName: string, alias: string): boolean {
  if (clipName === alias) return true;
  if (!clipName.endsWith(alias)) return false;
  const prev = clipName[clipName.length - alias.length - 1];
  return prev === '|' || prev === '_' || prev === ' ';
}

export function findClip(animations: THREE.AnimationClip[], aliases: string[]): THREE.AnimationClip | null {
  // Exact names win first (e.g. KayKit `Idle` over `2H_Melee_Idle`).
  for (const alias of aliases) {
    for (const clip of animations) {
      if (clip.name === alias) return clip;
    }
  }
  for (const alias of aliases) {
    for (const clip of animations) {
      if (clipMatches(clip.name, alias)) return clip;
    }
  }
  return null;
}

/**
 * Measures the RENDERED (skinned) bounds of a model by sampling deformed
 * vertices. Several CC0 rigs store centimetre-scale geometry that is scaled up
 * by large bone transforms, so raw geometry bounds are not reliable for sizing.
 */
function measureSkinnedBounds(root: THREE.Object3D, only?: Set<THREE.Mesh>): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();
  const tmpBox = new THREE.Box3();
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const position = mesh.geometry?.getAttribute?.('position');
    if (!mesh.isMesh || !position) return;
    if (only && !only.has(mesh)) return;
    // Hidden parts (built-in KayKit accessories) do not take part in measuring.
    let visible = true;
    for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
      if (!node.visible) {
        visible = false;
        break;
      }
    }
    if (!visible) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      const step = Math.max(1, Math.floor(position.count / 240));
      for (let i = 0; i < position.count; i += step) {
        mesh.getVertexPosition(i, vertex);
        vertex.applyMatrix4(mesh.matrixWorld).applyMatrix4(invRoot);
        box.expandByPoint(vertex);
      }
    } else {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).applyMatrix4(invRoot);
        box.union(tmpBox);
      }
    }
  });
  return box;
}

export interface GltfActorOptions {
  /** Target world height; the model is scaled uniformly to this height. */
  height?: number;
  /** Rotation around Y so the model faces +Z (game forward). */
  yaw?: number;
  /** Optional clip overrides per state. */
  clips?: Partial<Record<GltfClipState, string[]>>;
  /** Extra shared animation clips (e.g. KayKit Rig_Medium library) for rigs with embedded clips absent. */
  extraAnimations?: THREE.AnimationClip[];
  /** Optional flat material tint (e.g. goblin green). */
  tint?: number;
  tintStrength?: number;
  /** Register in the distance-gated mixer registry. Default true. */
  register?: boolean;
  name?: string;
  /** Hides built-in rigid KayKit accessories bound to hand/head/chest bones. */
  hideBuiltIn?: 'none' | 'handItems' | 'all';
  /** Optional metalness override for every cloned material (armour looks). */
  metalness?: number;
  /** Optional roughness override for every cloned material. */
  roughness?: number;
}

export interface PlayOptions {
  fade?: number;
  restart?: boolean;
  timeScale?: number;
}

/** Rotates a bone in model space (before pivot yaw/scale is applied). */
function rotateBoneInModelSpace(bone: THREE.Bone, axis: THREE.Vector3, angle: number): void {
  if (!bone.parent) return;
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const delta = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  const localDelta = parentQ.clone().invert().multiply(delta).multiply(parentQ);
  bone.quaternion.premultiply(localDelta);
  bone.updateMatrixWorld(true);
}

/** One animated GLB character/creature with its own AnimationMixer and cloned materials. */
export class GltfActor {
  readonly group = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly materials: THREE.MeshStandardMaterial[] = [];
  readonly available = new Map<GltfClipState, string>();
  active = true;
  /** World anchor used for the 35-unit mixer gate. */
  anchor: THREE.Object3D;
  state: GltfClipState | null = null;
  private readonly actions = new Map<GltfClipState, THREE.AnimationAction>();
  private readonly baseColors = new Map<THREE.Material, THREE.Color>();
  private readonly baseEmissive = new Map<THREE.Material, { hex: number; intensity: number }>();
  private flashOn = false;
  private flashKey = '';
  private readonly bodyMeshes: Set<THREE.Mesh>;
  private readonly assetAnimations: THREE.AnimationClip[];
  private readonly sharedRigSource: THREE.AnimationClip[] | null;
  private needsAlign = true;
  private alignFrames = 0;

  constructor(readonly assetKey: GltfKey, options: GltfActorOptions = {}) {
    const asset = assets.get(assetKey);
    if (!asset) throw new Error(`[gltf] asset ${assetKey} is not loaded`);
    this.group.name = options.name ?? `Gltf-${assetKey}`;
    this.anchor = this.group;
    const pivot = new THREE.Group();
    pivot.rotation.y = options.yaw ?? 0;
    pivot.name = 'GltfPivot';
    this.group.add(pivot);

    const model = cloneSkinned(asset.scene) as THREE.Object3D;
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = false;
      object.receiveShadow = false;
      object.frustumCulled = false;
      const list = Array.isArray(object.material)
        ? (object.material as THREE.Material[])
        : [object.material as THREE.Material];
      const cloned = list.map((source) => {
        const material = source.clone() as THREE.MeshStandardMaterial;
        if (material.color) this.baseColors.set(material, material.color.clone());
        if (material.emissive) {
          this.baseEmissive.set(material, { hex: material.emissive.getHex(), intensity: material.emissiveIntensity });
        }
        if (options.metalness !== undefined && 'metalness' in material) {
          (material as THREE.MeshStandardMaterial).metalness = options.metalness;
        }
        if (options.roughness !== undefined && 'roughness' in material) {
          (material as THREE.MeshStandardMaterial).roughness = options.roughness;
        }
        this.materials.push(material);
        return material;
      });
      object.material = Array.isArray(object.material) ? cloned : cloned[0];
    });

    // Keep every cloned node live: the world freezes static matrices AFTER this.
    model.traverse((object) => {
      object.matrixAutoUpdate = true;
      object.matrixWorldAutoUpdate = true;
    });
    pivot.rotation.y = 0;
    pivot.add(model);
    this.model = model;
    this.assetAnimations = asset.animations;
    this.sharedRigSource = options.extraAnimations === getSharedRigClips('medium') ? options.extraAnimations : null;

    // Mandatory anti-T-pose rest fallback: immediately lower both upper arms
    // ~65 degrees with a slight 15-degree forward elbow bend so no rig can
    // render in a T-pose for even one frame before (or without) its Idle clip.
    this.applyRestPose();

    // KayKit characters ship every weapon, shield, hat and cape as rigid parts
    // bound to hand / head / chest bones. We socket our own tintable gear, so
    // hide the built-ins first (NPCs keep their hat).
    const hideBuiltIn = options.hideBuiltIn ?? 'none';
    if (hideBuiltIn !== 'none') {
      model.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
        let bone: THREE.Object3D | null = mesh.parent;
        while (bone && !(bone as THREE.Bone).isBone) bone = bone.parent;
        if (!bone) return;
        if (hideBuiltIn === 'handItems' && bone.name === 'head') return;
        mesh.visible = false;
      });
    }

    // Mixer and clip table first: the idle clip at t=0 gives the real in-game
    // pose for measuring (bind poses can sit off-centre, e.g. KayKit Rogue).
    this.mixer = new THREE.AnimationMixer(model);
    const clipPool = options.extraAnimations?.length ? [...options.extraAnimations, ...asset.animations] : asset.animations;
    for (const state of Object.keys(CLIP_ALIASES) as GltfClipState[]) {
      const aliases = options.clips?.[state] ?? CLIP_ALIASES[state];
      const clip = findClip(clipPool, aliases);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(0);
      this.actions.set(state, action);
      this.available.set(state, clip.name);
    }
    // Body meshes present at construction (gear is socketed later and must not
    // count when the first gameplay pose is measured).
    this.bodyMeshes = new Set();
    model.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) this.bodyMeshes?.add(object as THREE.Mesh);
    });

    // Bind and start Idle immediately when available (shared KayKit clips or
    // embedded animal/monster clips) so the very first rendered frame is posed.
    if (this.actions.has('idle')) {
      this.play('idle', { fade: 0, restart: true });
      this.mixer.update(0);
    }
    this.refreshSkeletons();

    // Size the rig from its rendered (skinned) bounds. Centring and grounding
    // happen in alignToPose() on the first real animation frame: several CC0
    // rigs (KayKit Rogue / Knight) only stand at their gameplay origin once the
    // idle clip is evaluated, so a bind-pose offset would misplace them.
    const targetHeight = options.height ?? 1.8;
    model.position.set(0, 0, 0);
    model.scale.setScalar(1);
    pivot.rotation.y = 0;
    this.group.updateMatrixWorld(true);
    const size = measureSkinnedBounds(this.group).getSize(new THREE.Vector3());
    if (size.y > 0.00001) model.scale.setScalar(targetHeight / size.y);
    pivot.rotation.y = options.yaw ?? 0;
    this.group.updateMatrixWorld(true);
    this.needsAlign = true;

    if (options.tint !== undefined) this.setTint(options.tint, options.tintStrength ?? 0.65);
    if (options.register !== false) registerGltfActor(this);
  }

  get clips(): string[] {
    return Array.from(this.available.values());
  }

  /** Finds a skeleton socket bone (e.g. KayKit `handslot.r`, Quaternius `Palm.R`). */
  findSocket(names: string | string[]): THREE.Object3D | null {
    const list = Array.isArray(names) ? names : [names];
    for (const name of list) {
      // three sanitises glTF node names for animation bindings: `handslot.r` ->
      // `handslotr`, `Palm.R` -> `PalmR`. Accept both spellings.
      const found = this.model.getObjectByName(name) ?? this.model.getObjectByName(name.replace(/[.\[\]\s]/g, ''));
      if (found) return found;
    }
    return null;
  }

  /** Attaches a cloned GLB gear piece to a bone socket. */
  attachGear(socket: string | string[], object: THREE.Object3D | null, transform?: {
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: number;
    /** Scales the piece so its largest dimension is this many world units (metres). */
    fit?: number;
    /** Centres the piece on the socket in X/Z and rests its bottom on the socket (helmets). */
    seat?: boolean;
  }): boolean {
    if (!object) return false;
    const bone = this.findSocket(socket);
    if (!bone) return false;
    const [px, py, pz] = transform?.position ?? [0, 0, 0];
    const [rx, ry, rz] = transform?.rotation ?? [0, 0, 0];
    object.position.set(px, py, pz);
    object.rotation.set(rx, ry, rz);
    object.scale.setScalar(transform?.scale ?? 1);
    if (transform?.fit) {
      // CC0 gear packs mix unit systems (KayKit ~1 unit, Quaternius cm x100):
      // normalise by measured size so every piece fits the same hand/head.
      object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      const largest = Math.max(size.x, size.y, size.z);
      bone.updateWorldMatrix(true, false);
      const boneScale = bone.getWorldScale(new THREE.Vector3()).x || 1;
      if (largest > 1e-6) object.scale.multiplyScalar(transform.fit / (largest * boneScale));
    }
    if (transform?.seat) {
      object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        object.position.x -= center.x;
        object.position.z -= center.z;
        object.position.y -= box.min.y;
      }
    }
    object.name = `${object.name || 'Gear'}-Socketed`;
    bone.add(object);
    bone.updateWorldMatrix(false, true);
    return true;
  }

  detachGear(object: THREE.Object3D | null): void {
    if (!object) return;
    object.removeFromParent();
  }

  /** Material colour tint (cloned materials only; geometry is never modified). */
  setTint(colorHex: number, strength = 0.7): void {
    const target = new THREE.Color(colorHex);
    for (const material of this.materials) {
      if (!material.color) continue;
      const base = this.baseColors.get(material) ?? material.color.clone();
      this.baseColors.set(material, base);
      material.color.copy(base).lerp(target, strength);
    }
  }

  /** Applies a tint to only the materials that pass the filter (used for gear). */
  setFilteredTint(colorHex: number, strength: number, filter: (material: THREE.MeshStandardMaterial) => boolean): void {
    const target = new THREE.Color(colorHex);
    for (const material of this.materials) {
      if (!material.color || !filter(material)) continue;
      const base = this.baseColors.get(material) ?? material.color.clone();
      this.baseColors.set(material, base);
      material.color.copy(base).lerp(target, strength);
    }
  }

  /** Hit flash / wind-up glow via emissive on the cloned materials. */
  setFlash(on: boolean, colorHex = 0xffffff, intensity = 2.3): void {
    const key = `${on ? 1 : 0}|${colorHex}|${intensity}`;
    if (this.flashKey === key) return;
    this.flashKey = key;
    this.flashOn = on;
    for (const material of this.materials) {
      if (!material.emissive) continue;
      const base = this.baseEmissive.get(material) ?? { hex: 0x000000, intensity: 1 };
      this.baseEmissive.set(material, base);
      if (on) {
        material.emissive.setHex(colorHex);
        material.emissiveIntensity = Math.max(intensity, 0.2);
      } else {
        material.emissive.setHex(base.hex);
        material.emissiveIntensity = base.intensity;
      }
    }
  }

  /** Crossfades to a clip state. Attack and Die are one-shot and clamp at the end. */
  play(state: GltfClipState, options: PlayOptions = {}): boolean {
    const action = this.actions.get(state);
    if (!action) return false;
    if (this.state === state && !options.restart) {
      action.setEffectiveTimeScale(options.timeScale ?? 1);
      return true;
    }
    const oneShot =
      state === 'attack' ||
      state === 'attack1hDiag' ||
      state === 'attack1hHoriz' ||
      state === 'attackChop' ||
      state === 'attack2hSlice' ||
      state === 'attack2hChop' ||
      state === 'attack2hSpin' ||
      state === 'rangedShoot' ||
      state === 'spellShoot' ||
      state === 'spellRaise' ||
      state === 'spellLong' ||
      state === 'blockHit' ||
      state === 'cheer' ||
      state === 'die' ||
      state === 'dodgeForward' ||
      state === 'dodgeLeft' ||
      state === 'dodgeRight' ||
      state === 'dodgeBackward' ||
      state === 'jump';
    action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
    action.clampWhenFinished = oneShot;
    action.enabled = true;
    action.setEffectiveTimeScale(options.timeScale ?? 1);
    action.reset();
    action.setEffectiveWeight(1);
    action.fadeIn(options.fade ?? 0.16);
    action.play();
    const previous = this.state ? this.actions.get(this.state) : undefined;
    if (previous && previous !== action) previous.fadeOut(options.fade ?? 0.16);
    this.state = state;
    return true;
  }

  /** Hard anti-T-pose fallback applied before the first rendered frame. */
  private applyRestPose(): void {
    this.model.updateMatrixWorld(true);
    const upperArms: Array<{ bone: THREE.Bone; side: number }> = [];
    const lowerArms: THREE.Bone[] = [];
    const pos = new THREE.Vector3();
    this.model.traverse((object) => {
      const bone = object as THREE.Bone;
      if (!bone.isBone) return;
      const key = bone.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isUpper = key === 'upperarml' || key === 'upperarmr' || key === 'arml' || key === 'armr';
      const isLower = key === 'lowerarml' || key === 'lowerarmr' || key === 'forearml' || key === 'forearmr';
      if (!isUpper && !isLower) return;
      bone.getWorldPosition(pos);
      if (isUpper) upperArms.push({ bone, side: pos.x >= 0 ? 1 : -1 });
      else lowerArms.push(bone);
    });
    const zAxis = new THREE.Vector3(0, 0, 1);
    const xAxis = new THREE.Vector3(1, 0, 0);
    const downAngle = THREE.MathUtils.degToRad(65);
    const elbowAngle = THREE.MathUtils.degToRad(15);
    for (const { bone, side } of upperArms) {
      rotateBoneInModelSpace(bone, zAxis, -side * downAngle);
    }
    this.model.updateMatrixWorld(true);
    for (const bone of lowerArms) {
      rotateBoneInModelSpace(bone, xAxis, -elbowAngle);
    }
    this.model.updateMatrixWorld(true);
  }

  private refreshSkeletons(): void {
    this.model.updateMatrixWorld(true);
    this.model.traverse((object) => {
      const mesh = object as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) mesh.skeleton?.update();
    });
  }

  /** Rebinds clips that arrived after this actor spawned (shared KayKit library). */
  bindSharedRigClips(): boolean {
    if (!this.sharedRigSource || this.sharedRigSource.length === 0) return false;
    const clipPool = [...this.sharedRigSource, ...this.assetAnimations];
    let changed = false;
    for (const state of Object.keys(CLIP_ALIASES) as GltfClipState[]) {
      if (this.actions.has(state)) continue;
      const clip = findClip(clipPool, CLIP_ALIASES[state]);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(0);
      this.actions.set(state, action);
      this.available.set(state, clip.name);
      changed = true;
    }
    if (!this.state && this.actions.has('idle')) {
      if (this.play('idle', { fade: 0, restart: true })) {
        this.mixer.update(0);
        changed = true;
      }
    }
    return changed;
  }

  /** Centre + ground the body on the actor root from a live animated pose. */
  private alignToPose(): void {
    this.needsAlign = false;
    const pivot = this.model.parent;
    if (!pivot) return;
    const yaw = pivot.rotation.y;
    pivot.rotation.y = 0;
    this.group.updateMatrixWorld(true);
    const box = measureSkinnedBounds(this.group, this.bodyMeshes);
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      this.model.position.x -= center.x;
      this.model.position.y -= box.min.y;
      this.model.position.z -= center.z;
    }
    pivot.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
  }

  update(dt: number): void {
    // Safety net: no spawned GLB actor may sit in its bind/T-pose without an active clip.
    if (!this.state) this.play('idle', { fade: 0, restart: true });
    this.mixer.update(dt);
    if (this.needsAlign) {
      // Wait a few animated frames: clip evaluation is only reliable once the
      // mixer has run in the real update loop.
      this.alignFrames += 1;
      if (this.alignFrames >= 3) this.alignToPose();
    }
  }

  dispose(): void {
    unregisterGltfActor(this);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    for (const material of this.materials) material.dispose();
    this.group.removeFromParent();
  }
}

// ---------------------------------------------------------------------------
// Registry: every active mixer advances every frame regardless of chunk culling
// ---------------------------------------------------------------------------

export const GLTF_UPDATE_RADIUS = Number.POSITIVE_INFINITY;
const actorRegistry = new Set<GltfActor>();
const anchorScratch = new THREE.Vector3();
let lastUpdatedActors = 0;

export function registerGltfActor(actor: GltfActor): void {
  actorRegistry.add(actor);
}

export function unregisterGltfActor(actor: GltfActor): void {
  actorRegistry.delete(actor);
}

/** QA/runtime helper: named ambient NPC actors currently registered. */
export function getNamedNpcActors(): GltfActor[] {
  const out: GltfActor[] = [];
  for (const actor of actorRegistry) if (actor.group.userData.npcStation) out.push(actor);
  return out;
}

/** Called when the shared KayKit clip library finishes loading. */
export function refreshSharedRigActors(): number {
  let rebound = 0;
  for (const actor of actorRegistry) {
    if (actor.bindSharedRigClips()) rebound += 1;
  }
  return rebound;
}

/** Advances every active mixer regardless of chunk culling so NPCs never freeze or T-pose. */
export function updateGltfActors(dt: number, _px: number, _pz: number): number {
  let updated = 0;
  for (const actor of actorRegistry) {
    if (!actor.active) continue;
    actor.update(dt);
    updated += 1;
  }
  lastUpdatedActors = updated;
  return updated;
}

export function gltfActorStats(): { actors: number; updated: number; radius: number } {
  return { actors: actorRegistry.size, updated: lastUpdatedActors, radius: GLTF_UPDATE_RADIUS };
}

/** QA helper: actors currently in the registry with their clip names and positions. */
export function gltfActorSnapshot(): Array<{ key: string; name: string; state: string | null; clips: string[]; x: number; z: number; active: boolean }> {
  // QA helper: every registered actor exposes its bound state/clips for runtime checks.
  const out: Array<{ key: string; name: string; state: string | null; clips: string[]; x: number; z: number; active: boolean }> = [];
  for (const actor of actorRegistry) {
    actor.anchor.getWorldPosition(anchorScratch);
    out.push({
      key: actor.assetKey,
      name: actor.group.name,
      state: actor.state,
      clips: actor.clips,
      x: Number(anchorScratch.x.toFixed(2)),
      z: Number(anchorScratch.z.toFixed(2)),
      active: actor.active,
    });
  }
  return out;
}
