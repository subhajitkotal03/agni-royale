import { CLASH_SHOP_ITEMS, PRESET_LIST, WEAPONS } from '@shared/constants';
import type { CharacterPresetId, ControlMode, QualityPreset } from '@shared/types';
import type { GameEngine, HudSnapshot } from '@/core/GameEngine';

export class HudController {
  private lastSnap: HudSnapshot | null = null;
  private settingsOpen = false;
  private multiDrawerOpen = false;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private fullMapCtx: CanvasRenderingContext2D | null = null;
  private lastKillFeedKey = '';
  private lastDmgKey = '';
  private lastLootKey = '';

  // Root containers
  private lobbyEl: HTMLDivElement;
  private matchEl: HTMLDivElement;
  private touchEl: HTMLDivElement;
  private modalEl: HTMLDivElement;
  private rotateEl: HTMLDivElement;

  private joyActiveId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookActiveId: number | null = null;
  private lookLast = { x: 0, y: 0 };

  constructor(private root: HTMLElement, private engine: GameEngine) {
    this.rotateEl = document.createElement('div');
    this.rotateEl.className = 'rotate-hint';
    this.rotateEl.textContent = 'Rotate device to landscape for best controls';

    this.lobbyEl = document.createElement('div');
    this.lobbyEl.className = 'lobby-overlay';

    this.matchEl = document.createElement('div');
    this.matchEl.className = 'match-hud hidden';

    this.touchEl = document.createElement('div');
    this.touchEl.className = 'touch-layer hidden';

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'modal-backdrop hidden';

    this.root.append(this.rotateEl, this.lobbyEl, this.touchEl, this.matchEl, this.modalEl);
    this.buildTouchControls();
    this.buildStaticMatchShell();
  }

  public update(snap: HudSnapshot) {
    const prevPhase = this.lastSnap?.phase;
    this.lastSnap = snap;

    if (snap.phase === 'lobby') {
      this.lobbyEl.classList.remove('hidden');
      this.matchEl.classList.add('hidden');
      this.touchEl.classList.add('hidden');
      if (prevPhase !== 'lobby' || !this.lobbyEl.dataset.built) {
        this.renderLobby(snap);
      } else {
        this.refreshLobbyRoomStatus(snap);
      }
      this.renderModals(snap);
      return;
    }

    this.lobbyEl.classList.add('hidden');
    this.matchEl.classList.remove('hidden');
    if (snap.isMobileUi && !snap.paused && !snap.buyOpen && !snap.mapOpen && snap.phase !== 'ended') {
      this.touchEl.classList.remove('hidden');
    } else {
      this.touchEl.classList.add('hidden');
    }

    this.refreshMatchHud(snap);
    this.renderModals(snap);
  }

