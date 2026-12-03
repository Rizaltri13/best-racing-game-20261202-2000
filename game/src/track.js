// The harbour circuit: a closed Catmull-Rom loop sampled into dense centreline points, with the
// geometry the race, the AI and the renderer all share — nearest-point lookup, curvature, kerbs,
// the start/finish line and the scenery that sits beside the road.
import { TRACK } from './config.js';

/** Control points of the loop, in world pixels (y grows downward). The straight at the bottom is the start/finish. */
const CONTROL = [
  [520, 1720], [1120, 1720], [1680, 1680], [2180, 1520], [2560, 1240], [2820, 900],
  [2780, 520], [2380, 300], [1820, 340], [1300, 300], [920, 460], [720, 820],
  [660, 1220], [460, 1520],
];

/** World-space step between sampled centreline points, in pixels. */
const SAMPLE_STEP = 9;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed loop into evenly spaced points with headings and curvature. */
function sampleLoop() {
  const count = CONTROL.length;
  const raw = [];
  const perSegment = 24;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL[(i - 1 + count) % count];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % count];
    const p3 = CONTROL[(i + 2) % count];
    for (let s = 0; s < perSegment; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / perSegment));
  }
  // Resample by arc length so every point is SAMPLE_STEP apart.
  const points = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    let d = carry;
    while (d < len) {
      const t = d / len;
      points.push([a[0] + dx * t, a[1] + dy * t]);
      d += SAMPLE_STEP;
    }
    carry = d - len;
  }
  const n = points.length;
  const samples = points.map(([x, y], i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const heading = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    const ahead = points[(i + 12) % n];
    const behind = points[(i - 12 + n) % n];
    const h1 = Math.atan2(ahead[1] - y, ahead[0] - x);
    const h0 = Math.atan2(y - behind[1], x - behind[0]);
    let turn = h1 - h0;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return { x, y, heading, curve: Math.abs(turn) };
  });
  return samples;
}

export function createTrack(random) {
  const samples = sampleLoop();
  const count = samples.length;
  const length = count * SAMPLE_STEP;

  // Kerb runs where the road bends hard: red/white blocks along both edges.
  const kerbs = [];
  let run = null;
  for (let i = 0; i < count; i += 1) {
    const hard = samples[i].curve > 0.16;
    if (hard && run === null) run = i;
    if (!hard && run !== null) {
      if (i - run > 8) kerbs.push({ from: run, to: i });
      run = null;
    }
  }
  if (run !== null && count - run > 8) kerbs.push({ from: run, to: count });

  // Scenery placed once, from the seed: container stacks and cranes outside the road,
  // tyre stacks and palms just off the kerbs. Each item keeps its distance from the centreline.
  const scenery = [];
  const kinds = ['container', 'container', 'crane', 'tyres', 'palm', 'palm', 'tyres'];
  for (let i = 0; i < 90; i += 1) {
    const index = Math.floor(random() * count);
    const side = random() < 0.5 ? -1 : 1;
    const dist = TRACK.halfWidth + 46 + random() * 190;
    const s = samples[index];
    const nx = Math.cos(s.heading + Math.PI / 2) * side;
    const ny = Math.sin(s.heading + Math.PI / 2) * side;
    scenery.push({
      kind: kinds[Math.floor(random() * kinds.length)],
      x: s.x + nx * dist,
      y: s.y + ny * dist,
      angle: random() * Math.PI * 2,
      size: 26 + random() * 34,
    });
  }

  /** Distance from (x, y) to sample i, squared. */
  function dist2(x, y, i) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    return dx * dx + dy * dy;
  }

  return {
    samples,
    count,
    length,
    kerbs,
    scenery,
    /** World bounds of the whole circuit, for the camera and the backdrop. */
    bounds: { minX: 380, minY: 220, maxX: 2920, maxY: 1820 },
    /** Index of the sample nearest (x, y), searching a window around `hint` (the last known index). */
    nearest(x, y, hint) {
      const window = 90;
      let best = hint;
      let bestD = dist2(x, y, hint);
      for (let k = 1; k <= window; k += 1) {
        for (const sign of [1, -1]) {
          const i = (hint + sign * k + count) % count;
          const d = dist2(x, y, i);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
      // If the window found nothing close, fall back to a full scan (teleports, first frame).
      if (bestD > 400 * 400) {
        for (let i = 0; i < count; i += 1) {
          const d = dist2(x, y, i);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
      return { index: best, distance: Math.sqrt(bestD) };
    },
    /** Signed progress along the loop, in pixels, between two sample indices. */
    advance(from, to) {
      let d = to - from;
      if (d > count / 2) d -= count;
      if (d < -count / 2) d += count;
      // Guard: a car can only crawl backwards (top reverse speed is 140 px/s, under one
      // sample per fixed step), so a large negative jump in one step can only be a
      // nearest-index glitch when a shoved car crosses sample 0 by the start line — a
      // forward jump across more than half the loop wraps into a big negative here. Ignore
      // it instead of letting progress leap backwards a lap. Forward jumps are left alone:
      // cutting a corner can legitimately move the nearest sample ahead by many places.
      if (d < -10) return 0;
      return d * SAMPLE_STEP;
    },
    /** Point `ahead` pixels past sample `index` along the loop. */
    pointAhead(index, ahead) {
      const steps = Math.round(ahead / SAMPLE_STEP);
      return samples[(index + steps + count) % count];
    },
    /** True when sample `index` sits on a kerb run. */
    onKerb(index) {
      return kerbs.some((k) => index >= k.from && index <= k.to);
    },
  };
}
