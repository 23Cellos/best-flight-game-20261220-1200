// Aurora Rescue: Night Mail — the rules and state, with no drawing or browser
// in it. A rescue helicopter flies a seeded snowy valley (camera follows),
// loads crates at the depot, drops them onto cabin pads, tunes signal
// beacons, fights storm gusts, and manages fuel, timer, hull and combos.
// step() advances one fixed step with a control object {tx, ty, drop} and
// returns what happened as bit flags for sound and announcements.
import {
  FIELD, FUEL, HELI, LIVES, MISSION_TIME, PHYSICS, SCORE, WORLD,
} from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_PERFECT = 2;
export const EVENT_GOOD = 4;
export const EVENT_MISS = 8;
export const EVENT_BEACON = 16;
export const EVENT_CRASH = 32;
export const EVENT_RESCUE = 64;
export const EVENT_OVER = 128;
export const EVENT_DROP = 256;
export const EVENT_LEVEL = 512;
export const EVENT_LOW_FUEL = 1024;
export const EVENT_REFUEL = 2048;

const CRATE_POOL = 14;
const FX_TEXT_POOL = 20;
const BURST_POOL = 140;
const SNOW_COUNT = 110;
const SNOW_SPAN = FIELD.width + 160;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist2(ax, ay, bx, by) { const dx = ax - bx; const dy = ay - by; return dx * dx + dy * dy; }

