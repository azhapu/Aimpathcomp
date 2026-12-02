import test from 'node:test';
import assert from 'node:assert/strict';
import { normalisedPath, rotationStatus, rememberRotation, previousRotation, rotationHistory, pathSvg, diagnosticRows } from '../js/path-view.js';
import { analyzeTrial, fitProfile, mulberry32 } from '../js/analysis.js';
import { simulateFlick, simSession } from './sim.mjs';

function memoryStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('paths are turned so the target lies at (1, 0); left of the line is +v', () => {
  const rng = mulberry32(1);
  for (const theta of [0, 90, 200, 315]) {
    const tr = simulateFlick(rng, { theta, dist: 700, occluded: true, ratio: 0.9, rotDeg: 5, rotNoise: 0 });
    const p = normalisedPath(tr, analyzeTrial(tr));
    const [u, v] = p.points[p.points.length - 1];
    assert.ok(Math.abs(u - 0.9 * Math.cos((5 * Math.PI) / 180)) < 0.02, `${theta}: u ${u}`);
    assert.ok(Math.abs(v - 0.9 * Math.sin((5 * Math.PI) / 180)) < 0.02, `${theta}: v ${v}`);
    assert.ok(p.primaryAt && Math.abs(p.primaryAt[0] - u) < 0.03);
    assert.ok(p.points.length <= 161);
  }
});

test('the path SVG draws the ideal line, every path and the selected one', () => {
  const rng = mulberry32(2);
  const paths = [0, 1, 2].map((i) => {
    const tr = simulateFlick(rng, { theta: 60 * i, dist: 600, occluded: true });
    return normalisedPath(tr, analyzeTrial(tr));
  });
  const svg = pathSvg(paths, paths[1]);
  assert.match(svg, /class="pv-ideal"/);
  assert.equal((svg.match(/class="pv-path"/g) || []).length, 2);
  assert.equal((svg.match(/pv-sel"/g) || []).length, 1);
  assert.ok(!/NaN/.test(svg));
});

test('rotation history: an earlier session confirms, the same session does not', () => {
  const store = memoryStore();
  const rot = { available: true, passed: true, changeDeg: -2.8, suggestedDeg: -2.8, handDeg: 4 };
  rememberRotation('2026-12-01T10:00:00Z', rot, store);
  rememberRotation('2026-12-01T10:00:00Z', rot, store);  // re-renders do not duplicate
  assert.equal(rotationHistory(store).length, 1);
  assert.equal(previousRotation('2026-12-01T10:00:00Z', store), null);
  const prev = previousRotation('2026-12-02T10:00:00Z', store);
  assert.equal(prev.suggestedDeg, -2.8);
  assert.equal(rotationStatus(rot, null).state, 'pending');
  assert.equal(rotationStatus(rot, null).canApply, false);
  const ok = rotationStatus({ ...rot, changeDeg: -2.5, suggestedDeg: -2.5 }, prev);
  assert.equal(ok.state, 'confirmed');
  assert.ok(ok.canApply);
  assert.equal(rotationStatus({ available: true, passed: false, handDeg: 0.4 }, prev).state, 'none');
  assert.equal(rotationStatus({ available: false, reason: 'x' }, prev).state, 'unavailable');
  for (let d = 3; d < 12; d++) rememberRotation(`2026-12-${String(d).padStart(2, '0')}T10:00:00Z`, rot, store);
  assert.equal(rotationHistory(store).length, 6);
});

test('diagnostic rows carry the cross-check verdict and the uncorrectable heading', () => {
  const res = simSession(mulberry32(3), { rounds: 3, rotDeg: (d) => 4 * Math.cos((d * Math.PI) / 180), rotNoise: 1 }).map((t) => analyzeTrial(t));
  const fit = fitProfile(res, { bootstrap: 0, minTrials: 60 });
  const rows = diagnosticRows(fit);
  assert.equal(rows.length, 8);
  assert.ok(rows[0].headingDeg > 2 && rows[4].headingDeg < -2, JSON.stringify(rows.map((r) => r.headingDeg)));
  assert.ok(rows.every((r) => r.crossCheck === null || r.crossCheck === 'agree' || r.crossCheck === 'disagree'));
});
