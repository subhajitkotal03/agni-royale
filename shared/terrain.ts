import { BR_MAP_RADIUS, BR_WATER_LEVEL } from './constants';
import type { GameMode, PoiDefinition } from './types';

export const BR_POIS: PoiDefinition[] = [
  { id: 'citadel', name: 'Agni Citadel', x: 0, z: 0, radius: 28, tier: 'high', padHeight: 8.5 },
  { id: 'port', name: 'Surya Port', x: -112, z: 68, radius: 34, tier: 'high', padHeight: 2.2 },
  { id: 'village', name: 'Kaveri Village', x: 94, z: 74, radius: 30, tier: 'mid', padHeight: 4.5 },
  { id: 'fort', name: 'Chola Fort', x: -96, z: -84, radius: 30, tier: 'high', padHeight: 11.5 },
  { id: 'mill', name: 'Vayu Mill', x: 102, z: -76, radius: 28, tier: 'mid', padHeight: 6.0 },
  { id: 'ridge', name: 'Lotus Ridge', x: 4, z: -124, radius: 25, tier: 'high', padHeight: 14.5 },
  { id: 'bazaar', name: 'Banyan Bazaar', x: -8, z: 114, radius: 30, tier: 'mid', padHeight: 3.4 },
];

export type BiomeType = 'water' | 'sand' | 'grass' | 'rock' | 'road';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Lightweight deterministic trig-based value fBm (fast, identical on client & server)
function waveNoise(x: number, z: number): number {
  const n1 = Math.sin(x * 0.022 + 1.3) * Math.cos(z * 0.021 - 0.7);
  const n2 = Math.sin(x * 0.048 - z * 0.036 + 2.1) * 0.52;
  const n3 = Math.cos(x * 0.095 + z * 0.088 - 1.4) * 0.24;
  const n4 = Math.sin(x * 0.17 - z * 0.14 + 0.4) * 0.09;
  return (n1 + n2 + n3 + n4) / 1.85;
}

export function getTerrainHeight(x: number, z: number, mode: GameMode): number {
  if (mode === 'clash') {
    return 0;
  }

  const dist = Math.hypot(x, z);
  const coastalNoise = Math.sin(Math.atan2(z, x) * 5 + 0.8) * 10 + Math.cos(Math.atan2(z, x) * 3 - 1.1) * 7;
  const effectiveRadius = BR_MAP_RADIUS + coastalNoise;
  const edgeT = dist / effectiveRadius;

  // Island dropoff below sea level near perimeter
  const falloff = 1 - smoothstep(0.68, 1.04, edgeT);
  const baseHills = 4.2 + waveNoise(x, z) * 9.5 + Math.max(0, -z * 0.032);
  let h = baseHills * falloff - (1 - falloff) * 5.2;

  // Blend gently toward flattened POI pads so buildings sit solidly on terrain
  for (let i = 0; i < BR_POIS.length; i++) {
    const poi = BR_POIS[i];
    const d = Math.hypot(x - poi.x, z - poi.z);
    const inner = poi.radius * 0.78;
    const outer = poi.radius * 1.45;
    if (d < outer) {
      const w = 1 - smoothstep(inner, outer, d);
      h = h * (1 - w) + poi.padHeight * w;
    }
  }

  // Slight elevation bump at shoreline sand shelf
  if (h < BR_WATER_LEVEL + 1.2 && edgeT < 0.92) {
    h = Math.max(h, BR_WATER_LEVEL - 4.5);
  }
  return h;
}

export function getTerrainBiome(x: number, z: number, height: number, mode: GameMode): BiomeType {
  if (mode === 'clash') {
    return 'road';
  }
  if (height < BR_WATER_LEVEL + 0.15) return 'water';
  if (height < BR_WATER_LEVEL + 2.3) return 'sand';

  // Check proximity to main island road network
  const roadDist = distanceToRoadNetwork(x, z);
  if (roadDist < 4.1) return 'road';

  if (height > 13.8) return 'rock';
  return 'grass';
}

export const BR_ROADS: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }> = [
  { x1: 0, z1: 0, x2: -112, z2: 68, width: 6.5 },
  { x1: 0, z1: 0, x2: 94, z2: 74, width: 6.2 },
  { x1: 0, z1: 0, x2: -96, z2: -84, width: 6.2 },
  { x1: 0, z1: 0, x2: 102, z2: -76, width: 6.2 },
  { x1: 0, z1: 0, x2: 4, z2: -124, width: 5.8 },
  { x1: 0, z1: 0, x2: -8, z2: 114, width: 6.2 },
  { x1: -112, z1: 68, x2: -8, z2: 114, width: 5.4 },
  { x1: 94, z1: 74, x2: -8, z2: 114, width: 5.4 },
  { x1: -96, z1: -84, x2: 4, z2: -124, width: 5.2 },
  { x1: 102, z1: -76, x2: 4, z2: -124, width: 5.2 },
];

function distToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}

export function distanceToRoadNetwork(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < BR_ROADS.length; i++) {
    const r = BR_ROADS[i];
    const d = distToSegment(x, z, r.x1, r.z1, r.x2, r.z2);
    if (d < best) best = d;
  }
  return best;
}
