// The probe trial in the real AimTask, driven headlessly: the target must vanish
// as soon as the flick starts, the trial must end at the first stop, and the
// recording must analyse as a probe.
import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser stand-ins: AimTask only draws to a 2D context and listens for events.
let now = 0;
const gradient = { addColorStop() {} };
const noop = () => gradient;
const ctx2d = new Proxy({}, { get: (_, k) => (k === 'setTransform' ? noop : typeof k === 'string' ? noop : undefined), set: () => true });
globalThis.window = { addEventListener: noop, removeEventListener: noop, devicePixelRatio: 1 };
globalThis.document = { addEventListener: noop, removeEventListener: noop, pointerLockElement: null, exitPointerLock: noop };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = noop;
performance.now = () => now;

const { AimTask, requiredCounts } = await import('../js/aim-task.js');
const { analyzeTrial } = await import('../js/analysis.js');

const DPC = 0.022;
const canvas = { clientWidth: 1280, clientHeight: 720, width: 0, height: 0, getContext: () => ctx2d, addEventListener: noop, removeEventListener: noop };
const mj = (tau) => (tau <= 0 ? 0 : tau >= 1 ? 1 : tau ** 3 * (10 - 15 * tau + 6 * tau * tau));

function runFlick(probe, ratio) {
  now = 1000;
  const task = new AimTask({
    canvas, degPerCount: DPC, timeoutMs: 3000,
    rounds: [{ index: 1, targets: [{ theta: 30, ampDeg: 16, radiusDeg: 16 / 14, probe }] }],
  });
  task.state = 'running';
  task.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  task.onButton(0, now);                       // hit the centre: the peripheral target spawns
  assert.equal(task.target.kind, 'out');
  assert.equal(task.trial.probe, probe);
  const req = requiredCounts(task.cam, task.target.yaw, task.target.pitch, DPC);
  const spawn = now, rt = 200, dur = 260;
  let sentX = 0, sentY = 0, blankedAt = null;
  for (let ms = 1; ms <= rt + dur + 200; ms++) {
    now = spawn + ms;
    const p = mj((ms - rt) / dur) * ratio;
    const dx = Math.round(req[0] * p) - sentX, dy = Math.round(req[1] * p) - sentY;
    if (dx || dy) { task.onMove(dx, dy, now); sentX += dx; sentY += dy; }
    if (task.blanked && blankedAt === null) blankedAt = ms;
    if (ms % 4 === 0) task.tick(now);           // a 250 Hz display
    if (!task.trial) break;
  }
  const tr = task.trials[task.trials.length - 1];
  task.destroy();
  return { tr, blankedAt, rt, task };
}

test('a probe hides the target right after the flick starts and ends at the first stop', () => {
  const { tr, blankedAt, rt } = runFlick(true, 0.9);
  assert.ok(blankedAt !== null && blankedAt - rt < 60, `blanked ${blankedAt - rt} ms after onset`);
  assert.ok(tr.probe && tr.probeStopped && !tr.timeout, JSON.stringify({ probeStopped: tr.probeStopped, timeout: tr.timeout }));
  assert.ok(Number.isFinite(tr.blankMs));
  const r = analyzeTrial(tr);
  assert.ok(r.ok, r.reason);
  assert.ok(r.probe && Math.abs(r.ratio - 0.9) < 0.02, `ratio ${r.ratio}`);
  assert.ok(r.blankLagMs < 40, `blank lag ${r.blankLagMs}`);
});

test('a visible flick is unchanged: it ends on a hit, not at the first stop', () => {
  const { tr, task } = runFlick(false, 0.9);
  // Undershot by 10% and never clicked: still open until the timeout, not stopped early.
  assert.ok(!tr || !tr.probe);
  assert.equal(task.blanked, false);
});

