import * as THREE from 'three';
import { raycastCombatants, raycastWorld, resolveCharacterMovement } from '@shared/collision';
import {
  AIRCRAFT_ALTITUDE,
  AIRCRAFT_SPEED,
  ARMOR_STATS,
  BOT_NAMES,
  BR_TOTAL_COMBATANTS,
  BR_ZONE_PHASES,
  CHUTE_AUTO_OPEN_HEIGHT,
  CHUTE_FALL_SPEED,
  CHUTE_GLIDE_SPEED,
  CLASH_BUY_DURATION,
  CLASH_ROUND_DURATION,
  CLASH_SHOP_ITEMS,
  CLASH_TARGET_WINS,
  CLASH_TEAM_SIZE,
  FREEFALL_SPEED,
  GRAVITY,
  HELMET_STATS,
  JUMP_VELOCITY,
  KAVACH_DEPLOY_DIST,
  KAVACH_MAX_CARRY,
  KAVACH_MAX_HP,
  MEDKIT_HEAL_AMOUNT,
  MEDKIT_MAX_CARRY,
  MEDKIT_USE_TIME,
  MOVE_SPEED_ADS,
  MOVE_SPEED_CROUCH,
  MOVE_SPEED_HEAL,
  MOVE_SPEED_SPRINT,
  MOVE_SPEED_WALK,
  PLAYER_EYE_CROUCH,
  PLAYER_EYE_STAND,
  PLAYER_HEIGHT_CROUCH,
  PLAYER_HEIGHT_STAND,
  PLAYER_RADIUS,
  PRESET_LIST,
  RARITY_COLORS,
  WEAPONS,
  applyProtection,
  computeWeaponDamage,
  createWeaponSlot,
} from '@shared/constants';
import { getMapDefinition } from '@shared/maps';
import { getTerrainHeight } from '@shared/terrain';
import type {
  CharacterPresetId,
  CombatantState,
  GameMode,
  GameSettings,
  KavachWallState,
  KillFeedEntry,
  LootItemState,
  MapDefinition,
  MatchPhase,
  MatchSummary,
  NetPlayerInfo,
  PlayerProfile,
  QualityPreset,
  RoundState,
  TeamId,
  Vec3,
  WeaponId,
  ZoneState,
} from '@shared/types';
import { AudioEngine } from '@/audio/AudioEngine';
import { InputManager } from '@/controls/InputManager';
import { TpsCamera, getForwardVector, getRightVector } from '@/controls/TpsCamera';
import { CharacterRig } from '@/entities/CharacterRig';
import { NetworkClient } from '@/net/NetworkClient';
import { BotBrain, createBotBrain, equipBotForClashRound, tickBotAI } from '@/systems/BotAI';
import { WorldBuilder } from '@/world/WorldBuilder';
import { EffectsManager } from './EffectsManager';
import { applyMatchSummary, loadProfile, saveProfile, updateSettings } from './ProfileStore';

export interface FloatingDamage {
  id: number;
  x: number; // screen %
  y: number;
  amount: number;
  headshot: boolean;
  life: number;
}

export interface GunfireBlip {
  x: number;
  z: number;
  life: number;
}

export interface RoomUiState {
  connected: boolean;
  status: string;
  code: string;
  mode: GameMode;
  isHost: boolean;
  players: NetPlayerInfo[];
  botCount: number;
  countdown: number;
  latencyMs: number;
}

export interface HudSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  paused: boolean;
  mapOpen: boolean;
  buyOpen: boolean;
  spectating: boolean;
  spectateName: string;
  profile: PlayerProfile;
  isMobileUi: boolean;
  local: CombatantState | null;
  aliveCount: number;
  totalCombatants: number;
  agniAlive: number;
  vayuAlive: number;
  zone: ZoneState;
  round: RoundState | null;
  killFeed: KillFeedEntry[];
  crosshairSpread: number;
  hitMarkerTimer: number;
  hitMarkerHeadshot: boolean;
  damageFlash: number;
  damageAngle: number | null;
  inZoneDanger: boolean;
  isScoped: boolean;
  nearbyLoot: LootItemState | null;
  floatingDamages: FloatingDamage[];
  gunfireBlips: GunfireBlip[];
  allCombatants: CombatantState[];
  map: MapDefinition;
  summary: MatchSummary | null;
  room: RoomUiState;
  matchTimer: number;
  fps: number;
  bannerText: string | null;
}

