import * as THREE from 'three';
import { clamp, damp } from '../game/math';
import type { ScreenPoint } from '../game/types';

export interface CameraUpdateOptions {
  playing: boolean;
  characterPos: THREE.Vector3;
  viewW: number;
  viewH: number;
  elapsed: number;
  /** Spawn position used by the menu/creator turntable camera. */
  previewSpawn: { x: number; z: number };
}

/**
 * Gameplay and preview camera state. Game aliases these properties through
 * accessors so existing gameplay code keeps its original field names.
 */
export class CameraController {
  yaw = 0;
  pitch = 0.83;
  zoomTarget = 13.8;
  cameraZoom = 13.8;
  aspectZoom = 1;
  readonly follow = new THREE.Vector3(0, 1.2, 86);
  menuTime = 0;
  shake = 0;
  previewSpin = 0;
  previewAnchorX = 0.5;
  previewAnchorY = 0.5;

  get previewYaw(): number {
    // Front-facing by default; only pointer dragging turns the turntable.
    return this.previewSpin;
  }

  resetForSpawn(x: number, z: number): void {
    this.yaw = 0;
    this.pitch = 0.83;
    this.zoomTarget = 13.8;
    this.cameraZoom = 13.8;
    this.follow.set(x, 1.2, z);
    this.shake = 0;
    this.menuTime = 0;
  }

  /** Places the camera for gameplay following or the menu turntable preview. */
  update(dt: number, camera: THREE.PerspectiveCamera, options: CameraUpdateOptions): void {
    const { playing, characterPos, viewW, viewH, elapsed, previewSpawn } = options;
    let yaw: number;
    let pitch: number;
    let dist: number;

    if (playing) {
      if (camera.view) camera.clearViewOffset();
      const followK = 1 - Math.exp(-11 * dt);
      this.follow.x += (characterPos.x - this.follow.x) * followK;
      this.follow.y += (1.2 - this.follow.y) * followK;
      this.follow.z += (characterPos.z - this.follow.z) * followK;
      yaw = this.yaw;
      pitch = this.pitch;
      dist = this.cameraZoom * this.aspectZoom;
    } else {
      this.menuTime += dt;
      // Frame the creator turntable: look near the character's centre height so
      // the preview anchor lands on the middle of the DOM stage.
      this.follow.set(previewSpawn.x, 0.85, previewSpawn.z);
      yaw = 0;
      pitch = 0.19;
      dist = viewW <= 1040 ? 11.0 : 11.3;
      const offsetX = viewW * (0.5 - this.previewAnchorX);
      const offsetY = viewH * (0.5 - this.previewAnchorY);
      if (Math.abs(offsetX) > 1 || Math.abs(offsetY) > 1) {
        // Shift the projection so the preview character sits in the DOM stage.
        camera.setViewOffset(viewW, viewH, offsetX, offsetY, viewW, viewH);
      } else {
        camera.clearViewOffset();
      }
    }

    const cosPitch = Math.cos(pitch);
    camera.position.set(
      this.follow.x + Math.sin(yaw) * dist * cosPitch,
      this.follow.y + Math.sin(pitch) * dist,
      this.follow.z + Math.cos(yaw) * dist * cosPitch,
    );

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const amount = this.shake * 2.6;
      camera.position.x += Math.sin(elapsed * 97) * amount * 0.5;
      camera.position.y += Math.cos(elapsed * 83) * amount * 0.35;
      camera.position.z += Math.sin(elapsed * 71) * amount * 0.35;
    }

    camera.lookAt(this.follow.x, this.follow.y + 0.15, this.follow.z);
    camera.updateMatrixWorld(true);
  }

  /** Projects a world point into CSS pixels. */
  project(
    worldPoint: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    viewW: number,
    viewH: number,
    scratch: THREE.Vector3,
  ): ScreenPoint {
    scratch.copy(worldPoint).project(camera);
    const visible = scratch.z > -1 && scratch.z < 1;
    return {
      x: (scratch.x * 0.5 + 0.5) * viewW,
      y: (-scratch.y * 0.5 + 0.5) * viewH,
      visible,
    };
  }

  /** Clamps and returns the new zoom target after a wheel/zoom input. */
  applyZoom(wheel: number): void {
    this.zoomTarget = clamp(this.zoomTarget + wheel * 0.011, 9.2, 18.4);
  }

  /** Applies pitch orbit/look input with the gameplay pitch limits. */
  applyPitch(delta: number): void {
    this.pitch = clamp(this.pitch + delta, 0.42, 1.16);
  }
}