test('clicks during a probe are logged and cannot hit the hidden target', () => {
  now = 5000;
  const task = new AimTask({ canvas, degPerCount: DPC, rounds: [{ index: 1, targets: [{ theta: 0, ampDeg: 8, radiusDeg: 8 / 14, probe: true }] }] });
  task.state = 'running';
  task.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  task.onButton(0, now);
  const req = requiredCounts(task.cam, task.target.yaw, task.target.pitch, DPC);
  task.onMove(Math.round(req[0]), Math.round(req[1]), now + 300);   // straight onto the target
  task.onButton(0, now + 320);
  assert.ok(task.trial, 'the click did not end the probe');
  assert.deepEqual(task.trial.clickLog.map((c) => c.hit), [false]);
  task.destroy();
});

test('a twitch or drift away from the target does not hide it', () => {
  now = 9000;
  const task = new AimTask({ canvas, degPerCount: DPC, rounds: [{ index: 1, targets: [{ theta: 0, ampDeg: 16, radiusDeg: 16 / 14, probe: true }] }] });
  task.state = 'running';
  task.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  task.onButton(0, now);
  // Jitter of a few counts, then a drift of 40 counts the wrong way (left, target is right).
  task.onMove(3, -2, now + 50); task.onMove(-4, 2, now + 60);
  assert.equal(task.blanked, false, 'jitter hid the target');
  for (let i = 1; i <= 8; i++) task.onMove(-5, 0, now + 100 + i * 5);
  assert.equal(task.blanked, false, 'moving away hid the target');
  task.destroy();
});

test('a hidden target whose flick never gets going ends quickly instead of leaving a blank screen', () => {
  now = 12000;
  const task = new AimTask({ canvas, degPerCount: DPC, timeoutMs: 3000, rounds: [{ index: 1, targets: [{ theta: 0, ampDeg: 16, radiusDeg: 16 / 14, probe: true }] }] });
  task.state = 'running';
  task.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  task.onButton(0, now);
  const req = requiredCounts(task.cam, task.target.yaw, task.target.pitch, DPC);
  now += 250; task.onMove(Math.round(req[0] * 0.05), 0, now); now -= 250;   // a start toward it (5%), then nothing
  assert.equal(task.blanked, true);
  const spawn = now;
  now = spawn + 600; task.tick(now);
  assert.ok(task.trial, 'still waiting 350 ms after the last movement');
  now = spawn + 250 + 460; task.tick(now);
  assert.equal(task.trial, null, 'ended about 450 ms after the hand stopped, not at the 3 s timeout');
  task.destroy();
});

test('a hidden target that would start off-screen stays visible instead', () => {
  // A short, wide window: 28 deg up does not fit vertically.
  const shortCanvas = { ...canvas, clientWidth: 1280, clientHeight: 360 };
  now = 20000;
  const task = new AimTask({ canvas: shortCanvas, degPerCount: DPC, rounds: [{ index: 1, targets: [
    { theta: 90, ampDeg: 28, radiusDeg: 2, probe: true },
    { theta: 0, ampDeg: 16, radiusDeg: 16 / 14, probe: true },
  ] }] });
  task.state = 'running';
  task.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  task.onButton(0, now);
  assert.equal(task.trial.probe, false, 'off-screen target was hidden');
  assert.equal(task.trial.probeSkipped, 'offscreen');
  // Move toward it: it must never vanish.
  for (let i = 1; i <= 20; i++) task.onMove(0, -30, now + 200 + i * 4);
  assert.equal(task.blanked, false);
  task.destroy();
  // The one straight ahead to the right fits and stays a probe.
  const ok = new AimTask({ canvas: shortCanvas, degPerCount: DPC, rounds: [{ index: 1, targets: [{ theta: 0, ampDeg: 16, radiusDeg: 16 / 14, probe: true }] }] });
  ok.state = 'running';
  ok.target = { kind: 'centre', yaw: 0, pitch: 0, radiusDeg: 1.5 };
  ok.onButton(0, now);
  assert.equal(ok.trial.probe, true);
  assert.equal(ok.statsFor(() => true).offscreen, 0);
  ok.destroy();
  assert.equal(task.statsFor(() => true).offscreen, 0, 'no finished trials yet');
});
