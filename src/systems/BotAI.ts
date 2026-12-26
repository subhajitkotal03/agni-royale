import { hasLineOfSight } from '@shared/collision';
import {
  ARMOR_STATS,
  CLASH_SHOP_ITEMS,
  HELMET_STATS,
  WEAPONS,
  createWeaponSlot,
} from '@shared/constants';
import { getTerrainHeight } from '@shared/terrain';
import type {
  BoxCollider,
  CombatantState,
  GameMode,
  KavachWallState,
  LootItemState,
  Vec3,
  ZoneState,
} from '@shared/types';

export interface BotBrain {
  combatantId: string;
  targetPos: Vec3 | null;
  cachedEnemyId: string | null;
  enemyScanTimer: number;
  strafeDir: number;
  strafeTimer: number;
  retargetTimer: number;
  fireBurstTimer: number;
  firePauseTimer: number;
  dropTime: number;
  wallCooldown: number;
  lastHp: number;
  skill: number; // 0.35 - 0.85
}

export interface BotDecision {
  moveX: number; // world-space desired dir
  moveZ: number;
  sprint: boolean;
  crouch: boolean;
  firing: boolean;
  aimYaw: number;
  aimPitch: number;
  deployWall: boolean;
  useMedkit: boolean;
  ejectPlane: boolean;
  reload: boolean;
}

export function createBotBrain(combatantId: string, skillSeed: number): BotBrain {
  return {
    combatantId,
    targetPos: null,
    cachedEnemyId: null,
    // Stagger initial LOS scans across bots so all 23 bots never scan on the same frame
    enemyScanTimer: Math.random() * 0.32,
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 1.0 + Math.random() * 1.5,
    retargetTimer: 0,
    fireBurstTimer: 0.4 + Math.random() * 0.6,
    firePauseTimer: 0,
    dropTime: 0.9 + Math.random() * 4.8,
    wallCooldown: 0,
    lastHp: 100,
    skill: 0.35 + (skillSeed % 50) / 100,
  };
}

export function equipBotForClashRound(bot: CombatantState) {
  const affordable = CLASH_SHOP_ITEMS.filter((i) => i.kind === 'weapon' && i.price <= bot.cash);
  if (affordable.length > 0 && (!bot.slots[0] || bot.slots[0].weaponId === 'astra_p9')) {
    const pick = affordable[Math.min(affordable.length - 1, Math.floor(Math.random() * affordable.length))];
    if (pick.weaponId) {
      bot.slots[0] = createWeaponSlot(pick.weaponId);
      bot.activeSlot = 0;
      bot.cash -= pick.price;
    }
  }
  if (bot.armorLevel < 2 && bot.cash >= 600) {
    bot.armorLevel = 2;
    bot.maxArmor = ARMOR_STATS[2].max;
    bot.armor = bot.maxArmor;
    bot.cash -= 600;
  }
  if (bot.helmetLevel < 2 && bot.cash >= 450) {
    bot.helmetLevel = 2;
    bot.maxHelmet = HELMET_STATS[2].max;
    bot.helmet = bot.maxHelmet;
    bot.cash -= 450;
  }
  if (bot.kavachWalls < 2 && bot.cash >= 400) {
    bot.kavachWalls = Math.min(6, bot.kavachWalls + 2);
    bot.cash -= 400;
  }
  if (bot.medkits < 2 && bot.cash >= 300) {
    bot.medkits = Math.min(6, bot.medkits + 2);
    bot.cash -= 300;
  }
}

