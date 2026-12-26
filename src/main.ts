import './styles/game.css';
import { GameEngine } from './core/GameEngine';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

let hud: HudController | null = null;
const engine = new GameEngine(canvas, (snap) => {
  hud?.update(snap);
});
hud = new HudController(hudRoot, engine);
engine.syncHud();

// Expose minimal debug hook cleanly without interfering with gameplay
(window as unknown as { __agni?: GameEngine }).__agni = engine;
