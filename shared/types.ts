export type GameMode = 'br' | 'clash';

export type MatchPhase =
  | 'lobby'
  | 'drop'
  | 'playing'
  | 'buy'
  | 'round_end'
  | 'ended';

export type TeamId = 'solo' | 'agni' | 'vayu';

export type WeaponId =
  | 'vajra_ar'
  | 'agni_ak'
  | 'kala_smg'
  | 'tejas_vec'
  | 'rudra_sg'
  | 'garuda_sr'
  | 'astra_p9'
  | 'talwar';

export type WeaponClass = 'ar' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'melee';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type CharacterPresetId = 'vikram' | 'meera' | 'arjun' | 'diya';

export type QualityPreset = 'auto' | 'turbo' | 'low' | 'medium' | 'high';

export type ControlMode = 'auto' | 'pc' | 'mobile';

export type PoseState =
  | 'aircraft'
  | 'parachute'
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'heal'
  | 'dead';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  weaponClass: WeaponClass;
  rarity: Rarity;
  bodyDamage: number;
  headDamage: number;
  fireRate: number; // shots per second
  magSize: number; // 0 for infinite melee
  reloadTime: number; // seconds
  range: number;
  falloffStart: number;
  pellets: number;
  spreadHip: number; // radians
  spreadAds: number; // radians
  spreadMoveBonus: number;
  recoilPitch: number; // radians per shot
  recoilYaw: number;
  adsFov: number;
  isScoped: boolean;
  price: number;
  color: string;
  accent: string;
  ammoReserveDefault: number;
}

export interface CharacterPreset {
  id: CharacterPresetId;
  name: string;
  title: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  skinTone: string;
  hairColor: string;
  visorColor: string;
}

export interface WeaponSlotState {
  weaponId: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
}

export interface CombatantState {
  id: string;
  name: string;
  preset: CharacterPresetId;
  team: TeamId;
  isBot: boolean;
  isLocal?: boolean;
  alive: boolean;
  pose: PoseState;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  armorLevel: 0 | 1 | 2 | 3;
  helmet: number;
  maxHelmet: number;
  helmetLevel: 0 | 1 | 2 | 3;
  medkits: number;
  kavachWalls: number;
  cash: number;
  kills: number;
  damage: number;
  headshots: number;
  activeSlot: 0 | 1 | 2;
  slots: [WeaponSlotState | null, WeaponSlotState | null, WeaponSlotState];
  reloading: boolean;
  reloadProgress: number;
  healing: boolean;
  healProgress: number;
  hitFlash: number;
  chuteOpen: boolean;
  parachuteAltitude: number;
  grounded: boolean;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  lastShotAt: number;
  lastAttackerId?: string;
}

export type LootKind = 'weapon' | 'armor' | 'helmet' | 'medkit' | 'kavach' | 'ammo';

export interface LootItemState {
  id: string;
  kind: LootKind;
  weaponId?: WeaponId;
  tier?: 1 | 2 | 3;
  amount: number;
  rarity: Rarity;
  pos: Vec3;
  picked: boolean;
}

export interface KavachWallState {
  id: string;
  ownerId: string;
  team: TeamId;
  pos: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  createdAt: number;
  deployProgress: number;
}

export interface ZoneState {
  phase: number;
  currentCenter: { x: number; z: number };
  currentRadius: number;
  targetCenter: { x: number; z: number };
  targetRadius: number;
  shrinking: boolean;
  timer: number;
  dps: number;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  headshot: boolean;
  isZone?: boolean;
  timestamp: number;
}

export interface RoundState {
  roundNumber: number;
  targetWins: number;
  agniWins: number;
  vayuWins: number;
  phaseTimer: number;
  lossStreakAgni: number;
  lossStreakVayu: number;
  lastWinner: TeamId | null;
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind:
    | 'building'
    | 'wall'
    | 'roof'
    | 'floor'
    | 'container'
    | 'crate'
    | 'fort'
    | 'arch'
    | 'pillar'
    | 'barricade'
    | 'ramp';
  color: string;
  accent?: string;
  texture?: 'sandstone' | 'terracotta' | 'concrete' | 'wood' | 'container' | 'metal' | 'road' | 'bazaar';
  blockBullets?: boolean;
  walkable?: boolean;
  /** Optional ramp slope axis; when set, surface height interpolates smoothly. */
  rampAxis?: 'x+' | 'x-' | 'z+' | 'z-';
  rampLowY?: number;
  rampHighY?: number;
}

