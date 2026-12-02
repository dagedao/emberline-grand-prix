// The race itself: cars, arcade physics, AI drivers, laps, positions and the
// little effects (drift smoke, wall sparks, skid marks) that make speed read.
// A car is driven by heading + speed with a velocity that trails the heading,
// so hard steering at speed slides the tail out — a drift you can see and hear.

import { CARS, PHYSICS, RIVALS, TRACK } from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function makeCar(track, spec, gridSlot, seed) {
  const rng = mulberry32(seed);
  // Grid slots: two rows behind the start line, staggered left/right.
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const back = 46 + row * 62;
  const start = track.samples[0];
  const tangent = track.tangents[0];
  const normal = [-tangent[1], tangent[0]];
  const x = start[0] - tangent[0] * back + normal[0] * side * 30;
  const y = start[1] - tangent[1] * back + normal[1] * side * 30;
  return {
    ...spec,
    x, y,
    angle: Math.atan2(tangent[1], tangent[0]),
    speed: 0,
    vx: 0, vy: 0,
    sample: 0,
    lap: 1,
    progress: -back, // distance around the lap, behind the line at the start
    totalProgress: -back,
    raw: 0, // centreline distance of the nearest sample, for wrap detection
    nextLine: 0, // total progress at which the next start-line crossing falls
    finished: false,
    finishTime: null,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    lastLap: null,
    offTrack: false,
    sliding: 0, // 0..1, how hard the car is drifting right now
    scraping: false,
    skill: spec.skill ?? 1,
    wobble: range(rng, 0, TAU), // per-driver AI wobble phase
    lane: 0, // lateral offset from the centreline the AI aims for, set below
    finishedPlace: null,
  };
}

export function createRace(track, playerCarId, seed = 20261203) {
  const rng = mulberry32(seed);
  const playerSpec = { ...CARS[playerCarId], name: 'You', color: CARS[playerCarId].color, skill: 1 };
  const drivers = [
    makeCar(track, playerSpec, 3, seed + 1),
    ...RIVALS.map((r, i) => makeCar(track, { ...CARS[r.car], name: r.name, color: r.color, skill: r.skill }, i, seed + 10 + i)),
  ];
  // Shuffle the grid a little so the player does not always start last.
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Each driver holds a different line through the corners, so the field
  // spreads across the asphalt instead of piling onto one racing line.
  const lanes = [-26, -9, 9, 26];
  drivers.forEach((car, i) => { car.lane = lanes[i % lanes.length]; });
  order.forEach((driverIndex, slot) => {
    const car = drivers[driverIndex];
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 46 + row * 62;
    const start = track.samples[0];
    const tangent = track.tangents[0];
    const normal = [-tangent[1], tangent[0]];
    car.x = start[0] - tangent[0] * back + normal[0] * side * 30;
    car.y = start[1] - tangent[1] * back + normal[1] * side * 30;
    car.progress = -back;
    car.totalProgress = -back;
  });

  const race = {
    track,
    cars: drivers,
    player: drivers[0],
    time: 0,
    state: 'lights', // lights | racing | finished
    lightIndex: 0,
    lightTimer: 0,
    places: [...drivers], // ranked cars, best first (grid order until the off)
    smoke: [], // {x, y, life, size}
    sparks: [], // {x, y, vx, vy, life}
    skidMarks: [], // {x1, y1, x2, y2, life}
    events: [], // one-frame notices for sound/HUD: 'light', 'go', 'lap', 'finish', 'scrape'
    finishedCount: 0,
    results: [],

    reset(playerCarId2) {
      return createRace(track, playerCarId2, seed + 7);
    },

    // One fixed step of the race. `drive` is the player's input; AI cars drive
    // themselves. Called only while state is 'lights' or 'racing'.
    step(dt, drive) {
      if (this.state === 'lights') {
        this.lightTimer += dt;
        const next = Math.floor(this.lightTimer / 0.8);
        if (next > this.lightIndex && this.lightIndex < 3) {
          this.lightIndex = next;
          this.events.push('light');
        }
        if (this.lightTimer >= 3 * 0.8 + 0.25) {
          this.state = 'racing';
          this.events.push('go');
        }
        return;
      }
      this.time += dt;
      for (const car of this.cars) {
        if (car.finished) continue;
        const isPlayer = car === this.player;
        const ctrl = isPlayer ? drive : driveAI(this, car);
        stepCar(this, car, ctrl, dt);
      }
      this.separateCars();
      this.updatePlaces();
      this.updateEffects(dt);
      // Once the player crosses the line, let the field settle for a moment,
      // then call the race: the results rank unfinished cars by progress.
      // Twelve seconds is enough for a close field to cross the line too, so
      // the table shows finish times instead of a lap count for the trailers.
      if (this.player.finished) {
        this.finishTimer = (this.finishTimer ?? 0) + dt;
        if (this.finishTimer > 12) this.state = 'finished';
      }
      if (this.state === 'racing' && this.finishedCount >= this.cars.length) {
        this.state = 'finished';
      }
    },

    separateCars() {
      for (let i = 0; i < this.cars.length; i++) {
        for (let j = i + 1; j < this.cars.length; j++) {
          const a = this.cars[i];
          const b = this.cars[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const min = PHYSICS.carRadius * 2;
          if (d > 0.01 && d < min) {
            const push = (min - d) / 2;
            const nx = dx / d;
            const ny = dy / d;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
            // A nudge, not a crash: trade a little speed.
            const avg = (a.speed + b.speed) / 2;
            a.speed = avg * 0.98;
            b.speed = avg * 0.98;
          }
        }
      }
    },

    updatePlaces() {
      // Finished cars rank above the field, earliest finisher first; the rest
      // rank by how far around the race they have got.
      const ranked = [...this.cars].sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        return b.totalProgress - a.totalProgress;
      });
      ranked.forEach((car, i) => { car.place = i + 1; });
      this.places = ranked;
    },

    updateEffects(dt) {
      for (const s of this.smoke) s.life -= dt;
      this.smoke = this.smoke.filter((s) => s.life > 0);
      for (const s of this.sparks) {
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      this.sparks = this.sparks.filter((s) => s.life > 0);
      for (const m of this.skidMarks) m.life -= dt * 0.25;
      this.skidMarks = this.skidMarks.filter((m) => m.life > 0);
      if (this.skidMarks.length > 400) this.skidMarks.splice(0, this.skidMarks.length - 400);
    },
  };
  // Rank the grid now, so every car has a place before the lights go out.
  race.updatePlaces();
  return race;
}