  private renderLobby(snap: HudSnapshot) {
    this.lobbyEl.dataset.built = '1';
    const p = snap.profile;
    this.lobbyEl.innerHTML = `
      <div class="lobby-top">
        <div class="brand-lockup">
          <div class="brand-badge">🔥</div>
          <div>
            <h1 class="brand-title">AGNI ROYALE</h1>
            <div class="brand-sub">Surya Dweep Tactical Battle Royale</div>
          </div>
        </div>
        <div class="lobby-stats-bar interactive">
          <div class="stat-pill">LVL <strong>${p.level}</strong></div>
          <div class="stat-pill">🪙 <strong>${p.coins}</strong></div>
          <div class="stat-pill">WINS <strong>${p.wins}</strong></div>
          <div class="stat-pill">KILLS <strong>${p.kills}</strong></div>
          <button class="icon-btn" id="btn-fullscreen" title="Fullscreen">⛶</button>
          <button class="icon-btn" id="btn-settings" title="Settings">⚙</button>
        </div>
      </div>

      <div class="lobby-main">
        <div class="lobby-left interactive">
          <div class="panel-card">
            <div class="section-label">Callsign</div>
            <input class="callsign-input" id="input-callsign" maxlength="16" value="${escapeHtml(p.callsign)}" />
          </div>
          <div class="panel-card">
            <div class="section-label">Survivor Loadout</div>
            <div class="preset-grid">
              ${PRESET_LIST.map(
                (pr) => `
                <button class="preset-card ${pr.id === p.selectedPreset ? 'active' : ''}" data-preset="${pr.id}">
                  <div><span class="preset-dot" style="background:${pr.primaryColor}"></span><span class="preset-name">${pr.name}</span></div>
                  <div class="preset-title">${pr.title}</div>
                </button>`
              ).join('')}
            </div>
          </div>
        </div>

        <div class="lobby-right interactive">
          <div class="panel-card">
            <div class="section-label">Select Mode</div>
            <div class="mode-tabs">
              <button class="mode-btn ${snap.mode === 'br' ? 'active' : ''}" data-mode="br">
                CLASSIC BR
                <span>Surya Dweep · 24 Drop</span>
              </button>
              <button class="mode-btn ${snap.mode === 'clash' ? 'active' : ''}" data-mode="clash">
                CLASH SQUAD
                <span>4v4 Buy Arena</span>
              </button>
            </div>
          </div>
          <button class="deploy-btn" id="btn-deploy">DEPLOY</button>
          <div class="sub-actions">
            <button class="ghost-btn" id="btn-multi">🌐 Online Rooms</button>
            <button class="ghost-btn" id="btn-controls">${snap.isMobileUi ? '📱 Touch' : '🖥 PC'}</button>
          </div>
          <div class="panel-card ${this.multiDrawerOpen ? '' : 'hidden'}" id="multi-drawer">
            <div class="section-label">WebSocket Multiplayer (Bot Fill)</div>
            <div class="room-row">
              <button class="ghost-btn" id="btn-create-room">Create</button>
              <button class="ghost-btn" id="btn-quick-room">Quick Match</button>
            </div>
            <div class="room-row">
              <input class="callsign-input" id="input-room-code" maxlength="6" placeholder="ROOM CODE" />
              <button class="ghost-btn" id="btn-join-room">Join</button>
            </div>
            <div class="room-status" id="room-status-text">${escapeHtml(snap.room.status)}</div>
            <div id="room-host-controls"></div>
          </div>
        </div>
      </div>
    `;

    this.lobbyEl.querySelector('#btn-deploy')?.addEventListener('click', () => this.engine.startLocalMatch());
    this.lobbyEl.querySelector('#btn-settings')?.addEventListener('click', () => {
      this.settingsOpen = true;
      this.engine.audio.playUiClick();
      if (this.lastSnap) this.renderModals(this.lastSnap);
    });
    this.lobbyEl.querySelector('#btn-fullscreen')?.addEventListener('click', () => this.toggleFullscreen());
    this.lobbyEl.querySelector('#btn-controls')?.addEventListener('click', () => {
      const next: ControlMode = snap.isMobileUi ? 'pc' : 'mobile';
      this.engine.patchSettings({ controlMode: next });
      this.renderLobby(this.lastSnap!);
    });
    this.lobbyEl.querySelector('#btn-multi')?.addEventListener('click', () => {
      this.multiDrawerOpen = !this.multiDrawerOpen;
      this.renderLobby(this.lastSnap!);
    });
    this.lobbyEl.querySelector('#input-callsign')?.addEventListener('change', (e) => {
      this.engine.setProfileCallsign((e.target as HTMLInputElement).value);
    });
    this.lobbyEl.querySelectorAll('[data-preset]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.preset as CharacterPresetId;
        this.engine.setSelectedPreset(id);
        this.renderLobby(this.lastSnap!);
      });
    });
    this.lobbyEl.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        const m = (el as HTMLElement).dataset.mode as 'br' | 'clash';
        this.engine.setSelectedMode(m);
        this.renderLobby(this.lastSnap!);
      });
    });
    this.lobbyEl.querySelector('#btn-create-room')?.addEventListener('click', () => void this.engine.createOnlineRoom());
    this.lobbyEl.querySelector('#btn-quick-room')?.addEventListener('click', () => void this.engine.quickMatchOnline());
    this.lobbyEl.querySelector('#btn-join-room')?.addEventListener('click', () => {
      const code = (this.lobbyEl.querySelector('#input-room-code') as HTMLInputElement | null)?.value ?? '';
      if (code.trim()) void this.engine.joinOnlineRoom(code);
    });
    this.refreshLobbyRoomStatus(snap);
  }

  private refreshLobbyRoomStatus(snap: HudSnapshot) {
    const st = this.lobbyEl.querySelector('#room-status-text');
    if (st) st.textContent = snap.room.status;
    const hostBox = this.lobbyEl.querySelector('#room-host-controls');
    if (hostBox) {
      if (snap.room.code) {
        hostBox.innerHTML = `
          <div class="room-row">
            ${snap.room.isHost ? '<button class="deploy-btn" style="padding:8px;font-size:13px" id="btn-room-start">START MATCH</button>' : ''}
            <button class="ghost-btn" id="btn-room-leave">Leave</button>
          </div>
        `;
        hostBox.querySelector('#btn-room-start')?.addEventListener('click', () => this.engine.startOnlineRoomMatch());
        hostBox.querySelector('#btn-room-leave')?.addEventListener('click', () => this.engine.leaveOnlineRoom());
      } else {
        hostBox.innerHTML = '';
      }
    }
  }

  private buildStaticMatchShell() {
    this.matchEl.innerHTML = `
      <div class="zone-vignette hidden" id="zone-vig"></div>
      <div class="damage-vignette" id="dmg-vig" style="opacity:0"></div>
      <div class="scope-overlay hidden" id="scope-el">
        <div class="scope-line-h"></div>
        <div class="scope-line-v"></div>
      </div>

      <div class="crosshair" id="crosshair">
        <div class="ch-dot"></div>
        <div class="ch-arm ch-top"></div>
        <div class="ch-arm ch-bot"></div>
        <div class="ch-arm ch-left"></div>
        <div class="ch-arm ch-right"></div>
      </div>
      <div class="hit-marker hidden" id="hit-marker"></div>
      <div id="dmg-nums-layer"></div>

      <div class="hud-top-left">
        <div class="minimap-wrap" id="minimap-wrap" title="Click / M for tactical map">
          <canvas class="minimap-canvas" id="minimap-canvas" width="200" height="200"></canvas>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="cs-scoreboard hidden" id="cs-board">
          <span class="team-agni" id="cs-agni">0</span>
          <span id="cs-round">R1</span>
          <span class="team-vayu" id="cs-vayu">0</span>
        </div>
        <div class="banner-toast hidden" id="banner-toast"></div>
      </div>

      <div class="hud-top-right">
        <div class="hud-chips">
          <div class="hud-chip" id="chip-fps" style="color:#6df28d">60 FPS</div>
          <div class="hud-chip" id="chip-alive">ALIVE 24</div>
          <div class="hud-chip" id="chip-kills">K 0</div>
          <div class="hud-chip" id="chip-zone">22s</div>
          <button class="icon-btn" id="btn-buy-quick" title="Buy Menu (B)">🛒</button>
          <button class="icon-btn" id="btn-pause" title="Pause (Esc)">⏸</button>
        </div>
        <div class="kill-feed" id="kill-feed"></div>
      </div>

      <button class="center-action-btn hidden" id="btn-center-action">EJECT</button>
      <div class="loot-prompt hidden" id="loot-prompt"></div>

      <div class="hud-bottom">
        <div class="bars-row">
          <div class="hp-bar-wrap">
            <div class="bar-track thin"><div class="bar-fill-armor" id="bar-armor" style="width:0%"></div></div>
            <div class="bar-track"><div class="bar-fill-hp" id="bar-hp" style="width:100%"></div></div>
          </div>
          <div class="hp-text" id="hp-text">100/100</div>
        </div>
        <div class="weapons-row">
          <button class="weapon-card" id="wslot-0"><div class="w-name">EMPTY</div><div class="w-ammo">—</div></button>
          <button class="weapon-card" id="wslot-1"><div class="w-name">ASTRA</div><div class="w-ammo">15/60</div></button>
          <button class="weapon-card" id="wslot-2"><div class="w-name">TALWAR</div><div class="w-ammo">∞</div></button>
          <button class="util-badge" id="btn-kavach-hud">🛡 <span id="kavach-cnt">2</span></button>
          <button class="util-badge med" id="btn-med-hud">✚ <span id="med-cnt">1</span></button>
        </div>
      </div>

      <div class="pc-hint" id="pc-hint">WASD Move · Shift Sprint · Mouse Aim/Fire · RMB ADS · Q Kavach · H Medkit · R Reload · M Map · Esc Pause</div>
    `;

    const mm = this.matchEl.querySelector('#minimap-canvas') as HTMLCanvasElement;
    this.minimapCtx = mm.getContext('2d');
    this.matchEl.querySelector('#minimap-wrap')?.addEventListener('click', () => this.engine.toggleMap());
    this.matchEl.querySelector('#btn-pause')?.addEventListener('click', () => this.engine.togglePause());
    this.matchEl.querySelector('#btn-buy-quick')?.addEventListener('click', () => this.engine.toggleBuyMenu());
    this.matchEl.querySelector('#btn-center-action')?.addEventListener('click', () => {
      const s = this.lastSnap;
      if (!s) return;
      if (s.local?.pose === 'aircraft') this.engine.ejectFromAircraft();
      else if (s.local?.pose === 'parachute') this.engine.input.triggerJump();
      else if (s.spectating) this.engine.cycleSpectate();
    });
    this.matchEl.querySelector('#loot-prompt')?.addEventListener('click', () => this.engine.input.triggerInteract());
    this.matchEl.querySelector('#wslot-0')?.addEventListener('click', () => this.engine.input.triggerSlot(0));
    this.matchEl.querySelector('#wslot-1')?.addEventListener('click', () => this.engine.input.triggerSlot(1));
    this.matchEl.querySelector('#wslot-2')?.addEventListener('click', () => this.engine.input.triggerSlot(2));
    this.matchEl.querySelector('#btn-kavach-hud')?.addEventListener('click', () => this.engine.input.triggerKavachTap());
    this.matchEl.querySelector('#btn-med-hud')?.addEventListener('click', () => this.engine.input.triggerMedkit());
  }

  private buildTouchControls() {
    this.touchEl.innerHTML = `
      <div class="touch-look-zone" id="touch-look"></div>
      <div class="joystick-zone" id="joy-zone"><div class="joystick-knob" id="joy-knob"></div></div>
      <button class="t-btn t-fire-left" id="t-fire-l">FIRE</button>
      <div class="touch-cluster">
        <button class="t-btn t-fire" id="t-fire">FIRE</button>
        <button class="t-btn t-ads" id="t-ads">ADS</button>
        <button class="t-btn t-jump" id="t-jump">JUMP</button>
        <button class="t-btn t-crouch" id="t-crouch">CRO</button>
        <button class="t-btn t-reload" id="t-reload">RLD</button>
        <button class="t-btn t-kavach" id="t-kavach">WALL</button>
        <button class="t-btn t-med" id="t-med">MED</button>
      </div>
    `;

    const joyZone = this.touchEl.querySelector('#joy-zone') as HTMLElement;
    const joyKnob = this.touchEl.querySelector('#joy-knob') as HTMLElement;
    joyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.joyActiveId = e.pointerId;
      const r = joyZone.getBoundingClientRect();
      this.joyOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      joyZone.setPointerCapture(e.pointerId);
      this.updateJoy(e.clientX, e.clientY, joyKnob);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyActiveId) this.updateJoy(e.clientX, e.clientY, joyKnob);
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId === this.joyActiveId) {
        this.joyActiveId = null;
        joyKnob.style.transform = 'translate(0, 0)';
        this.engine.input.setTouchMove(0, 0, false);
      }
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);

    // Right swipe look area
    const lookZone = this.touchEl.querySelector('#touch-look') as HTMLElement;
    lookZone.addEventListener('pointerdown', (e) => {
      if (e.target !== lookZone) return;
      this.lookActiveId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
      lookZone.setPointerCapture(e.pointerId);
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.lookActiveId) {
        const dx = e.clientX - this.lookLast.x;
        const dy = e.clientY - this.lookLast.y;
        this.lookLast = { x: e.clientX, y: e.clientY };
        this.engine.input.addTouchLook(dx, dy);
      }
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookActiveId) this.lookActiveId = null;
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    // Action buttons
    const bindHold = (sel: string, fn: (down: boolean) => void) => {
      const btn = this.touchEl.querySelector(sel);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.audio.unlock();
        fn(true);
      });
      btn.addEventListener('pointerup', () => fn(false));
      btn.addEventListener('pointercancel', () => fn(false));
      btn.addEventListener('pointerleave', () => fn(false));
    };

    bindHold('#t-fire', (d) => this.engine.input.setTouchFire(d));
    bindHold('#t-fire-l', (d) => this.engine.input.setTouchFire(d));
    this.touchEl.querySelector('#t-ads')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.input.toggleTouchAds();
    });
    this.touchEl.querySelector('#t-jump')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.input.triggerJump();
    });
    this.touchEl.querySelector('#t-crouch')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.input.triggerCrouch();
    });
    this.touchEl.querySelector('#t-reload')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.input.triggerReload();
    });
    bindHold('#t-kavach', (d) => this.engine.input.setKavachHold(d));
    this.touchEl.querySelector('#t-med')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.input.triggerMedkit();
    });
  }

  private updateJoy(x: number, y: number, knob: HTMLElement) {
    const maxR = 46;
    let dx = x - this.joyOrigin.x;
    let dy = y - this.joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / maxR;
    const ny = -dy / maxR;
    const sprint = dist > maxR * 0.78 && ny > 0.35;
    this.engine.input.setTouchMove(nx, ny, sprint);
  }

  private refreshMatchHud(snap: HudSnapshot) {
    const local = snap.local;
    this.matchEl.querySelector('#pc-hint')?.classList.toggle('hidden', snap.isMobileUi);
    this.touchEl.querySelector('#t-fire-l')?.classList.toggle('hidden', !snap.profile.settings.leftFireButton);
    this.matchEl.querySelector('#btn-buy-quick')?.classList.toggle('hidden', snap.mode !== 'clash');

    // Scoreboard
    const cs = this.matchEl.querySelector('#cs-board')!;
    cs.classList.toggle('hidden', snap.mode !== 'clash' || !snap.round);
    if (snap.round) {
      this.matchEl.querySelector('#cs-agni')!.textContent = `AGNI ${snap.round.agniWins} (${snap.agniAlive})`;
      this.matchEl.querySelector('#cs-vayu')!.textContent = `(${snap.vayuAlive}) ${snap.round.vayuWins} VAYU`;
      this.matchEl.querySelector('#cs-round')!.textContent = `R${snap.round.roundNumber}`;
    }

    // Banner
    const b = this.matchEl.querySelector('#banner-toast')!;
    b.classList.toggle('hidden', !snap.bannerText);
    if (snap.bannerText) b.textContent = snap.bannerText;

    // Top right chips
    const fpsChip = this.matchEl.querySelector('#chip-fps');
    if (fpsChip) fpsChip.textContent = `${snap.fps} FPS`;
    this.matchEl.querySelector('#chip-alive')!.textContent = `ALIVE ${snap.aliveCount}`;
    this.matchEl.querySelector('#chip-kills')!.textContent = `K ${local?.kills ?? 0}`;
    const zChip = this.matchEl.querySelector('#chip-zone')!;
    zChip.textContent = `${Math.ceil(snap.matchTimer)}s`;
    zChip.classList.toggle('zone-warn', snap.inZoneDanger || snap.zone.shrinking);

    // Kill feed (only touch DOM when entries change)
    const kfKey = snap.killFeed.map((k) => k.id).join(',');
    if (kfKey !== this.lastKillFeedKey) {
      this.lastKillFeedKey = kfKey;
      const kfEl = this.matchEl.querySelector('#kill-feed')!;
      kfEl.innerHTML = snap.killFeed
        .map(
          (k) => `<div class="kf-row">${escapeHtml(k.killerName)} <span style="color:#ffb32b">[${k.weaponName}]</span> ${escapeHtml(k.victimName)}${k.headshot ? '<span class="kf-hs">HS</span>' : ''}</div>`
        )
        .join('');
    }

    // Vignettes & scope
    this.matchEl.querySelector('#zone-vig')?.classList.toggle('hidden', !snap.inZoneDanger);
    (this.matchEl.querySelector('#dmg-vig') as HTMLElement).style.opacity = String(snap.damageFlash);
    this.matchEl.querySelector('#scope-el')?.classList.toggle('hidden', !snap.isScoped);

    // Crosshair dynamic spread
    const ch = this.matchEl.querySelector('#crosshair') as HTMLElement;
    ch.classList.toggle('hidden', snap.isScoped || local?.pose === 'aircraft');
    const sp = `${snap.crosshairSpread.toFixed(1)}px`;
    (ch.querySelector('.ch-top') as HTMLElement).style.transform = `translateY(-${sp})`;
    (ch.querySelector('.ch-bot') as HTMLElement).style.transform = `translateY(${sp})`;
    (ch.querySelector('.ch-left') as HTMLElement).style.transform = `translateX(-${sp})`;
    (ch.querySelector('.ch-right') as HTMLElement).style.transform = `translateX(${sp})`;

    const hm = this.matchEl.querySelector('#hit-marker')!;
    hm.classList.toggle('hidden', snap.hitMarkerTimer <= 0);
    hm.classList.toggle('hs', snap.hitMarkerHeadshot);

    // Floating damage numbers (skip DOM write when empty)
    const dmgKey = snap.floatingDamages.length === 0 ? '' : snap.floatingDamages.map((d) => `${d.id}:${d.y.toFixed(0)}`).join(',');
    if (dmgKey !== this.lastDmgKey) {
      this.lastDmgKey = dmgKey;
      const dLayer = this.matchEl.querySelector('#dmg-nums-layer')!;
      dLayer.innerHTML = snap.floatingDamages
        .map(
          (d) => `<div class="dmg-num ${d.headshot ? 'hs' : ''}" style="left:${d.x}%;top:${d.y}%;opacity:${Math.min(1, d.life * 2)}">${d.amount}</div>`
        )
        .join('');
    }

    // Center action button (Eject / Open Chute / Next Spectate)
    const ca = this.matchEl.querySelector('#btn-center-action')!;
    if (local?.pose === 'aircraft') {
      ca.classList.remove('hidden');
      ca.textContent = 'EJECT [F]';
    } else if (local?.pose === 'parachute' && !local.chuteOpen && !local.grounded) {
      ca.classList.remove('hidden');
      ca.textContent = 'OPEN CHUTE [SPACE]';
    } else if (snap.spectating) {
      ca.classList.remove('hidden');
      ca.textContent = `SPECTATING ${snap.spectateName} · NEXT`;
    } else {
      ca.classList.add('hidden');
    }

    // Loot prompt (only update DOM when nearby item changes)
    const lootKey = snap.nearbyLoot && local?.alive ? snap.nearbyLoot.id : '';
    if (lootKey !== this.lastLootKey) {
      this.lastLootKey = lootKey;
      const lp = this.matchEl.querySelector('#loot-prompt')!;
      if (snap.nearbyLoot && local?.alive) {
        lp.classList.remove('hidden');
        const l = snap.nearbyLoot;
        const lbl =
          l.kind === 'weapon' && l.weaponId
            ? WEAPONS[l.weaponId].name
            : l.kind === 'kavach'
            ? `Kavach Wall ×${l.amount}`
            : l.kind === 'medkit'
            ? `Medkit ×${l.amount}`
            : `${l.kind.toUpperCase()} Lv.${l.tier ?? 1}`;
        lp.textContent = `[E] PICKUP ${lbl}`;
      } else {
        lp.classList.add('hidden');
      }
    }

    // Bottom bars & weapon slots
    if (local) {
      (this.matchEl.querySelector('#bar-hp') as HTMLElement).style.width = `${(local.hp / local.maxHp) * 100}%`;
      const armorPct = local.maxArmor > 0 ? (local.armor / local.maxArmor) * 100 : 0;
      (this.matchEl.querySelector('#bar-armor') as HTMLElement).style.width = `${armorPct}%`;
      this.matchEl.querySelector('#hp-text')!.textContent = `${Math.ceil(local.hp)}/${local.maxHp}`;

      for (const idx of [0, 1, 2] as const) {
        const btn = this.matchEl.querySelector(`#wslot-${idx}`)!;
        const sl = local.slots[idx];
        btn.classList.toggle('active', local.activeSlot === idx);
        if (sl) {
          const w = WEAPONS[sl.weaponId];
          btn.querySelector('.w-name')!.textContent = w.shortName;
          btn.querySelector('.w-ammo')!.textContent =
            local.reloading && local.activeSlot === idx
              ? `${Math.round(local.reloadProgress * 100)}%`
              : w.magSize === 0
              ? '∞'
              : `${sl.ammoInMag}/${sl.ammoReserve}`;
        } else {
          btn.querySelector('.w-name')!.textContent = 'EMPTY';
          btn.querySelector('.w-ammo')!.textContent = '—';
        }
      }
      this.matchEl.querySelector('#kavach-cnt')!.textContent = String(local.kavachWalls);
      this.matchEl.querySelector('#med-cnt')!.textContent = String(local.medkits);
    }

    this.drawMinimap(snap, this.minimapCtx, 200);
  }

  private drawMinimap(snap: HudSnapshot, ctx: CanvasRenderingContext2D | null, size: number) {
    if (!ctx) return;
    const half = snap.map.boundsHalf;
    const scale = size / (half * 2);
    const toX = (x: number) => size * 0.5 + x * scale;
    const toY = (z: number) => size * 0.5 + z * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = snap.mode === 'br' ? '#124f68' : '#3a2d21';
    ctx.fillRect(0, 0, size, size);

    if (snap.mode === 'br') {
      ctx.fillStyle = '#3d7d3f';
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, (half - 16) * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Roads
    ctx.strokeStyle = 'rgba(210, 185, 140, 0.72)';
    ctx.lineWidth = Math.max(1.5, 4 * scale);
    for (const r of snap.map.roads) {
      ctx.beginPath();
      ctx.moveTo(toX(r.x1), toY(r.z1));
      ctx.lineTo(toX(r.x2), toY(r.z2));
      ctx.stroke();
    }

    // POI Labels (crisp dark halo on expanded map; skip on tiny CS minimap to avoid crowding)
    if (size > 250 || snap.mode === 'br') {
      ctx.font = size > 250 ? 'bold 12px sans-serif' : 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = size > 250 ? 3 : 2.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (const p of snap.map.pois) {
        const label = size > 250 ? p.name.toUpperCase() : p.name.split(' ')[0].toUpperCase();
        ctx.strokeText(label, toX(p.x), toY(p.z));
        ctx.fillText(label, toX(p.x), toY(p.z));
      }
    }

    // Next safe zone (white)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toX(snap.zone.targetCenter.x), toY(snap.zone.targetCenter.z), Math.max(1, snap.zone.targetRadius * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Current zone (cyan)
    ctx.strokeStyle = '#29c8ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(toX(snap.zone.currentCenter.x), toY(snap.zone.currentCenter.z), Math.max(1, snap.zone.currentRadius * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Gunfire blips
    for (const b of snap.gunfireBlips) {
      ctx.fillStyle = `rgba(255, 70, 50, ${Math.min(1, b.life)})`;
      ctx.beginPath();
      ctx.arc(toX(b.x), toY(b.z), size > 250 ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Allies (Clash Squad)
    const local = snap.local;
    if (local) {
      for (const c of snap.allCombatants) {
        if (!c.alive || c.isLocal) continue;
        if (snap.mode === 'clash' && c.team === local.team) {
          ctx.fillStyle = '#38e8ff';
          ctx.beginPath();
          ctx.arc(toX(c.pos.x), toY(c.pos.z), 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Local player arrow
      const px = toX(local.pos.x);
      const py = toY(local.pos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-local.yaw + Math.PI);
      ctx.fillStyle = '#ffd24c';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private renderModals(snap: HudSnapshot) {
    if (this.settingsOpen) {
      const s = snap.profile.settings;
      this.modalEl.classList.remove('hidden');
      if (this.modalEl.dataset.modal !== 'settings') {
        this.modalEl.dataset.modal = 'settings';
        this.modalEl.innerHTML = `
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">SETTINGS</h2>
              <button class="icon-btn" id="close-settings">✕</button>
            </div>
            <div class="settings-grid">
              <div class="setting-row">
                <span>Controls</span>
                <select id="set-ctrl">
                  <option value="auto" ${s.controlMode === 'auto' ? 'selected' : ''}>Auto Detect</option>
                  <option value="pc" ${s.controlMode === 'pc' ? 'selected' : ''}>PC (Mouse + KB)</option>
                  <option value="mobile" ${s.controlMode === 'mobile' ? 'selected' : ''}>Mobile (Touch)</option>
                </select>
              </div>
              <div class="setting-row">
                <span>Graphics Quality</span>
                <select id="set-qual">
                  <option value="auto" ${s.quality === 'auto' ? 'selected' : ''}>Auto (120 FPS Turbo)</option>
                  <option value="turbo" ${s.quality === 'turbo' ? 'selected' : ''}>120 FPS Turbo (Max FPS)</option>
                  <option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low (Battery Saver)</option>
                  <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium (Shadows)</option>
                  <option value="high" ${s.quality === 'high' ? 'selected' : ''}>High (Ultra HD)</option>
                </select>
              </div>
              <div class="setting-row">
                <span>Look Sensitivity (<span id="lbl-sens">${s.lookSensitivity.toFixed(1)}</span>)</span>
                <input type="range" id="set-sens" min="0.4" max="2.2" step="0.1" value="${s.lookSensitivity}" />
              </div>
              <div class="setting-row">
                <span>Master Volume (<span id="lbl-vol">${Math.round(s.masterVolume * 100)}</span>%)</span>
                <input type="range" id="set-vol" min="0" max="1" step="0.01" value="${s.masterVolume}" />
              </div>
              <div class="setting-row"><span>Aim Assist (Mobile)</span><input type="checkbox" id="set-aa" ${s.aimAssist ? 'checked' : ''} /></div>
              <div class="setting-row"><span>Auto Pickup Loot</span><input type="checkbox" id="set-ap" ${s.autoPickup ? 'checked' : ''} /></div>
              <div class="setting-row"><span>Left Fire Button (Mobile)</span><input type="checkbox" id="set-lf" ${s.leftFireButton ? 'checked' : ''} /></div>
              <div class="setting-row"><span>Mute Audio</span><input type="checkbox" id="set-mute" ${s.muted ? 'checked' : ''} /></div>
              <div class="setting-row">
                <span>Custom WS Server</span>
                <input type="text" id="set-url" placeholder="ws://localhost:8080" value="${escapeHtml(s.serverUrl)}" />
              </div>
            </div>
          </div>
        `;
        this.modalEl.querySelector('#close-settings')?.addEventListener('click', () => {
          this.settingsOpen = false;
          this.modalEl.dataset.modal = '';
          if (this.lastSnap?.phase === 'lobby') {
            this.renderLobby(this.lastSnap);
          }
          if (this.lastSnap) this.renderModals(this.lastSnap);
        });
        this.modalEl.querySelector('#set-ctrl')?.addEventListener('change', (e) => this.engine.patchSettings({ controlMode: (e.target as HTMLSelectElement).value as ControlMode }));
        this.modalEl.querySelector('#set-qual')?.addEventListener('change', (e) => this.engine.patchSettings({ quality: (e.target as HTMLSelectElement).value as QualityPreset }));
        this.modalEl.querySelector('#set-sens')?.addEventListener('input', (e) => {
          const val = Number((e.target as HTMLInputElement).value);
          const lbl = this.modalEl.querySelector('#lbl-sens');
          if (lbl) lbl.textContent = val.toFixed(1);
          this.engine.patchSettings({ lookSensitivity: val });
        });
        this.modalEl.querySelector('#set-vol')?.addEventListener('input', (e) => {
          const val = Number((e.target as HTMLInputElement).value);
          const lbl = this.modalEl.querySelector('#lbl-vol');
          if (lbl) lbl.textContent = String(Math.round(val * 100));
          this.engine.patchSettings({ masterVolume: val });
        });
        this.modalEl.querySelector('#set-aa')?.addEventListener('change', (e) => this.engine.patchSettings({ aimAssist: (e.target as HTMLInputElement).checked }));
        this.modalEl.querySelector('#set-ap')?.addEventListener('change', (e) => this.engine.patchSettings({ autoPickup: (e.target as HTMLInputElement).checked }));
        this.modalEl.querySelector('#set-lf')?.addEventListener('change', (e) => this.engine.patchSettings({ leftFireButton: (e.target as HTMLInputElement).checked }));
        this.modalEl.querySelector('#set-mute')?.addEventListener('change', (e) => this.engine.patchSettings({ muted: (e.target as HTMLInputElement).checked }));
        this.modalEl.querySelector('#set-url')?.addEventListener('change', (e) => this.engine.patchSettings({ serverUrl: (e.target as HTMLInputElement).value }));
      }
      return;
    }

    if (snap.phase === 'ended' && snap.summary) {
      const m = snap.summary;
      this.modalEl.classList.remove('hidden');
      if (this.modalEl.dataset.modal !== 'ended') {
        this.modalEl.dataset.modal = 'ended';
        this.modalEl.innerHTML = `
          <div class="modal-card" style="text-align:center">
            <div style="font-size:12px;letter-spacing:0.2em;color:var(--muted)">${m.mode === 'br' ? 'CLASSIC BATTLE ROYALE' : 'CLASH SQUAD 4v4'}</div>
            <h2 class="modal-title" style="font-size:30px;margin-top:4px;color:${m.won ? '#ffd24c' : '#ff5e52'}">
              ${m.won ? 'AGNI CHAMPION!' : m.mode === 'br' ? `RANK #${m.rank}/${m.totalCombatants}` : 'DEFEAT'}
            </h2>
            <div class="summary-stats">
              <div class="sum-box"><div class="sum-val">${m.kills}</div><div class="sum-lbl">Eliminations</div></div>
              <div class="sum-box"><div class="sum-val">${m.damage}</div><div class="sum-lbl">Damage</div></div>
              <div class="sum-box"><div class="sum-val">${m.headshots}</div><div class="sum-lbl">Headshots</div></div>
              <div class="sum-box"><div class="sum-val">${m.survivalTime}s</div><div class="sum-lbl">Survived</div></div>
              <div class="sum-box"><div class="sum-val">+${m.xpEarned}</div><div class="sum-lbl">XP</div></div>
              <div class="sum-box"><div class="sum-val">+${m.coinsEarned}</div><div class="sum-lbl">Coins</div></div>
            </div>
            <div class="sub-actions">
              <button class="deploy-btn" style="padding:12px" id="btn-play-again">PLAY AGAIN</button>
              <button class="ghost-btn" id="btn-back-lobby">LOBBY</button>
            </div>
          </div>
        `;
        this.modalEl.querySelector('#btn-play-again')?.addEventListener('click', () => this.engine.startLocalMatch(m.mode));
        this.modalEl.querySelector('#btn-back-lobby')?.addEventListener('click', () => this.engine.enterLobby());
      }
      return;
    }

    if (snap.buyOpen && snap.mode === 'clash' && snap.local) {
      this.modalEl.classList.remove('hidden');
      const cash = snap.local.cash;
      if (this.modalEl.dataset.modal !== 'buy') {
        this.modalEl.dataset.modal = 'buy';
        this.modalEl.innerHTML = `
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">ARMORY · <span id="buy-cash" style="color:#30d158">$${cash}</span></h2>
              <button class="ghost-btn" style="flex:0 0 auto" id="btn-close-buy">DONE</button>
            </div>
            <div class="shop-grid">
              ${CLASH_SHOP_ITEMS.map(
                (item) => `
                <button class="shop-item" data-buy="${item.id}" data-price="${item.price}">
                  <div style="font-weight:800;font-size:13px">${item.label}</div>
                  <div style="font-size:10px;color:var(--muted);margin-top:2px">${item.desc}</div>
                  <div class="shop-price">$${item.price}</div>
                </button>`
              ).join('')}
            </div>
          </div>
        `;
        this.modalEl.querySelector('#btn-close-buy')?.addEventListener('click', () => this.engine.toggleBuyMenu());
        this.modalEl.querySelectorAll('[data-buy]').forEach((el) => {
          el.addEventListener('click', () => this.engine.buyShopItem((el as HTMLElement).dataset.buy!));
        });
      }
      const cashEl = this.modalEl.querySelector('#buy-cash');
      if (cashEl) cashEl.textContent = `$${cash}`;
      this.modalEl.querySelectorAll('.shop-item').forEach((el) => {
        const price = Number((el as HTMLElement).dataset.price ?? 0);
        (el as HTMLButtonElement).disabled = cash < price || snap.phase !== 'buy';
      });
      return;
    }

    if (snap.mapOpen) {
      this.modalEl.classList.remove('hidden');
      if (this.modalEl.dataset.modal !== 'map') {
        this.modalEl.dataset.modal = 'map';
        this.modalEl.innerHTML = `
          <div class="modal-card" style="text-align:center">
            <div class="modal-header">
              <h2 class="modal-title">${escapeHtml(snap.map.name)}</h2>
              <button class="icon-btn" id="close-map">✕</button>
            </div>
            <canvas class="full-map-canvas" id="full-map-canvas" width="440" height="440"></canvas>
          </div>
        `;
        this.fullMapCtx = (this.modalEl.querySelector('#full-map-canvas') as HTMLCanvasElement).getContext('2d');
        this.modalEl.querySelector('#close-map')?.addEventListener('click', () => this.engine.toggleMap());
      }
      this.drawMinimap(snap, this.fullMapCtx, 440);
      return;
    }

    if (snap.paused) {
      this.modalEl.classList.remove('hidden');
      if (this.modalEl.dataset.modal !== 'pause') {
        this.modalEl.dataset.modal = 'pause';
        this.modalEl.innerHTML = `
          <div class="modal-card" style="text-align:center;max-width:340px">
            <h2 class="modal-title" style="margin-bottom:14px">PAUSED</h2>
            <div style="display:flex;flex-direction:column;gap:8px">
              <button class="deploy-btn" style="padding:12px" id="btn-resume">RESUME</button>
              <button class="ghost-btn" id="btn-pause-settings">SETTINGS</button>
              <button class="ghost-btn" id="btn-pause-fs">FULLSCREEN</button>
              <button class="ghost-btn" id="btn-quit">QUIT TO LOBBY</button>
            </div>
          </div>
        `;
        this.modalEl.querySelector('#btn-resume')?.addEventListener('click', () => this.engine.resumeGame());
        this.modalEl.querySelector('#btn-pause-settings')?.addEventListener('click', () => {
          this.settingsOpen = true;
          this.renderModals(this.lastSnap ?? snap);
        });
        this.modalEl.querySelector('#btn-pause-fs')?.addEventListener('click', () => this.toggleFullscreen());
        this.modalEl.querySelector('#btn-quit')?.addEventListener('click', () => this.engine.enterLobby());
      }
      return;
    }

    this.modalEl.dataset.modal = '';
    this.modalEl.classList.add('hidden');
  }

  private toggleFullscreen() {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (m) =>
    m === '&' ? '&amp;' : m === '<' ? '&lt;' : m === '>' ? '&gt;' : m === '"' ? '&quot;' : '&#39;'
  );
}
