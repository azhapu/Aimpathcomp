// Ideal-path comparison, probe (hidden-target) trials and the grip-angle rotation.
// Acceptance tests from the round-3 council (council/round3-ideal-path/verdict.md).
// Run: node --test "web/test/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTrial, fitProfile, fitRotation, rotationConfirmed, mulberry32 } from '../js/analysis.js';
import { gainAt } from '../js/omni-core.js';
import { simulateFlick, simSession, DEG_PER_COUNT } from './sim.mjs';

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const BIAS = (deg) => {
  const a = (deg * Math.PI) / 180;
  return 1 + 0.07 * Math.cos(a) - 0.04 * Math.sin(a) + 0.03 * Math.cos(2 * a);
};
// Zero-mean arc: flicks to the right bulge one way, to the left the other (a wrist pivot).
const ARC = (deg) => 0.08 * Math.cos((deg * Math.PI) / 180);
const analyze = (trials) => trials.map((t) => analyzeTrial(t));
const rotationOf = (trials, base = 0) => fitRotation(analyze(trials), {}, base);

function measured(ratio, flick, n = 60, seed = 3) {
  const rng = mulberry32(seed + Math.round(ratio * 1000));
  const m = [];
  for (let i = 0; i < n; i++) {
    const r = analyzeTrial(simulateFlick(rng, { theta: 360 * rng(), dist: [8, 16, 28][i % 3] / DEG_PER_COUNT, ratio, rotNoise: 0, ...flick }));
    if (r.ok) m.push(r);
  }
  assert.ok(m.length >= n - 2, `${n - m.length} rejected`);
  return m;
}

test('a probe flick measures a 15% undershoot that merged corrections hide', () => {
  const probe = mean(measured(0.85, { occluded: true }).map((r) => r.ratio));
  assert.ok(Math.abs(probe - 0.85) < 0.02, `probe reads ${probe.toFixed(3)}`);
  // The same flick with the target visible and a correction overlapping by 60-80 ms.
  const visible = mean(measured(0.85, { gap: [-80, -60] }).map((r) => r.ratio));
  assert.ok(visible > probe + 0.03, `visible ${visible.toFixed(3)} vs probe ${probe.toFixed(3)}`);
  const over = mean(measured(1.15, { occluded: true }).map((r) => r.ratio));
  assert.ok(Math.abs(over - 1.15) < 0.02, `overshoot probe reads ${over.toFixed(3)}`);
});

test('the endpoint chord ignores a curved path; early heading does not', () => {
  const rs = measured(1, { occluded: true, curve: 0.1 });
  const chord = mean(rs.map((r) => r.headingDeg)), early = mean(rs.map((r) => Math.abs(r.earlyHeadingDeg)));
  assert.ok(Math.abs(chord) < 0.7, `chord heading ${chord.toFixed(2)}`);
  assert.ok(early > 4, `early heading ${early.toFixed(2)} should show the arc`);
  assert.ok(mean(rs.map((r) => Math.abs(r.curvature))) > 0.07);
});

test('a constant twist is recovered despite arcs and the 30 deg rejection', () => {
  const rot = rotationOf(simSession(mulberry32(11), { rotDeg: 4, curve: ARC, bias: BIAS, rotNoise: 3 }));
  assert.ok(rot.available, rot.reason);
  assert.ok(Math.abs(rot.handDeg - 4) < 1, `hand twist ${rot.handDeg.toFixed(2)}`);
  assert.ok(rot.passed, JSON.stringify(rot.gates));
  // 70% of -4 deg = -2.8 deg, inside the 3 deg step cap.
  assert.ok(Math.abs(rot.changeDeg + 0.7 * rot.residualDeg) < 1e-9 && !rot.capped);
  assert.ok(rot.suggestedDeg < -2 && rot.suggestedDeg > -3.01);
});

test('arcs alone or opposite errors by direction do not produce a rotation', () => {
  const arc = rotationOf(simSession(mulberry32(12), { curve: ARC, rotNoise: 3 }));
  assert.ok(arc.available && !arc.passed && Math.abs(arc.handDeg) < 1, `arc only: ${arc.handDeg.toFixed(2)} ${JSON.stringify(arc.gates)}`);
  assert.equal(arc.suggestedDeg, 0);
  // Up-right drifts one way, down-left the other: the average is zero and nothing can fix it.
  const opp = rotationOf(simSession(mulberry32(13), { rotDeg: (d) => 5 * Math.cos(((d - 45) * Math.PI) / 180), rotNoise: 2 }));
  assert.ok(opp.available && !opp.passed, JSON.stringify(opp.gates));
  assert.equal(opp.changeDeg, 0);
  // ...but it is reported per direction for display.
  assert.ok(opp.perDirection8[1] > 3 && opp.perDirection8[5] < -3, JSON.stringify(opp.perDirection8));
});

