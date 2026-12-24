import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { itemDef, type GroundDrop } from './progression';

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
  private readonly glowGeometry: THREE.RingGeometry;
  private readonly haloGeometry: THREE.CircleGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly glowMaterial: THREE.MeshBasicMaterial;
  private readonly haloMaterial: THREE.MeshBasicMaterial;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly tintByKey = new Map<string, number>();

  constructor(scene: THREE.Scene) {
    const sack = new THREE.SphereGeometry(0.27, 8, 6);
    sack.scale(1, 1.08, 1);
    sack.translate(0, 0.32, 0);
    const neck = new THREE.CylinderGeometry(0.085, 0.13, 0.16, 6);
    neck.translate(0, 0.635, 0);
    const knot = new THREE.SphereGeometry(0.095, 6, 4);
    knot.translate(0, 0.73, 0);
    const base = new THREE.BoxGeometry(0.34, 0.05, 0.34);
    base.translate(0, 0.03, 0);
    const merged = mergeGeometries([sack, neck, knot, base]);
    this.geometry = merged ?? sack;
    if (merged) {
      sack.dispose();
      neck.dispose();
      knot.dispose();
      base.dispose();
    }

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.05,
      emissive: 0xffa62e,
      emissiveIntensity: 0.72,
    });
    this.bags = new THREE.InstancedMesh(this.geometry, this.material, MAX_VISIBLE_DROPS);
    this.bags.name = 'LootBags';
    this.bags.count = 0;
    this.bags.visible = false;
    this.bags.frustumCulled = false;
    this.bags.renderOrder = 1;
    scene.add(this.bags);

    this.glowGeometry = new THREE.RingGeometry(0.42, 0.74, 24);
    this.glowGeometry.rotateX(-Math.PI / 2);
    this.glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.92,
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

    this.haloGeometry = new THREE.CircleGeometry(0.74, 20);
    this.haloGeometry.rotateX(-Math.PI / 2);
    this.haloMaterial = new THREE.MeshBasicMaterial({
      color: 0xffbf4d,
      transparent: true,
      opacity: 0.2,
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
      this.color.lerp(new THREE.Color(0xffe8b0), 0.18);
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
      const bob = Math.sin(time * 2.7 + phase) * 0.07;
      const spin = time * 0.55 + phase;
      this.dummy.position.set(drop.x, 0.06 + bob + 0.04, drop.z);
      this.dummy.rotation.set(0, spin, 0);
      this.dummy.scale.setScalar(1.22);
      this.dummy.updateMatrix();
      this.bags.setMatrixAt(i, this.dummy.matrix);
      this.bags.setColorAt(i, this.color.setHex(this.tintFor(drop.key)));

      const pulse = 1.08 + Math.sin(time * 3.1 + phase) * 0.1;
      this.dummy.position.set(drop.x, 0.065, drop.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(pulse);
      this.dummy.updateMatrix();
      this.glows.setMatrixAt(i, this.dummy.matrix);
      this.glows.setColorAt(i, this.color.setHex(0xffffff));
      this.dummy.position.set(drop.x, 0.045, drop.z);
      this.dummy.scale.setScalar(pulse);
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
