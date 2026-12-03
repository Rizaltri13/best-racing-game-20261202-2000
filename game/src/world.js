// The race itself: countdown, three laps, positions, car-to-car bumps and the finish.
// The player drives car 0; the other three follow the racing line with the autopilot.
import { CARS, LAPS, STEP } from './config.js';
import { createCar, stepCar, autopilotSteer, autopilotThrottle } from './car.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export const EVENT_COUNT = 'count';
export const EVENT_GO = 'go';
export const EVENT_LAP = 'lap';
export const EVENT_BUMP = 'bump';
export const EVENT_FINISH = 'finish';
export const EVENT_BEST = 'best';

const COUNTDOWN_SECONDS = 3;

/** A fresh race: four cars on the grid, lights about to go out. */
export function createWorld(track, random) {
  const cars = CARS.map((spec, i) => createCar(spec, track, i));
  return {
    track,
    random,
    cars,
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countShown: COUNTDOWN_SECONDS + 1,
    raceTime: 0,
    events: [],
    /** Seconds since the last bump sound, so bumps do not chatter. */
    bumpCooldown: 0,
    /** Best lap of the player, in seconds, across this race. */
    playerBest: null,
    finishedCount: 0,
    /** Shot staging only: when true the AI runs with a slightly lower top-speed cap so
        the staged screenshots show a player win. Never set during real play. */
    shotMode: false,
  };
}

/** Back to the grid for another race. */
export function resetWorld(world) {
  const fresh = createWorld(world.track, world.random);
  Object.assign(world, fresh);
}

function lapOf(car, track) {
  return Math.min(LAPS, Math.floor(car.progress / track.length) + 1);
}

function pushApart(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 40;
  if (d === 0 || d >= min) return 0;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // Closing speed along the line between the cars: only a real hit counts as a bump.
  const closing = Math.abs((b.speed - a.speed) * 0.5) + Math.abs(a.speed - b.speed) * 0.25;
  a.speed *= 0.88;
  b.speed *= 0.88;
  return closing;
}

/** One fixed step. `drive` is the player's { steer, throttle }; returns the events fired. */
export function stepWorld(world, drive) {
  const events = [];
  world.bumpCooldown = Math.max(0, world.bumpCooldown - STEP);

  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown -= STEP;
    const shown = Math.ceil(world.countdown);
    if (shown < world.countShown && shown > 0) {
      world.countShown = shown;
      events.push(EVENT_COUNT);
    }
    // Epsilon: 3 s of 1/60 s steps does not land on exactly 0 in floating point.
    if (world.countdown <= 1e-9) {
      world.phase = PHASE_RACE;
      events.push(EVENT_GO);
    }
    return events;
  }
  if (world.phase !== PHASE_RACE) return events;

  world.raceTime += STEP;
  const player = world.cars[0];

  for (const car of world.cars) {
    if (car.finished) continue;
    if (car.ai) {
      const steer = autopilotSteer(car, world.track, car.lookAhead, car.lineOffset);
      const throttle = autopilotThrottle(car, world.track);
      // Shot mode only: rivals top out 6% slower, so the staged finish is a player win.
      stepCar(car, world.track, STEP, { steer, throttle, topSpeedMul: world.shotMode ? 0.92 : 1 });
    } else {
      // Shot mode only: the player tops out 6% faster as well, so the staged win is a
      // clear one and not a coin flip on bump luck. Real races never set shotMode.
      stepCar(car, world.track, STEP, { ...drive, topSpeedMul: world.shotMode ? 1.06 : 1 });
    }
    const lap = lapOf(car, world.track);
    if (lap > car.lap) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = world.raceTime;
      car.lap = lap;
      if (car === player) {
        events.push(EVENT_LAP);
        if (car.bestLap === null || lapTime < car.bestLap) {
          car.bestLap = lapTime;
          world.playerBest = lapTime;
          events.push(EVENT_BEST);
        }
      }
    }
    if (!car.finished && car.progress >= LAPS * world.track.length) {
      car.finished = true;
      car.totalTime = world.raceTime;
      world.finishedCount += 1;
      car.finishPlace = world.finishedCount;
      if (car === player) events.push(EVENT_FINISH);
    }
  }

  // Bumps: every pair, once per step; only a hard hit makes a sound.
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      const closing = pushApart(world.cars[i], world.cars[j]);
      if (closing > 80 && world.bumpCooldown <= 0) {
        world.bumpCooldown = 0.4;
        events.push(EVENT_BUMP);
      }
    }
  }

  // Positions: finished cars by their finish order, the rest by progress.
  const ranked = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishPlace - b.finishPlace;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((car, i) => {
    car.place = i + 1;
  });
  if (world.finishedCount === world.cars.length) world.phase = PHASE_FINISHED;
  return events;
}

/** Start the lights. */
export function startRace(world) {
  world.phase = PHASE_COUNTDOWN;
  world.countdown = COUNTDOWN_SECONDS;
  world.countShown = COUNTDOWN_SECONDS + 1;
}
