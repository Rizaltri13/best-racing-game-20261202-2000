// Everything the eye sees: the sunset harbour, the circuit, the cars, the skid marks, the HUD
// and the title / countdown / results screens. One canvas, drawn in world space through a camera
// that follows the player's car, with the HUD and minimap pinned to the screen corners.
import { VIEW, TRACK, LAPS, PALETTE, FONT } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Clickable buttons, in logical screen coordinates. */
export const BUTTON_START = { x: 490, y: 520, w: 300, h: 64 };
export const BUTTON_AGAIN = { x: 490, y: 548, w: 300, h: 64 };

const ZOOM = 0.82;

function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function kmh(speedPx) {
  return Math.round(Math.abs(speedPx) * 0.55);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.scale(dpr, dpr);

  const cam = { x: 0, y: 0 };
  const groundRandom = createRandom(20261202);
  const patches = [];
  for (let i = 0; i < 120; i += 1) {
    patches.push({
      x: 380 + groundRandom() * 2560,
      y: 220 + groundRandom() * 1600,
      r: 24 + groundRandom() * 60,
      light: groundRandom() < 0.5,
    });
  }
  // Confetti for the results screen: fixed seeded pieces, so the frame is identical on
  // every run; they fall with raceTime, which is frozen once the race is over.
  const confettiRandom = createRandom(4242);
  const confetti = [];
  const CONFETTI_COLOURS = ['#ffd23e', '#ff7a1a', '#19b8a6', '#8b5cf6', '#a3e635', '#f4f1e8'];
  for (let i = 0; i < 90; i += 1) {
    confetti.push({
      x: confettiRandom() * 1280,
      y: confettiRandom() * 720,
      s: 4 + confettiRandom() * 5,
      c: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
      v: 0.7 + confettiRandom() * 0.6,
      ph: confettiRandom() * Math.PI * 2,
    });
  }
  // Infield palms and lamp posts, picked once from a fixed seed and kept clear of the
  // road and the harbour basin. Filled in lazily on the first paint (it needs the track).
  let infield = null;
  function infieldItems(world) {
    if (infield) return infield;
    const r = createRandom(1357);
    infield = [];
    for (let i = 0; i < 60 && infield.length < 13; i += 1) {
      const x = 800 + r() * 1700;
      const y = 480 + r() * 1000;
      if (x > 1340 && x < 2280 && y > 600 && y < 1080) continue; // harbour basin
      const near = world.track.nearest(x, y, 0);
      if (near.distance < TRACK.halfWidth + 80) continue; // too close to the road
      infield.push({ x, y, kind: r() < 0.6 ? 'palm' : 'lamp', s: 0.8 + r() * 0.5 });
    }
    return infield;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, colour, weight = '700', align = 'left') {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawBackdrop(world) {
    const b = world.track.bounds;
    // Sunset sky beyond the world edge.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // The sun, low over the harbour, drawn in world space so it stays put.
    ctx.save();
    ctx.translate(b.minX - 260, 1080);
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
    glow.addColorStop(0, 'rgba(255, 210, 62, 0.9)');
    glow.addColorStop(0.4, 'rgba(255, 122, 26, 0.45)');
    glow.addColorStop(1, 'rgba(255, 122, 26, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 260, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGround(world) {
    const b = world.track.bounds;
    ctx.fillStyle = PALETTE.land;
    ctx.fillRect(b.minX - 420, b.minY - 420, b.maxX - b.minX + 840, b.maxY - b.minY + 840);
    for (const p of patches) {
      ctx.fillStyle = p.light ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.045)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // The harbour basin in the infield: water, quay walls and moored boats.
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.roundRect(1380, 640, 880, 420, 40);
    ctx.fill();
    ctx.strokeStyle = PALETTE.waterLine;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.roundRect(1360, 620, 920, 26, 10);
    ctx.fill();
    ctx.fillStyle = '#e8e4d8';
    for (const [bx, by, ang] of [[1560, 800, 0.3], [1900, 920, -0.2], [2140, 760, 0.9]]) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillRect(-34, -10, 68, 20);
      ctx.fillStyle = '#c25e3a';
      ctx.fillRect(-8, -26, 6, 26);
      ctx.fillStyle = '#e8e4d8';
      ctx.restore();
    }
    // Runoff sand traps outside the two hardest corners.
    ctx.fillStyle = 'rgba(201, 168, 106, 0.85)';
    ctx.beginPath();
    ctx.arc(920, 460, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(2560, 1240, 130, 0, Math.PI * 2);
    ctx.fill();
    // Infield palms and lamp posts with long sunset shadows stretching east, away from
    // the low sun in the west.
    for (const item of infieldItems(world)) {
      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.kind === 'palm') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(34 * item.s, 10 * item.s, 36 * item.s, 7 * item.s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6b4a2a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(4, -30 * item.s);
        ctx.stroke();
        ctx.strokeStyle = '#3f7a34';
        ctx.lineWidth = 4;
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(4, -30 * item.s);
          ctx.quadraticCurveTo(4 + Math.cos(a) * 16, -30 * item.s + Math.sin(a) * 10, 4 + Math.cos(a) * 24, -30 * item.s + Math.sin(a) * 22);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(4, -2, 52 * item.s, 4);
        ctx.strokeStyle = '#2b2f38';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -34 * item.s);
        ctx.stroke();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.arc(0, -36 * item.s, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 210, 62, 0.25)';
        ctx.beginPath();
        ctx.arc(0, -36 * item.s, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function edgePoints(track, side) {
    return track.samples.map((s) => {
      const nx = Math.cos(s.heading + Math.PI / 2) * side;
      const ny = Math.sin(s.heading + Math.PI / 2) * side;
      return [s.x + nx * TRACK.halfWidth, s.y + ny * TRACK.halfWidth];
    });
  }

  function drawTrack(world) {
    const track = world.track;
    const left = edgePoints(track, -1);
    const right = edgePoints(track, 1);
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const [x, y] of left) ctx.lineTo(x, y);
    for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = PALETTE.asphalt;
    ctx.fill();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 4;
    ctx.stroke();
    // Thin white edge lines along both sides of the asphalt.
    for (const side of [-1, 1]) {
      const edge = edgePoints(track, side);
      ctx.beginPath();
      ctx.moveTo(edge[0][0], edge[0][1]);
      for (const [x, y] of edge) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(232, 228, 216, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Kerbs: alternating red/white blocks on both edges of the hard corners.
    for (const run of track.kerbs) {
      for (let i = run.from; i < run.to; i += 6) {
        const s = track.samples[i];
        const nx = Math.cos(s.heading + Math.PI / 2);
        const ny = Math.sin(s.heading + Math.PI / 2);
        for (const side of [-1, 1]) {
          const ex = s.x + nx * side * (TRACK.halfWidth - TRACK.kerbWidth / 2);
          const ey = s.y + ny * side * (TRACK.halfWidth - TRACK.kerbWidth / 2);
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(s.heading);
          ctx.fillStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
          ctx.fillRect(-14, -TRACK.kerbWidth / 2, 28, TRACK.kerbWidth);
          ctx.restore();
        }
      }
    }

    // Dashed centre line.
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (const s of track.samples) ctx.lineTo(s.x, s.y);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Checkered start/finish line.
    const s0 = track.samples[0];
    const nx = Math.cos(s0.heading + Math.PI / 2);
    const ny = Math.sin(s0.heading + Math.PI / 2);
    const cell = 9;
    for (let row = -6; row < 6; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const px = s0.x + nx * row * cell + Math.cos(s0.heading) * (col * cell - cell);
        const py = s0.y + ny * row * cell + Math.sin(s0.heading) * (col * cell - cell);
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.startWhite : '#14161c';
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(s0.heading);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  function drawScenery(world, screen) {
    for (const item of world.track.scenery) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.angle);
      if (item.kind === 'container') {
        ctx.fillStyle = [PALETTE.containerA, PALETTE.containerB, PALETTE.containerC][Math.floor(item.size) % 3];
        ctx.fillRect(-item.size / 2, -item.size / 4, item.size, item.size / 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-item.size / 2, -item.size / 4, item.size, item.size / 2);
        ctx.beginPath();
        for (let k = -2; k <= 2; k += 1) {
          ctx.moveTo(k * item.size / 5, -item.size / 4);
          ctx.lineTo(k * item.size / 5, item.size / 4);
        }
        ctx.stroke();
      } else if (item.kind === 'crane') {
        ctx.strokeStyle = '#d8c25a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-item.size / 2, 0);
        ctx.lineTo(item.size / 2, 0);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -item.size * 0.9);
        ctx.moveTo(0, -item.size * 0.9);
        ctx.lineTo(item.size * 0.7, 0);
        ctx.stroke();
        ctx.fillStyle = '#8a7a2a';
        ctx.fillRect(-8, -6, 16, 12);
      } else if (item.kind === 'tyres') {
        ctx.fillStyle = PALETTE.tyre;
        for (const [ox, oy] of [[-8, -8], [8, -8], [0, 8]]) {
          ctx.beginPath();
          ctx.arc(ox, oy, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3a3f4a';
          ctx.beginPath();
          ctx.arc(ox, oy, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = PALETTE.tyre;
        }
      } else {
        // Palm: trunk and fronds.
        ctx.strokeStyle = '#6b4a2a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(4, -item.size * 0.7);
        ctx.stroke();
        ctx.strokeStyle = '#3f7a34';
        ctx.lineWidth = 4;
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(4, -item.size * 0.7);
          ctx.quadraticCurveTo(4 + Math.cos(a) * 16, -item.size * 0.7 + Math.sin(a) * 10, 4 + Math.cos(a) * 24, -item.size * 0.7 + Math.sin(a) * 22);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // Grandstand along the start straight — hidden on the results screen, where its
    // banner used to sit right behind the "BALAPAN LAGI" button.
    if (screen !== SCREEN_OVER) {
      ctx.save();
      ctx.translate(1120, 1830);
      ctx.fillStyle = '#5a3a6e';
      ctx.beginPath();
      ctx.roundRect(-190, -10, 380, 46, 6);
      ctx.fill();
      ctx.fillStyle = '#7a5a8e';
      for (let r = 0; r < 3; r += 1) ctx.fillRect(-180, -2 + r * 14, 360, 8);
      ctx.fillStyle = '#ffd23e';
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('SENJA SPRINT  •  HARBOUR GP', 0, 30);
      ctx.restore();
    }
  }

  function drawSkids(car) {
    if (car.skidMarks.length === 0) return;
    ctx.strokeStyle = 'rgba(10, 10, 14, 0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of car.skidMarks) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }

  // Drift smoke: soft puffs over the car's most recent skid segments only, so the smoke
  // sits where the car just drifted. Positions come from a hash of the segment index, not
  // from Math.random, so the frame is identical on every run.
  function drawSmoke(car) {
    const marks = car.skidMarks;
    if (marks.length === 0) return;
    const start = Math.max(0, marks.length - 48);
    for (let i = start; i < marks.length; i += 3) {
      const [x1, y1, x2, y2] = marks[i];
      const h = ((i * 2654435761) >>> 0) / 4294967296;
      ctx.fillStyle = 'rgba(244, 241, 232, 0.10)';
      ctx.beginPath();
      ctx.arc((x1 + x2) / 2 + (h - 0.5) * 10, (y1 + y2) / 2 + (h - 0.5) * 10, 7 + h * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car, isPlayer, showTags) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 7);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#14161c';
    for (const [wx, wy] of [[-14, -13], [14, -13], [-14, 13], [14, 13]]) {
      ctx.beginPath();
      ctx.roundRect(wx - 5, wy - 3, 11, 6, 2);
      ctx.fill();
    }
    // Body with a nose taper: a different silhouette per car comes from the spoiler and stripe.
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 6, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 5);
    ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 5);
    ctx.lineTo(-CAR_LENGTH / 2 + 6, CAR_WIDTH / 2);
    ctx.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Racing stripe.
    ctx.fillStyle = car.accent;
    ctx.fillRect(-CAR_LENGTH / 2 + 4, -3, CAR_LENGTH - 12, 6);
    // Cabin + windshield.
    ctx.fillStyle = '#1b2436';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 18, 16, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.85)';
    ctx.beginPath();
    ctx.roundRect(8, -7, 5, 14, 2);
    ctx.fill();
    // Spoiler (player) or roof fin (rivals).
    ctx.fillStyle = car.dark;
    if (isPlayer) ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
    else ctx.fillRect(-10, -4, 8, 8);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 3, 3, 5);
    ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 8, 3, 5);
    // Off-track dust puff.
    if (car.offTrack && Math.abs(car.speed) > 60) {
      ctx.fillStyle = 'rgba(201, 168, 106, 0.5)';
      ctx.beginPath();
      ctx.arc(-CAR_LENGTH / 2 - 6, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Name tag above the car — skipped when tags are off (results screen) or when the car
    // is outside the viewport, so a tag can never hang half-clipped off a screen edge.
    const sx = (car.x - cam.x) * ZOOM;
    const sy = (car.y - cam.y) * ZOOM;
    const tagTop = sy - 58 * ZOOM;
    const tagBottom = sy - 17 * ZOOM;
    if (showTags && sx > -70 && sx < 1350 && tagBottom > -4 && tagTop < 724) {
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10, 12, 20, 0.75)';
      const label = `${car.place ? `${car.place}. ` : ''}${car.name}`;
      const w = ctx.measureText(label).width + 12;
      ctx.beginPath();
      ctx.roundRect(car.x - w / 2, car.y - 34, w, 17, 8);
      ctx.fill();
      ctx.fillStyle = '#f4f1e8';
      ctx.fillText(label, car.x, car.y - 21);
      // Player marker.
      if (isPlayer) {
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.moveTo(car.x, car.y - 46);
        ctx.lineTo(car.x - 7, car.y - 58);
        ctx.lineTo(car.x + 7, car.y - 58);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawMinimap(world) {
    const track = world.track;
    const x0 = 1010;
    const y0 = 16;
    const w = 254;
    const h = 150;
    panel(x0, y0, w, h);
    text('SIRKUIT PELABUHAN', x0 + 12, y0 + 20, 11, PALETTE.muted, '700');
    const sx = (w - 36) / (track.bounds.maxX - track.bounds.minX);
    const sy = (h - 44) / (track.bounds.maxY - track.bounds.minY);
    const scale = Math.min(sx, sy);
    const ox = x0 + 18 + ((w - 36) - (track.bounds.maxX - track.bounds.minX) * scale) / 2;
    const oy = y0 + 30 + ((h - 44) - (track.bounds.maxY - track.bounds.minY) * scale) / 2;
    const mapX = (wx) => ox + (wx - track.bounds.minX) * scale;
    const mapY = (wy) => oy + (wy - track.bounds.minY) * scale;
    ctx.beginPath();
    ctx.moveTo(mapX(track.samples[0].x), mapY(track.samples[0].y));
    for (const s of track.samples) ctx.lineTo(mapX(s.x), mapY(s.y));
    ctx.closePath();
    ctx.strokeStyle = '#7a8194';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of world.cars) {
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car === world.cars[0] ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawHud(world, screen, best) {
    const player = world.cars[0];
    // Top-left: lap + position on the left, race time + best lap right-aligned, small enough
    // that the two columns never touch.
    panel(16, 16, 250, 96);
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 52, 24, PALETTE.text, '800');
    text(player.finished ? `FINISH #${player.finishPlace}` : `POSISI ${player.place || 1}/4`, 32, 86, 18, PALETTE.gold, '800');
    text(`WAKTU ${formatTime(world.raceTime)}`, 234, 48, 11, PALETTE.muted, '700', 'right');
    text(`BEST ${formatTime(player.bestLap)}`, 234, 80, 11, PALETTE.muted, '700', 'right');
    // Top-right: minimap.
    drawMinimap(world);
    // Bottom-right: speed. The status label sits well above the big number (the number's
    // cap height reaches up to about y=627), so the two can never touch.
    panel(1080, 590, 184, 114);
    text(String(kmh(player.speed)), 1172, 664, 52, PALETTE.text, '800', 'center');
    text('KM/JAM', 1172, 690, 13, PALETTE.muted, '700', 'center');
    text(player.finished ? 'FINISH' : player.offTrack ? 'OFF-TRACK!' : player.drifting ? 'DRIFT!' : 'ON TRACK', 1172, 612, 13, player.finished ? PALETTE.gold : player.offTrack ? '#ff9a5a' : PALETTE.muted, '800', 'center');
    // Bottom-left: lap times + standings.
    panel(16, 560, 300, 144);
    text('KLASEMEN', 32, 586, 13, PALETTE.muted, '800');
    const ranked = [...world.cars].sort((a, b) => (a.place || 9) - (b.place || 9));
    ranked.forEach((car, i) => {
      const y = 612 + i * 24;
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.arc(36, y - 4, 6, 0, Math.PI * 2);
      ctx.fill();
      text(`${car.place || '-'}. ${car.name}`, 50, y, 15, PALETTE.text, '700');
      text(car.finished ? formatTime(car.totalTime) : `LAP ${Math.min(car.lap, LAPS)}`, 300, y, 14, PALETTE.muted, '700', 'right');
    });
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 10, 18, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      text('JEDA', 640, 340, 64, PALETTE.text, '800', 'center');
      text('Tekan P atau klik untuk lanjut', 640, 380, 18, PALETTE.muted, '600', 'center');
    }
  }

  function drawCountdown(world) {
    const shown = Math.ceil(world.countdown);
    ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('BERSIAP…', 640, 300, 28, PALETTE.muted, '800', 'center');
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 150px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(1, shown)), 640, 440);
    text('Gas saat lampu hijau!', 640, 490, 18, PALETTE.text, '600', 'center');
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('MAKE.FUN  •  BEST RACING GAME', 640, 150, 16, PALETTE.gold, '800', 'center');
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SENJA SPRINT', 640, 250);
    text('Grand Prix Pelabuhan — 3 lap melawan 3 rival di sirkuit senja', 640, 292, 20, PALETTE.text, '600', 'center');
    panel(390, 330, 500, 150);
    text('CARA MAIN', 640, 362, 14, PALETTE.muted, '800', 'center');
    text('↑ / W — gas      ↓ / S — rem      ← → / A D — belok', 640, 392, 17, PALETTE.text, '700', 'center');
    text('Rem lebih awal sebelum tikungan, potong apex,', 640, 422, 15, PALETTE.muted, '600', 'center');
    text('dan jangan keluar trek — pasir pelabuhan itu lambat.', 640, 446, 15, PALETTE.muted, '600', 'center');
    if (best) text(`Waktu terbaikmu: ${formatTime(best / 1000)}`, 640, 500, 16, PALETTE.gold, '700', 'center');
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.roundRect(BUTTON_START.x, BUTTON_START.y, BUTTON_START.w, BUTTON_START.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('▶  MULAI BALAPAN', 640, BUTTON_START.y + 42, 24, '#fff', '800', 'center');
    text('atau tekan Enter / Spasi  •  klik juga bisa', 640, BUTTON_START.y + 92, 14, PALETTE.muted, '600', 'center');
  }

  function drawResults(world, best) {
    const player = world.cars[0];
    ctx.fillStyle = 'rgba(8, 10, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(340, 96, 600, 420);
    const title = player.finishPlace === 1 ? 'JUARA!' : `FINISH #${player.finishPlace}`;
    text(title, 640, 168, 52, PALETTE.gold, '800', 'center');
    text(`Total ${formatTime(player.totalTime)}  •  Lap terbaik ${formatTime(player.bestLap)}`, 640, 204, 18, PALETTE.text, '700', 'center');
    const stars = player.finishPlace === 1 ? 3 : player.finishPlace === 2 ? 2 : 1;
    text('★'.repeat(stars) + '☆'.repeat(3 - stars), 640, 252, 40, PALETTE.gold, '800', 'center');
    text('HASIL AKHIR', 640, 296, 14, PALETTE.muted, '800', 'center');
    const ranked = [...world.cars].sort((a, b) => a.finishPlace - b.finishPlace);
    ranked.forEach((car, i) => {
      const y = 326 + i * 30;
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.arc(430, y - 5, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${car.finishPlace}. ${car.name}`, 450, y, 18, car === player ? PALETTE.gold : PALETTE.text, '800');
      text(formatTime(car.totalTime), 890, y, 18, PALETTE.muted, '700', 'right');
    });
    if (best) text(`Rekor sirkuitmu: ${formatTime(best / 1000)}`, 640, 470, 15, PALETTE.muted, '700', 'center');
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.roundRect(BUTTON_AGAIN.x, BUTTON_AGAIN.y, BUTTON_AGAIN.w, BUTTON_AGAIN.h, 12);
    ctx.fill();
    text('↻  BALAPAN LAGI', 640, BUTTON_AGAIN.y + 42, 22, '#fff', '800', 'center');
    // Confetti over the results screen (seeded pieces, falling with the frozen raceTime,
    // so the screenshot is the same on every run).
    for (const p of confetti) {
      const y = (p.y + world.raceTime * 34 * p.v) % 740 - 10;
      const x = p.x + Math.sin(world.raceTime * 1.5 + p.ph) * 10;
      ctx.fillStyle = p.c;
      ctx.fillRect(x, y, p.s, p.s * 0.6);
    }
  }

  function draw(state, screen, best) {
    const { world } = state;
    const player = world.cars[0];
    drawBackdrop(world);
    // Camera follows the player, eased, clamped to the world. On the title screen it sits
    // higher, so the cars on the grid show below the title panel instead of under it.
    const titleLift = screen === SCREEN_TITLE ? 340 : 0;
    const targetX = player.x - VIEW.width / 2 / ZOOM;
    const targetY = player.y - VIEW.height / 2 / ZOOM - titleLift;
    cam.x += (targetX - cam.x) * 0.12;
    cam.y += (targetY - cam.y) * 0.12;
    const b = world.track.bounds;
    cam.x = Math.max(b.minX - 420, Math.min(b.maxX - VIEW.width / ZOOM + 420, cam.x));
    cam.y = Math.max(b.minY - 420, Math.min(b.maxY - VIEW.height / ZOOM + 420, cam.y));
    ctx.save();
    ctx.scale(ZOOM, ZOOM);
    ctx.translate(-cam.x, -cam.y);
    drawGround(world);
    drawTrack(world);
    for (const car of world.cars) drawSkids(car);
    for (const car of world.cars) drawSmoke(car);
    drawScenery(world, screen);
    for (const car of world.cars) drawCar(car, car === player, screen !== SCREEN_OVER);
    ctx.restore();

    drawHud(world, screen, best);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (world.phase === 'countdown') drawCountdown(world);
    else if (screen === SCREEN_OVER) drawResults(world, best);
  }

  return { draw };
}
