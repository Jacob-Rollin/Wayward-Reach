// 3D fishing line, bobber, splash ring and "!" alert shown while fishing.
// One reusable group added to the scene; hidden while no cast is active.

import * as THREE from 'three';

const LINE_POINTS = 10;

function makeAlertTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 86px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#2a1604';
  ctx.strokeText('!', 32, 50);
  ctx.fillStyle = '#ffd83d';
  ctx.fillText('!', 32, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class FishingCast {
  readonly root = new THREE.Group();
  private readonly line: THREE.Line;
  private readonly linePositions = new Float32Array(LINE_POINTS * 3);
  private readonly bobber = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ripples: THREE.Mesh[] = [];
  private readonly rippleMats: THREE.MeshBasicMaterial[] = [];
  private readonly alert: THREE.Sprite;
  private readonly target = new THREE.Vector3();
  private active = false;
  private bite = false;
  private biteClock = 0;

  constructor() {
    this.root.name = 'FishingCast';
    this.root.visible = false;

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    this.line = new THREE.Line(
      lineGeometry,
      new THREE.LineBasicMaterial({ color: 0xeaf4f8, transparent: true, opacity: 0.9, toneMapped: false }),
    );
    this.line.frustumCulled = false;
    this.line.renderOrder = 6;
    this.root.add(this.line);

    // Bobber: red float with a white tip.
    const red = new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false });
    const white = new THREE.MeshBasicMaterial({ color: 0xf4f7f8, toneMapped: false });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), red);
    body.renderOrder = 6;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 6), white);
    tip.position.y = 0.16;
    tip.renderOrder = 6;
    this.bobber.add(body, tip);
    this.bobber.name = 'FishingBobber';
    this.root.add(this.bobber);

    // Splash ring on the water surface (shown while the bobber is biting).
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xa8f4ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 20), this.ringMat);
    this.ring.name = 'FishingSplashRing';
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 5;
    this.ring.visible = false;
    this.root.add(this.ring);

    // Three expanding ripple rings pulse around the bobber during the whole cast.
    for (let i = 0; i < 3; i++) {
      const rippleMat = new THREE.MeshBasicMaterial({
        color: 0xc9f8ff,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        toneMapped: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.24, 22), rippleMat);
      ripple.name = `FishingRipple${i}`;
      ripple.rotation.x = -Math.PI / 2;
      ripple.renderOrder = 5;
      ripple.visible = false;
      this.ripples.push(ripple);
      this.rippleMats.push(rippleMat);
      this.root.add(ripple);
    }

    // "!" sprite above the bobber (bites ignore depth so it never hides behind water).
    const alertTexture = makeAlertTexture();
    this.alert = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: alertTexture ?? undefined,
        transparent: true,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.alert.name = 'FishingAlert';
    this.alert.scale.set(0.62, 0.93, 1);
    this.alert.renderOrder = 20;
    this.alert.visible = false;
    this.root.add(this.alert);
  }

  get isActive(): boolean {
    return this.active;
  }

  get isBiting(): boolean {
    return this.bite;
  }

  /** Starts a cast: places the bobber on the water and draws the line from the rod tip. */
  cast(rodTip: THREE.Vector3, target: THREE.Vector3): void {
    this.active = true;
    this.bite = false;
    this.biteClock = 0;
    this.target.copy(target);
    this.root.visible = true;
    this.bobber.position.copy(target);
    this.alert.visible = false;
    this.ring.visible = false;
    for (const ripple of this.ripples) {
      ripple.visible = true;
      ripple.position.set(this.target.x, this.target.y + 0.012, this.target.z);
    }
    this.updateLine(rodTip);
  }

  /** Shows or hides the splashing "!" bite cue. */
  setBite(on: boolean): void {
    this.bite = on;
    this.biteClock = 0;
    this.alert.visible = on && this.active;
    this.ring.visible = on && this.active;
  }

  /** Removes the line, bobber and cue. */
  stop(): void {
    this.active = false;
    this.bite = false;
    this.root.visible = false;
    this.alert.visible = false;
    this.ring.visible = false;
    for (const ripple of this.ripples) ripple.visible = false;
  }

  /** World position of the bobber (used as the Interact prompt anchor). */
  bobberPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.target);
  }

  update(dt: number, time: number, rodTip: THREE.Vector3): void {
    if (!this.active) return;
    this.biteClock += dt;
    const baseY = this.target.y;
    const dip = this.bite ? Math.abs(Math.sin(time * 15)) * 0.13 : Math.sin(time * 2.4) * 0.025;
    this.bobber.position.set(
      this.target.x + Math.sin(time * 1.3) * 0.03,
      baseY - dip,
      this.target.z + Math.cos(time * 1.1) * 0.03,
    );
    this.updateLine(rodTip);
    // Expanding surface rings radiate continuously after the cast; bites speed them up.
    for (let i = 0; i < this.ripples.length; i++) {
      const ripple = this.ripples[i];
      const rippleMat = this.rippleMats[i];
      const phase = (time * (this.bite ? 1.35 : 0.55) + i / this.ripples.length) % 1;
      const radiusScale = 0.55 + phase * 2.4;
      ripple.position.set(this.target.x, baseY + 0.012, this.target.z);
      ripple.scale.setScalar(radiusScale);
      rippleMat.opacity = (1 - phase) * (this.bite ? 0.72 : 0.46);
      ripple.visible = this.active;
    }
    if (this.bite) {
      const pulse = 1 + 0.22 * Math.sin(this.biteClock * 16);
      this.ring.position.set(this.target.x, baseY + 0.012, this.target.z);
      this.ring.scale.setScalar(pulse);
      this.ringMat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(this.biteClock * 11));
      const hop = 0.96 + 0.07 * Math.sin(this.biteClock * 15);
      this.alert.position.set(this.target.x, baseY + hop, this.target.z);
      const size = 1 + 0.12 * Math.sin(this.biteClock * 13);
      this.alert.scale.set(0.62 * size, 0.93 * size, 1);
    }
  }

  private updateLine(rodTip: THREE.Vector3): void {
    const end = this.bobber.position;
    const sag = 0.28 + Math.min(0.35, rodTip.distanceTo(end) * 0.04);
    const midX = (rodTip.x + end.x) / 2;
    const midY = Math.max(rodTip.y, end.y + 0.4) - sag;
    const midZ = (rodTip.z + end.z) / 2;
    for (let i = 0; i < LINE_POINTS; i++) {
      const t = i / (LINE_POINTS - 1);
      const it = 1 - t;
      // Quadratic Bezier: rod tip -> sagging control point -> bobber.
      const x = it * it * rodTip.x + 2 * it * t * midX + t * t * end.x;
      const y = it * it * rodTip.y + 2 * it * t * midY + t * t * end.y;
      const z = it * it * rodTip.z + 2 * it * t * midZ + t * t * end.z;
      this.linePositions[i * 3] = x;
      this.linePositions[i * 3 + 1] = y;
      this.linePositions[i * 3 + 2] = z;
    }
    const attr = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }
}
