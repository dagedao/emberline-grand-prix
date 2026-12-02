// Deterministic ?shot= scenes for the screenshots: each one stages the race
// at a fixed moment with a fixed seed, runs the simulation in fixed steps, and
// tells the page it is ready (window.__shotReady). The pictures are real
// renders of the game's own code — the same world a player drives in.
//   ?shot=start  — the grid under the lights, two reds lit
//   ?shot=race   — lap 2, the player sliding through the S-curves
//   ?shot=duel   — all four cars bunched on the back straight
//   ?shot=finish — the results table after the chequered flag

import { TRACK } from './config.js';
import { createRace, driveAI } from './world.js';

const DT = 1 / 60;

// Drive the player like a keen AI driver, steering a touch too hard so the
// tail steps out in the corners — that is how a real drift gets photographed.
function spiritedDrive(race, car) {
  const ctrl = driveAI(race, car);
  return { ...ctrl, steer: Math.max(-1, Math.min(1, (ctrl.steer ?? 0) * 1.9)) };
}

function runSteps(race, seconds, drivePlayer) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const drive = drivePlayer ? drivePlayer(race, race.player) : { up: true };
    race.step(DT, drive);
    if (race.state === 'finished') break;
  }
}

// Place a car at a centreline sample, facing along the track at a speed.
// `slot` staggers the cars across the asphalt so they read as a bunch.
function placeCar(race, car, sampleIndex, speed, lap = 2, slot = 0) {
  const track = race.track;
  const s = track.samples[sampleIndex % track.samples.length];
  const t = track.tangents[sampleIndex % track.samples.length];
  const nx = -t[1];
  const ny = t[0];
  const offset = (slot - 1.5) * 26;
  car.x = s[0] + nx * offset;
  car.y = s[1] + ny * offset;
  car.angle = Math.atan2(t[1], t[0]);
  car.speed = speed;
  car.vx = t[0] * speed;
  car.vy = t[1] * speed;
  car.sample = sampleIndex % track.samples.length;
  car.raw = track.dist[car.sample];
  car.lap = lap;
  car.totalProgress = (lap - 1) * track.length + track.dist[car.sample];
  car.nextLine = lap * track.length;
  car.lapStart = 32;
}

export function stageShot(race, scene) {
  if (scene === 'start') {
    // On the grid, two lights lit, the field waiting for the third.
    race.state = 'lights';
    race.lightIndex = 2;
    race.lightTimer = 1.65;
    return race;
  }
  if (scene === 'race') {
    // Eighteen seconds of spirited driving: deep into lap 1, sliding through
    // the S-curves with the field spread behind.
    runSteps(race, 18, spiritedDrive);
    race.state = 'racing';
    return race;
  }
  if (scene === 'duel') {
    // Bunch the field on the long back straight at full speed.
    race.state = 'racing';
    race.time = 41.5;
    race.cars.forEach((car, i) => placeCar(race, car, 150 + i * 14, 430 - i * 12, 2, i));
    race.cars.forEach((car) => { car.lapStart = 12.4; car.bestLap = 31.8 + car.place * 0.4; });
    race.updatePlaces();
    return race;
  }
  if (scene === 'finish') {
    // Drive the whole race out, then hold the results table.
    runSteps(race, 200, spiritedDrive);
    race.state = 'finished';
    race.updatePlaces();
    // If the scripted drive somehow did not finish, place the field by hand.
    if (!race.player.finished) {
      race.cars.forEach((car, i) => {
        car.finished = true;
        car.finishTime = 96.4 + i * 1.7;
        car.bestLap = 30.9 + i * 0.5;
        car.lap = TRACK.laps + 1;
      });
      race.updatePlaces();
    }
    return race;
  }
  return race;
}

export function createShotRace(track, playerCarId, scene) {
  const race = createRace(track, playerCarId, 20261203);
  const staged = stageShot(race, scene);
  // Staging drives through the lights, so drop its one-frame notices: the
  // still must not carry a GO! banner or a lap chime from the run-up.
  staged.events.length = 0;
  return staged;
}
