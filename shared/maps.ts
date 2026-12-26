import { CLASH_HALF_SIZE } from './constants';
import { BR_POIS, BR_ROADS, distanceToRoadNetwork, getTerrainHeight } from './terrain';
import type { BoxCollider, GameMode, MapDefinition, PropSpawn, Vec3 } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cachedBrMap: MapDefinition | null = null;
let cachedClashMap: MapDefinition | null = null;

function addBox(
  list: BoxCollider[],
  id: string,
  cx: number,
  baseY: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  kind: BoxCollider['kind'],
  color: string,
  texture: BoxCollider['texture'],
  accent?: string,
  extra?: Partial<BoxCollider>
) {
  list.push({
    id,
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minY: baseY,
    maxY: baseY + sy,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    kind,
    color,
    texture,
    accent,
    blockBullets: true,
    walkable: true,
    ...extra,
  });
}

// Open-doorway Indian courtyard house with walls, corner pillars, roof lip & loot inside
function addHouse(
  colliders: BoxCollider[],
  loot: Vec3[],
  prefix: string,
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  wallColor: string,
  roofColor: string,
  doorSide: 'n' | 's' | 'e' | 'w',
  texture: BoxCollider['texture'] = 'sandstone'
) {
  const t = 0.5;
  const doorW = 2.8;
  // Floor slab
  addBox(colliders, `${prefix}_fl`, cx, baseY - 0.15, cz, w + 0.4, 0.35, d + 0.4, 'floor', '#b7a994', 'concrete');

  // Helper to add a wall with an optional doorway centered
  const addWallNS = (side: 'n' | 's', zPos: number) => {
    if (doorSide === side) {
      const seg = (w - doorW) / 2;
      if (seg > 0.6) {
        addBox(colliders, `${prefix}_${side}l`, cx - (doorW / 2 + seg / 2), baseY, zPos, seg, h, t, 'wall', wallColor, texture);
        addBox(colliders, `${prefix}_${side}r`, cx + (doorW / 2 + seg / 2), baseY, zPos, seg, h, t, 'wall', wallColor, texture);
        addBox(colliders, `${prefix}_${side}top`, cx, baseY + h - 0.9, zPos, doorW, 0.9, t, 'wall', roofColor, 'terracotta');
      }
    } else {
      addBox(colliders, `${prefix}_${side}`, cx, baseY, zPos, w, h, t, 'wall', wallColor, texture);
    }
  };
  const addWallEW = (side: 'e' | 'w', xPos: number) => {
    if (doorSide === side) {
      const seg = (d - doorW) / 2;
      if (seg > 0.6) {
        addBox(colliders, `${prefix}_${side}l`, xPos, baseY, cz - (doorW / 2 + seg / 2), t, h, seg, 'wall', wallColor, texture);
        addBox(colliders, `${prefix}_${side}r`, xPos, baseY, cz + (doorW / 2 + seg / 2), t, h, seg, 'wall', wallColor, texture);
        addBox(colliders, `${prefix}_${side}top`, xPos, baseY + h - 0.9, cz, t, 0.9, doorW, 'wall', roofColor, 'terracotta');
      }
    } else {
      addBox(colliders, `${prefix}_${side}`, xPos, baseY, cz, t, h, d, 'wall', wallColor, texture);
    }
  };

  addWallNS('n', cz - d / 2);
  addWallNS('s', cz + d / 2);
  addWallEW('w', cx - w / 2);
  addWallEW('e', cx + w / 2);

  // Terracotta roof slab with slight overhang
  addBox(colliders, `${prefix}_roof`, cx, baseY + h, cz, w + 1.1, 0.55, d + 1.1, 'roof', roofColor, 'terracotta', '#e0b06d');

  // Inside loot spawns
  loot.push({ x: cx - w * 0.2, y: baseY + 0.35, z: cz });
  loot.push({ x: cx + w * 0.2, y: baseY + 0.35, z: cz + d * 0.15 });
}

function addRamp(
  colliders: BoxCollider[],
  id: string,
  cx: number,
  baseY: number,
  cz: number,
  sx: number,
  sz: number,
  height: number,
  axis: 'x+' | 'x-' | 'z+' | 'z-',
  color: string
) {
  colliders.push({
    id,
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minY: baseY,
    maxY: baseY + height,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    kind: 'ramp',
    color,
    texture: 'concrete',
    blockBullets: true,
    walkable: true,
    rampAxis: axis,
    rampLowY: baseY,
    rampHighY: baseY + height,
  });
}

