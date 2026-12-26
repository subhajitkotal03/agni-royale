import type {
  CharacterPreset,
  CharacterPresetId,
  GameSettings,
  ShopItem,
  WeaponDef,
  WeaponId,
} from './types';

export const BR_MAP_RADIUS = 210;
export const BR_WATER_LEVEL = 0;
export const BR_TOTAL_COMBATANTS = 24;
export const CLASH_HALF_SIZE = 42;
export const CLASH_TEAM_SIZE = 4;
export const CLASH_TARGET_WINS = 4;
export const CLASH_BUY_DURATION = 11;
export const CLASH_ROUND_DURATION = 90;

export const PLAYER_RADIUS = 0.45;
export const PLAYER_HEIGHT_STAND = 1.78;
export const PLAYER_HEIGHT_CROUCH = 1.2;
export const PLAYER_EYE_STAND = 1.56;
export const PLAYER_EYE_CROUCH = 1.02;

export const GRAVITY = 26;
export const JUMP_VELOCITY = 9.4;
export const MOVE_SPEED_WALK = 5.4;
export const MOVE_SPEED_SPRINT = 8.4;
export const MOVE_SPEED_CROUCH = 3.2;
export const MOVE_SPEED_ADS = 3.7;
export const MOVE_SPEED_HEAL = 2.6;

export const AIRCRAFT_ALTITUDE = 92;
export const AIRCRAFT_SPEED = 42;
export const CHUTE_AUTO_OPEN_HEIGHT = 18;
export const CHUTE_GLIDE_SPEED = 16;
export const CHUTE_FALL_SPEED = 8.5;
export const FREEFALL_SPEED = 24;

export const KAVACH_WIDTH = 5.0;
export const KAVACH_HEIGHT = 2.55;
export const KAVACH_THICKNESS = 0.34;
export const KAVACH_MAX_HP = 350;
export const KAVACH_MAX_CARRY = 6;
export const KAVACH_DEPLOY_DIST = 3.6;

export const MEDKIT_HEAL_AMOUNT = 75;
export const MEDKIT_USE_TIME = 2.4;
export const MEDKIT_MAX_CARRY = 6;

export const ARMOR_STATS = {
  0: { max: 0, reduction: 0 },
  1: { max: 60, reduction: 0.24 },
  2: { max: 110, reduction: 0.38 },
  3: { max: 165, reduction: 0.5 },
} as const;

export const HELMET_STATS = {
  0: { max: 0, reduction: 0 },
  1: { max: 50, reduction: 0.25 },
  2: { max: 90, reduction: 0.4 },
  3: { max: 140, reduction: 0.52 },
} as const;

export const BR_ZONE_PHASES = [
  { wait: 22, shrink: 20, radius: 135, dps: 2 },
  { wait: 18, shrink: 18, radius: 82, dps: 4.5 },
  { wait: 16, shrink: 16, radius: 44, dps: 8 },
  { wait: 14, shrink: 14, radius: 19, dps: 13 },
  { wait: 12, shrink: 16, radius: 0, dps: 22 },
] as const;

