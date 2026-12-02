// path-view.js - "your path vs the perfect path": the ideal straight line to each
// target against the path the mouse actually took, the grip-angle rotation and
// the per-direction path diagnostics. Pure helpers are exported for the tests;
// the render functions only build markup.
import { rotationConfirmed } from './analysis.js';
import { DIR8 } from './omni-core.js';

const HISTORY_KEY = 'aimpath.rotationHistory';
const HISTORY_LEN = 6;

// ------------------------------------------------------------------ pure helpers

/**
 * A flick's path in the frame of its ideal line: u along the line to the target
 * (0 = where the aim was at spawn, 1 = the target centre), v to its left
 * (counter-clockwise), both in units of the required distance. Measured in
 * mouse counts, which are proportional to view angle, so a straight hand
 * stroke stays straight here even though it bends on a perspective screen.
 * `primaryAt` is the point where the primary submovement ended (or null).
 */
export function normalisedPath(trial, result = null, maxPoints = 160) {
  const [rx, ry] = trial.req;
  const len = Math.hypot(rx, ry);
  if (!(len > 0)) return null;
  const ux = rx / len, uy = ry / len;
  const toUV = (x, y) => [(x * ux + y * uy) / len, (x * uy - y * ux) / len];
  const n = trial.t.length;
  const step = Math.max(1, Math.ceil(n / maxPoints));
  const points = [];
  for (let i = 0; i < n; i += step) points.push(toUV(trial.x[i], trial.y[i]));
  if ((n - 1) % step) points.push(toUV(trial.x[n - 1], trial.y[n - 1]));
  let primaryAt = null;
  if (result?.ok && Number.isFinite(result.onsetMs) && Number.isFinite(result.primaryMs)) {
    const tEnd = result.onsetMs + result.primaryMs;
    let k = 0;
    while (k < n - 1 && trial.t[k + 1] <= tEnd) k++;
    primaryAt = toUV(trial.x[k], trial.y[k]);
  }
  return { points, primaryAt, radius: trial.ampDeg > 0 && trial.radiusDeg > 0 ? trial.radiusDeg / trial.ampDeg : null };
}

const storage = () => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

export function rotationHistory(store = storage()) {
  try {
    const v = JSON.parse(store?.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.created === 'string') : [];
  } catch {
    return [];
  }
}

/** Remembers this session's rotation estimate, so the next calibration can confirm it. */
export function rememberRotation(created, rot, store = storage()) {
  if (!store || !created || !rot?.available) return;
  const entry = { created, passed: !!rot.passed, changeDeg: rot.changeDeg, suggestedDeg: rot.suggestedDeg, handDeg: rot.handDeg };
  const list = rotationHistory(store).filter((e) => e.created !== created);
  list.push(entry);
  list.sort((a, b) => a.created.localeCompare(b.created));
  try { store.setItem(HISTORY_KEY, JSON.stringify(list.slice(-HISTORY_LEN))); } catch { /* full or blocked */ }
}

/** The most recent earlier session's estimate, or null. */
export function previousRotation(created, store = storage()) {
  const earlier = rotationHistory(store).filter((e) => created && e.created < created);
  return earlier.length ? earlier[earlier.length - 1] : null;
}

/**
 * What to say and do about the grip-angle rotation:
 * { state: 'unavailable'|'none'|'pending'|'confirmed', canApply, title, text }.
 */
export function rotationStatus(rot, previous) {
  if (!rot || !rot.available) {
    return { state: 'unavailable', canApply: false, title: 'Grip angle: not measured yet', text: rot?.reason || 'Needs hidden-target flicks.' };
  }
  const twist = `${Math.abs(rot.handDeg).toFixed(1)}° ${rot.handDeg > 0 ? 'counter-clockwise' : 'clockwise'}`;
  if (!rot.passed) {
    return {
      state: 'none', canApply: false, title: 'Grip angle: no consistent twist',
      text: `Your flicks lean ${twist} on average, which is not consistent enough to correct (it needs to be clear, at least ${1.5}°, and the same in both halves of your data and in most directions). Nothing is rotated.`,
    };
  }
  const step = `${rot.changeDeg > 0 ? '+' : ''}${rot.changeDeg.toFixed(1)}°${rot.capped ? ' (capped at 3° per calibration)' : ''}`;
  if (rotationConfirmed(rot, previous)) {
    return {
      state: 'confirmed', canApply: true, title: 'Grip angle: confirmed',
      text: `Your flicks lean ${twist}, the same as last calibration. This is most likely how the mouse sits in your hand. A rotation of ${step} (total ${rot.suggestedDeg.toFixed(1)}°) straightens it.`,
    };
  }
  return {
    state: 'pending', canApply: false, title: 'Grip angle: needs a second calibration',
    text: `Your flicks lean ${twist} (suggested change ${step}). A grip change between sessions looks just like this, so it is applied only when your next calibration finds the same.`,
  };
}

