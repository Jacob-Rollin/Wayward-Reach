import * as THREE from 'three';
import type { ZoneId } from '../game/config';
import { setMaxTextureAnisotropy } from '../world/textures';
import { prewarmPbrTextures, refreshPbrAnisotropy } from '../world/pbrTextures';

/** Linear horizon fog: distant terrain softens at 48 units and vanishes by 96 units.
 *  The scene background always matches the fog horizon colour for a seamless blend. */
const FOG_NEAR = 48;
const FOG_FAR = 96;
/** Sky and horizon layers sit well beyond the playable ±180 map and follow the camera. */
const SKY_DOME_RADIUS = 1150;
const HORIZON_RING_RADIUS = 1000;
const SKY_TOP_OVERWORLD = 0x5a9edb;
const SKY_TOP_ROBOT = 0x0b0a26;
const SKY_NEBULA = 0x7b4cff;

interface ZoneEnvTheme {
  bg: number;
  fog: number;
  skyTop: number;
  sun: number;
  sunIntensity: number;
  rim: number;
  rimIntensity: number;
  near: number;
  far: number;
}

// Biome-adaptive atmosphere: warm gold + azure sky in Emberwood/Sunvale, cool
// emerald mist in Whispering Woods/Murkwater Fen, amber-ash + sunset rim in
// Ironridge Quarry/Scorched Summit.
const ZONE_ENV: Record<ZoneId, ZoneEnvTheme> = {
  village: { bg: 0xe3e4cf, fog: 0xe3e4cf, skyTop: 0x4c97da, sun: 0xfff0d4, sunIntensity: 3.1, rim: 0x9fd8ff, rimIntensity: 0.85, near: FOG_NEAR, far: FOG_FAR },
  woods: { bg: 0xc7ead8, fog: 0xc7ead8, skyTop: 0x6fa392, sun: 0xc7ead8, sunIntensity: 2.55, rim: 0xaeead4, rimIntensity: 1.05, near: FOG_NEAR, far: FOG_FAR },
  quarry: { bg: 0xe7cbb0, fog: 0xe7cbb0, skyTop: 0x8290a8, sun: 0xffc58e, sunIntensity: 2.95, rim: 0xff9a5a, rimIntensity: 1.35, near: FOG_NEAR, far: FOG_FAR },
  outpost: { bg: 0xdde2d0, fog: 0xdde2d0, skyTop: 0x5c99cf, sun: 0xfff0d4, sunIntensity: 3.0, rim: 0xa8d8ff, rimIntensity: 0.9, near: FOG_NEAR, far: FOG_FAR },
  fen: { bg: 0xc7ead8, fog: 0xc7ead8, skyTop: 0x6c9e97, sun: 0xc7ead8, sunIntensity: 2.45, rim: 0xa8e2d0, rimIntensity: 1.05, near: FOG_NEAR, far: FOG_FAR },
  summit: { bg: 0xe7cbb0, fog: 0xe7cbb0, skyTop: 0x7d7a96, sun: 0xffbf86, sunIntensity: 2.85, rim: 0xff8c52, rimIntensity: 1.4, near: FOG_NEAR, far: FOG_FAR },
  wilderness: { bg: 0xb8b0b0, fog: 0xb8b0b0, skyTop: 0x6f7d92, sun: 0xffe2c2, sunIntensity: 2.8, rim: 0xd9b6c8, rimIntensity: 1.0, near: FOG_NEAR, far: FOG_FAR },
  robot: { bg: 0x2a2356, fog: 0x2a2356, skyTop: SKY_TOP_ROBOT, sun: 0xffc98a, sunIntensity: 3.05, rim: 0x9fd8ff, rimIntensity: 0.85, near: FOG_NEAR, far: FOG_FAR },
};

