// The circuit: a closed Catmull-Rom spline through the control points, sampled
// into a centreline with cumulative distances, so any point on the track knows
// how far around the lap it is. The race uses it for laps, positions, AI
// steering and the off-track test; the renderer uses it to draw the asphalt.

import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = TRACK_POINTS.length;
  const samples = [];
  const perSegment = Math.floor(TRACK.samples / n);
  for (let i = 0; i < n; i++) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      samples.push(catmullRom(p0, p1, p2, p3, j / perSegment));
    }
  }
  // Cumulative distance around the loop, and a unit tangent per sample.
  const dist = new Float64Array(samples.length + 1);
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = dist[samples.length];
  const tangents = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  });
  // Curvature ahead: the angle change over the next stretch, for AI braking.
  const curvature = samples.map((_, i) => {
    const a = tangents[i];
    const b = tangents[(i + 24) % samples.length];
    return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
  });

  // Nearest sample to a point, searching near the last known sample first
  // (cars move a little per frame, so a local window is almost always right).
  function nearest(x, y, hint = 0) {
    let best = hint;
    let bestD = Infinity;
    const span = 40;
    for (let k = -span; k <= span; k++) {
      const i = (hint + k + samples.length) % samples.length;
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the local window is far away (a teleport or the first query), scan all.
    if (bestD > 400 * 400) {
      for (let i = 0; i < samples.length; i++) {
        const dx = samples[i][0] - x;
        const dy = samples[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  return {
    samples,
    dist,
    length,
    tangents,
    curvature,
    halfWidth: TRACK.width / 2,
    // Signed distance from the centreline: negative is inside the loop's left.
    lateral(x, y, sampleIndex) {
      const s = samples[sampleIndex];
      const t = tangents[sampleIndex];
      const nx = -t[1];
      const ny = t[0];
      return (x - s[0]) * nx + (y - s[1]) * ny;
    },
    // Is a point on the asphalt? Returns { onTrack, offBy }.
    offTrack(x, y, sampleIndex) {
      const near = nearest(x, y, sampleIndex);
      return { onTrack: near.dist <= this.halfWidth, offBy: near.dist - this.halfWidth, sample: near.index };
    },
    nearest,
    // A point `ahead` metres along the centreline from a sample, for AI aiming.
    pointAhead(sampleIndex, metres) {
      let target = dist[sampleIndex] + metres;
      if (target >= length) target -= length;
      let lo = 0;
      let hi = samples.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (dist[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return samples[lo % samples.length];
    },
    // The tightest bend in the next stretch, for AI braking.
    bendAhead(sampleIndex, metres) {
      const steps = Math.ceil((metres / length) * samples.length);
      let worst = 0;
      for (let k = 0; k < steps; k++) worst = Math.max(worst, curvature[(sampleIndex + k) % samples.length]);
      return worst;
    },
  };
}
