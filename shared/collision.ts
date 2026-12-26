import {
  BR_MAP_RADIUS,
  CLASH_HALF_SIZE,
  KAVACH_HEIGHT,
  KAVACH_THICKNESS,
  KAVACH_WIDTH,
  PLAYER_HEIGHT_CROUCH,
  PLAYER_HEIGHT_STAND,
} from './constants';
import { getTerrainHeight } from './terrain';
import type { BoxCollider, CombatantState, GameMode, KavachWallState, Vec3 } from './types';

export interface RayHit {
  distance: number;
  point: Vec3;
  normal: Vec3;
  kind: 'world' | 'kavach' | 'terrain';
  wallId?: string;
}

export interface CombatantRayHit {
  combatantId: string;
  distance: number;
  point: Vec3;
  headshot: boolean;
}

export function getRampSurfaceY(c: BoxCollider, x: number, z: number): number {
  if (!c.rampAxis || c.rampLowY === undefined || c.rampHighY === undefined) {
    return c.maxY;
  }
  let t = 0;
  if (c.rampAxis === 'x+') {
    t = (x - c.minX) / Math.max(0.001, c.maxX - c.minX);
  } else if (c.rampAxis === 'x-') {
    t = (c.maxX - x) / Math.max(0.001, c.maxX - c.minX);
  } else if (c.rampAxis === 'z+') {
    t = (z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ);
  } else {
    t = (c.maxZ - z) / Math.max(0.001, c.maxZ - c.minZ);
  }
  t = Math.max(0, Math.min(1, t));
  return c.rampLowY + t * (c.rampHighY - c.rampLowY);
}

export function getGroundHeight(
  x: number,
  z: number,
  feetY: number,
  colliders: BoxCollider[],
  mode: GameMode
): number {
  let ground = getTerrainHeight(x, z, mode);
  const stepTolerance = 1.35;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.walkable) continue;
    if (x >= c.minX - 0.15 && x <= c.maxX + 0.15 && z >= c.minZ - 0.15 && z <= c.maxZ + 0.15) {
      const surface = c.rampAxis ? getRampSurfaceY(c, x, z) : c.maxY;
      if (surface <= feetY + stepTolerance && surface > ground) {
        ground = surface;
      }
    }
  }
  return ground;
}

export function resolveCharacterMovement(
  pos: Vec3,
  radius: number,
  height: number,
  colliders: BoxCollider[],
  walls: KavachWallState[],
  mode: GameMode
): { grounded: boolean; groundY: number } {
  // Clamp to map bounds
  if (mode === 'clash') {
    const lim = CLASH_HALF_SIZE - 1.2;
    pos.x = Math.max(-lim, Math.min(lim, pos.x));
    pos.z = Math.max(-lim, Math.min(lim, pos.z));
  } else {
    const r = Math.hypot(pos.x, pos.z);
    const maxR = BR_MAP_RADIUS + 4;
    if (r > maxR) {
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }
  }

  // Horizontal push-out against box colliders (skip walkable floor/ramp top below step tolerance)
  const stepUp = 0.65;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.rampAxis) continue;
      if (pos.y >= c.maxY - stepUp) continue;
      if (pos.y + height <= c.minY + 0.05) continue;

      const closestX = Math.max(c.minX, Math.min(c.maxX, pos.x));
      const closestZ = Math.max(c.minZ, Math.min(c.maxZ, pos.z));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          const overlap = radius - d;
          pos.x += (dx / d) * overlap;
          pos.z += (dz / d) * overlap;
        } else {
          // Inside box: push out via nearest face
          const penLeft = pos.x - c.minX;
          const penRight = c.maxX - pos.x;
          const penFront = pos.z - c.minZ;
          const penBack = c.maxZ - pos.z;
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penLeft) pos.x = c.minX - radius;
          else if (m === penRight) pos.x = c.maxX + radius;
          else if (m === penFront) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }

    // Horizontal push-out against Kavach Walls (oriented box)
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.hp <= 0) continue;
      if (pos.y >= w.pos.y + KAVACH_HEIGHT - 0.1 || pos.y + height <= w.pos.y) continue;

      const cos = Math.cos(-w.yaw);
      const sin = Math.sin(-w.yaw);
      const rx = pos.x - w.pos.x;
      const rz = pos.z - w.pos.z;
      const lx = rx * cos - rz * sin;
      const lz = rx * sin + rz * cos;

      const halfW = KAVACH_WIDTH / 2;
      const halfT = KAVACH_THICKNESS / 2;
      const cx = Math.max(-halfW, Math.min(halfW, lx));
      const cz = Math.max(-halfT, Math.min(halfT, lz));
      const dlx = lx - cx;
      const dlz = lz - cz;
      const distSq = dlx * dlx + dlz * dlz;
      if (distSq < radius * radius) {
        let nx = 0;
        let nz = 0;
        let push = 0;
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          nx = dlx / d;
          nz = dlz / d;
          push = radius - d;
        } else {
          nz = lz >= 0 ? 1 : -1;
          push = halfT + radius - Math.abs(lz);
        }
        const cosB = Math.cos(w.yaw);
        const sinB = Math.sin(w.yaw);
        pos.x += (nx * cosB - nz * sinB) * push;
        pos.z += (nx * sinB + nz * cosB) * push;
      }
    }
  }

  const groundY = getGroundHeight(pos.x, pos.z, pos.y, colliders, mode);
  const grounded = pos.y <= groundY + 0.08;
  if (pos.y < groundY) {
    pos.y = groundY;
  }
  return { grounded, groundY };
}

