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

  /** Never render below this many device pixels per CSS pixel, so the 3D view stays sharp. */
  static readonly MIN_EFFECTIVE_PIXEL_RATIO = 1.5;

  lowPower = false;
  resolutionScale = 1;
  fpsGuardActive = false;
  readonly pixelRatioCap = 1.25;
  readonly isMobile: boolean;
  basePixelRatio = 1;
  shadowTick = 1;
  perfStable = 0;
  perfClock = 0;
  perfFrames = 0;
  lastResolutionAdjust = 0;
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

  /** Called once when adaptive resolution crosses into low-power mode. */
  onLowPower?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // Keep MSAA on so flat-shaded edges stay crisp, like the first build.
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      || (navigator.maxTouchPoints > 1 && Math.min(window.screen.width, window.screen.height) < 900);
    // Mobile devices skip shadow maps entirely: one directional sun only.
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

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
    sun.castShadow = !this.isMobile;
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
   * Caps the drawing buffer at 1.25x device pixels. This sharpens nothing on
   * high-DPI phones but cuts the pixel count dramatically, and the ratio never
   * changes at runtime, so the canvas never flashes from a resize.
   */
  applyPixelRatio(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this.basePixelRatio = ratio;
    if (Math.abs(ratio - this.appliedPixelRatio) < 0.001) return;
    this.appliedPixelRatio = ratio;
    this.renderer.setPixelRatio(ratio);
  }

  /** Fixed pixel ratio: adaptive scaling keeps the canvas size stable. */
  private get resolutionFloor(): number {
    return 1;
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

  /**
   * Lowers render resolution a little when a device cannot hold a smooth frame
   * rate. The scale never drops below what keeps the picture sharp.
   * Resolution only steps down, with a cooldown, so it cannot oscillate and
   * resize the canvas (which shows as a screen flash on phones).
   */
  trackPerformance(active: boolean): void {
    if (document.hidden || !active) {
      this.perfClock = 0;
      this.perfFrames = 0;
      this.perfStable = 0;
      return;
    }
    const now = performance.now();
    if (this.perfClock === 0) this.perfClock = now;
    this.perfFrames += 1;
    const elapsed = (now - this.perfClock) / 1000;
    // Use a longer window so one heavy frame (chunk load, grass build) does not
    // trigger a resize.
    if (elapsed < 1.0) return;
    const fps = this.perfFrames / elapsed;
    this.perfClock = now;
    this.perfFrames = 0;
    if (fps < 40) this.perfStable += 1;
    else this.perfStable = 0;
    if (this.perfStable < 2) return;
    if (now - this.lastResolutionAdjust < 3000) return;
    const floor = this.resolutionFloor;
    if (!this.fpsGuardActive) this.fpsGuardActive = true;
    if (this.resolutionScale > floor + 0.001) {
      this.resolutionScale = Math.max(floor, this.resolutionScale - 0.1);
      this.perfStable = 0;
      this.lastResolutionAdjust = now;
      this.applyPixelRatio();
    } else if (!this.lowPower && fps < 26) {
      // Only on very weak GPUs: keep the same lit look, just refresh the sun
      // shadow less often.
      this.lowPower = true;
      this.perfStable = 0;
      this.lastResolutionAdjust = now;
      this.onLowPower?.();
    }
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
    if (this.renderer.shadowMap.enabled) {
      const shadowEvery = this.lowPower ? 8 : 2;
      this.shadowTick += 1;
      if (this.shadowTick >= shadowEvery) {
        this.shadowTick = 0;
        this.renderer.shadowMap.needsUpdate = true;
      }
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