const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uNebula;
uniform float uRobot;
uniform float uTime;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  float t = pow(h, 0.55);
  vec3 col = mix(uHorizon, uTop, t);
  // Warm horizon mist glow; swaps to indigo/violet nebula + circuit sky in The Iron Lattice.
  col += uHorizon * pow(1.0 - h, 5.0) * (0.18 - uRobot * 0.12);
  float band = sin(d.x * 9.0 + d.z * 7.0 + uTime * 0.025) * 0.5 + 0.5;
  float band2 = sin(d.x * 4.0 - d.z * 11.0 - uTime * 0.02) * 0.5 + 0.5;
  col = mix(col, uNebula, uRobot * smoothstep(0.03, 0.52, h) * (0.08 + band * band2 * 0.26));
  if (uRobot > 0.01) {
    float circuitX = smoothstep(0.955, 0.992, abs(sin(d.x * 27.0 + d.z * 5.0 + uTime * 0.025)));
    float circuitZ = smoothstep(0.955, 0.992, abs(sin(d.z * 23.0 - d.x * 4.0 - uTime * 0.02)));
    float lines = max(circuitX, circuitZ) * smoothstep(0.12, 0.46, h) * uRobot;
    col += vec3(0.28, 0.36, 0.95) * lines * 0.38;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/** One merged low-poly ring of distant mountains (overworld) or cyber-spires (robot world). */
function buildHorizonRingGeometry(radius: number, seed: number, robot: boolean): THREE.BufferGeometry {
  let state = seed >>> 0;
  const rnd = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const positions: number[] = [];
  const colors: number[] = [];
  const dark = new THREE.Color(robot ? 0x17142f : 0x33485c);
  const mid = new THREE.Color(robot ? 0x3b2b78 : 0x4d6479);
  const peak = new THREE.Color(robot ? 0x8f7bff : 0x7c91a3);
  const neonA = new THREE.Color(0x62e6ff);
  const neonB = new THREE.Color(0xb48cff);
  const push = (x: number, y: number, z: number, c: THREE.Color): void => {
    positions.push(x, y, z);
    colors.push(c.r, c.g, c.b);
  };
  const peakTri = (
    cx: number, cz: number, tx: number, tz: number, nx: number, nz: number,
    halfW: number, halfD: number, height: number, leanX: number, leanZ: number,
    baseColor: THREE.Color, topColor: THREE.Color, baseY: number,
  ): void => {
    const ix0 = cx - tx * halfW - nx * halfD;
    const iz0 = cz - tz * halfW - nz * halfD;
    const ix1 = cx + tx * halfW - nx * halfD;
    const iz1 = cz + tz * halfW - nz * halfD;
    const ox0 = cx - tx * halfW + nx * halfD;
    const oz0 = cz - tz * halfW + nz * halfD;
    const ox1 = cx + tx * halfW + nx * halfD;
    const oz1 = cz + tz * halfW + nz * halfD;
    const ax = cx + leanX;
    const az = cz + leanZ;
    const ay = baseY + height;
    // Inner, left, right and outer faces; all share the dark base and lighter peak tint.
    // Winding faces outward so BackSide material renders the ring from inside the camera.
    push(ix0, baseY, iz0, baseColor); push(ax, ay, az, topColor); push(ix1, baseY, iz1, baseColor);
    push(ix0, baseY, iz0, mid); push(ax, ay, az, topColor); push(ox0, baseY, oz0, mid);
    push(ix1, baseY, iz1, baseColor); push(ax, ay, az, topColor); push(ox1, baseY, oz1, baseColor);
    push(ox0, baseY, oz0, mid); push(ax, ay, az, baseColor); push(ox1, baseY, oz1, mid);
  };
  const count = robot ? 64 : 56;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const tx = -sinA;
    const tz = cosA;
    const r = radius + (rnd() - 0.5) * 36;
    const cx = cosA * r;
    const cz = sinA * r;
    if (robot) {
      const halfW = 6 + rnd() * 8;
      const halfD = 6 + rnd() * 8;
      const height = 48 + rnd() * 105;
      const lean = (rnd() - 0.5) * 14;
      peakTri(cx, cz, tx, tz, cosA, sinA, halfW, halfD, height, tx * lean, tz * lean, dark, rnd() < 0.35 ? mid : dark, -2.5);
      if (rnd() < 0.5) {
        const neon = rnd() < 0.5 ? neonA : neonB;
        peakTri(cx + tx * (rnd() - 0.5) * 6, cz + tz * (rnd() - 0.5) * 6, tx, tz, cosA, sinA, 2.6, 2.6, 7 + rnd() * 12, 0, 0, neon, neon, -2 + height);
      } else {
        // Rooftop beacon stripe on the taller spires.
        peakTri(cx, cz, tx, tz, cosA, sinA, halfW * 0.42, halfD * 0.42, height * 0.16, 0, 0, neonA, neonA, -2 + height - 5);
      }
    } else {
      const halfW = 17 + rnd() * 14;
      const halfD = 15 + rnd() * 13;
      const height = 44 + rnd() * 68;
      peakTri(cx, cz, tx, tz, cosA, sinA, halfW, halfD, height, tx * (rnd() - 0.5) * 12, tz * (rnd() - 0.5) * 12, dark, peak, -2.5);
      const a2 = a + (0.5 / count) * Math.PI * 2;
      const cx2 = Math.cos(a2) * (r + (rnd() - 0.5) * 26);
      const cz2 = Math.sin(a2) * (r + (rnd() - 0.5) * 26);
      peakTri(cx2, cz2, -Math.sin(a2), Math.cos(a2), Math.cos(a2), Math.sin(a2), halfW * 0.56, halfD * 0.6, height * (0.35 + rnd() * 0.35), 0, (rnd() - 0.5) * 5, mid, peak, -2.5);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Owns the Three.js renderer, scene, camera, lights, horizon fog and the
 * adaptive pixel-ratio/FPS guard. Game keeps references to the same
 * renderer/scene/camera instances so existing code and QA hooks are unchanged.
 */
export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  rimLight!: THREE.DirectionalLight;

  // Compatibility fields for existing QA hooks. Resolution never scales down
  // at runtime: the canvas renders at the device pixel ratio (max 1.5x).
  lowPower = false;
  resolutionScale = 1;
  fpsGuardActive = false;
  readonly isMobile: boolean;
  basePixelRatio = 1;
  shadowTick = 1;
  perfStable = 0;
  perfClock = 0;
  perfFrames = 0;
  private appliedPixelRatio = 0;
  private lastViewWidth = 0;
  private lastViewHeight = 0;
  private envManaged = true;
  private readonly envTarget = {
    bg: new THREE.Color(0xc8c4ad),
    fog: new THREE.Color(0xc8c4ad),
    skyTop: new THREE.Color(SKY_TOP_OVERWORLD),
    sun: new THREE.Color(0xffc98a),
    sunIntensity: 3.05,
    rim: new THREE.Color(0x9fd8ff),
    rimIntensity: 0.85,
    near: FOG_NEAR,
    far: FOG_FAR,
  };
  private skyDome!: THREE.Mesh;
  private horizonOverworld!: THREE.Mesh;
  private horizonRobot!: THREE.Mesh;
  private skyUniforms!: {
    uTop: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uNebula: { value: THREE.Color };
    uRobot: { value: number };
    uTime: { value: number };
  };
  private readonly skyTopOverworld = new THREE.Color(SKY_TOP_OVERWORLD);
  private readonly skyTopRobot = new THREE.Color(SKY_TOP_ROBOT);
  private readonly skyNebula = new THREE.Color(SKY_NEBULA);
  private robotEnvironment = false;
  private undergroundBackdrop = false;
  private lastZoneId: import('../game/config').ZoneId = 'village';
  private robotMix = 0;

  constructor(canvas: HTMLCanvasElement) {
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
    const narrowTouch = hasTouch
      && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 768;
    this.isMobile = uaMobile || narrowTouch;
    const contextOptions: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    };
    // Three.js always asks for an alpha context by default. Creating the WebGL2
    // context here with alpha:false gives iOS Safari an opaque canvas for direct
    // hardware scanout instead of compositing the whole framebuffer each frame.
    const gl = canvas.getContext('webgl2', contextOptions) ?? canvas.getContext('webgl', contextOptions);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      ...(gl ? { context: gl } : {}),
      antialias: false,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    setMaxTextureAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
    refreshPbrAnisotropy();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Soft real-time golden-hour shadows around the player (small shadow
    // camera, 1024 map) paired with the pooled contact-shadow discs.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    // Sky dome (1150) and horizon ring (1000) sit far outside the ±180 map;
    // the 1600 far plane keeps all atmosphere and outer ruins unclipped.
    this.scene.background = new THREE.Color(0xc8c4ad);
    this.scene.fog = new THREE.Fog(0xc8c4ad, FOG_NEAR, FOG_FAR);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1600);
    this.sun = this.setupLights();
    this.createAtmosphere();
  }

  /** Publishes the top sky colour so Game preview/title code can match it if needed. */
  get skyTopColor(): number {
    return SKY_TOP_OVERWORLD;
  }

  private createAtmosphere(): void {
    const uniforms = {
      uTop: { value: this.skyTopOverworld.clone() },
      uHorizon: { value: new THREE.Color(0xc8c4ad) },
      uNebula: { value: this.skyNebula.clone() },
      uRobot: { value: 0 },
      uTime: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.skyUniforms = uniforms;
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(SKY_DOME_RADIUS, 24, 16), skyMat);
    this.skyDome.name = 'SkyDome';
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -1000;
    this.scene.add(this.skyDome);

    const ringMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: true,
      side: THREE.BackSide,
    });
    this.horizonOverworld = new THREE.Mesh(buildHorizonRingGeometry(HORIZON_RING_RADIUS, 0x51f15e, false), ringMat);
    this.horizonOverworld.name = 'DistantMountainRing';
    this.horizonOverworld.frustumCulled = false;
    this.horizonOverworld.renderOrder = -900;
    this.scene.add(this.horizonOverworld);

    this.horizonRobot = new THREE.Mesh(buildHorizonRingGeometry(HORIZON_RING_RADIUS, 0x1a7c0e, true), ringMat);
    this.horizonRobot.name = 'DistantCyberSpireRing';
    this.horizonRobot.frustumCulled = false;
    this.horizonRobot.renderOrder = -900;
    this.horizonRobot.visible = false;
    this.scene.add(this.horizonRobot);
  }

  private setupLights(): THREE.DirectionalLight {
    // Bright cool sky fill paired with a lively meadow bounce so wooden fences,
    // logs, cows and rocks keep warm natural browns and greys inside shadows.
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x84a96b, 1.15);
    this.scene.add(hemi);

    // Warm golden-hour sun with soft real-time shadows that follow the player.
    const sun = new THREE.DirectionalLight(0xffc98a, 3.05);
    sun.position.set(23, 35, 17);
    sun.target.position.set(0, 0, 86);
    sun.castShadow = true;
    const shadowSize = this.isMobile ? 512 : 1024;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 32;
    sun.shadow.camera.bottom = -28;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 95;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);

    // Cheap cool back/rim key that follows the player opposite the sun. No
    // shadows, so it costs one light evaluation and adds edge highlights.
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.85);
    rim.position.set(-20, 18, -16);
    rim.target.position.set(0, 0.8, 86);
    rim.castShadow = false;
    this.scene.add(rim, rim.target);
    this.rimLight = rim;
    return sun;
  }

  /**
   * Mobile touch screens use 1:1 pixels to cut GPUs fill work by over half.
   * Other screens cap at 1.5x. The ratio never changes at runtime.
   */
  applyPixelRatio(): void {
    const mobileTouch = (this.isMobile || (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window)
      && window.innerWidth < 768;
    const ratio = mobileTouch ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.basePixelRatio = ratio;
    if (Math.abs(ratio - this.appliedPixelRatio) < 0.001) return;
    this.appliedPixelRatio = ratio;
    this.renderer.setPixelRatio(ratio);
  }

  resize(width: number, height: number): void {
    this.applyPixelRatio();
    // Mobile browsers can fire resize with the same view size (address bar
    // show/hide). Skip the canvas reallocation so it never shows a blank frame.
    if (width === this.lastViewWidth && height === this.lastViewHeight) return;
    this.lastViewWidth = width;
    this.lastViewHeight = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** True when the renderer owns the sky/fog colours (playing), false for the menu turntable. */
  setEnvironmentManaged(managed: boolean): void {
    if (this.envManaged === managed) return;
    this.envManaged = managed;
    if (managed) {
      // Start the blend from whatever the scene shows now (e.g. dark preview).
      const bg = this.scene.background as THREE.Color;
      const fog = this.scene.fog as THREE.Fog;
      this.envTarget.bg.copy(bg);
      this.envTarget.fog.copy(fog.color);
      this.envTarget.skyTop.copy(fog.color);
      this.envTarget.sun.copy(this.sun.color);
      this.envTarget.sunIntensity = this.sun.intensity;
      if (this.rimLight) {
        this.envTarget.rim.copy(this.rimLight.color);
        this.envTarget.rimIntensity = this.rimLight.intensity;
      }
      this.envTarget.near = fog.near;
      this.envTarget.far = fog.far;
    }
  }

  /**
   * Throttles sun shadow updates, eases sky/fog colours between biomes, then
   * renders the scene.
   */
  render(dt = 0.016): void {
    const step = Math.max(0, Math.min(dt, 0.05));
    const fog = this.scene.fog as THREE.Fog;
    if (this.envManaged) {
      const k = 1 - Math.exp(-step * 2.2);
      const bg = this.scene.background as THREE.Color;
      bg.lerp(this.envTarget.fog, k);
      fog.color.lerp(this.envTarget.fog, k);
      fog.near += (this.envTarget.near - fog.near) * k;
      fog.far += (this.envTarget.far - fog.far) * k;
      this.sun.color.lerp(this.envTarget.sun, k);
      this.sun.intensity += (this.envTarget.sunIntensity - this.sun.intensity) * k;
      if (this.rimLight) {
        this.rimLight.color.lerp(this.envTarget.rim, k);
        this.rimLight.intensity += (this.envTarget.rimIntensity - this.rimLight.intensity) * k;
      }
    }
    const robotTarget = this.robotEnvironment ? 1 : 0;
    this.robotMix += (robotTarget - this.robotMix) * Math.min(1, step * 2.2);
    const u = this.skyUniforms;
    if (u) {
      u.uTop.value.copy(this.envTarget.skyTop).lerp(this.skyTopRobot, this.robotMix);
      u.uHorizon.value.copy(fog.color);
      u.uNebula.value.copy(this.skyNebula);
      u.uRobot.value = this.robotMix;
      u.uTime.value += step;
      this.skyDome.position.copy(this.camera.position);
    }
    // Both horizon rings stay centred on the camera well outside playable terrain.
    this.horizonOverworld.position.copy(this.camera.position);
    this.horizonRobot.position.copy(this.camera.position);
    // Hide the sky in the creator preview and underground dungeon chambers;
    // show the matching atmosphere in Wayward Reach and The Iron Lattice.
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    const inOverworld = Math.abs(camX) < 600 && Math.abs(camZ) < 600;
    const inRobotWorld = camX > 4300 && camX < 6300 && camZ > 4300 && camZ < 6300;
    const showAtmosphere = this.envManaged && (inOverworld || inRobotWorld);
    this.skyDome.visible = showAtmosphere;
    this.horizonOverworld.visible = showAtmosphere && this.robotMix < 0.5;
    this.horizonRobot.visible = showAtmosphere && this.robotMix >= 0.5;
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Startup pre-warm: builds a tiny hidden off-camera 1x1 mesh for every
   * material in the scene, compiles every GLSL program with
   * renderer.compile(scene, camera), then uploads every 1K and material
   * texture with renderer.initTexture so biome entry has no compile hitch.
   */
  prewarmScene(): { materials: number; textures: number } {
    const materials = new Set<THREE.Material>();
    const collect = (root: THREE.Object3D): void => {
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh || !('material' in mesh) || !mesh.material) return;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of list) if (material) materials.add(material);
      });
    };
    collect(this.scene);

    const group = new THREE.Group();
    group.name = '__ShaderPrewarmGroup';
    group.position.set(0, -4000, 0);
    const tiny = new THREE.PlaneGeometry(1, 1);
    for (const material of materials) {
      const mesh = new THREE.Mesh(tiny, material);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.scene.add(group);
    group.updateMatrixWorld(true);

    // Force WebGL to compile every material/light/shadow variant up front.
    this.renderer.compile(this.scene, this.camera);

    const seen = new Set<THREE.Texture>();
    let textureCount = 0;
    const upload = (value: unknown): void => {
      if (value instanceof THREE.Texture && !seen.has(value)) {
        seen.add(value);
        this.renderer.initTexture(value);
        textureCount += 1;
      }
    };
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) upload(value);
      }
      const uniforms = (material as THREE.ShaderMaterial).uniforms;
      if (uniforms) {
        for (const uniform of Object.values(uniforms)) {
          const value = uniform?.value;
          if (Array.isArray(value)) value.forEach(upload);
          else upload(value);
        }
      }
    }
    textureCount += prewarmPbrTextures(this.renderer, seen);

    this.scene.remove(group);
    tiny.dispose();
    return { materials: materials.size, textures: textureCount };
  }

  updateSun(playerPosition: THREE.Vector3): void {
    const p = playerPosition;
    this.sun.position.set(p.x + 23, 35, p.z + 17);
    this.sun.target.position.set(p.x, 0, p.z);
    this.sun.target.updateMatrixWorld();
    this.rimLight.position.set(p.x - 20, 18, p.z - 16);
    this.rimLight.target.position.set(p.x, 0.8, p.z);
    this.rimLight.target.updateMatrixWorld();
  }

  /**
   * Sets the biome sky/fog target. While playing, render() blends toward it so
   * crossing a biome border is a soft change, not a full-screen colour flash.
   */
  /** Switches the exterior void to deep dungeon slate-black (#0b0e14) while underground. */
  setUndergroundBackdrop(active: boolean): void {
    this.undergroundBackdrop = active;
    if (active) {
      this.envTarget.bg.setHex(0x0b0e14);
      this.envTarget.fog.setHex(0x0b0e14);
      this.envTarget.near = 10;
      this.envTarget.far = 108;
      if (!this.envManaged) {
        (this.scene.background as THREE.Color).setHex(0x0b0e14);
        const fog = this.scene.fog as THREE.Fog;
        fog.color.setHex(0x0b0e14);
        fog.near = 10;
        fog.far = 108;
      }
      return;
    }
    this.updateZoneEnvironment(this.lastZoneId);
  }

  updateZoneEnvironment(zoneId: ZoneId): void {
    this.lastZoneId = zoneId;
    const theme = ZONE_ENV[zoneId];
    this.robotEnvironment = zoneId === 'robot';
    if (this.undergroundBackdrop) return;
    // Background always mirrors the fog horizon colour for a seamless mist blend.
    this.envTarget.bg.setHex(theme.fog);
    this.envTarget.fog.setHex(theme.fog);
    this.envTarget.skyTop.setHex(theme.skyTop);
    this.envTarget.sun.setHex(theme.sun);
    this.envTarget.sunIntensity = theme.sunIntensity;
    this.envTarget.rim.setHex(theme.rim);
    this.envTarget.rimIntensity = theme.rimIntensity;
    this.envTarget.near = theme.near;
    this.envTarget.far = theme.far;
    if (this.envManaged) return;
    // Menu turntable: apply at once.
    (this.scene.background as THREE.Color).copy(this.envTarget.bg);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.envTarget.fog);
    fog.near = theme.near;
    fog.far = theme.far;
    this.sun.color.copy(this.envTarget.sun);
    this.sun.intensity = theme.sunIntensity;
    if (this.rimLight) {
      this.rimLight.color.copy(this.envTarget.rim);
      this.rimLight.intensity = theme.rimIntensity;
    }
  }
}
