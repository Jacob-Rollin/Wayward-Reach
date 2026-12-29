import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { itemDef, type GroundDrop } from './progression';
import { getTerrainHeight } from '../world/terrain';

const MAX_VISIBLE_DROPS = 20;

function itemTint(key: string): number {
  try {
    const color = parseInt(itemDef(key as Parameters<typeof itemDef>[0]).color.replace('#', ''), 16);
    return Number.isFinite(color) ? color : 0xffd36e;
  } catch {
    return 0xffd36e;
  }
}

/**
 * Pooled glowing loot bags: one InstancedMesh for the sack geometry and one
 * additive ring mesh for the glow. Two draw calls in total when bags exist,
 * zero when the ground is clear.
 */
export class GroundLootSystem {
  private readonly bags: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly glowGeometry: THREE.BufferGeometry;
  private readonly haloGeometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly glowMaterial: THREE.MeshBasicMaterial;
  private readonly haloMaterial: THREE.MeshBasicMaterial;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly tintByKey = new Map<string, number>();

  constructor(scene: THREE.Scene) {
    // Tied leather loot pouch with a folded flap, rope tie and stitched base.
    const sack = new THREE.IcosahedronGeometry(0.27, 1);
    sack.scale(1.05, 1.02, 0.94);
    sack.translate(0, 0.31, 0);
    const neck = new THREE.CylinderGeometry(0.075, 0.13, 0.16, 6);
    neck.translate(0, 0.635, 0);
    const knot = new THREE.TorusGeometry(0.085, 0.028, 4, 8);
    knot.rotateX(Math.PI / 2);
    knot.translate(0, 0.63, 0);
    const flap = new THREE.BoxGeometry(0.28, 0.16, 0.06);
    flap.rotateX(-0.3);
    flap.translate(0, 0.49, 0.22);
    const base = new THREE.BoxGeometry(0.36, 0.05, 0.36);
    base.translate(0, 0.03, 0);
    // Mixed indexed/non-indexed primitives must share one indexing mode.
    const rawParts = [sack, neck, knot, flap, base];
    const parts = rawParts.map((part) => (part.index ? part.toNonIndexed() : part));
    const merged = mergeGeometries(parts, false);
    this.geometry = merged ?? parts[0];
    for (let i = 0; i < rawParts.length; i++) {
      if (rawParts[i] !== this.geometry) rawParts[i].dispose();
      if (parts[i] !== rawParts[i] && parts[i] !== this.geometry) parts[i].dispose();
    }

    this.material = new THREE.MeshLambertMaterial({
      color: 0xc89a62,
      emissive: 0x4a2b12,
      emissiveIntensity: 0.22,
    });
    this.bags = new THREE.InstancedMesh(this.geometry, this.material, MAX_VISIBLE_DROPS);
    this.bags.name = 'LootBags';
    this.bags.count = 0;
    this.bags.visible = false;
    this.bags.frustumCulled = false;
    this.bags.renderOrder = 1;
    scene.add(this.bags);

    // Subtle vertical golden glint beam rising from each pouch.
    this.glowGeometry = new THREE.CylinderGeometry(0.016, 0.05, 1.15, 5);
    this.glowGeometry.translate(0, 0.58, 0);
    this.glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.glows = new THREE.InstancedMesh(this.glowGeometry, this.glowMaterial, MAX_VISIBLE_DROPS);
    this.glows.name = 'LootGlows';
    this.glows.count = 0;
    this.glows.visible = false;
    this.glows.frustumCulled = false;
    this.glows.renderOrder = 6;
    scene.add(this.glows);

    this.haloGeometry = new THREE.RingGeometry(0.3, 0.52, 20);
    this.haloGeometry.rotateX(-Math.PI / 2);
    this.haloMaterial = new THREE.MeshBasicMaterial({
      color: 0xffbf4d,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.halos = new THREE.InstancedMesh(this.haloGeometry, this.haloMaterial, MAX_VISIBLE_DROPS);
    this.halos.name = 'LootHalos';
    this.halos.count = 0;
    this.halos.visible = false;
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 5;
    scene.add(this.halos);

    for (let i = 0; i < MAX_VISIBLE_DROPS; i++) {
      this.bags.setColorAt(i, this.color.setHex(0xffffff));
      this.glows.setColorAt(i, this.color.setHex(0xffffff));
      this.halos.setColorAt(i, this.color.setHex(0xffffff));
    }
    if (this.bags.instanceColor) this.bags.instanceColor.needsUpdate = true;
    if (this.glows.instanceColor) this.glows.instanceColor.needsUpdate = true;
    if (this.halos.instanceColor) this.halos.instanceColor.needsUpdate = true;
  }

  private tintFor(key: string): number {
    let tint = this.tintByKey.get(key);
    if (tint === undefined) {
      const base = itemTint(key);
      // Keep the bag a warm canvas colour with a clear tint of the item.
      this.color.setHex(base);
      this.color.lerp(new THREE.Color(0xd8b078), 0.42);
      tint = this.color.getHex();
      this.tintByKey.set(key, tint);
    }
    return tint;
  }

  update(time: number, drops: GroundDrop[]): void {
    const count = Math.min(drops.length, MAX_VISIBLE_DROPS);
    this.bags.visible = count > 0;
    this.glows.visible = count > 0;
    this.halos.visible = count > 0;
    this.bags.count = count;
    this.glows.count = count;
    this.halos.count = count;
    if (count === 0) return;

    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      const phase = i * 1.73;
      const baseY = getTerrainHeight(drop.x, drop.z) + 0.05;
      const bob = Math.sin(time * 2.4 + phase) * 0.025;
      const spin = Math.sin(time * 0.9 + phase) * 0.28;
      this.dummy.position.set(drop.x, baseY + bob, drop.z);
      this.dummy.rotation.set(0, spin, 0);
      this.dummy.scale.setScalar(1.08);
      this.dummy.updateMatrix();
      this.bags.setMatrixAt(i, this.dummy.matrix);
      this.bags.setColorAt(i, this.color.setHex(this.tintFor(drop.key)));

      const pulse = 0.9 + Math.sin(time * 3.1 + phase) * 0.14;
      this.dummy.position.set(drop.x, baseY - 0.02, drop.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, pulse, 1);
      this.dummy.updateMatrix();
      this.glows.setMatrixAt(i, this.dummy.matrix);
      this.glows.setColorAt(i, this.color.setHex(0xffffff));
      this.dummy.position.set(drop.x, baseY + 0.005, drop.z);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.halos.setMatrixAt(i, this.dummy.matrix);
    }
    this.bags.instanceMatrix.needsUpdate = true;
    this.glows.instanceMatrix.needsUpdate = true;
    this.halos.instanceMatrix.needsUpdate = true;
    if (this.bags.instanceColor) this.bags.instanceColor.needsUpdate = true;
    if (this.glows.instanceColor) this.glows.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.glowGeometry.dispose();
    this.haloGeometry.dispose();
    this.material.dispose();
    this.glowMaterial.dispose();
    this.haloMaterial.dispose();
    this.bags.removeFromParent();
    this.glows.removeFromParent();
    this.halos.removeFromParent();
  }
}
