import assert from 'node:assert/strict';
import {
  getGroundHeight,
  raycastCombatants,
  raycastWorld,
  resolveCharacterMovement,
} from '../shared/collision';
import {
  KAVACH_MAX_HP,
  PLAYER_HEIGHT_STAND,
  PLAYER_RADIUS,
  WEAPONS,
  applyProtection,
  computeWeaponDamage,
  createWeaponSlot,
} from '../shared/constants';
import { getMapDefinition } from '../shared/maps';
import { BR_POIS, getTerrainHeight } from '../shared/terrain';
import type { CombatantState, KavachWallState } from '../shared/types';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('BR terrain heightfield is finite and flattens near POIs', () => {
  for (const poi of BR_POIS) {
    const hCenter = getTerrainHeight(poi.x, poi.z, 'br');
    const hNear = getTerrainHeight(poi.x + 4, poi.z - 4, 'br');
    assert.ok(Number.isFinite(hCenter), `non-finite height at ${poi.name}`);
    assert.ok(Math.abs(hCenter - poi.padHeight) < 0.8, `pad mismatch at ${poi.name}: ${hCenter} vs ${poi.padHeight}`);
    assert.ok(Math.abs(hNear - hCenter) < 0.8, `pad slope too steep at ${poi.name}`);
  }
  const ocean = getTerrainHeight(260, 0, 'br');
  assert.ok(ocean < 0, `expected ocean depth below 0, got ${ocean}`);
});

test('Map definitions have valid colliders and spawns', () => {
  for (const mode of ['br', 'clash'] as const) {
    const map = getMapDefinition(mode);
    assert.ok(map.colliders.length > 10, `too few colliders in ${mode}`);
    for (const c of map.colliders) {
      assert.ok(c.maxX > c.minX && c.maxY > c.minY && c.maxZ > c.minZ, `invalid box ${c.id}`);
    }
    if (mode === 'br') {
      assert.ok(map.lootSpawns.length >= 40, 'BR map needs rich loot spawns');
    } else {
      assert.equal(map.teamSpawns?.agni.length, 4);
      assert.equal(map.teamSpawns?.vayu.length, 4);
    }
  }
});

test('Kavach Wall blocks both movement and bullets', () => {
  const wall: KavachWallState = {
    id: 'test_kw',
    ownerId: 'p1',
    team: 'solo',
    pos: { x: 0, y: 0, z: 5 },
    yaw: 0,
    hp: KAVACH_MAX_HP,
    maxHp: KAVACH_MAX_HP,
    createdAt: 0,
    deployProgress: 1,
  };

  // Character walking straight into wall at z=5 gets pushed back
  const pos = { x: 0, y: 0, z: 4.8 };
  resolveCharacterMovement(pos, PLAYER_RADIUS, PLAYER_HEIGHT_STAND, [], [wall], 'clash');
  assert.ok(pos.z < 4.5, `expected pushback before wall, got z=${pos.z}`);

  // Bullet ray hitting wall returns kavach hit with wallId
  const hit = raycastWorld({ x: 0, y: 1.2, z: 0 }, { x: 0, y: 0, z: 1 }, 50, [], [wall], 'clash');
  assert.ok(hit !== null, 'expected ray to hit Kavach wall');
  assert.equal(hit.kind, 'kavach');
  assert.equal(hit.wallId, 'test_kw');
});

test('Combatant raycast distinguishes headshot vs body hit', () => {
  const target: CombatantState = {
    id: 'enemy',
    name: 'Enemy',
    preset: 'meera',
    team: 'vayu',
    isBot: true,
    alive: true,
    pose: 'idle',
    pos: { x: 0, y: 0, z: 12 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    hp: 100,
    maxHp: 100,
    armor: 0,
    maxArmor: 0,
    armorLevel: 0,
    helmet: 0,
    maxHelmet: 0,
    helmetLevel: 0,
    medkits: 0,
    kavachWalls: 0,
    cash: 0,
    kills: 0,
    damage: 0,
    headshots: 0,
    activeSlot: 0,
    slots: [createWeaponSlot('vajra_ar'), null, createWeaponSlot('talwar')],
    reloading: false,
    reloadProgress: 0,
    healing: false,
    healProgress: 0,
    hitFlash: 0,
    chuteOpen: false,
    parachuteAltitude: 0,
    grounded: true,
    crouching: false,
    sprinting: false,
    ads: false,
    lastShotAt: 0,
  };

  const headHit = raycastCombatants({ x: 0, y: 1.58, z: 0 }, { x: 0, y: 0, z: 1 }, 50, 'me', 'agni', [target]);
  assert.ok(headHit && headHit.headshot, 'expected headshot');

  const bodyHit = raycastCombatants({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: 1 }, 50, 'me', 'agni', [target]);
  assert.ok(bodyHit && !bodyHit.headshot, 'expected body shot');
});

test('Weapon damage falloff & armor mitigation behave properly', () => {
  const sr = WEAPONS.garuda_sr;
  assert.equal(computeWeaponDamage(sr, 20, true), sr.headDamage);
  const far = computeWeaponDamage(WEAPONS.rudra_sg, 34, false);
  assert.ok(far < WEAPONS.rudra_sg.bodyDamage, 'shotgun should have distance falloff');

  const unarmored = applyProtection(40, false, 0, 0, 0, 0);
  const armored = applyProtection(40, false, 100, 2, 0, 0);
  assert.ok(armored.hpLoss < unarmored.hpLoss, 'armor must reduce damage');
  assert.ok(armored.newArmor < 100, 'armor must consume durability');
});

test('Clash Squad ramp interpolates smooth walkable ground height', () => {
  const map = getMapDefinition('clash');
  const lowY = getGroundHeight(0, 11.0, 0.2, map.colliders, 'clash');
  const midY = getGroundHeight(0, 8.5, 1.0, map.colliders, 'clash');
  const topY = getGroundHeight(0, 0, 1.4, map.colliders, 'clash');
  assert.ok(midY > lowY && midY < topY, `ramp interpolation failed: ${lowY} < ${midY} < ${topY}`);
});

console.log(`\nALL ${passed} SHARED TESTS PASSED`);
