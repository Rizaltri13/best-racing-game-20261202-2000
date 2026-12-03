// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, countdown, race (pausable) and results.
//
// ?seed=N fixes the scenery and the rivals' jitter. ?shot=title|race|finish|results (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, resetWorld, startRace, stepWorld, EVENT_BEST, EVENT_BUMP, EVENT_COUNT, EVENT_FINISH, EVENT_GO, EVENT_LAP } from './world.js';
import { autopilotSteer, autopilotThrottle } from './car.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, BUTTON_START, BUTTON_AGAIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack(createRandom(seed));
const world = createWorld(track, createRandom(seed ^ 0x9e3779b9));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function inside(point, rect) {
  return point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function runShot(name) {
  // Read-only handle for the screenshot harness, as in runGame.
  window.__senja = { world, get screen() { return stageScreen; }, get best() { return 0; } };
  const scene = stageShot(name, world);
  stageScreen = scene.screen;
  // Paint many frames: the follow camera eases toward the car, so a couple of paints would
  // still show wherever it started. Sixty frames settle it on the scene.
  let painted = 0;
  function paint() {
    renderer.draw({ world }, scene.screen, 0);
    painted += 1;
    if (painted < 60) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

let stageScreen = SCREEN_TITLE;

  function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Read-only handle for automated play-tests (browser automation only).
  window.__senja = { world, get screen() { return screen; }, get best() { return best; } };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    resetWorld(world);
    accumulator = 0;
    startRace(world);
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Balapan dimulai. Tiga lap, tiga rival.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    audio.finish();
    const player = world.cars[0];
    const totalMs = Math.round((player.totalTime ?? 0) * 1000);
    if (player.totalTime !== null && (best === 0 || totalMs < best)) {
      best = totalMs;
      saveBest(best);
    }
    announce(`Finish. Posisi ${player.finishPlace} dari 4. Waktu ${totalMs / 1000} detik.`);
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event === EVENT_COUNT) audio.count();
      else if (event === EVENT_GO) audio.go();
      else if (event === EVENT_LAP) audio.lap();
      else if (event === EVENT_BEST) audio.best();
      else if (event === EVENT_BUMP) audio.bump();
      else if (event === EVENT_FINISH) finishRace();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_PAUSED) return;
    // Play-test hook: window.__senjaAuto drives the player with the autopilot instead of the keys.
    const drive = window.__senjaAuto
      ? { steer: autopilotSteer(world.cars[0], track, world.cars[0].lookAhead + 40, world.cars[0].lineOffset), throttle: autopilotThrottle(world.cars[0], track) }
      : input.drive();
    const events = stepWorld(world, drive);
    handleEvents(events);
    const player = world.cars[0];
    if (world.phase === 'race' || world.phase === 'countdown') {
      audio.engine(Math.abs(player.speed) / 430, drive.throttle, player.drifting);
    } else {
      audio.idle();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) audio.unlock();
    if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM || inside(click, BUTTON_START))) {
      beginRace();
      return;
    }
    if (screen === SCREEN_OVER && (actions & ACTION_CONFIRM || inside(click, BUTTON_AGAIN))) {
      beginRace();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.idle();
        announce('Jeda.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Lanjut balapan.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw({ world }, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.idle();
      announce('Jeda.');
    }
  });

  announce('Senja Sprint. Tekan Enter atau klik untuk mulai balapan.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
