// The screenshot scenes behind ?shot=start|play|end. Each stages a real
// moment of this game from a fresh seeded world: the title hover, a crate
// run lined up over the second cabin's pad, and the rescue-complete finale.
// The play scene is flown with the real physics (cruise high over the spires,
// then settle until the drop guide predicts a perfect landing) and the
// mission numbers are set to a plausible mid-run state, so the frame is
// exactly what a good player sees. Same seed, same frame, every time.
import { clamp, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { tx: 0, ty: 0, drop: false };

function placeHeli(state, x, y, vx, vy, carrying) {
  const h = state.heli;
  h.x = x; h.y = y; h.vx = vx; h.vy = vy;
  h.carrying = !!carrying;
  h.dead = false;
  h.grounded = false;
  h.invulnerable = 0;
  h.face = vx < 0 ? -1 : 1;
  h.tilt = clamp(vx * 0.0006, -0.3, 0.3);
}

/** One autopilot step steering the helicopter toward (tx,ty). */
function pilotStep(world, targetX, targetY) {
  const h = world.state.heli;
  const dx = targetX - h.x;
  const dy = targetY - h.y;
  const desiredVx = clamp(dx * 1.1, -280, 280);
  const desiredVy = clamp(dy * 1.8, -160, 180);
  let tx = clamp(((desiredVx - h.vx) / 220) + dx * 0.0012, -1, 1);
  let ty = 0;
  if (desiredVy < h.vy - 28) ty = clamp((desiredVy - h.vy) / 200, -1, -0.25);
  else if (desiredVy > h.vy + 30) ty = clamp((desiredVy - h.vy) / 220, 0.2, 1);
  if (Math.abs(dx) < 14 && Math.abs(h.vx) < 26) tx = clamp(-h.vx / 200, -0.5, 0.5);
  world.step(STEP, { tx, ty, drop: false }, false);
}

function stageStart(world) {
  world.reset();
  for (let i = 0; i < 2.2 / STEP; i += 1) world.step(STEP, null, true);
  const s = world.state;
  const cabin = s.cabins[0];
  // Helicopter clear of the title panel, over the first cabin's pad, crate
  // slung below, beacon country ahead — a poster frame for the title.
  placeHeli(s, cabin.padX + 115, cabin.padY - 318, 130, 12, true);
  s.heli.cargoSwing = 0.18;
  s.cameraX = clamp(cabin.padX - 1000, 0, 5200 - 1280);
  s.timeLeft = 180;
  s.message = '';
  s.messageTimer = 0;
  return { screen: SCREEN_TITLE, best: 7850 };
}

function stagePlay(world) {
  world.reset();
  const s = world.state;
  const target = s.cabins[1];
  // Cruise east over the spires toward the second cabin, then settle above
  // its pad until the predicted crate landing is dead centre.
  let lined = false;
  for (let i = 0; i < 14 / STEP && !s.over; i += 1) {
    const h = s.heli;
    const overPad = Math.abs(h.x - target.padX) < 130 && h.y < target.padY - 150;
    pilotStep(world, target.padX - 30, overPad ? target.padY - 235 : 238);
    if (h.carrying && s.timeLeft > 60) {
      const land = world.predictLanding(h.x, h.y + 30, h.vx * 0.85, Math.max(h.vy, 0) + 30);
      if (Math.abs(land.x - target.padX) < 26 && Math.abs(h.vx) < 285 && h.y > 200 && h.y < 430) lined = true;
    }
    if (lined) break;
  }
  if (!lined || s.over) {
    // Deterministic fallback composition (same seed path, guaranteed frame).
    placeHeli(s, target.padX - 120, target.padY - 250, 185, 20, true);
    s.cameraX = clamp(s.heli.x - 430, 0, 5200 - 1280);
  }
  // A mid-run mission state: first cabin saved, one beacon tuned, combo hot.
  s.cabins[0].delivered = s.cabins[0].needs;
  s.cabins[0].rescued = true;
  s.rescues = 1;
  s.deliveries = 2;
  s.perfects = 1;
  s.beaconsHit = 1;
  s.score = 2680;
  s.combo = 2;
  s.comboTimer = 9.5;
  s.fuel = 63;
  s.timeLeft = 118;
  s.level = 2;
  s.lives = 3;
  s.elapsed = 62;
  s.message = 'Line up the pad — SPACE to drop the crate';
  s.messageKind = 'info';
  s.messageTimer = 3;
  if (!s.heli.carrying) s.heli.carrying = true;
  return { screen: SCREEN_PLAY, best: Math.max(7850, s.score) };
}

function stageEnd(world) {
  world.reset();
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, null, true);
  const s = world.state;
  for (const c of s.cabins) { c.delivered = c.needs; c.rescued = true; }
  const showcase = s.cabins[4];
  placeHeli(s, showcase.padX + 205, showcase.padY - 252, 70, -8, false);
  s.heli.face = 1;
  s.heli.tilt = 0.08;
  s.cameraX = clamp(showcase.padX - 880, 0, 5200 - 1280);
  s.score = 9840;
  s.lives = 3;
  s.level = 3;
  s.fuel = 72;
  s.timeLeft = 64;
  s.combo = 0;
  s.comboTimer = 0;
  s.deliveries = 9;
  s.perfects = 4;
  s.rescues = s.cabins.length;
  s.beaconsHit = 5;
  s.won = true;
  s.over = true;
  s.message = 'Every cabin rescued — Night Mail complete!';
  s.messageKind = 'good';
  s.messageTimer = 5;
  // Celebration bursts over the showcase cabin (deterministic pseudo-random).
  let n = 0;
  for (const p of s.bursts) {
    if (n >= 26) break;
    const a = Math.sin(n * 12.9898) * 43758.5453;
    const frac = a - Math.floor(a);
    const b = Math.sin(n * 78.233) * 12543.21;
    const frac2 = b - Math.floor(b);
    p.active = true;
    p.x = showcase.padX - 160 + frac * 320;
    p.y = showcase.padY - 135 - frac2 * 65;
    p.vx = (frac - 0.5) * 40;
    p.vy = -12 - frac2 * 22;
    p.life = 0.25 + frac2 * 0.5;
    p.maxLife = 1.6;
    p.color = n % 3 === 0 ? '#ffd23f' : n % 3 === 1 ? '#53ffb0' : '#8fe8ff';
    p.size = 3;
    n += 1;
  }
  for (const f of s.fxTexts) {
    if (!f.active) {
      f.active = true;
      f.x = s.heli.x + 48; f.y = s.heli.y - 72;
      f.vy = -14; f.life = 0.4; f.maxLife = 2.2;
      f.text = 'ALL CABINS RESCUED!';
      f.color = '#ffd23f';
      f.size = 21;
      break;
    }
  }
  return { screen: SCREEN_OVER, best: 9840 };
}

/** Set `world` to the named scene (start, play or end; default start). */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}

export { IDLE };
