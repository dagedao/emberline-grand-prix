// Emberline Grand Prix — entry point. Owns the screen state machine (title,
// countdown, racing, results, paused), the frame loop, and the deterministic
// ?shot= mode the screenshots are taken in. The race itself lives in world.js.

import { CARS, TRACK } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { buildTrack } from './track.js';
import { createRace } from './world.js';
import { createRenderer } from './render.js';
import { createShotRace } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);
const track = buildTrack();

const params = new URLSearchParams(window.location.search);
const shotScene = params.get('shot');
const seedParam = Number(params.get('seed') ?? 20261203);

// The screen the player is on: title | racing | results | paused.
let screen = 'title';
let selectedCar = 'comet';
let race = createRace(track, selectedCar, seedParam);
let titleBoxes = [];
let lastTime = performance.now();
let paused = false;

function resize() {
  // One canvas pixel per CSS pixel: the screenshots are taken at 1280x720
  // and the HUD is laid out in those pixels.
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function startRace() {
  audio.unlock();
  race = createRace(track, selectedCar, seedParam + Math.floor(Math.random() * 1000));
  screen = 'racing';
  statusLine.textContent = 'Race started. Three laps of the Emberline Circuit.';
}

function backToTitle() {
  race = createRace(track, selectedCar, seedParam);
  screen = 'title';
}

function titleClicked() {
  const mouse = input.mouse;
  for (const box of titleBoxes) {
    if (mouse.x >= box.x && mouse.x <= box.x + box.w && mouse.y >= box.y && mouse.y <= box.y + box.h) {
      selectedCar = box.id;
      audio.unlock();
      return true;
    }
  }
  const bx = canvas.width / 2 - 130;
  const by = 510;
  if (mouse.x >= bx && mouse.x <= bx + 260 && mouse.y >= by && mouse.y <= by + 58) {
    startRace();
    return true;
  }
  return false;
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  if (shotScene) {
    // Deterministic scene: stage once, draw once, signal readiness.
    renderer.drawRace(race, time);
    if (race.state === 'finished') renderer.drawResults(race);
    if (!window.__shotReady) window.__shotReady = true;
    input.endFrame();
    return;
  }

  if (input.wasPressed('mute')) {
    const muted = audio.toggleMute();
    statusLine.textContent = muted ? 'Sound muted.' : 'Sound on.';
  }

  if (screen === 'title') {
    if (input.clicked) titleClicked();
    if (input.wasPressed('confirm')) startRace();
    if (input.wasPressed('left') || input.wasPressed('right')) {
      const ids = Object.keys(CARS);
      const i = ids.indexOf(selectedCar);
      selectedCar = ids[(i + (input.wasPressed('right') ? 1 : ids.length - 1)) % ids.length];
    }
    titleBoxes = renderer.drawTitle(selectedCar, input.mouse);
  } else if (screen === 'racing') {
    if (input.wasPressed('pause')) {
      paused = !paused;
      statusLine.textContent = paused ? 'Paused.' : 'Resumed.';
    }
    if (input.wasPressed('restart')) {
      startRace();
      paused = false;
    }
    if (!paused) {
      audio.unlock();
      race.step(dt, input);
      for (const event of race.events) {
        if (event === 'light') audio.light();
        if (event === 'go') audio.go();
        if (event === 'lap') audio.lap();
        if (event === 'scrape') audio.scrape();
        if (event === 'finish') audio.finish();
      }
      race.events.length = 0;
      audio.engine(Math.min(1, Math.abs(race.player.speed) / (CARS[selectedCar]?.topSpeed ?? 470)), race.state === 'racing');
      audio.skid(race.player.sliding);
      if (race.state === 'finished') {
        screen = 'results';
        statusLine.textContent = `Race complete. You finished ${race.player.place} of 4.`;
      }
    }
    renderer.drawRace(race, time);
    if (paused) renderer.drawPaused();
  } else if (screen === 'results') {
    if (input.wasPressed('restart')) startRace();
    if (input.wasPressed('pause')) backToTitle();
    renderer.drawRace(race, time);
    renderer.drawResults(race);
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

if (shotScene) {
  // Stage the scene before the first frame: the shot is a still of the race
  // at a fixed moment, so nothing after this frame may move it.
  const sceneRace = createShotRace(track, selectedCar, shotScene);
  race = sceneRace;
  screen = 'racing';
  renderer.drawRace(race, 0);
  if (race.state === 'finished') renderer.drawResults(race);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
