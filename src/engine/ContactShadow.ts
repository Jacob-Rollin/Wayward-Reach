import * as THREE from 'three';
import { CONTACT_SHADOW_Y } from '../world/groundLayers';

let sharedTexture: THREE.CanvasTexture | null = null;
let sharedGeometry: THREE.PlaneGeometry | null = null;
let sharedMaterial: THREE.MeshBasicMaterial | null = null;

/** Soft dark radial blob used as a cheap contact shadow on every device. */
export function getBlobShadowTexture(): THREE.CanvasTexture {
  if (sharedTexture) return sharedTexture;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, 'rgba(0,0,0,0.94)');
    gradient.addColorStop(0.52, 'rgba(0,0,0,0.86)');
    gradient.addColorStop(0.82, 'rgba(0,0,0,0.42)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  sharedTexture = new THREE.CanvasTexture(canvas);
  sharedTexture.colorSpace = THREE.SRGBColorSpace;
  sharedTexture.needsUpdate = true;
  return sharedTexture;
}

export function getBlobShadowGeometry(): THREE.PlaneGeometry {
  if (!sharedGeometry) {
    sharedGeometry = new THREE.PlaneGeometry(1, 1);
    sharedGeometry.rotateX(-Math.PI / 2);
  }
  return sharedGeometry;
}

export function getBlobShadowMaterial(): THREE.MeshBasicMaterial {
  if (!sharedMaterial) {
    sharedMaterial = new THREE.MeshBasicMaterial({
      map: getBlobShadowTexture(),
      color: 0x000000,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
  }
  return sharedMaterial;
}

/**
 * Creates a blob shadow decal mesh. `diameter` is in the parent's local space
 * and `localY` should put the decal at CONTACT_SHADOW_Y in world space.
 */
export function makeBlobShadow(diameter: number, localY = CONTACT_SHADOW_Y): THREE.Mesh {
  const mesh = new THREE.Mesh(getBlobShadowGeometry(), getBlobShadowMaterial());
  mesh.name = 'ContactShadow';
  mesh.scale.set(diameter, 1, diameter * 0.94);
  mesh.position.y = localY;
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