export type HudCallback = (snap: HudSnapshot) => void;

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tpsCamera: TpsCamera;
  private world: WorldBuilder;
  private effects: EffectsManager;
  public readonly audio = new AudioEngine();
  public readonly input: InputManager;
  public readonly net = new NetworkClient();

  public profile: PlayerProfile;
  private mode: GameMode;
  private phase: MatchPhase = 'lobby';
  private paused = false;
  private mapOpen = false;
  private buyOpen = false;

  private map: MapDefinition;
  private combatants: CombatantState[] = [];
  private rigs = new Map<string, CharacterRig>();
  private botBrains = new Map<string, BotBrain>();
  private remoteTargets = new Map<string, { pos: Vec3; yaw: number; pitch: number; state: NetPlayerInfo }>();
  private localId = 'local_player';
  private spectateId: string | null = null;

  private loot: LootItemState[] = [];
  private walls: KavachWallState[] = [];
  private killFeed: KillFeedEntry[] = [];
  private gunfireBlips: GunfireBlip[] = [];
  private floatingDamages: FloatingDamage[] = [];
  private floatingDamageSeq = 1;

  private zone: ZoneState = {
    phase: 0,
    currentCenter: { x: 0, z: 0 },
    currentRadius: 210,
    targetCenter: { x: 0, z: 0 },
    targetRadius: 135,
    shrinking: false,
    timer: 22,
    dps: 2,
  };
  private zoneStartCenter = { x: 0, z: 0 };
  private zoneStartRadius = 210;

  private aircraftStart: Vec3 = { x: -180, y: AIRCRAFT_ALTITUDE, z: 120 };
  private aircraftEnd: Vec3 = { x: 180, y: AIRCRAFT_ALTITUDE, z: -120 };
  private aircraftPos: Vec3 | null = null;
  private aircraftYaw = 0;
  private aircraftProgress = 0;

  private round: RoundState | null = null;
  private summary: MatchSummary | null = null;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  private lobbyRig: CharacterRig;
  private elapsed = 0;
  private matchElapsed = 0;
  private survivalTime = 0;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private footstepAccum = 0;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private damageFlash = 0;
  private damageAngle: number | null = null;
  private crosshairSpread = 12;

  private fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private autoQualityLevel: 'turbo' | 'low' | 'medium' | 'high' = 'turbo';

  private isOnlineMatch = false;
  private roomState: RoomUiState = {
    connected: false,
    status: 'Offline (AI Bots Ready)',
    code: '',
    mode: 'br',
    isHost: false,
    players: [],
    botCount: 0,
    countdown: 0,
    latencyMs: 0,
  };

  private rafId = 0;
  private onHudUpdate: HudCallback;
  private nextIdCounter = 1;
  private tempVec = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, onHudUpdate: HudCallback) {
    this.onHudUpdate = onHudUpdate;
    this.profile = loadProfile();
    this.mode = this.profile.selectedMode;
    this.audio.setVolume(this.profile.settings.masterVolume, this.profile.settings.muted);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Bake static world shadows ONCE per map load (huge FPS win on PC & mobile!)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 700);
    this.tpsCamera = new TpsCamera(this.camera);
    this.world = new WorldBuilder(this.scene);
    this.effects = new EffectsManager(this.scene);

    this.input = new InputManager(canvas, () => {
      if (this.phase === 'playing' || this.phase === 'drop' || this.phase === 'buy') {
        if (this.mapOpen) {
          this.mapOpen = false;
          return;
        }
        if (this.buyOpen && this.phase === 'playing') {
          this.buyOpen = false;
          return;
        }
        this.togglePause();
      }
    });
    this.input.setControlMode(this.profile.settings.controlMode);

    this.lobbyRig = new CharacterRig(this.profile.selectedPreset);
    this.lobbyRig.setWeapon('vajra_ar');
    this.scene.add(this.lobbyRig.root);

    this.map = getMapDefinition(this.mode);
    this.world.buildMap(this.map, this.mode);
    this.applyQualityPreset(this.profile.settings.quality);

    this.bindNetworkListeners();
    this.setupResize();
    this.enterLobby();

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.net.disconnect();
    this.renderer.dispose();
  }

  private setupResize() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.input.recomputeMobileMode();
      this.applyQualityPreset(this.profile.settings.quality);
    });
  }

  public applyQualityPreset(preset: QualityPreset) {
    const resolved =
      preset === 'auto'
        ? this.input.isMobileUiActive
          ? 'turbo'
          : this.autoQualityLevel
        : preset;

    const dprCap = resolved === 'high' ? 1.5 : resolved === 'medium' ? 1.25 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    if (resolved === 'high') {
      this.world.setShadowsEnabled(true, 1024);
      this.renderer.shadowMap.needsUpdate = true;
    } else if (resolved === 'medium') {
      this.world.setShadowsEnabled(true, 512);
      this.renderer.shadowMap.needsUpdate = true;
    } else {
      // 'turbo' & 'low' disable shadow map pass for maximum 120 FPS headroom (blob shadows stay crisp!)
      this.world.setShadowsEnabled(false, 512);
    }
  }

  public setProfileCallsign(name: string) {
    const clean = name.trim().slice(0, 16) || 'AGNI_HERO';
    this.profile.callsign = clean;
    saveProfile(this.profile);
    this.emitHud();
  }

  public setSelectedPreset(preset: CharacterPresetId) {
    this.profile.selectedPreset = preset;
    this.lobbyRig.setPreset(preset);
    saveProfile(this.profile);
    this.audio.playUiClick();
    this.emitHud();
  }

  public setSelectedMode(mode: GameMode) {
    if (this.mode === mode && this.phase === 'lobby') return;
    this.mode = mode;
    this.profile.selectedMode = mode;
    saveProfile(this.profile);
    this.audio.playUiClick();
    if (this.phase === 'lobby') {
      this.map = getMapDefinition(mode);
      this.world.buildMap(this.map, mode);
      this.positionLobbyRig();
    }
    this.emitHud();
  }

  public patchSettings(patch: Partial<GameSettings>) {
    this.profile = updateSettings(this.profile, patch);
    this.audio.setVolume(this.profile.settings.masterVolume, this.profile.settings.muted);
    this.input.setControlMode(this.profile.settings.controlMode);
    this.applyQualityPreset(this.profile.settings.quality);
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'lobby' || this.phase === 'ended') return;
    this.paused = !this.paused;
    if (this.paused) {
      this.input.releasePointerLock();
      this.input.resetHeld();
    } else {
      this.input.requestPointerLock();
    }
    this.emitHud();
  }

  public resumeGame() {
    this.paused = false;
    this.mapOpen = false;
    this.input.requestPointerLock();
    this.emitHud();
  }

  public toggleMap() {
    this.mapOpen = !this.mapOpen;
    this.emitHud();
  }

  public toggleBuyMenu() {
    if (this.mode !== 'clash') return;
    this.buyOpen = !this.buyOpen;
    if (this.buyOpen) {
      this.input.releasePointerLock();
    } else if (this.phase === 'playing') {
      this.input.requestPointerLock();
    }
    this.emitHud();
  }

  public enterLobby() {
    this.phase = 'lobby';
    this.paused = false;
    this.mapOpen = false;
    this.buyOpen = false;
    this.summary = null;
    this.spectateId = null;
    this.isOnlineMatch = false;
    this.input.releasePointerLock();
    this.input.resetHeld();
    this.clearEntities();
    this.map = getMapDefinition(this.mode);
    this.world.buildMap(this.map, this.mode);
    this.renderer.shadowMap.needsUpdate = true;
    this.positionLobbyRig();
    this.emitHud();
  }

  private positionLobbyRig() {
    this.lobbyRig.root.visible = true;
    this.lobbyRig.setPreset(this.profile.selectedPreset);
    if (this.mode === 'br') {
      // Clear open sunlit spot between pavilion pillars (z=4) and south parapet (z=12.2)
      this.lobbyRig.root.position.set(0, 8.8, 6.2);
    } else {
      this.lobbyRig.root.position.set(0, 0.0, 18.0);
    }
    this.lobbyRig.root.rotation.y = 0.08;
  }

  public syncHud() {
    this.emitHud();
  }

  // Multiplayer room helpers
  public async connectOnline(): Promise<boolean> {
    this.roomState.status = 'Connecting...';
    this.emitHud();
    const ok = await this.net.connect(this.profile.settings.serverUrl);
    this.roomState.connected = ok;
    this.roomState.status = ok ? 'Connected to Relay' : 'Server offline — playing with AI bots';
    if (ok) {
      this.net.send({ type: 'hello', name: this.profile.callsign, preset: this.profile.selectedPreset });
    }
    this.emitHud();
    return ok;
  }

  public async createOnlineRoom() {
    const ok = await this.connectOnline();
    if (!ok) return;
    this.net.send({ type: 'create_room', mode: this.mode });
  }

  public async joinOnlineRoom(code: string) {
    const ok = await this.connectOnline();
    if (!ok) return;
    this.net.send({ type: 'join_room', code: code.trim().toUpperCase() });
  }

  public async quickMatchOnline() {
    const ok = await this.connectOnline();
    if (!ok) return;
    this.net.send({ type: 'quick_match', mode: this.mode });
  }

  public startOnlineRoomMatch() {
    this.net.send({ type: 'start_match' });
  }

  public leaveOnlineRoom() {
    this.net.send({ type: 'leave_room' });
    this.roomState.code = '';
    this.roomState.players = [];
    this.emitHud();
  }

  private bindNetworkListeners() {
    this.net.onMessage((msg) => {
      if (msg.type === 'welcome') {
        this.localId = msg.id;
      } else if (msg.type === 'room_state') {
        this.roomState.code = msg.code;
        this.roomState.mode = msg.mode;
        this.roomState.isHost = msg.hostId === this.localId;
        this.roomState.players = msg.players;
        this.roomState.botCount = msg.botCount;
        this.roomState.countdown = msg.countdown;
        this.roomState.status = `Room ${msg.code} (${msg.players.length} human + ${msg.botCount} bots)`;
        this.emitHud();
      } else if (msg.type === 'room_error') {
        this.roomState.status = msg.message;
        this.emitHud();
      } else if (msg.type === 'match_start') {
        this.isOnlineMatch = true;
        this.mode = msg.mode;
        this.startMatchInternal(msg.players, msg.flightStart, msg.flightEnd);
      } else if (msg.type === 'snapshot') {
        this.roomState.latencyMs = this.net.latencyMs;
        for (const np of msg.players) {
          if (np.id === this.localId) continue;
          this.remoteTargets.set(np.id, { pos: np.pos, yaw: np.yaw, pitch: np.pitch, state: np });
          const existing = this.combatants.find((c) => c.id === np.id);
          if (existing) {
            existing.hp = np.hp;
            existing.alive = np.alive;
            existing.armor = np.armor;
            existing.helmet = np.helmet;
            existing.kills = np.kills;
            existing.pose = np.pose;
            existing.crouching = np.crouching;
            existing.sprinting = np.sprinting;
            existing.ads = np.ads;
            existing.chuteOpen = np.chuteOpen;
          }
        }
      } else if (msg.type === 'remote_fire') {
        if (msg.shooterId !== this.localId) {
          const end = {
            x: msg.origin.x + msg.dir.x * 55,
            y: msg.origin.y + msg.dir.y * 55,
            z: msg.origin.z + msg.dir.z * 55,
          };
          this.effects.spawnTracer(msg.origin, end);
          const local = this.getLocal();
          if (local) {
            const dist = Math.hypot(local.pos.x - msg.origin.x, local.pos.z - msg.origin.z);
            this.audio.playGunshot(WEAPONS[msg.weaponId].weaponClass, dist);
          }
          this.gunfireBlips.push({ x: msg.origin.x, z: msg.origin.z, life: 1.4 });
        }
      } else if (msg.type === 'remote_damage') {
        if (msg.targetId === this.localId) {
          const attacker = this.combatants.find((c) => c.id === msg.attackerId);
          this.applyDamageToCombatant(
            this.getLocal()!,
            msg.amount,
            msg.headshot,
            msg.weaponId,
            attacker ?? null,
            false
          );
        }
      } else if (msg.type === 'remote_wall') {
        if (!this.walls.some((w) => w.id === msg.wall.id)) {
          this.walls.push(msg.wall);
          this.audio.playKavachDeploy();
        }
      } else if (msg.type === 'remote_wall_damage') {
        const w = this.walls.find((x) => x.id === msg.wallId);
        if (w) {
          w.hp = msg.hp;
          if (w.hp <= 0) {
            this.effects.spawnKavachShatter(w.pos);
            this.audio.playKavachShatter();
          }
        }
      } else if (msg.type === 'remote_loot_picked') {
        const l = this.loot.find((x) => x.id === msg.lootId);
        if (l) l.picked = true;
      } else if (msg.type === 'kill_event') {
        this.pushKillFeed(msg.entry);
      }
    });
  }

  public startLocalMatch(mode?: GameMode) {
    this.audio.unlock();
    this.audio.playUiClick();
    if (mode) this.mode = mode;
    this.isOnlineMatch = false;
    this.localId = 'local_player';

    const angle = Math.random() * Math.PI * 2;
    const fStart: Vec3 = {
      x: Math.cos(angle) * -190,
      y: AIRCRAFT_ALTITUDE,
      z: Math.sin(angle) * -190,
    };
    const fEnd: Vec3 = {
      x: Math.cos(angle) * 190,
      y: AIRCRAFT_ALTITUDE,
      z: Math.sin(angle) * 190,
    };
    this.startMatchInternal([], fStart, fEnd);
  }

  private startMatchInternal(remotePlayers: NetPlayerInfo[], flightStart: Vec3, flightEnd: Vec3) {
    this.clearEntities();
    this.lobbyRig.root.visible = false;
    this.paused = false;
    this.mapOpen = false;
    this.buyOpen = false;
    this.summary = null;
    this.spectateId = null;
    this.matchElapsed = 0;
    this.survivalTime = 0;
    this.killFeed = [];
    this.floatingDamages = [];
    this.gunfireBlips = [];

    this.map = getMapDefinition(this.mode);
    this.world.buildMap(this.map, this.mode);
    this.renderer.shadowMap.needsUpdate = true;
    // Pre-compile WebGL shaders so first shot / wall / sighting never stutters
    this.renderer.compile(this.scene, this.camera);

    this.aircraftStart = flightStart;
    this.aircraftEnd = flightEnd;
    this.aircraftYaw = Math.atan2(flightEnd.x - flightStart.x, flightEnd.z - flightStart.z);
    this.aircraftProgress = 0;

    if (this.mode === 'br') {
      this.spawnBrCombatants(remotePlayers);
      this.spawnBrLoot();
      this.initBrZone();
      this.phase = 'drop';
      this.aircraftPos = { ...this.aircraftStart };
      this.showBanner('DEPLOY! EJECT WHEN READY', 3.0);
    } else {
      this.spawnClashCombatants(remotePlayers);
      this.initClashRound(1);
    }

    if (!this.input.isMobileUiActive && this.phase !== 'buy') {
      this.input.requestPointerLock();
    }
    this.emitHud();
  }

  private clearEntities() {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.root);
    }
    this.rigs.clear();
    this.combatants = [];
    this.botBrains.clear();
    this.remoteTargets.clear();
    this.loot = [];
    this.walls = [];
    this.round = null;
    this.effects.clear();
    this.aircraftPos = null;
  }

  private createCombatant(
    id: string,
    name: string,
    preset: CharacterPresetId,
    team: TeamId,
    isBot: boolean,
    pos: Vec3,
    isLocal: boolean
  ): CombatantState {
    const c: CombatantState = {
      id,
      name,
      preset,
      team,
      isBot,
      isLocal,
      alive: true,
      pose: this.mode === 'br' ? 'aircraft' : 'idle',
      pos: { ...pos },
      vel: { x: 0, y: 0, z: 0 },
      yaw: team === 'agni' ? Math.PI : 0,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      armor: 0,
      maxArmor: 0,
      armorLevel: 0,
      helmet: 0,
      maxHelmet: 0,
      helmetLevel: 0,
      medkits: this.mode === 'br' ? 1 : 1,
      kavachWalls: this.mode === 'br' ? 2 : 1,
      cash: 800,
      kills: 0,
      damage: 0,
      headshots: 0,
      activeSlot: this.mode === 'br' ? 1 : 1,
      slots: [
        null,
        createWeaponSlot('astra_p9'),
        createWeaponSlot('talwar'),
      ],
      reloading: false,
      reloadProgress: 0,
      healing: false,
      healProgress: 0,
      hitFlash: 0,
      chuteOpen: false,
      parachuteAltitude: AIRCRAFT_ALTITUDE,
      grounded: this.mode === 'clash',
      crouching: false,
      sprinting: false,
      ads: false,
      lastShotAt: 0,
    };

    const rig = new CharacterRig(preset);
    this.rigs.set(id, rig);
    this.scene.add(rig.root);
    this.combatants.push(c);
    if (isBot) {
      this.botBrains.set(id, createBotBrain(id, Math.floor(Math.random() * 100)));
    }
    return c;
  }

  private spawnBrCombatants(remotePlayers: NetPlayerInfo[]) {
    this.createCombatant(
      this.localId,
      this.profile.callsign,
      this.profile.selectedPreset,
      'solo',
      false,
      this.aircraftStart,
      true
    );

    let count = 1;
    for (const np of remotePlayers) {
      if (np.id === this.localId) continue;
      this.createCombatant(np.id, np.name, np.preset, 'solo', false, this.aircraftStart, false);
      count++;
    }

    const total = this.isOnlineMatch ? Math.min(BR_TOTAL_COMBATANTS, Math.max(count + 8, 16)) : BR_TOTAL_COMBATANTS;
    for (let i = count; i < total; i++) {
      const preset = PRESET_LIST[i % PRESET_LIST.length].id;
      const name = BOT_NAMES[i % BOT_NAMES.length];
      const bot = this.createCombatant(`bot_${i}`, name, preset, 'solo', true, this.aircraftStart, false);
      // Bots start with a fair basic weapon option after landing
      bot.slots[0] = null;
      bot.kavachWalls = 2;
    }
  }

  private spawnClashCombatants(remotePlayers: NetPlayerInfo[]) {
    const agniSpawns = this.map.teamSpawns!.agni;
    const vayuSpawns = this.map.teamSpawns!.vayu;

    this.createCombatant(
      this.localId,
      this.profile.callsign,
      this.profile.selectedPreset,
      'agni',
      false,
      agniSpawns[0],
      true
    );

    let agniCount = 1;
    let vayuCount = 0;

    for (const np of remotePlayers) {
      if (np.id === this.localId) continue;
      const team: TeamId = agniCount <= vayuCount ? 'agni' : 'vayu';
      const spawn = team === 'agni' ? agniSpawns[agniCount % 4] : vayuSpawns[vayuCount % 4];
      this.createCombatant(np.id, np.name, np.preset, team, false, spawn, false);
      if (team === 'agni') agniCount++;
      else vayuCount++;
    }

    while (agniCount < CLASH_TEAM_SIZE) {
      const idx = agniCount;
      this.createCombatant(
        `bot_a_${idx}`,
        BOT_NAMES[idx % BOT_NAMES.length],
        PRESET_LIST[idx % PRESET_LIST.length].id,
        'agni',
        true,
        agniSpawns[idx % 4],
        false
      );
      agniCount++;
    }

    while (vayuCount < CLASH_TEAM_SIZE) {
      const idx = vayuCount;
      this.createCombatant(
        `bot_v_${idx}`,
        BOT_NAMES[(idx + 9) % BOT_NAMES.length],
        PRESET_LIST[(idx + 2) % PRESET_LIST.length].id,
        'vayu',
        true,
        vayuSpawns[idx % 4],
        false
      );
      vayuCount++;
    }

    this.round = {
      roundNumber: 1,
      targetWins: CLASH_TARGET_WINS,
      agniWins: 0,
      vayuWins: 0,
      phaseTimer: CLASH_BUY_DURATION,
      lossStreakAgni: 0,
      lossStreakVayu: 0,
      lastWinner: null,
    };
  }

  private spawnBrLoot() {
    const weaponPool: WeaponId[] = [
      'vajra_ar',
      'vajra_ar',
      'agni_ak',
      'kala_smg',
      'kala_smg',
      'tejas_vec',
      'rudra_sg',
      'rudra_sg',
      'garuda_sr',
    ];

    let seq = 1;
    for (const sp of this.map.lootSpawns) {
      const r = Math.random();
      if (r < 0.45) {
        const wId = weaponPool[Math.floor(Math.random() * weaponPool.length)];
        this.loot.push({
          id: `loot_${seq++}`,
          kind: 'weapon',
          weaponId: wId,
          amount: 1,
          rarity: WEAPONS[wId].rarity,
          pos: { x: sp.x, y: sp.y, z: sp.z },
          picked: false,
        });
      } else if (r < 0.62) {
        this.loot.push({
          id: `loot_${seq++}`,
          kind: 'kavach',
          amount: 2,
          rarity: 'rare',
          pos: { x: sp.x, y: sp.y, z: sp.z },
          picked: false,
        });
      } else if (r < 0.77) {
        this.loot.push({
          id: `loot_${seq++}`,
          kind: 'medkit',
          amount: 1,
          rarity: 'common',
          pos: { x: sp.x, y: sp.y, z: sp.z },
          picked: false,
        });
      } else if (r < 0.9) {
        const tier = (Math.random() < 0.25 ? 3 : Math.random() < 0.65 ? 2 : 1) as 1 | 2 | 3;
        this.loot.push({
          id: `loot_${seq++}`,
          kind: 'armor',
          tier,
          amount: 1,
          rarity: tier === 3 ? 'epic' : tier === 2 ? 'rare' : 'common',
          pos: { x: sp.x, y: sp.y, z: sp.z },
          picked: false,
        });
      } else {
        const tier = (Math.random() < 0.3 ? 3 : 2) as 2 | 3;
        this.loot.push({
          id: `loot_${seq++}`,
          kind: 'helmet',
          tier,
          amount: 1,
          rarity: tier === 3 ? 'epic' : 'rare',
          pos: { x: sp.x, y: sp.y, z: sp.z },
          picked: false,
        });
      }
    }
  }

  private initBrZone() {
    const cx = (Math.random() - 0.5) * 65;
    const cz = (Math.random() - 0.5) * 65;
    const p0 = BR_ZONE_PHASES[0];
    this.zoneStartCenter = { x: 0, z: 0 };
    this.zoneStartRadius = 215;
    this.zone = {
      phase: 0,
      currentCenter: { x: 0, z: 0 },
      currentRadius: 215,
      targetCenter: { x: cx, z: cz },
      targetRadius: p0.radius,
      shrinking: false,
      timer: p0.wait,
      dps: p0.dps,
    };
  }

  private initClashRound(roundNumber: number) {
    if (!this.round) return;
    this.walls = [];
    this.round.roundNumber = roundNumber;
    this.round.phaseTimer = CLASH_BUY_DURATION;
    this.phase = 'buy';
    this.buyOpen = true;
    this.input.releasePointerLock();
    this.input.resetHeld();

    const agniSpawns = this.map.teamSpawns!.agni;
    const vayuSpawns = this.map.teamSpawns!.vayu;
    let ai = 0;
    let vi = 0;

    for (const c of this.combatants) {
      c.alive = true;
      c.hp = 100;
      c.vel = { x: 0, y: 0, z: 0 };
      c.reloading = false;
      c.healing = false;
      c.pose = 'idle';
      c.crouching = false;
      c.sprinting = false;
      c.ads = false;
      c.hitFlash = 0;
      // Top up existing weapons
      for (const s of c.slots) {
        if (s && WEAPONS[s.weaponId].magSize > 0) {
          s.ammoInMag = WEAPONS[s.weaponId].magSize;
          s.ammoReserve = WEAPONS[s.weaponId].ammoReserveDefault;
        }
      }
      if (c.armorLevel > 0) c.armor = ARMOR_STATS[c.armorLevel].max;
      if (c.helmetLevel > 0) c.helmet = HELMET_STATS[c.helmetLevel].max;
      c.kavachWalls = Math.max(c.kavachWalls, 1);

      if (c.team === 'agni') {
        c.pos = { ...agniSpawns[ai % 4] };
        c.yaw = Math.PI;
        ai++;
      } else {
        c.pos = { ...vayuSpawns[vi % 4] };
        c.yaw = 0;
        vi++;
      }

      if (c.isBot) equipBotForClashRound(c);
    }

    this.zone = {
      phase: 0,
      currentCenter: { x: 0, z: 0 },
      currentRadius: 46,
      targetCenter: { x: 0, z: 0 },
      targetRadius: 10,
      shrinking: false,
      timer: 52,
      dps: 12,
    };
    this.zoneStartCenter = { x: 0, z: 0 };
    this.zoneStartRadius = 46;
    this.showBanner(`ROUND ${roundNumber} — BUY PHASE`, 2.2);
    this.emitHud();
  }

  public buyShopItem(itemId: string) {
    const local = this.getLocal();
    if (!local || this.mode !== 'clash' || this.phase !== 'buy') return;
    const item = CLASH_SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || local.cash < item.price) return;

    if (item.kind === 'weapon' && item.weaponId) {
      local.cash -= item.price;
      local.slots[0] = createWeaponSlot(item.weaponId);
      local.activeSlot = 0;
    } else if (item.kind === 'armor' && item.tier) {
      if (local.armorLevel > item.tier) return;
      local.cash -= item.price;
      local.armorLevel = item.tier;
      local.maxArmor = ARMOR_STATS[item.tier].max;
      local.armor = local.maxArmor;
    } else if (item.kind === 'helmet' && item.tier) {
      if (local.helmetLevel > item.tier) return;
      local.cash -= item.price;
      local.helmetLevel = item.tier;
      local.maxHelmet = HELMET_STATS[item.tier].max;
      local.helmet = local.maxHelmet;
    } else if (item.kind === 'kavach') {
      if (local.kavachWalls >= KAVACH_MAX_CARRY) return;
      local.cash -= item.price;
      local.kavachWalls = Math.min(KAVACH_MAX_CARRY, local.kavachWalls + (item.amount ?? 2));
    } else if (item.kind === 'medkit') {
      if (local.medkits >= MEDKIT_MAX_CARRY) return;
      local.cash -= item.price;
      local.medkits = Math.min(MEDKIT_MAX_CARRY, local.medkits + (item.amount ?? 2));
    }
    this.audio.playPickup();
    this.emitHud();
  }

  public ejectFromAircraft() {
    const local = this.getLocal();
    if (!local || local.pose !== 'aircraft' || !this.aircraftPos) return;
    this.ejectCombatant(local);
    this.audio.playUiClick();
  }

  private ejectCombatant(c: CombatantState) {
    if (!this.aircraftPos) return;
    c.pose = 'parachute';
    c.pos = {
      x: this.aircraftPos.x + (Math.random() - 0.5) * 3,
      y: this.aircraftPos.y - 3,
      z: this.aircraftPos.z + (Math.random() - 0.5) * 3,
    };
    c.chuteOpen = false;
    c.grounded = false;
    c.yaw = this.aircraftYaw;
    if (c.isLocal && this.phase === 'drop') {
      this.phase = 'playing';
      this.showBanner('GLIDE TO A LANDING ZONE', 2.4);
    }
  }

  public cycleSpectate() {
    const alive = this.combatants.filter((c) => c.alive);
    if (alive.length === 0) return;
    const idx = alive.findIndex((c) => c.id === this.spectateId);
    this.spectateId = alive[(idx + 1) % alive.length].id;
    this.emitHud();
  }

  public getLocal(): CombatantState | null {
    return this.combatants.find((c) => c.id === this.localId) ?? null;
  }

  private showBanner(text: string, duration = 2.5) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // FPS tracking (snappy 0.55s window for accurate 60/90/120 Hz readout)
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.55) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.phase === 'lobby') {
      this.lobbyRig.updateLobbyIdle(dt, this.elapsed);
      this.tpsCamera.updateLobby(this.lobbyRig.root.position, this.elapsed, dt);
      this.world.updateZoneAndEnv(this.zone, null, 0, this.elapsed);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.paused) {
      this.stepSimulation(dt);
    }

    this.updateVisualsAndCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.09) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dt: number) {
    this.matchElapsed += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);

    // Decay floating damage numbers & gunfire blips
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      this.floatingDamages[i].life -= dt;
      this.floatingDamages[i].y -= dt * 7;
      if (this.floatingDamages[i].life <= 0) this.floatingDamages.splice(i, 1);
    }
    for (let i = this.gunfireBlips.length - 1; i >= 0; i--) {
      this.gunfireBlips[i].life -= dt;
      if (this.gunfireBlips[i].life <= 0) this.gunfireBlips.splice(i, 1);
    }

    const local = this.getLocal();
    if (local?.alive && (this.phase === 'playing' || this.phase === 'drop')) {
      this.survivalTime += dt;
    }

    // Update aircraft during BR drop
    if (this.mode === 'br' && this.aircraftPos) {
      const totalDist = Math.hypot(
        this.aircraftEnd.x - this.aircraftStart.x,
        this.aircraftEnd.z - this.aircraftStart.z
      );
      this.aircraftProgress += (AIRCRAFT_SPEED * dt) / Math.max(1, totalDist);
      if (this.aircraftProgress >= 0.78) {
        // Force eject anyone still aboard while still safely over the island
        for (const c of this.combatants) {
          if (c.alive && c.pose === 'aircraft') this.ejectCombatant(c);
        }
      }
      if (this.aircraftProgress >= 1) {
        this.aircraftPos = null;
      } else {
        this.aircraftPos.x = THREE.MathUtils.lerp(this.aircraftStart.x, this.aircraftEnd.x, this.aircraftProgress);
        this.aircraftPos.y = AIRCRAFT_ALTITUDE;
        this.aircraftPos.z = THREE.MathUtils.lerp(this.aircraftStart.z, this.aircraftEnd.z, this.aircraftProgress);
        for (const c of this.combatants) {
          if (c.alive && c.pose === 'aircraft') {
            c.pos = { ...this.aircraftPos };
          }
        }
      }
    }

    // Clash Squad phase timers
    if (this.mode === 'clash' && this.round) {
      if (this.phase === 'buy') {
        this.round.phaseTimer -= dt;
        if (this.round.phaseTimer <= 0) {
          this.phase = 'playing';
          this.buyOpen = false;
          this.round.phaseTimer = CLASH_ROUND_DURATION;
          this.showBanner(`ROUND ${this.round.roundNumber} — FIGHT!`, 1.8);
          if (!this.input.isMobileUiActive) this.input.requestPointerLock();
        }
      } else if (this.phase === 'round_end') {
        this.round.phaseTimer -= dt;
        if (this.round.phaseTimer <= 0) {
          if (this.round.agniWins >= this.round.targetWins || this.round.vayuWins >= this.round.targetWins) {
            this.finishMatch(this.round.agniWins >= this.round.targetWins);
          } else {
            this.initClashRound(this.round.roundNumber + 1);
          }
        }
      }
    }

    // Update Kavach deploy animations
    for (const w of this.walls) {
      w.deployProgress = Math.min(1, w.deployProgress + dt * 5.2);
    }

    // Update local player input
    if (local && local.alive && (this.phase === 'playing' || this.phase === 'drop')) {
      this.stepLocalPlayer(local, dt);
    } else {
      this.world.setKavachPreview(false);
    }

    // Update bots
    if (this.phase === 'playing' || this.phase === 'drop') {
      for (const c of this.combatants) {
        if (!c.isBot || !c.alive) continue;
        this.stepBot(c, dt);
      }
    }

    // Smooth remote human players with exponential damping & wrapped yaw
    const netAlpha = 1 - Math.exp(-16 * dt);
    for (const [id, info] of this.remoteTargets) {
      const c = this.combatants.find((x) => x.id === id);
      if (!c) continue;
      c.pos.x = THREE.MathUtils.lerp(c.pos.x, info.pos.x, netAlpha);
      c.pos.y = THREE.MathUtils.lerp(c.pos.y, info.pos.y, netAlpha);
      c.pos.z = THREE.MathUtils.lerp(c.pos.z, info.pos.z, netAlpha);
      let dYaw = info.yaw - c.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      c.yaw += dYaw * netAlpha;
      c.pitch = THREE.MathUtils.lerp(c.pitch, info.pitch, netAlpha);
    }

    // Safe Zone progression & DPS
    if (this.phase === 'playing') {
      this.stepZone(dt);
    }

    // Check victory / round end
    if (this.phase === 'playing') {
      this.checkMatchOutcomes();
    }

    // Decay hit flashes
    for (const c of this.combatants) {
      c.hitFlash = Math.max(0, c.hitFlash - dt);
    }

    // Update effects
    this.effects.update(dt);

    // Emit network snapshot at 18 Hz
    if (this.isOnlineMatch && local && this.net.connected) {
      this.netEmitAccum += dt;
      if (this.netEmitAccum >= 0.055) {
        this.netEmitAccum = 0;
        const wId = local.slots[local.activeSlot]?.weaponId ?? 'talwar';
        this.net.send({
          type: 'player_state',
          pos: local.pos,
          yaw: local.yaw,
          pitch: local.pitch,
          pose: local.pose,
          activeSlot: local.activeSlot,
          weaponId: wId,
          hp: local.hp,
          armor: local.armor,
          helmet: local.helmet,
          crouching: local.crouching,
          sprinting: local.sprinting,
          ads: local.ads,
          chuteOpen: local.chuteOpen,
        });
      }
    }
  }

  private stepLocalPlayer(player: CombatantState, dt: number) {
    const inp = this.input.consume();

    if (inp.mapToggle) this.mapOpen = !this.mapOpen;
    if (inp.buyToggle && this.mode === 'clash') this.toggleBuyMenu();

    // Camera look
    const sensBase = this.input.isMobileUiActive ? 0.0055 : 0.0024;
    const sensMul = (player.ads ? this.profile.settings.adsSensitivity : 1) * this.profile.settings.lookSensitivity;
    player.yaw -= inp.lookDeltaX * sensBase * sensMul;
    player.pitch -= inp.lookDeltaY * sensBase * sensMul;
    player.pitch = Math.max(-1.18, Math.min(1.18, player.pitch));

    // Gentle optional aim-assist magnet on mobile/when enabled
    if (this.profile.settings.aimAssist && (inp.firing || player.ads) && this.input.isMobileUiActive) {
      this.applyAimAssist(player, dt);
    }

    // Aircraft phase
    if (player.pose === 'aircraft') {
      if (inp.interactPressed || inp.jumping) {
        this.ejectCombatant(player);
      }
      return;
    }

    // Parachute phase
    if (player.pose === 'parachute') {
      const groundY = Math.max(0.15, getTerrainHeight(player.pos.x, player.pos.z, this.mode));
      const alt = player.pos.y - groundY;
      if (inp.jumping && !player.chuteOpen) {
        player.chuteOpen = true;
      }
      if (alt <= CHUTE_AUTO_OPEN_HEIGHT) {
        player.chuteOpen = true;
      }
      const fwd = getForwardVector(player.yaw, 0);
      const right = getRightVector(player.yaw);
      // Gently bias freefall back toward island if drifting over sea
      let wx = fwd.x * inp.moveY + right.x * inp.moveX;
      let wz = fwd.z * inp.moveY + right.z * inp.moveX;
      const radialDist = Math.hypot(player.pos.x, player.pos.z);
      if (radialDist > 165 && Math.hypot(wx, wz) < 0.2) {
        wx = -player.pos.x / radialDist;
        wz = -player.pos.z / radialDist;
      }
      const speed = player.chuteOpen ? CHUTE_GLIDE_SPEED : 12;
      player.pos.x += wx * speed * dt;
      player.pos.z += wz * speed * dt;
      player.pos.y -= (player.chuteOpen ? CHUTE_FALL_SPEED : FREEFALL_SPEED) * dt;
      player.vel = { x: wx * speed, y: -(player.chuteOpen ? CHUTE_FALL_SPEED : FREEFALL_SPEED), z: wz * speed };

      if (player.pos.y <= groundY + 0.08) {
        player.pos.y = groundY;
        player.pose = 'idle';
        player.chuteOpen = false;
        player.grounded = true;
        player.vel.y = 0;
        this.tpsCamera.addShake(0.18);
      }
      return;
    }

    // Slot switches
    if (inp.slotRequest !== null && player.slots[inp.slotRequest]) {
      if (player.activeSlot !== inp.slotRequest) {
        player.activeSlot = inp.slotRequest;
        player.reloading = false;
        player.reloadProgress = 0;
        this.audio.playUiClick();
      }
    }

    // Crouch toggle
    if (inp.crouchPressed) {
      player.crouching = !player.crouching;
    }

    // Medkit use
    if (inp.medkitPressed && player.medkits > 0 && player.hp < player.maxHp && !player.healing) {
      player.healing = true;
      player.healProgress = 0;
      player.sprinting = false;
      this.audio.playPickup();
    }

    if (player.healing) {
      player.healProgress += dt / MEDKIT_USE_TIME;
      if (inp.firing) {
        player.healing = false;
        player.healProgress = 0;
      } else if (player.healProgress >= 1) {
        player.healing = false;
        player.healProgress = 0;
        player.medkits = Math.max(0, player.medkits - 1);
        player.hp = Math.min(player.maxHp, player.hp + MEDKIT_HEAL_AMOUNT);
        this.audio.playPickup();
      }
    }

    // Movement vector relative to camera yaw
    const fwd = getForwardVector(player.yaw, 0);
    const right = getRightVector(player.yaw);
    let moveX = fwd.x * inp.moveY + right.x * inp.moveX;
    let moveZ = fwd.z * inp.moveY + right.z * inp.moveX;
    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    player.ads = inp.ads && !player.healing;
    player.sprinting = inp.sprinting && mag > 0.25 && !player.crouching && !player.ads && !player.healing;
    const speed = player.healing
      ? MOVE_SPEED_HEAL
      : player.crouching
      ? MOVE_SPEED_CROUCH
      : player.ads
      ? MOVE_SPEED_ADS
      : player.sprinting
      ? MOVE_SPEED_SPRINT
      : MOVE_SPEED_WALK;

    player.vel.x = moveX * speed;
    player.vel.z = moveZ * speed;

    if (inp.jumping && player.grounded) {
      player.vel.y = JUMP_VELOCITY;
      player.grounded = false;
      player.crouching = false;
    }
    player.vel.y -= GRAVITY * dt;

    player.pos.x += player.vel.x * dt;
    player.pos.y += player.vel.y * dt;
    player.pos.z += player.vel.z * dt;

    const h = player.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
    const res = resolveCharacterMovement(player.pos, PLAYER_RADIUS, h, this.map.colliders, this.walls, this.mode);
    player.grounded = res.grounded;
    if (player.grounded && player.vel.y < 0) player.vel.y = 0;

    // Update pose
    if (!player.grounded) player.pose = 'jump';
    else if (player.healing) player.pose = 'heal';
    else if (player.crouching) player.pose = 'crouch';
    else if (player.sprinting) player.pose = 'sprint';
    else if (mag > 0.15) player.pose = 'walk';
    else player.pose = 'idle';

    // Footsteps SFX
    if (player.grounded && mag > 0.2) {
      this.footstepAccum += dt * (player.sprinting ? 1.5 : 1.0);
      if (this.footstepAccum >= 0.42) {
        this.footstepAccum = 0;
        this.audio.playFootstep(player.sprinting);
      }
    }

    // Loot auto-pickup / manual interact
    this.handleLootPickup(player, inp.interactPressed);

    // Kavach Wall preview & deploy
    if (inp.kavachHolding && player.kavachWalls > 0) {
      const pPos = this.computeKavachDeployPos(player);
      this.world.setKavachPreview(true, pPos, player.yaw);
    } else {
      this.world.setKavachPreview(false);
    }
    if (inp.kavachTap && player.kavachWalls > 0) {
      this.deployKavachWall(player);
    }

    // Reloading & firing
    const slot = player.slots[player.activeSlot];
    if (slot) {
      const wDef = WEAPONS[slot.weaponId];
      if (inp.reloadPressed && wDef.magSize > 0 && slot.ammoInMag < wDef.magSize && slot.ammoReserve > 0 && !player.reloading) {
        player.reloading = true;
        player.reloadProgress = 0;
        this.audio.playReload();
      }
      if (player.reloading) {
        player.reloadProgress += dt / Math.max(0.1, wDef.reloadTime);
        if (player.reloadProgress >= 1) {
          const needed = wDef.magSize - slot.ammoInMag;
          const take = Math.min(needed, slot.ammoReserve);
          slot.ammoInMag += take;
          slot.ammoReserve -= take;
          player.reloading = false;
          player.reloadProgress = 0;
        }
      }

      // Dynamic crosshair spread display
      const targetSpread =
        (player.ads ? 5 : 14) +
        mag * (player.ads ? 4 : 9) +
        (wDef.weaponClass === 'shotgun' ? 12 : 0);
      this.crosshairSpread = THREE.MathUtils.lerp(this.crosshairSpread, targetSpread, dt * 12);

      if (inp.firing && !player.reloading && !player.healing && !this.buyOpen && !this.mapOpen) {
        this.tryFireWeapon(player, true);
      }
    }
  }

  private applyAimAssist(player: CombatantState, dt: number) {
    let bestYawDiff = 0.08;
    let bestTarget: CombatantState | null = null;
    for (const other of this.combatants) {
      if (!other.alive || other.id === player.id || other.pose === 'aircraft') continue;
      if (player.team !== 'solo' && other.team === player.team) continue;
      const dx = other.pos.x - player.pos.x;
      const dz = other.pos.z - player.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 65) continue;
      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < bestYawDiff) {
        bestYawDiff = Math.abs(diff);
        bestTarget = other;
      }
    }
    if (bestTarget) {
      const dx = bestTarget.pos.x - player.pos.x;
      const dz = bestTarget.pos.z - player.pos.z;
      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * Math.min(1, dt * 6);
    }
  }

  private stepBot(bot: CombatantState, dt: number) {
    const brain = this.botBrains.get(bot.id);
    if (!brain) return;

    const dec = tickBotAI(
      bot,
      brain,
      this.combatants,
      this.loot,
      this.zone,
      this.map.colliders,
      this.walls,
      this.mode,
      this.matchElapsed,
      dt
    );

    if (dec.ejectPlane) {
      this.ejectCombatant(bot);
      return;
    }

    if (bot.pose === 'aircraft') return;

    if (bot.pose === 'parachute') {
      const gY = getTerrainHeight(bot.pos.x, bot.pos.z, this.mode);
      bot.chuteOpen = bot.pos.y - gY <= CHUTE_AUTO_OPEN_HEIGHT + 12;
      const spd = bot.chuteOpen ? CHUTE_GLIDE_SPEED : 13;
      bot.pos.x += dec.moveX * spd * dt;
      bot.pos.z += dec.moveZ * spd * dt;
      bot.pos.y -= (bot.chuteOpen ? CHUTE_FALL_SPEED : FREEFALL_SPEED) * dt;
      bot.yaw = dec.aimYaw;
      if (bot.pos.y <= gY + 0.08) {
        bot.pos.y = gY;
        bot.pose = 'idle';
        bot.chuteOpen = false;
        bot.grounded = true;
      }
      return;
    }

    bot.yaw = dec.aimYaw;
    bot.pitch = dec.aimPitch;

    if (dec.useMedkit && bot.medkits > 0 && !bot.healing) {
      bot.healing = true;
      bot.healProgress = 0;
    }
    if (bot.healing) {
      bot.healProgress += dt / MEDKIT_USE_TIME;
      if (bot.healProgress >= 1) {
        bot.healing = false;
        bot.healProgress = 0;
        bot.medkits--;
        bot.hp = Math.min(bot.maxHp, bot.hp + MEDKIT_HEAL_AMOUNT);
      }
    }

    const mag = Math.hypot(dec.moveX, dec.moveZ);
    const spd = bot.healing ? MOVE_SPEED_HEAL : dec.sprint ? MOVE_SPEED_SPRINT * 0.9 : MOVE_SPEED_WALK;
    bot.vel.x = dec.moveX * spd;
    bot.vel.z = dec.moveZ * spd;
    bot.vel.y -= GRAVITY * dt;
    bot.pos.x += bot.vel.x * dt;
    bot.pos.y += bot.vel.y * dt;
    bot.pos.z += bot.vel.z * dt;

    const res = resolveCharacterMovement(bot.pos, PLAYER_RADIUS, PLAYER_HEIGHT_STAND, this.map.colliders, this.walls, this.mode);
    bot.grounded = res.grounded;
    if (bot.grounded && bot.vel.y < 0) bot.vel.y = 0;
    bot.sprinting = dec.sprint && mag > 0.2;
    bot.pose = bot.healing ? 'heal' : bot.sprinting ? 'sprint' : mag > 0.2 ? 'walk' : 'idle';

    // Loot pickups for bots
    this.handleLootPickup(bot, true);

    if (dec.deployWall) {
      this.deployKavachWall(bot);
    }

    const slot = bot.slots[bot.activeSlot];
    if (slot) {
      const def = WEAPONS[slot.weaponId];
      if (dec.reload && def.magSize > 0 && !bot.reloading) {
        bot.reloading = true;
        bot.reloadProgress = 0;
      }
      if (bot.reloading) {
        bot.reloadProgress += dt / Math.max(0.1, def.reloadTime);
        if (bot.reloadProgress >= 1) {
          const take = Math.min(def.magSize - slot.ammoInMag, slot.ammoReserve);
          slot.ammoInMag += take;
          slot.ammoReserve -= take;
          bot.reloading = false;
          bot.reloadProgress = 0;
        }
      }
      if (dec.firing) {
        this.tryFireWeapon(bot, false);
      }
    }
  }

  private computeKavachDeployPos(c: CombatantState): Vec3 {
    const fwd = getForwardVector(c.yaw, 0);
    const tx = c.pos.x + fwd.x * KAVACH_DEPLOY_DIST;
    const tz = c.pos.z + fwd.z * KAVACH_DEPLOY_DIST;
    const ty = getTerrainHeight(tx, tz, this.mode);
    return { x: tx, y: Math.max(ty, c.pos.y - 0.5), z: tz };
  }

  private deployKavachWall(owner: CombatantState) {
    if (owner.kavachWalls <= 0) return;
    owner.kavachWalls -= 1;
    const pos = this.computeKavachDeployPos(owner);
    const wall: KavachWallState = {
      id: `kw_${this.nextIdCounter++}_${owner.id}`,
      ownerId: owner.id,
      team: owner.team,
      pos,
      yaw: owner.yaw,
      hp: KAVACH_MAX_HP,
      maxHp: KAVACH_MAX_HP,
      createdAt: this.elapsed,
      deployProgress: 0.05,
    };
    this.walls.push(wall);
    this.audio.playKavachDeploy();
    if (this.isOnlineMatch && owner.isLocal) {
      this.net.send({ type: 'deploy_wall', wall });
    }
  }

  private getNearbyLoot(c: CombatantState): LootItemState | null {
    let best: LootItemState | null = null;
    let bestD = 3.2;
    for (const l of this.loot) {
      if (l.picked) continue;
      const d = Math.hypot(l.pos.x - c.pos.x, l.pos.z - c.pos.z);
      if (d < bestD && Math.abs(l.pos.y - c.pos.y) < 2.2) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  private handleLootPickup(c: CombatantState, manualInteract: boolean) {
    const auto = c.isBot || this.profile.settings.autoPickup;
    for (const l of this.loot) {
      if (l.picked) continue;
      const d = Math.hypot(l.pos.x - c.pos.x, l.pos.z - c.pos.z);
      if (d > 2.6 || Math.abs(l.pos.y - c.pos.y) > 2.2) continue;

      let shouldPick = false;
      if (l.kind === 'medkit' && c.medkits < MEDKIT_MAX_CARRY) {
        if (auto || manualInteract) {
          c.medkits = Math.min(MEDKIT_MAX_CARRY, c.medkits + l.amount);
          shouldPick = true;
        }
      } else if (l.kind === 'kavach' && c.kavachWalls < KAVACH_MAX_CARRY) {
        if (auto || manualInteract) {
          c.kavachWalls = Math.min(KAVACH_MAX_CARRY, c.kavachWalls + l.amount);
          shouldPick = true;
        }
      } else if (l.kind === 'armor' && l.tier && l.tier > c.armorLevel) {
        if (auto || manualInteract) {
          c.armorLevel = l.tier;
          c.maxArmor = ARMOR_STATS[l.tier].max;
          c.armor = c.maxArmor;
          shouldPick = true;
        }
      } else if (l.kind === 'helmet' && l.tier && l.tier > c.helmetLevel) {
        if (auto || manualInteract) {
          c.helmetLevel = l.tier;
          c.maxHelmet = HELMET_STATS[l.tier].max;
          c.helmet = c.maxHelmet;
          shouldPick = true;
        }
      } else if (l.kind === 'weapon' && l.weaponId) {
        const hasNoPrimary = !c.slots[0];
        if ((auto && hasNoPrimary) || manualInteract) {
          c.slots[0] = createWeaponSlot(l.weaponId);
          c.activeSlot = 0;
          c.reloading = false;
          shouldPick = true;
        }
      }

      if (shouldPick) {
        l.picked = true;
        if (c.isLocal) this.audio.playPickup();
        if (this.isOnlineMatch && c.isLocal) {
          this.net.send({ type: 'pickup_loot', lootId: l.id });
        }
        break;
      }
    }
  }

  private tryFireWeapon(shooter: CombatantState, isLocal: boolean) {
    const slot = shooter.slots[shooter.activeSlot];
    if (!slot) return;
    const def = WEAPONS[slot.weaponId];
    const minGap = 1 / def.fireRate;
    if (this.elapsed - shooter.lastShotAt < minGap) return;

    if (def.magSize > 0) {
      if (slot.ammoInMag <= 0) {
        if (slot.ammoReserve > 0 && !shooter.reloading) {
          shooter.reloading = true;
          shooter.reloadProgress = 0;
          if (isLocal) this.audio.playReload();
        }
        return;
      }
      slot.ammoInMag -= 1;
    }

    shooter.lastShotAt = this.elapsed;

    // Trigger visual recoil & audio
    const rig = this.rigs.get(shooter.id);
    rig?.triggerRecoil();

    const local = this.getLocal();
    const distToLocal = local ? Math.hypot(local.pos.x - shooter.pos.x, local.pos.z - shooter.pos.z) : 0;
    this.audio.playGunshot(def.weaponClass, isLocal ? 0 : distToLocal);
    this.gunfireBlips.push({ x: shooter.pos.x, z: shooter.pos.z, life: 1.3 });

    // Determine muzzle origin
    const eyeH = shooter.crouching ? PLAYER_EYE_CROUCH : PLAYER_EYE_STAND;
    const muzzleFallback: Vec3 = {
      x: shooter.pos.x,
      y: shooter.pos.y + eyeH - 0.14,
      z: shooter.pos.z,
    };
    const muzzlePos = rig ? rig.getMuzzleWorldPosition(this.tempVec) : null;
    const origin: Vec3 = muzzlePos ? { x: muzzlePos.x, y: muzzlePos.y, z: muzzlePos.z } : muzzleFallback;
    if (def.weaponClass !== 'melee') {
      this.effects.spawnMuzzleFlash(origin);
    }

    // Parallax-corrected aim direction for local player
    let baseDir: Vec3;
    if (isLocal) {
      const aimRay = this.tpsCamera.getAimRay();
      const wHit = raycastWorld(aimRay.origin, aimRay.dir, def.range, this.map.colliders, this.walls, this.mode);
      const cHit = raycastCombatants(aimRay.origin, aimRay.dir, wHit ? wHit.distance : def.range, shooter.id, shooter.team, this.combatants);
      const targetPt = cHit
        ? cHit.point
        : wHit
        ? wHit.point
        : {
            x: aimRay.origin.x + aimRay.dir.x * def.range,
            y: aimRay.origin.y + aimRay.dir.y * def.range,
            z: aimRay.origin.z + aimRay.dir.z * def.range,
          };
      const dx = targetPt.x - origin.x;
      const dy = targetPt.y - origin.y;
      const dz = targetPt.z - origin.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      baseDir = { x: dx / len, y: dy / len, z: dz / len };

      // Apply crisp recoil kick
      shooter.pitch = Math.min(1.18, shooter.pitch + def.recoilPitch * (shooter.ads ? 0.55 : 1));
      shooter.yaw += (Math.random() - 0.5) * def.recoilYaw;
      this.tpsCamera.addShake(def.weaponClass === 'sniper' ? 0.38 : def.weaponClass === 'shotgun' ? 0.32 : 0.08);
      this.crosshairSpread = Math.min(48, this.crosshairSpread + (def.weaponClass === 'shotgun' ? 14 : 5.5));
    } else {
      baseDir = getForwardVector(shooter.yaw, shooter.pitch);
    }

    if (this.isOnlineMatch && isLocal) {
      this.net.send({ type: 'fire', origin, dir: baseDir, weaponId: def.id });
    }

    // Cast pellets
    const moving = Math.hypot(shooter.vel.x, shooter.vel.z) > 1.2;
    const spread =
      (shooter.ads ? def.spreadAds : def.spreadHip) + (moving ? def.spreadMoveBonus : 0);

    for (let p = 0; p < def.pellets; p++) {
      const rx = (Math.random() - 0.5) * 2 * spread;
      const ry = (Math.random() - 0.5) * 2 * spread;
      const rz = (Math.random() - 0.5) * 2 * spread;
      const dx = baseDir.x + rx;
      const dy = baseDir.y + ry;
      const dz = baseDir.z + rz;
      const dLen = Math.hypot(dx, dy, dz) || 1;
      const dir = { x: dx / dLen, y: dy / dLen, z: dz / dLen };

      const worldHit = raycastWorld(origin, dir, def.range, this.map.colliders, this.walls, this.mode);
      const maxD = worldHit ? worldHit.distance : def.range;
      const combHit = raycastCombatants(origin, dir, maxD, shooter.id, shooter.team, this.combatants);

      let endPt: Vec3 = {
        x: origin.x + dir.x * def.range,
        y: origin.y + dir.y * def.range,
        z: origin.z + dir.z * def.range,
      };

      if (combHit) {
        endPt = combHit.point;
        const target = this.combatants.find((c) => c.id === combHit.combatantId);
        if (target) {
          const dmg = computeWeaponDamage(def, combHit.distance, combHit.headshot);
          this.effects.spawnImpact(combHit.point, 'flesh', 4);
          this.applyDamageToCombatant(target, dmg, combHit.headshot, def.id, shooter, isLocal);
          if (this.isOnlineMatch && isLocal && !target.isBot) {
            this.net.send({
              type: 'damage',
              targetId: target.id,
              amount: dmg,
              headshot: combHit.headshot,
              weaponId: def.id,
            });
          }
          if (isLocal) {
            this.hitMarkerTimer = 0.22;
            this.hitMarkerHeadshot = combHit.headshot;
            this.audio.playHitMarker(combHit.headshot);
            this.pushFloatingDamage(combHit.point, Math.round(dmg), combHit.headshot);
          }
        }
      } else if (worldHit) {
        endPt = worldHit.point;
        this.effects.spawnImpact(worldHit.point, worldHit.kind, 4);
        if (worldHit.kind === 'kavach' && worldHit.wallId) {
          const wall = this.walls.find((w) => w.id === worldHit.wallId);
          if (wall) {
            const wallDmg = def.bodyDamage * (def.weaponClass === 'shotgun' ? 1.3 : 1.0);
            wall.hp = Math.max(0, wall.hp - wallDmg);
            if (this.isOnlineMatch && isLocal) {
              this.net.send({ type: 'damage_wall', wallId: wall.id, amount: wallDmg });
            }
            if (wall.hp <= 0) {
              this.effects.spawnKavachShatter(wall.pos);
              this.audio.playKavachShatter();
            }
          }
        }
      }

      if (def.weaponClass !== 'melee') {
        this.effects.spawnTracer(origin, endPt, RARITY_COLORS[def.rarity]);
      }
    }
  }

  private pushFloatingDamage(worldPt: Vec3, amount: number, headshot: boolean) {
    const v = new THREE.Vector3(worldPt.x, worldPt.y + 0.35, worldPt.z).project(this.camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * 100;
    const y = (-v.y * 0.5 + 0.5) * 100;
    this.floatingDamages.push({
      id: this.floatingDamageSeq++,
      x,
      y,
      amount,
      headshot,
      life: 0.72,
    });
    if (this.floatingDamages.length > 10) this.floatingDamages.shift();
  }

  private applyDamageToCombatant(
    target: CombatantState,
    rawDmg: number,
    headshot: boolean,
    weaponId: WeaponId,
    attacker: CombatantState | null,
    fromLocalShooter: boolean
  ) {
    if (!target.alive) return;
    const res = applyProtection(
      rawDmg,
      headshot,
      target.armor,
      target.armorLevel,
      target.helmet,
      target.helmetLevel
    );
    target.hp = Math.max(0, target.hp - res.hpLoss);
    target.armor = res.newArmor;
    target.helmet = res.newHelmet;
    target.hitFlash = 0.2;
    target.lastAttackerId = attacker?.id;

    if (attacker && (fromLocalShooter || attacker.isBot)) {
      attacker.damage += res.hpLoss;
      if (headshot) attacker.headshots += 1;
    }

    if (target.isLocal) {
      this.damageFlash = 0.85;
      this.tpsCamera.addShake(0.22);
      if (attacker) {
        const ang = Math.atan2(attacker.pos.x - target.pos.x, attacker.pos.z - target.pos.z);
        this.damageAngle = ang - target.yaw;
      } else {
        this.damageAngle = null;
      }
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.pose = 'dead';
      if (attacker) {
        attacker.kills += 1;
        attacker.cash += 300;
        if (attacker.isLocal) this.audio.playKillConfirm();
      }

      const entry: KillFeedEntry = {
        id: `kf_${this.nextIdCounter++}`,
        killerName: attacker ? attacker.name : 'SAFE ZONE',
        killerTeam: attacker ? attacker.team : 'solo',
        victimName: target.name,
        victimTeam: target.team,
        weaponName: attacker ? WEAPONS[weaponId].shortName : 'STORM',
        headshot,
        isZone: !attacker,
        timestamp: this.elapsed,
      };
      this.pushKillFeed(entry);

      // Drop quick loot crate in BR
      if (this.mode === 'br') {
        const bestW = target.slots[0]?.weaponId ?? 'vajra_ar';
        this.loot.push({
          id: `drop_${this.nextIdCounter++}`,
          kind: 'weapon',
          weaponId: bestW,
          amount: 1,
          rarity: WEAPONS[bestW].rarity,
          pos: { x: target.pos.x + 0.6, y: target.pos.y + 0.35, z: target.pos.z },
          picked: false,
        });
        this.loot.push({
          id: `drop_${this.nextIdCounter++}`,
          kind: 'kavach',
          amount: 2,
          rarity: 'rare',
          pos: { x: target.pos.x - 0.6, y: target.pos.y + 0.35, z: target.pos.z },
          picked: false,
        });
      }

      if (target.isLocal && this.mode === 'br') {
        const aliveLeft = this.combatants.filter((c) => c.alive).length;
        this.finishMatch(false, aliveLeft + 1);
      }
    }
  }

  private pushKillFeed(entry: KillFeedEntry) {
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private stepZone(dt: number) {
    if (this.mode === 'clash') {
      this.zone.timer -= dt;
      if (this.zone.timer <= 0 && !this.zone.shrinking) {
        this.zone.shrinking = true;
        this.zone.timer = 26;
      } else if (this.zone.shrinking) {
        const t = Math.min(1, 1 - this.zone.timer / 26);
        this.zone.currentRadius = THREE.MathUtils.lerp(46, 8, t);
      }
    } else {
      const pDef = BR_ZONE_PHASES[Math.min(this.zone.phase, BR_ZONE_PHASES.length - 1)];
      this.zone.timer -= dt;
      if (!this.zone.shrinking) {
        if (this.zone.timer <= 0) {
          this.zone.shrinking = true;
          this.zone.timer = pDef.shrink;
          this.zoneStartCenter = { ...this.zone.currentCenter };
          this.zoneStartRadius = this.zone.currentRadius;
          this.showBanner('SAFE ZONE SHRINKING!', 2.4);
        }
      } else {
        const t = Math.min(1, 1 - Math.max(0, this.zone.timer) / pDef.shrink);
        this.zone.currentCenter.x = THREE.MathUtils.lerp(this.zoneStartCenter.x, this.zone.targetCenter.x, t);
        this.zone.currentCenter.z = THREE.MathUtils.lerp(this.zoneStartCenter.z, this.zone.targetCenter.z, t);
        this.zone.currentRadius = THREE.MathUtils.lerp(this.zoneStartRadius, this.zone.targetRadius, t);
        if (this.zone.timer <= 0) {
          this.zone.shrinking = false;
          this.zone.phase += 1;
          if (this.zone.phase < BR_ZONE_PHASES.length) {
            const next = BR_ZONE_PHASES[this.zone.phase];
            this.zone.timer = next.wait;
            this.zone.dps = next.dps;
            this.zone.targetRadius = next.radius;
            const maxShift = Math.max(0, (this.zone.currentRadius - next.radius) * 0.45);
            const a = Math.random() * Math.PI * 2;
            this.zone.targetCenter = {
              x: this.zone.currentCenter.x + Math.cos(a) * maxShift * Math.random(),
              z: this.zone.currentCenter.z + Math.sin(a) * maxShift * Math.random(),
            };
          } else {
            this.zone.timer = 99;
          }
        }
      }
    }

    // Apply zone DPS to combatants outside circle
    for (const c of this.combatants) {
      if (!c.alive || c.pose === 'aircraft' || c.pose === 'parachute') continue;
      const dist = Math.hypot(c.pos.x - this.zone.currentCenter.x, c.pos.z - this.zone.currentCenter.z);
      if (dist > this.zone.currentRadius) {
        c.hp = Math.max(0, c.hp - this.zone.dps * dt);
        if (c.isLocal) this.damageFlash = Math.max(this.damageFlash, 0.35);
        if (c.hp <= 0) {
          this.applyDamageToCombatant(c, 1, false, 'astra_p9', null, false);
        }
      }
    }
  }

  private checkMatchOutcomes() {
    if (this.mode === 'br') {
      const alive = this.combatants.filter((c) => c.alive);
      if (alive.length <= 1) {
        const local = this.getLocal();
        const won = !!local && local.alive;
        this.finishMatch(won, won ? 1 : 2);
      }
    } else if (this.round) {
      const agniAlive = this.combatants.filter((c) => c.alive && c.team === 'agni').length;
      const vayuAlive = this.combatants.filter((c) => c.alive && c.team === 'vayu').length;
      if (agniAlive === 0 || vayuAlive === 0) {
        const winner: TeamId = agniAlive > 0 ? 'agni' : 'vayu';
        this.round.lastWinner = winner;
        if (winner === 'agni') {
          this.round.agniWins += 1;
          this.round.lossStreakAgni = 0;
          this.round.lossStreakVayu += 1;
        } else {
          this.round.vayuWins += 1;
          this.round.lossStreakVayu = 0;
          this.round.lossStreakAgni += 1;
        }
        // Economy rewards
        for (const c of this.combatants) {
          if (c.team === winner) {
            c.cash += 1200;
          } else {
            const streak = c.team === 'agni' ? this.round.lossStreakAgni : this.round.lossStreakVayu;
            c.cash += 750 + Math.min(3, streak) * 200;
          }
        }
        this.phase = 'round_end';
        this.round.phaseTimer = 3.2;
        this.showBanner(winner === 'agni' ? 'ROUND VICTORY!' : 'ROUND LOST', 3.0);
        this.audio.playVictory(winner === 'agni');
      }
    }
  }

  private finishMatch(won: boolean, rank = 1) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.input.releasePointerLock();
    this.input.resetHeld();
    const local = this.getLocal();
    const kills = local?.kills ?? 0;
    const damage = Math.round(local?.damage ?? 0);
    const headshots = local?.headshots ?? 0;
    const xpEarned = (won ? 280 : 90) + kills * 65 + Math.round(this.survivalTime * 0.6);
    const coinsEarned = (won ? 180 : 50) + kills * 30;

    this.summary = {
      won,
      mode: this.mode,
      rank,
      totalCombatants: this.combatants.length,
      kills,
      damage,
      headshots,
      survivalTime: Math.round(this.survivalTime),
      xpEarned,
      coinsEarned,
    };
    this.profile = applyMatchSummary(this.profile, this.summary);
    this.audio.playVictory(won);
    this.emitHud();
  }

  private updateVisualsAndCamera(dt: number) {
    const local = this.getLocal();
    const localTeam = local?.team ?? 'solo';

    const camPos = this.camera.position;
    for (const c of this.combatants) {
      const rig = this.rigs.get(c.id);
      if (!rig) continue;
      const isAlly = localTeam !== 'solo' && c.team === localTeam;
      const dx = c.pos.x - camPos.x;
      const dz = c.pos.z - camPos.z;
      const distSq = dx * dx + dz * dz;
      rig.updateFromState(c, dt, isAlly, !!c.isLocal, distSq);
    }

    this.world.syncLoot(this.loot, this.elapsed, local?.pos);
    this.world.syncKavachWalls(this.walls);
    this.world.updateZoneAndEnv(this.zone, this.aircraftPos, this.aircraftYaw, this.elapsed);

    // Camera tracking
    if (local && local.alive) {
      if (local.pose === 'aircraft' && this.aircraftPos) {
        this.tpsCamera.updateAircraft(this.aircraftPos, this.aircraftYaw, dt);
      } else {
        const wDef = WEAPONS[local.slots[local.activeSlot]?.weaponId ?? 'talwar'];
        const targetFov = local.ads ? wDef.adsFov : local.sprinting ? 67 : 62;
        this.tpsCamera.updateCombat(
          local,
          targetFov,
          this.map.colliders,
          this.walls,
          this.mode,
          dt,
          local.ads && wDef.isScoped
        );
      }
    } else {
      // Spectate alive combatant
      const spec =
        this.combatants.find((c) => c.id === this.spectateId && c.alive) ??
        this.combatants.find((c) => c.alive);
      if (spec) {
        this.spectateId = spec.id;
        this.tpsCamera.updateCombat(spec, 62, this.map.colliders, this.walls, this.mode, dt, false);
      }
    }
  }

  private emitHud() {
    const local = this.getLocal();
    const wDef = local ? WEAPONS[local.slots[local.activeSlot]?.weaponId ?? 'talwar'] : null;
    const isScoped = !!(local?.alive && local.ads && wDef?.isScoped);
    let aliveCount = 0;
    let agniAlive = 0;
    let vayuAlive = 0;
    for (let i = 0; i < this.combatants.length; i++) {
      const c = this.combatants[i];
      if (!c.alive) continue;
      aliveCount++;
      if (c.team === 'agni') agniAlive++;
      else if (c.team === 'vayu') vayuAlive++;
    }
    const inZoneDanger = !!(
      local?.alive &&
      local.pose !== 'aircraft' &&
      local.pose !== 'parachute' &&
      Math.hypot(local.pos.x - this.zone.currentCenter.x, local.pos.z - this.zone.currentCenter.z) >
        this.zone.currentRadius
    );
    const spec = this.combatants.find((c) => c.id === this.spectateId);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      paused: this.paused,
      mapOpen: this.mapOpen,
      buyOpen: this.buyOpen,
      spectating: !!(local && !local.alive && this.phase !== 'ended'),
      spectateName: spec?.name ?? '',
      profile: this.profile,
      isMobileUi: this.input.isMobileUiActive,
      local,
      aliveCount,
      totalCombatants: this.combatants.length,
      agniAlive,
      vayuAlive,
      zone: this.zone,
      round: this.round,
      killFeed: this.killFeed,
      crosshairSpread: this.crosshairSpread,
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      inZoneDanger,
      isScoped,
      nearbyLoot: local?.alive ? this.getNearbyLoot(local) : null,
      floatingDamages: this.floatingDamages,
      gunfireBlips: this.gunfireBlips,
      allCombatants: this.combatants,
      map: this.map,
      summary: this.summary,
      room: this.roomState,
      matchTimer: this.round ? Math.max(0, this.round.phaseTimer) : this.zone.timer,
      fps: this.fps,
      bannerText: this.bannerText,
    });
  }
}