test('uneven sampling across directions does not tilt the rotation estimate', () => {
  const twist = (d) => 4 + 3 * Math.cos((d * Math.PI) / 180);  // mean 4, larger to the right
  const even = rotationOf(simSession(mulberry32(14), { rotDeg: twist, rotNoise: 2 }));
  const skew = rotationOf(simSession(mulberry32(14), { rotDeg: twist, rotNoise: 2, dirWeight: (d) => (Math.cos((d * Math.PI) / 180) > 0 ? 1 : 0.33) }));
  assert.ok(Math.abs(skew.handDeg - even.handDeg) < 0.5, `even ${even.handDeg.toFixed(2)}, skewed ${skew.handDeg.toFixed(2)}`);
});

test('an applied rotation is accounted for and walked back when the hand has no twist', () => {
  const applied = { gains: [1, 1, 1, 1, 1, 1, 1, 1], linear: false, rotationCdeg: 300 };
  const rot = rotationOf(simSession(mulberry32(15), { applied, rotNoise: 2 }), 3);
  assert.ok(Math.abs(rot.handDeg) < 1, `hand twist ${rot.handDeg.toFixed(2)}`);
  assert.ok(Math.abs(rot.residualDeg - 3) < 1, `residual ${rot.residualDeg.toFixed(2)}`);
  assert.ok(rot.passed && rot.changeDeg < -1.5 && rot.suggestedDeg < 1.5, `suggested ${rot.suggestedDeg}`);
  // fitProfile reads the applied rotation from the trials itself.
  const fit = fitProfile(analyze(simSession(mulberry32(15), { applied, rotNoise: 2 })), { bootstrap: 0 });
  assert.equal(fit.rotation.baseDeg, 3);
});

test('a large twist is capped at 3 deg per calibration and flagged', () => {
  const rot = rotationOf(simSession(mulberry32(16), { rotDeg: 10, rotNoise: 2 }));
  assert.ok(rot.passed && rot.capped, JSON.stringify(rot.gates));
  assert.equal(rot.changeDeg, -3);
});

test('too few probes: no rotation is estimated', () => {
  const rot = rotationOf(simSession(mulberry32(17), { rounds: 1, rotDeg: 4 }));
  assert.equal(rot.available, false);
  assert.match(rot.reason, /hidden-target/);
});

test('rotation is only applied when two sessions agree', () => {
  const a = { passed: true, changeDeg: -2.8, suggestedDeg: -2.8 };
  assert.ok(rotationConfirmed(a, { passed: true, changeDeg: -2.4, suggestedDeg: -2.4 }));
  assert.ok(!rotationConfirmed(a, { passed: true, changeDeg: -1.2, suggestedDeg: -1.2 }));
  assert.ok(!rotationConfirmed(a, { passed: false, changeDeg: 0, suggestedDeg: 0 }));
  assert.ok(!rotationConfirmed(a, null));
});

test('the profile is fitted from probes, which are not compressed by merged corrections', () => {
  // Corrections overlap the primary by 40-80 ms on visible flicks: those under-read the bias.
  const res = analyze(simSession(mulberry32(21), { rounds: 6, bias: BIAS, gap: [-80, -40], rotNoise: 1 }));
  const fit = fitProfile(res, { strength: 1, bootstrap: 0 });
  assert.equal(fit.source, 'probe');
  assert.ok(fit.evidence.passed, JSON.stringify(fit.evidence));
  const ideal = (d) => 1 / BIAS(d);
  const lg = fit.directions.map((d) => Math.log(ideal(d)));
  const m = mean(lg);
  const errProbe = Math.max(...fit.gains.map((g, k) => Math.abs(Math.log(g) - (lg[k] - m))));
  const vis = fitProfile(res, { strength: 1, bootstrap: 0, source: 'visible' });
  const errVis = Math.max(...vis.gains.map((g, k) => Math.abs(Math.log(g) - (lg[k] - m))));
  assert.ok(errProbe < 0.035, `probe-fit max log error ${errProbe.toFixed(3)}`);
  assert.ok(errProbe < errVis, `probe ${errProbe.toFixed(3)} vs visible ${errVis.toFixed(3)}`);
  assert.ok(fit.crossCheck.available && !fit.crossCheck.flagged8.some(Boolean), JSON.stringify(fit.crossCheck));
});

