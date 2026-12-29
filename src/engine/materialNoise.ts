import * as THREE from 'three';
import { getPbrTexture } from '../world/pbrTextures';

export interface MacroVariationOptions {
  /** Base frequency multiplier for the low-frequency world-space noise. */
  scale?: number;
  /** Overall strength of the colour/value break-up. */
  strength?: number;
  /** Warm-to-cool tint mix amount. */
  warmShift?: number;
  /** Blend two-octave painterly emerald/sunlit meadow tones (grass only). */
  meadow?: boolean;
  /** Enable 2.0-unit Ground054 sand + dry_river_pebbles shoreline blend from the `shore` attribute. */
  shoreline?: boolean;
  /** Rotated dual-UV anti-tiling grass with regional biome palettes and road-shoulder mud. */
  antiTileGrass?: boolean;
}

/**
 * Injects subtle low-frequency world-space macro colour variation into a
 * ground material. Breaks up repeating tiled textures without adding any draw
 * calls or per-frame CPU work, and supports both merged geometry and
 * InstancedMesh (aprons).
 */
export function applyGroundMacroVariation<T extends THREE.Material>(
  material: T,
  options: MacroVariationOptions = {},
): T {
  const scale = options.scale ?? 1;
  const strength = options.strength ?? 1;
  const warm = options.warmShift ?? 1;
  const meadow = options.meadow === true;
  const shoreline = options.shoreline === true;
  const antiTileGrass = options.antiTileGrass === true;
  const key = `wayward-ground-macro-v5-${scale}-${strength}-${warm}-${meadow ? 1 : 0}-${shoreline ? 1 : 0}-${antiTileGrass ? 1 : 0}`;
  const meadowCode = meadow
    ? `
        // Two-octave painterly meadow: rich emerald #3d7222, sunlit #6ca636 and subtle dusty wear.
        float waywardMeadowA = waywardMacroNoise(vWaywardMacroPos.xz * 0.011 + vec2(4.2, 9.1));
        float waywardMeadowB = waywardMacroNoise(vWaywardMacroPos.xz * 0.043 + vec2(21.7, 3.4));
        float waywardMeadow = waywardMeadowA * 0.7 + waywardMeadowB * 0.3;
        vec3 waywardEmerald = vec3(0.239, 0.447, 0.133);
        vec3 waywardSunlit = vec3(0.424, 0.651, 0.212);
        vec3 waywardDust = vec3(0.58, 0.51, 0.34);
        vec3 waywardMeadowTint = mix(waywardEmerald, waywardSunlit, smoothstep(0.28, 0.78, waywardMeadow));
        float waywardDustMask = smoothstep(0.66, 0.86, waywardMacroNoise(vWaywardMacroPos.xz * 0.07 + 71.3)) * 0.18;
        waywardMeadowTint = mix(waywardMeadowTint, waywardDust, waywardDustMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (waywardMeadowTint * 2.15), 0.5);
      `
    : '';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWaywardMacroPos;' +
          (shoreline ? '\nattribute float shore;\nattribute float coast;\nvarying float vWaywardShore;\nvarying float vWaywardCoast;' : '') +
          (antiTileGrass ? '\nattribute float roadShoulder;\nvarying float vWaywardRoadShoulder;' : ''),
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 waywardWorldPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          waywardWorldPos = instanceMatrix * waywardWorldPos;
        #endif
        vWaywardMacroPos = (modelMatrix * waywardWorldPos).xyz;` +
          (shoreline ? '\n        vWaywardShore = shore;\n        vWaywardCoast = coast;' : '') +
          (antiTileGrass ? '\n        vWaywardRoadShoulder = roadShoulder;' : ''),
      );
    if (antiTileGrass) {
      shader.uniforms.tWaywardGrass = { value: getPbrTexture('grassGround', 1, 1) };
      shader.uniforms.tWaywardSparse = { value: getPbrTexture('sparseGrass', 1, 1) };
      shader.uniforms.tWaywardMud = { value: getPbrTexture('mudForest', 1, 1) };
    }
    if (shoreline) {
      const gTex = getPbrTexture('ground054Color', 1, 1);
      const pTex = getPbrTexture('riverPebbles', 1, 1);
      const sTex = getPbrTexture('sparseGrass', 1, 1);
      shader.uniforms.tWaywardGround054 = { value: gTex };
      shader.uniforms.tWaywardPebbles = { value: pTex };
      shader.uniforms.tWaywardSparse = { value: sTex };
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWaywardMacroPos;
        ${shoreline ? 'varying float vWaywardShore; varying float vWaywardCoast; uniform sampler2D tWaywardGround054; uniform sampler2D tWaywardPebbles;' : ''}
        ${antiTileGrass ? 'varying float vWaywardRoadShoulder; uniform sampler2D tWaywardGrass; uniform sampler2D tWaywardMud;' : ''}
        ${shoreline || antiTileGrass ? 'uniform sampler2D tWaywardSparse;' : ''}
        float waywardMacroHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float waywardMacroNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(waywardMacroHash(i), waywardMacroHash(i + vec2(1.0, 0.0)), u.x),
            mix(waywardMacroHash(i + vec2(0.0, 1.0)), waywardMacroHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        vec3 waywardMacroTint(vec3 wp) {
          vec2 p = wp.xz * ${(0.028 * scale).toFixed(5)};
          float n1 = waywardMacroNoise(p);
          float n2 = waywardMacroNoise(p * 2.7 + 17.3);
          float n3 = waywardMacroNoise(p * 7.1 + 41.7);
          float variation = 1.0
            + (n1 - 0.5) * ${(0.24 * strength).toFixed(4)}
            + (n2 - 0.5) * ${(0.11 * strength).toFixed(4)}
            + (n3 - 0.5) * ${(0.05 * strength).toFixed(4)};
          vec3 shift = mix(vec3(0.94, 0.99, 0.90), vec3(1.07, 1.03, 0.90), n1 * ${warm.toFixed(3)});
          return shift * variation;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb *= waywardMacroTint(vWaywardMacroPos);${meadowCode}
        ${antiTileGrass ? `
        // Rotated dual-UV anti-tiling: 0 deg at 6.0-unit scale blended with 37 deg
        // (0.64577 rad) at 13.5-unit scale through low-frequency world noise.
        vec2 waywardGrassWp = vWaywardMacroPos.xz;
        vec2 waywardUvA = waywardGrassWp / 6.0;
        float waywardCa = cos(0.6457718);
        float waywardSa = sin(0.6457718);
        vec2 waywardUvB = (mat2(waywardCa, -waywardSa, waywardSa, waywardCa) * waywardGrassWp) / 13.5;
        vec3 waywardGrassA = texture2D(tWaywardGrass, waywardUvA).rgb;
        vec3 waywardGrassB = texture2D(tWaywardGrass, waywardUvB).rgb;
        vec3 waywardSparseA = texture2D(tWaywardSparse, waywardUvA * 1.04).rgb;
        vec3 waywardSparseB = texture2D(tWaywardSparse, waywardUvB * 1.07).rgb;
        vec3 waywardMudTex = texture2D(tWaywardMud, mix(waywardUvA, waywardUvB, 0.45) * 0.92).rgb;
        float waywardTileNoise = smoothstep(0.24, 0.78, waywardMacroNoise(waywardGrassWp * 0.021 + 7.3));
        float waywardFineNoise = waywardMacroNoise(waywardGrassWp * 0.085 + 2.1);
        vec3 waywardGrassTex = mix(waywardGrassA, waywardGrassB, 0.3 + waywardTileNoise * 0.45);
        vec3 waywardSparseTex = mix(waywardSparseA, waywardSparseB, 0.32 + waywardTileNoise * 0.42);
        // Lush sunlit Emberwood & Sunvale meadow (#78bd42) with lighter patches.
        vec3 waywardLush = waywardGrassTex * vec3(0.78, 1.12, 0.62) * 1.28;
        float waywardPatch = smoothstep(0.55, 0.82, waywardMacroNoise(waywardGrassWp * 0.036 + 19.4));
        waywardLush = mix(waywardLush, waywardLush * vec3(1.17, 1.10, 0.8), waywardPatch * 0.4);
        // Deep mossy emerald Whispering Woods & Murkwater Fen (#327536 + mud_forest).
        vec3 waywardForest = mix(waywardGrassTex, waywardMudTex, 0.32 + waywardTileNoise * 0.12) * vec3(0.5, 0.9, 0.54) * 1.42;
        // Drier golden-sage Ironridge & North Frontier highlands (#92a64c).
        vec3 waywardHighland = waywardSparseTex * vec3(0.82, 0.9, 0.48) * 1.52;
        float waywardLushW = exp(-pow(distance(waywardGrassWp, vec2(18.0, 88.0)) / 82.0, 2.0))
          + 0.65 * exp(-pow(distance(waywardGrassWp, vec2(55.0, 126.0)) / 45.0, 2.0))
          + 0.4 * exp(-pow(distance(waywardGrassWp, vec2(0.0, 42.0)) / 36.0, 2.0));
        float waywardForestW = exp(-pow(distance(waywardGrassWp, vec2(-122.0, 18.0)) / 64.0, 2.0))
          + exp(-pow(distance(waywardGrassWp, vec2(-120.0, -62.0)) / 56.0, 2.0))
          + exp(-pow(distance(waywardGrassWp, vec2(110.0, 118.0)) / 48.0, 2.0));
        float waywardHighW = exp(-pow(distance(waywardGrassWp, vec2(124.0, 16.0)) / 55.0, 2.0))
          + exp(-pow(distance(waywardGrassWp, vec2(42.0, -140.0)) / 92.0, 2.0))
          + 0.75 * exp(-pow(distance(waywardGrassWp, vec2(126.0, -120.0)) / 64.0, 2.0));
        float waywardWSum = waywardLushW + waywardForestW + waywardHighW + 0.06;
        vec3 waywardBiome = (waywardLush * waywardLushW + waywardForest * waywardForestW + waywardHighland * waywardHighW) / waywardWSum;
        float waywardBiomeWeight = clamp((waywardLushW + waywardForestW + waywardHighW) / (waywardWSum - 0.06 + 0.001), 0.0, 1.0);
        // Far edges fall back to highland sage; covered regions use their blend.
        vec3 waywardGrassFinal = mix(waywardHighland, waywardBiome, waywardBiomeWeight);
        // Subtle packed-earth shoulder blend from roadShoulder + noise.
        float waywardShoulder = smoothstep(0.08, 0.92, clamp(vWaywardRoadShoulder, 0.0, 1.0) + (waywardFineNoise - 0.5) * 0.28);
        vec3 waywardEarth = waywardMudTex * vec3(0.9, 0.8, 0.62) * 1.18;
        waywardGrassFinal = mix(waywardGrassFinal, waywardEarth, waywardShoulder * 0.62);
        diffuseColor.rgb = waywardGrassFinal;
        ` : ''}
        ${shoreline ? `
        // Multi-tone meadow/forest grass: blend sparse grass across world noise.
        vec2 waywardGrassUv = vWaywardMacroPos.xz * 0.3;
        vec3 waywardSparse = texture2D(tWaywardSparse, waywardGrassUv * 1.35).rgb;
        float waywardSparseMix = smoothstep(0.35, 0.75, waywardMacroNoise(vWaywardMacroPos.xz * 0.024 + 11.7)) * 0.32;
        diffuseColor.rgb = mix(diffuseColor.rgb, waywardSparse * vec3(0.86, 1.02, 0.72), waywardSparseMix);
        // 1.2-unit riverbank skirt (#dfc896 + pebbles) and 4.0-unit outer golden beach (#e2cb98).
        float waywardShore = smoothstep(0.08, 0.92, clamp(vWaywardShore, 0.0, 1.0));
        float waywardCoast = smoothstep(0.05, 0.95, clamp(vWaywardCoast, 0.0, 1.0));
        float waywardBeach = max(waywardShore, waywardCoast);
        if (waywardBeach > 0.001) {
          vec2 waywardShoreUv = vWaywardMacroPos.xz * 0.42;
          vec3 waywardSandTex = mix(
            texture2D(tWaywardGround054, waywardShoreUv).rgb,
            texture2D(tWaywardPebbles, waywardShoreUv * 1.17).rgb,
            smoothstep(0.32, 0.68, waywardMacroNoise(vWaywardMacroPos.xz * 0.85 + 3.1)) * (1.0 - waywardCoast * 0.75)
          );
          vec3 waywardRiverSand = waywardSandTex * vec3(0.875, 0.784, 0.588) * 1.35;
          vec3 waywardBeachSand = waywardSandTex * vec3(0.886, 0.796, 0.596) * 1.42;
          vec3 waywardSand = mix(waywardRiverSand, waywardBeachSand, waywardCoast);
          diffuseColor.rgb = mix(diffuseColor.rgb, waywardSand, waywardBeach * 0.94);
          // Subtle soft surf foam line where the sandy beach meets the outer ocean.
          float waywardFoamNoise = waywardMacroNoise(vWaywardMacroPos.xz * 0.55 + 9.7);
          float waywardFoam = smoothstep(0.86, 0.99, waywardCoast) * (0.35 + 0.45 * waywardFoamNoise);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.98, 0.98), waywardFoam);
        }` : ''}`,
      );
  };
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
  return material;
}