// AI: aim at a point ahead on the centreline, brake for the bend coming up,
// and rubber-band a little so the field stays close for a whole race.
// Exported so the deterministic ?shot= scenes can drive the player the same way.
export function driveAI(race, car) {
  const { track } = race;
  const lookAhead = 90 + car.speed * 0.55;
  // Aim at the point ahead, shifted onto the driver's own line across the
  // asphalt, so the field spreads out instead of queuing on the centreline.
  const aimPoint = track.pointAhead(car.sample, lookAhead);
  const aimSample = track.nearest(aimPoint[0], aimPoint[1], car.sample).index;
  const aimTangent = track.tangents[aimSample];
  const nx = -aimTangent[1];
  const ny = aimTangent[0];
  const target = [aimPoint[0] + nx * (car.lane ?? 0), aimPoint[1] + ny * (car.lane ?? 0)];
  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(desired, car.angle) * 1.6));
  // The bend 160 px ahead decides the corner speed; brake early for it.
  const bend = track.bendAhead(car.sample, 170);
  let cornerSpeed = 480;
  if (bend > 0.55) cornerSpeed = 195;
  else if (bend > 0.35) cornerSpeed = 275;
  else if (bend > 0.18) cornerSpeed = 365;
  // Rubber-band: a car behind the leader hurries, a car ahead eases off.
  const leader = race.places[0];
  const gap = leader ? leader.totalProgress - car.totalProgress : 0;
  const band = Math.max(-0.06, Math.min(0.09, gap / 4000));
  const targetSpeed = cornerSpeed * car.skill * (1 + band);
  const throttle = car.speed < targetSpeed;
  return {
    up: throttle,
    down: false,
    left: steer < -0.08,
    right: steer > 0.08,
    steer,
    brake: car.speed > targetSpeed + 25,
  };
}