export const RARITY_COLORS = {
  common: '#b8c4d4',
  rare: '#3ea6ff',
  epic: '#b66cff',
  legendary: '#ffb32b',
} as const;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  vajra_ar: {
    id: 'vajra_ar',
    name: 'Vajra AR',
    shortName: 'VAJRA',
    weaponClass: 'ar',
    rarity: 'rare',
    bodyDamage: 28,
    headDamage: 58,
    fireRate: 9.2,
    magSize: 30,
    reloadTime: 2.0,
    range: 170,
    falloffStart: 68,
    pellets: 1,
    spreadHip: 0.032,
    spreadAds: 0.008,
    spreadMoveBonus: 0.018,
    recoilPitch: 0.012,
    recoilYaw: 0.005,
    adsFov: 40,
    isScoped: false,
    price: 1400,
    color: '#2b3440',
    accent: '#ff8c24',
    ammoReserveDefault: 120,
  },
  agni_ak: {
    id: 'agni_ak',
    name: 'Agni AK',
    shortName: 'AGNI-AK',
    weaponClass: 'ar',
    rarity: 'epic',
    bodyDamage: 35,
    headDamage: 72,
    fireRate: 7.2,
    magSize: 28,
    reloadTime: 2.25,
    range: 185,
    falloffStart: 75,
    pellets: 1,
    spreadHip: 0.038,
    spreadAds: 0.01,
    spreadMoveBonus: 0.022,
    recoilPitch: 0.017,
    recoilYaw: 0.007,
    adsFov: 38,
    isScoped: false,
    price: 1700,
    color: '#3c251c',
    accent: '#ff4d1a',
    ammoReserveDefault: 112,
  },
  kala_smg: {
    id: 'kala_smg',
    name: 'Kala SMG',
    shortName: 'KALA',
    weaponClass: 'smg',
    rarity: 'common',
    bodyDamage: 19,
    headDamage: 36,
    fireRate: 14.5,
    magSize: 35,
    reloadTime: 1.55,
    range: 80,
    falloffStart: 28,
    pellets: 1,
    spreadHip: 0.042,
    spreadAds: 0.016,
    spreadMoveBonus: 0.016,
    recoilPitch: 0.009,
    recoilYaw: 0.006,
    adsFov: 46,
    isScoped: false,
    price: 1000,
    color: '#252a33',
    accent: '#39c2ff',
    ammoReserveDefault: 140,
  },
  tejas_vec: {
    id: 'tejas_vec',
    name: 'Tejas Vector',
    shortName: 'TEJAS',
    weaponClass: 'smg',
    rarity: 'epic',
    bodyDamage: 18,
    headDamage: 34,
    fireRate: 17.0,
    magSize: 26,
    reloadTime: 1.35,
    range: 68,
    falloffStart: 22,
    pellets: 1,
    spreadHip: 0.044,
    spreadAds: 0.015,
    spreadMoveBonus: 0.015,
    recoilPitch: 0.008,
    recoilYaw: 0.006,
    adsFov: 45,
    isScoped: false,
    price: 1300,
    color: '#2d313d',
    accent: '#b66cff',
    ammoReserveDefault: 130,
  },
  rudra_sg: {
    id: 'rudra_sg',
    name: 'Rudra SG',
    shortName: 'RUDRA',
    weaponClass: 'shotgun',
    rarity: 'rare',
    bodyDamage: 14,
    headDamage: 22,
    fireRate: 1.45,
    magSize: 6,
    reloadTime: 2.35,
    range: 34,
    falloffStart: 10,
    pellets: 8,
    spreadHip: 0.085,
    spreadAds: 0.056,
    spreadMoveBonus: 0.015,
    recoilPitch: 0.045,
    recoilYaw: 0.014,
    adsFov: 48,
    isScoped: false,
    price: 1200,
    color: '#342b24',
    accent: '#ffb32b',
    ammoReserveDefault: 30,
  },
  garuda_sr: {
    id: 'garuda_sr',
    name: 'Garuda SR',
    shortName: 'GARUDA',
    weaponClass: 'sniper',
    rarity: 'legendary',
    bodyDamage: 92,
    headDamage: 195,
    fireRate: 0.9,
    magSize: 5,
    reloadTime: 2.6,
    range: 280,
    falloffStart: 180,
    pellets: 1,
    spreadHip: 0.065,
    spreadAds: 0.0012,
    spreadMoveBonus: 0.032,
    recoilPitch: 0.055,
    recoilYaw: 0.008,
    adsFov: 18,
    isScoped: true,
    price: 2400,
    color: '#1f2b2e',
    accent: '#ffd24c',
    ammoReserveDefault: 25,
  },
  astra_p9: {
    id: 'astra_p9',
    name: 'Astra P9',
    shortName: 'ASTRA',
    weaponClass: 'pistol',
    rarity: 'common',
    bodyDamage: 22,
    headDamage: 44,
    fireRate: 6.5,
    magSize: 15,
    reloadTime: 1.25,
    range: 70,
    falloffStart: 25,
    pellets: 1,
    spreadHip: 0.03,
    spreadAds: 0.012,
    spreadMoveBonus: 0.012,
    recoilPitch: 0.011,
    recoilYaw: 0.004,
    adsFov: 48,
    isScoped: false,
    price: 0,
    color: '#3b424f',
    accent: '#d0d8e4',
    ammoReserveDefault: 60,
  },
  talwar: {
    id: 'talwar',
    name: 'Talwar Blade',
    shortName: 'TALWAR',
    weaponClass: 'melee',
    rarity: 'common',
    bodyDamage: 58,
    headDamage: 92,
    fireRate: 1.85,
    magSize: 0,
    reloadTime: 0,
    range: 3.3,
    falloffStart: 3.3,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    spreadMoveBonus: 0,
    recoilPitch: 0,
    recoilYaw: 0,
    adsFov: 56,
    isScoped: false,
    price: 0,
    color: '#d4dbe4',
    accent: '#ff8c24',
    ammoReserveDefault: 0,
  },
};