export interface PoiDefinition {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  tier: 'mid' | 'high';
  padHeight: number;
}

export interface PropSpawn {
  kind: 'palm' | 'banyan' | 'bush' | 'rock' | 'lamp' | 'banner' | 'crate_deco';
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  color?: string;
}

export interface MapDefinition {
  id: GameMode;
  name: string;
  boundsHalf: number;
  pois: PoiDefinition[];
  colliders: BoxCollider[];
  lootSpawns: Vec3[];
  props: PropSpawn[];
  roads: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }>;
  teamSpawns?: {
    agni: Vec3[];
    vayu: Vec3[];
  };
}

export interface ShopItem {
  id: string;
  label: string;
  kind: 'weapon' | 'armor' | 'helmet' | 'medkit' | 'kavach';
  weaponId?: WeaponId;
  tier?: 1 | 2 | 3;
  amount?: number;
  price: number;
  desc: string;
}

export interface PlayerProfile {
  callsign: string;
  selectedPreset: CharacterPresetId;
  selectedMode: GameMode;
  level: number;
  xp: number;
  coins: number;
  matches: number;
  wins: number;
  kills: number;
  headshots: number;
  settings: GameSettings;
}

export interface GameSettings {
  controlMode: ControlMode;
  quality: QualityPreset;
  lookSensitivity: number;
  adsSensitivity: number;
  aimAssist: boolean;
  autoPickup: boolean;
  leftFireButton: boolean;
  masterVolume: number;
  muted: boolean;
  serverUrl: string;
}

export interface MatchSummary {
  won: boolean;
  mode: GameMode;
  rank: number;
  totalCombatants: number;
  kills: number;
  damage: number;
  headshots: number;
  survivalTime: number;
  xpEarned: number;
  coinsEarned: number;
}

// Network Protocol
export type ClientMessage =
  | { type: 'hello'; name: string; preset: CharacterPresetId }
  | { type: 'create_room'; mode: GameMode }
  | { type: 'join_room'; code: string }
  | { type: 'quick_match'; mode: GameMode }
  | { type: 'leave_room' }
  | { type: 'start_match' }
  | {
      type: 'player_state';
      pos: Vec3;
      yaw: number;
      pitch: number;
      pose: PoseState;
      activeSlot: 0 | 1 | 2;
      weaponId: WeaponId;
      hp: number;
      armor: number;
      helmet: number;
      crouching: boolean;
      sprinting: boolean;
      ads: boolean;
      chuteOpen: boolean;
    }
  | { type: 'fire'; origin: Vec3; dir: Vec3; weaponId: WeaponId }
  | { type: 'damage'; targetId: string; amount: number; headshot: boolean; weaponId: WeaponId }
  | { type: 'deploy_wall'; wall: KavachWallState }
  | { type: 'damage_wall'; wallId: string; amount: number }
  | { type: 'pickup_loot'; lootId: string }
  | { type: 'chat'; text: string }
  | { type: 'ping'; t: number };

export interface NetPlayerInfo {
  id: string;
  name: string;
  preset: CharacterPresetId;
  team: TeamId;
  isHost: boolean;
  pos: Vec3;
  yaw: number;
  pitch: number;
  pose: PoseState;
  weaponId: WeaponId;
  hp: number;
  alive: boolean;
  armor: number;
  helmet: number;
  kills: number;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  chuteOpen: boolean;
}

export type ServerMessage =
  | { type: 'welcome'; id: string }
  | {
      type: 'room_state';
      code: string;
      mode: GameMode;
      hostId: string;
      phase: MatchPhase;
      countdown: number;
      players: NetPlayerInfo[];
      botCount: number;
    }
  | { type: 'room_error'; message: string }
  | {
      type: 'match_start';
      seed: number;
      mode: GameMode;
      flightStart: Vec3;
      flightEnd: Vec3;
      players: NetPlayerInfo[];
    }
  | {
      type: 'snapshot';
      t: number;
      players: NetPlayerInfo[];
      zone?: ZoneState;
    }
  | { type: 'remote_fire'; shooterId: string; origin: Vec3; dir: Vec3; weaponId: WeaponId }
  | { type: 'remote_damage'; attackerId: string; targetId: string; amount: number; headshot: boolean; weaponId: WeaponId }
  | { type: 'remote_wall'; wall: KavachWallState }
  | { type: 'remote_wall_damage'; wallId: string; hp: number }
  | { type: 'remote_loot_picked'; lootId: string; byId: string }
  | { type: 'kill_event'; entry: KillFeedEntry }
  | { type: 'pong'; t: number };