export function createWorld(random) {
  // Valley shape: three sine layers, phases fixed for this page-load's seed.
  const phaseA = random() * Math.PI * 2;
  const phaseB = random() * Math.PI * 2;
  const phaseC = random() * Math.PI * 2;

  function baseTerrain(x) {
    return 616
      - 30 * Math.sin(x * 0.0038 + phaseA)
      - 17 * Math.sin(x * 0.0113 + phaseB)
      - 8 * Math.sin(x * 0.027 + phaseC);
  }

  // ---- layout (fixed for the visit; reset only restores the mission) ----
  function makeFlat(cx, half) {
    return { cx, half, y: baseTerrain(cx) };
  }

  const depot = { x: 250, padX: 250, flat: null };
  depot.flat = makeFlat(depot.x, 190);
  depot.padY = depot.flat.y;
  depot.flatY = depot.flat.y;

  const cabinBases = [980, 1780, 2580, 3380, 4180, 4880];
  const cabins = cabinBases.map((bx, i) => {
    const x = clamp(bx + (random() - 0.5) * 170, 760, 5000);
    const needs = i < 2 ? 1 : (random() < 0.5 ? 1 : 2);
    const flat = makeFlat(x + 45, 180);
    return {
      index: i, x, padX: x + 105, padY: flat.y, flatY: flat.y, flat,
      needs, delivered: 0, rescued: false, tone: Math.floor(random() * 3),
    };
  });

  const flats = [depot.flat, ...cabins.map((c) => c.flat)];

  function terrainHeightAt(x) {
    let y = baseTerrain(x);
    for (let i = 0; i < flats.length; i += 1) {
      const f = flats[i];
      const d = Math.abs(x - f.cx);
      if (d < f.half) return f.y;
      if (d < f.half + 130) {
        const t = (d - f.half) / 130;
        const s = t * t * (3 - 2 * t);
        y = f.y + (y - f.y) * s;
      }
    }
    return y;
  }

  function nearFlat(cx, margin) {
    for (const f of flats) if (Math.abs(cx - f.cx) < f.half + margin) return true;
    return false;
  }

  const spires = [];
  for (let x = 660; x < 5060; x += 235 + random() * 165) {
    if (nearFlat(x, 45)) continue;
    const baseY = terrainHeightAt(x);
    spires.push({
      x, baseY, w: 58 + random() * 46, h: 115 + random() * 155,
      lean: (random() - 0.5) * 26, seed: random() * 10,
    });
  }

  const beacons = [640, 1420, 2240, 3080, 3920, 4620].map((bx, i) => ({
    index: i,
    x: clamp(bx + (random() - 0.5) * 180, 480, 5050),
    y: 185 + random() * 180,
    r: 36,
    active: true,
    phase: random() * Math.PI * 2,
  }));

  const gusts = [1280, 2380, 3280, 4380].map((bx, i) => ({
    x: bx + (random() - 0.5) * 200,
    y: 250 + random() * 190,
    w: 270, h: 175,
    dir: i % 2 === 0 ? 1 : -1,
    strength: 250 + random() * 170,
    phase: random() * Math.PI * 2,
  }));

  // ---- pooled dynamic things (allocated once) ----
  const heli = {
    x: 0, y: 0, vx: 0, vy: 0, width: HELI.width, height: HELI.height,
    tilt: 0, face: 1, grounded: false, invulnerable: 0, rotor: 0,
    carrying: false, cargoSwing: 0, dead: false,
  };

  const crates = [];
  for (let i = 0; i < CRATE_POOL; i += 1) crates.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0 });

  const snow = [];
  for (let i = 0; i < SNOW_COUNT; i += 1) {
    snow.push({
      x: random() * WORLD.width, y: random() * 640,
      size: 1 + random() * 2.4, speed: 26 + random() * 55,
      drift: (random() - 0.5) * 34, phase: random() * Math.PI * 2,
    });
  }

  const fxTexts = [];
  for (let i = 0; i < FX_TEXT_POOL; i += 1) fxTexts.push({ active: false, x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: '#fff', size: 22 });

  const bursts = [];
  for (let i = 0; i < BURST_POOL; i += 1) bursts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 3 });

  const state = {
    heli, cabins, depot, spires, beacons, gusts, crates, snow, fxTexts, bursts,
    score: 0, lives: LIVES, level: 1, fuel: FUEL.capacity,
    timeLeft: MISSION_TIME, elapsed: 0, time: 0,
    combo: 0, comboTimer: 0, deliveries: 0, perfects: 0, rescues: 0, beaconsHit: 0,
    won: false, over: false,
    message: '', messageTimer: 0, messageKind: 'info',
    cameraX: 0, gustNow: 0, inGust: false,
    pickupCooldown: 0, dropCooldown: 0, lowFuelCooldown: 0, refuelSoundCooldown: 0,
    speedKmh: 0, altitudeFt: 0, headingDeg: 90,
  };

  function freeCrate() {
    for (const c of crates) if (!c.active) return c;
    return null;
  }

  function addFxText(x, y, text, color, size) {
    let slot = fxTexts[0];
    for (const f of fxTexts) if (!f.active) { slot = f; break; }
    slot.active = true; slot.x = x; slot.y = y; slot.vy = -46;
    slot.life = 0; slot.maxLife = 1.7; slot.text = text; slot.color = color; slot.size = size || 24;
  }

  function addBurst(x, y, color, count, power) {
    let spawned = 0;
    for (const p of bursts) {
      if (p.active) continue;
      const a = random() * Math.PI * 2;
      const sp = (0.25 + random() * 0.75) * (power || 160);
      p.active = true; p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - 40;
      p.life = 0; p.maxLife = 0.5 + random() * 0.7;
      p.color = color; p.size = 2 + random() * 3;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  function setBanner(text, kind, secs) {
    state.message = text;
    state.messageKind = kind || 'info';
    state.messageTimer = secs || 2.6;
  }

  function updateCamera(dt) {
    const target = clamp(heli.x - FIELD.width * 0.42, 0, WORLD.width - FIELD.width);
    if (dt <= 0) { state.cameraX = target; return; }
    state.cameraX += (target - state.cameraX) * Math.min(1, dt * 5.5);
  }

  function updateSnow(dt) {
    const cam = state.cameraX;
    for (const p of snow) {
      p.y += p.speed * dt;
      p.x += (p.drift + state.gustNow * 22 + Math.sin(state.time * 1.7 + p.phase) * 12) * dt;
      if (p.x < cam - 80) p.x += SNOW_SPAN;
      else if (p.x > cam + FIELD.width + 80) p.x -= SNOW_SPAN;
      if (p.y > terrainHeightAt(p.x) - 4) {
        p.y = heli.y - 380 + random() * 180;
        if (p.y < -20) p.y = -10 + random() * 60;
      }
    }
  }

  function updateFx(dt) {
    for (const f of fxTexts) {
      if (!f.active) continue;
      f.life += dt; f.y += f.vy * dt;
      if (f.life >= f.maxLife) f.active = false;
    }
    for (const p of bursts) {
      if (!p.active) continue;
      p.life += dt;
      p.vy += 260 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const g = terrainHeightAt(p.x);
      if (p.y > g) { p.y = g; p.vy *= -0.3; p.vx *= 0.7; }
      if (p.life >= p.maxLife) p.active = false;
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;
  }

  function updateInstruments() {
    const speed = Math.hypot(heli.vx, heli.vy);
    state.speedKmh = Math.round(speed * 0.42);
    const alt = Math.max(0, terrainHeightAt(heli.x) - (heli.y + 17));
    state.altitudeFt = Math.round(alt * 2.6);
    // Heading: eastbound 090, westbound 270, blended by velocity direction.
    const base = heli.vx >= 0 ? 90 : 270;
    state.headingDeg = Math.round(base + clamp(heli.vy * 0.04, -18, 18));
  }

  function reset() {
    heli.x = depot.padX + 30;
    heli.y = depot.padY - 165;
    heli.vx = 0; heli.vy = 0; heli.tilt = 0; heli.face = 1;
    heli.grounded = false; heli.invulnerable = 0; heli.rotor = 0;
    heli.carrying = true; heli.cargoSwing = 0; heli.dead = false;
    for (const c of crates) c.active = false;
    for (const f of fxTexts) f.active = false;
    for (const p of bursts) p.active = false;
    for (const c of cabins) { c.delivered = 0; c.rescued = false; }
    for (const b of beacons) b.active = true;
    state.score = 0; state.lives = LIVES; state.level = 1;
    state.fuel = FUEL.capacity; state.timeLeft = MISSION_TIME;
    state.elapsed = 0; state.combo = 0; state.comboTimer = 0;
    state.deliveries = 0; state.perfects = 0; state.rescues = 0; state.beaconsHit = 0;
    state.won = false; state.over = false;
    state.pickupCooldown = 0; state.dropCooldown = 0;
    state.lowFuelCooldown = 0; state.refuelSoundCooldown = 0;
    state.gustNow = 0; state.inGust = false;
    setBanner('Crate loaded — fly right to the first cabin', 'info', 3.4);
    updateCamera(0);
    updateInstruments();
  }

  function crash(detail) {
    let events = EVENT_CRASH;
    state.lives -= 1;
    state.combo = 0; state.comboTimer = 0;
    addBurst(heli.x, heli.y, '#ffb347', 26, 240);
    addBurst(heli.x, heli.y, '#ff5a5a', 16, 180);
    addBurst(heli.x, heli.y, '#eef6ff', 18, 130);
    addFxText(heli.x, heli.y - 46, 'CRASH!', '#ff7a5a', 30);
    if (heli.carrying) { addFxText(heli.x, heli.y - 78, 'Crate lost', '#ffd23f', 20); }
    heli.carrying = false;
    if (state.lives <= 0) {
      state.lives = 0;
      heli.dead = true;
      state.over = true;
      events |= EVENT_OVER;
      setBanner('Hull lost — the valley goes dark', 'bad', 4);
      return events;
    }
    heli.x = depot.padX + 30;
    heli.y = depot.padY - 175;
    heli.vx = 0; heli.vy = 0; heli.grounded = false;
    heli.invulnerable = 2.5; heli.face = 1;
    state.fuel = Math.max(state.fuel, 45);
    state.timeLeft = Math.max(6, state.timeLeft - 4);
    setBanner(detail || `Crash! Hull ${state.lives} left — back at the depot`, 'bad', 3);
    updateCamera(0);
    return events;
  }

  function spireHit() {
    if (heli.invulnerable > 0) return false;
    for (const s of spires) {
      const topY = s.baseY - s.h;
      if (heli.y + HELI.radius < topY || heli.y - HELI.radius > s.baseY) continue;
      const halfAtY = (s.w / 2) * ((heli.y - topY) / Math.max(1, s.h));
      const cx = s.x + s.lean * ((s.baseY - heli.y) / Math.max(1, s.h));
      if (Math.abs(heli.x - cx) < halfAtY + HELI.radius * 0.55) return true;
    }
    return false;
  }

  /** Where a crate released now would land, mini-simulated for the drop guide. */
  function predictLanding(fromX, fromY, vx, vy) {
    let x = fromX; let y = fromY; let cvx = vx; let cvy = vy; let t = 0;
    for (let i = 0; i < 240; i += 1) {
      const dt = 0.05;
      cvy += PHYSICS.crateGravity * dt;
      cvx *= Math.exp(-0.25 * dt);
      x += cvx * dt; y += cvy * dt; t += dt;
      if (y >= terrainHeightAt(x) - 10) return { x, y: terrainHeightAt(x), t };
    }
    return { x, y, t };
  }

  function resolveCrateLanding(crate) {
    let events = 0;
    const gy = terrainHeightAt(crate.x);
    let nearest = null; let nearD = Infinity;
    for (const c of cabins) {
      const d = Math.abs(crate.x - c.padX);
      if (d < nearD) { nearD = d; nearest = c; }
    }
    if (nearest && nearD <= SCORE.goodRadius && !nearest.rescued) {
      nearest.delivered += 1;
      state.deliveries += 1;
      state.combo = state.comboTimer > 0 ? state.combo + 1 : 1;
      state.comboTimer = SCORE.comboWindow;
      const mult = Math.min(state.combo, SCORE.comboMax);
      let points; let label; let color;
      if (nearD <= SCORE.perfectRadius) {
        points = SCORE.perfect * mult; label = 'PERFECT'; color = '#ffd23f';
        state.perfects += 1; events |= EVENT_PERFECT;
      } else if (nearD <= SCORE.greatRadius) {
        points = SCORE.great * mult; label = 'GREAT'; color = '#53ffb0';
        events |= EVENT_GOOD;
      } else {
        points = SCORE.good * mult; label = 'GOOD'; color = '#8fe8ff';
        events |= EVENT_GOOD;
      }
      state.score += points;
      addBurst(crate.x, gy - 6, color, 16, 150);
      addFxText(crate.x, gy - 64, `${label} +${points}`, color, nearD <= SCORE.perfectRadius ? 32 : 25);
      if (state.combo > 1) addFxText(crate.x, gy - 96, `COMBO x${mult}`, '#ffffff', 19);
      setBanner(`${label} drop on Cabin ${nearest.index + 1}! +${points}${mult > 1 ? ` (x${mult})` : ''}`, 'good', 2.6);

      if (nearest.delivered >= nearest.needs) {
        nearest.rescued = true;
        state.rescues += 1;
        const bonus = SCORE.cabinBonus * mult;
        state.score += bonus;
        state.timeLeft += SCORE.rescueTimeBonus;
        state.fuel = Math.min(FUEL.capacity, state.fuel + 10);
        events |= EVENT_RESCUE;
        addBurst(nearest.padX, gy - 30, '#ffd23f', 24, 190);
        addFxText(nearest.padX, gy - 130, `CABIN RESCUED +${bonus}`, '#53ffb0', 27);
        setBanner(`Cabin ${nearest.index + 1} rescued! +${SCORE.rescueTimeBonus}s`, 'good', 3);
        if (state.rescues >= cabins.length) {
          state.won = true; state.over = true;
          events |= EVENT_OVER;
          setBanner('Every cabin rescued — Night Mail complete!', 'good', 5);
        }
      }
      const newLevel = Math.min(6, 1 + Math.floor(state.deliveries / 2));
      if (newLevel !== state.level) {
        state.level = newLevel;
        events |= EVENT_LEVEL;
        setBanner(`Storm rising — Level ${newLevel}: gusts strengthen`, 'info', 2.8);
      }
    } else if (nearest && nearD <= SCORE.goodRadius && nearest.rescued) {
      state.score += SCORE.stockedBonus;
      addBurst(crate.x, gy - 6, '#b9d2e8', 10, 110);
      addFxText(crate.x, gy - 58, `Stocked +${SCORE.stockedBonus}`, '#b9d2e8', 20);
      setBanner(`Cabin ${nearest.index + 1} is already stocked`, 'info', 2);
      events |= EVENT_GOOD;
    } else {
      state.combo = 0; state.comboTimer = 0;
      events |= EVENT_MISS;
      addBurst(crate.x, gy - 6, '#b9d2e8', 14, 130);
      addFxText(crate.x, gy - 58, 'MISS', '#9fb8d8', 24);
      setBanner('Crate lost in the snow — combo broken', 'bad', 2.4);
    }
    return events;
  }

  /**
   * One fixed step. ctrl is {tx, ty, drop}; harmless (title backdrop) flies a
   * gentle hover near the depot with no fuel, timer or scoring.
   */
  function step(dt, ctrl, harmless) {
    let events = 0;
    state.time += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    state.gustNow = Math.sin(state.time * 0.4) + 0.6 * Math.sin(state.time * 0.13 + 1.7);

    if (harmless) {
      const anchorX = depot.padX + 980;
      const anchorY = depot.flatY - 330 + Math.sin(state.time * 0.7) * 26;
      const desiredVx = clamp((anchorX - heli.x) * 0.9, -250, 250);
      const desiredVy = clamp((anchorY - heli.y) * 1.4, -140, 140);
      const ease = Math.min(1, dt * 3);
      heli.vx += (desiredVx - heli.vx) * ease;
      heli.vy += (desiredVy - heli.vy) * ease;
      heli.x += heli.vx * dt; heli.y += heli.vy * dt;
      heli.tilt += (clamp(heli.vx * 0.0006, -0.3, 0.3) - heli.tilt) * Math.min(1, dt * 6);
      heli.face = heli.vx < -18 ? -1 : heli.vx > 18 ? 1 : heli.face;
      heli.rotor += dt * 30;
      updateCamera(dt); updateSnow(dt); updateFx(dt); updateInstruments();
      // Title framing: park the helicopter right of the panel, not behind it.
      state.cameraX = clamp(heli.x - 1040, 0, WORLD.width - FIELD.width);
      return 0;
    }

    if (state.over) {
      // Settle: a wreck rests in the snow, a winner hovers happily.
      if (state.won && !heli.dead) {
        heli.y = terrainHeightAt(heli.x) - 200 + Math.sin(state.time * 1.4) * 12;
        heli.vy = 0; heli.rotor += dt * 30;
      } else if (heli.dead) {
        heli.y = Math.min(heli.y + 60 * dt, terrainHeightAt(heli.x) - 18);
      }
      updateCamera(dt); updateSnow(dt); updateFx(dt); updateInstruments();
      return 0;
    }

    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.pickupCooldown > 0) state.pickupCooldown -= dt;
    if (state.dropCooldown > 0) state.dropCooldown -= dt;
    if (state.lowFuelCooldown > 0) state.lowFuelCooldown -= dt;
    if (state.refuelSoundCooldown > 0) state.refuelSoundCooldown -= dt;
    if (heli.invulnerable > 0) heli.invulnerable -= dt;

    const tx = clamp(ctrl && ctrl.tx ? ctrl.tx : 0, -1, 1);
    const ty = clamp(ctrl && ctrl.ty ? ctrl.ty : 0, -1, 1);
    const thrusting = ty < 0 && state.fuel > 0;

    // Fuel burn and low-fuel warning.
    if (state.fuel > 0) {
      let drain = FUEL.baseDrain + Math.abs(tx) * FUEL.tiltDrain;
      if (ty < 0) drain += FUEL.thrustDrain * (-ty);
      state.fuel = Math.max(0, state.fuel - drain * dt);
      if (state.fuel <= FUEL.lowWarning && state.fuel > 0 && state.lowFuelCooldown <= 0) {
        state.lowFuelCooldown = 7;
        events |= EVENT_LOW_FUEL;
        setBanner('LOW FUEL — return to the depot (left)', 'bad', 2.4);
      }
    }

    // Forces: gravity, rotor thrust, tilt, ambient wind and storm gust zones.
    let ax = tx * PHYSICS.tiltAccel;
    ax += state.gustNow * (14 + state.level * 9);
    let ay = PHYSICS.gravity;
    if (thrusting) ay -= PHYSICS.thrustUp * (-ty);
    if (ty > 0) ay += PHYSICS.thrustDown * ty;
    state.inGust = false;
    for (const g of gusts) {
      if (Math.abs(heli.x - g.x) < g.w / 2 && Math.abs(heli.y - g.y) < g.h / 2) {
        state.inGust = true;
        const gustPower = g.strength * (0.75 + state.level * 0.16);
        ax += g.dir * gustPower;
        ay += Math.sin(state.time * 7 + g.phase + heli.x * 0.02) * 85;
      }
    }
    heli.vx += ax * dt;
    heli.vy += ay * dt;
    if (!heli.grounded) {
      if (Math.abs(tx) < 0.05) heli.vx *= Math.exp(-PHYSICS.dragFree * dt);
      else heli.vx *= Math.exp(-PHYSICS.dragHeld * dt);
      if (Math.abs(ty) < 0.05) heli.vy *= Math.exp(-1.5 * dt);
    } else {
      heli.vx *= Math.exp(-3 * dt);
      heli.vy = 0;
      if (thrusting) { heli.grounded = false; heli.vy -= 30; }
    }
    heli.vx = clamp(heli.vx, -PHYSICS.maxVx, PHYSICS.maxVx);
    heli.vy = clamp(heli.vy, -PHYSICS.maxVyUp, PHYSICS.maxVyDown);

    heli.x += heli.vx * dt;
    heli.y += heli.vy * dt;
    heli.x = clamp(heli.x, 46, WORLD.width - 46);
    if (heli.x <= 46 || heli.x >= WORLD.width - 46) heli.vx = 0;
    if (heli.y < 92) { heli.y = 92; if (heli.vy < 0) heli.vy *= -0.25; }

    const tiltTarget = clamp(tx * 0.34 + heli.vx * 0.00045, -0.42, 0.42);
    heli.tilt += (tiltTarget - heli.tilt) * Math.min(1, dt * 7);
    if (heli.vx > 22) heli.face = 1;
    else if (heli.vx < -22) heli.face = -1;
    heli.rotor += dt * (state.fuel > 0 ? 30 : 5);
    heli.cargoSwing += ((-heli.vx * 0.035 - tx * 0.25) - heli.cargoSwing) * Math.min(1, dt * 5);

    // Drop a crate (space / tap).
    if (ctrl && ctrl.drop && heli.carrying && state.dropCooldown <= 0) {
      const c = freeCrate();
      if (c) {
        c.active = true;
        c.x = heli.x; c.y = heli.y + 30;
        c.vx = heli.vx * 0.85; c.vy = Math.max(heli.vy, 0) + 30;
        c.rot = heli.tilt; c.vr = (random() - 0.5) * 1.4;
        heli.carrying = false;
        state.dropCooldown = 0.45;
        events |= EVENT_DROP;
      }
    }

    // Rock spires are never gentle.
    if (spireHit()) {
      events |= crash('Rock spire! Mind the peaks between cabins');
    }

    // Terrain contact: gentle landing on a flat-ish slope, crash otherwise.
    if (!state.over) {
      const groundY = terrainHeightAt(heli.x);
      if (heli.y + 19 >= groundY) {
        const slope = Math.abs(terrainHeightAt(heli.x + 34) - terrainHeightAt(heli.x - 34));
        const hard = heli.vy > 198 || Math.abs(heli.vx) > 335 || slope > 30;
        if (hard) {
          events |= crash(heli.vy > 198 ? 'Hard landing! Feather down gently' : 'Crashed into the slope');
        } else {
          heli.y = groundY - 19;
          if (heli.vy > 90) addBurst(heli.x, groundY, '#eef6ff', 8, 90);
          heli.vy = 0;
          heli.grounded = true;
        }
      } else if (heli.y + 19 < groundY - 4) {
        heli.grounded = false;
      }
    }

    // Depot services: load a crate and take on fuel when slow and low.
    if (!state.over) {
      const nearDepot = Math.abs(heli.x - depot.padX) < 115
        && heli.y > depot.padY - 200
        && Math.hypot(heli.vx, heli.vy) < 175;
      if (nearDepot) {
        const speed = Math.hypot(heli.vx, heli.vy);
        if (!heli.carrying && state.pickupCooldown <= 0 && speed < 155) {
          heli.carrying = true;
          state.pickupCooldown = 1.4;
          state.score += SCORE.pickup;
          events |= EVENT_PICKUP;
          setBanner('Crate loaded — deliver it to a cabin pad', 'good', 2.4);
          addBurst(heli.x, heli.y + 34, '#ffd23f', 10, 110);
        }
        if ((heli.grounded || heli.y > depot.padY - 80) && state.fuel < FUEL.capacity) {
          state.fuel = Math.min(FUEL.capacity, state.fuel + FUEL.refuelRate * dt);
          if (state.refuelSoundCooldown <= 0 && state.fuel < 99) {
            state.refuelSoundCooldown = 1.1;
            events |= EVENT_REFUEL;
          }
        }
      }
    }

    // Falling crates.
    for (const c of crates) {
      if (!c.active) continue;
      c.vy += PHYSICS.crateGravity * dt;
      c.vx *= Math.exp(-0.25 * dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      const gy = terrainHeightAt(c.x);
      if (c.y >= gy - 10) {
        c.active = false;
        c.y = gy - 10;
        events |= resolveCrateLanding(c);
        if (state.over) break;
      }
    }

    // Signal beacon rings: fly through to tune them.
    if (!state.over) {
      for (const b of beacons) {
        if (!b.active) continue;
        if (dist2(heli.x, heli.y, b.x, b.y) < (b.r + 16) * (b.r + 16)) {
          b.active = false;
          state.beaconsHit += 1;
          state.score += SCORE.beacon;
          state.fuel = Math.min(FUEL.capacity, state.fuel + 8);
          state.timeLeft += SCORE.beaconTimeBonus;
          events |= EVENT_BEACON;
          addBurst(b.x, b.y, '#53ffb0', 20, 170);
          addFxText(b.x, b.y - 54, `BEACON +${SCORE.beacon}`, '#53ffb0', 24);
          setBanner('Signal beacon tuned! +150, +8 fuel', 'good', 2.2);
        }
      }
    }

    if (!state.over && state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      events |= EVENT_OVER;
      setBanner('Dawn breaks — the night mail run is over', 'bad', 4);
    }

    updateCamera(dt);
    updateSnow(dt);
    updateFx(dt);
    updateInstruments();
    return events;
  }

  reset();
  return { state, reset, step, terrainHeightAt, predictLanding };
}