function stepCar(race, car, ctrl, dt) {
  const { track } = race;
  const spec = CARS[car.id] ?? car;
  const topSpeed = (spec.topSpeed ?? 470) * car.skill;
  const accel = spec.accel ?? 330;
  const grip = (spec.grip ?? 1) * (car.offTrack ? 0.75 : 1);

  // Steering: full lock at low speed, fading as the car gets fast — and no
  // steering at all when the car is standing still (no tank turns).
  const steerAuthority = 1 - (1 - PHYSICS.steerAtSpeed) * Math.min(1, Math.abs(car.speed) / topSpeed);
  const steerInput = ctrl.steer !== undefined ? ctrl.steer : (ctrl.left ? -1 : ctrl.right ? 1 : 0);
  const speedFactor = Math.abs(car.speed) < 5 ? 0 : Math.min(1, Math.abs(car.speed) / 120 + 0.25);
  car.angle += steerInput * PHYSICS.steerRate * steerAuthority * speedFactor * grip * dt * Math.sign(car.speed || 1);

  // Throttle, brake, reverse.
  if (ctrl.up) car.speed += accel * dt;
  else if (ctrl.down) car.speed -= (car.speed > 5 ? (spec.brake ?? 620) : accel * 0.7) * dt;
  else car.speed -= Math.sign(car.speed) * 60 * dt; // coast drag
  if (ctrl.brake) car.speed -= (spec.brake ?? 620) * dt;
  if (car.speed > topSpeed) car.speed = topSpeed;
  if (car.speed < -PHYSICS.reverseSpeed) car.speed = -PHYSICS.reverseSpeed;
  if (Math.abs(car.speed) < 2 && !ctrl.up && !ctrl.down) car.speed = 0;

  // Velocity trails the heading: the gap between them is the drift.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const targetVx = forwardX * car.speed;
  const targetVy = forwardY * car.speed;
  const hardTurn = Math.abs(steerInput) > PHYSICS.driftThreshold && Math.abs(car.speed) > 200;
  const blend = hardTurn ? PHYSICS.driftGrip : 1 - Math.pow(0.0001, dt);
  car.vx += (targetVx - car.vx) * blend;
  car.vy += (targetVy - car.vy) * blend;
  const slip = Math.hypot(car.vx - targetVx, car.vy - targetVy);
  car.sliding = Math.min(1, slip / 160);

  const prevX = car.x;
  const prevY = car.y;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Off-track grass drags; the wall stops the car and throws sparks.
  const near = track.nearest(car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > track.halfWidth;
  if (car.offTrack) {
    car.speed -= PHYSICS.offTrackDrag * dt * Math.sign(car.speed);
    if (near.dist > track.halfWidth + 26) {
      // Push back inside the barrier and scrub speed.
      const s = track.samples[near.index];
      const dx = car.x - s[0];
      const dy = car.y - s[1];
      const d = Math.hypot(dx, dy) || 1;
      const over = near.dist - (track.halfWidth + 26);
      car.x -= (dx / d) * over;
      car.y -= (dy / d) * over;
      car.speed *= PHYSICS.wallBounce;
      car.vx *= PHYSICS.wallBounce;
      car.vy *= PHYSICS.wallBounce;
      if (!car.scraping) {
        car.scraping = true;
        race.events.push('scrape');
        for (let i = 0; i < 8; i++) {
          race.sparks.push({
            x: car.x, y: car.y,
            vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.5) * 320,
            life: 0.35,
          });
        }
      }
    } else {
      car.scraping = false;
    }
  } else {
    car.scraping = false;
  }

  // Skid marks and drift smoke while sliding.
  if (car.sliding > 0.35 && Math.abs(car.speed) > 120) {
    race.skidMarks.push({ x1: prevX, y1: prevY, x2: car.x, y2: car.y, life: 1 });
    if (Math.random() < 0.5) {
      race.smoke.push({ x: car.x - forwardX * 14, y: car.y - forwardY * 14, life: 0.7, size: 9 + Math.random() * 8 });
    }
  }

  // Lap progress: continuous distance around the race, from the grid. The
  // raw centreline distance wraps at the start line, so track the delta and
  // let the total run on; a lap is completed each time the total passes the
  // next multiple of the circuit length (the first crossing starts lap 1).
  const raw = track.dist[car.sample];
  const prevRaw = car.raw ?? raw;
  let delta = raw - prevRaw;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  car.raw = raw;
  car.totalProgress += delta;
  car.progress = car.totalProgress - (car.lap - 1) * track.length;
  if (car.totalProgress >= car.nextLine) {
    car.nextLine += track.length;
    if (car.nextLine > track.length) {
      // A full lap is done (the crossing at 0 only starts the race).
      car.lastLap = race.time - car.lapStart;
      car.lapTimes.push(car.lastLap);
      if (car.bestLap === null || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      car.lapStart = race.time;
      car.lap += 1;
      if (car === race.player) race.events.push('lap');
    } else {
      car.lapStart = race.time;
    }
    if (car.lap > TRACK.laps) {
      car.finished = true;
      car.finishTime = race.time;
      race.finishedCount += 1;
      race.results.push(car);
      if (car === race.player) {
        race.events.push('finish');
        if (race.finishedCount >= race.cars.length) race.state = 'finished';
      }
    }
  }
}
