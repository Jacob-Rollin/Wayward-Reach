import * as THREE from 'three';

/**
 * Returns a low-poly version of simple procedural primitives (clamped segment
 * counts, icosahedron detail 0) so props, trees and characters stay cheap.
 * Geometries with baked vertex transforms are returned unchanged.
 */
const cache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

export function lowPolyGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
  const cached = cache.get(geometry);
  if (cached) return cached as T;
  let result: THREE.BufferGeometry | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = (geometry as any).parameters as Record<string, any> | undefined;
  if (p) {
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    let shifted = true;
    if (bb) {
      const cx = (bb.min.x + bb.max.x) * 0.5;
      const cy = (bb.min.y + bb.max.y) * 0.5;
      const cz = (bb.min.z + bb.max.z) * 0.5;
      shifted = Math.hypot(cx, cy, cz) > 0.06;
    }
    if (!shifted) {
      if (geometry.type === 'IcosahedronGeometry' && (p.detail ?? 0) > 0) {
        result = new THREE.IcosahedronGeometry(p.radius, 0);
      } else if (geometry.type === 'SphereGeometry') {
        const ws = Math.min(p.widthSegments ?? 8, 5);
        const hs = Math.min(p.heightSegments ?? 6, 3);
        if ((p.widthSegments ?? 8) > ws || (p.heightSegments ?? 6) > hs) {
          result = new THREE.SphereGeometry(
            p.radius,
            ws,
            hs,
            p.phiStart ?? 0,
            p.phiLength ?? Math.PI * 2,
            p.thetaStart ?? 0,
            p.thetaLength ?? Math.PI,
          );
        }
      } else if (geometry.type === 'CylinderGeometry') {
        const rs = Math.min(p.radialSegments ?? 8, 4);
        const hs = Math.min(p.heightSegments ?? 1, 1);
        if ((p.radialSegments ?? 8) > rs || (p.heightSegments ?? 1) > hs) {
          result = new THREE.CylinderGeometry(
            p.radiusTop,
            p.radiusBottom,
            p.height,
            rs,
            hs,
            p.openEnded ?? false,
            p.thetaStart ?? 0,
            p.thetaLength ?? Math.PI * 2,
          );
        }
      } else if (geometry.type === 'ConeGeometry') {
        const rs = Math.min(p.radialSegments ?? 8, 4);
        const hs = Math.min(p.heightSegments ?? 1, 1);
        if ((p.radialSegments ?? 8) > rs || (p.heightSegments ?? 1) > hs) {
          result = new THREE.ConeGeometry(
            p.radius,
            p.height,
            rs,
            hs,
            p.openEnded ?? false,
            p.thetaStart ?? 0,
            p.thetaLength ?? Math.PI * 2,
          );
        }
      } else if (geometry.type === 'TorusGeometry') {
        const ts = Math.min(p.tubularSegments ?? 8, 6);
        const rs = Math.min(p.radialSegments ?? 4, 3);
        if ((p.tubularSegments ?? 8) > ts || (p.radialSegments ?? 4) > rs) {
          result = new THREE.TorusGeometry(p.radius, p.tube, rs, ts, p.arc ?? Math.PI * 2);
        }
      } else if (geometry.type === 'CircleGeometry') {
        const seg = Math.min(p.segments ?? 8, 6);
        if ((p.segments ?? 8) > seg) {
          result = new THREE.CircleGeometry(p.radius, seg, p.thetaStart ?? 0, p.thetaLength ?? Math.PI * 2);
        }
      }
    }
  }
  if (!result) {
    cache.set(geometry, geometry);
    return geometry;
  }
  cache.set(geometry, result);
  return result as T;
}
