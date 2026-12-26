import * as THREE from 'three';
import { raycastWorld } from '@shared/collision';
import { PLAYER_EYE_CROUCH, PLAYER_EYE_STAND } from '@shared/constants';
import type { BoxCollider, CombatantState, GameMode, KavachWallState, Vec3 } from '@shared/types';

export function getForwardVector(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(yaw) * cp,
    y: Math.sin(pitch),
    z: Math.cos(yaw) * cp,
  };
}

export function getRightVector(yaw: number): Vec3 {
  // Right = cross((sin(yaw), 0, cos(yaw)), (0, 1, 0)) = (-cos(yaw), 0, sin(yaw))
  return {
    x: -Math.cos(yaw),
    y: 0,
    z: Math.sin(yaw),
  };
}

function expLerp(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

export class TpsCamera {
  private currentPos = new THREE.Vector3(0, 12, -10);
  private currentLook = new THREE.Vector3(0, 10, 0);
  private currentFov = 62;
  private shakeIntensity = 0;
  private tmpDesired = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {}

  public addShake(amount: number) {
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + amount);
  }

  public updateLobby(target: Vec3, time: number, dt: number) {
    // Gentle front-facing hero sweep so pillars never occlude the survivor
    const angle = Math.sin(time * 0.28) * 0.32;
    const dist = 3.85;
    const desiredPos = new THREE.Vector3(
      target.x + Math.sin(angle) * dist,
      target.y + 1.62 + Math.sin(time * 0.55) * 0.08,
      target.z + Math.cos(angle) * dist
    );
    const lookAt = new THREE.Vector3(target.x, target.y + 1.02, target.z);
    const alpha = expLerp(6, dt);
    this.currentPos.lerp(desiredPos, alpha);
    this.currentLook.lerp(lookAt, alpha);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, 46, expLerp(5, dt));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateAircraft(aircraftPos: Vec3, yaw: number, dt: number) {
    const f = getForwardVector(yaw, 0);
    const desired = new THREE.Vector3(
      aircraftPos.x - f.x * 28,
      aircraftPos.y + 11,
      aircraftPos.z - f.z * 28
    );
    const look = new THREE.Vector3(
      aircraftPos.x + f.x * 8,
      aircraftPos.y - 2,
      aircraftPos.z + f.z * 8
    );
    const alpha = expLerp(8, dt);
    this.currentPos.lerp(desired, alpha);
    this.currentLook.lerp(look, alpha);
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, 64, expLerp(4, dt));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateCombat(
    player: CombatantState,
    targetFov: number,
    colliders: BoxCollider[],
    walls: KavachWallState[],
    mode: GameMode,
    dt: number,
    isScoped: boolean
  ) {
    const eyeHeight = player.crouching ? PLAYER_EYE_CROUCH : PLAYER_EYE_STAND;
    const isChute = player.pose === 'parachute';
    const fwd = getForwardVector(player.yaw, player.pitch);
    const right = getRightVector(player.yaw);

    const shoulderOffset = isScoped ? 0.0 : isChute ? 0.0 : 0.72;
    const camDist = isScoped ? 0.25 : isChute ? 8.2 : player.ads ? 2.15 : 4.25;
    const camUpOffset = isScoped ? 0.08 : isChute ? 2.2 : 0.42;

    const pivot: Vec3 = {
      x: player.pos.x + right.x * shoulderOffset,
      y: player.pos.y + eyeHeight + camUpOffset,
      z: player.pos.z + right.z * shoulderOffset,
    };

    // Spring-arm raycast back so camera never clips inside buildings/walls
    let actualDist = camDist;
    if (!isScoped && !isChute) {
      const backDir: Vec3 = { x: -fwd.x, y: -fwd.y, z: -fwd.z };
      const hit = raycastWorld(pivot, backDir, camDist + 0.3, colliders, walls, mode);
      if (hit) {
        actualDist = Math.max(0.55, hit.distance - 0.32);
      }
    }

    const desiredPos = this.tmpDesired.set(
      pivot.x - fwd.x * actualDist,
      pivot.y - fwd.y * actualDist,
      pivot.z - fwd.z * actualDist
    );

    const lookDist = 45;
    const desiredLook = this.tmpLook.set(
      pivot.x + fwd.x * lookDist,
      pivot.y + fwd.y * lookDist,
      pivot.z + fwd.z * lookDist
    );

    // Frame-rate independent exponential smoothing (silky at 30/60/90/120/144 Hz!)
    const posAlpha = isScoped ? 1 : expLerp(24, dt);
    const lookAlpha = isScoped ? 1 : expLerp(30, dt);
    this.currentPos.lerp(desiredPos, posAlpha);
    this.currentLook.lerp(desiredLook, lookAlpha);

    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, expLerp(15, dt));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.04) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle camera shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.8);
    const sx = (Math.random() - 0.5) * this.shakeIntensity * 0.24;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.24;

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }

  public getAimRay(): { origin: Vec3; dir: Vec3 } {
    this.camera.getWorldDirection(this.tmpDir);
    return {
      origin: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      },
      dir: { x: this.tmpDir.x, y: this.tmpDir.y, z: this.tmpDir.z },
    };
  }
}
