// The screenshot scenes behind ?shot=title|race|finish|results. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same autopilot the AI
// rivals use, so the frame is what a short race really looks like and the same seed always gives
// the same frame.
import { stepWorld, startRace, PHASE_RACE, PHASE_FINISHED } from './world.js';
import { autopilotSteer, autopilotThrottle } from './car.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Drive the player car with the autopilot for one fixed step. */
function autopilotStep(world) {
  const player = world.cars[0];
  const steer = autopilotSteer(player, world.track, player.lookAhead + 40, player.lineOffset);
  const throttle = autopilotThrottle(player, world.track);
  return stepWorld(world, { steer, throttle });
}

/** Run the race forward until `done(world)` is true, or `maxSteps` pass. */
function runUntil(world, done, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    autopilotStep(world);
    if (done(world)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * title: cars on the grid, lights not yet out. race: mid-race on lap 2. finish: the player
 * crossing the line on lap 3. results: the race over, standings on screen.
 */
export function stageShot(name, world) {
  if (name !== 'race' && name !== 'finish' && name !== 'results') {
    return { screen: SCREEN_TITLE };
  }
  // Shot staging only: rivals run a touch slower (see world.shotMode) so the staged
  // finish/results frames show a player win. Real races never set this flag.
  world.shotMode = true;
  startRace(world);
  // Countdown ticks with no driving; stop as soon as the lights go green.
  for (let i = 0; i < 400 && world.phase !== PHASE_RACE; i += 1) stepWorld(world, { steer: 0, throttle: 0 });
  if (world.phase !== PHASE_RACE) return { screen: SCREEN_PLAY };

  if (name === 'race') {
    runUntil(world, (w) => w.cars[0].lap >= 2 && w.cars[0].progress > 1.35 * w.track.length, 60 * 120);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    runUntil(world, (w) => w.cars[0].progress > 2.92 * w.track.length, 60 * 180);
    return { screen: SCREEN_PLAY };
  }
  runUntil(world, (w) => w.phase === PHASE_FINISHED, 60 * 240);
  return { screen: SCREEN_OVER };
}