function buildBrMap(): MapDefinition {
  const colliders: BoxCollider[] = [];
  const loot: Vec3[] = [];
  const props: PropSpawn[] = [];
  const rng = mulberry32(20261226);

  // 1. Agni Citadel (Central compound with raised platform, arches, cover & watchtower)
  {
    const cy = 8.5;
    addBox(colliders, 'cit_plat', 0, cy - 0.6, 0, 26, 0.9, 26, 'floor', '#c9a675', 'sandstone');
    // 4 Corner Bastions
    for (const [sx, sz] of [
      [-12, -12],
      [12, -12],
      [-12, 12],
      [12, 12],
    ]) {
      addBox(colliders, `cit_bast_${sx}_${sz}`, sx, cy, sz, 5, 5.2, 5, 'fort', '#d4a16a', 'sandstone', '#a64d2e');
    }
    // Central high pavilion pillars & dome roof
    for (const [px, pz] of [
      [-4, -4],
      [4, -4],
      [-4, 4],
      [4, 4],
    ]) {
      addBox(colliders, `cit_pil_${px}_${pz}`, px, cy + 0.3, pz, 1.1, 4.4, 1.1, 'pillar', '#d99a59', 'bazaar');
    }
    addBox(colliders, 'cit_roof', 0, cy + 4.7, 0, 10.6, 0.7, 10.6, 'roof', '#b33b24', 'terracotta', '#ffbb42');
    addBox(colliders, 'cit_dome', 0, cy + 5.4, 0, 5.2, 1.8, 5.2, 'fort', '#f0a93e', 'sandstone');
    // Perimeter low cover walls
    addBox(colliders, 'cit_wn', 0, cy + 0.3, -12.2, 11, 1.35, 0.9, 'barricade', '#c78f5c', 'sandstone');
    addBox(colliders, 'cit_ws', 0, cy + 0.3, 12.2, 11, 1.35, 0.9, 'barricade', '#c78f5c', 'sandstone');
    addBox(colliders, 'cit_we', 12.2, cy + 0.3, 0, 0.9, 1.35, 11, 'barricade', '#c78f5c', 'sandstone');
    addBox(colliders, 'cit_ww', -12.2, cy + 0.3, 0, 0.9, 1.35, 11, 'barricade', '#c78f5c', 'sandstone');
    // Ramp up to outer ledge
    addHouse(colliders, loot, 'cit_h1', -20, cy - 0.1, 0, 7.5, 9, 3.6, '#ead2ae', '#c14b2b', 'e');
    addHouse(colliders, loot, 'cit_h2', 20, cy - 0.1, 0, 7.5, 9, 3.6, '#ead2ae', '#c14b2b', 'w');
    loot.push({ x: 0, y: cy + 0.55, z: 0 });
    loot.push({ x: -7, y: cy + 0.55, z: 7 });
    loot.push({ x: 7, y: cy + 0.55, z: -7 });
    loot.push({ x: 7, y: cy + 0.55, z: 7 });
    loot.push({ x: -7, y: cy + 0.55, z: -7 });
  }

  // 2. Surya Port (Shipping containers, warehouse & dock feel)
  {
    const px = -112;
    const pz = 68;
    const py = 2.2;
    addBox(colliders, 'port_slab', px, py - 0.5, pz, 52, 0.65, 44, 'floor', '#8f969c', 'concrete');
    const cColors = ['#186d80', '#b8422b', '#e08b22', '#264473', '#2e7d57'];
    const layout = [
      { dx: -14, dz: -10, w: 9, d: 3.1, h: 3.0, ci: 0 },
      { dx: -14, dz: -2, w: 9, d: 3.1, h: 3.0, ci: 1 },
      { dx: -4, dz: -12, w: 3.1, d: 9, h: 3.0, ci: 2 },
      { dx: 8, dz: -10, w: 9, d: 3.1, h: 3.0, ci: 3 },
      { dx: 8, dz: -10, w: 9, d: 3.1, h: 3.0, ci: 1, yOff: 3.0 },
      { dx: -10, dz: 10, w: 9, d: 3.1, h: 3.0, ci: 4 },
      { dx: 3, dz: 6, w: 9, d: 3.1, h: 3.0, ci: 2 },
      { dx: 16, dz: 9, w: 3.1, d: 9, h: 3.0, ci: 0 },
    ];
    layout.forEach((c, idx) => {
      addBox(
        colliders,
        `port_c_${idx}`,
        px + c.dx,
        py + (c.yOff ?? 0),
        pz + c.dz,
        c.w,
        c.h,
        c.d,
        'container',
        cColors[c.ci],
        'container'
      );
      if (!c.yOff) {
        loot.push({ x: px + c.dx + (c.w > c.d ? 0 : 3.0), y: py + 0.35, z: pz + c.dz + (c.w > c.d ? 3.2 : 0) });
      }
    });
    addHouse(colliders, loot, 'port_wh', px + 14, py, pz - 2, 10, 12, 4.4, '#b8bfc7', '#35495e', 'w', 'concrete');
    addBox(colliders, 'port_crate1', px - 2, py, pz + 2, 2.2, 1.5, 2.2, 'crate', '#a37242', 'wood');
    addBox(colliders, 'port_crate2', px + 11, py, pz + 13, 2.2, 1.5, 2.2, 'crate', '#a37242', 'wood');
  }

  // 3. Kaveri Village (Vibrant coastal terracotta houses)
  {
    const vx = 94;
    const vz = 74;
    const vy = 4.5;
    addHouse(colliders, loot, 'kav_1', vx - 12, vy, vz - 9, 9.5, 8, 3.6, '#f2ddc0', '#c95632', 's');
    addHouse(colliders, loot, 'kav_2', vx + 11, vy, vz - 10, 8.5, 9, 3.8, '#e8cfa5', '#b84228', 'w');
    addHouse(colliders, loot, 'kav_3', vx - 11, vy, vz + 11, 9, 8.5, 3.5, '#f0d2b8', '#d1652e', 'n');
    addHouse(colliders, loot, 'kav_4', vx + 12, vy, vz + 11, 9, 8, 3.7, '#eadbb9', '#a63e2e', 'n');
    addBox(colliders, 'kav_well', vx, vy, vz, 3.2, 1.3, 3.2, 'barricade', '#b5946d', 'sandstone');
    addBox(colliders, 'kav_wall1', vx - 2, vy, vz - 14, 7, 1.4, 0.7, 'barricade', '#d9b589', 'sandstone');
    loot.push({ x: vx, y: vy + 1.5, z: vz });
    loot.push({ x: vx + 2, y: vy + 0.35, z: vz + 5 });
  }

  // 4. Chola Fort (Elevated sandstone ramparts & central keep)
  {
    const fx = -96;
    const fz = -84;
    const fy = 11.5;
    addBox(colliders, 'fort_floor', fx, fy - 0.5, fz, 40, 0.7, 40, 'floor', '#cda170', 'sandstone');
    // Outer walls with gaps for entrances
    addBox(colliders, 'fort_wn1', fx - 12, fy, fz - 19, 14, 3.2, 1.4, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_wn2', fx + 12, fy, fz - 19, 14, 3.2, 1.4, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_ws1', fx - 12, fy, fz + 19, 14, 3.2, 1.4, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_ws2', fx + 12, fy, fz + 19, 14, 3.2, 1.4, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_ww1', fx - 19, fy, fz - 11, 1.4, 3.2, 15, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_ww2', fx - 19, fy, fz + 11, 1.4, 3.2, 15, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_we1', fx + 19, fy, fz - 11, 1.4, 3.2, 15, 'fort', '#c98e54', 'sandstone');
    addBox(colliders, 'fort_we2', fx + 19, fy, fz + 11, 1.4, 3.2, 15, 'fort', '#c98e54', 'sandstone');
    // Inner keep
    addHouse(colliders, loot, 'fort_keep', fx, fy, fz, 13, 13, 4.6, '#d9aa73', '#9c3e26', 's');
    addBox(colliders, 'fort_cov1', fx - 11, fy, fz, 2.5, 1.5, 5.5, 'crate', '#a67446', 'wood');
    addBox(colliders, 'fort_cov2', fx + 11, fy, fz, 2.5, 1.5, 5.5, 'crate', '#a67446', 'wood');
    loot.push({ x: fx, y: fy + 0.35, z: fz + 11 });
    loot.push({ x: fx - 12, y: fy + 0.35, z: fz - 10 });
    loot.push({ x: fx + 12, y: fy + 0.35, z: fz + 10 });
  }

  // 5. Vayu Mill (Industrial warehouse + grain silos)
  {
    const mx = 102;
    const mz = -76;
    const my = 6.0;
    addHouse(colliders, loot, 'mill_wh', mx - 5, my, mz, 16, 13, 4.8, '#cfd4d8', '#466173', 's', 'concrete');
    addBox(colliders, 'mill_silo1', mx + 12, my, mz - 7, 5.4, 9.0, 5.4, 'fort', '#d7dce0', 'metal');
    addBox(colliders, 'mill_silo2', mx + 12, my, mz + 5, 5.4, 9.0, 5.4, 'fort', '#c6cdd3', 'metal');
    addBox(colliders, 'mill_cov1', mx - 4, my, mz + 12, 6, 1.4, 1.6, 'crate', '#9b6c3e', 'wood');
    addBox(colliders, 'mill_cov2', mx + 5, my, mz + 13, 2.4, 1.6, 2.4, 'crate', '#9b6c3e', 'wood');
    loot.push({ x: mx + 6, y: my + 0.35, z: mz - 1 });
    loot.push({ x: mx - 4, y: my + 0.35, z: mz + 15 });
  }

  // 6. Lotus Ridge (High-tier hilltop temple lookout)
  {
    const rx = 4;
    const rz = -124;
    const ry = 14.5;
    addBox(colliders, 'ridge_plat', rx, ry - 0.5, rz, 28, 0.7, 24, 'floor', '#e3c79b', 'sandstone');
    addHouse(colliders, loot, 'ridge_t', rx, ry, rz - 2, 12, 10, 4.4, '#f2d9b6', '#c94c24', 's', 'bazaar');
    addBox(colliders, 'ridge_c1', rx - 10, ry, rz + 6, 4.5, 1.4, 1.2, 'barricade', '#c78f5c', 'sandstone');
    addBox(colliders, 'ridge_c2', rx + 10, ry, rz + 6, 4.5, 1.4, 1.2, 'barricade', '#c78f5c', 'sandstone');
    loot.push({ x: rx, y: ry + 0.35, z: rz + 8 });
    loot.push({ x: rx - 8, y: ry + 0.35, z: rz - 7 });
    loot.push({ x: rx + 8, y: ry + 0.35, z: rz - 7 });
  }

  // 7. Banyan Bazaar (Market stalls & arches)
  {
    const bx = -8;
    const bz = 114;
    const by = 3.4;
    addBox(colliders, 'baz_slab', bx, by - 0.4, bz, 42, 0.6, 36, 'floor', '#c9b393', 'concrete');
    addHouse(colliders, loot, 'baz_h1', bx - 13, by, bz - 6, 9, 8, 3.6, '#f0cda8', '#d95830', 'e', 'bazaar');
    addHouse(colliders, loot, 'baz_h2', bx + 13, by, bz - 6, 9, 8, 3.6, '#e3d5b8', '#2c7da0', 'w', 'bazaar');
    addBox(colliders, 'baz_st1', bx - 5, by, bz + 8, 6.5, 1.3, 2.2, 'barricade', '#c77a32', 'wood');
    addBox(colliders, 'baz_st2', bx + 5, by, bz + 8, 6.5, 1.3, 2.2, 'barricade', '#398a7c', 'wood');
    addBox(colliders, 'baz_fnt', bx, by, bz - 2, 4.2, 1.1, 4.2, 'barricade', '#a6b3bd', 'concrete');
    loot.push({ x: bx, y: by + 0.35, z: bz + 3 });
    loot.push({ x: bx - 5, y: by + 0.35, z: bz + 12 });
    loot.push({ x: bx + 5, y: by + 0.35, z: bz + 12 });
  }

  // Extra roadside shacks & cover crates between POIs
  const midOutposts = [
    { x: -55, z: 32, door: 'e' as const },
    { x: 52, z: 34, door: 'w' as const },
    { x: -48, z: -42, door: 's' as const },
    { x: 54, z: -38, door: 's' as const },
    { x: -64, z: 112, door: 'n' as const },
    { x: 56, z: 116, door: 'n' as const },
  ];
  midOutposts.forEach((op, idx) => {
    const oy = getTerrainHeight(op.x, op.z, 'br');
    addHouse(colliders, loot, `out_${idx}`, op.x, oy, op.z, 7.2, 6.8, 3.4, '#e6cfb0', '#b84b2c', op.door);
  });

  // Scatter procedural foliage & rocks outside POIs and roads
  const isNearPoiOrRoad = (x: number, z: number, pad: number) => {
    for (const p of BR_POIS) {
      if (Math.hypot(x - p.x, z - p.z) < p.radius + pad) return true;
    }
    if (distanceToRoadNetwork(x, z) < 7.2) return true;
    return false;
  };

  for (let i = 0; i < 360; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 32 + Math.sqrt(rng()) * 165;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = getTerrainHeight(x, z, 'br');
    if (y < 1.2) continue;
    if (isNearPoiOrRoad(x, z, 2.5)) continue;

    const r = rng();
    if (y < 3.4) {
      // Beach palms
      props.push({ kind: 'palm', x, y: y - 0.15, z, scale: 0.9 + rng() * 0.55, rotY: rng() * Math.PI * 2 });
    } else if (r < 0.42) {
      props.push({ kind: 'palm', x, y: y - 0.15, z, scale: 0.9 + rng() * 0.5, rotY: rng() * Math.PI * 2 });
    } else if (r < 0.64) {
      props.push({ kind: 'banyan', x, y: y - 0.15, z, scale: 0.85 + rng() * 0.6, rotY: rng() * Math.PI * 2 });
    } else if (r < 0.86) {
      props.push({ kind: 'bush', x, y: y - 0.1, z, scale: 0.7 + rng() * 0.65, rotY: rng() * Math.PI * 2 });
    } else {
      props.push({ kind: 'rock', x, y: y - 0.2, z, scale: 0.8 + rng() * 0.85, rotY: rng() * Math.PI * 2 });
      if (i % 3 === 0) {
        addBox(colliders, `rock_${i}`, x, y - 0.2, z, 2.0, 1.5, 2.0, 'crate', '#7a7e82', 'concrete');
      }
    }
  }

  // Add extra open-field loot near road bends so looting always feels brisk
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2 + rng() * 0.15;
    const rad = 42 + rng() * 115;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = getTerrainHeight(x, z, 'br');
    if (y > 2.2) loot.push({ x, y: y + 0.35, z });
  }

  return {
    id: 'br',
    name: 'Surya Dweep',
    boundsHalf: 225,
    pois: BR_POIS,
    colliders,
    lootSpawns: loot,
    props,
    roads: BR_ROADS,
  };
}