/**
 * Feathered dirt-road edge shader. Geometry carries a 0..1 `roadFeather`
 * attribute (1 on the outer edge, 0 in the solid dirt middle); the fragment
 * shader smoothsteps that edge into the surrounding grass colour so road
 * ribbons never end in a razor-sharp tape border.
 */
export function applyRoadEdgeFeather<T extends THREE.Material>(material: T): T {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roadFeather;\nvarying float vRoadFeather;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadFeather = roadFeather;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoadFeather;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float waywardFeather = smoothstep(0.0, 1.0, clamp(vRoadFeather, 0.0, 1.0));
        float waywardFeatherNoise = waywardMacroNoise(vWaywardMacroPos.xz * 8.5) * 0.22;
        float waywardFeatherMix = smoothstep(0.08, 0.96, waywardFeather + (waywardFeatherNoise - 0.11) * step(0.001, waywardFeather));
        vec3 waywardGrassEdge = vec3(0.31, 0.48, 0.21) * (0.8 + waywardMacroNoise(vWaywardMacroPos.xz * 0.12) * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, waywardGrassEdge, waywardFeatherMix * 0.9);`,
      );
  };
  material.customProgramCacheKey = () => 'wayward-road-feather-v1';
  material.needsUpdate = true;
  return material;
}

/**
 * Feathered quarry-road edge shader: blends the outer ribbon into the loaded
 * rocky_terrain texture instead of green meadow grass.
 */
export function applyRockRoadEdgeFeather<T extends THREE.Material>(material: T, edgeTexture: THREE.Texture | null): T {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roadFeather;\nvarying float vRoadFeather;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadFeather = roadFeather;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoadFeather;\nuniform sampler2D uWaywardRockEdge;\nuniform float uWaywardRockEdgeOn;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float waywardRockFeather = clamp(vRoadFeather, 0.0, 1.0);
        vec3 waywardRockSample = texture2D(uWaywardRockEdge, vMapUv * 3.0).rgb;
        vec3 waywardRockEdge = mix(vec3(0.56, 0.6, 0.64), waywardRockSample, uWaywardRockEdgeOn);
        float waywardRockMix = smoothstep(0.05, 0.96, waywardRockFeather);
        diffuseColor.rgb = mix(diffuseColor.rgb, waywardRockEdge * vec3(0.86, 0.9, 0.95), waywardRockMix * 0.96);`,
      );
    const fallbackMap = (material as unknown as { map?: THREE.Texture | null }).map ?? null;
    shader.uniforms.uWaywardRockEdge = { value: edgeTexture ?? fallbackMap };
    shader.uniforms.uWaywardRockEdgeOn = { value: edgeTexture ? 1 : 0 };
  };
  material.customProgramCacheKey = () => 'wayward-rock-road-feather-v1';
  material.needsUpdate = true;
  return material;
}
