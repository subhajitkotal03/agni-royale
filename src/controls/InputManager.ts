import type { ControlMode } from '@shared/types';

export interface PlayerInput {
  moveX: number; // +1 right, -1 left
  moveY: number; // +1 forward, -1 back
  lookDeltaX: number;
  lookDeltaY: number;
  firing: boolean;
  ads: boolean;
  sprinting: boolean;
  jumping: boolean;
  crouchPressed: boolean;
  reloadPressed: boolean;
  interactPressed: boolean;
  kavachTap: boolean;
  kavachHolding: boolean;
  medkitPressed: boolean;
  slotRequest: 0 | 1 | 2 | null;
  mapToggle: boolean;
  buyToggle: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseFire = false;
  private mouseAds = false;
  private lookDx = 0;
  private lookDy = 0;
  private pointerLocked = false;

  // One-shot latches cleared each frame
  private jumpLatch = false;
  private crouchLatch = false;
  private reloadLatch = false;
  private interactLatch = false;
  private kavachTapLatch = false;
  private kavachHold = false;
  private medkitLatch = false;
  private slotLatch: 0 | 1 | 2 | null = null;
  private mapToggleLatch = false;
  private buyToggleLatch = false;

  // Mobile virtual input state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchFire = false;
  private touchAds = false;

  public isMobileUiActive = false;
  private controlMode: ControlMode = 'auto';
  private onPauseRequest: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, onPauseRequest?: () => void) {
    this.onPauseRequest = onPauseRequest ?? null;
    this.bindEvents();
    this.recomputeMobileMode();
  }

  public setControlMode(mode: ControlMode) {
    this.controlMode = mode;
    this.recomputeMobileMode();
  }

  public recomputeMobileMode() {
    if (this.controlMode === 'mobile') {
      this.isMobileUiActive = true;
    } else if (this.controlMode === 'pc') {
      this.isMobileUiActive = false;
    } else {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      this.isMobileUiActive = coarse || (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
    }
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public requestPointerLock() {
    if (this.isMobileUiActive) return;
    try {
      const maybePromise = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore browser pointer lock rejection (missing user gesture / focus change)
        });
      }
    } catch {
      // Ignore pointer lock rejection on restricted frames
    }
  }

  public releasePointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  // Mobile touch bridge methods called by HudController
  public setTouchMove(x: number, y: number, sprint: boolean) {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprint = sprint;
  }

  public addTouchLook(dx: number, dy: number) {
    this.lookDx += dx;
    this.lookDy += dy;
  }

  public setTouchFire(active: boolean) {
    this.touchFire = active;
  }

  public toggleTouchAds() {
    this.touchAds = !this.touchAds;
  }

  public setTouchAds(active: boolean) {
    this.touchAds = active;
  }

  public triggerJump() {
    this.jumpLatch = true;
  }

  public triggerCrouch() {
    this.crouchLatch = true;
  }

  public triggerReload() {
    this.reloadLatch = true;
  }

  public triggerInteract() {
    this.interactLatch = true;
  }

  public triggerKavachTap() {
    this.kavachTapLatch = true;
  }

  public setKavachHold(active: boolean) {
    if (this.kavachHold && !active) {
      this.kavachTapLatch = true;
    }
    this.kavachHold = active;
  }

  public triggerMedkit() {
    this.medkitLatch = true;
  }

  public triggerSlot(slot: 0 | 1 | 2) {
    this.slotLatch = slot;
  }

  public triggerMapToggle() {
    this.mapToggleLatch = true;
  }

  public triggerBuyToggle() {
    this.buyToggleLatch = true;
  }

  public consume(): PlayerInput {
    let mx = this.touchMoveX;
    let my = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;

    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const input: PlayerInput = {
      moveX: mx,
      moveY: my,
      lookDeltaX: this.lookDx,
      lookDeltaY: this.lookDy,
      firing: this.mouseFire || this.touchFire,
      ads: this.mouseAds || this.touchAds,
      sprinting: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint,
      jumping: this.jumpLatch || this.keys.has('Space'),
      crouchPressed: this.crouchLatch,
      reloadPressed: this.reloadLatch,
      interactPressed: this.interactLatch,
      kavachTap: this.kavachTapLatch,
      kavachHolding: this.kavachHold,
      medkitPressed: this.medkitLatch,
      slotRequest: this.slotLatch,
      mapToggle: this.mapToggleLatch,
      buyToggle: this.buyToggleLatch,
    };

    this.lookDx = 0;
    this.lookDy = 0;
    this.jumpLatch = false;
    this.crouchLatch = false;
    this.reloadLatch = false;
    this.interactLatch = false;
    this.kavachTapLatch = false;
    this.medkitLatch = false;
    this.slotLatch = null;
    this.mapToggleLatch = false;
    this.buyToggleLatch = false;
    return input;
  }

  public resetHeld() {
    this.keys.clear();
    this.mouseFire = false;
    this.mouseAds = false;
    this.touchFire = false;
    this.touchAds = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.kavachHold = false;
  }

  private bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'Space') this.jumpLatch = true;
        if (e.code === 'KeyC' || e.code === 'ControlLeft') this.crouchLatch = true;
        if (e.code === 'KeyR') this.reloadLatch = true;
        if (e.code === 'KeyE' || e.code === 'KeyF') this.interactLatch = true;
        if (e.code === 'KeyQ' || e.code === 'Digit4') this.kavachHold = true;
        if (e.code === 'KeyH' || e.code === 'Digit5') this.medkitLatch = true;
        if (e.code === 'Digit1') this.slotLatch = 0;
        if (e.code === 'Digit2') this.slotLatch = 1;
        if (e.code === 'Digit3') this.slotLatch = 2;
        if (e.code === 'KeyM' || e.code === 'Tab') this.mapToggleLatch = true;
        if (e.code === 'KeyB') this.buyToggleLatch = true;
        if (e.code === 'Escape') this.onPauseRequest?.();
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyQ' || e.code === 'Digit4') {
        if (this.kavachHold) {
          this.kavachTapLatch = true;
          this.kavachHold = false;
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.lookDx += e.movementX;
        this.lookDy += e.movementY;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isMobileUiActive) return;
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.mouseAds = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 2) this.mouseAds = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) {
        this.mouseFire = false;
        this.mouseAds = false;
      }
    });

    window.addEventListener('blur', () => this.resetHeld());
    window.addEventListener('resize', () => this.recomputeMobileMode());
  }
}