test('where probes and visible flicks disagree, those directions are left uncorrected', () => {
  const rng = mulberry32(22);
  const trials = [];
  // Probes show the BIAS pattern, visible flicks the opposite one: the
  // measurement cannot be trusted for this player, so nothing is corrected
  // where the two clearly disagree.
  for (let r = 0; r < 6; r++) {
    for (let i = 0; i < 48; i++) {
      const theta = (((i % 16) * 22.5 + (rng() - 0.5) * 22.5) + 360) % 360;
      const dist = [8, 16, 28][Math.floor(i / 16)] / DEG_PER_COUNT;
      trials.push(simulateFlick(rng, { theta, dist, bias: BIAS, occluded: true, rotNoise: 1 }));
      trials.push(simulateFlick(rng, { theta, dist, bias: (d) => 1 / BIAS(d), gap: [20, 40], rotNoise: 1 }));
    }
  }
  const res = analyze(trials);
  const fit = fitProfile(res, { bootstrap: 0, strength: 1 });
  assert.equal(fit.source, 'probe');
  const flagged = fit.crossCheck.flagged8.filter(Boolean).length;
  assert.ok(flagged >= 5, JSON.stringify(fit.crossCheck));
  // Without the cross-check the same probes would give a clearly uneven table.
  const spread = (g) => Math.max(...g) / Math.min(...g);
  const probesOnly = fitProfile(res.filter((r) => r.probe), { bootstrap: 0, strength: 1 });
  assert.ok(spread(probesOnly.gains) > 1.12, `probe-only spread ${spread(probesOnly.gains)}`);
  assert.ok(spread(fit.gains) < spread(probesOnly.gains) - 0.06, `cross-checked spread ${spread(fit.gains)}`);
  assert.ok(fit.warnings.some((w) => /left uncorrected/.test(w)));
});

test('agreeing probes and visible flicks flag nothing', () => {
  const res = analyze(simSession(mulberry32(26), { rounds: 6, bias: BIAS, gap: [-40, 40], rotNoise: 1 }));
  const fit = fitProfile(res, { bootstrap: 0 });
  assert.ok(fit.crossCheck.available && fit.crossCheck.flagged8.every((f) => !f), JSON.stringify(fit.crossCheck));
});

test('diagnostics: rejection, merge rate and missed-click readout per direction', () => {
  const merging = simSession(mulberry32(23), { rounds: 3, ratio: 0.9, gap: [-80, -40], rotNoise: 1 });
  merging.push({ kind: 'out', req: [800, 0], t: [0, 50, 120, 400], x: [0, 0, 0, 0], y: [0, 0, 0, 0], endMs: 400 });
  const d = fitProfile(analyze(merging), { bootstrap: 0 }).diagnostics;
  assert.equal(d.length, 8);
  assert.ok(d[0].rejectRate > 0, 'the still trial to the right is counted as a rejection there');
  assert.ok(d.every((row) => row.mergeRate !== null && row.mergeRate > 0.3), JSON.stringify(d.map((r) => r.mergeRate)));
  // A player who clicks when the primary ends and only then corrects: the
  // missed click reads the primary's endpoint, about 0.9 of the way.
  const clicking = simSession(mulberry32(27), { rounds: 3, ratio: 0.9, gap: [40, 80], missClick: true, rotNoise: 1 });
  const miss = fitProfile(analyze(clicking), { bootstrap: 0 }).diagnostics.filter((row) => row.missRatio !== null).map((row) => row.missRatio);
  assert.ok(miss.length >= 6 && miss.every((v) => Math.abs(v - 0.9) < 0.06), JSON.stringify(miss));
});

test('a probe whose target vanished too late is rejected', () => {
  const rng = mulberry32(24);
  const r = analyzeTrial(simulateFlick(rng, { theta: 30, dist: 700, occluded: true, blankDelay: 90 }));
  assert.equal(r.reason, 'late-blank');
  const ok = analyzeTrial(simulateFlick(rng, { theta: 30, dist: 700, occluded: true }));
  assert.ok(ok.ok && ok.probe && ok.blankLagMs < 40, JSON.stringify(ok));
});

test('ideal-path heading uses the same angle convention as theta', () => {
  // A flick to the right that ends 5 deg above the line reads +5 (CCW).
  const rng = mulberry32(25);
  const r = analyzeTrial(simulateFlick(rng, { theta: 0, dist: 800, occluded: true, rotDeg: 5, rotNoise: 0, noise: 0 }));
  assert.ok(r.ok && Math.abs(r.headingDeg - 5) < 0.5, `heading ${r.headingDeg}`);
  const down = analyzeTrial(simulateFlick(rng, { theta: 270, dist: 800, occluded: true, rotDeg: -5, rotNoise: 0, noise: 0 }));
  assert.ok(Math.abs(down.headingDeg + 5) < 0.5, `heading ${down.headingDeg}`);
  assert.ok(Math.abs(gainAt([1, 1], 0) - 1) < 1e-12);
});
