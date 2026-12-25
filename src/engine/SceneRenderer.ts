import * as THREE from 'three';
import type { ZoneId } from '../game/config';

const ZONE_ENV: Record<ZoneId, { bg: number; fog: number; near: number; far: number }> = {
  village: { bg: 0x9bbdc2, fog: 0x9bbdc2, near: 34, far: 95 },
  woods: { bg: 0x7ca594, fog: 0x7ca594, near: 34, far: 95 },
  quarry: { bg: 0xb7aa8c, fog: 0xb7aa8c, near: 34, far: 95 },
  outpost: { bg: 0x969f8b, fog: 0x969f8b, near: 34, far: 95 },
  fen: { bg: 0x7d9d99, fog: 0x7d9d99, near: 34, far: 95 },
  summit: { bg: 0x3b2a2a, fog: 0x3b2a2a, near: 32, far: 95 },
  wilderness: { bg: 0x3a2228, fog: 0x3a2228, near: 32, far: 95 },
};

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
    bg: new THREE.Color(0x9bbdc2),
    fog: new THREE.Color(0x9bbdc2),
    near: 34,
    far: 95,
  };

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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Real-time shadow maps are off everywhere. The world uses cheap flat
    // dark blob contact shadows under characters, trees and rocks instead.
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = false;

    this.scene = new THREE.Scene();
    // Horizon fog matches the sky colour and ends at camera.far (95), so
    // distant map squares fade out instead of popping when chunks slide.
    this.scene.background = new THREE.Color(0xa3c4c5);
    this.scene.fog = new THREE.Fog(0xa3c4c5, 32, 95);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 95);
    this.sun = this.setupLights();
  }

  private setupLights(): THREE.DirectionalLight {
    // Cool sky fill and soft cool-green bounce from the ground.
    const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x586b58, 1.2);
    this.scene.add(hemi);

    // Warm golden late-afternoon sunlight with a slightly stronger key for ACES.
    const sun = new THREE.DirectionalLight(0xffd7a0, 2.82);
    sun.position.set(23, 35, 17);
    sun.target.position.set(0, 0, 86);
    sun.castShadow = false;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 32;
    sun.shadow.camera.bottom = -28;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 95;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);

    // Cheap cool back/rim key that follows the player opposite the sun. No
    // shadows, so it costs one light evaluation and adds edge highlights.
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.8);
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
      this.envTarget.near = fog.near;
      this.envTarget.far = fog.far;
    }
  }

  /**
   * Throttles sun shadow updates, eases sky/fog colours between biomes, then
   * renders the scene.
   */
  render(dt = 0.016): void {
    if (this.envManaged) {
      const k = 1 - Math.exp(-Math.max(0, dt) * 2.2);
      const bg = this.scene.background as THREE.Color;
      const fog = this.scene.fog as THREE.Fog;
      bg.lerp(this.envTarget.bg, k);
      fog.color.lerp(this.envTarget.fog, k);
      fog.near += (this.envTarget.near - fog.near) * k;
      fog.far += (this.envTarget.far - fog.far) * k;
    }
    this.renderer.render(this.scene, this.camera);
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
  updateZoneEnvironment(zoneId: ZoneId): void {
    const theme = ZONE_ENV[zoneId];
    this.envTarget.bg.setHex(theme.bg);
    this.envTarget.fog.setHex(theme.fog);
    this.envTarget.near = theme.near;
    this.envTarget.far = theme.far;
    if (this.envManaged) return;
    // Menu turntable: apply at once.
    (this.scene.background as THREE.Color).copy(this.envTarget.bg);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.envTarget.fog);
    fog.near = theme.near;
    fog.far = theme.far;
  }
}