export function tickBotAI(
  bot: CombatantState,
  brain: BotBrain,
  all: CombatantState[],
  loot: LootItemState[],
  zone: ZoneState,
  colliders: BoxCollider[],
  walls: KavachWallState[],
  mode: GameMode,
  matchElapsed: number,
  dt: number
): BotDecision {
  const decision: BotDecision = {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    crouch: false,
    firing: false,
    aimYaw: bot.yaw,
    aimPitch: bot.pitch,
    deployWall: false,
    useMedkit: false,
    ejectPlane: false,
    reload: false,
  };

  if (!bot.alive) return decision;

  brain.wallCooldown = Math.max(0, brain.wallCooldown - dt);
  brain.strafeTimer -= dt;
  brain.retargetTimer -= dt;
  if (brain.strafeTimer <= 0) {
    brain.strafeDir = -brain.strafeDir;
    brain.strafeTimer = 0.8 + Math.random() * 1.4;
  }

  // Aircraft drop phase
  if (bot.pose === 'aircraft') {
    if (matchElapsed >= brain.dropTime) {
      decision.ejectPlane = true;
    }
    return decision;
  }

  // Parachute steering toward safe zone center offset
  if (bot.pose === 'parachute') {
    const dx = zone.targetCenter.x + (Math.cos(brain.skill * 40) * 55) - bot.pos.x;
    const dz = zone.targetCenter.z + (Math.sin(brain.skill * 40) * 55) - bot.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    decision.moveX = dx / d;
    decision.moveZ = dz / d;
    decision.aimYaw = Math.atan2(dx, dz);
    return decision;
  }

  // Detect sudden burst damage -> defensive Kavach Wall!
  const hpDrop = brain.lastHp - bot.hp;
  brain.lastHp = bot.hp;
  if (hpDrop >= 18 && bot.kavachWalls > 0 && brain.wallCooldown <= 0 && !bot.healing) {
    decision.deployWall = true;
    brain.wallCooldown = 4.5;
  }

  // Auto-switch to primary weapon if holding pistol/melee and primary has ammo
  if (bot.slots[0] && (bot.slots[0].ammoInMag > 0 || bot.slots[0].ammoReserve > 0)) {
    bot.activeSlot = 0;
  }
  const activeSlot = bot.slots[bot.activeSlot];
  if (activeSlot) {
    const def = WEAPONS[activeSlot.weaponId];
    if (def.magSize > 0 && activeSlot.ammoInMag === 0 && activeSlot.ammoReserve > 0 && !bot.reloading) {
      decision.reload = true;
    }
  }

  // Throttled LOS enemy scan (~3 Hz per bot, staggered) — cuts AI raycast CPU load by >95%!
  brain.enemyScanTimer -= dt;
  const maxEngageRange = mode === 'clash' ? 78 : 88;
  const eyeFrom: Vec3 = { x: bot.pos.x, y: bot.pos.y + 1.45, z: bot.pos.z };
  let enemy: CombatantState | null = null;
  let enemyDist = maxEngageRange;

  if (brain.enemyScanTimer <= 0) {
    brain.enemyScanTimer = 0.28 + Math.random() * 0.14;
    let bestSq = maxEngageRange * maxEngageRange;
    // Sort candidates by squared distance and only LOS-check the nearest 3 enemies!
    const candidates: Array<{ c: CombatantState; dSq: number }> = [];
    for (let i = 0; i < all.length; i++) {
      const other = all[i];
      if (!other.alive || other.id === bot.id || other.pose === 'aircraft') continue;
      if (bot.team !== 'solo' && other.team === bot.team) continue;
      const dx = other.pos.x - bot.pos.x;
      const dz = other.pos.z - bot.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) candidates.push({ c: other, dSq });
    }
    candidates.sort((a, b) => a.dSq - b.dSq);
    const limit = Math.min(3, candidates.length);
    for (let i = 0; i < limit; i++) {
      const cand = candidates[i];
      const eyeTo: Vec3 = { x: cand.c.pos.x, y: cand.c.pos.y + 1.35, z: cand.c.pos.z };
      if (hasLineOfSight(eyeFrom, eyeTo, colliders, walls, mode)) {
        enemy = cand.c;
        enemyDist = Math.sqrt(cand.dSq);
        brain.cachedEnemyId = cand.c.id;
        break;
      }
    }
    if (!enemy) brain.cachedEnemyId = null;
  } else if (brain.cachedEnemyId) {
    const cached = all.find((c) => c.id === brain.cachedEnemyId);
    if (cached && cached.alive && cached.pose !== 'aircraft') {
      const d = Math.hypot(cached.pos.x - bot.pos.x, cached.pos.z - bot.pos.z);
      if (d < maxEngageRange + 8) {
        enemy = cached;
        enemyDist = d;
      } else {
        brain.cachedEnemyId = null;
      }
    } else {
      brain.cachedEnemyId = null;
    }
  }

  // Zone pressure check
  const distToZone = Math.hypot(bot.pos.x - zone.targetCenter.x, bot.pos.z - zone.targetCenter.z);
  const outsideSafe = distToZone > Math.max(8, zone.currentRadius * 0.88);

  // Heal when low HP and no immediate LOS enemy
  if (bot.hp < 52 && bot.medkits > 0 && !bot.healing && (!enemy || enemyDist > 36)) {
    decision.useMedkit = true;
  }

  // Priority 1: Engage visible enemy
  if (enemy) {
    const dx = enemy.pos.x - bot.pos.x;
    const dz = enemy.pos.z - bot.pos.z;
    const dy = (enemy.pos.y + 1.28) - (bot.pos.y + 1.45);
    const flatD = Math.max(0.1, Math.hypot(dx, dz));
    const jitter = (1 - brain.skill) * 0.085;
    decision.aimYaw = Math.atan2(dx, dz) + Math.sin(matchElapsed * 5.2 + brain.skill * 10) * jitter;
    decision.aimPitch = Math.atan2(dy, flatD) + Math.cos(matchElapsed * 4.4 + brain.skill * 7) * jitter * 0.5;

    // Strafe perpendicular + maintain ideal range
    const nx = dx / flatD;
    const nz = dz / flatD;
    const px = -nz * brain.strafeDir;
    const pz = nx * brain.strafeDir;

    const idealMin = 11;
    const idealMax = 30;
    let push = 0;
    if (enemyDist > idealMax) push = 0.65;
    else if (enemyDist < idealMin) push = -0.55;

    decision.moveX = px * 0.8 + nx * push;
    decision.moveZ = pz * 0.8 + nz * push;
    decision.sprint = enemyDist > 35;

    // Fair burst-fire rhythm
    if (brain.firePauseTimer > 0) {
      brain.firePauseTimer -= dt;
    } else {
      decision.firing = !bot.healing && !bot.reloading;
      brain.fireBurstTimer -= dt;
      if (brain.fireBurstTimer <= 0) {
        brain.fireBurstTimer = 0.35 + brain.skill * 0.55;
        brain.firePauseTimer = 0.35 + (1 - brain.skill) * 0.7;
      }
    }
    return decision;
  }

  // Priority 2: Rotate inside safe zone
  if (outsideSafe) {
    const dx = zone.targetCenter.x - bot.pos.x;
    const dz = zone.targetCenter.z - bot.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    decision.moveX = dx / d;
    decision.moveZ = dz / d;
    decision.aimYaw = Math.atan2(dx, dz);
    decision.sprint = true;
    return decision;
  }

  // Priority 3: Seek nearby loot if lacking primary weapon (BR only)
  if (mode === 'br' && (!bot.slots[0] || bot.slots[0].weaponId === 'astra_p9')) {
    let bestLoot: LootItemState | null = null;
    let bestD = 32;
    for (let i = 0; i < loot.length; i++) {
      const l = loot[i];
      if (l.picked || l.kind !== 'weapon') continue;
      const d = Math.hypot(l.pos.x - bot.pos.x, l.pos.z - bot.pos.z);
      if (d < bestD) {
        bestD = d;
        bestLoot = l;
      }
    }
    if (bestLoot) {
      const dx = bestLoot.pos.x - bot.pos.x;
      const dz = bestLoot.pos.z - bot.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      decision.moveX = dx / d;
      decision.moveZ = dz / d;
      decision.aimYaw = Math.atan2(dx, dz);
      decision.sprint = true;
      return decision;
    }
  }

  // Priority 4: Patrol toward enemy/zone center
  if (brain.retargetTimer <= 0 || !brain.targetPos) {
    brain.retargetTimer = 3.2 + Math.random() * 2.5;
    if (mode === 'clash') {
      const laneX = (Math.random() - 0.5) * 44;
      const laneZ = (Math.random() - 0.5) * 26;
      brain.targetPos = { x: laneX, y: 0, z: laneZ };
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * Math.max(12, zone.currentRadius * 0.7);
      const tx = zone.currentCenter.x + Math.cos(a) * r;
      const tz = zone.currentCenter.z + Math.sin(a) * r;
      brain.targetPos = { x: tx, y: getTerrainHeight(tx, tz, 'br'), z: tz };
    }
  }

  const dx = brain.targetPos.x - bot.pos.x;
  const dz = brain.targetPos.z - bot.pos.z;
  const d = Math.hypot(dx, dz);
  if (d > 2.2) {
    decision.moveX = dx / d;
    decision.moveZ = dz / d;
    decision.aimYaw = Math.atan2(dx, dz);
    decision.sprint = d > 18;
  }
  return decision;
}
