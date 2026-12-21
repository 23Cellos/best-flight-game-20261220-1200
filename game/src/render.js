// Drawing only: aurora sky, parallax mountains, snowy valley, cabins, the
// helicopter, HUD instruments and the title/pause/game-over panels. The
// 1280x720 playfield is scaled to fit the window and centred.
import { FIELD, FONT, HELI, LIVES, MONO, PALETTE, SCORE, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function lerp(a, b, t) { return a + (b - a) * t; }

function drawHeart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.15, y + s * 0.05, x - s * 0.55, y - s * 0.8, x, y - s * 0.18);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.8, x + s * 1.15, y + s * 0.05, x, y + s * 0.85);
  ctx.fill();
}

export function createRenderer(canvas, terrainHeightAt) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function setFont(size, mono, weight) {
    const key = `${weight || ''}:${mono ? 'm' : 's'}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${mono ? MONO : FONT}`);
    context.font = fonts.get(key);
  }

  function text(value, x, y, size, color, align, mono, weight) {
    setFont(size, mono, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function rr(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rad, y);
    context.arcTo(x + w, y, x + w, y + h, rad);
    context.arcTo(x + w, y + h, x, y + h, rad);
    context.arcTo(x, y + h, x, y, rad);
    context.arcTo(x, y, x + w, y, rad);
    context.closePath();
  }

  function circle(x, y, r) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
  }

  // ------------------------------------------------------------ sky & aurora
  function drawSky(state) {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.42, PALETTE.skyMid);
    g.addColorStop(0.78, PALETTE.skyHorizon);
    g.addColorStop(1, '#2a5a6e');
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Stars (deterministic, twinkling, slow parallax drift).
    const cam = state.cameraX;
    for (let i = 0; i < 120; i += 1) {
      const span = FIELD.width + 320;
      let sx = hash(i * 3.17) * span - cam * 0.06;
      sx = ((sx % span) + span) % span - 160;
      const sy = 8 + hash(i * 7.31) * 330;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.time * (0.6 + hash(i) * 1.6) + i * 1.7));
      context.globalAlpha = tw * (1 - sy / 430);
      context.fillStyle = '#dfeeff';
      const r = hash(i * 1.93) < 0.12 ? 2.1 : 1.2;
      context.fillRect(sx, sy, r, r);
    }
    context.globalAlpha = 1;

    // Moon, upper right, with a soft halo.
    const mx = 1105 - (cam * 0.015) % 60;
    const my = 84;
    const halo = context.createRadialGradient(mx, my, 8, mx, my, 90);
    halo.addColorStop(0, 'rgba(220,238,255,0.35)');
    halo.addColorStop(1, 'rgba(220,238,255,0)');
    context.fillStyle = halo;
    circle(mx, my, 90); context.fill();
    context.fillStyle = PALETTE.moon;
    circle(mx, my, 30); context.fill();
    context.fillStyle = PALETTE.skyTop;
    circle(mx + 13, my - 8, 26); context.fill();
  }

  function auroraRibbon(state, baseY, amp, thick, speed, color, alpha) {
    const time = state.time;
    const pts = [];
    for (let x = -30; x <= FIELD.width + 30; x += 18) {
      const y = baseY + Math.sin(x * 0.0075 + time * speed) * amp
        + Math.sin(x * 0.021 - time * speed * 1.6) * amp * 0.42;
      pts.push([x, y]);
    }
    const grad = context.createLinearGradient(0, baseY - amp - 10, 0, baseY + thick + 30);
    grad.addColorStop(0, color + '00');
    grad.addColorStop(0.35, color + alpha);
    grad.addColorStop(1, color + '00');
    context.fillStyle = grad;
    context.beginPath();
    context.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) context.lineTo(p[0], p[1]);
    for (let i = pts.length - 1; i >= 0; i -= 1) {
      const p = pts[i];
      context.lineTo(p[0], p[1] + thick + Math.sin(p[0] * 0.03 + time * 2.2) * 9);
    }
    context.closePath();
    context.fill();
    // Hanging rays inside the ribbon.
    context.strokeStyle = color;
    for (let x = 10; x < FIELD.width; x += 34) {
      const idx = Math.min(pts.length - 1, Math.floor((x + 30) / 18));
      const yy = pts[idx][1];
      const len = thick * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.05 + time * 1.3)));
      context.globalAlpha = 0.07 + 0.06 * Math.abs(Math.sin(x * 0.11 + time * 2));
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x, yy + 4);
      context.lineTo(x + Math.sin(x * 0.02 + time) * 6, yy + len);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawAurora(state) {
    context.save();
    context.globalCompositeOperation = 'screen';
    auroraRibbon(state, 128, 30, 96, 0.55, '#3dff8f', 'b3');
    auroraRibbon(state, 178, 38, 78, 0.38, '#2fd8d0', '8c');
    auroraRibbon(state, 92, 20, 64, 0.8, '#9a6bff', '73');
    context.restore();
  }

  function drawMountainRange(cam, factor, baseY, amp, seed, color, snowAlpha) {
    const pts = [];
    for (let x = -30; x <= FIELD.width + 30; x += 22) {
      const wx = x + cam * factor;
      const y = baseY
        - Math.abs(Math.sin(wx * 0.0042 + seed)) * amp
        - Math.abs(Math.sin(wx * 0.011 + seed * 2.7)) * amp * 0.45;
      pts.push([x, y]);
    }
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(-30, FIELD.height);
    for (const p of pts) context.lineTo(p[0], p[1]);
    context.lineTo(FIELD.width + 30, FIELD.height);
    context.closePath();
    context.fill();
    context.strokeStyle = `rgba(230,244,255,${snowAlpha})`;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(pts[0][0], pts[0][1] + 5);
    for (const p of pts) context.lineTo(p[0], p[1] + 5);
    context.stroke();
  }

  // ------------------------------------------------------------ valley pieces
  function drawPine(x, groundY, h, tone) {
    context.fillStyle = '#4a3421';
    context.fillRect(x - 2, groundY - 7, 4, 8);
    const greens = [PALETTE.pineDark, PALETTE.pineMid, '#17483f'];
    context.fillStyle = greens[tone % 3];
    for (let i = 0; i < 3; i += 1) {
      const wdt = h * (0.62 - i * 0.15);
      const yTop = groundY - h + i * h * 0.26;
      const yBase = yTop + h * 0.42;
      context.beginPath();
      context.moveTo(x - wdt / 2, yBase);
      context.lineTo(x, yTop);
      context.lineTo(x + wdt / 2, yBase);
      context.closePath();
      context.fill();
    }
    context.fillStyle = 'rgba(238,246,255,0.85)';
    context.beginPath();
    context.moveTo(x - 4, groundY - h + 7);
    context.lineTo(x, groundY - h);
    context.lineTo(x + 4, groundY - h + 7);
    context.closePath();
    context.fill();
  }

  function drawCrateBox(x, y, w, h, rot) {
    context.save();
    context.translate(x, y);
    context.rotate(rot || 0);
    context.fillStyle = PALETTE.crateWood;
    rr(-w / 2, -h / 2, w, h, 3); context.fill();
    context.strokeStyle = PALETTE.crateDark;
    context.lineWidth = 2.5;
    rr(-w / 2, -h / 2, w, h, 3); context.stroke();
    context.beginPath();
    context.moveTo(-w / 2, -h / 2); context.lineTo(w / 2, h / 2);
    context.moveTo(w / 2, -h / 2); context.lineTo(-w / 2, h / 2);
    context.stroke();
    context.fillStyle = 'rgba(255,255,255,0.75)';
    context.fillRect(-w / 2, -h / 2, w, 3);
    context.restore();
  }

  function drawPad(state, padX, padY, accent) {
    // Target rings on a snow platform — the drop zone, read at a glance.
    const pulse = state.heli.carrying ? 0.55 + 0.45 * Math.sin(state.time * 5) : 0.35;
    context.fillStyle = '#223046';
    rr(padX - 82, padY - 13, 164, 13, 4); context.fill();
    context.fillStyle = PALETTE.snowLight;
    rr(padX - 82, padY - 17, 164, 6, 3); context.fill();
    const rings = [
      [SCORE.goodRadius, PALETTE.danger, 0.75],
      [SCORE.greatRadius, PALETTE.gold, 0.9],
      [SCORE.perfectRadius, PALETTE.accent, pulse],
    ];
    for (const [r, col, a] of rings) {
      context.globalAlpha = a;
      context.strokeStyle = col;
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(padX, padY - 12, r * 0.78, r * 0.2, 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
    if (accent) {
      const beam = context.createLinearGradient(0, padY - 170, 0, padY);
      beam.addColorStop(0, 'rgba(83,255,176,0)');
      beam.addColorStop(1, 'rgba(83,255,176,0.16)');
      context.fillStyle = beam;
      context.fillRect(padX - 3, padY - 170, 6, 170);
    }
    // H sign on a post.
    context.fillStyle = '#33465e';
    context.fillRect(padX - 58, padY - 52, 5, 40);
    context.fillStyle = '#0d1b2e';
    circle(padX - 55, padY - 60, 13); context.fill();
    context.strokeStyle = PALETTE.gold; context.lineWidth = 2;
    circle(padX - 55, padY - 60, 13); context.stroke();
    text('H', padX - 55, padY - 54, 17, PALETTE.gold, 'center', false, '700');
  }

  function drawCabin(state, c) {
    const gy = c.flatY;
    const x = c.x;
    // Striped warning beacon post with blinking SOS lamp (or steady green).
    const lampOn = c.rescued ? true : (Math.sin(state.time * 4 + c.index) > -0.2);
    const lampColor = c.rescued ? '#53ffb0' : '#ff5a5a';
    context.fillStyle = '#33465e';
    context.fillRect(x - 64, gy - 96, 5, 96);
    if (lampOn) {
      const glow = context.createRadialGradient(x - 61, gy - 100, 2, x - 61, gy - 100, 26);
      glow.addColorStop(0, lampColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.55;
      context.fillStyle = glow;
      circle(x - 61, gy - 100, 26); context.fill();
      context.globalAlpha = 1;
    }
    context.fillStyle = lampColor;
    circle(x - 61, gy - 100, 6); context.fill();

    // Walls with log lines.
    const body = context.createLinearGradient(0, gy - 66, 0, gy);
    body.addColorStop(0, '#7d5234');
    body.addColorStop(1, PALETTE.cabinWall);
    context.fillStyle = body;
    rr(x - 58, gy - 64, 116, 64, 4); context.fill();
    context.strokeStyle = 'rgba(30,18,10,0.5)';
    context.lineWidth = 2;
    for (let i = 1; i < 5; i += 1) {
      context.beginPath();
      context.moveTo(x - 56, gy - 64 + i * 13);
      context.lineTo(x + 56, gy - 64 + i * 13);
      context.stroke();
    }
    // Roof: dark timber under a thick snow cap.
    context.fillStyle = PALETTE.cabinRoof;
    context.beginPath();
    context.moveTo(x - 68, gy - 62);
    context.lineTo(x, gy - 94);
    context.lineTo(x + 68, gy - 62);
    context.closePath(); context.fill();
    context.fillStyle = PALETTE.snowLight;
    context.beginPath();
    context.moveTo(x - 66, gy - 66);
    context.lineTo(x, gy - 95);
    context.lineTo(x + 66, gy - 66);
    context.lineTo(x + 52, gy - 62);
    context.lineTo(x, gy - 84);
    context.lineTo(x - 52, gy - 62);
    context.closePath(); context.fill();
    // Chimney and drifting smoke puffs.
    context.fillStyle = '#5a4636';
    context.fillRect(x + 26, gy - 98, 13, 24);
    for (let i = 0; i < 3; i += 1) {
      const ph = (state.time * 0.35 + i / 3 + c.index * 0.13) % 1;
      const sx = x + 32 + ph * 26 + Math.sin(state.time + i) * 3;
      const sy = gy - 102 - ph * 34;
      context.globalAlpha = 0.5 * (1 - ph);
      context.fillStyle = '#cfdce8';
      circle(sx, sy, 4 + ph * 7); context.fill();
    }
    context.globalAlpha = 1;
    // Warm windows (gentle flicker) and door.
    const flick = 0.85 + 0.15 * Math.sin(state.time * 3.1 + c.index * 2);
    context.fillStyle = PALETTE.windowWarm;
    context.globalAlpha = flick;
    rr(x - 46, gy - 48, 22, 24, 3); context.fill();
    rr(x + 24, gy - 48, 22, 24, 3); context.fill();
    context.globalAlpha = 1;
    context.strokeStyle = '#3a2415'; context.lineWidth = 2;
    rr(x - 46, gy - 48, 22, 24, 3); context.stroke();
    rr(x + 24, gy - 48, 22, 24, 3); context.stroke();
    context.beginPath();
    context.moveTo(x - 35, gy - 48); context.lineTo(x - 35, gy - 24);
    context.moveTo(x + 35, gy - 48); context.lineTo(x + 35, gy - 24);
    context.stroke();
    context.fillStyle = '#2e1c10';
    rr(x - 9, gy - 44, 18, 44, 3); context.fill();
    context.fillStyle = PALETTE.gold;
    circle(x + 4, gy - 22, 2.5); context.fill();

    // Rescue flag once stocked.
    if (c.rescued) {
      context.strokeStyle = '#d8e2ec'; context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + 52, gy - 62); context.lineTo(x + 52, gy - 96);
      context.stroke();
      const wave = Math.sin(state.time * 6 + c.index) * 3;
      context.fillStyle = '#53ffb0';
      context.beginPath();
      context.moveTo(x + 52, gy - 96);
      context.lineTo(x + 78, gy - 90 + wave);
      context.lineTo(x + 52, gy - 82);
      context.closePath(); context.fill();
    }

    drawPad(state, c.padX, c.padY, state.heli.carrying && !c.rescued);

    // Delivered crates stacked by the door.
    for (let i = 0; i < c.delivered; i += 1) {
      drawCrateBox(x - 72 + (i % 2) * 26, gy - 12 - Math.floor(i / 2) * 22, 24, 20, 0);
    }

    // Status label with crate pips.
    const labelW = 150;
    context.fillStyle = 'rgba(5,14,30,0.72)';
    rr(x - labelW / 2 + 24, gy - 142, labelW, 36, 9); context.fill();
    text(c.rescued ? `CABIN ${c.index + 1} · SAVED` : `CABIN ${c.index + 1}`, x + 24, gy - 118, 15,
      c.rescued ? '#53ffb0' : '#f2f7ff', 'center', false, '700');
    for (let i = 0; i < c.needs; i += 1) {
      const px = x + 24 - (c.needs - 1) * 13 + i * 26;
      context.fillStyle = i < c.delivered ? '#53ffb0' : 'rgba(159,184,216,0.35)';
      rr(px - 10, gy - 134, 20, 10, 3); context.fill();
    }
  }

  function drawDepot(state) {
    const d = state.depot;
    const gy = d.padY;
    // Hangar shed.
    context.fillStyle = '#c8d6e4';
    rr(d.x - 160, gy - 84, 150, 84, 5); context.fill();
    context.fillStyle = PALETTE.heliBody;
    context.fillRect(d.x - 160, gy - 84, 150, 12);
    context.fillStyle = PALETTE.snowLight;
    context.beginPath();
    context.moveTo(d.x - 168, gy - 82);
    context.lineTo(d.x - 85, gy - 108);
    context.lineTo(d.x - 2, gy - 82);
    context.closePath(); context.fill();
    context.fillStyle = '#33506e';
    rr(d.x - 138, gy - 60, 68, 60, 3); context.fill();
    context.strokeStyle = 'rgba(216,226,236,0.8)'; context.lineWidth = 3;
    context.beginPath();
    context.moveTo(d.x - 138, gy - 60); context.lineTo(d.x - 70, gy);
    context.moveTo(d.x - 70, gy - 60); context.lineTo(d.x - 138, gy);
    context.stroke();
    text('DEPOT', d.x - 85, gy - 66, 17, '#0d2c4a', 'center', false, '800');
    // Floodlight poles with warm pools.
    for (const fx of [d.x - 176, d.x + 128]) {
      context.fillStyle = '#33465e';
      context.fillRect(fx, gy - 104, 5, 104);
      const fg = context.createRadialGradient(fx + 2, gy - 104, 2, fx + 2, gy - 104, 44);
      fg.addColorStop(0, 'rgba(255,214,120,0.85)');
      fg.addColorStop(1, 'rgba(255,214,120,0)');
      context.fillStyle = fg;
      circle(fx + 2, gy - 104, 44); context.fill();
      context.fillStyle = '#ffe9b0';
      circle(fx + 2, gy - 106, 5); context.fill();
    }
    // Windsock: streams with the ambient gust.
    const windDir = state.gustNow >= 0 ? 1 : -1;
    const sockLen = 30 + Math.abs(state.gustNow) * 10;
    context.fillStyle = '#33465e';
    context.fillRect(d.x + 118, gy - 92, 4, 92);
    context.fillStyle = PALETTE.heliBody;
    context.beginPath();
    context.moveTo(d.x + 122, gy - 92);
    context.lineTo(d.x + 122 + windDir * sockLen, gy - 86 + Math.sin(state.time * 5) * 2);
    context.lineTo(d.x + 122, gy - 79);
    context.closePath(); context.fill();
    // Crate stack and fuel drums.
    drawCrateBox(d.x - 178, gy - 13, 28, 24, 0.06);
    drawCrateBox(d.x - 178, gy - 37, 28, 24, -0.04);
    drawCrateBox(d.x - 148, gy - 13, 28, 24, 0);
    for (let i = 0; i < 2; i += 1) {
      const dx = d.x + 142 + i * 24;
      context.fillStyle = i ? '#c33' : '#e8b93c';
      rr(dx, gy - 30, 18, 30, 4); context.fill();
      context.fillStyle = 'rgba(255,255,255,0.8)';
      context.fillRect(dx, gy - 24, 18, 4);
    }
    text('FUEL · CRATES', d.x + 8, gy - 120, 14, PALETTE.gold, 'center', true, '700');
    drawPad(state, d.padX, d.padY, !state.heli.carrying);
  }

  function drawSpires(state) {
    for (const s of state.spires) {
      const peakX = s.x + s.lean;
      const peakY = s.baseY - s.h;
      const grad = context.createLinearGradient(s.x - s.w / 2, peakY, s.x + s.w / 2, s.baseY);
      grad.addColorStop(0, PALETTE.rockLight);
      grad.addColorStop(1, '#3c4f66');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(s.x - s.w / 2, s.baseY + 8);
      context.lineTo(s.x - s.w * 0.22, s.baseY - s.h * 0.45 + Math.sin(s.seed) * 8);
      context.lineTo(peakX, peakY);
      context.lineTo(s.x + s.w * 0.3, s.baseY - s.h * 0.38);
      context.lineTo(s.x + s.w / 2, s.baseY + 8);
      context.closePath(); context.fill();
      context.fillStyle = 'rgba(255,255,255,0.16)';
      context.beginPath();
      context.moveTo(peakX, peakY);
      context.lineTo(s.x + s.w * 0.3, s.baseY - s.h * 0.38);
      context.lineTo(s.x + s.w / 2, s.baseY + 8);
      context.lineTo(s.x + s.w * 0.12, s.baseY + 8);
      context.closePath(); context.fill();
    context.fillStyle = PALETTE.snowLight;
    context.beginPath();
    context.moveTo(peakX - 7, peakY + 12);
    context.lineTo(peakX, peakY);
    context.lineTo(peakX + 8, peakY + 13);
    context.lineTo(peakX + 2, peakY + 8);
    context.lineTo(peakX - 2, peakY + 9);
    context.closePath(); context.fill();
    }
  }

  function drawGusts(state, cam) {
    for (const g of state.gusts) {
      const sx = g.x - cam;
      if (sx < -g.w || sx > FIELD.width + g.w) continue;
      const cy = g.y;
      context.save();
      context.translate(sx, cy);
      context.globalAlpha = 0.16;
      context.fillStyle = '#9fd8ff';
      context.beginPath();
      context.ellipse(0, 0, g.w / 2, g.h / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.5;
      context.strokeStyle = '#bfe9ff';
      context.lineWidth = 2;
      context.setLineDash([12, 10]);
      context.lineDashOffset = -state.time * 40 * g.dir;
      context.beginPath();
      context.ellipse(0, 0, g.w / 2, g.h / 2, 0, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      // Streaming wind streaks with arrowheads.
      for (let i = 0; i < 5; i += 1) {
        const yy = -g.h / 2 + 18 + i * (g.h - 36) / 4;
        const speed = 130 + i * 26;
        let xx = (((state.time * speed + i * 71 + g.phase * 40) * g.dir) % (g.w + 90)) - (g.w + 90) / 2;
        if (g.dir < 0) xx = -xx;
        context.globalAlpha = 0.75;
        context.strokeStyle = '#eaf7ff';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(xx, yy);
        context.lineTo(xx + g.dir * 34, yy + Math.sin(state.time * 3 + i) * 3);
        context.stroke();
        context.fillStyle = '#eaf7ff';
        context.beginPath();
        context.moveTo(xx + g.dir * 42, yy);
        context.lineTo(xx + g.dir * 30, yy - 5);
        context.lineTo(xx + g.dir * 30, yy + 5);
        context.closePath(); context.fill();
      }
      context.globalAlpha = 1;
      context.restore();
    }
  }

  function drawBeacons(state) {
    for (const b of state.beacons) {
      if (!b.active) {
        context.globalAlpha = 0.35;
        context.strokeStyle = '#53ffb0';
        context.lineWidth = 2;
        circle(b.x, b.y, b.r * 0.7); context.stroke();
        context.globalAlpha = 1;
        continue;
      }
      const pulse = 1 + 0.08 * Math.sin(state.time * 4 + b.phase);
      const gy = terrainHeightAt(b.x);
      const beam = context.createLinearGradient(0, b.y, 0, gy);
      beam.addColorStop(0, 'rgba(83,255,176,0.20)');
      beam.addColorStop(1, 'rgba(83,255,176,0)');
      context.fillStyle = beam;
      context.fillRect(b.x - 2, b.y, 4, Math.max(0, gy - b.y));
      context.save();
      context.strokeStyle = '#53ffb0';
      context.lineWidth = 4;
      context.setLineDash([14, 10]);
      context.lineDashOffset = -state.time * 36;
      circle(b.x, b.y, b.r * pulse); context.stroke();
      context.setLineDash([]);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      circle(b.x, b.y, b.r * 0.62 * pulse); context.stroke();
      // Signal core: radiating arcs.
      context.fillStyle = '#ffe9a8';
      circle(b.x, b.y, 5 + Math.sin(state.time * 6 + b.phase) * 1.5); context.fill();
      context.strokeStyle = '#ffe9a8';
      context.lineWidth = 2.5;
      for (let i = 0; i < 3; i += 1) {
        context.globalAlpha = 0.9 - i * 0.25;
        context.beginPath();
        context.arc(b.x, b.y, 8 + i * 5, -0.9, 0.9);
        context.stroke();
      }
      context.globalAlpha = 1;
      text('SOS BEACON', b.x, b.y - b.r - 16, 13, '#a8ffd9', 'center', true, '700');
      context.restore();
    }
  }

  // --------------------------------------------------------------- helicopter
  function drawHeli(state) {
    const heli = state.heli;
    const groundY = terrainHeightAt(heli.x);
    const alt = Math.max(0, groundY - heli.y);
    // Ground shadow shrinking with altitude.
    context.globalAlpha = clamp(0.34 - alt * 0.0006, 0.06, 0.34);
    context.fillStyle = '#0a1c33';
    context.beginPath();
    context.ellipse(heli.x + heli.face * 8, groundY + 7, 52 - alt * 0.03, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;

    if (heli.dead) {
      context.save();
      context.translate(heli.x, groundY - 12);
      context.rotate(0.35);
      context.fillStyle = '#39424f';
      rr(-36, -12, 72, 24, 10); context.fill();
      context.beginPath();
      context.moveTo(-30, -4); context.lineTo(-68, -16); context.lineTo(-66, 2); context.lineTo(-30, 8);
      context.closePath(); context.fill();
      context.restore();
      for (let i = 0; i < 3; i += 1) {
        const ph = (state.time * 0.4 + i / 3) % 1;
        context.globalAlpha = 0.4 * (1 - ph);
        context.fillStyle = '#8fa5b8';
        circle(heli.x - 6 + ph * 16, groundY - 26 - ph * 40, 6 + ph * 12); context.fill();
      }
      context.globalAlpha = 1;
      return;
    }

    // Searchlight cone and its pool on the snow.
    const noseX = heli.x + heli.face * 34;
    const poolX = heli.x + heli.face * 155;
    const poolY = terrainHeightAt(poolX);
    const cone = context.createLinearGradient(noseX, heli.y + 8, poolX, poolY);
    cone.addColorStop(0, 'rgba(255,240,180,0.30)');
    cone.addColorStop(1, 'rgba(255,240,180,0.05)');
    context.fillStyle = cone;
    context.beginPath();
    context.moveTo(noseX, heli.y + 8);
    context.lineTo(poolX - 64, poolY);
    context.lineTo(poolX + 64, poolY);
    context.closePath(); context.fill();
    context.fillStyle = 'rgba(255,240,180,0.16)';
    context.beginPath();
    context.ellipse(poolX, poolY + 2, 62, 10, 0, 0, Math.PI * 2);
    context.fill();

    const blink = heli.invulnerable > 0 && Math.floor(state.time * 10) % 2 === 0;
    context.save();
    context.translate(heli.x, heli.y);
    if (blink) context.globalAlpha = 0.35;
    context.scale(heli.face, 1);
    context.rotate(heli.tilt);

    // Tail boom, fin and tail rotor.
    const boom = context.createLinearGradient(-20, 0, -76, 0);
    boom.addColorStop(0, PALETTE.heliBody);
    boom.addColorStop(1, '#c94a20');
    context.fillStyle = boom;
    context.beginPath();
    context.moveTo(-16, -6);
    context.lineTo(-74, -13);
    context.lineTo(-76, -4);
    context.lineTo(-18, 6);
    context.closePath(); context.fill();
    context.fillStyle = PALETTE.heliBody;
    context.beginPath();
    context.moveTo(-70, -12);
    context.lineTo(-80, -26);
    context.lineTo(-82, -10);
    context.closePath(); context.fill();
    context.save();
    context.translate(-78, -14);
    context.rotate(heli.rotor * 2.6);
    context.strokeStyle = 'rgba(220,235,255,0.9)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-9, 0); context.lineTo(9, 0);
    context.moveTo(0, -9); context.lineTo(0, 9);
    context.stroke();
    context.restore();
    // Rescue cross on the boom.
    context.fillStyle = '#fff3e0';
    circle(-52, -4, 8); context.fill();
    context.fillStyle = '#e5534b';
    context.fillRect(-54, -9, 4, 10);
    context.fillRect(-57, -6, 10, 4);

    // Main hull.
    const hull = context.createLinearGradient(0, -16, 0, 16);
    hull.addColorStop(0, '#ff8a4d');
    hull.addColorStop(0.55, PALETTE.heliBody);
    hull.addColorStop(1, '#d64f1e');
    context.fillStyle = hull;
    rr(-38, -15, 82, 30, 15); context.fill();
    context.fillStyle = PALETTE.heliCream;
    rr(-34, 7, 70, 9, 5); context.fill();
    context.fillStyle = '#0d2c4a';
    rr(-38, -3, 82, 4, 2); context.fill();

    // Cockpit glass with the pilot inside.
    const glass = context.createLinearGradient(8, -14, 44, 8);
    glass.addColorStop(0, '#c8f6ff');
    glass.addColorStop(1, PALETTE.glass);
    context.fillStyle = glass;
    context.beginPath();
    context.ellipse(25, -3, 20, 12.5, 0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#123a52';
    circle(20, -5, 6.5); context.fill();
    context.fillStyle = '#ffd23f';
    circle(20, -7, 4.5); context.fill();
    context.fillStyle = '#123a52';
    context.fillRect(20, -9, 6, 3);
    context.fillStyle = 'rgba(255,255,255,0.75)';
    context.beginPath();
    context.ellipse(30, -9, 7, 3, -0.4, 0, Math.PI * 2);
    context.fill();

    // Engine deck, mast and blurred main rotor.
    context.fillStyle = '#3a4656';
    rr(-18, -21, 38, 10, 4); context.fill();
    context.fillRect(-4, -28, 6, 9);
    context.fillStyle = 'rgba(210,230,250,0.13)';
    context.beginPath();
    context.ellipse(0, -29, 82, 8, 0, 0, Math.PI * 2);
    context.fill();
    const proj = 0.42 + 0.58 * Math.abs(Math.cos(heli.rotor));
    context.strokeStyle = 'rgba(226,240,255,0.95)';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(-82 * proj, -29 + Math.sin(heli.rotor) * 2);
    context.lineTo(82 * proj, -29 - Math.sin(heli.rotor) * 2);
    context.stroke();
    context.fillStyle = '#223046';
    circle(0, -29, 5); context.fill();
    if (proj > 0.8) {
      context.fillStyle = '#ff5a5a';
      circle(-82 * proj, -29, 3); context.fill();
      context.fillStyle = '#53ffb0';
      circle(82 * proj, -29, 3); context.fill();
    }

    // Skids.
    context.strokeStyle = '#20242c';
    context.lineWidth = 3.5;
    context.beginPath();
    context.moveTo(-18, 12); context.lineTo(-24, 21);
    context.moveTo(18, 12); context.lineTo(24, 21);
    context.moveTo(-30, 22); context.lineTo(34, 22);
    context.stroke();

    // Navigation lights.
    if (Math.sin(state.time * 6) > 0) {
      context.fillStyle = '#ff4d4d';
      circle(-74, -4, 3); context.fill();
      context.fillStyle = '#53ffb0';
      circle(42, 2, 3); context.fill();
    }

    // Slung cargo crate swinging under the fuselage.
    if (heli.carrying) {
      const sway = heli.cargoSwing;
      const cx = Math.sin(sway) * 30;
      const cy = 40;
      context.strokeStyle = PALETTE.rope;
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(-8, 13); context.lineTo(cx - 9, cy - 9);
      context.moveTo(10, 13); context.lineTo(cx + 9, cy - 9);
      context.stroke();
      drawCrateBox(cx, cy, 32, 23, sway * 0.8);
    }
    context.restore();
    context.globalAlpha = 1;

    // Rotor-wash snow spray when skimming the surface.
    if (alt < 120 && !heli.grounded) {
      context.strokeStyle = 'rgba(238,246,255,0.5)';
      context.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        const sx = heli.x + i * 26 + Math.sin(state.time * 9 + i) * 5;
        context.beginPath();
        context.moveTo(sx, groundY - 3);
        context.quadraticCurveTo(sx + i * 8, groundY - 14, sx + i * 15, groundY - 6);
        context.stroke();
      }
    }
  }

  function drawDropGuide(state, cam) {
    const heli = state.heli;
    if (!heli.carrying || heli.dead) return;
    // Mini-simulate the crate's fall to show where it would land.
    let x = heli.x; let y = heli.y + 30;
    let vx = heli.vx * 0.85; let vy = Math.max(heli.vy, 0) + 30;
    for (let i = 0; i < 220; i += 1) {
      const dt = 0.05;
      vy += 520 * dt;
      vx *= Math.exp(-0.25 * dt);
      x += vx * dt; y += vy * dt;
      if (y >= terrainHeightAt(x) - 10) break;
    }
    const gy = terrainHeightAt(x);
    let nearest = null; let nearD = Infinity;
    for (const c of state.cabins) {
      const d = Math.abs(x - c.padX);
      if (d < nearD) { nearD = d; nearest = c; }
    }
    let color = '#9fb8d8';
    if (nearest && !nearest.rescued && nearD <= SCORE.perfectRadius) color = PALETTE.accent;
    else if (nearest && !nearest.rescued && nearD <= SCORE.goodRadius) color = PALETTE.gold;
    context.save();
    context.strokeStyle = color;
    context.globalAlpha = 0.75;
    context.lineWidth = 2.5;
    context.setLineDash([8, 8]);
    context.lineDashOffset = -state.time * 30;
    context.beginPath();
    context.moveTo(heli.x, heli.y + 28);
    context.lineTo(x, gy - 6);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.ellipse(x, gy - 4, 20, 6, 0, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
    context.restore();
    void cam;
  }

  // ------------------------------------------------------------------- layers
  // Called inside a context already translated by -cam, so x is world x.
  function drawTerrainAndTown(state, cam) {
    void state;
    const x0 = Math.floor((cam - 40) / 14) * 14;
    const x1 = cam + FIELD.width + 40;
    const grad = context.createLinearGradient(0, 520, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.snowLight);
    grad.addColorStop(0.55, PALETTE.snowMid);
    grad.addColorStop(1, PALETTE.snowShadow);
    context.fillStyle = grad;
    context.beginPath();
    context.moveTo(x0, FIELD.height + 4);
    for (let wx = x0; wx <= x1; wx += 14) context.lineTo(wx, terrainHeightAt(wx));
    context.lineTo(x1, FIELD.height + 4);
    context.closePath(); context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.9)';
    context.lineWidth = 3;
    context.beginPath();
    for (let wx = x0; wx <= x1; wx += 14) {
      const sy = terrainHeightAt(wx);
      if (wx === x0) context.moveTo(wx, sy); else context.lineTo(wx, sy);
    }
    context.stroke();

    // Pines and rocks scattered by deterministic hash per segment.
    const seg = 92;
    const first = Math.floor((cam - 30) / seg) * seg;
    for (let wx = first; wx < cam + FIELD.width + 60; wx += seg) {
      const hseg = hash(wx * 0.37);
      const px = wx + hseg * 44;
      if (hseg < 0.58) {
        const th = 36 + hash(wx * 1.71) * 30;
        drawPine(px, terrainHeightAt(px) + 3, th, Math.floor(hash(wx * 2.3) * 3));
      } else if (hseg < 0.72) {
        const gy = terrainHeightAt(px);
        context.fillStyle = '#7d93ab';
        context.beginPath();
        context.moveTo(px - 12, gy + 3);
        context.lineTo(px - 3, gy - 11);
        context.lineTo(px + 8, gy - 6);
        context.lineTo(px + 13, gy + 3);
        context.closePath(); context.fill();
        context.fillStyle = 'rgba(255,255,255,0.8)';
        context.fillRect(px - 6, gy - 10, 6, 3);
      }
    }
  }

  function drawSnowAndFx(state, cam) {
    context.fillStyle = '#ffffff';
    for (const p of state.snow) {
      const sx = p.x - cam;
      if (sx < -10 || sx > FIELD.width + 10) continue;
      context.globalAlpha = 0.85;
      circle(sx, p.y, p.size); context.fill();
    }
    context.globalAlpha = 1;
    for (const p of state.bursts) {
      if (!p.active) continue;
      context.globalAlpha = 1 - p.life / p.maxLife;
      context.fillStyle = p.color;
      circle(p.x - cam, p.y, p.size); context.fill();
    }
    context.globalAlpha = 1;
    for (const f of state.fxTexts) {
      if (!f.active) continue;
      const t = f.life / f.maxLife;
      const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      context.globalAlpha = clamp(alpha, 0, 1);
      setFont(f.size, false, '800');
      context.textAlign = 'center';
      context.lineWidth = 5;
      context.strokeStyle = 'rgba(4,10,24,0.85)';
      context.strokeText(f.text, f.x - cam, f.y);
      context.fillStyle = f.color;
      context.fillText(f.text, f.x - cam, f.y);
    }
    context.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------- HUD
  function fmtTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function objectiveFor(state) {
    const heli = state.heli;
    if (state.won) return { label: 'MISSION COMPLETE', x: heli.x, kind: 'done' };
    if (heli.carrying) {
      let best = null; let bd = Infinity;
      for (const c of state.cabins) {
        if (c.rescued) continue;
        const d = Math.abs(c.padX - heli.x);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) {
        const dir = best.padX >= heli.x ? '>' : '<';
        return { label: `DELIVER TO CABIN ${best.index + 1} ${dir} ${Math.round(bd / 10)}m`, x: best.padX, kind: 'cabin', cabin: best };
      }
      return { label: 'ALL CABINS SAVED', x: heli.x, kind: 'done' };
    }
    return { label: `LOAD A CRATE AT THE DEPOT ${state.depot.padX >= heli.x ? '>' : '<'} ${Math.round(Math.abs(state.depot.padX - heli.x) / 10)}m`, x: state.depot.padX, kind: 'depot' };
  }

  function drawHud(state, screen, best, muted) {
    const heli = state.heli;
    context.textBaseline = 'alphabetic';
    // Top instrument bar.
    context.fillStyle = 'rgba(4,12,28,0.62)';
    rr(12, 10, FIELD.width - 24, 58, 14); context.fill();
    context.strokeStyle = 'rgba(140,220,255,0.35)';
    context.lineWidth = 1.5;
    rr(12, 10, FIELD.width - 24, 58, 14); context.stroke();

    text('SCORE', 30, 30, 12, PALETTE.muted, 'left', true, '700');
    text(String(state.score).padStart(6, '0'), 30, 58, 25, '#ffffff', 'left', true, '800');
    if (state.combo > 0) {
      const mult = Math.min(state.combo, SCORE.comboMax);
      text(`COMBO x${mult}`, 218, 42, 19, PALETTE.gold, 'left', false, '800');
      const frac = clamp(state.comboTimer / SCORE.comboWindow, 0, 1);
      context.fillStyle = 'rgba(255,210,63,0.25)';
      rr(218, 48, 108, 7, 4); context.fill();
      context.fillStyle = PALETTE.gold;
      rr(218, 48, 108 * frac, 7, 4); context.fill();
    } else {
      text('CHAIN PRECISE DROPS', 218, 42, 13, PALETTE.muted, 'left', true, '600');
    }

    const timeLow = state.timeLeft < 20 && screen === SCREEN_PLAY;
    const timeColor = timeLow ? (Math.sin(state.time * 8) > 0 ? '#ff5a5a' : '#ffd9d9') : '#ffffff';
    text('TIME', FIELD.width / 2 - 118, 30, 12, PALETTE.muted, 'center', true, '700');
    text(fmtTime(state.timeLeft), FIELD.width / 2 - 118, 60, 29, timeColor, 'center', true, '800');
    text(`LEVEL ${state.level}`, FIELD.width / 2 + 8, 42, 17, '#8fe8ff', 'left', true, '800');
    text(`CABINS ${state.rescues}/${state.cabins.length}`, FIELD.width / 2 + 8, 62, 15,
      state.rescues === state.cabins.length ? '#53ffb0' : PALETTE.text, 'left', true, '700');

    // Hull (lives) hearts.
    text('HULL', FIELD.width - 332, 34, 12, PALETTE.muted, 'left', true, '700');
    for (let i = 0; i < LIVES; i += 1) {
      drawHeart(context, FIELD.width - 300 + i * 28, 44, 11, i < state.lives ? '#ff5a7a' : 'rgba(120,140,165,0.35)');
    }
    // Fuel gauge.
    const fuelFrac = clamp(state.fuel / 100, 0, 1);
    const fuelColor = state.fuel <= 25 ? (Math.sin(state.time * 8) > 0 ? '#ff4d4d' : '#ffb0b0') : PALETTE.fuelBar;
    text(`FUEL ${Math.round(state.fuel)}%`, FIELD.width - 226, 34, 12, PALETTE.muted, 'left', true, '700');
    context.fillStyle = 'rgba(255,255,255,0.14)';
    rr(FIELD.width - 226, 40, 196, 16, 8); context.fill();
    context.fillStyle = fuelColor;
    if (fuelFrac > 0) { rr(FIELD.width - 226, 40, Math.max(10, 196 * fuelFrac), 16, 8); context.fill(); }
    context.strokeStyle = 'rgba(255,255,255,0.4)'; context.lineWidth = 1.5;
    rr(FIELD.width - 226, 40, 196, 16, 8); context.stroke();
    for (let i = 1; i < 4; i += 1) {
      context.beginPath();
      context.moveTo(FIELD.width - 226 + i * 49, 42);
      context.lineTo(FIELD.width - 226 + i * 49, 54);
      context.stroke();
    }
    text(muted ? 'SOUND OFF · M' : 'SOUND ON · M', FIELD.width - 30, 34, 11, PALETTE.muted, 'right', true, '600');

    // Objective pill.
    const obj = objectiveFor(state);
    const objText = state.inGust ? 'STORM GUST — HOLD ON!' : obj.label;
    setFont(16, true, '700');
    const objW = Math.min(640, context.measureText(objText).width + 36);
    context.fillStyle = 'rgba(4,12,28,0.62)';
    rr(FIELD.width / 2 - objW / 2, 76, objW, 28, 14); context.fill();
    context.strokeStyle = state.inGust ? 'rgba(255,90,90,0.8)' : 'rgba(83,255,176,0.45)';
    context.lineWidth = 1.5;
    rr(FIELD.width / 2 - objW / 2, 76, objW, 28, 14); context.stroke();
    text(objText, FIELD.width / 2, 96, 16, state.inGust ? '#ffb0b0' : '#c9ffe4', 'center', true, '700');

    // Off-screen objective arrow at the screen edge.
    const cam = state.cameraX;
    const targetSx = obj.x - cam;
    if (targetSx < -30 || targetSx > FIELD.width + 30) {
      const leftSide = targetSx < 0;
      const ax = leftSide ? 34 : FIELD.width - 34;
      const ay = clamp(heli.y, 150, 540);
      context.fillStyle = obj.kind === 'depot' ? PALETTE.gold : PALETTE.accent;
      context.beginPath();
      context.moveTo(leftSide ? ax - 14 : ax + 14, ay);
      context.lineTo(ax + (leftSide ? 12 : -12), ay - 13);
      context.lineTo(ax + (leftSide ? 12 : -12), ay + 13);
      context.closePath(); context.fill();
      text(obj.kind === 'depot' ? 'DEPOT' : `CABIN ${obj.cabin ? obj.cabin.index + 1 : ''}`, ax, ay + 32, 12,
        obj.kind === 'depot' ? PALETTE.gold : '#c9ffe4', 'center', true, '700');
    }

    // Bottom-left flight instruments: ALT / SPD / HDG tape + VSI.
    const iy = FIELD.height - 122;
    context.fillStyle = 'rgba(4,12,28,0.68)';
    rr(14, iy, 392, 108, 14); context.fill();
    context.strokeStyle = 'rgba(140,220,255,0.35)'; context.lineWidth = 1.5;
    rr(14, iy, 392, 108, 14); context.stroke();
    text('ALTITUDE', 34, iy + 26, 12, PALETTE.muted, 'left', true, '700');
    text(`${state.altitudeFt}`, 34, iy + 58, 30, '#ffffff', 'left', true, '800');
    text('FT', 34 + 92, iy + 58, 13, PALETTE.muted, 'left', true, '700');
    context.fillStyle = 'rgba(255,255,255,0.14)';
    rr(34, iy + 68, 110, 8, 4); context.fill();
    context.fillStyle = '#8fe8ff';
    rr(34, iy + 68, 110 * clamp(state.altitudeFt / 820, 0, 1), 8, 4); context.fill();

    text('SPEED', 172, iy + 26, 12, PALETTE.muted, 'left', true, '700');
    text(`${state.speedKmh}`, 172, iy + 58, 30, '#ffffff', 'left', true, '800');
    text('KT', 172 + 72, iy + 58, 13, PALETTE.muted, 'left', true, '700');
    context.fillStyle = 'rgba(255,255,255,0.14)';
    rr(172, iy + 68, 110, 8, 4); context.fill();
    context.fillStyle = '#53ffb0';
    rr(172, iy + 68, 110 * clamp(state.speedKmh / 190, 0, 1), 8, 4); context.fill();

    // Heading tape.
    text('HEADING', 304, iy + 26, 12, PALETTE.muted, 'left', true, '700');
    const hdg = ((state.headingDeg % 360) + 360) % 360;
    const hdgLabel = `${String(Math.round(hdg / 10) * 10 % 360).padStart(3, '0')}° ${hdg >= 45 && hdg < 135 ? 'E' : hdg >= 135 && hdg < 225 ? 'S' : hdg >= 225 && hdg < 315 ? 'W' : 'N'}`;
    text(hdgLabel, 304, iy + 58, 24, '#ffffff', 'left', true, '800');
    context.save();
    rr(304, iy + 66, 88, 16, 4); context.clip();
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(304, iy + 66, 88, 16);
    const names = ['N', '30', 'E', '120', 'S', '210', 'W', '300'];
    for (let d = -60; d <= 60; d += 15) {
      const deg = ((hdg + d) % 360 + 360) % 360;
      const txp = 348 + d * 0.72;
      context.fillStyle = 'rgba(242,247,255,0.85)';
      context.fillRect(txp, iy + 72, 1.5, d % 45 === 0 ? 8 : 5);
      const idx = Math.round(deg / 45) % 8;
      if (deg % 45 === 0 && Math.abs(((deg - hdg + 540) % 360) - 180) < 24) {
        setFont(10, true, '700');
        context.fillStyle = '#9fb8d8';
        context.textAlign = 'center';
        context.fillText(names[idx], txp, iy + 80);
      }
    }
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.moveTo(348, iy + 64); context.lineTo(343, iy + 72); context.lineTo(353, iy + 72);
    context.closePath(); context.fill();
    context.restore();
    // Vertical speed needle.
    const vsi = clamp(heli.vy * 0.09, -14, 14);
    text(heli.vy < -18 ? 'CLIMB ▲' : heli.vy > 18 ? 'SINK ▼' : 'LEVEL FLIGHT', 34, iy + 98, 13,
      heli.vy < -18 ? '#53ffb0' : heli.vy > 18 ? '#ffb0a8' : PALETTE.muted, 'left', true, '700');
    context.fillStyle = 'rgba(255,255,255,0.14)';
    rr(120, iy + 86, 60, 6, 3); context.fill();
    context.fillStyle = '#8fe8ff';
    rr(120 + (vsi > 0 ? 30 : 30 + vsi * 2), iy + 86, Math.max(3, Math.abs(vsi) * 2), 6, 3); context.fill();

    // Bottom-right: cargo + wind.
    const ry = FIELD.height - 122;
    context.fillStyle = 'rgba(4,12,28,0.68)';
    rr(FIELD.width - 406, ry, 392, 108, 14); context.fill();
    context.strokeStyle = 'rgba(140,220,255,0.35)';
    rr(FIELD.width - 406, ry, 392, 108, 14); context.stroke();
    text('CARGO', FIELD.width - 386, ry + 26, 12, PALETTE.muted, 'left', true, '700');
    if (heli.carrying) {
      drawCrateBox(FIELD.width - 350, ry + 52, 30, 22, 0);
      text('CRATE LOADED', FIELD.width - 328, ry + 58, 20, '#ffd9a0', 'left', false, '800');
      text('SPACE / TAP to drop on a cabin pad', FIELD.width - 328, ry + 82, 14, PALETTE.muted, 'left');
    } else {
      text('NO CRATE', FIELD.width - 350, ry + 52, 20, '#9fb8d8', 'left', false, '800');
      text('Hover low & slow at the DEPOT to load', FIELD.width - 350, ry + 78, 14, PALETTE.muted, 'left');
    }
    const windArrow = state.gustNow > 0.4 ? '>>>>' : state.gustNow < -0.4 ? '<<<<' : '----';
    const windTxt = state.inGust ? 'GUST!' : 'WIND';
    text(windTxt, FIELD.width - 386, ry + 96, 12, state.inGust ? '#ff5a5a' : PALETTE.muted, 'left', true, '700');
    text(windArrow, FIELD.width - 330, ry + 98, 15, state.inGust ? '#ff8a7a' : '#8fe8ff', 'left', true, '800');
    text(`BEST ${best}`, FIELD.width - 24, ry + 98, 14, PALETTE.muted, 'right', true, '700');

    // Minimap of the whole valley along the bottom centre.
    const mapW = 430; const mapX = FIELD.width / 2 - mapW / 2; const mapY = FIELD.height - 58;
    context.fillStyle = 'rgba(4,12,28,0.62)';
    rr(mapX - 10, mapY - 14, mapW + 20, 48, 12); context.fill();
    context.strokeStyle = 'rgba(140,220,255,0.3)'; context.lineWidth = 1.5;
    rr(mapX - 10, mapY - 14, mapW + 20, 48, 12); context.stroke();
    const toMapX = (wx) => mapX + (wx / WORLD.width) * mapW;
    context.strokeStyle = 'rgba(159,184,216,0.5)'; context.lineWidth = 2;
    context.beginPath();
    context.moveTo(mapX, mapY + 10); context.lineTo(mapX + mapW, mapY + 10);
    context.stroke();
    context.fillStyle = PALETTE.gold;
    context.fillRect(toMapX(state.depot.padX) - 4, mapY + 2, 8, 16);
    text('DEPOT', toMapX(state.depot.padX), mapY - 2, 9, PALETTE.gold, 'center', true, '700');
    for (const c of state.cabins) {
      const mxp = toMapX(c.padX);
      context.fillStyle = c.rescued ? '#53ffb0' : c.delivered > 0 ? PALETTE.gold : '#ff5a5a';
      rr(mxp - 6, mapY + 3, 12, 12, 3); context.fill();
    }
    for (const b of state.beacons) {
      if (!b.active) continue;
      context.fillStyle = '#53ffb0';
      circle(toMapX(b.x), mapY + 9, 3); context.fill();
    }
    context.strokeStyle = 'rgba(143,232,255,0.7)'; context.lineWidth = 1.5;
    rr(toMapX(cam), mapY - 4, (FIELD.width / WORLD.width) * mapW, 28, 4); context.stroke();
    const hx = toMapX(heli.x);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(hx + heli.face * 8, mapY + 9);
    context.lineTo(hx - heli.face * 6, mapY + 2);
    context.lineTo(hx - heli.face * 6, mapY + 16);
    context.closePath(); context.fill();

    // Mid-screen banner messages.
    if (state.messageTimer > 0 && state.message) {
      const a = clamp(state.messageTimer / 0.6, 0, 1);
      const col = state.messageKind === 'bad' ? '#ffb0a8' : state.messageKind === 'good' ? '#a8ffd9' : '#ffffff';
      setFont(23, false, '800');
      const bw = Math.min(760, context.measureText(state.message).width + 44);
      context.globalAlpha = a * 0.85;
      context.fillStyle = 'rgba(4,12,28,0.78)';
      rr(FIELD.width / 2 - bw / 2, 118, bw, 40, 20); context.fill();
      context.globalAlpha = a;
      text(state.message, FIELD.width / 2, 146, 23, col, 'center', false, '800');
      context.globalAlpha = 1;
    }

    // Touch hint while a pointer is held.
    if (screen === SCREEN_PLAY && state.time < 14) {
      text('Arrows/WASD fly · SPACE drops · drag works too', FIELD.width / 2, FIELD.height - 82, 14,
        'rgba(242,247,255,0.8)', 'center');
    }
  }

  // ------------------------------------------------------------------- panels
  function drawPanelShell(title, titleColor, lines, prompt, promptColor) {
    const width = 700;
    const lineH = 27;
    const height = 118 + lines.length * lineH + 56;
    const x = (FIELD.width - width) / 2;
    const y = Math.max(96, (FIELD.height - height) / 2 - 20);
    context.fillStyle = 'rgba(3,10,26,0.30)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    rr(x, y, width, height, 22); context.fill();
    context.strokeStyle = 'rgba(83,255,176,0.55)';
    context.lineWidth = 2;
    rr(x, y, width, height, 22); context.stroke();
    context.strokeStyle = 'rgba(143,232,255,0.25)';
    rr(x + 6, y + 6, width - 12, height - 12, 16); context.stroke();
    text(title, FIELD.width / 2, y + 64, 46, titleColor, 'center', false, '900');
    let ly = y + 108;
    for (const ln of lines) {
      const strong = ln.startsWith('>');
      text(strong ? ln.slice(1) : ln, FIELD.width / 2, ly, strong ? 22 : 19,
        strong ? '#ffffff' : PALETTE.muted, 'center', false, strong ? '800' : '500');
      ly += lineH;
    }
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 280);
    context.globalAlpha = pulse;
    text(prompt, FIELD.width / 2, y + height - 26, 22, promptColor, 'center', false, '800');
    context.globalAlpha = 1;
    return { x, y, width, height };
  }

  function drawTitle(state, best) {
    drawPanelShell('AURORA RESCUE', '#ffffff', [
      '— N I G H T   M A I L —',
      'Pilot the rescue helicopter through the aurora.',
      '>Load crates at the DEPOT · drop them on glowing cabin pads',
      'Fly through SOS beacons · chain PERFECT drops for combos',
      'Tilt ←→ / A D · Thrust ↑ / W · Descend ↓ / S',
      'SPACE drops · P pause · R restart · M mute · drag on touch',
      'Mind fuel, rock spires and storm gusts. Rescue all 6 cabins!',
      `>BEST SCORE  ${best}`,
    ], 'PRESS SPACE OR TAP TO FLY');
  }

  function drawPaused(state) {
    drawPanelShell('PAUSED', '#8fe8ff', [
      'The aurora waits. So does the valley.',
      `Score ${state.score} · Time ${fmtTime(state.timeLeft)} · Cabins ${state.rescues}/${state.cabins.length}`,
      'P, SPACE or tap to resume · R to restart',
    ], 'RESUME FLIGHT');
  }

  function drawOver(state, best) {
    const lines = [
      `>SCORE  ${state.score}    BEST  ${best}`,
      `Cabins rescued ${state.rescues}/${state.cabins.length} · Crates delivered ${state.deliveries}`,
      `Perfect drops ${state.perfects} · Beacons tuned ${state.beaconsHit} · Level ${state.level}`,
      state.won ? 'Every cabin light is green tonight. Fine flying, pilot.'
        : state.lives <= 0 ? 'The helicopter is down — but the depot will rebuild her.'
          : 'Dawn breaks over the valley. The mail must fly again.',
    ];
    drawPanelShell(state.won ? 'RESCUE COMPLETE!' : 'NIGHT MAIL OVER', state.won ? '#ffd23f' : '#ffb0a8',
      lines, 'PRESS R OR SPACE TO FLY AGAIN');
  }

  /** Paint one frame. options: {muted}. */
  function draw(state, screen, best, options) {
    const muted = !!(options && options.muted);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.textBaseline = 'alphabetic';

    const cam = clamp(state.cameraX, 0, WORLD.width - FIELD.width);
    drawSky(state);
    drawAurora(state);
    drawMountainRange(cam, 0.18, 512, 150, 1.7, PALETTE.farMountain, 0.28);
    drawMountainRange(cam, 0.42, 592, 104, 4.9, PALETTE.midMountain, 0.42);

    context.save();
    context.translate(-cam, 0);
    drawBeaconsInWorld(state);
    drawTerrainAndTown(state, cam);
    drawDepotInRange(state, cam);
    for (const c of state.cabins) if (c.x - cam > -260 && c.x - cam < FIELD.width + 260) drawCabin(state, c);
    drawSpires(state);
    for (const cr of state.crates) {
      if (cr.active) drawCrateBox(cr.x, cr.y, 30, 22, cr.rot);
    }
    drawDropGuideInWorld(state);
    drawHeli(state);
    context.restore();

    drawGusts(state, cam);
    drawSnowAndFx(state, cam);

    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, screen, best, muted);
    if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  // World-space wrappers (drawing helpers above already use world coords for
  // cabins/depot/spires/heli; beacons/drop-guide need the same treatment).
  function drawBeaconsInWorld(state) { drawBeacons(state); }
  function drawDepotInRange(state, cam) {
    void cam;
    drawDepot(state);
  }
  function drawDropGuideInWorld(state) { drawDropGuide(state, state.cameraX); }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
