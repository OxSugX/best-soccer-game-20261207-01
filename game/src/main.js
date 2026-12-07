// Lapangan Senja — boot and the one loop: input is read every frame, the AI
// takes its turn, the world advances in fixed 1/60 s steps (several in a slow
// frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and full-time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom, createWorld, EVENT_GOAL, EVENT_HALF, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_PENALTY_GOAL, EVENT_SAVE, EVENT_WHISTLE } from './world.js';
import { runAi } from './ai.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput(window);
const audio = createAudio();
let screen = SCREEN_TITLE;

// A hook for automated play-testing only: the game never reads it.
window.__senja = { world, get screen() { return screen; } };

function announce(text) {
  if (status) status.textContent = text;
}

function playSounds(events) {
  if (events & EVENT_KICK) audio.kick(0.6);
  if (events & EVENT_PASS) audio.pass();
  if (events & EVENT_GOAL) audio.cheer();
  if (events & EVENT_PENALTY_GOAL) audio.cheer();
  if (events & EVENT_SAVE) audio.save();
  if (events & EVENT_WHISTLE) audio.whistle(events & EVENT_OVER);
  if (events & EVENT_HALF) audio.whistle(false);
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.controlledPlayer());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const snap = input.read();
    audio.unlock();
    if (snap.pause && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      announce(screen === SCREEN_PAUSED ? 'Paused. Press P to resume.' : 'Match resumed.');
    }
    if (screen === SCREEN_TITLE && snap.confirm) {
      screen = SCREEN_PLAY;
      playSounds(world.startMatch());
      announce('Kick-off! Senja FC against Bulan FC.');
    } else if (screen === SCREEN_OVER && snap.confirm) {
      world.reset();
      screen = SCREEN_TITLE;
      announce('Lapangan Senja. Press Enter to kick off.');
    }
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        let events = world.step(STEP, snap, false);
        if (world.state.phase === 'play') events |= world.aiAct(runAi(world));
        playSounds(events);
        if (events & EVENT_GOAL) {
          const s = world.state.score;
          announce(`Goal! Senja ${s.home}, Bulan ${s.away}.`);
        }
        if (events & EVENT_OVER) screen = SCREEN_OVER;
      }
    }
    renderer.draw(world.state, screen, world.controlledPlayer());
  }
  announce('Lapangan Senja. Press Enter to kick off.');
  requestAnimationFrame(frame);
}