export const CHARACTER_PRESETS: Record<CharacterPresetId, CharacterPreset> = {
  vikram: {
    id: 'vikram',
    name: 'Vikram',
    title: 'Strike Vanguard',
    primaryColor: '#d93829',
    secondaryColor: '#1e2633',
    accentColor: '#ffb32b',
    skinTone: '#c68d62',
    hairColor: '#1c1816',
    visorColor: '#ff7b24',
  },
  meera: {
    id: 'meera',
    name: 'Meera',
    title: 'Storm Scout',
    primaryColor: '#0e8f8a',
    secondaryColor: '#1a2330',
    accentColor: '#56f2d8',
    skinTone: '#c9916a',
    hairColor: '#171414',
    visorColor: '#3ef0ff',
  },
  arjun: {
    id: 'arjun',
    name: 'Arjun',
    title: 'Solar Bastion',
    primaryColor: '#e87a1a',
    secondaryColor: '#252836',
    accentColor: '#ffe066',
    skinTone: '#b87d54',
    hairColor: '#1f1915',
    visorColor: '#ffcf3e',
  },
  diya: {
    id: 'diya',
    name: 'Diya',
    title: 'Phantom Runner',
    primaryColor: '#365fd9',
    secondaryColor: '#1a2030',
    accentColor: '#ff66b2',
    skinTone: '#d19b74',
    hairColor: '#1d1620',
    visorColor: '#7eb6ff',
  },
};

export const PRESET_LIST: CharacterPreset[] = Object.values(CHARACTER_PRESETS);

export const BOT_NAMES = [
  'Kabir_OP',
  'Rohan99',
  'Ananya_FF',
  'AaravPro',
  'SuryaKing',
  'DevStriker',
  'NishaX',
  'Karan_IN',
  'RiyaSniper',
  'Vihaan_07',
  'TanviAce',
  'Siddharth',
  'IshaanGG',
  'PriyaShot',
  'RajatBR',
  'NehaPulse',
  'AryanBlaze',
  'KritiDash',
  'HarshLoot',
  'PoojaAim',
  'NikhilX',
  'SnehaFury',
  'YashElite',
  'ZoyaStrike',
  'Vivaan_IN',
  'MeghnaPro',
  'Kartik77',
  'AishaFire',
];

