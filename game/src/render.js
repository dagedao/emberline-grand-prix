// Everything the player sees: the circuit, the cars, the smoke and sparks,
// the HUD (lap, position, time, speed), the minimap, the title screen with
// car select, the start lights and the results table. The camera follows the
// player's car with a little look-ahead, so speed reads in the frame.

import { CARS, PALETTE, TRACK } from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtSpeed(pxPerSec) {
  return Math.round(Math.abs(pxPerSec) * 0.62); // arcade km/h
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let deco = null; // precomputed dressing: trees, stands, pond

  function trackPath(track) {
    const path = new Path2D();
    const s = track.samples;
    path.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i++) path.lineTo(s[i][0], s[i][1]);
    path.closePath();
    return path;
  }

  function buildDeco(track) {
    const rng = mulberry32(77);
    const trees = [];
    let tries = 0;
    while (trees.length < 90 && tries < 3000) {
      tries++;
      const x = range(rng, 60, 2540);
      const y = range(rng, 60, 1640);
      const near = track.nearest(x, y, 0);
      if (near.dist > TRACK.width / 2 + 90) trees.push({ x, y, r: 12 + rng() * 14 });
    }
    return {
      trees,
      pond: { x: 1560, y: 760, rx: 150, ry: 95 },
      stands: [
        { x: 420, y: 1560, w: 420, h: 46 },
        { x: 1420, y: 1560, w: 420, h: 46 },
      ],
    };
  }

  function drawTrack(track) {
    const path = trackPath(track);
    // Grass base is painted by the caller; here the circuit itself.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Curb ring: alternating red and white dashes on the asphalt's edge.
    ctx.strokeStyle = PALETTE.curbRed;
    ctx.lineWidth = TRACK.width + TRACK.curb * 2;
    ctx.setLineDash([46, 46]);
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.lineDashOffset = 46;
    ctx.stroke(path);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    // Asphalt, then a darker edge and a dashed centre line.
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 3;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgba(245,242,234,0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    // Start/finish: a checkered band across the track at sample 0.
    const s0 = track.samples[0];
    const t0 = track.tangents[0];
    const nx = -t0[1];
    const ny = t0[0];
    const half = TRACK.width / 2;
    const rows = 2;
    const cols = 8;
    const cell = (TRACK.width / cols);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const along = (r - 0.5) * 11;
        const across = -half + c * cell;
        const x = s0[0] + t0[0] * along + nx * across;
        const y = s0[1] + t0[1] * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f2ea';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(t0[1], t0[0]));
        ctx.fillRect(-5.5, 0, 11, cell + 1);
        ctx.restore();
      }
    }
  }

  function drawDeco(track) {
    if (!deco) deco = buildDeco(track);
    // Pond in the infield.
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(deco.pond.x, deco.pond.y, deco.pond.rx, deco.pond.ry, 0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Grandstands along the start straight.
    for (const st of deco.stands) {
      ctx.fillStyle = '#5b6470';
      ctx.fillRect(st.x, st.y, st.w, st.h);
      ctx.fillStyle = '#7c8794';
      for (let i = 0; i < 6; i++) ctx.fillRect(st.x + 8 + i * 68, st.y + 6, 52, 12);
      ctx.fillStyle = '#e8b23a';
      ctx.fillRect(st.x, st.y, st.w, 5);
    }
    // Trees: dark canopy with a lighter crown, scattered outside the asphalt.
    for (const tree of deco.trees) {
      ctx.fillStyle = '#2c5a28';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3f7a3a';
      ctx.beginPath();
      ctx.arc(tree.x - 3, tree.y - 3, tree.r * 0.62, 0, TAU);
      ctx.fill();
    }
  }

  function drawCar(car, isPlayer, time) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const spec = CARS[car.id] ?? {};
    const body = car.color;
    const dark = spec.dark ?? '#333';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 24, 13, 0, 0, TAU);
    ctx.fill();
    // Body: a long nose for the Falcon, a wide body for the Badger.
    const nose = car.id === 'falcon' ? 26 : 22;
    const wide = car.id === 'badger' ? 17 : 15;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-20, -wide, 20 + nose, wide * 2, 6);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.roundRect(-24, -wide - 2, 8, wide * 2 + 4, 3); // rear wing
    ctx.fill();
    // Windshield and roof.
    ctx.fillStyle = '#10151c';
    ctx.beginPath();
    ctx.roundRect(2, -9, 12, 18, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.roundRect(4, -7, 5, 14, 2);
    ctx.fill();
    // Headlights and a racing stripe.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(nose - 2, -wide + 3, 2, 4);
    ctx.fillRect(nose - 2, wide - 7, 2, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-16, -2, 34, 4);
    // Player marker: a small chevron above the car.
    if (isPlayer) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(0, -wide - 12 - Math.sin(time * 5) * 2);
      ctx.lineTo(-7, -wide - 22 - Math.sin(time * 5) * 2);
      ctx.lineTo(7, -wide - 22 - Math.sin(time * 5) * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEffects(race) {
    // Skid marks fade slowly.
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of race.skidMarks) {
      ctx.globalAlpha = Math.min(0.6, m.life * 0.6);
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Drift smoke.
    for (const s of race.smoke) {
      ctx.fillStyle = `rgba(235,235,235,${0.45 * s.life})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (1.6 - s.life * 0.6), 0, TAU);
      ctx.fill();
    }
    // Wall sparks.
    for (const s of race.sparks) {
      ctx.fillStyle = `rgba(255,${180 + Math.floor(60 * s.life)},40,${s.life * 3})`;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
  }

  function drawHud(race, selectedCar) {
    const player = race.player;
    const w = canvas.width;
    const speed = fmtSpeed(player.speed);
    // Top bar: lap, position, time, best lap — kept off the road at the top.
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 460, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`LAP ${Math.min(player.lap, TRACK.laps)}/${TRACK.laps}`, 28, 34);
    const place = player.place ?? 4;
    ctx.fillStyle = place === 1 ? '#ffd94d' : '#fff';
    ctx.fillText(`${place}${['st', 'nd', 'rd'][place - 1] ?? 'th'} / 4`, 150, 34);
    ctx.fillStyle = '#fff';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText(`TIME ${fmtTime(race.time)}`, 28, 60);
    ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, 250, 60);
    // Speed, big, top right.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(w - 212, 12, 200, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${speed}`, w - 68, 40);
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('km/h', w - 30, 40);
    // Speed bar.
    const ratio = Math.min(1, Math.abs(player.speed) / (CARS[selectedCar]?.topSpeed ?? 470));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(w - 196, 58, 168, 6);
    ctx.fillStyle = ratio > 0.92 ? '#ff5d47' : '#2dd4bf';
    ctx.fillRect(w - 196, 58, 168 * ratio, 6);
    ctx.textAlign = 'left';
    // Off-track warning.
    if (player.offTrack) {
      ctx.fillStyle = '#ffb020';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING', w / 2, 108);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    drawMinimap(race);
  }

  function drawMinimap(race) {
    const track = race.track;
    const mw = 210;
    const mh = 132;
    const mx = canvas.width - mw - 12;
    const my = canvas.height - mh - 12;
    const sx = mw / 2600;
    const sy = mh / 1700;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.strokeStyle = '#8b98a8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    track.samples.forEach((p, i) => {
      const x = mx + 8 + p[0] * sx * 0.94;
      const y = my + 8 + p[1] * sy * 0.94;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(mx + 8 + car.x * sx * 0.94, my + 8 + car.y * sy * 0.94, car === race.player ? 6 : 4.5, 0, TAU);
      ctx.fill();
      if (car === race.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawLights(race) {
    const cx = canvas.width / 2;
    const cy = 170;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.8)';
    ctx.beginPath();
    ctx.roundRect(cx - 150, cy - 44, 300, 88, 12);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const lit = race.lightIndex > i;
      ctx.fillStyle = lit ? '#ff2e1f' : '#3a2020';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 30, 0, TAU);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255,80,60,0.35)';
        ctx.beginPath();
        ctx.arc(cx - 90 + i * 90, cy, 40, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTitle(selectedCar, mouse) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.save();
    ctx.fillStyle = '#101820';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5f2ea';
    ctx.textAlign = 'center';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('EMBERLINE', w / 2, 120);
    ctx.fillStyle = '#e8b23a';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('G R A N D   P R I X', w / 2, 162);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '500 19px system-ui, sans-serif';
    ctx.fillText('Three laps of the Emberline Circuit. Brake early for the hairpin,', w / 2, 205);
    ctx.fillText('drift the S-curves, and hold the field behind you to the line.', w / 2, 232);
    // Car select cards.
    const ids = Object.keys(CARS);
    const cardW = 250;
    const gap = 26;
    const total = ids.length * cardW + (ids.length - 1) * gap;
    const x0 = (w - total) / 2;
    const y0 = 280;
    const boxes = [];
    ids.forEach((id, i) => {
      const car = CARS[id];
      const x = x0 + i * (cardW + gap);
      const selected = id === selectedCar;
      const hover = mouse.x >= x && mouse.x <= x + cardW && mouse.y >= y0 && mouse.y <= y0 + 190;
      ctx.fillStyle = selected ? '#1d2b38' : '#18222d';
      ctx.beginPath();
      ctx.roundRect(x, y0, cardW, 190, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? car.color : hover ? '#5b6b7a' : '#2c3a48';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.stroke();
      // Car silhouette, drawn top-down.
      ctx.save();
      ctx.translate(x + cardW / 2, y0 + 62);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-16, -13, 46, 26, 6);
      ctx.fill();
      ctx.fillStyle = car.dark;
      ctx.beginPath();
      ctx.roundRect(-20, -15, 8, 30, 3);
      ctx.fill();
      ctx.fillStyle = '#10151c';
      ctx.beginPath();
      ctx.roundRect(2, -8, 11, 16, 4);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText(car.name, x + cardW / 2, y0 + 122);
      ctx.fillStyle = '#c9d2dc';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(car.blurb, x + cardW / 2, y0 + 148);
      ctx.fillText(`Top ${Math.round(car.topSpeed * 0.62)} km/h · Grip ${car.grip.toFixed(2)}`, x + cardW / 2, y0 + 170);
      boxes.push({ id, x, y: y0, w: cardW, h: 190 });
    });
    // Start button.
    const bx = w / 2 - 130;
    const by = 510;
    const hoverBtn = mouse.x >= bx && mouse.x <= bx + 260 && mouse.y >= by && mouse.y <= by + 58;
    ctx.fillStyle = hoverBtn ? '#f5c542' : '#e8b23a';
    ctx.beginPath();
    ctx.roundRect(bx, by, 260, 58, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1206';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('RACE  ▶', w / 2, by + 30);
    ctx.fillStyle = '#8fa0b0';
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText('Drive: ↑ accelerate · ↓ brake · ← → steer · Space handbrake · M mute · Esc pause', w / 2, 620);
    ctx.fillText('Click a car, then RACE — or press Enter.', w / 2, 648);
    ctx.textAlign = 'left';
    ctx.restore();
    return boxes;
  }

  function drawResults(race) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.82)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8b23a';
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', w / 2, 110);
    const playerPlace = race.player.place;
    ctx.fillStyle = '#fff';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(
      playerPlace === 1 ? 'You won the Emberline Grand Prix!' : `You finished ${playerPlace}${['st', 'nd', 'rd'][playerPlace - 1] ?? 'th'} of 4`,
      w / 2, 152,
    );
    // Standings table.
    const rows = race.places;
    const tableW = 640;
    const x0 = (w - tableW) / 2;
    let y = 210;
    ctx.font = '600 20px system-ui, sans-serif';
    rows.forEach((car, i) => {
      const isPlayer = car === race.player;
      ctx.fillStyle = isPlayer ? 'rgba(232,178,58,0.18)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.roundRect(x0, y, tableW, 52, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x0 + 18, y + 27);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x0 + 62, y + 26, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(car.name === 'You' ? 'You' : car.name, x0 + 84, y + 27);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? fmtTime(car.finishTime) : `LAP ${Math.min(car.lap, TRACK.laps)}/${TRACK.laps}`, x0 + tableW - 150, y + 27);
      ctx.fillStyle = '#c9d2dc';
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillText(`BEST ${fmtTime(car.bestLap)}`, x0 + tableW - 18, y + 27);
      ctx.font = '600 20px system-ui, sans-serif';
      y += 62;
    });
    ctx.fillStyle = '#8fa0b0';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Press R to race again · Esc for the title screen', w / 2, y + 40);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.7)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('Esc to resume · R to restart', canvas.width / 2, canvas.height / 2 + 30);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  return {
    // Draw the race world with the camera on the player. `time` is the
    // running clock, for the player marker's bob.
    drawRace(race, time) {
      const player = race.player;
      const w = canvas.width;
      const h = canvas.height;
      // Camera: player centred, looking a little way down the road.
      const look = 0.22;
      const cx = player.x + player.vx * look - w / 2;
      const cy = player.y + player.vy * look - h / 2;
      // Grass.
      ctx.fillStyle = PALETTE.grass;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(-cx, -cy);
      // Mown stripes across the grass, in world space — kept faint so the
      // circuit, not the lawn, is what the eye follows.
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let x = 0; x < 2600; x += 260) ctx.fillRect(x, 0, 130, 1700);
      drawDeco(race.track);
      drawTrack(race.track);
      drawEffects(race);
      for (const car of race.cars) drawCar(car, car === player, time);
      ctx.restore();
      drawHud(race, player.id);
      if (race.state === 'lights') drawLights(race);
      if (race.state === 'racing' && race.time < 1.2 && race.events.includes('go')) {
        ctx.save();
        ctx.fillStyle = '#7CFC66';
        ctx.font = '800 64px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GO!', w / 2, 260);
        ctx.restore();
      }
    },
    drawTitle,
    drawResults,
    drawPaused,
    fmtTime,
    fmtSpeed,
  };
}
