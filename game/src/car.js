// One racing car: arcade physics (throttle, brake, steering with speed-sensitive grip and drift),
// the autopilot that steers it along the centreline, and the skid state the renderer draws.
import { TRACK } from './config.js';

const CAR_LENGTH = 46;
const CAR_WIDTH = 24;

/** A car at a grid slot just behind the start line, facing along the track. */
export function createCar(spec, track, slot) {
  const start = track.samples[0];
  const back = track.pointAhead(0, -(30 + slot * 58));
  const lateral = slot % 2 === 0 ? -28 : 28;
  const nx = Math.cos(start.heading + Math.PI / 2);
  const ny = Math.sin(start.heading + Math.PI / 2);
  return {
    name: spec.name,
    colour: spec.colour,
    dark: spec.dark,
    accent: spec.accent,
    ai: spec.ai,
    x: back.x + nx * lateral,
    y: back.y + ny * lateral,
    heading: start.heading,
    speed: 0,
    steer: 0,
    throttle: 0,
    offTrack: false,
    drifting: false,
    /** Pixels travelled along the loop since the green light. */
    progress: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalTime: null,
    finished: false,
    finishPlace: 0,
    /** Grid order until the first position sort runs. */
    place: slot + 1,
    nearest: 0,
    /** AI only: how far it looks ahead, and its lateral offset from the racing line. */
    lookAhead: 195 + slot * 18,
    lineOffset: (slot - 1.5) * 20,
    /** Skid marks the car leaves: [x1, y1, x2, y2] segments, newest last. A segment only ever
        joins two wheel positions from consecutive drifting steps, so the trail never draws a
        straight line across the map between two separate drifts. */
    skidMarks: [],
    /** Rear-wheel positions from the previous step, while drifting; null otherwise. */
    skidPrev: null,
  };
}

/** Steer toward a point `ahead` pixels past the car's nearest sample, with a lateral offset. */
export function autopilotSteer(car, track, ahead, offset) {
  const target = track.pointAhead(car.nearest, ahead);
  const nx = Math.cos(target.heading + Math.PI / 2);
  const ny = Math.sin(target.heading + Math.PI / 2);
  const tx = target.x + nx * offset;
  const ty = target.y + ny * offset;
  let want = Math.atan2(ty - car.y, tx - car.x) - car.heading;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  return Math.max(-1, Math.min(1, want * 2.2));
}

/** The AI's throttle: full gas, but brake early when the road ahead bends hard. */
export function autopilotThrottle(car, track) {
  const near = track.pointAhead(car.nearest, 140).curve;
  const far = track.pointAhead(car.nearest, 300).curve;
  const bend = Math.max(near, far);
  if (bend > 0.48 && car.speed > 200) return -0.9;
  if (bend > 0.34 && car.speed > 310) return -0.5;
  return 1;
}

/** Advance one car a fixed step. `drive` is { steer: -1..1, throttle: -1..1 }. */
export function stepCar(car, track, dt, drive) {
  const was = car.nearest;
  const near = track.nearest(car.x, car.y, car.nearest);
  car.nearest = near.index;
  car.offTrack = near.distance > TRACK.halfWidth;
  const onKerb = track.onKerb(near.index);

  // Steering: full lock at low speed, less as the car goes faster; grip falls away with speed,
  // so a hard turn at speed slides instead of gripping — that slide is the drift.
  const speedRatio = Math.min(1, Math.abs(car.speed) / TRACK.topSpeed);
  const steerAuthority = TRACK.steerRate * (1 - 0.5 * speedRatio);
  const targetSteer = drive.steer * steerAuthority;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  const grip = 1 - TRACK.gripFalloff * speedRatio * Math.abs(drive.steer);
  car.heading += car.steer * grip * dt * Math.sign(car.speed || 1) * (car.speed < -1 ? -1 : 1);
  car.drifting = Math.abs(drive.steer) > 0.7 && Math.abs(car.speed) > 240;

  if (drive.throttle > 0) car.speed += TRACK.accel * drive.throttle * dt;
  else if (drive.throttle < 0) car.speed += TRACK.brake * drive.throttle * dt;
  car.speed -= car.speed * TRACK.drag * dt;
  if (car.offTrack) car.speed -= car.speed * TRACK.offTrackDrag * dt;
  if (onKerb && Math.abs(car.speed) > 120) car.speed -= car.speed * 0.35 * dt;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;
  // Optional per-drive top-speed cap (a fraction of the normal clamp): the shot stager
  // uses it to slow the AI a touch so the staged finish shows a player win. Real play
  // never sets it, so the race balance is untouched.
  const cap = TRACK.topSpeed * 1.04 * (drive.topSpeedMul ?? 1);
  car.speed = Math.max(-140, Math.min(cap, car.speed));

  car.x += Math.cos(car.heading) * car.speed * dt;
  car.y += Math.sin(car.heading) * car.speed * dt;

  // Progress along the loop, from the nearest sample's movement.
  car.progress += track.advance(was, car.nearest);

  if (car.drifting) {
    const back = -CAR_LENGTH / 2 + 4;
    const side = CAR_WIDTH / 2 - 3;
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    const px = Math.cos(car.heading + Math.PI / 2);
    const py = Math.sin(car.heading + Math.PI / 2);
    const wheels = [-1, 1].map((s) => [car.x + cos * back + px * side * s, car.y + sin * back + py * side * s]);
    if (car.skidPrev) {
      for (let w = 0; w < 2; w += 1) {
        car.skidMarks.push([car.skidPrev[w][0], car.skidPrev[w][1], wheels[w][0], wheels[w][1]]);
      }
      if (car.skidMarks.length > 260) car.skidMarks.splice(0, car.skidMarks.length - 260);
    }
    car.skidPrev = wheels;
  } else {
    car.skidPrev = null;
  }
}

export { CAR_LENGTH, CAR_WIDTH };