export const CLASH_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'buy_kala',
    label: 'Kala SMG',
    kind: 'weapon',
    weaponId: 'kala_smg',
    price: 1000,
    desc: 'Fast close-mid SMG',
  },
  {
    id: 'buy_rudra',
    label: 'Rudra SG',
    kind: 'weapon',
    weaponId: 'rudra_sg',
    price: 1200,
    desc: '8-pellet room clearer',
  },
  {
    id: 'buy_tejas',
    label: 'Tejas Vector',
    kind: 'weapon',
    weaponId: 'tejas_vec',
    price: 1300,
    desc: 'Hyper-fire SMG',
  },
  {
    id: 'buy_vajra',
    label: 'Vajra AR',
    kind: 'weapon',
    weaponId: 'vajra_ar',
    price: 1400,
    desc: 'Balanced tactical AR',
  },
  {
    id: 'buy_agni',
    label: 'Agni AK',
    kind: 'weapon',
    weaponId: 'agni_ak',
    price: 1700,
    desc: 'High-impact heavy AR',
  },
  {
    id: 'buy_garuda',
    label: 'Garuda SR',
    kind: 'weapon',
    weaponId: 'garuda_sr',
    price: 2400,
    desc: 'One-shot headshot sniper',
  },
  {
    id: 'buy_armor2',
    label: 'Vest Lv.2',
    kind: 'armor',
    tier: 2,
    price: 600,
    desc: '38% body reduction',
  },
  {
    id: 'buy_armor3',
    label: 'Vest Lv.3',
    kind: 'armor',
    tier: 3,
    price: 1000,
    desc: '50% body reduction',
  },
  {
    id: 'buy_helmet2',
    label: 'Helmet Lv.2',
    kind: 'helmet',
    tier: 2,
    price: 450,
    desc: '40% head reduction',
  },
  {
    id: 'buy_kavach',
    label: 'Kavach ×2',
    kind: 'kavach',
    amount: 2,
    price: 400,
    desc: 'Deployable energy cover',
  },
  {
    id: 'buy_medkit',
    label: 'Medkit ×2',
    kind: 'medkit',
    amount: 2,
    price: 300,
    desc: 'Restore +75 HP each',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  controlMode: 'auto',
  quality: 'auto',
  lookSensitivity: 1.0,
  adsSensitivity: 0.65,
  aimAssist: true,
  autoPickup: true,
  leftFireButton: true,
  masterVolume: 0.7,
  muted: false,
  serverUrl: '',
};

export function createWeaponSlot(weaponId: WeaponId) {
  const def = WEAPONS[weaponId];
  return {
    weaponId,
    ammoInMag: def.magSize,
    ammoReserve: def.ammoReserveDefault,
  };
}

export function computeWeaponDamage(
  weapon: WeaponDef,
  distance: number,
  headshot: boolean
): number {
  const base = headshot ? weapon.headDamage : weapon.bodyDamage;
  if (distance <= weapon.falloffStart || weapon.range <= weapon.falloffStart) {
    return base;
  }
  const t = Math.min(1, (distance - weapon.falloffStart) / (weapon.range - weapon.falloffStart));
  const minScale = weapon.weaponClass === 'shotgun' ? 0.25 : 0.62;
  return base * (1 - t * (1 - minScale));
}

export function applyProtection(
  rawDamage: number,
  headshot: boolean,
  armor: number,
  armorLevel: 0 | 1 | 2 | 3,
  helmet: number,
  helmetLevel: 0 | 1 | 2 | 3
): { hpLoss: number; newArmor: number; newHelmet: number } {
  if (headshot) {
    const red = HELMET_STATS[helmetLevel].reduction;
    if (helmet > 0 && red > 0) {
      const absorbed = Math.min(helmet, rawDamage * red);
      const hpLoss = Math.max(1, rawDamage - absorbed * 0.92);
      return {
        hpLoss,
        newArmor: armor,
        newHelmet: Math.max(0, helmet - absorbed * 1.15),
      };
    }
    return { hpLoss: rawDamage, newArmor: armor, newHelmet: helmet };
  }

  const red = ARMOR_STATS[armorLevel].reduction;
  if (armor > 0 && red > 0) {
    const absorbed = Math.min(armor, rawDamage * red);
    const hpLoss = Math.max(1, rawDamage - absorbed * 0.92);
    return {
      hpLoss,
      newArmor: Math.max(0, armor - absorbed * 1.1),
      newHelmet: helmet,
    };
  }
  return { hpLoss: rawDamage, newArmor: armor, newHelmet: helmet };
}