// ------------------------------------------------------------------ markup

const f2 = (v) => (Math.round(v * 100) / 100).toString();

/**
 * SVG of the ideal line against actual paths. paths: normalisedPath() outputs;
 * `selected` is drawn on top. All coordinates in units of the target distance.
 */
export function pathSvg(paths, selected = null, { width = 640, height = 300 } = {}) {
  const u0 = -0.12, u1 = 1.32, vSpan = ((u1 - u0) * height) / width / 2;
  const X = (u) => ((u - u0) / (u1 - u0)) * width;
  const Y = (v) => height / 2 - (v / vSpan) * (height / 2);
  const line = (pts) => pts.map(([u, v], i) => `${i ? 'L' : 'M'}${f2(X(u))} ${f2(Y(v))}`).join('');
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" class="path-svg" role="img" aria-labelledby="path-svg-t path-svg-d">`);
  parts.push('<title id="path-svg-t">Your flicks against the perfect path</title>');
  parts.push('<desc id="path-svg-d">Every flick is turned so its target lies straight to the right. The dashed line is the perfect path; coloured lines are the paths your mouse took, dots are where the first movement ended.</desc>');
  // Distance ticks at 25% steps.
  for (let k = 0; k <= 5; k++) {
    const u = k * 0.25;
    parts.push(`<line class="pv-tick" x1="${f2(X(u))}" y1="0" x2="${f2(X(u))}" y2="${height}"/>`);
    parts.push(`<text class="pv-label" x="${f2(X(u) + 3)}" y="${height - 6}">${k * 25}%</text>`);
  }
  const r = selected?.radius ?? paths.find((p) => p.radius)?.radius ?? 1 / 14;
  parts.push(`<circle class="pv-target" cx="${f2(X(1))}" cy="${f2(Y(0))}" r="${f2((r / (u1 - u0)) * width)}"/>`);
  parts.push(`<line class="pv-ideal" x1="${f2(X(0))}" y1="${f2(Y(0))}" x2="${f2(X(1))}" y2="${f2(Y(0))}"/>`);
  parts.push(`<circle class="pv-start" cx="${f2(X(0))}" cy="${f2(Y(0))}" r="4"/>`);
  for (const p of paths) if (p !== selected) parts.push(`<path class="pv-path" d="${line(p.points)}"/>`);
  for (const p of paths) {
    if (p !== selected && p.primaryAt) parts.push(`<circle class="pv-end" cx="${f2(X(p.primaryAt[0]))}" cy="${f2(Y(p.primaryAt[1]))}" r="2.2"/>`);
  }
  if (selected) {
    parts.push(`<path class="pv-path pv-sel" d="${line(selected.points)}"/>`);
    if (selected.primaryAt) parts.push(`<circle class="pv-end pv-sel-end" cx="${f2(X(selected.primaryAt[0]))}" cy="${f2(Y(selected.primaryAt[1]))}" r="5"/>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

/** Rows for the per-direction diagnostics table. */
export function diagnosticRows(nf) {
  const d = nf?.diagnostics;
  if (!d) return [];
  const rot = nf.rotation;
  const flagged = nf.crossCheck?.flagged8 || [];
  return d.map((row, k) => ({
    name: DIR8[k],
    theta: row.theta,
    headingDeg: rot?.perDirection8?.[k] ?? null,
    curvature: row.curvature,
    mergeRate: row.mergeRate,
    rejectRate: row.rejectRate,
    missRatio: row.missRatio,
    probes: row.probes,
    crossCheck: nf.crossCheck?.available ? (flagged[k] ? 'disagree' : 'agree') : null,
  }));
}