function buildClashMap(): MapDefinition {
  const colliders: BoxCollider[] = [];
  const props: PropSpawn[] = [];
  const h = CLASH_HALF_SIZE;

  // Perimeter sandstone arena walls
  addBox(colliders, 'cs_wn', 0, 0, -h, h * 2 + 2, 5.8, 1.8, 'fort', '#d19b65', 'sandstone');
  addBox(colliders, 'cs_ws', 0, 0, h, h * 2 + 2, 5.8, 1.8, 'fort', '#d19b65', 'sandstone');
  addBox(colliders, 'cs_ww', -h, 0, 0, 1.8, 5.8, h * 2, 'fort', '#d19b65', 'sandstone');
  addBox(colliders, 'cs_we', h, 0, 0, 1.8, 5.8, h * 2, 'fort', '#d19b65', 'sandstone');

  // Spawn courtyard cover (Agni Blue - South / Vayu Red - North)
  for (const dir of [-1, 1]) {
    const tag = dir < 0 ? 'vayu' : 'agni';
    const sz = dir * 26;
    addBox(colliders, `cs_${tag}_mid`, 0, 0, sz, 9.5, 1.5, 1.6, 'barricade', '#c78c54', 'sandstone');
    addBox(colliders, `cs_${tag}_l`, -14, 0, dir * 22, 6.5, 2.8, 2.6, 'crate', '#a66f3e', 'wood');
    addBox(colliders, `cs_${tag}_r`, 14, 0, dir * 22, 6.5, 2.8, 2.6, 'crate', '#a66f3e', 'wood');
    // Flanking bazaar arch walls
    addBox(colliders, `cs_${tag}_flank_l`, -26, 0, dir * 13, 1.5, 3.6, 12, 'wall', '#e6c9a2', 'bazaar');
    addBox(colliders, `cs_${tag}_flank_r`, 26, 0, dir * 13, 1.5, 3.6, 12, 'wall', '#e6c9a2', 'bazaar');
  }

  // Center raised sandstone shrine platform with ramps on N/S sides
  addBox(colliders, 'cs_center', 0, 0, 0, 12, 1.15, 12, 'floor', '#deb882', 'sandstone');
  addRamp(colliders, 'cs_ramp_n', 0, 0, -8.5, 5.2, 5.2, 1.15, 'z+', '#c9a06c');
  addRamp(colliders, 'cs_ramp_s', 0, 0, 8.5, 5.2, 5.2, 1.15, 'z-', '#c9a06c');

  // Center 4 shrine pillars + terracotta canopy
  for (const [px, pz] of [
    [-4.6, -4.6],
    [4.6, -4.6],
    [-4.6, 4.6],
    [4.6, 4.6],
  ]) {
    addBox(colliders, `cs_pil_${px}_${pz}`, px, 1.15, pz, 1.0, 4.2, 1.0, 'pillar', '#d99e62', 'bazaar');
  }
  addBox(colliders, 'cs_canopy', 0, 5.35, 0, 12.2, 0.65, 12.2, 'roof', '#b83c24', 'terracotta', '#ffbb3b');
  addBox(colliders, 'cs_center_cov', 0, 1.15, 0, 2.4, 1.35, 2.4, 'crate', '#b56e35', 'wood');

  // Symmetric mid-lane shipping containers & wooden crates
  addBox(colliders, 'cs_mid_wl', -18, 0, 0, 3.2, 2.8, 9.5, 'container', '#1d6f80', 'container');
  addBox(colliders, 'cs_mid_wr', 18, 0, 0, 3.2, 2.8, 9.5, 'container', '#b5452e', 'container');
  addBox(colliders, 'cs_side_l1', -32, 0, -4, 4.2, 1.6, 3.2, 'crate', '#a16b3b', 'wood');
  addBox(colliders, 'cs_side_r1', 32, 0, 4, 4.2, 1.6, 3.2, 'crate', '#a16b3b', 'wood');
  addBox(colliders, 'cs_side_l2', -10, 0, -10, 2.2, 1.5, 2.2, 'crate', '#a16b3b', 'wood');
  addBox(colliders, 'cs_side_r2', 10, 0, 10, 2.2, 1.5, 2.2, 'crate', '#a16b3b', 'wood');

  // Decorative palms around outside corners
  for (const [px, pz] of [
    [-36, -34],
    [36, -34],
    [-36, 34],
    [36, 34],
  ]) {
    props.push({ kind: 'palm', x: px, y: 0, z: pz, scale: 1.05, rotY: px * 0.1 });
  }

  return {
    id: 'clash',
    name: 'Bazaar Courtyard',
    boundsHalf: h,
    pois: [{ id: 'shrine', name: 'Central Shrine', x: 0, z: 0, radius: 14, tier: 'high', padHeight: 0 }],
    colliders,
    lootSpawns: [],
    props,
    roads: [],
    teamSpawns: {
      agni: [
        { x: -6, y: 0, z: 33 },
        { x: -2, y: 0, z: 34 },
        { x: 2, y: 0, z: 34 },
        { x: 6, y: 0, z: 33 },
      ],
      vayu: [
        { x: -6, y: 0, z: -33 },
        { x: -2, y: 0, z: -34 },
        { x: 2, y: 0, z: -34 },
        { x: 6, y: 0, z: -33 },
      ],
    },
  };
}

export function getMapDefinition(mode: GameMode): MapDefinition {
  if (mode === 'br') {
    if (!cachedBrMap) cachedBrMap = buildBrMap();
    return cachedBrMap;
  }
  if (!cachedClashMap) cachedClashMap = buildClashMap();
  return cachedClashMap;
}