function rayAABB(
  origin: Vec3,
  dir: Vec3,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  maxDist: number
): { t: number; normal: Vec3 } | null {
  let tmin = 0;
  let tmax = maxDist;
  let hitNormal: Vec3 = { x: 0, y: 1, z: 0 };

  // X slab
  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < minX || origin.x > maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (minX - origin.x) * inv;
    let t2 = (maxX - origin.x) * inv;
    let n = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      n = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitNormal = { x: n, y: 0, z: 0 };
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (minY - origin.y) * inv;
    let t2 = (maxY - origin.y) * inv;
    let n = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      n = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitNormal = { x: 0, y: n, z: 0 };
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < minZ || origin.z > maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (minZ - origin.z) * inv;
    let t2 = (maxZ - origin.z) * inv;
    let n = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      n = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitNormal = { x: 0, y: 0, z: n };
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (tmin < 0 || tmin > maxDist) return null;
  return { t: tmin, normal: hitNormal };
}

function rayKavachWall(
  origin: Vec3,
  dir: Vec3,
  wall: KavachWallState,
  maxDist: number
): { t: number; normal: Vec3 } | null {
  const cos = Math.cos(-wall.yaw);
  const sin = Math.sin(-wall.yaw);
  const ox = origin.x - wall.pos.x;
  const oy = origin.y - wall.pos.y;
  const oz = origin.z - wall.pos.z;

  const lo: Vec3 = {
    x: ox * cos - oz * sin,
    y: oy,
    z: ox * sin + oz * cos,
  };
  const ld: Vec3 = {
    x: dir.x * cos - dir.z * sin,
    y: dir.y,
    z: dir.x * sin + dir.z * cos,
  };

  const hit = rayAABB(
    lo,
    ld,
    -KAVACH_WIDTH / 2,
    KAVACH_WIDTH / 2,
    0,
    KAVACH_HEIGHT,
    -KAVACH_THICKNESS / 2,
    KAVACH_THICKNESS / 2,
    maxDist
  );
  if (!hit) return null;
  const cosB = Math.cos(wall.yaw);
  const sinB = Math.sin(wall.yaw);
  return {
    t: hit.t,
    normal: {
      x: hit.normal.x * cosB - hit.normal.z * sinB,
      y: hit.normal.y,
      z: hit.normal.x * sinB + hit.normal.z * cosB,
    },
  };
}

