// sim.mjs - simulated players for the ideal-path and probe-trial tests.
//
// An extension of the flick simulator in analysis.test.mjs: minimum-jerk
// primary + corrective submovements, recorded like the app (an event only when
// the reported position changes, a held sample at the end). Added:
//   rotDeg      the hand's heading error (deg CCW), constant or theta => deg
//   curve       arc bulge of the primary path (sideways / length), theta => fraction;
//               an arc ends on its chord, so it changes the path but not the endpoint
//   occluded    probe trial: the target vanishes at onset, so there is no
//               corrective submovement and the recorder stops at the first stop
//   applied     adapter profile { gains, linear, rotationCdeg } applied to the output
//   missClick   a click when the primary ends (a miss unless it landed in the target)
import { gainAt } from '../js/omni-core.js';

export const DEG_PER_COUNT = 0.022;

const mj = (tau) => (tau <= 0 ? 0 : tau >= 1 ? 1 : tau ** 3 * (10 - 15 * tau + 6 * tau * tau));
const fn = (v) => (typeof v === 'function' ? v : () => v);

export function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function simulateFlick(rng, {
  theta, dist, bias = () => 1, ratio = null, noise = 0.06, kind = 'out',
  rotDeg = 0, rotNoise = 2, curve = 0, occluded = false, applied = null,
  gap = [-60, 40], d2 = [100, 160], radiusFrac = 1 / 14, pollMs = 1, missClick = false, blankDelay = 15,
}) {
  const a = (theta * Math.PI) / 180;
  const ux = Math.cos(a), uy = -Math.sin(a);
  const outGain = applied ? gainAt(applied.gains, theta, !!applied.linear) : 1;
  const rot = applied ? ((applied.rotationCdeg || 0) / 100) * (Math.PI / 180) : 0;
  const hand = ratio ?? bias(theta) * (1 + noise * gauss(rng));
  const head = ((fn(rotDeg)(theta) + rotNoise * gauss(rng)) * Math.PI) / 180;
  const bulge = fn(curve)(theta);
  const rt = 170 + 90 * rng();
  const d1 = 150 + 0.06 * dist + 40 * rng();
  const g = gap[0] + (gap[1] - gap[0]) * rng();
  const dur2 = d2[0] + (d2[1] - d2[0]) * rng();
  // Output-space primary: the hand's vector (heading error, extent) through the adapter.
  const hx = Math.cos(head) * hand * dist, hy = Math.sin(head) * hand * dist;     // along / left of the line, counts
  const out = (al, le) => {
    // (along, left) in hand space -> HID output counts, with gain and adapter rotation.
    const ang = a + Math.atan2(le, al) + rot, len = Math.hypot(al, le) * outGain;
    return [len * Math.cos(ang), -len * Math.sin(ang)];
  };
  const [pxEnd, pyEnd] = out(hx, hy);
  const missAlong = Math.hypot(pxEnd - ux * dist, pyEnd - uy * dist);
  const corrects = !occluded && missAlong > radiusFrac * dist;
  const tEndPrimary = rt + d1;
  const endMs = Math.round(occluded
    ? tEndPrimary + 80 + 20 * rng()
    : rt + (corrects ? Math.max(d1, d1 + g + dur2) : d1) + 60 + 100 * rng());
  const phase = pollMs > 1 ? Math.floor(pollMs * rng()) : 0;
  const t = [0], x = [0], y = [0];
  let cx = 0, cy = 0;
  for (let ms = 1; ms <= endMs; ms++) {
    const p1 = mj((ms - rt) / d1), p2 = corrects ? mj((ms - rt - d1 - g) / dur2) : 0;
    // Primary along the (possibly curved) path in hand space, then the correction
    // carries the output from the primary's endpoint to the target.
    const al = hx * p1 - hy * 4 * bulge * p1 * (1 - p1);
    const le = hy * p1 + hx * 4 * bulge * p1 * (1 - p1);
    const [ox, oy] = out(al, le);
    const tx = ox + (ux * dist - pxEnd) * p2, ty = oy + (uy * dist - pyEnd) * p2;
    if ((ms + phase) % pollMs) continue;
    const nx = Math.round(tx), ny = Math.round(ty);
    if (nx !== cx || ny !== cy) { t.push(ms); x.push(nx); y.push(ny); cx = nx; cy = ny; }
  }
  if (endMs > t[t.length - 1]) { t.push(endMs); x.push(cx); y.push(cy); }
  const trial = {
    kind, req: [ux * dist, uy * dist], t, x, y, applied, degPerCount: DEG_PER_COUNT,
    endMs, hitMs: occluded ? null : endMs, hand, corrected: corrects, probe: occluded,
  };
  if (occluded) trial.blankMs = rt + blankDelay;
  if (missClick && !occluded) {
    trial.clickLog = [{ t: Math.round(tEndPrimary + 30), hit: !corrects }];
    if (corrects) trial.clickLog.push({ t: endMs, hit: true });
  }
  return trial;
}

/**
 * A session like the app records: rounds of 48 targets (16 directions x 3
 * amplitudes), every probeEvery-th outward flick a probe (default every other one,
 * as in the app), return flicks visible.
 */
export function simSession(rng, { rounds = 5, probeEvery = 2, returns = true, dirWeight = null, ...flick } = {}) {
  const trials = [];
  let n = 0;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < 48; i++) {
      let theta = (((i % 16) * 22.5 + (rng() - 0.5) * 22.5) + 360) % 360;
      if (dirWeight && rng() > dirWeight(theta)) theta = (theta + 180) % 360;
      const amp = [8, 16, 28][Math.floor(i / 16)];
      const dist = amp / DEG_PER_COUNT;
      const occluded = probeEvery > 0 && n++ % probeEvery === 0;
      trials.push(simulateFlick(rng, { ...flick, theta, dist, occluded }));
      if (returns) trials.push(simulateFlick(rng, { ...flick, theta: (theta + 180) % 360, dist, kind: 'return' }));
    }
  }
  return trials;
}