export function raycastWorld(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  colliders: BoxCollider[],
  walls: KavachWallState[],
  mode: GameMode
): RayHit | null {
  let best: RayHit | null = null;
  let bestDist = maxDist;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.blockBullets === false) continue;
    const hit = rayAABB(origin, dir, c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ, bestDist);
    if (hit && hit.t < bestDist) {
      bestDist = hit.t;
      best = {
        distance: hit.t,
        point: {
          x: origin.x + dir.x * hit.t,
          y: origin.y + dir.y * hit.t,
          z: origin.z + dir.z * hit.t,
        },
        normal: hit.normal,
        kind: 'world',
      };
    }
  }

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.hp <= 0) continue;
    const hit = rayKavachWall(origin, dir, w, bestDist);
    if (hit && hit.t < bestDist) {
      bestDist = hit.t;
      best = {
        distance: hit.t,
        point: {
          x: origin.x + dir.x * hit.t,
          y: origin.y + dir.y * hit.t,
          z: origin.z + dir.z * hit.t,
        },
        normal: hit.normal,
        kind: 'kavach',
        wallId: w.id,
      };
    }
  }

  // Terrain raymarch (fast coarse-to-fine for reliable hills occlusion)
  const step = mode === 'clash' ? 4 : 2.6;
  let prevD = 0;
  let prevAbove = origin.y - getTerrainHeight(origin.x, origin.z, mode);
  if (prevAbove > 0) {
    for (let d = step; d <= bestDist; d += step) {
      const x = origin.x + dir.x * d;
      const y = origin.y + dir.y * d;
      const z = origin.z + dir.z * d;
      const above = y - getTerrainHeight(x, z, mode);
      if (above <= 0) {
        // Refine with 4 binary steps
        let lo = prevD;
        let hi = d;
        for (let b = 0; b < 4; b++) {
          const mid = (lo + hi) * 0.5;
          const mx = origin.x + dir.x * mid;
          const my = origin.y + dir.y * mid;
          const mz = origin.z + dir.z * mid;
          if (my - getTerrainHeight(mx, mz, mode) <= 0) hi = mid;
          else lo = mid;
        }
        bestDist = hi;
        best = {
          distance: hi,
          point: {
            x: origin.x + dir.x * hi,
            y: origin.y + dir.y * hi,
            z: origin.z + dir.z * hi,
          },
          normal: { x: 0, y: 1, z: 0 },
          kind: 'terrain',
        };
        break;
      }
      prevD = d;
      prevAbove = above;
    }
  }

  return best;
}

function raySphere(origin: Vec3, dir: Vec3, cx: number, cy: number, cz: number, r: number, maxDist: number): number | null {
  const ox = origin.x - cx;
  const oy = origin.y - cy;
  const oz = origin.z - cz;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxDist) return t;
  return null;
}

export function raycastCombatants(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  shooterId: string,
  shooterTeam: CombatantState['team'],
  combatants: CombatantState[]
): CombatantRayHit | null {
  let best: CombatantRayHit | null = null;
  let bestDist = maxDist;

  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c.alive || c.id === shooterId || c.pose === 'aircraft') continue;
    if (shooterTeam !== 'solo' && c.team === shooterTeam) continue;

    const h = c.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
    const headY = c.pos.y + h - 0.2;

    // 1. Generous tactical head sphere for crisp Free Fire-style headshots
    const headT = raySphere(origin, dir, c.pos.x, headY, c.pos.z, 0.34, bestDist);
    if (headT !== null && headT < bestDist) {
      bestDist = headT;
      best = {
        combatantId: c.id,
        distance: headT,
        point: {
          x: origin.x + dir.x * headT,
          y: origin.y + dir.y * headT,
          z: origin.z + dir.z * headT,
        },
        headshot: true,
      };
      continue;
    }

    // 2. Torso + legs AABB
    const bodyHalf = 0.46;
    const bodyHit = rayAABB(
      origin,
      dir,
      c.pos.x - bodyHalf,
      c.pos.x + bodyHalf,
      c.pos.y + 0.05,
      c.pos.y + h - 0.25,
      c.pos.z - bodyHalf,
      c.pos.z + bodyHalf,
      bestDist
    );
    if (bodyHit && bodyHit.t < bestDist) {
      bestDist = bodyHit.t;
      best = {
        combatantId: c.id,
        distance: bodyHit.t,
        point: {
          x: origin.x + dir.x * bodyHit.t,
          y: origin.y + dir.y * bodyHit.t,
          z: origin.z + dir.z * bodyHit.t,
        },
        headshot: false,
      };
    }
  }

  return best;
}

export function hasLineOfSight(
  from: Vec3,
  to: Vec3,
  colliders: BoxCollider[],
  walls: KavachWallState[],
  mode: GameMode
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.1) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  const hit = raycastWorld(from, dir, dist - 0.35, colliders, walls, mode);
  return hit === null;
}
